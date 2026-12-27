import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { plan } from '../scripts/version.mjs'
import { available } from '../cli/self.mjs'
import { root, version } from '../cli/runtime.mjs'

function temp(t) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(),'harness-hosted-')))
  t.after(() => rmSync(dir,{recursive:true,force:true}))
  return dir
}

test('release planning uses highest change and excludes internal commits',() => {
  const next = (...subjects) => plan('1.9.9',subjects.map(subject => ({subject,body:''})))?.version
  assert.equal(next('docs: clarify'),undefined)
  assert.equal(next('fix(cli): handle missing files'),'1.9.10')
  assert.equal(next('perf: reduce memory','feat: show release'),'1.10.0')
  assert.equal(next('feat: add format','refactor(core)!: remove legacy'),'2.0.0')
  assert.equal(plan('1.9.9',[{subject:'fix: adjust',body:'BREAKING CHANGE: new api'}]).version,'2.0.0')
  assert.deepEqual(available('1.9.9',['v2.0.0','v1.11.0-beta.1','v1.10.0','v1.9.9','bad']),
    {current:'1.9.9',latest:'2.0.0',update:'1.10.0'})
  assert.equal(available('1.9.9',['v1.9.9']).update,null)
})

test('release preparation covers the initial baseline, stale review and next tagged cycle',t => {
  const dir = temp(t)
  const env = {HOME:dir,PATH:process.env.PATH,GIT_CONFIG_NOSYSTEM:'1'}
  const run = (binary,...args) => execFileSync(binary,args,{cwd:dir,env,encoding:'utf8',stdio:'pipe'})
  const git = (...args) => run('git',...args)
  const prepare = (...args) => run(process.execPath,'scripts/version.mjs',...args)
  const commit = subject => { git('add','--','package.json','package-lock.json','CHANGELOG.md'); git('commit','--allow-empty','-qm',subject) }
  for (const file of ['scripts/version.mjs','cli/runtime.mjs','cli/semver.mjs']) cpSync(join(root,file),join(dir,file))
  const version = '1.0.0'
  writeFileSync(join(dir,'package.json'),JSON.stringify({name:'example',version},null,2))
  writeFileSync(join(dir,'package-lock.json'),JSON.stringify({version,packages:{'':{version}}}))
  writeFileSync(join(dir,'CHANGELOG.md'),'# Changelog\n\n## 1.0.0\n')
  git('init','-q')
  git('config','user.name','Fixture')
  git('config','user.email','fixture@example.invalid')
  commit('chore: initial')
  commit('fix: first change')
  commit('feat(cli): new command')
  assert.match(prepare(),/## 1.1.0/)
  assert.throws(() => prepare('--verify'))
  prepare('--apply')
  commit('chore(release): prepare v1.1.0')
  assert.match(prepare('--verify'),/first change/)
  assert.throws(() => prepare('--apply'))
  git('tag','v1.1.0')
  assert.match(prepare(),/No releasable/)
  commit('fix: second cycle')
  assert.doesNotMatch(prepare('--apply'),/first change/)
  commit('chore(release): prepare v1.1.1')
  assert.match(prepare('--verify'),/second cycle/)
  commit('fix: late change')
  assert.throws(() => prepare('--verify'))
})

test('GitHub CLI boundary checks identity and rejects unsigned, draft and mismatched releases',t => {
  const dir = temp(t)
  const repo = 'example/harness'
  const tag = 'v'+version()
  const env = {PATH:dir+':'+process.env.PATH,HOME:dir,LOG:join(dir,'calls'),TAG:tag}
  const run = (args,status=0) => {
    const result = spawnSync(process.execPath,[join(root,'cli/harness.mjs'),'self',...args],{env,cwd:dir,encoding:'utf8'})
    assert.equal(result.status,status,result.stderr)
    return result.stdout
  }
  writeFileSync(join(dir,'gh'),`#!/bin/sh
echo "$*" >> "$LOG"
case "$1 $2" in
  "api --paginate") printf '"v1.0.0"\\n"v1.12.0"\\n"v2.0.0"\\n' ;;
  "api repos/"*) printf '%040d' 1 ;;
  "release view") echo "{\\"tagName\\":\\"$TAG\\",\\"isDraft\\":$DRAFT,\\"isPrerelease\\":false}" ;;
  "release download") cp "$HOME/test.tgz" "$7/$9" ;;
  "attestation verify") exit "$DENY" ;;
  *) exit 2 ;;
esac
`,{mode:0o700})
  run(['check','--repo','../../bad'],2)
  assert.ok(!existsSync(env.LOG))
  assert.equal(JSON.parse(run(['check','--repo',repo,'--json'])).latest,'2.0.0')
  mkdirSync(join(dir,'package'))
  writeFileSync(join(dir,'package/package.json'),JSON.stringify({version:'0.0.1',name:'agent-harness',releaseRepository:repo}))
  execFileSync('/usr/bin/tar',['-czf','test.tgz','package'],{cwd:dir,env:{...env,COPYFILE_DISABLE:'1'}})
  const install = ['install','--prefix',join(dir,'target'),'--repo',repo,'--tag',tag,'--apply']
  env.DRAFT = 'true'
  run(install,2)
  assert.doesNotMatch(readFileSync(env.LOG,'utf8'),/download/)
  env.DRAFT = 'false'
  env.DENY = '1'
  run(install,2)
  const calls = readFileSync(env.LOG,'utf8')
  assert.match(calls,/--signer-workflow example\/harness\/\.github\/workflows\/release.yml --source-ref refs\/heads\/main --source-digest 0{39}1 --deny-self-hosted-runners/)
  env.DENY = '0'
  run(install,2)
  assert.ok(!existsSync(join(dir,'target')))
})

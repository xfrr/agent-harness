import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(),'native-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const home = join(dir,'home')
  const project = join(dir,'project')
  const harness = join(dir,'harness')
  for (const p of [home,project,harness,join(harness,'local')]) mkdirSync(p)
  for (const name of ['cli','core','profiles','harness.yaml','adapters','node_modules/yaml'])
    cpSync(join(import.meta.dirname,'..',name),join(harness,name),{recursive:true})
  const env = {...process.env,HOME:home,GEMINI_CLI_HOME:'',CODEX_HOME:'',COPILOT_HOME:'',CLAUDE_CONFIG_DIR:''}
  const run = (...args) => spawnSync(process.execPath,[join(harness,'cli/harness.mjs'),...args],
    {cwd:project,env,encoding:'utf8'})
  const prefs = join(harness,'local/preferences.md')
  writeFileSync(prefs,'---\nversion: 1\nrules:\n  reply.language: { scope: conversation, strategy: override }\n---\n# Preferences\n## reply.language\nPRIVATE_CANARY\n')
  return {run,env,prefs,project,home}
}
const read = file=>readFileSync(file,'utf8')

test('five project adapters, four destinations and no private data',t=>{
  const {run,project,prefs} = fixture(t)
  assert.equal(run('init').status,0)
  assert.equal(run('doctor').status,1)
  assert.equal(run('sync','--dry-run').status,0)
  assert.ok(!existsSync(join(project,'AGENTS.md')))
  writeFileSync(join(project,'CLAUDE.md'),'Keep my notes')
  assert.equal(run('sync').status,0)
  assert.match(read(join(project,'CLAUDE.md')),/^Keep my notes/)
  writeFileSync(prefs,'invalid')
  for (const file of ['AGENTS.md','CLAUDE.md','GEMINI.md','.github/copilot-instructions.md']) {
    const body = read(join(project,file))
    assert.match(body,/coding.tests/)
    assert.doesNotMatch(body,/PRIVATE_CANARY/)
    assert.equal(body.match(/harness:start/g).length,1)
  }
  assert.equal(run('check').status,0)
  assert.equal(run('sync').stdout.trim(),'Up to date')
})

test('personal adapters write only personal rules under a temporary home',t=>{
  const {run,home} = fixture(t)
  for (const [agent,file] of Object.entries({codex:'.codex/AGENTS.md',claude:'.claude/CLAUDE.md',
    gemini:'.gemini/GEMINI.md',copilot:'.copilot/copilot-instructions.md'})) {
    const path = join(home,file)
    const result = run('sync','--user','--agent',agent)
    assert.equal(result.status,0,result.stderr)
    assert.doesNotMatch(result.stdout,/PRIVATE_CANARY/)
    assert.match(read(path),/PRIVATE_CANARY/)
    assert.doesNotMatch(read(path),/policy.security/)
    assert.equal(statSync(path).mode & 0o077,0)
    assert.equal(run('check','--user','--agent',agent).status,0)
  }
  assert.equal(run('sync','--user','--agent','cursor').status,2)
  assert.match(run('export','--user','--agent','cursor').stdout,/PRIVATE_CANARY/)
})

test('single agent, Codex override, edits and preflight checks',t=>{
  const {run,project} = fixture(t)
  assert.equal(run('sync','--agent','cursor').status,0)
  assert.equal(run('check','--agent','codex').status,0)
  assert.ok(!existsSync(join(project,'CLAUDE.md')))
  writeFileSync(join(project,'AGENTS.override.md'),'Manual')
  assert.equal(run('sync').status,2)
  rmSync(join(project,'AGENTS.override.md'))
  const file = join(project,'GEMINI.md')
  run('sync','--agent','gemini')
  writeFileSync(file,read(file).replace('policy.security','edited'))
  assert.equal(run('sync').status,2)
  assert.ok(!existsSync(join(project,'CLAUDE.md')))
})

test('explicit personal opt-in and configuration directory overrides',t=>{
  const {run,env,home,project} = fixture(t)
  env.CODEX_HOME = join(home,'custom')
  assert.equal(run('sync','--user','--agent','codex').status,0)
  assert.match(read(join(home,'custom/AGENTS.md')),/PRIVATE_CANARY/)
  env.GEMINI_CLI_HOME = join(home,'alternate')
  assert.equal(run('sync','--user','--agent','gemini').status,0)
  assert.match(read(join(home,'alternate/.gemini/GEMINI.md')),/PRIVATE_CANARY/)
  mkdirSync(join(project,'.git'))
  env.CLAUDE_CONFIG_DIR = project
  assert.equal(run('sync','--user','--agent','claude').status,2)
  assert.equal(run('sync','--user').status,2)
  assert.equal(run('sync','--user','--project',project,'--agent','gemini').status,2)
  assert.equal(run('sync','--private').status,2)
  assert.ok(!existsSync(join(project,'CLAUDE.md')))
})

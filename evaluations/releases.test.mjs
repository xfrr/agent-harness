import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { root } from '../cli/runtime.mjs'
import { compare, compatible, stable } from '../cli/semver.mjs'

test('stable channel compares numeric components and excludes ambiguous versions', () => {
  assert.ok(compare('1.10.0','1.9.9') > 0)
  assert.ok(compatible('1.9.12','1.2.0'))
  assert.ok(!compatible('0.2.0','0.1.1'))
  assert.ok(!compatible('2.0.0','1.0.0'))
  for (const bad of ['1','01.1.2','1.0.0-rc.1','1.0.0+build','../1.0.0']) assert.throws(() => stable(bad))
})

function fixture(t) {
  const home = realpathSync(mkdtempSync(join(tmpdir(),'harness versions ')))
  t.after(() => rmSync(home,{recursive:true,force:true}))
  const project = join(home,'consumer')
  mkdirSync(project)
  const env = {HOME:home,PATH:process.env.PATH}
  const checkout = join(root,'cli/harness.mjs')
  function run(args,status=0,cli=checkout,input) {
    const r = spawnSync(process.execPath,[cli,...args],{cwd:project,env,encoding:'utf8',input})
    assert.equal(r.status,status,args.join(' ') + ' ' + r.stderr + r.stdout)
    return r.stdout
  }
  return {home,project,run}
}

test('migration is explicit, reversible and preserves settings and comments',t => {
  const {project,run} = fixture(t)
  const config = join(project,'.harness/config.yaml')
  mkdirSync(join(project,'.harness'))
  const legacy = '# keep me\nversion: 1\nprofile: coding\ndistribution: hybrid\ninline: [git]\n'
  writeFileSync(config,legacy)
  const before = run(['compose','--shared'])
  run(['migrate'])
  assert.equal(readFileSync(config,'utf8'),legacy)
  run(['migrate','--apply'])
  const migrated = readFileSync(config,'utf8')
  assert.match(migrated,/keep me/)
  assert.match(migrated,/requires: 1.0.0/)
  assert.equal(run(['compose','--shared']),before)
  assert.match(run(['migrate','--apply']),/Up to date/)
  run(['migrate','--to','1','--apply'])
  assert.doesNotMatch(readFileSync(config,'utf8'),/requires/)
  for (const invalid of [migrated.replace('1.0.0','1.99.0'),migrated.replace('version: 2','version: 3')]) {
    writeFileSync(config,invalid)
    run(['compose'],2)
    run(['migrate','--apply'],2)
    assert.equal(readFileSync(config,'utf8'),invalid)
  }
})

test('offline install, update and rollback keep a stable client path and isolated data',t => {
  const {home,run} = fixture(t)
  const prefix = join(home,'standalone')
  const launcher = join(prefix,'bin/harness')
  const source = join(home,'package')
  const pkg = JSON.parse(readFileSync(join(root,'package.json')))
  const lock = JSON.parse(readFileSync(join(root,'package-lock.json')))
  for (const path of ['cli','core','profiles','adapters','examples/project','harness.yaml',
    ...Object.keys(lock.packages).filter(Boolean)]) cpSync(join(root,path),join(source,path),{recursive:true})
  function archive(version,api=pkg.harness) {
    writeFileSync(join(source,'package.json'),JSON.stringify({...pkg,version,harness:api}))
    const file = join(home,version+'.tgz')
    execFileSync('/usr/bin/tar',['-czf',file,'-C',home,'package'],{env:{COPYFILE_DISABLE:'1'}})
    return [file,'--sha256',createHash('sha256').update(readFileSync(file)).digest('hex')]
  }
  const install = ['self','install',...archive('1.0.0'),'--prefix',prefix]
  run(install)
  assert.ok(!existsSync(prefix))
  run([...install,'--apply'])
  const active = (args,status,input) => run(args,status,launcher,input)
  active(['setup','--agent','claude','--yes'])
  active(['memory','remember','--active'],0,JSON.stringify({key:'build.test',record:{kind:'preference',value:'CANARY'}}))
  const hooks = join(home,'.claude/settings.json')
  const prior = readFileSync(hooks,'utf8')
  assert.ok(prior.includes(launcher))
  const update = ['self','update',...archive('1.1.0')]
  active([...update.slice(0,-1),'0'.repeat(64),'--apply'],2)
  active(['self','update',...archive('2.0.0'),'--apply'],2)
  active(['self','update',...archive('1.2.0',{...pkg.harness,memory:2}),'--apply'],2)
  active(update)
  assert.equal(active(['--version']).trim(),'1.0.0')
  active([...update,'--apply'])
  assert.equal(active(['--version']).trim(),'1.1.0')
  assert.match(active(['session','start']),/CANARY/)
  active([...update,'--apply'],2)
  active(['self','rollback','--apply'])
  assert.equal(active(['--version']).trim(),'1.0.0')
  assert.match(active(['session','start']),/CANARY/)
  assert.equal(readFileSync(hooks,'utf8'),prior)
  writeFileSync(join(prefix,'releases/1.1.0/cli/harness.mjs'),'throw Error()')
  active(['self','rollback','--apply'],2)
  assert.equal(JSON.parse(active(['self','status'])).current.version,'1.0.0')
})

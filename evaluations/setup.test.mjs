import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, readFileSync, rmSync, existsSync, writeFileSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'

const cli = join(import.meta.dirname,'../cli/harness.mjs')
function fixture(t) {
  const home = realpathSync(mkdtempSync(join(tmpdir(),'harness setup ')))
  t.after(() => rmSync(home,{recursive:true,force:true}))
  const project = join(home,'consumer'), bin = join(home,'bin')
  mkdirSync(project)
  mkdirSync(bin)
  const env = {HOME:home,PATH:bin + ':/usr/bin:/bin',HARNESS_MEMORY_HOME:join(home,'store')}
  symlinkSync(process.execPath,join(bin,'node'))
  writeFileSync(join(bin,'claude'),'#!/bin/sh\necho 1.2.3\n',{mode:0o700})
  function run(args,status=0,cwd=project,command=process.execPath) {
    const r = spawnSync(command,args[0]==='link' ? [join(dirname(cli),'link.mjs'),'--dir',bin,...args.slice(1)] :
      command === process.execPath ? [cli,...args] : args,{env,cwd,encoding:'utf8'})
    assert.equal(r.status,status,args.join(' ') + ' ' + r.stderr + r.stdout)
    return r.stdout
  }
  return {home,project,bin,env,run}
}

test('Bash installation from another directory is repeatable and protects unrelated commands',t => {
  const {home,run,bin} = fixture(t)
  run(['link'])
  run(['link'])
  assert.match(run(['-c','harness setup --help'],0,home,'/bin/bash'),/--migrate/)
  run(['link','--remove'])
  const file = join(bin,'harness')
  writeFileSync(file,'owned')
  run(['link'],1)
  run(['link','--remove'],1)
  assert.equal(readFileSync(file,'utf8'),'owned')
})

test('setup preview, unattended safeguards, idempotency, inventory and unified drift',t => {
  const {project,home,run} = fixture(t)
  run(['setup'],2)
  run(['setup','--dry-run'])
  assert.ok(!existsSync(join(project,'.harness')) && !existsSync(join(home,'store')) && !existsSync(join(home,'.claude')))
  run(['setup','--yes'])
  assert.match(run(['setup','--yes']),/keep/)
  const sub = join(project,'sub')
  mkdirSync(sub)
  const check = ['doctor','--all','--json']
  const result = JSON.parse(run(check,0,sub))
  assert.equal(result.project,project)
  assert.equal(result.memory,'ok')
  assert.equal(result.clients.find(c => c.agent==='claude').status,'up to date')
  const other = join(home,'second')
  mkdirSync(other)
  run(['setup','--yes','--no-agents'],0,other)
  writeFileSync(join(project,'AGENTS.md'),'existing\n')
  assert.equal(JSON.parse(run(check,1)).shared,'drift')
  assert.equal(JSON.parse(run(['project','status','--json'],1,home)).length,2)
  run(['setup','--yes','--sync'])
  assert.match(readFileSync(join(project,'AGENTS.md'),'utf8'),/^existing/)
  run(check)
})

test('migration preserves partial installs, budgets and Claude settings and supports undo',t => {
  const {project,home,run,env} = fixture(t)
  const config = join(home,'.claude.json')
  writeFileSync(config,'{"custom":42}')
  run(['init','--progressive'])
  run(['memory','init','--project','.'])
  run(['install','--agent','claude','--only','mcp','--budget','123'])
  const original = readFileSync(config,'utf8')
  const migrate = ['setup','--yes','--agent','claude','--migrate']
  run(migrate.slice(0,-1),2)
  env.HARNESS_MEMORY_USER='different'
  run(migrate,2)
  delete env.HARNESS_MEMORY_USER
  assert.equal(readFileSync(config,'utf8'),original)
  assert.match(run(migrate),/mcp=123/)
  const migrated = JSON.parse(readFileSync(config))
  assert.ok(migrated.mcpServers.harness_memory.args.includes('--multi'))
  assert.equal(migrated.custom,42)
  assert.ok(!existsSync(join(home,'.claude/settings.json')))
  run(['restore','--agent','claude'])
  assert.deepEqual(JSON.parse(readFileSync(config)),JSON.parse(original))
  run(['restore','--agent','claude'])
  assert.deepEqual(JSON.parse(readFileSync(config)),migrated)
  assert.equal(JSON.parse(run(['project','current'])).project,project)
})

test('preflight refuses modified fragments before changing another client or registering memory',t => {
  const {home,run} = fixture(t)
  run(['init'])
  run(['memory','init','--project','.'])
  run(['install','--agent','codex'])
  const path = join(home,'.codex/hooks.json')
  const changed = readFileSync(path,'utf8').replace('--binding','--edited')
  writeFileSync(path,changed)
  run(['setup','--agent','claude','--agent','codex','--yes','--migrate'],2)
  assert.equal(readFileSync(path,'utf8'),changed)
  assert.ok(!existsSync(join(home,'.claude.json')))
  run(['project','current'],2)
})

test('all five pinned clients migrate together, then restore their original bindings',t => {
  const {run,home} = fixture(t)
  const agents = ['claude','codex','gemini','cursor','copilot']
  const selection = agents.flatMap(agent => ['--agent',agent])
  run(['init'])
  run(['memory','init','--project','.'])
  for (const agent of agents) run(['install','--agent',agent,'--budget','222'])
  const args = ['setup','--migrate',...selection]
  run([...args,'--dry-run'])
  run([...args,'--yes'])
  for (const agent of agents) {
    const file = join(home,'.'+agent,'.agent-harness',agent+'.json')
    const receipt = () => JSON.parse(readFileSync(file))
    assert.ok(receipt().multi)
    assert.equal(receipt().current.hooks.budget,'222')
    run(['restore','--agent',agent])
    assert.equal(receipt().multi,false)
  }
})

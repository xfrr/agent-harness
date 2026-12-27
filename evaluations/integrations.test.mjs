import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { commit, inspect } from '../cli/integration-files.mjs'

const cli = join(import.meta.dirname,'../cli/harness.mjs')
const read = file => readFileSync(file,'utf8')
function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(),'harness-manager-')))
  t.after(() => rmSync(root,{recursive:true,force:true}))
  const home = join(root,'home'), project = join(root,"consumer's project"), bin = join(root,'bin')
  for (const dir of [home,project,bin]) mkdirSync(dir)
  for (const name of ['codex','claude','gemini','cursor-agent','copilot'])
    writeFileSync(join(bin,name),'#!/bin/sh\necho "client 2.3.4"\n',{mode:0o700})
  const env = {HOME:home,PATH:bin,HARNESS_MEMORY_HOME:join(root,'store'),HARNESS_MEMORY_USER:'alice'}
  const run = (...args) => spawnSync(process.execPath,[cli,...args],{env,cwd:project,encoding:'utf8',timeout:12000})
  const ok = (...args) => {
    const r = run(...args)
    assert.equal(r.status,0,r.stdout+r.stderr)
    return r.stdout
  }
  ok('init','--progressive')
  ok('memory','init','--project','.')
  const put = (path,text) => { mkdirSync(dirname(path),{recursive:true}); writeFileSync(path,text) }
  const file = path => join(home,path)
  return {root,project,home,run,ok,put,file,env}
}

test('all five install, diagnose, update, restore and uninstall without owning unrelated settings',t => {
  const {ok,run,put,file,project} = fixture(t)
  const originals = {
    '.codex/config.toml':'# keep\n[features]\nhooks = true',
    '.codex/hooks.json':'{"hooks":{"SessionStart":[{"hooks":[{"command":"existing"}]}]}}',
    '.claude.json':'{"other":"PRIVATE_CANARY","projects":{"/elsewhere":{"state":true}}}',
    '.claude/settings.json':'{"model":"local","hooks":{}}',
    '.cursor/hooks.json':'{"version":1,"hooks":{"sessionStart":[]}}',
    '.cursor/mcp.json':'{"mcpServers":{"local":{"command":"keep"}}}',
    '.gemini/settings.json':'{\n // Keep this comment\n "theme": "blue",\n}',
    '.copilot/mcp-config.json':'{"mcpServers":{}}'
  }
  for (const [path,text] of Object.entries(originals)) put(file(path),text)
  const same = () => {
    for (const [path,text] of Object.entries(originals)) assert.equal(read(file(path)),text,path)
  }
  ok('install','--dry-run')
  same()
  assert.ok(!existsSync(file('.codex/.agent-harness')))
  ok('install')
  assert.match(read(file('.codex/config.toml')),/mcp_servers.harness_memory/)
  assert.ok(JSON.parse(read(file('.claude.json'))).projects[project].mcpServers.harness_memory)
  const receipt = file('.claude/.agent-harness/claude.json')
  assert.doesNotMatch(read(receipt),/PRIVATE_CANARY/)
  assert.equal(statSync(receipt).mode & 0o777,0o600)
  const saved = read(receipt)
  const before = read(file('.gemini/settings.json'))
  assert.ok(JSON.parse(ok('install','--json')).report.every(r => r.status === 'up to date'))
  assert.equal(read(receipt),saved)
  const doctor = JSON.parse(ok('doctor','--integrations','--json'))
  assert.equal(doctor.report.length,5)
  assert.ok(doctor.report.every(r => r.version === '2.3.4' && r.components.length === 2))
  assert.doesNotMatch(JSON.stringify(doctor),/PRIVATE_CANARY|--binding/)
  ok('update','--budget','123')
  assert.match(read(file('.gemini/settings.json')),/123/)
  ok('restore')
  assert.equal(read(file('.gemini/settings.json')),before)
  ok('uninstall')
  same()
  assert.ok(!existsSync(file('.copilot/hooks/agent-harness.json')))
  assert.equal(run('doctor','--integrations').status,1)
  assert.equal(ok('memory','review','--project','.').trim(),'[]')
  assert.ok(!existsSync(join(project,'AGENTS.md')))
})

test('partial changes preserve later user edits and personal access requires explicit opt-in',t => {
  const {ok,run,file,put} = fixture(t)
  const dest = file('.gemini/settings.json')
  const agent = ['--agent','gemini']
  assert.equal(run('install',...agent,'--include-personal').status,2)
  ok('memory','init','--personal')
  ok('install',...agent,'--only','hooks')
  assert.doesNotMatch(read(dest),/include-personal|mcpServers/)
  ok('install',...agent,'--only','mcp','--include-personal')
  const data = JSON.parse(read(dest))
  data.other = {later:true}
  data.hooks.SessionStart.push({command:'later'})
  put(dest,JSON.stringify(data))
  ok('update',...agent,'--budget','512')
  assert.match(read(dest),/include-personal/)
  ok('update',...agent,'--project-only')
  assert.doesNotMatch(read(dest),/include-personal/)
  ok('uninstall',...agent,'--only','mcp')
  assert.doesNotMatch(read(dest),/mcpServers/)
  ok('uninstall',...agent)
  assert.deepEqual(JSON.parse(read(dest)),{other:{later:true},hooks:{SessionStart:[{command:'later'}]}})
  ok('restore',...agent)
  assert.match(read(dest),/--binding/)
  assert.deepEqual(JSON.parse(read(dest)).other,{later:true})
})

test('preflight rejects collisions, malformed files, changed blocks and alternate bindings before writes',t => {
  const {run,ok,put,file,env,root} = fixture(t)
  const dest = file('.copilot/mcp-config.json')
  for (const text of ['{"mcpServers":{"harness_memory":{}}}','{"a":1,"a":2}','{bad']) {
    put(dest,text)
    assert.equal(run('install').status,2)
    assert.equal(read(dest),text)
    assert.ok(!existsSync(file('.codex/config.toml')))
  }
  put(dest,'{}')
  const codex = ['--agent','codex']
  put(file('.codex/config.toml'),'[mcp_servers.harness_memory]\ncommand="someone-else"')
  assert.equal(run('install',...codex).status,2)
  put(file('.codex/config.toml'),'')
  ok('install',...codex)
  const config = file('.codex/config.toml')
  const initial = read(config)
  put(config,initial.replace('384','999'))
  for (const op of ['update','restore','uninstall']) assert.equal(run(op,...codex).status,2)
  assert.equal(run('doctor','--integrations',...codex).status,2)
  put(config,initial)
  env.HARNESS_MEMORY_USER = 'bob'
  ok('memory','init','--project','.')
  assert.equal(run('uninstall',...codex).status,2)
  env.HARNESS_MEMORY_USER = 'alice'
  const other = join(root,'other')
  mkdirSync(other)
  ok('init','--project',other)
  ok('memory','init','--project',other)
  assert.equal(run('update',...codex,'--project',other).status,2)
  assert.equal(read(config),initial)
  const lock = file('.codex/.agent-harness/codex.json.pending')
  put(lock,'')
  assert.equal(run('update',...codex).status,2)
})

test('linked configuration and project destinations are refused',t => {
  const {run,env,project,home,root} = fixture(t)
  env.CODEX_HOME = join(project,'private')
  assert.equal(run('install','--agent','codex').status,2)
  assert.ok(!existsSync(env.CODEX_HOME))
  const target = join(root,'target')
  mkdirSync(target)
  symlinkSync(target,join(home,'.cursor'))
  assert.equal(run('install','--agent','cursor').status,2)
  assert.ok(!existsSync(join(target,'hooks.json')))
})

test('a late conflict restores earlier writes and never overwrites the concurrent edit',t => {
  const {home,project,put} = fixture(t)
  const entries = ['first','second','state'].map(name => {
    const path = join(home,name)
    put(path,'before')
    return {...inspect(path,project),next:'after'}
  })
  put(entries[1].path,'concurrent')
  assert.throws(() => commit([{state:entries[2],changes:entries.slice(0,2)}],project),/rolled back/)
  assert.deepEqual(entries.map(e => read(e.path)),['before','concurrent','before'])
})

test('automatic updates skip unmanaged clients and diagnostics reject changed receipts and mismatched launches',t => {
  const {ok,run,file,env,root,put} = fixture(t)
  ok('install','--agent','cursor')
  ok('update','--budget','101')
  assert.ok(!existsSync(file('.codex/config.toml')))
  env.HARNESS_SESSION_PROJECT = root
  const report = run('doctor','--integrations','--agent','cursor','--json')
  assert.equal(report.status,1)
  assert.equal(JSON.parse(report.stdout).report[0].status,'launch mismatch')
  delete env.HARNESS_SESSION_PROJECT
  const path = file('.cursor/.agent-harness/cursor.json')
  put(path,read(path).replace('101','102'))
  assert.equal(run('restore','--agent','cursor').status,2)
  assert.match(read(file('.cursor/mcp.json')),/101/)
})

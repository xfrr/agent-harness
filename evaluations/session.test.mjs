import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { change, finish, stage, records } from '../cli/memory/records.mjs'
import { tokens } from '../cli/tokens.mjs'

const cli = join(import.meta.dirname,'../cli/harness.mjs')
const names = ['claude','codex','gemini','cursor','copilot']
const pref = value => ({key:'reply.style',record:{kind:'preference',value}})
function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(),'harness-session-')))
  t.after(() => rmSync(root,{recursive:true,force:true}))
  const project = join(root,"team's project")
  const other = join(root,'other')
  const home = join(root,'private')
  const env = {PATH:process.env.PATH,HOME:root,HARNESS_MEMORY_HOME:home,HARNESS_MEMORY_USER:'synthetic'}
  const run = (args,input,cwd = project,bin = process.execPath) =>
    spawnSync(bin,args,{cwd,env,encoding:'utf8',input,timeout:12000})
  const ok = (args,data) => {
    const r = run([cli,...args],JSON.stringify(data))
    assert.equal(r.status,0,r.stderr)
    return r.stdout
  }
  for (const dir of [project,other]) {
    mkdirSync(dir)
    ok(['init','--project',dir])
    ok(['memory','init','--project',dir])
  }
  ok(['memory','remember','--project',project],pref('PROJECT_ONLY'))
  ok(['memory','init','--personal'])
  ok(['memory','remember','--personal'],{...pref('GENERAL_ONLY'),key:'reply.order'})
  const config = (agent,format,...args) => ok(['session','config','--agent',agent,'--project',project,'--format',format,...args])
  const hook = (agent,...args) => {
    const {hooks} = JSON.parse(config(agent,'hooks',...args))
    return (event,data,cwd) => {
      const first = hooks[event][0]
      const command = first.hooks?.[0].command ?? first.command ?? first.bash
      const r = run(['-c',command],JSON.stringify(data),cwd,'/bin/sh')
      assert.equal(r.status,0,r.stderr)
      return JSON.parse(r.stdout)
    }
  }
  return {project,other,home,env,run,ok,config,hook}
}

test('five hook formats select only the bound project and never capture raw failure payloads',t => {
  const {hook,project,home} = fixture(t)
  for (const name of names) {
    const invoke = hook(name)
    const lower = ['cursor','copilot'].includes(name)
    const event = lower ? 'sessionStart' : 'SessionStart'
    const data = name === 'cursor' ? {workspace_roots:[project],conversation_id:'one'} :
      name === 'copilot' ? {cwd:project,sessionId:'one'} : {cwd:project,session_id:'one'}
    const response = invoke(event,data)
    const context = name === 'cursor' ? response.additional_context :
      name === 'copilot' ? response.additionalContext : response.hookSpecificOutput.additionalContext
    assert.match(context,/PROJECT_ONLY/)
    assert.doesNotMatch(context,/GENERAL_ONLY/)
    assert.ok(tokens(context) <= 384)
    const failed = {codex:'PostToolUse',gemini:'AfterTool'}[name] ??
      (lower ? 'postToolUseFailure' : 'PostToolUseFailure')
    const reminder = invoke(failed,{...data,tool_response:{error:'RAW_INPUT'},error:'RAW_INPUT'})
    assert.match(JSON.stringify(reminder),/preventive step/)
    assert.doesNotMatch(JSON.stringify(reminder),/RAW_INPUT/)
    if (['codex','gemini'].includes(name)) assert.deepEqual(invoke(failed,data),{})
    assert.deepEqual(invoke(lower ? 'sessionEnd' : 'SessionEnd',data),{})
  }
  for (const file of readdirSync(home)) assert.doesNotMatch(readFileSync(join(home,file),'utf8'),/RAW_INPUT/)
})

test('mismatched paths, subagents, multi-root workspaces and changed users get empty hook results',t => {
  const {project,other,hook,env} = fixture(t)
  const invoke = hook('claude','--include-personal')
  const data = {cwd:project,session_id:'one'}
  assert.match(JSON.stringify(invoke('SessionStart',data)),/GENERAL_ONLY/)
  assert.deepEqual(invoke('SessionStart',data,other),{})
  assert.deepEqual(invoke('SessionStart',{...data,cwd:other}),{})
  assert.deepEqual(invoke('SessionStart',{...data,agent_id:'child'}),{})
  assert.deepEqual(invoke('SessionStart',{...data,hook_event_name:'SessionEnd'}),{})
  assert.deepEqual(hook('cursor')('sessionStart',{workspace_roots:[project,other],conversation_id:'a'}),{})
  const cursorHome = join(env.HOME,'.cursor')
  mkdirSync(cursorHome)
  const cursor = hook('cursor')
  assert.match(JSON.stringify(cursor('sessionStart',{workspace_roots:[project],session_id:'one'},cursorHome)),/PROJECT_ONLY/)
  assert.deepEqual(cursor('sessionStart',{workspace_roots:[other],session_id:'one'},cursorHome),{})
  env.HARNESS_MEMORY_USER = 'another'
  assert.deepEqual(invoke('SessionStart',data),{})
})

test('staging is invisible, completion is scoped and repeated end events do not promote a preference',t => {
  const {ok,hook,project} = fixture(t)
  const end = hook('codex')
  const draft = session => ok(['session','stage','--agent','codex','--project','.'],
    {...pref('STAGED'),key:'git.message',session})
  const start = () => JSON.parse(ok(['session','start','--project','.']))
  draft('one')
  assert.doesNotMatch(JSON.stringify(start()),/STAGED|review/)
  assert.equal(JSON.parse(ok(['session','end','--agent','claude','--project','.'],{session:'one'})).processed,0)
  for (let i=0;i<2;i++) end('SessionEnd',{cwd:project,session_id:'one'})
  assert.equal(start().review.due,1)
  draft('two')
  assert.doesNotMatch(JSON.stringify(start()),/STAGED/)
  end('SessionEnd',{cwd:project,session_id:'two'})
  assert.match(JSON.stringify(start()),/STAGED/)
})

test('latest staged value wins within one session and forgetting erases queued evidence',() => {
  const events = []
  stage(events,'claude','1',pref('first'))
  stage(events,'claude','1',pref('second'))
  assert.deepEqual(records(events,false),[])
  assert.equal(finish(events,'claude','2').processed,0)
  assert.equal(finish(events,'claude','1').processed,1)
  assert.equal(records(events,false)[0].record.value,'second')
  stage(events,'claude','2',pref('second'))
  change(events,false,'forget',{key:'reply.style',confirm:true})
  assert.equal(finish(events,'claude','2').processed,0)
  assert.deepEqual(events,[])
  assert.throws(() => stage(events,'claude','3',pref('password=private')))
})

test('stdio tools are read-only, scoped, initialized and compatible with the five generated configs',t => {
  const {run,config,env,other,project} = fixture(t)
  const req = (id,method,params) => JSON.stringify({jsonrpc:'2.0',id,method,params})
  const input = [
    req(0,'tools/list'),req(1,'initialize',{protocolVersion:'2025-06-18'}),
    req(undefined,'notifications/initialized'),req(2,'tools/list'),
    req(3,'tools/call',{name:'harness_recall',arguments:{topic:'reply'}}),
    req(4,'tools/call',{name:'harness_recall',arguments:{project:other,includePersonal:true}}),
    req(5,'tools/call',{name:'forget'}),req(6,'tools/call',{name:'harness_review'}),
    'malformed',req(7,'ping')
  ].join('\n') + '\n'
  for (const agent of names) {
    const raw = config(agent,'mcp')
    const args = agent === 'codex' ? JSON.parse(raw.match(/^args = (.*)$/m)[1]) :
      JSON.parse(raw).mcpServers.harness_memory.args
    const response = run(args,input)
    assert.equal(response.status,0,response.stderr)
    const rows = response.stdout.trim().split('\n').map(line => JSON.parse(line))
    assert.equal(rows[0].error.code,-32600)
    assert.equal(rows[1].result.protocolVersion,'2025-06-18')
    assert.deepEqual(rows[2].result.tools.map(t => t.name),['harness_recall','harness_review'])
    assert.match(rows[3].result.content[0].text,/PROJECT_ONLY/)
    assert.doesNotMatch(response.stdout,/GENERAL_ONLY/)
    assert.ok(rows[4].error && rows[5].error)
    assert.equal(JSON.parse(rows[6].result.content[0].text).due,0)
    assert.equal(rows[7].error.code,-32700)
    assert.deepEqual(rows[8].result,{})
    assert.equal(run(args,input,other).status,2)
    if (agent === 'codex') {
      env.CODEX_HOME = other
      env.HARNESS_SESSION_PROJECT = project
      assert.equal(run(args,input,other).status,0)
      env.HARNESS_SESSION_PROJECT = other
      assert.equal(run(args,input,other).status,2)
      delete env.HARNESS_SESSION_PROJECT
      delete env.CODEX_HOME
    }
  }
})

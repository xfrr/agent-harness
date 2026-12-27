import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { mkdirSync, mkdtempSync, realpathSync, readFileSync, rmSync, renameSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const cli = join(import.meta.dirname,'../cli/harness.mjs')
const preference = (value,key='build.test') => ({key,record:{kind:'preference',value}})
function fixture(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(),'harness-multi-')))
  t.after(() => rmSync(root,{recursive:true,force:true}))
  const env = {HOME:root,PATH:process.env.PATH,HARNESS_MEMORY_HOME:join(root,'store'),
    HARNESS_MEMORY_USER:'alice',CLAUDE_CONFIG_DIR:join(root,'.claude'),GIT_CONFIG_NOSYSTEM:'1'}
  const run = (cwd,args,input) => spawnSync(process.execPath,[cli,...args],{env,cwd,encoding:'utf8',input:JSON.stringify(input)})
  function ok(cwd,args,input) {
    const r = run(cwd,args,input)
    assert.equal(r.status,0,args.join(' ') + ' ' + r.stderr + r.stdout)
    return r.stdout
  }
  function init(dir) {
    mkdirSync(dir,{recursive:true})
    ok(dir,['init','--progressive'])
  }
  function register(dir,label) {
    ok(dir,['project','add'])
    ok(dir,['memory','remember','--active'],preference(label))
  }
  const a = join(root,'one'), b = join(root,'one-more')
  init(a)
  init(b)
  register(a,'A_ONLY')
  const config = (agent,kind) => JSON.parse(ok(a,['session','config','--agent',agent,'--multi','--format',kind]))
  const hook = (command,cwd,body) => {
    const r = spawnSync('/bin/sh',['-c',command],{cwd,env,encoding:'utf8',input:JSON.stringify(body)})
    assert.equal(r.status,0,r.stderr)
    return r.stdout
  }
  return {root,a,b,env,run,ok,init,register,config,hook}
}

test('one installed adapter per client serves new registrations without rewriting config', t => {
  const {root,a,b,ok,hook,register,env} = fixture(t)
  const clients = {codex:'.codex/hooks.json',claude:'.claude/settings.json',cursor:'.cursor/hooks.json',
    gemini:'.gemini/settings.json',copilot:'.copilot/hooks/agent-harness.json'}
  const commands = {}
  for (const [agent,file] of Object.entries(clients)) {
    ok(a,['install','--agent',agent,'--multi'])
    const raw = readFileSync(join(root,file),'utf8')
    assert.ok(!raw.includes(a))
    const {hooks} = JSON.parse(raw)
    const [item] = hooks.SessionStart ?? hooks.sessionStart
    commands[agent] = item.command ?? item.bash ?? item.hooks[0].command
    assert.match(commands[agent],/--multi/)
  }
  assert.ok(JSON.parse(readFileSync(join(root,'.claude/.claude.json'))).mcpServers.harness_memory)
  const data = (cwd,agent) => agent === 'cursor' ? {workspace_roots:[cwd],conversation_id:'1'} :
    agent === 'copilot' ? {cwd,sessionId:'1'} : {cwd,session_id:'1'}
  assert.equal(hook(commands.codex,b,data(b,'codex')).trim(),'{}')
  register(b,'B_ONLY')
  for (const [agent,command] of Object.entries(commands)) {
    const first = hook(command,a,data(a,agent))
    const second = hook(command,b,data(b,agent))
    assert.match(first,/A_ONLY/)
    assert.doesNotMatch(first,/B_ONLY/)
    assert.match(second,/B_ONLY/)
    assert.doesNotMatch(second,/A_ONLY/)
    assert.equal(hook(command,a,data(b,agent)).trim(),'{}')
    const result = JSON.parse(ok(b,['install','--multi','--agent',agent,'--json']))
    assert.equal(result.report[0].status,'up to date')
  }
  env.HARNESS_MEMORY_USER = 'bob'
  register(a,'BOB_ONLY')
  assert.equal(hook(commands.claude,a,data(a,'claude')).trim(),'{}')
  assert.match(ok(a,['session','start']),/BOB_ONLY/)
  assert.doesNotMatch(ok(a,['session','start']),/A_ONLY/)
})

test('nearest registered root wins, disabled, stale and unregistered boundaries never inherit', t => {
  const {a,b,root,ok,run,init,register} = fixture(t)
  const pkg = join(a,'services','search')
  const src = join(pkg,'src')
  mkdirSync(src,{recursive:true})
  const current = ['project','current']
  assert.deepEqual(JSON.parse(ok(src,current)),{project:a,subtree:'services/search/src',budget:384,personal:false})
  assert.equal(run(b,current).status,2)
  init(pkg)
  assert.equal(run(src,current).status,2)
  register(pkg,'NESTED_ONLY')
  assert.match(ok(src,['compose','--active','--memory','--json']),/NESTED_ONLY/)
  assert.doesNotMatch(ok(src,['memory','recall','--active']),/A_ONLY/)
  assert.equal(JSON.parse(ok(root,['project','list'])).length,2)
  ok(pkg,['project','remove'])
  assert.equal(run(src,['session','start']).status,2)
  ok(pkg,['project','add'])
  assert.match(ok(src,['session','start']),/NESTED_ONLY/)
  renameSync(pkg,join(root,'retired'))
  init(pkg)
  assert.equal(run(pkg,current).status,2)
  assert.equal(run(pkg,['project','add']).status,2)
  ok(pkg,['project','remove'])
  ok(pkg,['project','add'])
  assert.equal(ok(pkg,['session','start']).trim(),'null')
  const external = join(a,'linked')
  symlinkSync(b,external)
  assert.equal(run(root,['project','current','--project',external]).status,2)
  assert.equal(run(pkg,['compose','--active','--memory','--shared']).status,2)
})

test('a real linked Git worktree is a separate scope even inside a registered ancestor',t => {
  const {root,a,run,ok,register,env} = fixture(t)
  const repo = join(a,'repo'), tree = join(a,'worktree')
  mkdirSync(repo)
  function git(...args) {
    const r = spawnSync('git',['-c','user.name=Fixture','-c','user.email=test@example.invalid',
      '-c','commit.gpgSign=false',...args],{cwd:repo,env,encoding:'utf8'})
    assert.equal(r.status,0,r.stderr)
  }
  git('init','-q')
  assert.equal(run(repo,['project','current']).status,2)
  ok(repo,['init'])
  git('add','.harness/config.yaml')
  git('commit','-qm','test: configure fixture')
  git('worktree','add','-q','--detach',tree,'HEAD')
  register(repo,'MAIN_ONLY')
  assert.match(readFileSync(join(tree,'.git'),'utf8'),/^gitdir:/)
  assert.equal(run(tree,['session','start']).status,2)
  register(tree,'WORKTREE_ONLY')
  const src = join(tree,'src')
  mkdirSync(src)
  assert.match(ok(src,['session','start']),/WORKTREE_ONLY/)
  assert.doesNotMatch(ok(repo,['session','start']),/WORKTREE_ONLY/)
  assert.doesNotMatch(ok(src,['session','start']),/MAIN_ONLY|A_ONLY/)
  ok(root,['project','remove','--project',tree])
  assert.equal(run(src,['project','current']).status,2)
  assert.match(ok(repo,['session','start']),/MAIN_ONLY/)
})

test('personal context requires independent host and project opt-ins, with a lower project budget',t => {
  const {a,b,ok,register,config,hook,env,run} = fixture(t)
  ok(a,['memory','init','--personal'])
  ok(a,['memory','remember','--personal'],preference('PERSONAL_ONLY','reply.style'))
  register(b,'B_ONLY')
  ok(a,['project','add','--include-personal'])
  const start = dir => ok(dir,['session','start','--include-personal'])
  assert.match(start(a),/PERSONAL_ONLY/)
  assert.doesNotMatch(start(b),/PERSONAL_ONLY/)
  assert.doesNotMatch(ok(a,['session','start']),/PERSONAL_ONLY/)
  const command = config('claude','hooks').hooks.SessionStart[0].hooks[0].command
  assert.doesNotMatch(hook(command,a,{cwd:a,session_id:'one'}),/PERSONAL_ONLY/)
  ok(a,['project','add','--budget','1'])
  assert.equal(start(a).trim(),'null')
  env.HARNESS_SESSION_PROJECT = b
  assert.equal(run(a,['session','start']).status,2)
  assert.equal(run(a,['memory','recall','--active']).status,2)
  assert.equal(run(a,['compose','--active','--memory']).status,2)
  assert.equal(hook(command,a,{cwd:a,session_id:'one'}).trim(),'{}')
})

test('an open MCP process cannot switch scopes or serve data after removal or re-registration', {timeout:15000},async t => {
  const {a,b,ok,env,config,register} = fixture(t)
  register(b,'B_ONLY')
  const server = config('claude','mcp').mcpServers.harness_memory
  const child = spawn(server.command,server.args,{env,cwd:a,stdio:['pipe','pipe','ignore']})
  t.after(() => child.kill())
  const lines = createInterface({input:child.stdout})[Symbol.asyncIterator]()
  async function send(id,method,params) {
    child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n')
    if (id !== undefined) return JSON.parse((await lines.next()).value)
  }
  await send(1,'initialize',{protocolVersion:'2025-11-25'})
  await send(undefined,'notifications/initialized')
  const call = (id,args={}) => send(id,'tools/call',{name:'harness_recall',arguments:args})
  assert.match(JSON.stringify(await call(2)),/A_ONLY/)
  assert.ok((await call(3,{project:b})).error)
  ok(a,['project','remove'])
  assert.ok((await call(4)).error)
  ok(a,['project','add'])
  assert.ok((await call(5)).error)
  child.stdin.end()
})

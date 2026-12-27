import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { describe, invocation, names } from './adapters/clients.mjs'
import { collect } from './adapters/collect.mjs'
import { executeTrial, imported, prepare } from './adapters/trials.mjs'

const secret = 'canary-private-data'
const model = 'fixture-1'
const usage = {input_tokens:10,output_tokens:3,cached_input_tokens:2}
const lines = (...events) => events.map(e => JSON.stringify(e)).join('\n')
const response = {object:'response',model,status:'completed',usage,
  output:[{type:'message',content:[{type:'output_text',text:secret}]}]}
const init = {type:'system',subtype:'init',model,session_id:secret}
const result = {type:'result',subtype:'success',result:secret}
const samples = {
  codex:lines({type:'thread.started',thread_id:secret},{type:'turn.started',model},
    {type:'item.completed',item:{type:'agent_message',text:secret}},{type:'turn.completed',usage}),
  claude:lines(init,{...result,usage:{...usage,cache_read_input_tokens:2,cache_creation_input_tokens:1}}),
  cursor:lines(init,result),
  gemini:lines({type:'init',session_id:secret,model},{type:'message',role:'assistant',content:secret},
    {type:'result',status:'success',stats:{...usage,cached:2}}),
  copilot:lines({type:'session.start',data:{sessionId:secret,selectedModel:model}},
    {type:'assistant.message',data:{content:secret}},{type:'result',exitCode:0}),
  responses:lines(response)
}

for (const agent of names) test(agent + ' isolates guidance and collects synthetic output',async () => {
  const cmd = invocation(agent,model,'one argument')
  assert.equal(cmd.args.at(-1),'one argument')
  assert.equal(describe(agent,null,null,'').compatible,false)
  const client = describe(agent,cmd.binary,'1.2.3',agent + ' ' + cmd.args.join(' '))
  assert.ok(client.compatible)
  assert.equal(client.features.skillLoad,'UNKNOWN')
  const trial = prepare({agent,model},client)
  assert.equal((await executeTrial(trial)).status,'REVIEW_REQUIRED')
  const data = collect(agent,samples[agent])
  assert.equal(data.outcome,'COMPLETED')
  assert.equal(data.skills,null)
  assert.equal(data.compliant,null)
  assert.equal(JSON.stringify(data).includes(secret),false)
  assert.equal(collect(agent,samples[agent],1).outcome,'FAILED')
  assert.equal(collect(agent,samples[agent].split('\n').slice(0,-1).join('\n')).outcome,'UNKNOWN')
  const report = await executeTrial(trial,host({native(command,workspace) {
    assert.equal(command.binary,cmd.binary)
    assert.equal(Object.keys(workspace).filter(f => /AGENTS|CLAUDE|GEMINI|copilot-instructions/.test(f)).length,1)
    return {stdout:samples[agent],exitCode:0}
  }}))
  assert.equal(report.status,'PASS')
  assert.equal(report.releaseEligible,false)
})

test('tool events require a successful correlated skill read',() => {
  const read = {type:'tool_use',tool_name:'read_file',tool_id:secret,
    parameters:{file_path:'.agents/skills/harness-git/SKILL.md'}}
  const done = {type:'tool_result',tool_id:secret,status:'success'}
  assert.equal(collect('gemini',lines(read)).skills,null)
  assert.equal(collect('gemini',lines(read,{...done,status:'error'})).skills,null)
  const data = collect('gemini',lines(read,done))
  assert.deepEqual(data.skills,['git'])
  assert.deepEqual(data.events.map(e => e.state),['requested','completed'])
  assert.equal(collect('codex',lines({type:'item.completed',item:{id:'1',type:'command_execution',
    status:'declined'}})).events[0].state,'denied')
  assert.deepEqual(collect('claude',samples.claude).usage,{input:13,cached:2,output:3})
  assert.equal(collect('copilot',samples.copilot).usage.input,null)
})

test('rejects ambiguous records and untrusted options',() => {
  for (const raw of [lines(init,init),lines(result,result),'{"a":1,"a":2}','x'.repeat(1048577)])
    assert.throws(() => collect('claude',raw))
  assert.throws(() => invocation('codex','--bad','ok'))
  assert.throws(() => prepare({agent:'cursor',channel:'api',model}))
  assert.throws(() => prepare({agent:'codex',channel:'api',model:'auto'}))
})

const api = prepare({agent:'codex',channel:'api',model})
test('binds captures to exact inputs and compares only matched models',() => {
  const record = {schema:1,inputDigest:api.inputDigest,runs:api.cells.map(({mode,inputDigest},i) =>
    ({mode,inputDigest,exitCode:0,durationMs:1,stdout:lines({...response,usage:{...usage,input_tokens:10-i}})}))}
  const report = imported(api,record)
  assert.deepEqual(report.pairs.map(p => p.inputDelta),[-1,-2])
  assert.equal(report.releaseEligible,false)
  record.runs[1].stdout = lines({...response,model:secret})
  const mismatch = imported(api,record)
  assert.equal(mismatch.status,'REVIEW_REQUIRED')
  assert.equal(mismatch.pairs[0].inputDelta,null)
  assert.ok(!JSON.stringify(mismatch).includes(secret))
  assert.throws(() => imported(api,{...record,runs:[record.runs[0],record.runs[0]]}))
  assert.throws(() => imported(api,{...record,inputDigest:'wrong'}))
  assert.throws(() => { api.cells[0].request.body.model = 'other' })
})

function host(session,close = () => {}) {
  return {reserve:grant => ({...grant,channel:grant.cohort.channel,isolation:'L3',close,
    prepare:() => ({dispose() {},...session})})}
}

test('direct API is tool free and cleanup errors stop later attempts',async () => {
  let calls = 0
  const report = await executeTrial(api,host({responses(path,body) {
    calls++
    assert.equal(path,'/v1/responses')
    assert.deepEqual(body.tools,[])
    assert.equal(body.store,false)
    return {stdout:samples.responses,exitCode:0}
  },dispose() { throw Error(secret) }},() => { throw Error(secret) }))
  assert.equal(calls,1)
  assert.equal(report.rows[0].outcome,'COMPLETED')
  assert.deepEqual(report.cleanupFailures,['full','lease'])
  assert.equal(report.status,'BLOCKED')
  assert.ok(!JSON.stringify(report).includes(secret))
})

test('cancellation stops the sequence and releases resources',async () => {
  const ctrl = new AbortController()
  let disposed = 0
  const report = await executeTrial(api,host({responses() { ctrl.abort() },
    dispose() { disposed++ }},() => disposed++),ctrl.signal)
  assert.equal(disposed,2)
  assert.equal(report.rows[0].reason,'Cancelled')
  assert.equal(report.status,'REVIEW_REQUIRED')
})

test('CLI only plans without a capture',() => {
  const r = spawnSync(process.execPath,['cli/harness.mjs','eval','trial','--agent','codex',
    '--model',model,'--channel','api','--json'],{encoding:'utf8'})
  assert.equal(r.status,3,r.stderr)
  assert.equal(JSON.parse(r.stdout).inputDigest,api.inputDigest)
})

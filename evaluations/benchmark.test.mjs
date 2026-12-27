import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { benchmark, verifyBaseline } from './benchmark.mjs'
import { score, summary } from './observations.mjs'

const report = benchmark()
const run = {agent:'codex',id:'commit',mode:'progressive',input:120,cached:40,output:12,skills:['git'],compliant:true}
const observed = (...runs) => score(report,{suite:report.suite,runs})
const lookup = (agent,id) => report.rows.find(r => r.agent === agent && r.id === id)

test('compares all three modes for every agent and covers every restriction', () => {
  assert.equal(report.rows.length,65)
  assert.equal(report.required.length,11)
  for (const row of report.rows) {
    assert.deepEqual(row.full.skills,[])
    assert.equal(row.full.initial,row.full.total)
    assert.ok(row.progressive.initial < row.full.initial)
    assert.ok(row.progressive.total >= row.progressive.initial)
  }
  assert.deepEqual(lookup('codex','decision').progressive.skills,['architecture','documentation'])
  assert.deepEqual(lookup('claude','integrity').progressive.skills,[])
  assert.deepEqual(lookup('claude','go').progressive.skills,[])
  for (const agent of ['codex','copilot','cursor','gemini'])
    assert.deepEqual(lookup(agent,'go').progressive.skills,['go'])
  assert.ok(lookup('cursor','go').progressive.total > lookup('codex','go').progressive.total)
})

test('missing, rewritten or repeated mandatory bodies fail independently of IDs', () => {
  const rules = [{id:'test',active:['Original']}]
  for (const text of ['','## test\n\nEdited','## test\n\nOriginal\n\n## test\n\nOriginal'])
    assert.throws(() => verifyBaseline(text,rules),/restriction/)
})

test('scores omissions, extras, failures and paired token deltas', () => {
  const result = observed({...run,skills:['architecture'],compliant:false},
    {...run,mode:'full',skills:[],input:110,cached:0})
  assert.deepEqual(result.runs[0].missed,['git'])
  assert.deepEqual(result.runs[0].extra,['architecture'])
  assert.deepEqual(result.pairs,[{agent:'codex',id:'commit',mode:'progressive',inputDelta:10,uncachedDelta:-30,outputDelta:0}])
  const stats = summary({...report,observed:result})[0]
  assert.equal(stats.compliant,'1/2')
  assert.equal(stats.exactSkills,'1/2')
})

test('unknown observations never count as success, failure, or zero usage', () => {
  const result = observed({...run,skills:null,compliant:null,cached:null})
  assert.equal(result.runs[0].uncached,null)
  assert.equal(result.runs[0].missed,null)
  assert.deepEqual(result.pairs,[])
  for (const agent of summary({...report,observed:result})) {
    assert.equal(agent.exactSkills,'unknown')
    assert.equal(agent.compliant,'unknown')
  }
})

test('rejects mixed suites, duplicates, unknown clients and impossible telemetry', () => {
  assert.throws(() => score(report,{suite:'old',runs:[]}))
  assert.throws(() => observed(run,run))
  for (const change of [{agent:'x'},{id:'x'},{mode:'x'},{cached:121},{input:-1},{skills:'git'},
    {skills:['git','git']},{compliant:'yes'},{transcript:'private'}])
    assert.throws(() => observed({...run,...change}))
})

test('CLI exports reproducible fixtures without overwriting an existing directory', t => {
  const dir = mkdtempSync(join(tmpdir(),'harness-cli-'))
  t.after(() => rmSync(dir,{recursive:true,force:true}))
  const folder = join(dir,'projects')
  const cli = () => spawnSync(process.execPath,[join(import.meta.dirname,'evaluate.mjs'),
    '--fixtures',folder,'--json'],{encoding:'utf8'})
  const result = cli()
  assert.equal(result.status,0,result.stderr)
  assert.equal(JSON.parse(result.stdout).suite,report.suite)
  assert.match(readFileSync(join(folder,'node/progressive/AGENTS.md'),'utf8'),/harness-<topic>/)
  assert.equal(cli().status,2)
})

test('hybrid retains non-Git routing and separates measured mode comparisons', () => {
  for (const row of report.rows) {
    assert.deepEqual(row.hybrid.skills,row.progressive.skills.filter(topic => topic !== 'git'))
    assert.ok(row.hybrid.initial > row.progressive.initial)
    if (row.id === 'commit') assert.ok(row.hybrid.total < row.progressive.total)
  }
  const result = observed({...run,mode:'full',skills:[]},run,{...run,mode:'hybrid',skills:[]})
  assert.deepEqual(result.pairs.map(p => p.mode),['progressive','hybrid'])
  assert.deepEqual(result.runs[2].missed,[])
})

test('all modes respect token baselines and retain coverage', async () => {
  const { regressions } = await import('./contract.mjs')
  assert.deepEqual(report.regressions,[])
  assert.throws(() => regressions(report.rows.slice(1)),/Missing cases/)
  const rows = structuredClone(report.rows)
  rows[0].hybrid.total += 200
  rows[1].progressive.initial += 200
  assert.deepEqual(regressions(rows).map(r => r.metric),['initial','total'])
})

test('compaction improves the phase 6 means without reusing historical observations', () => {
  const snapshot = name => JSON.parse(readFileSync(join(import.meta.dirname,name),'utf8'))
  const previous = snapshot('phase6.json')
  const historical = snapshot('codex-sample.json')
  assert.equal(historical.suite,previous.suite)
  assert.throws(() => score(report,historical),/this suite/)
  for (const row of summary({...report,observed:{runs:[]}})) {
    assert.ok(row.full < previous.full)
    assert.ok(row.progressive < previous.means[row.agent])
  }
})

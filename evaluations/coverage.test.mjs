import test from 'node:test'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { read } from '../cli/engine.mjs'
import { inventory, locate } from './coverage/inventory.mjs'
import { matrix, risks, links, regressions } from './coverage/matrix.mjs'

const input = inventory()
const report = matrix(input)
const baseline = JSON.parse(read(import.meta.dirname,'coverage/baseline-v1.json'))
const lookup = id => report.rows.find(r => r.id === id)

test('covers the allowlisted shared inventory and preserves the initial debt floor', () => {
  assert.deepEqual(regressions(report,baseline),[])
  assert.deepEqual(['policies','defaults','profile'].map(layer =>
    report.rows.filter(r => r.layer === layer).length),[3,10,113])
  assert.equal(new Set(report.rows.map(r => r.source.split('#')[0])).size,22)
  assert.equal(report.rows.filter(r => r.strategy === 'restrict').length,11)
  assert.deepEqual(report.project,['harness.sources','harness.architecture','harness.validation'])
  assert.equal(report.cohorts.length,15)
  assert.equal(report.total.delivered,1890)
  assert.ok(report.total.missingDesign <= 386)
  assert.equal(report.total.obligations,new Set(report.rows.flatMap(r => r.obligations.map(o => o.id))).size)
})

test('distinguishes delivery, modeled routing, design claims and actual evidence', () => {
  const go = lookup('dependencies.go')
  assert.match(go.delivery['claude/progressive'],/rules\/harness-go/)
  assert.match(go.delivery['codex/hybrid'],/harness-go\/SKILL.md/)
  assert.ok(go.modeled.includes('go'))
  assert.deepEqual(go.assertions,['coding.architecture.library.dependencies.go.positive'])
  assert.ok(!go.assertions.includes('go.rubric'))
  assert.equal(lookup('policy.integrity').assertions.filter(id => id.endsWith('.rubric')).length,3)
  assert.equal(report.total.missingEvidence,report.total.obligations)
  assert.ok(report.rows.every(r => r.maturity === 'L1'))
  assert.notEqual(report.suite,JSON.parse(read(import.meta.dirname,'codex-sample.json')).suite)
  assert.equal(report.mutation,'UNKNOWN')
  assert.equal(report.execution,'UNKNOWN')
})

test('rejects invalid classifications and unsupported links', () => {
  const id = 'policy.security'
  for (const risk of [undefined,['P1','security','test'],['P0','other','test'],['P0','security','']])
    assert.throws(() => matrix(input,{...risks,[id]:risk}),/Invalid risk/)
  assert.throws(() => matrix(input,{...risks,extra:risks[id]}),/Unknown risk/)
  assert.throws(() => matrix(input,risks,{}),/Missing or repeated scenario/)
  for (const claim of [['policy.integrity','positive'],[id,'invalid']])
    assert.throws(() => matrix(input,risks,{...links,publish:claim}),/Invalid rubric/)
})

test('rate-preserving swaps cannot hide lost links or lower nonmandatory floors', () => {
  const changed = structuredClone(report)
  changed.assertions.find(a => a.scenario === 'publish').type = 'positive'
  changed.rows.find(r => r.id === 'git.workspace').floor = 'P1'
  changed.rows.find(r => r.id === 'dependencies.go').modeled = []
  assert.deepEqual(regressions(changed,baseline),[
    'Missing or downgraded git.workspace','Lost modeled load dependencies.go',
    'Lost link publish.rubric policy.security/adversarial'
  ])
})

test('missing, changed, duplicated or deferred mandatory sections cannot earn L1', () => {
  const rule = {id:'sample',body:'Original',strategy:'restrict'}
  const section = '## sample\n\nOriginal\n'
  for (const content of ['',section.replace('Original','Edited'),section + section])
    assert.throws(() => locate(rule,new Map([['AGENTS.md',content]]),'codex'),/Invalid delivery/)
  assert.throws(() => locate(rule,new Map([['.agents/skills/x/SKILL.md',section]]),'codex'),/Invalid delivery/)
})

test('checked-in matrix is current and filtered output keeps the denominator', () => {
  const run = (...args) => execFileSync(process.execPath,[import.meta.dirname + '/coverage/report.mjs',...args],
    {encoding:'utf8',maxBuffer:2**21})
  assert.equal(run(),read(import.meta.dirname,'coverage/matrix.md'))
  const gaps = JSON.parse(run('--json','--uncovered'))
  assert.equal(gaps.rows.length,report.total.rules-report.total.linked)
  assert.equal(gaps.total.rules,126)
  assert.deepEqual(gaps.assertions,[])
  const single = JSON.parse(run('--json','--rule','policy.security'))
  assert.equal(single.rows.length,1)
  assert.equal(single.assertions[0].id,'publish.rubric')
})

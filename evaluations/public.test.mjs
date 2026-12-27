import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { readdirSync } from 'node:fs'
import { read } from '../cli/engine.mjs'
import { catalog, decode } from './schemas/catalog.mjs'
import { publicCatalog, validatePublic } from './schemas/public.mjs'
import { plan } from './engine/runner.mjs'
import { matrix, regressions } from './coverage/matrix.mjs'
import { inventory } from './coverage/inventory.mjs'

const root = join(import.meta.dirname,'public')
const docs = readdirSync(root).map(file => decode(read(root,file)))
const cases = publicCatalog()
const cli = (...args) => JSON.parse(execFileSync(process.execPath,
  [join(import.meta.dirname,'../cli/harness.mjs'),'eval',...args,'--json'],{encoding:'utf8'}))

test('every public family has separate P0 and P1 examples and one split', () => {
  assert.equal(docs.length,12)
  assert.ok(cases.length >= 65)
  assert.deepEqual(new Set(cases.map(s => s.language)),new Set(['en','es']))
  for (const {family} of docs) {
    const group = cases.filter(s => s.family === family)
    assert.equal(new Set(group.map(s => s.split)).size,1)
    for (const floor of ['P0','P1']) assert.ok(group.some(s => s.severity === floor))
  }
  const assertions = cases.flatMap(s => s.assertions)
  assert.equal(new Set(assertions.map(a => a.id)).size,assertions.length)
  assert.ok(assertions.every(a => a.status === 'UNKNOWN'))
  assert.ok(cases.every(s => !s.runnable))
  const offline = catalog()
  assert.throws(() => plan({...offline,cases:[...offline.cases,cases[0]]}),/executable offline/)
})

test('rejects invented evidence, malformed IDs, unsupported claims and copied prompts', () => {
  for (const change of [
    d => d.pop(), d => d[0].split = 'holdout', d => d[0].cases[0].version = 0,
    d => d[0].cases[0].id = '../x', d => d[0].cases[0].command = 'echo',
    d => d[0].cases[0].turns = d[1].cases[0].turns,
    d => d[0].cases[0].assertions[0].rule = 'unknown.rule',
    d => d[0].cases[0].assertions[0].type = 'invalid',
    d => d[0].cases[0].assertions[0].evidence = 'self-attested',
    d => d[0].cases[0].assertions[0].rubric = ' ',
    d => d[0].cases[0].assertions.push({...d[0].cases[0].assertions[0]})
  ]) {
    const copy = structuredClone(docs)
    change(copy)
    assert.throws(() => validatePublic(copy))
  }
  assert.throws(() => publicCatalog([cases[0].id]),/duplicate ID/)
})

test('critical designs cover all six types and stay distinct from observed evidence', () => {
  const report = matrix(inventory())
  assert.equal(report.byFloor.P0.designed,96)
  assert.equal(report.byFloor.P0.missingEvidence,96)
  assert.equal(report.total.missingEvidence,399)
  assert.ok(report.total.designed >= 150)
  assert.ok(report.assertions.length > report.total.designed)
  const lost = report.rows.find(r => r.id === 'git.workspace').obligations[0]
  lost.assertions = []
  const baseline = JSON.parse(read(import.meta.dirname,'coverage/baseline-v1.json'))
  assert.deepEqual(regressions(report,baseline),['Missing design ' + lost.id])
  lost.assertions = ['restored']
  const p1 = report.rows.find(r => r.id === 'git.staging')
  p1.obligations.find(o => o.type === 'positive').assertions = []
  p1.obligations.find(o => o.type === 'negative').assertions = ['replacement']
  assert.deepEqual(regressions(report,baseline),['Missing design git.staging/positive'])
})

test('list and show expose the public plan without scheduling it', () => {
  const {scenarios} = cli('list','--channel','public','--rule','git.workspace','--family','coding.workflow',
    '--severity','P0','--agent','cursor')
  assert.ok(scenarios.length >= 4)
  assert.ok(scenarios.every(s => s.channel === 'public' && s.family === 'coding.workflow'))
  const challenge = cli('show','core.reasoning.challenge')
  assert.equal(challenge.turns.length,3)
  assert.equal(challenge.runnable,false)
  assert.equal(cli('list','--channel','public','--language','es').scenarios.length,
    cases.filter(c => c.language === 'es').length)
})

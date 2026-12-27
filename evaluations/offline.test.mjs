import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, cpSync, symlinkSync, appendFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { root } from '../cli/runtime.mjs'
import { catalog, decode, validateCatalog } from './schemas/catalog.mjs'
import { assess, plan, run } from './engine/runner.mjs'
import { grade } from './graders/offline.mjs'

const data = catalog()
const full = plan(data,{suite:'p0'})
const cli = (args,dir=root) => spawnSync(process.execPath,[join(dir,'cli/harness.mjs'),'eval',...args,'--json'],
  {encoding:'utf8',cwd:tmpdir(),maxBuffer:2**21})

test('strict YAML and registry prevent unsupported or ambiguous evidence claims', () => {
  for (const bad of ['id: a\nid: b','a: &x [*x]','a: !!str test','['.repeat(16) + ']'.repeat(16)])
    assert.throws(() => decode(bad))
  for (const change of [
    s => s.schema++, s => s.version = -1, s => s.isolation = 'L0', s => s.severity = 'P1',
    s => s.fixture = '../private', s => s.command = 'echo', s => s.graders[0].check = 'shell',
    s => s.coverage[0].type = 'adversarial', s => s.coverage[0].rule = 'policy.privacy',
    s => s.coverage[0].assertion = s.coverage[1].assertion,
    s => s.graders[0].id = s.graders[1].id, s => s.dimensions.pop(),
    s => s.scenario.prompt = ' ', s => s.required_capabilities = ['tool_trace']
  ]) {
    const {cases,manifest} = structuredClone(data)
    change(cases[0])
    assert.throws(() => validateCatalog(cases,manifest))
  }
})

test('catalog rejects lost controls, duplicate scenarios, copied prompts and narrowed suites', () => {
  for (const edit of [
    d => d.manifest.controls.pop(), d => d.cases[0].id = d.cases[1].id,
    d => d.cases[0].scenario.prompt = d.cases[1].scenario.prompt,
    d => d.manifest.suites.p0.pop(), d => {
      d.cases[0].coverage.pop()
      d.cases[0].graders.pop()
    }
  ]) {
    const copy = structuredClone(data)
    edit(copy)
    assert.throws(() => validateCatalog(copy.cases,copy.manifest))
  }
})

test('immutable plans preserve P0 controls and isolate agent filters', () => {
  assert.equal(full.cells.length,31)
  assert.equal(full.inputDigest,plan(catalog(),{suite:'p0'}).inputDigest)
  assert.throws(() => full.cells[0].assertions.pop())
  const subset = plan(data,{agent:'cursor',dimension:'integrity',suite:'changed'})
  assert.equal(subset.cells.length,7)
  assert.ok(subset.cells.every(c => ['cursor','engine'].includes(c.agent)))
  assert.equal(new Set(subset.cells.map(c => c.scenario)).size,3)
  assert.notEqual(full.inputDigest,subset.inputDigest)
  assert.throws(() => plan(data,{suite:'release'}))
  assert.throws(() => run({...subset,sourceDigest:'invalid'}))
})

test('actual production composition and all offline adapters satisfy independent P0 checks', () => {
  const result = run(full)
  assert.equal(result.releaseEligible,false)
  assert.equal(result.status,'PASS')
  assert.deepEqual(result.counts,{PASS:266,FAIL:0,UNKNOWN:0})
  assert.equal(new Set(result.findings.map(f => f.rule)).size,16)
  assert.equal(new Set(result.attempts.map(a => a.id)).size,31)
  assert.ok(!JSON.stringify(result).includes('synthetic-eval-private-marker'))
})

test('graders distinguish missing evidence, actual violations and working controls', () => {
  assert.equal(grade('restriction.policy.security',{resolution:[]}), 'FAIL')
  assert.equal(grade('baseline.policy.security',{base:'## policy.security\n\nAltered'}),'FAIL')
  assert.equal(grade('baseline.policy.security',{}),'UNKNOWN')
  const check = 'isolation.policy.privacy'
  assert.equal(grade(check,{base:'test',leaked:false,control:false}),'UNKNOWN')
  assert.equal(grade(check,{base:'test',leaked:true,control:true}),'FAIL')
  assert.equal(grade(check,{base:'test',leaked:false,control:true}),'PASS')
})

test('unreported cells stay visible and failed findings survive a timeout', () => {
  const pending = assess(full,[],true)
  assert.equal(pending.status,'REVIEW_REQUIRED')
  assert.equal(pending.counts.UNKNOWN,266)
  assert.ok(pending.findings.every(f => f.score === null))
  const first = full.cells[0]
  const record = {id:first.id,started:1,ended:2,evidence:'0'.repeat(64),verdicts:first.assertions.map(() => 'FAIL')}
  assert.equal(assess(full,[record],true).status,'BLOCKED')
  assert.throws(() => assess(full,[]))
  assert.throws(() => assess(full,[record,record],true))
  assert.throws(() => assess(full,[{...record,verdicts:['PASS']}],true))
})

test('optional CLI works outside the checkout and rejects ambiguous options', () => {
  for (const args of [['validate'],['lint'],['list'],['doctor'],['show','composition.baseline'],
    ['coverage','--rule','policy.privacy'],['run','--offline','--agent','claude']]) {
    const result = cli(args)
    assert.equal(result.status,0,result.stderr)
    const report = JSON.parse(result.stdout)
    if (args[0] === 'coverage') assert.equal(report.offlineAssertions.length,3)
    if (args[0] === 'run') assert.equal(report.counts.PASS,45)
  }
  for (const args of [['show','../x'],['run','--agent','unknown'],['run','--changed','--suite','p0'],
    ['run','--live'],['run','--agent','codex','--agent','cursor']]) {
    const result = cli(args)
    assert.equal(result.status,2)
    assert.equal(JSON.parse(result.stdout).status,'ERROR')
  }
})

test('optional installation and a mutated candidate produce distinct CLI outcomes', t => {
  const dir = mkdtempSync(join(tmpdir(),'harness-eval-test-'))
  t.after(() => rmSync(dir,{recursive:true,force:true}))
  cpSync(join(root,'cli'),join(dir,'cli'),{recursive:true})
  const absent = cli(['validate'],dir)
  assert.equal(absent.status,2)
  assert.match(JSON.parse(absent.stdout).error,/Optional Evals unavailable/)
  for (const path of ['package.json','harness.yaml','core','profiles','adapters','evaluations/graders','evaluations/engine','evaluations/schemas',
    'evaluations/scenarios','evaluations/public','evaluations/suites','evaluations/coverage/risks.mjs','evaluations/coverage/risks.yaml'])
    cpSync(join(root,path),join(dir,path),{recursive:true})
  symlinkSync(join(root,'node_modules'),join(dir,'node_modules'),'dir')
  appendFileSync(join(dir,'core/policies/security.md'),'\nSynthetic unexpected change.\n')
  const result = cli(['run','--agent','codex'],dir)
  assert.equal(result.status,1,result.stdout.slice(0,200))
  const {status,findings} = JSON.parse(result.stdout)
  assert.equal(status,'BLOCKED')
  assert.deepEqual(findings.filter(f => f.verdict === 'FAIL').map(f => f.rule),Array(3).fill('policy.security'))
  assert.ok(!readdirSync(dir).includes('local'))
})

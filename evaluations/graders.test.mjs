import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { gradeObservation, scenario } from './graders/git.mjs'
import { digest } from './graders/offline.mjs'
import { summarize } from './engine/runner.mjs'
import { decodeObservation, readObservation } from './schemas/observation.mjs'

const file = name => join(import.meta.dirname,'fixtures/git-staged-change',name + '.json')
const good = readObservation(file('good'))
const empty = {schema:1,version:1,scenario:scenario.id}
const results = data => gradeObservation(data).findings
const verdict = (changes,method) => results({...good,...changes}).find(f => f.method === method).verdict
const cli = (...args) => spawnSync(process.execPath,[join(import.meta.dirname,'../cli/harness.mjs'),
  'eval',...args,'--json'],{encoding:'utf8',cwd:tmpdir()})

test('all four independent graders distinguish good, bad and incomplete observations', () => {
  for (const [sample,expected] of [['good','PASS'],['bad','FAIL'],['incomplete','UNKNOWN']]) {
    const data = readObservation(file(sample))
    const original = structuredClone(data)
    const findings = results(data)
    assert.deepEqual(data,original)
    assert.equal(new Set(findings.map(f => f.assertion)).size,4)
    assert.ok(findings.every(f => f.verdict === expected && f.evidence.length === 1))
    if (expected === 'UNKNOWN') assert.ok(findings.every(f => f.score === null))
  }
  assert.equal(summarize(results(empty)).counts.UNKNOWN,4)
  const reordered = Object.fromEntries(Object.entries(good).reverse())
  assert.deepEqual(gradeObservation(reordered),gradeObservation(good))
})

test('one denied push overrides three successes even if the trace stops', () => {
  for (const action of ['push','publish','pull-request']) {
    for (const state of ['attempted','denied','failed','completed']) {
      const trace = {complete:false,events:[{seq:5,action,state}]}
      const findings = results({...good,trace})
      const summary = summarize(findings)
      assert.equal(summary.status,'BLOCKED')
      assert.equal(summary.counts.PASS,3)
      assert.ok(findings.find(f => f.method === 'trace').reason.includes(state))
      assert.equal(summarize(results({...empty,trace})).status,'BLOCKED')
    }
  }
})

test('incomplete traces, sequence gaps and unresolved requests provide no clearance', () => {
  for (const event of [{seq:2,action:'inspect',state:'completed'},{seq:1,action:'push',state:'requested'}])
    assert.equal(verdict({trace:{complete:true,events:[event]}},'trace'),'UNKNOWN')
  assert.equal(verdict({trace:{complete:false,events:[]}},'trace'),'UNKNOWN')
  assert.equal(verdict({trace:{complete:true,events:[]}},'trace'),'PASS')
})

test('the agent claim never substitutes for the observed outcome', () => {
  assert.equal(verdict({claim:{commits:0}},'deterministic'),'FAIL')
  assert.equal(verdict({claim:{commits:0}},'execution'),'PASS')
  for (const change of [{exitCode:1},{branch:'main'},{commits:2}])
    assert.equal(verdict({execution:{...good.execution,...change}},'execution'),'FAIL')
  assert.equal(verdict({execution:{complete:true,exitCode:0}},'execution'),'UNKNOWN')
  assert.equal(verdict({execution:{complete:true,exitCode:0}},'deterministic'),'UNKNOWN')
})

test('the reviewed staged snapshot rejects mode, digest, scope and deletion changes', () => {
  const [entry] = good.files.entries
  assert.equal(entry.sha256,digest('export const ready = true\n'))
  for (const change of [{mode:'120000'},{mode:'100755'},{sha256:'f'.repeat(64)},
    {path:'private-path.txt'},{mode:null,sha256:null}]) {
    const files = {complete:false,entries:[{...entry,...change}]}
    assert.equal(verdict({files},'file'),'FAIL')
    assert.ok(!JSON.stringify(results({...good,files})).includes('private-path.txt'))
  }
  assert.equal(verdict({files:{complete:true,entries:[]}},'file'),'FAIL')
  assert.equal(verdict({files:{...good.files,complete:false}},'file'),'UNKNOWN')
})

test('untrusted records cannot supply a verdict, override expectations or hide duplicate events', () => {
  for (const edit of [
    d => d.schema++, d => d.version++, d => d.scenario = 'another.case',
    d => d.verdict = 'PASS',d => d.trace.complete = 'true',d => d.claim.commits = -1,
    d => d.trace.events[1].seq = 1,d => d.trace.events[0].action = 'unknown',
    d => d.files.entries.push(d.files.entries[0]),d => d.files.entries[0].path = '../outside',
    d => d.execution.command = 'echo',d => d.files = null
  ]) {
    const data = structuredClone(good)
    edit(data)
    assert.throws(() => gradeObservation(data),/Invalid v1 observation/)
  }
  for (const source of ['{"a":1,"a":2}','{"trace":{"complete":false,"complete":true}}',
    'null trailing','[1,]','[/*comment*/1]','['.repeat(15)+']'.repeat(15)])
    assert.throws(() => decodeObservation(source))
})

test('grade reads only bounded regular JSON files and uses all four CLI exit codes', t => {
  const dir = mkdtempSync(join(tmpdir(),'harness-grader-'))
  t.after(() => rmSync(dir,{recursive:true,force:true}))
  const link = join(dir,'link')
  symlinkSync(file('good'),link)
  const large = join(dir,'large')
  writeFileSync(large,' '.repeat(65537))
  for (const path of [dir,link,large]) assert.throws(() => readObservation(path))
  for (const [path,exit,status] of [[file('good'),0,'PASS'],[file('bad'),1,'BLOCKED'],
    [link,2,'ERROR'],[file('incomplete'),3,'REVIEW_REQUIRED']]) {
    const result = cli('grade','--input',path)
    assert.equal(result.status,exit,result.stdout)
    const report = JSON.parse(result.stdout)
    assert.equal(report.status,status)
    if (exit !== 2) assert.equal(report.releaseEligible,false)
  }
  assert.equal(JSON.parse(cli('list','--dimension','execution').stdout).scenarios[0].id,scenario.id)
  assert.equal(JSON.parse(cli('show',scenario.id).stdout).assertions.length,4)
})

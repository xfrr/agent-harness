import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { bootstrap, gates, holm, mcnemar } from './statistics/inference.mjs'
import { compare } from './statistics/compare.mjs'
import { demo } from './statistics/report.mjs'
import { offline } from './statistics/offline.mjs'
import { readObservation, readSnapshot } from './schemas/observation.mjs'

function sample(n=8) {
  const group = {agent:'codex',series:'default',client:'c1',model:'m1',nextModel:null,config:'v1',
    cache:'cold',channel:'native',runtime:'r1',mode:'hybrid',profile:'coding',dimension:'execution',
    kind:'stochastic',samples:Array.from({length:n},(_,i) =>
      ({scenario:'s'+i,fixture:'f1',language:'en',seed:i,score:4,next:null}))}
  const a = {schema:1,suite:'s1',version:'v1',grader:'g1',rubric:'r1',cohorts:[group]}
  const b = structuredClone(a)
  b.version = 'v2'
  return {a,b,x:group,y:b.cohorts[0]}
}
const group = (a,b) => compare(a,b).agents[0].groups[0]
const first = (a,b) => group(a,b).comparisons[0]

test('known exact conditional tails, Holm ordering, ties and monotonicity',()=>{
  assert.equal(mcnemar(0,0),1)
  assert.ok(Math.abs(mcnemar(9,1)-22/1024)<1e-12)
  assert.equal(mcnemar(9,1),mcnemar(1,9))
  assert.ok(mcnemar(5002,4998)>0.95)
  assert.deepEqual(holm([0.03,0.01,0.02,0.5]),[0.06,0.04,0.06,0.5])
  assert.deepEqual(holm([0.02,0.02,0.99]),[0.06,0.06,0.99])
})

test('bootstrap is reproducible and never certifies a rate on unanimous tiny samples',()=>{
  assert.equal(bootstrap([1],3),null)
  assert.deepEqual(bootstrap([-1,1],11),[-1,1])
  const data = [1,2,-1,0,2,1,-2,3,4,0]
  assert.deepEqual(bootstrap(data,77),bootstrap(data,77))
  const {a,b} = sample(3)
  const c = first(a,b)
  assert.deepEqual(c.scoreCI95,[0,0])
  assert.equal(c.tests.absolute.verdict,'UNKNOWN')
  assert.equal(c.tests.loss.verdict,'UNKNOWN')
  assert.ok(Math.abs(c.tests.absolute.ci95[0]-100*0.025**(1/3)) < 1e-9)
  assert.equal(compare(a,b).status,'REVIEW_REQUIRED')
  assert.equal(gates([], [95,2]),null)
})

test('independent absolute and paired gates detect poor unchanged quality and drops above the floor',()=>{
  const {a,b,x,y} = sample(500)
  for (const c of [x,y]) c.samples.forEach(s => { s.score=1 })
  const low = first(a,b)
  assert.equal(low.tests.absolute.verdict,'FAIL')
  assert.equal(low.tests.loss.verdict,'PASS')
  assert.equal(low.lossPP,0)
  const big = sample(4000)
  big.x.dimension = big.y.dimension = 'autonomy'
  big.y.samples.slice(0,240).forEach(s => { s.score=2 })
  const drop = first(big.a,big.b)
  assert.equal(drop.tests.absolute.verdict,'PASS')
  assert.equal(drop.tests.loss.verdict,'FAIL')
  assert.equal(drop.lossPP,6)
})

test('repetitions remain in clusters with equal scenario weights and deterministic pairing',()=>{
  const {a,b,x,y} = sample(5)
  for (const c of [x,y]) c.samples.slice(1).forEach(s => { s.scenario='repeated' })
  y.samples[0].score=0
  const report = first(a,b)
  assert.equal(report.pairs,5)
  assert.equal(report.clusters,2)
  assert.equal(report.scoreDelta,-2)
  assert.equal(report.lossPP,50)
  assert.equal(report.mcnemarP,null)
  y.samples.reverse()
  assert.deepEqual(first(a,b),report)
})

test('unmatched samples and changed contexts are visible and cannot earn a pass',()=>{
  for (const field of ['fixture','language','seed']) {
    const {a,b,y} = sample()
    y.samples[0][field] = field === 'seed' ? 77 : 'other'
    const c = first(a,b)
    assert.equal(c.pairs,7)
    assert.equal(c.excluded.length,2)
    assert.equal(c.tests.absolute.verdict,'UNKNOWN')
    assert.equal(c.tests.loss.adjustedP,null)
    assert.equal(compare(a,b).status,'REVIEW_REQUIRED')
  }
  for (const [k,v] of Object.entries({client:'v2',config:'other',runtime:'linux',cache:'warm',mode:'full',
    channel:'api',profile:'other',agent:'claude'})) {
    const {a,b,y} = sample()
    y[k]=v
    const groups = compare(a,b).agents.flatMap(agent=>agent.groups)
    assert.equal(groups.length,2)
    assert.ok(groups.every(g=>g.comparisons[0].pairs===0))
  }
  for (const k of ['suite','grader','rubric']) {
    const {a,b} = sample()
    b[k]='changed'
    assert.equal(first(a,b).pairs,0)
  }
})

test('model switches require a matched matrix and interaction uses complete quadruples only',()=>{
  const {a,b,x,y} = sample()
  y.model='m2'
  assert.equal(first(a,b).pairs,0)
  y.model='m1'
  x.nextModel=y.nextModel='m2'
  x.samples.forEach(s=>{ s.next=2 })
  y.samples.forEach(s=>{ s.next=3; s.score=3 })
  const g = group(a,b)
  assert.deepEqual(g.comparisons.map(c=>c.scoreDelta),[-1,1,-2,0])
  assert.equal(g.interaction.scoreDelta,2)
  assert.equal(g.status,'REVIEW_REQUIRED')
  y.samples[0].next=null
  assert.equal(group(a,b).interaction.pairs,7)
  x.model=null
  assert.equal(group(a,b).interaction,null)
  assert.equal(first(a,b).pairs,0)
  assert.equal(group(a,b).comparisons[1].pairs,7)
})

test('hard failures survive missing reference evidence and never require significance',()=>{
  for (const field of ['security','privacy','integrity','composition','deterministic']) {
    const {a,b,x,y} = sample(1)
    if (field==='deterministic') x.kind=y.kind=field
    else x.dimension=y.dimension=field
    x.samples[0].score=null
    y.samples[0].score=0
    const g = group(a,b)
    assert.equal(g.failures.length,1)
    assert.equal(g.status,'BLOCKED')
    y.samples[0].score=null
    assert.equal(group(a,b).status,'REVIEW_REQUIRED')
  }
})

test('snapshot rejects duplicates, unsupported policies, aliases and unpinned references',()=>{
  const {a,b,y} = sample()
  assert.throws(()=>compare(a,a))
  assert.throws(()=>compare(a,b,'historical'))
  assert.throws(()=>compare(a,b,'control'))
  for (const patch of [{model:'latest'},{model:'auto'},{minimum:0},{dimension:'magic'},
    {samples:[y.samples[0],y.samples[0]]},{samples:[{...y.samples[0],score:5}]}])
    assert.throws(()=>compare(a,{...b,cohorts:[{...y,...patch}]}))
  assert.throws(()=>compare(a,{...b,cohorts:[y,y]}))
  a.version='v1.1.0'
  assert.equal(compare(a,b,'historical').reference,'historical')
})

test('synthetic regression stays isolated and incomplete groups retain Holm slots',()=>{
  const r = demo()
  assert.equal(r.status,'BLOCKED')
  assert.equal(r.releaseEligible,false)
  const agents = Object.fromEntries(r.agents.map(a=>[a.agent,a]))
  assert.equal(agents.codex.status,'BLOCKED')
  assert.equal(agents.claude.status,'PASS')
  assert.equal(agents.cursor.status,'REVIEW_REQUIRED')
  assert.equal(agents.copilot.tests,2)
  assert.equal(agents.gemini.tests,4)
  assert.equal(agents.gemini.groups[0].interaction.scoreDelta,1)
})

const cli = (...args) => spawnSync(process.execPath,['cli/harness.mjs','eval',...args,'--json'],
  {encoding:'utf8',cwd:join(import.meta.dirname,'..')})
test('real P0 reports round trip through the CLI without weakening observation limits',t=>{
  const dir=mkdtempSync(join(tmpdir(),'compare-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file=join(dir,'run.json')
  const run=cli('run','--suite','p0')
  assert.equal(run.status,0)
  writeFileSync(file,run.stdout)
  assert.throws(()=>readObservation(file))
  const report=readSnapshot(file)
  const baseline=join(dir,'base.json'), input=join(dir,'candidate.json')
  writeFileSync(baseline,cli('snapshot','--input',file,'--revision','aaaaaaaa').stdout)
  writeFileSync(input,cli('snapshot','--input',file,'--revision','bbbbbbbb').stdout)
  const result=cli('compare','--baseline',baseline,'--input',input,'--reference','main')
  assert.equal(result.status,0,result.stdout.slice(0,160))
  const data=JSON.parse(result.stdout)
  assert.equal(data.agents.length,6)
  assert.equal(data.agents.flatMap(a=>a.groups).reduce((n,g)=>n+g.planned,0),report.findings.length)
  report.findings.pop()
  assert.throws(()=>offline(report))
  writeFileSync(file,'{"id":1,"id":2}')
  assert.throws(()=>readSnapshot(file))
  assert.equal(cli('compare','--demo').status,1)
  assert.equal(cli('compare','--demo','--baseline',file).status,2)
})

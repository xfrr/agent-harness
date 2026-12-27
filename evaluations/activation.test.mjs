import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { compose } from '../cli/engine.mjs'
import { instructions } from '../cli/metadata.mjs'
import { activation, decide, selection } from '../cli/activation.mjs'

const root = join(import.meta.dirname, '..')
const run = context => compose({root, project:root, profile:'coding', context})
const cli = (...args) => spawnSync(process.execPath,[join(root,'cli/harness.mjs'),...args],
  {cwd:root,encoding:'utf8'})
const ids = context => run(context).rules.map(r => r.id)

test('full composition remains backward compatible, selected output only has active rules',()=>{
  assert.equal(run().rules.filter(r => r.candidates.some(c => c.layer === 'profile')).length,113)
  const base = ids({})
  for (const id of ['git.message','dependencies.go','performance.cache']) {
    assert.ok(ids().includes(id))
    assert.ok(!base.includes(id))
  }
  for (const id of ['git.workspace','docs.updates','architecture.evolution','coding.tests'])
    assert.ok(base.includes(id))
})

test('all restrictions survive every module condition, including a nonmatching module',()=>{
  const restrictions = context => run(context).rules.filter(r=>r.strategy==='restrict')
    .map(r=>[r.id,r.active])
  const expected = restrictions()
  assert.equal(expected.length,11)
  for (const context of [{},{files:['go.mod']},{tasks:['commit']},{tasks:['other']}])
    assert.deepEqual(restrictions(context),expected)
  const task = '---\nversion: 1\nrules:\n  git.sensitive: {scope: autonomy, strategy: restrict}\n---\n# Task\n## git.sensitive\nAdditional limit'
  const result = compose({root,project:root,task,context:{}})
  assert.equal(result.rules.find(r=>r.id==='git.sensitive').active.length,2)
})

test('module and rule filters intersect, alternatives within a list are OR',()=>{
  const commit = ids({tasks:['commit']})
  assert.ok(commit.includes('git.message') && !commit.includes('git.review'))
  const review = ids({tasks:['review','commit'],files:['go.work']})
  assert.ok(['git.review','git.message','dependencies.go'].every(id=>review.includes(id)))
  assert.ok(!ids({files:['other/go.mod']}).includes('dependencies.go'))
  const mod = activation({activation:'conditional',when:{files:['go.mod']}})
  const rule = activation({activation:'on-demand',when:{tasks:['lint']}})
  for (const files of [[],['go.mod']]) for (const tasks of [[],['lint']])
    assert.equal(decide(mod,rule,'merge',selection({files,tasks})).enabled,!!(files.length && tasks.length))
})

test('inactive overrides fall back to eligible lower layers',()=>{
  const task = '---\nversion: 1\nrules:\n  checks.depth: {scope: verification, strategy: override, activation: conditional, when: {files: [go.mod]}}\n---\n# Task\n## checks.depth\nGo checks'
  const depth = files => compose({root,project:root,task,context:{files}}).rules.find(r=>r.id==='checks.depth')
  assert.equal(depth([]).candidates[0].status,'inactive')
  assert.equal(depth([]).candidates[1].status,'winner')
  assert.deepEqual(depth(['go.mod']).active,['Go checks'])
})

test('malformed gates and attempts to condition restrictions fail validation',()=>{
  for (const entry of [
    {activation:'sometimes'}, {activation:null}, {activation:'always',when:{}},
    {activation:'conditional'}, {activation:'conditional',when:{files:['../x']}},
    {activation:'on-demand',when:{tasks:[]}}, {activation:'on-demand',when:{files:['x']}},
    {activation:'on-demand',when:{tasks:['a','a']}}
  ]) assert.throws(()=>activation(entry))
  for (const [layer,id,scope] of [['policies','policy.security','global'],['profile','git.authorization','autonomy']]) {
    const text = '---\nversion: 1\nrules:\n  '+id+': {scope: '+scope+', strategy: restrict, activation: on-demand, when: {tasks: [git]}}\n---\n# T\n## '+id+'\nLimit'
    assert.throws(()=>instructions(text,layer,{autonomy:['profile']}),/always/)
  }
})

test('CLI explains omitted rules and keeps session selectors away from shared sync',()=>{
  const trace = cli('explain','git.message','--intent','review','--json')
  assert.equal(trace.status,0,trace.stderr)
  const candidate = JSON.parse(trace.stdout)[0].candidates[0]
  assert.equal(candidate.status,'inactive')
  assert.match(candidate.reason,/rule tasks unmatched/)
  const result = cli('compose','--file','go.mod','--intent','commit')
  assert.equal(result.status,0,result.stderr)
  assert.match(result.stdout,/## dependencies.go/)
  assert.match(result.stdout,/## git.message/)
  assert.doesNotMatch(result.stdout,/## git.review/)
  assert.equal(cli('compose','--shared','--select').status,2)
  assert.equal(cli('sync','--intent','review','--dry-run').status,2)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { budget, limits } from './budget.mjs'
import { fixture } from './fixtures.mjs'
import { verifyContract } from './contract.mjs'

const root = join(import.meta.dirname,'..')
function temporary(t) {
  const dir = mkdtempSync(join(tmpdir(),'budget-test-'))
  t.after(() => rmSync(dir,{recursive:true,force:true}))
  return dir
}

test('repository and generated projects respect all source and delivery budgets', t => {
  const dir = temporary(t)
  const actual = budget(root)
  assert.ok(actual.ok,JSON.stringify(actual.checks.filter(c => c.remaining < 0)))
  for (const mode of ['progressive','hybrid','full']) {
    const {project} = fixture(dir,'mono',mode)
    const result = budget(project)
    assert.equal(result.mode,mode)
    assert.equal(result.ok,true)
    assert.equal(result.checks.filter(c => c.kind === 'initial').length,5)
    assert.equal(result.checks.find(c => c.kind === 'profile').used,
      actual.checks.find(c => c.kind === 'profile').used)
    assert.equal(result.checks.some(c => c.kind === 'skill' && c.name === 'git'),mode === 'progressive')
  }
})

test('budget CLI fails on invalid limits and reports excess without changing files', t => {
  const dir = temporary(t)
  const path = join(dir,'limits.yaml')
  const {project} = fixture(dir,'node','progressive')
  const run = config => {
    writeFileSync(path,JSON.stringify(config))
    return spawnSync(process.execPath,[join(import.meta.dirname,'check-budget.mjs'),
      '--project',project,'--limits',path,'--json'],{encoding:'utf8'})
  }
  assert.equal(run({...limits(),core:-1}).status,2)
  assert.equal(run({...limits(),typo:100}).status,2)
  const result = run({...limits(),core:1,profile:1,initial:{...limits().initial,progressive:1},
    overrides:{module:{'modules/git':1},skill:{git:1}}})
  assert.equal(result.status,1)
  const failed = JSON.parse(result.stdout).checks.filter(c => c.remaining < 0)
  assert.deepEqual(failed.map(c => c.kind),['core','profile','module',...Array(5).fill('initial'),'skill'])
  assert.equal(budget(project).ok,true)
})

test('a change to mandatory text is detected even if both modes agree', t => {
  const {plan} = fixture(temporary(t),'node','full')
  verifyContract(plan)
  plan.traces.find(r => r.strategy === 'restrict').candidates[0].body += ' changed'
  assert.throws(() => verifyContract(plan),/restrictions/)
})

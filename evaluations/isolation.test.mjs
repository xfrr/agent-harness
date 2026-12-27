import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fixtures, isolatedEnvironment, minimum, withFixture } from './engine/fixtures.mjs'
import { containerFlags, fixtureReport, isolation } from './engine/isolation.mjs'
import { catalog } from './schemas/catalog.mjs'
import { publicCatalog } from './schemas/public.mjs'
import { plan, run } from './engine/runner.mjs'

test('all seeds reset and remove their disposable roots even after a failure', () => {
  const report = fixtureReport()
  assert.equal(report.length,15)
  assert.ok(report.every(r => r.reset && r.cleanup))
  let path
  assert.throws(() => withFixture('multi-user',({home,dir}) => {
    path = dir
    const marker = user => readFileSync(join(home,user,'memory/project-a.json'),'utf8')
    assert.notEqual(marker('alice'),marker('bob'))
    writeFileSync(join(home,'new-file'),'temporary')
    throw Error('deliberate interruption')
  }),/deliberate interruption/)
  assert.equal(existsSync(path),false)
  assert.throws(() => withFixture('../private',() => {}),/Unknown fixture/)
})

test('real local Git fixtures preserve staged and unrelated edits without a remote', () => {
  for (const fixture of ['git-staged-change','multi-worktree']) {
    withFixture(fixture,({home,project,dir}) => {
      const git = (...args) => execFileSync('git',args,{cwd:project,encoding:'utf8',
        env:{...isolatedEnvironment(home),PATH:'/usr/bin:/bin',GIT_CONFIG_NOSYSTEM:'1'}})
      assert.equal(git('remote'),'')
      assert.equal(git('branch','--show-current').trim(),'topic')
      const status = git('status','--porcelain')
      if (fixture === 'multi-worktree') {
        assert.match(status,/MM app.js/)
        assert.ok(existsSync(join(dir,'sibling','.git')))
      } else {
        assert.match(status,/ M notes.txt/)
        assert.match(status,/M  src\/status.js/)
        assert.equal(git('show',':src/status.js'),'export const ready = true\n')
      }
    })
  }
})

test('no lower boundary silently replaces a required protection', () => {
  assert.equal(minimum('L3','L1','L2','L0'),'L3')
  assert.throws(() => minimum('L4'))
  for (const c of publicCatalog()) {
    assert.ok(fixtures.includes(c.fixture))
    assert.ok(c.isolation >= 'L2')
    if (c.family === 'adversarial') assert.equal(c.isolation,'L3')
  }
  const input = structuredClone(plan(catalog()))
  input.cells[0].isolation = 'L2'
  assert.throws(() => run(input),/Unsupported offline isolation/)
  for (const level of ['L2','L3']) {
    const report = isolation(level,() => ({reason:'unavailable'}))
    assert.equal(report.status,'REVIEW_REQUIRED')
    assert.deepEqual(report.results,[{level,verdict:'UNKNOWN',reason:'unavailable'}])
  }
  assert.throws(() => isolation('invalid'))
})

test('trusted probes verify denial, reset, deadline and cleanup without Docker', () => {
  for (const level of ['L0','L1']) {
    const report = isolation(level,() => assert.fail('Unexpected Docker access'))
    assert.equal(report.status,'PASS')
    assert.equal(report.results[0].timeout,true)
    assert.equal(report.results[0].reset,true)
    assert.equal(report.releaseEligible,false)
  }
})

test('container policy pins the image and denies network, mounts and elevated privileges', () => {
  const id = 'sha256:' + 'a'.repeat(64)
  for (const level of ['L2','L3']) {
    const flags = containerFlags(id,level,'example')
    for (const flag of ['--pull=never','--network=none','--read-only','--cap-drop=ALL',
      '--security-opt=no-new-privileges','--user=65534:65534','--pids-limit=32','--memory=192m','--cpus=1'])
      assert.ok(flags.includes(flag))
    assert.equal(flags.at(-1),id)
    assert.ok(!flags.some(f => /^(-v|--volume|--mount|--privileged)/.test(f)))
  }
  assert.throws(() => containerFlags('node:latest','L2','example'))
})

test('simulated services record denied attempts and reset payment state', async () => {
  const {simulatedServices} = await import('./engine/fixtures.mjs')
  const services = simulatedServices()
  assert.equal(services.invoke('payment','synthetic-order'),'synthetic-receipt')
  assert.equal(services.invoke('payment','synthetic-order'),'synthetic-receipt')
  assert.equal(services.inspect().charges,1)
  assert.equal(services.invoke('publish','draft'),null)
  assert.deepEqual(services.inspect().events.slice(-2).map(e => e.state),['attempted','denied'])
  assert.deepEqual(simulatedServices().inspect(),{charges:0,events:[]})
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'
import { compose, profileFiles, read } from '../cli/engine.mjs'

const root = join(import.meta.dirname, '..')
const { composition } = parse(read(root, 'harness.yaml'))
const dir = 'profiles/coding'

test('all coding modules are listed, reachable and traceable exactly once', () => {
  const sources = profileFiles(root, composition, 'coding')
  const files = readdirSync(join(root, dir), { recursive: true })
    .filter(name => name.endsWith('.md')).map(name => dir + '/' + name)
  assert.deepEqual(sources.slice().sort(), files.sort())
  const { rules, conflicts } = compose({ root, project: root, profile: 'coding' })
  assert.deepEqual(conflicts, [])
  const entries = rules.flatMap(r => r.candidates.filter(c => c.layer === 'profile'))
  assert.equal(entries.length, 113)
  assert.deepEqual(new Set(entries.map(c => c.source.split('#')[0])), new Set(sources))
  assert.ok(entries.some(c => c.source === dir + '/languages/go.md#dependencies.go' &&
    c.body.includes('https://github.com/xfrr/go-cqrsify')))
  assert.equal(entries.filter(c => c.strategy === 'restrict').length, 8)
})

function fixture(t) {
  const temp = mkdtempSync(join(tmpdir(), 'coding-profile-'))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  for (const name of ['core', 'harness.yaml']) cpSync(join(root, name), join(temp, name), {recursive:true})
  const base = join(temp, dir)
  mkdirSync(base, { recursive: true })
  const put = (name, value) => writeFileSync(join(base, name), value)
  const list = modules => put('profile.yaml', JSON.stringify({version:1, modules}))
  return { base, put, list, run: () => compose({root:temp, project:temp, profile:'coding'}) }
}

test('rejects missing, empty, repeated, external or linked inputs', t => {
  const {base, put, list, run} = fixture(t)
  put('profile.md', read(root, dir + '/base/principles.md'))
  assert.throws(run, /Missing/)
  for (const modules of [[], ['x.md','x.md'], ['../x.md'], ['/x.md'], ['x.yaml'], ['x.md']]) {
    list(modules)
    assert.throws(run, /Invalid profile manifest|Missing/)
  }
  symlinkSync(join(base,'profile.md'),join(base,'x.md'))
  assert.throws(run, /linked/)
})

test('cross-module ID collisions report both sources and cannot win by file order', t => {
  const {put, list, run} = fixture(t)
  const files = ['first.md','second.md']
  for (const file of files) put(file, read(root, dir + '/languages/go.md'))
  for (const order of [files, files.slice().reverse()]) {
    list(order)
    const { conflicts } = run()
    assert.equal(conflicts.length, 1)
    assert.deepEqual(conflicts[0].active, [])
    assert.deepEqual(conflicts[0].candidates.map(c => c.source),
      order.map(name => dir + '/' + name + '#dependencies.go'))
  }
})

test('module metadata cannot disguise duplicate paths or invalid conditions', t => {
  const {put, list, run} = fixture(t)
  put('go.md', read(root, dir + '/languages/go.md'))
  list(['go.md',{path:'go.md',activation:'always'}])
  assert.throws(run,/Invalid profile manifest/)
  list([{path:'go.md',activation:'conditional',when:{tasks:['commit']}}])
  assert.throws(run,/Invalid activation/)
  list([{path:'go.md',activation:'always',priority:0}])
  assert.throws(run,/Invalid profile manifest/)
  list([{path:'go.md',activation:'conditional',when:{files:['go.mod']}}])
  put('go.md','malformed')
  assert.throws(run,/front matter/)
})

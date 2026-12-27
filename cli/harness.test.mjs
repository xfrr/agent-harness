import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'rules-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return {
    run: mode => spawnSync(process.execPath, [join(import.meta.dirname, 'harness.mjs'), mode, dir]).status,
    put: (name, text) => writeFileSync(join(dir, name), text),
    get: name => readFileSync(join(dir, name), 'utf8'),
    dir
  }
}

test('sync preserves local notes and updates all three targets', t => {
  const { run, put, get } = fixture(t)
  assert.equal(run('sync'), 2)
  put('AGENTS.md', 'Uno')
  put('CLAUDE.md', 'Local')
  assert.equal(run('check'), 1)
  assert.equal(get('CLAUDE.md'), 'Local')
  assert.equal(run('sync'), 0)
  put('AGENTS.md', 'Dos')
  assert.equal(run('sync'), 0)
  assert.equal(run('check'), 0)
  assert.ok(get('CLAUDE.md').startsWith('Local'))
  for (const file of ['CLAUDE.md','GEMINI.md','.github/copilot-instructions.md']) {
    assert.match(get(file), /Dos/)
    assert.doesNotMatch(get(file), /Uno/)
  }
})

test('conflicts prevent earlier writes', t => {
  const { run, put, get } = fixture(t)
  put('AGENTS.md', 'Uno')
  run('sync')
  put('GEMINI.md', get('GEMINI.md').replace('Uno', 'Local'))
  put('AGENTS.md', 'Dos')
  assert.equal(run('sync'), 2)
  assert.match(get('CLAUDE.md'), /Uno/)
})

test('rejects linked directories', t => {
  const { run, put, dir } = fixture(t)
  put('AGENTS.md', 'Uno')
  symlinkSync(dir, join(dir, '.github'))
  assert.equal(run('sync'), 2)
})

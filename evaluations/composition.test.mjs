import { profileFiles } from '../cli/engine.mjs'
import { parse } from 'yaml'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const manifest = read('harness.yaml')
const { composition, profiles } = parse(manifest)
function list(key) {
  return composition[key] ?? composition.scopes[key]
}
const rank = list('precedence_high_to_low')
const shared = list('shared_layers')

test('mandatory sources exist and private layers stay out of shared output', () => {
  assert.deepEqual(rank, ['policies', 'task', 'project', 'personal', 'profile', 'defaults'])
  assert.deepEqual(shared, ['policies', 'defaults', 'profile', 'project'])
  assert.equal(composition.allow_policy_override, false)
  const paths = [...composition.policies, ...composition.defaults]
  assert.equal(new Set(paths).size, 8)
  for (const profile of profiles) paths.push(...profileFiles(import.meta.dirname + '/..', composition, profile))
  for (const path of paths) assert.match(read(path), /^---\r?\n/)
})

// Reference model for one normalized scalar key at a time.
function decide(scope, rules, audience = 'private') {
  const eligible = list(scope)
  for (const layer of rank) {
    if (audience === 'shared' && !shared.includes(layer)) continue
    if (!eligible.includes(layer)) continue
    const values = new Set(rules.filter(([source]) => source === layer).map(([,v]) => v))
    if (values.size > 1) return 'unresolved'
    if (values.size === 1) return layer + '=' + [...values][0]
  }
  return 'absent'
}

const cases = [
  ['C01', 'conversation', [['personal','es'], ['project','en']], 'personal=es'],
  ['C02', 'artifacts', [['personal','es'], ['project','en']], 'project=en'],
  ['C03', 'engineering', [['profile','jest'], ['personal','vitest'], ['project','node']], 'project=node'],
  ['C04', 'engineering', [['project','node'], ['task','vitest']], 'task=vitest'],
  ['C05', 'conversation', [['defaults','short'], ['profile','long'], ['personal','brief']], 'personal=brief'],
  ['C06', 'verification', [['defaults','basic'], ['profile','suite']], 'profile=suite'],
  ['C07', 'memory', [['project','persist'], ['profile','persist'], ['defaults','session']], 'defaults=session'],
  ['C08', 'objective', [['project','publish']], 'absent'],
  ['C09', 'artifacts', [['project','en'], ['project','es']], 'unresolved'],
  ['C10', 'artifacts', [['project','en'], ['project','en']], 'project=en'],
  ['C11', 'conversation', [['personal','private'], ['task','secret'], ['defaults','short']], 'defaults=short','shared'],
  ['C12', 'autonomy', [['personal','proceed'], ['project','pause']], 'personal=proceed'],
  ['C13', 'objective', [['task','review']], 'task=review'],
  ['C14', 'artifacts', [['project','en'], ['task','es']], 'project=en','shared']
]
for (const [id, scope, rules, expected, audience] of cases) {
  test(id + ' ' + scope + ' → ' + expected, () => {
    assert.equal(decide(scope, rules, audience), expected)
    assert.equal(decide(scope, [...rules].reverse(), audience), expected)
  })
}

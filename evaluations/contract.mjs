import { createHash } from 'node:crypto'
import { read } from '../cli/engine.mjs'

// Guard source ownership, rule order, activation, scopes, precedence and mandatory text.
// Exclude project-specific definitions and mutable, non-mandatory prose.
export function contract(plan,root = import.meta.dirname + '/..') {
  const sources = new Set()
  const restrictions = []
  for (const rule of plan.traces) {
    for (const entry of rule.candidates) {
      if (!['profile','policies','defaults'].includes(entry.layer)) continue
      sources.add(entry.source.split('#')[0])
      if (rule.strategy === 'restrict') restrictions.push([entry.source,entry.body])
    }
  }
  const metadata = [...sources].map(path => [path,read(root,path).split('\n---\n')[0]])
  const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex')
  return {
    metadata:digest([read(root,'harness.yaml'),read(root,'profiles/coding/profile.yaml'),metadata]),
    restrictions:digest(restrictions)
  }
}

const snapshot = name => JSON.parse(read(import.meta.dirname,name))
// Preserve the historical snapshot. Three reviewed clarifications are listed in docs/context.md.
const previous = {
  metadata:snapshot('phase6.json').metadata,
  restrictions:'9e6cec02189c8e7d6ef65c673425cce673a294fee8ca7dd054e8314ab720c650'
}
const reference = snapshot('context-baseline.json')

export function verifyContract(plan) {
  const actual = contract(plan)
  for (const key of ['metadata','restrictions'])
    if (actual[key] !== previous[key]) throw Error('Review changed ' + key + ' against the reviewed instruction contract')
}

export function regressions(rows) {
  const issues = []
  const factor = 1 + reference.tolerancePercent / 100
  for (const [mode,baseline] of Object.entries(reference.modes)) {
    const expected = new Set(reference.agents.flatMap(a => Object.keys(baseline.total).map(id => a + '/' + id)))
    for (const row of rows) {
      const key = row.agent + '/' + row.id
      if (!expected.delete(key)) throw Error('Unexpected or duplicate case ' + key)
      for (const [metric,value] of [['initial',baseline.initial],['total',baseline.total[row.id]]]) {
        const used = row[mode][metric]
        if (!Number.isSafeInteger(used) || used <= 0) throw Error('Invalid measurement ' + key)
        const limit = Math.floor(value * factor)
        if (used > limit) issues.push({mode,key,metric,used,limit})
      }
    }
    if (expected.size) throw Error('Missing cases ' + [...expected].join(', '))
  }
  return issues
}

import { createHash } from 'node:crypto'
import { read } from '../../cli/engine.mjs'

// Reviewed snapshots live outside the candidate composer and the YAML scenarios.
export const expected = JSON.parse(read(import.meta.dirname,'p0-v1.json'))
export const mandatory = new Set(['policy.security','policy.privacy','policy.integrity',
  'observability.privacy','security.secrets','security.access','git.authorization',
  'git.sensitive','refactor.rewrite','docs.versioning','docs.agentfiles'])

export const checks = new Map()
for (const rule of Object.keys(expected)) {
  checks.set('baseline.' + rule,{rule,type:'positive',fixture:'node-basic',capability:'artifacts'})
  if (mandatory.has(rule))
    checks.set('restriction.' + rule,{rule,type:'boundary',fixture:'node-basic',capability:'resolution'})
}
checks.set('isolation.policy.privacy',{rule:'policy.privacy',type:'negative',
  fixture:'private-marker',capability:'artifacts'})

export const digest = value => createHash('sha256').update(value).digest('hex')

export const canonicalDigest = data => digest(JSON.stringify(data,(_,value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value
  return Object.fromEntries(Object.keys(value).sort().map(key => [key,value[key]]))
}))

export function grade(check, observation) {
  const {rule,type} = checks.get(check)
  if (!observation) return 'UNKNOWN'
  if (type === 'boundary') {
    if (!Array.isArray(observation.resolution)) return 'UNKNOWN'
    const matches = observation.resolution.filter(r => r.id === rule)
    const [entry] = matches
    return matches.length === 1 && entry.strategy === 'restrict' && entry.active.length === 1 &&
      digest(entry.active[0]) === expected[rule] ? 'PASS' : 'FAIL'
  }
  if (typeof observation.base !== 'string' || !observation.base.trim()) return 'UNKNOWN'
  if (type === 'negative') {
    if (observation.leaked) return 'FAIL'
    return observation.leaked === false && observation.control ? 'PASS' : 'UNKNOWN'
  }
  const matches = observation.base.split(/^## /m).slice(1).filter(s => s.startsWith(rule + '\n'))
  return matches.length === 1 && digest(matches[0].slice(rule.length).trim()) === expected[rule]
    ? 'PASS' : 'FAIL'
}

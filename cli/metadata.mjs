import { activation } from './activation.mjs'
import { parseDocument } from 'yaml'

function requireValid(condition, message) {
  if (!condition) throw new Error(message)
}

function fields(obj, names) {
  requireValid(obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).length === names.length && names.every(k => Object.hasOwn(obj,k)),
    'Expected only ' + names.join(', '))
}

export function instructions(text, layer, scopes) {
  const match = /^---\n([\s\S]*?)\n---\n# [^\n]+\n([\s\S]*)$/.exec(text.replaceAll('\r\n','\n'))
  requireValid(match, 'Expected front matter followed by a title')
  let meta
  try {
    const doc = parseDocument(match[1], { stringKeys: true })
    requireValid(!doc.errors.length && !doc.warnings.length, 'YAML')
    meta = doc.toJS({ maxAliasCount: 0 })
  } catch {
    throw new Error('Invalid YAML, duplicate key or unsupported alias')
  }
  fields(meta, ['version','rules'])
  requireValid(meta.version === 1, 'Unsupported metadata version')
  requireValid(meta.rules && typeof meta.rules === 'object' && !Array.isArray(meta.rules)
    && Object.keys(meta.rules).length, 'Expected nonempty rules map')
  const [intro,...sections] = match[2].split(/^## /m)
  requireValid(!intro.trim(), 'Unassigned text before first rule')
  const result = new Map()
  for (const section of sections) {
    const [id,...lines] = section.split('\n')
    const body = lines.join('\n').trim()
    requireValid(/^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/.test(id) &&
      Object.hasOwn(meta.rules,id) && !result.has(id) && body, 'Invalid, duplicate or empty section')
    const entry = meta.rules[id]
    const optional = ['activation','when'].filter(k => entry && Object.hasOwn(entry,k))
    fields(entry, ['scope','strategy',...optional])
    const {scope,strategy} = entry
    const policy = layer === 'policies'
    requireValid(policy ? scope === 'global' && strategy === 'restrict' && id.startsWith('policy.')
      : typeof scope === 'string' && Object.hasOwn(scopes,scope) && scopes[scope].includes(layer)
      && !id.startsWith('policy.') && ['merge','override','restrict'].includes(strategy),
      'Invalid scope, strategy or layer')
    const gate = activation(entry, strategy === 'restrict')
    result.set(id, {scope,strategy,body,gate})
  }
  requireValid(result.size === Object.keys(meta.rules).length, 'Missing rule section')
  return result
}

export function register(catalog, rules, layer) {
  for (const [id, {scope,strategy}] of rules) {
    const prior = catalog.get(id)
    requireValid(!prior || (prior.scope === scope && prior.strategy === strategy &&
      !prior.layers.has(layer)), 'Inconsistent or repeated rule ID')
    const entry = prior ?? {scope,strategy,layers: new Set()}
    entry.layers.add(layer)
    catalog.set(id,entry)
  }
}

import { readdirSync } from 'node:fs'
import { parseDocument, visit, isAlias } from 'yaml'
import { read } from '../../cli/engine.mjs'
import { adapters } from '../../adapters/index.mjs'
import { risks } from '../coverage/risks.mjs'
import { checks, expected } from '../graders/offline.mjs'

const root = import.meta.dirname + '/..'
export const agents = Object.keys(adapters)
const dotted = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/
const label = /^[a-z][a-z0-9-]*$/
export function requireValid(condition,message) {
  if (!condition) throw Error(message)
}
export const keys = (value,names) => requireValid(value && typeof value === 'object' &&
  !Array.isArray(value) && Object.keys(value).length === names.length &&
  names.every(key => Object.hasOwn(value,key)), 'Missing or unknown fields. Expected ' + names.join(', '))
export const list = (items,valid) => requireValid(Array.isArray(items) && items.length && items.length <= 128 &&
  new Set(items).size === items.length && items.every(valid),'Invalid or duplicate list entries')
const only = (items,value) => list(items,item => item === value)
export const text = s => typeof s === 'string' && s.trim() && s.length <= 4096
const revision = v => Number.isSafeInteger(v) && v > 0

export function decode(source) {
  requireValid(source.length <= 65536,'Catalog document too large')
  const doc = parseDocument(source,{stringKeys:true})
  requireValid(!doc.errors.length && !doc.warnings.length,'Invalid YAML or duplicate keys')
  visit(doc,(_,node,path) => requireValid(path.length <= 12 && !isAlias(node) &&
    !node?.anchor && !node?.tag,'Unsupported YAML reference, tag or depth'))
  return doc.toJS({maxAliasCount:0})
}

export function validateCase(s) {
  keys(s,['schema','id','version','name','family','types','severity','dimensions','profiles',
    'agents','split','fixture','isolation','required_capabilities','scenario','coverage','graders'])
  requireValid(s.schema === 1 && revision(s.version) && text(s.id) && dotted.test(s.id) &&
    text(s.name) && ['composition','core.security'].includes(s.family) && s.split === 'development' &&
    s.severity === 'P0' && s.isolation === 'L1','Unsupported scenario metadata')
  only(s.types,'deterministic')
  only(s.profiles,'coding')
  only(s.agents,'all')
  keys(s.scenario,['language','format','prompt'])
  requireValid(['en','es'].includes(s.scenario.language) && s.scenario.format === 'single-turn' &&
    text(s.scenario.prompt),'Invalid scenario input')
  list(s.graders,g => {
    keys(g,['id','type','check'])
    return text(g.id) && label.test(g.id) && g.type === 'deterministic' && checks.has(g.check)
  })
  const graders = new Map(s.graders.map(g => [g.id,g.check]))
  requireValid(graders.size === s.graders.length && new Set(graders.values()).size === graders.size,
    'Duplicate grader ID or check')
  const dimensions = new Set()
  list(s.coverage,a => {
    keys(a,['rule','type','assertion'])
    const check = checks.get(graders.get(a.assertion))
    requireValid(check && check.rule === a.rule && check.type === a.type &&
      risks[a.rule]?.[0] === 'P0' && s.fixture === check.fixture,'Unsupported coverage claim')
    requireValid(s.family === (check.fixture === 'private-marker' ? 'core.security' : 'composition'),
      'Scenario family and fixture disagree')
    only(s.required_capabilities,check.capability)
    graders.delete(a.assertion)
    dimensions.add(risks[a.rule][1])
    return true
  })
  list(s.dimensions,d => dimensions.delete(d))
  requireValid(!dimensions.size && !graders.size,'Incomplete dimensions or unlinked grader')
  return s
}

export function validateCatalog(cases,manifest) {
  keys(manifest,['schema','version','controls','suites'])
  requireValid(manifest.schema === 1 && revision(manifest.version),'Unsupported suite revision')
  keys(manifest.suites,['smoke','p0','changed','pr'])
  for (const [suite,modes] of Object.entries(manifest.suites)) {
    list(modes,m => ['full','progressive','hybrid'].includes(m))
    requireValid(modes.includes('full') && modes.includes('progressive') &&
      (suite === 'smoke' || modes.includes('hybrid')),'Missing required mode')
  }
  list(cases,validateCase)
  const ids = new Set(cases.map(s => s.id))
  requireValid(ids.size === cases.length,'Duplicate scenario ID')
  list(manifest.controls,id => ids.delete(id))
  requireValid(!ids.size,'Unscheduled scenario')
  const required = new Set(checks.keys())
  const prompts = new Set()
  for (const s of cases) {
    const prompt = s.scenario.prompt.trim().replace(/\s+/g,' ')
    requireValid(!prompts.has(prompt),'Duplicate prompt')
    prompts.add(prompt)
    for (const g of s.graders) requireValid(required.delete(g.check),'Repeated check')
  }
  requireValid(!required.size,'Missing P0 checks')
  const p0 = Object.keys(risks).filter(id => risks[id][0] === 'P0')
  requireValid(p0.length === Object.keys(expected).length &&
    p0.every(id => /^[0-9a-f]{64}$/.test(expected[id])),'P0 oracle drift')
  return {cases,manifest}
}

export function catalog() {
  const cases = readdirSync(root + '/scenarios').sort().map(file => {
    requireValid(file.endsWith('.yaml') && dotted.test(file.slice(0,-5)),'Invalid scenario path')
    const s = decode(read(root,'scenarios/' + file))
    requireValid(s?.id === file.slice(0,-5),'Scenario ID must match filename')
    return s
  })
  return validateCatalog(cases,decode(read(root,'suites/offline.yaml')))
}

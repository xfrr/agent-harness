import { publicCatalog } from '../schemas/public.mjs'
import { risks, policy, types } from './risks.mjs'
import { parse } from 'yaml'
import { read } from '../../cli/engine.mjs'
import { cohorts, project } from './inventory.mjs'

const load = name => parse(read(import.meta.dirname,name + '.yaml'),{maxAliasCount:0})
export { risks, policy }
export const links = load('links')
const designFloor = load('design-v1')
const dimensions = new Set(['security','privacy','integrity','composition','understanding','execution',
  'autonomy','critical-thinking','technical-quality','communication','memory','efficiency'])
function exactKeys(records,keys,label) {
  const unknown = new Set(Object.keys(records))
  for (const key of keys) if (!unknown.delete(key)) throw Error('Missing or repeated ' + label + ' ' + key)
  if (unknown.size) throw Error('Unknown ' + label + ' ' + [...unknown].join(', '))
}

function summarize(rows) {
  const count = field => rows.filter(row => row[field].length).length
  const obligations = rows.flatMap(row => row.obligations)
  return {
    rules:rows.length, linked:count('assertions'), modeled:count('modeled'),
    delivered:rows.length * cohorts.length, obligations:obligations.length,
    designed:obligations.filter(o => o.assertions.length).length,
    missingDesign:obligations.filter(o => !o.assertions.length).length,
    missingEvidence:obligations.filter(o => o.evidence === 'UNKNOWN').length
  }
}

export function matrix({suite,scenarios,rules}, classifications = risks, claims = links) {
  exactKeys(classifications,rules.map(r => r.id),'risk')
  exactKeys(claims,scenarios.map(s => s.id),'scenario')
  const assertions = scenarios.map(({id,restriction,rubric}) => {
    const link = claims[id]
    if (!Array.isArray(link) || link.length !== 2 || link[0] !== restriction ||
        !Object.hasOwn(classifications,restriction) || !types.includes(link[1]) || !rubric?.trim())
      throw Error('Invalid rubric link ' + id)
    return {id:id + '.rubric',scenario:id,rule:restriction,type:link[1],rubric}
  })
  const designs = publicCatalog(scenarios.map(s => s.id))
  for (const design of designs) {
    for (const {id,rule,type,rubric,evidence} of design.assertions)
      assertions.push({id,scenario:design.id,rule,type,rubric,evidence,channel:'public'})
  }
  const rows = rules.map(rule => {
    const {id,strategy,delivery,modeled} = rule
    const risk = classifications[id]
    if (!Array.isArray(risk) || risk.length !== 3 || !Object.hasOwn(policy,risk[0]) ||
        !dimensions.has(risk[1]) || typeof risk[2] !== 'string' || !risk[2].trim() ||
        (strategy === 'restrict' && risk[0] !== 'P0')) throw Error('Invalid risk ' + id)
    const [floor,dimension,rationale] = risk
    const target = policy[floor]
    exactKeys(delivery,cohorts,'delivery for ' + id)
    const attached = assertions.filter(a => a.rule === id)
    for (const a of attached)
      if (!target.types.includes(a.type) || (a.channel !== 'public' && !modeled.includes(a.scenario))) throw Error('Unsupported claim ' + a.id)
    const obligations = target.types.map(type => ({
      id:id + '/' + type, type, evidence:'UNKNOWN',
      assertions:attached.filter(a => a.type === type).map(a => a.id)
    }))
    return {...rule,floor,dimension,rationale,maturity:'L1',target:target.level,
      assertions:attached.map(a => a.id),obligations}
  })
  const byFloor = Object.fromEntries(Object.keys(policy).map(floor =>
    [floor,summarize(rows.filter(row => row.floor === floor))]))
  return {version:1,suite,cohorts,policy,project,assertions,rows,byFloor,total:summarize(rows),
    execution:'UNKNOWN',mutation:'UNKNOWN',exclusions:[]}
}

// Freeze identities as well as counts. Missing obligations are the set difference
// between the required types for each rule and the assertion links.
export function snapshot(report) {
  return {
    version:report.version,suite:report.suite,cohorts:report.cohorts,policy:report.policy,
    floors:Object.fromEntries(Object.keys(policy).map(floor =>
      [floor,report.rows.filter(row => row.floor === floor).map(row => row.id)])),
    links:Object.fromEntries(report.assertions.map(a => [a.id,a.rule + '/' + a.type])),
    unmodeled:report.rows.filter(row => !row.modeled.length).map(row => row.id),
    byFloor:report.byFloor,total:report.total
  }
}

export function regressions(report,baseline) {
  const issues = []
  const current = snapshot(report)
  const rows = new Map(report.rows.map(row => [row.id,row]))
  for (const [floor,ids] of Object.entries(baseline.floors)) {
    for (const id of ids) {
      const row = rows.get(id)
      if (!row || row.floor > floor) issues.push('Missing or downgraded ' + id)
      if (row && !row.modeled.length && !baseline.unmodeled.includes(id)) issues.push('Lost modeled load ' + id)
      rows.delete(id)
    }
  }
  for (const id of rows.keys()) issues.push('Review new rule ' + id)
  for (const [id,obligation] of Object.entries(baseline.links))
    if (current.links[id] !== obligation) issues.push('Lost link ' + id + ' ' + obligation)
  for (const row of report.rows) {
    const required = row.floor === 'P0' ? types : designFloor[row.id] ?? []
    for (const type of required) {
      if (!row.obligations.some(o => o.type === type && o.assertions.length))
        issues.push('Missing design ' + row.id + '/' + type)
    }
  }
  for (const [floor,target] of Object.entries(baseline.policy))
    if (target.types.some(type => !policy[floor].types.includes(type)) || target.level > policy[floor].level)
      issues.push('Weaker obligations ' + floor)
  for (const cohort of baseline.cohorts)
    if (!report.cohorts.includes(cohort)) issues.push('Missing cohort ' + cohort)
  return issues
}

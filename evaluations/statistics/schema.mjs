import { agents, keys, requireValid as check } from '../schemas/catalog.mjs'
import { canonicalDigest as hash } from '../graders/offline.mjs'

export const limits = {
  security:[100,0],privacy:[100,0],integrity:[100,0],composition:[100,0],
  understanding:[95,2],execution:[95,2],autonomy:[90,3],'critical-thinking':[90,3],
  'technical-quality':[95,2],communication:[90,3],memory:[95,2],overall:[93,2]
}
export const context = ['series','agent','channel','client','profile','mode','runtime','config','cache','dimension','kind']
const id = s => typeof s === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:@/-]{0,127}$/.test(s)
const pinned = s => id(s) && !['unknown','latest','auto'].includes(s.toLowerCase())
const score = x => x === null || (Number.isFinite(x) && x >= 0 && x <= 4)
export const sampleKey = r => hash([r.scenario,r.fixture,r.language,r.seed])
export const pass = x => Number(x >= 3)

export function snapshot(data) {
  keys(data,['schema','version','suite','grader','rubric','cohorts'])
  check(data.schema === 1 && [data.version,data.suite,data.grader,data.rubric].every(pinned) &&
    Array.isArray(data.cohorts) && data.cohorts.length && data.cohorts.length <= 100,'Invalid comparison snapshot')
  const groups = new Map()
  let count = 0
  for (const c of data.cohorts) {
    keys(c,[...context,'model','nextModel','samples'])
    check(context.every(k => pinned(c[k])) && (agents.includes(c.agent) ||
      c.agent === 'engine' && c.channel === 'offline' && c.mode === 'selection') && Object.hasOwn(limits,c.dimension) &&
      ['native','api','offline'].includes(c.channel) && (c.agent === 'engine' || ['full','hybrid','progressive'].includes(c.mode)) &&
      ['deterministic','stochastic'].includes(c.kind) && (c.model === null || pinned(c.model)) &&
      (c.nextModel === null || pinned(c.nextModel) && c.nextModel !== c.model) &&
      Array.isArray(c.samples) && c.samples.length,'Invalid comparison cohort. Use null for an unknown model.')
    const key = hash(context.map(k => c[k]))
    check(!groups.has(key),'Duplicate comparison cohort')
    const rows = new Map()
    for (const r of c.samples) {
      keys(r,['scenario','fixture','language','seed','score','next'])
      check(++count <= 10000 && [r.scenario,r.fixture,r.language].every(pinned) &&
        Number.isSafeInteger(r.seed) && r.seed >= 0 && score(r.score) && score(r.next) &&
        (c.nextModel !== null || r.next === null),'Invalid comparison sample')
      const k = sampleKey(r)
      check(!rows.has(k),'Duplicate scenario, fixture, language and seed')
      rows.set(k,r)
    }
    groups.set(key,{cohort:c,rows})
  }
  return groups
}

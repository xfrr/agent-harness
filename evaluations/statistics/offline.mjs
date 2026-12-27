import { canonicalDigest as hash } from '../graders/offline.mjs'
import { catalog, requireValid as check } from '../schemas/catalog.mjs'
import { plan, summarize } from '../engine/runner.mjs'
import { snapshot } from './schema.mjs'

// Accept complete unfiltered offline suites only. Rebuild the protected plan
// locally and allow only the evaluated sources and Harness version to differ.
export function offline(report,revision) {
  check(revision === undefined || typeof revision === 'string' && /^[a-f0-9]{7,40}$/.test(revision),
    'Expected a Git revision of 7 to 40 hexadecimal characters')
  check(report?.schema === 1 && typeof report.sourceDigest === 'string' &&
    /^[a-f0-9]{64}$/.test(report.sourceDigest) && Array.isArray(report.findings) &&
    Array.isArray(report.cells) && Array.isArray(report.attempts),'Expected offline run JSON')
  const {inputDigest,...expected} = plan(catalog(),{suite:report.suite})
  const inputs = Object.fromEntries(Object.keys(expected).map(k => [k,report[k]]))
  check(hash(inputs) === report.inputDigest && hash({...inputs,sourceDigest:expected.sourceDigest,
    harness:expected.harness}) === inputDigest && report.attempts.length === expected.cells.length,
    'Incompatible or partial offline plan')
  const result = summarize(report.findings)
  check(hash(result.counts) === hash(report.counts) && result.status === report.status,'Inconsistent offline totals')
  const groups = new Map()
  let offset = 0
  for (const [i,c] of expected.cells.entries()) {
    const attempt = report.attempts[i]
    check(attempt?.cell === c.id && attempt.id === c.id + '/1' &&
      ['COMPLETED','TIMEOUT'].includes(attempt.outcome),'Unexpected attempt')
    for (const a of c.assertions) {
      const f = report.findings[offset++]
      check(f?.cell === c.id && f.attempt === attempt.id && f.assertion === a.assertion &&
        f.dimension === a.dimension && f.rule === a.rule && f.grader === a.check + '@1' &&
        (attempt.outcome === 'COMPLETED' || f.verdict === 'UNKNOWN') &&
        f.score === (f.verdict === 'UNKNOWN' ? null : Number(f.verdict === 'PASS')),'Invalid offline finding')
      const key = [c.agent,c.mode,c.profile,a.dimension].join('/')
      if (!groups.has(key)) groups.set(key,{series:report.suite,agent:c.agent,mode:c.mode,
        profile:c.profile,channel:'offline',client:'adapter',runtime:report.os + '-' + report.node,
        config:'offline-v1',cache:'none',dimension:a.dimension,kind:'deterministic',
        model:'no-model',nextModel:null,samples:[]})
      groups.get(key).samples.push({scenario:c.scenario,fixture:hash([c.scenarioDigest,c.fixtureDigest,a.assertion]),
        language:c.language,seed:0,score:f.score === null ? null : 4*f.score,next:null})
    }
  }
  check(offset === report.findings.length,'Extra offline findings')
  const data = {schema:1,version:[revision,report.harness,report.sourceDigest].filter(Boolean).join('@'),
    suite:report.suite + '-' + report.suiteVersion,grader:report.policyDigest,rubric:'binary-v1',
    cohorts:[...groups.values()]}
  snapshot(data)
  return data
}

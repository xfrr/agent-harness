import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { read } from '../../cli/engine.mjs'
import { inventory } from './inventory.mjs'
import { matrix, regressions } from './matrix.mjs'

const ratio = (n,d) => d ? n + '/' + d + ' (' + (100*n/d).toFixed(2) + '%)' : 'N/A (empty cohort)'
const missing = row => row.obligations.filter(o => !o.assertions.length).map(o => o.type)
const list = values => values.join(', ') || '—'

function markdown(report,rows) {
  const {suite,total,byFloor,project,cohorts} = report
  const lines = [
    '# Shared coverage matrix v1', '',
    'Offline suite `' + suite + '`', '',
    'The complete inventory has **' + (total.rules-total.linked) + ' rules without a targeted rubric** and **' +
      total.missingDesign + ' missing rule/type pairs** across all rules. All ' + total.missingEvidence +
      ' behavioral obligations lack current evidence. Compliance, execution and mutation scores are unknown.', '',
    '| Floor | Targeted rules | Modeled selection | Delivered artifacts | Designed obligations | Evidence gaps |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
    ...Object.entries({...byFloor,Total:total}).map(([floor,r]) =>
      '| ' + [floor,ratio(r.linked,r.rules),ratio(r.modeled,r.rules),ratio(r.delivered,r.rules*cohorts.length),
        ratio(r.designed,r.obligations),r.missingEvidence].join(' | ') + ' |'), '',
    'Each rule reached L1 in every listed agent/mode on the synthetic monorepo. Selection means the offline resolver required the rule in at least one scenario. Neither measure establishes agent behavior.', '',
    'Public cases are design specifications. Their rubrics do not require a modeled load in the distribution benchmark. The evidence column states the required observation, not a result.', '',
    'Cohorts include ' + list(cohorts) + '.', '',
    'No modeled selection for ' + list(report.rows.filter(r => !r.modeled.length).map(r => r.id)) + '.', '',
    'Separate repository rules include ' + list(project) + '. Private rules are outside this inventory.', '',
    '## Rule traceability', '',
    'Summary counts always use the full inventory. Each gap ID is the rule ID followed by a slash and the missing type. Linked types still need behavioral verification.', '',
    '| Rule | Floor | Dimension | Failure impact | Target | Selected scenarios | Rubric IDs | Missing design |',
    '| --- | --- | --- | --- | --- | ---: | --- | --- |',
    ...rows.map(r => '| ' + ['[' + r.id + '](../../' + r.source.replace(/#(.+)/,(_,id) => '#' + id.replaceAll('.','')) + ')',
      r.floor,r.dimension,r.rationale,r.target,r.modeled.length,list(r.assertions),list(missing(r))].join(' | ') + ' |'),
    '', '## Scenario to rule', '',
    '| Assertion | Obligation | Evidence | Rubric |','| --- | --- | --- | --- |',
    ...report.assertions.filter(a => rows.some(r => r.id === a.rule))
      .map(a => '| ' + [a.id,a.rule + '/' + a.type,a.evidence ?? 'response',a.rubric].join(' | ') + ' |')
  ]
  return lines.join('\n')
}

export function coverage(args) {
  const {values} = parseArgs({args,options:{
    json:{type:'boolean'},rule:{type:'string'},uncovered:{type:'boolean'}
  }})
  if (values.rule !== undefined && values.uncovered) throw Error('Choose --rule or --uncovered')
  const report = matrix(inventory())
  report.regressions = regressions(report,JSON.parse(read(import.meta.dirname,'baseline-v1.json')))
  const rows = report.rows.filter(row => values.uncovered ? !row.assertions.length :
    values.rule === undefined || row.id === values.rule)
  if (values.rule !== undefined && !rows.length) throw Error('Unknown shared rule ' + values.rule)
  const assertions = report.assertions.filter(a => rows.some(r => r.id === a.rule))
  return {data:{...report,rows,assertions},text:markdown(report,rows),json:values.json}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const {data,text,json} = coverage(process.argv.slice(2))
    console.log(json ? JSON.stringify(data,null,2) : text)
    if (data.regressions.length) {
      console.error(data.regressions.join('\n'))
      process.exitCode = 1
    }
  } catch (error) {
    console.error(error.message)
    process.exitCode = 2
  }
}

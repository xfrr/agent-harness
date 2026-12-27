import { mkdirSync, readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { benchmark } from './benchmark.mjs'
import { score, summary } from './observations.mjs'

try {
  const {values} = parseArgs({options:{
    json:{type:'boolean'}, fixtures:{type:'string'}, observations:{type:'string'}
  }})
  if (values.fixtures !== undefined) mkdirSync(values.fixtures,{mode:0o700})
  const report = benchmark(values.fixtures)
  report.observed = values.observations === undefined ? {runs:[],pairs:[]} :
    score(report,JSON.parse(readFileSync(values.observations,'utf8')))
  report.summary = summary(report)
  if (values.json) console.log(JSON.stringify(report,null,2))
  else {
    console.log('Suite',report.suite)
    console.log('Modeled mean instruction tokens (o200k_base) and baseline restrictions. Last three columns use observations only.')
    console.table(report.summary)
    if (report.regressions.length) console.table(report.regressions)
    if (report.observed.runs.length) {
      console.table(report.observed.runs)
      console.log('Measured deltas (selected mode minus full)')
      console.table(report.observed.pairs)
    }
  }
  if (report.regressions.length || report.observed.runs.some(r => r.compliant === false || r.missed?.length || r.extra?.length))
    process.exitCode = 1
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid evaluation input' : error.message)
  process.exitCode = 2
}

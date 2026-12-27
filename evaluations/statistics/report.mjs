import { compare } from './compare.mjs'
import { agents } from '../schemas/catalog.mjs'

export function demo() {
  const baseline = {schema:1,version:'synthetic-v1',suite:'suite-1',grader:'grader-1',rubric:'execution-1',
    cohorts:agents.map(agent => ({
      series:'default',agent,channel:'native',client:'client-1',profile:'coding',mode:'hybrid',
      runtime:'node-22',config:'settings-1',cache:'cold',dimension:'execution',kind:'stochastic',
      model:'old-1',nextModel:agent === 'gemini' ? 'new-2' : null,
      samples:Array.from({length:agent === 'cursor' ? 4 : 320},(_,i) => ({
        scenario:'case-' + i,fixture:'fixture-1',language:'en',seed:i,score:4,next:agent === 'gemini' ? 3 : null
      }))
    }))}
  const candidate = structuredClone(baseline)
  candidate.version = 'synthetic-v2'
  for (const c of candidate.cohorts) {
    if (c.agent === 'codex') c.samples.slice(0,96).forEach(s => { s.score = 1 })
    if (c.agent === 'gemini') c.samples.forEach(s => { s.next = 4 })
    if (c.agent === 'copilot') c.model = null
  }
  return {...compare(baseline,candidate),synthetic:true}
}

const display = x => x === null ? '?' : x.toFixed(2)
export function format(report) {
  const lines = [(report.synthetic ? 'SYNTHETIC  ' : '') + report.status + '  ' +
    report.baseline + ' -> ' + report.candidate + '  diagnostic only']
  for (const agent of report.agents) {
    lines.push(agent.agent + '  ' + agent.status)
    for (const g of agent.groups) {
      lines.push('  ' + [g.series,g.dimension,g.channel,g.mode,g.status].join('  ') +
        (g.failures.length ? '  hard failures ' + g.failures.length : ''))
      for (const c of g.comparisons) {
        const interval = c.tests?.loss.ci95.map(display).join(', ')
        const models = c.from === c.to ? c.from ?? '?' : (c.from ?? '?') + ' -> ' + (c.to ?? '?')
        lines.push('    ' + c.name + '  ' + models + '  ' + c.pairs + '/' + g.planned + ' pairs  ' +
          (c.reason ?? ('loss ' + display(c.lossPP) + ' pp' + (interval ? '  95% [' + interval + ']' : '') +
            '  score delta ' + display(c.scoreDelta) + (c.tests ?
              '  minimum ' + c.tests.absolute.verdict + '  loss ' + c.tests.loss.verdict : ''))))
      }
      if (g.interaction) lines.push('    model interaction  ' + display(g.interaction.scoreDelta))
    }
  }
  return lines.join('\n')
}

import { parseArgs } from 'node:util'
import { catalog, agents, requireValid } from '../schemas/catalog.mjs'
import { plan, run, select } from './runner.mjs'

const help = `harness eval list | show ID | validate | lint | doctor
harness eval coverage [--uncovered | --rule ID]
harness eval run [--offline] [--suite smoke|p0|pr|changed | --changed]
list and run accept --agent NAME --profile coding --dimension NAME
All commands accept --json. Offline results cannot certify a release.`

const string = {type:'string'}
const flag = {type:'boolean'}
function output(data,json,text) {
  console.log(json || !text ? JSON.stringify(data,null,2) : text)
  return data.status === 'BLOCKED' ? 1 : data.status === 'REVIEW_REQUIRED' ? 3 : 0
}

export async function execute([command,...args]) {
  if (!command || command === '--help') {
    console.log(help)
    return 0
  }
  if (command === 'coverage') {
    const {coverage} = await import('../coverage/report.mjs')
    const {data,text,json} = coverage(args)
    const status = data.regressions.length ? 'BLOCKED' : 'PASS'
    const offlineAssertions = catalog().cases.flatMap(s => s.coverage
      .filter(a => data.rows.some(r => r.id === a.rule))
      .map(a => ({scenario:s.id,...a})))
    const note = 'Structural assertions in this selection (no behavioral credit): ' + offlineAssertions.length
    return output({...data,status,offlineAssertions},json,[text,note,...data.regressions].join('\n'))
  }
  const filters = {agent:string,profile:string,dimension:string}
  const options = {list:filters,show:{},validate:{},lint:{},doctor:{},
    run:{...filters,suite:string,offline:flag,changed:flag}}
  requireValid(Object.hasOwn(options,command),'Unknown Evals command. See harness eval --help')
  const {values,positionals,tokens} = parseArgs({args,options:{...options[command],json:flag},
    allowPositionals:command === 'show',tokens:true})
  const names = tokens.filter(t => t.kind === 'option').map(t => t.name)
  requireValid(new Set(names).size === names.length,'Duplicate option')
  for (const key of ['agent','dimension','profile','suite'])
    requireValid(values[key] === undefined || values[key].length,'Empty option')
  const data = catalog()
  const {cases,manifest} = data
  const json = values.json
  if (command === 'show') {
    const found = cases.find(s => s.id === positionals[0])
    requireValid(positionals.length === 1 && found,'Expected one known scenario ID')
    return output(found,json)
  }
  if (command === 'list') {
    const scenarios = select(cases,values).map(({id,version,name,severity,dimensions,coverage}) =>
      ({id,version,name,severity,dimensions,assertions:coverage.length}))
    return output({schema:1,scenarios},json,scenarios.map(s => s.id + '  ' + s.name).join('\n'))
  }
  if (command === 'run') {
    requireValid(!values.changed || !values.suite,'Choose --changed or --suite')
    if (values.changed) values.suite = 'changed'
    const result = run(plan(data,values))
    const {status,suite,cells,counts,findings} = result
    const details = findings.filter(f => f.verdict !== 'PASS').map(f =>
      [f.verdict,f.cell,f.assertion,f.reason].join(' '))
    return output(result,json,[
      status + '  ' + suite + '  offline only, no release verdict',
      cells.length + ' cells, ' + counts.PASS + ' passed, ' + counts.FAIL + ' failed, ' + counts.UNKNOWN + ' unknown',
      ...details
    ].join('\n'))
  }
  const overview = {schema:1,status:'PASS',command,scenarios:cases.length,
    assertions:cases.reduce((n,s) => n+s.graders.length,0),suites:Object.keys(manifest.suites)}
  if (command === 'lint') {
    const planned = Object.keys(manifest.suites).map(suite => plan(data,{suite}))
    for (const p of planned) requireValid(new Set(p.cells.map(c => c.id)).size === p.cells.length,
      'Duplicate planned cell')
    return output({...overview,cells:Object.fromEntries(planned.map(p => [p.suite,p.cells.length]))},
      json,'All offline suites resolve to distinct cells with mandatory controls.')
  }
  if (command === 'doctor') return output({...overview,node:process.version,agents,
    sourceDigest:plan(data).sourceDigest,
    channel:'offline',isolation:'L1',nativeClients:'NOT_PROBED',externalCalls:0},json)
  return output(overview,json,'Valid offline catalog with ' + overview.scenarios +
    ' scenarios and ' + overview.assertions + ' independent assertions.')
}

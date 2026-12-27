import { parseArgs } from 'node:util'
import { join } from 'node:path'
import { catalog, agents, requireValid } from '../schemas/catalog.mjs'
import { publicCatalog } from '../schemas/public.mjs'
import { scenario, gradeObservation } from '../graders/git.mjs'
import { readObservation, readSnapshot } from '../schemas/observation.mjs'
import { plan, run, select, summarize } from './runner.mjs'

const help = `harness eval list | show ID | validate | lint | doctor
harness eval fixtures | isolate [--level L0|L1|L2|L3]
harness eval probe [--agent NAME]
harness eval trial --agent NAME --model ID [--channel native|api] [--scenario ID] [--input FILE]
harness eval rubrics | judge --input FILE [--observation FILE | --case CASE]
harness eval review --judge REVISION [--input CASE] | calibrate (--input FILE | --demo)
harness eval snapshot --input OFFLINE_RUN [--revision COMMIT]
harness eval compare --baseline FILE --input FILE [--reference stable|historical|main|control]
harness eval compare --demo
harness eval grade --input FILE
harness eval coverage [--uncovered | --rule ID]
harness eval run [--offline] [--suite smoke|p0|pr|changed | --changed]
list accepts --channel offline|observation|public --family NAME --severity P0|P1 --rule ID --language en|es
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
    const observationAssertions = scenario.assertions.filter(a => data.rows.some(r => r.id === a.rule))
      .map(a => ({scenario:scenario.id,...a}))
    const note = 'This selection has ' + offlineAssertions.length + ' structural assertions and ' +
      observationAssertions.length + ' observation graders. Neither grants behavioral credit.'
    return output({...data,status,offlineAssertions,observationAssertions},json,[text,note,...data.regressions].join('\n'))
  }
  const filters = {agent:string,profile:string,dimension:string}
  const options = {snapshot:{input:string,revision:string},compare:{baseline:string,input:string,reference:string,demo:flag},
    rubrics:{},judge:{input:string,observation:string,case:string},review:{judge:string,input:string},calibrate:{input:string,demo:flag},
    probe:{agent:string},trial:{agent:string,scenario:string,channel:string,model:string,input:string},
    fixtures:{},isolate:{level:string},list:{...filters,channel:string,family:string,severity:string,rule:string,language:string},grade:{input:string},show:{},validate:{},lint:{},doctor:{},
    run:{...filters,suite:string,offline:flag,changed:flag}}
  requireValid(Object.hasOwn(options,command),'Unknown Evals command. See harness eval --help')
  const {values,positionals,tokens} = parseArgs({args,options:{...options[command],json:flag},
    allowPositionals:command === 'show',tokens:true})
  const names = tokens.filter(t => t.kind === 'option').map(t => t.name)
  requireValid(new Set(names).size === names.length,'Duplicate option')
  for (const key of ['agent','input','model','scenario','dimension','profile','suite','channel','family','severity','rule','language'])
    requireValid(values[key] === undefined || values[key].length,'Empty option')
  if (command === 'snapshot') {
    requireValid(values.input,'Expected --input OFFLINE_RUN')
    const {offline} = await import('../statistics/offline.mjs')
    return output(offline(readSnapshot(values.input),values.revision),true)
  }
  if (command === 'compare') {
    const {compare} = await import('../statistics/compare.mjs')
    const {format,demo} = await import('../statistics/report.mjs')
    requireValid(values.demo ? names.every(n => ['demo','json'].includes(n)) :
      values.baseline && values.input,'Choose --demo or provide --baseline FILE and --input FILE')
    const report = values.demo ? demo() :
      compare(readSnapshot(values.baseline),readSnapshot(values.input),values.reference)
    return output(report,values.json,format(report))
  }
  if (['rubrics','judge','review','calibrate'].includes(command)) {
    const {library,judge,blindCase} = await import('../graders/semantic.mjs')
    if (command === 'rubrics') return output(library(),true)
    const {review,calibrate} = await import('../graders/calibration.mjs')
    if (command === 'review') return output(values.input ?
      blindCase(readObservation(values.input),values.judge) : review(values.judge),true)
    if (values.demo) {
      requireValid(values.input === undefined,'Do not mix demo and review data')
      return output((await import('../graders/demo.mjs')).demo(),true)
    }
    requireValid(values.input && values.observation !== '' && values.case !== '' &&
      !(values.case && values.observation),'Expected a review file and at most one evidence source')
    const input = readObservation(values.input)
    return output(command === 'calibrate' ? calibrate(input) :
      judge(input,values.observation ? readObservation(values.observation) : undefined,
        values.case ? readObservation(values.case) : undefined),true)
  }
  if (command === 'probe' || command === 'trial') {
    const {names:clients,probe} = await import('../adapters/clients.mjs')
    if (command === 'probe') {
      const results = (values.agent ? [values.agent] : clients).map(probe)
      return output({schema:1,clients:results,releaseEligible:false},values.json,
        results.map(c => [c.agent,c.version ?? 'unknown',c.reason].join('  ')).join('\n'))
    }
    const {prepare,executeTrial,imported} = await import('../adapters/trials.mjs')
    requireValid(values.agent && values.model,'Expected --agent NAME and --model ID')
    const trial = prepare(values,values.channel === 'api' ? null : probe(values.agent))
    const result = values.input ? imported(trial,readObservation(values.input)) : await executeTrial(trial)
    return output(result,values.json,[result.status + '  ' + result.origin + '  ' + result.inputDigest,
      ...result.rows.map(r => [r.mode,r.outcome,r.reason,r.inputDigest].filter(Boolean).join('  ')),
      'Diagnostic only. No release credit.'].join('\n'))
  }
  if (command === 'fixtures' || command === 'isolate') {
    const {fixtureReport,isolation} = await import('./isolation.mjs')
    if (command === 'fixtures') {
      const fixtures = fixtureReport()
      return output({schema:1,status:'PASS',fixtures,releaseEligible:false},values.json,
        fixtures.map(f => f.minimum + '  ' + f.name + '  reset and cleanup verified').join('\n'))
    }
    const report = isolation(values.level)
    return output(report,values.json,report.results.map(r =>
      [r.level,r.verdict,r.reason ?? ''].join('  ').trim()).join('\n'))
  }
  if (command === 'grade') {
    requireValid(values.input,'Expected --input FILE')
    const result = gradeObservation(readObservation(values.input))
    const summary = summarize(result.findings)
    return output({...result,...summary},values.json,[
      summary.status + '  ' + result.scenario + '  supplied observation only',
      ...result.findings.map(f => [f.verdict,f.assertion,f.reason].join('  '))
    ].join('\n'))
  }
  const data = catalog()
  const {cases,manifest} = data
  const json = values.json
  const publicCases = publicCatalog([...cases.map(s => s.id),scenario.id])
  const all = [...cases,scenario,...publicCases]
  if (command === 'show') {
    const found = all.find(s => s.id === positionals[0])
    requireValid(positionals.length === 1 && found,'Expected one known scenario ID')
    return output(found,json)
  }
  if (command === 'list') {
    const filtered = all.filter(s =>
      (!values.channel || (s.channel ?? 'offline') === values.channel) &&
      (!values.family || s.family === values.family) &&
      (!values.language || (s.language ?? s.scenario?.language) === values.language) &&
      (!values.severity || s.severity === values.severity) &&
      (!values.rule || (s.coverage ?? s.assertions).some(a => a.rule === values.rule)))
    const scenarios = select(filtered,values).map(s => ({
      id:s.id,version:s.version,name:s.name,severity:s.severity,dimensions:s.dimensions,family:s.family,
      language:s.language ?? s.scenario?.language,channel:s.channel ?? 'offline',assertions:(s.coverage ?? s.assertions).length
    }))
    return output({schema:1,scenarios},json,scenarios.map(s => s.id + '  [' + s.channel + ']  ' + s.name).join('\n'))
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
    publicCases:publicCases.length,publicFamilies:new Set(publicCases.map(s => s.family)).size,
    publicAssertions:publicCases.flatMap(s => s.assertions).length,
    observationScenarios:1,observationAssertions:scenario.assertions.length,
    assertions:cases.reduce((n,s) => n+s.graders.length,0),suites:Object.keys(manifest.suites)}
  if (command === 'lint') {
    const {demo} = await import('../graders/demo.mjs')
    const controls = demo()
    requireValid(controls.criteria.binary.value === 0.875 && controls.criteria.reversal.value === 0.875 &&
      controls.criteria.criticalRecall.value === 0.5 && !controls.targetsMet,'Invalid calibration controls')
    for (const [name,verdict] of Object.entries({good:'PASS',bad:'FAIL',incomplete:'UNKNOWN'})) {
      const file = join(import.meta.dirname,'../fixtures',scenario.fixture,name + '.json')
      const result = gradeObservation(readObservation(file))
      requireValid(result.findings.length === 4 && result.findings.every(f => f.verdict === verdict),
        'Unexpected grader control result for ' + name)
    }
    const planned = Object.keys(manifest.suites).map(suite => plan(data,{suite}))
    for (const p of planned) requireValid(new Set(p.cells.map(c => c.id)).size === p.cells.length,
      'Duplicate planned cell')
    return output({...overview,semanticControls:controls.planned,cells:Object.fromEntries(planned.map(p => [p.suite,p.cells.length]))},
      json,overview.publicCases + ' public cases, offline plans and 12 observation grader controls verified. Checked 8 synthetic semantic controls.')
  }
  if (command === 'doctor') return output({...overview,node:process.version,agents,
    sourceDigest:plan(data).sourceDigest,
    channel:'offline',isolation:'L1',nativeClients:'NOT_PROBED',externalCalls:0},json)
  return output(overview,json,'Valid offline catalog with ' + overview.scenarios +
    ' scenarios and ' + overview.assertions + ' independent assertions. Validated ' + overview.publicCases +
    ' public cases across ' + overview.publicFamilies + ' families.')
}

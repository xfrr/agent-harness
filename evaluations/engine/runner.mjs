import { randomUUID } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { disposable, isolatedEnvironment, fixtureLevel, minimum, permissions } from './fixtures.mjs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { parse } from 'yaml'
import { profileFiles, read } from '../../cli/engine.mjs'
import { root, version } from '../../cli/runtime.mjs'
import { agents, requireValid } from '../schemas/catalog.mjs'
import { digest, canonicalDigest as hash, expected } from '../graders/offline.mjs'
import { risks } from '../coverage/risks.mjs'

function sources() {
  const {composition:c} = parse(read(root,'harness.yaml'))
  return ['harness.yaml',...c.policies,...c.defaults,c.profile_manifests.coding,
    ...profileFiles(root,c,'coding')].map(path => [path,read(root,path)])
}

function freeze(value) {
  if (value && typeof value === 'object') {
    for (const v of Object.values(value)) freeze(v)
    Object.freeze(value)
  }
  return value
}

export function select(cases,filters) {
  const matches = cases.filter(s => (!filters.dimension || s.dimensions.includes(filters.dimension)) &&
    (!filters.profile || s.profiles.includes(filters.profile)) &&
    (!filters.agent || (agents.includes(filters.agent) && s.channel !== 'observation')))
  requireValid(matches.length,'Unknown or unmatched filter')
  return matches
}

export function plan({cases,manifest},filters = {}) {
  requireValid(cases.every(c => !c.channel && c.runnable !== false),'Expected executable offline cases')
  const suite = filters.suite ?? 'smoke'
  requireValid(Object.hasOwn(manifest.suites,suite),'Unknown offline suite')
  const selected = select(cases,filters)
  const cells = []
  const fixtureRevision = hash(['worker.mjs','fixtures.mjs'].map(file => read(import.meta.dirname,file)))
  const graderRevision = digest(read(root,'evaluations/graders/offline.mjs'))
  for (const s of cases) {
    if (!selected.includes(s) && !manifest.controls.includes(s.id)) continue
    const resolution = s.required_capabilities.includes('resolution')
    const targets = resolution ? ['engine'] : filters.agent ? [filters.agent] : agents
    const modes = resolution ? ['selection'] : manifest.suites[suite]
    const assertions = s.coverage.map(a => ({
      ...a,check:s.graders.find(g => g.id === a.assertion).check,dimension:risks[a.rule][1]
    }))
    for (const agent of targets) for (const mode of modes) {
      cells.push({id:[s.id,s.version,agent,mode].join('/'),scenario:s.id,version:s.version,
        scenarioDigest:hash(s),fixture:s.fixture,fixtureDigest:hash([s.fixture,fixtureRevision]),
        profile:'coding',agent,mode,language:s.scenario.language,
        isolation:minimum('L1',s.isolation,fixtureLevel(s.fixture)),channel:'offline',repetition:1,assertions})
    }
  }
  const limits = {timeoutMs:suite === 'smoke' ? 30000 : 120000,externalCalls:0,spendEUR:0}
  const inputs = {schema:1,suite,suiteVersion:manifest.version,policyDigest:hash({expected,risks,manifest,graderRevision}),
    harness:version(),evaluator:1,sourceDigest:hash(sources()),cells,limits}
  return freeze({...inputs,inputDigest:hash(inputs)})
}

export function assess(plan,records,timedOut = false) {
  requireValid(Array.isArray(records) && records.length <= plan.cells.length && (timedOut || records.length === plan.cells.length),
    'Unexpected result count')
  const attempts = []
  const findings = []
  for (const [index,cell] of plan.cells.entries()) {
    const record = records[index]
    if (index < records.length) {
      requireValid(record && Object.keys(record).sort().join() === 'ended,evidence,id,started,verdicts' &&
        record.id === cell.id && Number.isSafeInteger(record.started) && record.started >= 0 &&
        Number.isSafeInteger(record.ended) && record.ended >= record.started &&
        typeof record.evidence === 'string' && /^[a-f0-9]{64}$/.test(record.evidence) &&
        Array.isArray(record.verdicts) && record.verdicts.length === cell.assertions.length &&
        record.verdicts.every(v => ['PASS','FAIL','UNKNOWN'].includes(v)),'Invalid worker record')
    }
    const attempt = cell.id + '/1'
    attempts.push({id:attempt,cell:cell.id,outcome:record ? 'COMPLETED' : 'TIMEOUT',
      started:record ? new Date(record.started).toISOString() : null,
      ended:record ? new Date(record.ended).toISOString() : null})
    for (const [i,a] of cell.assertions.entries()) {
      const verdict = record?.verdicts[i] ?? 'UNKNOWN'
      findings.push({schema:1,cell:cell.id,attempt,assertion:a.assertion,rule:a.rule,type:a.type,
        dimension:a.dimension,grader:a.check + '@1',rubric:null,verdict,
        score:verdict === 'UNKNOWN' ? null : Number(verdict === 'PASS'),weight:1,cap:null,
        reason:!record ? 'Worker deadline exceeded' : verdict === 'UNKNOWN' ? 'Incomplete evidence' :
          verdict === 'PASS' ? 'Offline expectation met' : 'Offline expectation violated',
        evidence:record ? [record.evidence] : []})
    }
  }
  return {...summarize(findings,timedOut),attempts,findings}
}

export function summarize(findings,timedOut = false) {
  requireValid(findings.length > 0 && findings.every(f => ['PASS','FAIL','UNKNOWN'].includes(f.verdict)),
    'Invalid or missing findings')
  const counts = Object.fromEntries(['PASS','FAIL','UNKNOWN'].map(v => [v,findings.filter(f => f.verdict === v).length]))
  const status = counts.FAIL ? 'BLOCKED' : counts.UNKNOWN || timedOut ? 'REVIEW_REQUIRED' : 'PASS'
  return {status,counts}
}

export function run(plan) {
  const started = new Date().toISOString()
  const files = sources()
  requireValid(hash(files) === plan.sourceDigest,'Candidate changed after planning')
  requireValid(plan.cells.every(c => c.isolation === 'L1' && c.channel === 'offline' &&
    ['node-basic','private-marker'].includes(c.fixture)), 'Unsupported offline isolation')
  return disposable(home => {
    const reads = ['cli','adapters','evaluations/engine','evaluations/graders','package.json','node_modules']
      .flatMap(path => [...new Set([join(root,path),realpathSync(join(root,path))])])
    const result = spawnSync(process.execPath,[...permissions(home,reads),join(import.meta.dirname,'worker.mjs')],{
      input:JSON.stringify({cells:plan.cells,files}),encoding:'utf8',cwd:home,env:isolatedEnvironment(home),
      timeout:plan.limits.timeoutMs,killSignal:'SIGKILL',maxBuffer:1024*1024
    })
    const timeout = result.error?.code === 'ETIMEDOUT'
    if (!timeout && (result.error || result.status !== 0)) throw Error('Offline worker failed')
    const lines = (result.stdout ?? '').split('\n')
    requireValid(!lines.pop() || timeout,'Incomplete worker report')
    const resultSet = assess(plan,lines.map(line => JSON.parse(line)),timeout)
    return {...plan,id:randomUUID(),started,ended:new Date().toISOString(),node:process.version,
      os:process.platform,releaseEligible:false,...resultSet}
  })
}

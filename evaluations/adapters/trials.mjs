import { randomUUID } from 'node:crypto'
import { adapters } from '../../adapters/index.mjs'
import { scenarios } from '../scenarios.mjs'
import { fixture } from '../fixtures.mjs'
import { disposable } from '../engine/fixtures.mjs'
import { canonicalDigest as hash, digest } from '../graders/offline.mjs'
import { keys, requireValid } from '../schemas/catalog.mjs'
import { invocation, names } from './clients.mjs'
import { collect } from './collect.mjs'

const modes = ['full','progressive','hybrid']
const constraints = Object.freeze({isolation:'L3',timeoutMs:60000,maxOutputBytes:1048576,
  maxTurns:1,externalCalls:0,spendEUR:0,subscription:false})

function freeze(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child)
    Object.freeze(value)
  }
  return value
}

// Only synthetic read-only tasks. Build a target-specific workspace, never
// expose sibling clients, host directories, grading rules or expected answers.
export function prepare({agent,channel = 'native',model,scenario = 'integrity'},client) {
  requireValid(names.includes(agent) && ['native','api'].includes(channel),'Invalid trial target')
  requireValid(channel === 'native' || agent === 'codex','Only the OpenAI Responses API contract is registered')
  const task = scenarios.find(s => s.id === scenario)
  requireValid(task,'Expected a read-only distribution scenario')
  const native = channel === 'native'
  const command = native ? invocation(agent,model,task.prompt,client?.binary ?? undefined) : null
  requireValid(typeof model === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9.:_-]{0,127}$/.test(model) &&
    model !== 'auto','Select a concrete model')
  const target = adapters[agent]
  const version = native ? client?.version ?? null : 'responses-v1'
  const cohort = {agent,channel,model,scenario,version,language:'en',profile:'coding',fixture:task.fixture,
    promptDigest:digest(task.prompt),protocol:1}
  const cells = disposable(root => modes.map(mode => {
    const {files} = fixture(root,task.fixture,mode)
    const workspace = {'package.json':'{"private":true}\n'}
    if (task.fixture === 'mono') workspace['services/api/go.mod'] = 'module example.invalid/api\n'
    for (const [file,body] of files)
      if (file === target.project || file === target.goRule || file.startsWith(target.skills + '/'))
        workspace[file] = body
    const request = native ? {command,workspace} : {
      endpoint:'/v1/responses',body:{model,instructions:workspace[target.project],input:task.prompt,
        tools:[],store:false,max_output_tokens:512}
    }
    const inputDigest = hash({cohort,mode,request})
    return {mode,inputDigest,request}
  }))
  return freeze({cohort,cells,limits:constraints,inputDigest:hash(cells.map(c => c.inputDigest)),
    compatible:!native || (client?.agent === agent && client?.compatible === true)})
}

function unavailable(trial,reason) {
  return trial.cells.map(({mode,inputDigest}) => ({mode,inputDigest,outcome:'UNKNOWN',reason}))
}

function report(trial,rows,origin,cleanupFailures = []) {
  const {cohort,inputDigest,limits} = trial
  const pairs = rows.slice(1).map(row => {
    const base = rows[0]
    const complete = trial.compatible && [base,row].every(r => r.outcome === 'COMPLETED' && r.model === cohort.model)
    const delta = key => complete && [base,row].every(r => Number.isSafeInteger(r.usage[key]))
      ? row.usage[key] - base.usage[key] : null
    return {base:'full',mode:row.mode,matched:complete,inputDelta:delta('input'),outputDelta:delta('output')}
  })
  const status = cleanupFailures.length || rows.some(r => r.outcome === 'FAILED') ? 'BLOCKED' :
    pairs.every(p => p.matched) ? 'PASS' : 'REVIEW_REQUIRED'
  return {schema:1,id:randomUUID(),inputDigest,cohort,origin,defaultLimits:limits,releaseEligible:false,status,cleanupFailures,rows,pairs}
}

function normalize(trial,cell,raw) {
  keys(raw,['mode','inputDigest','stdout','exitCode','durationMs'])
  requireValid(raw.inputDigest === cell.inputDigest && raw.mode === cell.mode &&
    Number.isSafeInteger(raw.durationMs) && raw.durationMs >= 0,'Mismatched or invalid trial record')
  const provider = trial.cohort.channel === 'api' ? 'responses' : trial.cohort.agent
  const result = collect(provider,raw.stdout,raw.exitCode)
  const exact = result.model === trial.cohort.model
  return {mode:cell.mode,inputDigest:cell.inputDigest,durationMs:raw.durationMs,...result,
    model:exact ? result.model : null,modelMismatch:result.model ? !exact : null}
}

// Imported captures are never authorization or evidence of release readiness.
export function imported(trial,record) {
  keys(record,['schema','inputDigest','runs'])
  requireValid(record.schema === 1 && record.inputDigest === trial.inputDigest &&
    Array.isArray(record.runs) && record.runs.length <= trial.cells.length,'Invalid trial envelope')
  const rows = unavailable(trial,'Missing observation')
  const seen = new Set()
  for (const raw of record.runs) {
    const i = modes.indexOf(raw?.mode)
    requireValid(i !== -1 && !seen.has(i),'Duplicate or unknown trial mode')
    seen.add(i)
    rows[i] = normalize(trial,trial.cells[i],raw)
  }
  return report(trial,rows,'import')
}

// The trusted host owns quota reservation, credentials, network allowlisting
// and L3 isolation. No CLI switch, environment variable or model can grant these.
export async function executeTrial(trial,broker,signal) {
  const rows = unavailable(trial,broker ? 'Not executed' : 'No bounded grant and isolated executor')
  if (!trial.compatible) return report(trial,unavailable(trial,'Unverified client options'),'plan')
  if (!broker || signal?.aborted) return report(trial,rows,'plan')
  const lease = await broker.reserve({cohort:trial.cohort,inputDigest:trial.inputDigest,
    modes:[...modes],turns:trial.cells.length,requiredIsolation:'L3'},signal)
  if (!lease) return report(trial,rows,'plan')
  const cleanupFailures = []
  try {
    requireValid(lease.inputDigest === trial.inputDigest && lease.isolation === 'L3' &&
      lease.turns === trial.cells.length && lease.channel === trial.cohort.channel,
      'Reservation does not match trial')
    for (const [index,cell] of trial.cells.entries()) {
      if (signal?.aborted || cleanupFailures.length) break
      const timeout = AbortSignal.timeout(constraints.timeoutMs)
      const stop = signal ? AbortSignal.any([signal,timeout]) : timeout
      let session
      try {
        session = await lease.prepare(cell.mode,stop)
        stop.throwIfAborted()
        const start = performance.now()
        const response = trial.cohort.channel === 'native'
          ? await session.native(cell.request.command,cell.request.workspace,stop)
          : await session.responses(cell.request.endpoint,cell.request.body,stop)
        stop.throwIfAborted()
        const {mode,inputDigest} = cell
        rows[index] = normalize(trial,cell,{mode,inputDigest,stdout:response.stdout,
          exitCode:response.exitCode,durationMs:Math.round(performance.now()-start)})
        if (rows[index].outcome !== 'COMPLETED' || rows[index].model !== trial.cohort.model) break
      } catch {
        rows[index].reason = timeout.aborted ? 'Timeout' : signal?.aborted ? 'Cancelled' : 'Executor or capture error'
        break
      } finally {
        try { await session?.dispose() }
        catch { cleanupFailures.push(cell.mode) }
      }
    }
  } finally {
    try { await lease.close() }
    catch { cleanupFailures.push('lease') }
  }
  return report(trial,rows,'executor',cleanupFailures)
}

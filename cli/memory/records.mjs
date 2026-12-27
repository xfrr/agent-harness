import { digest } from './store.mjs'

const identifier = /^[a-z][a-z0-9-]{0,30}(?:\.[a-z][a-z0-9-]{0,30}){0,3}$/
const sensitive = /(?:password|passwd|secret|api[ _-]?key|authorization:|(?:token|passphrase|pin|credential)\s*[:=]|bearer\s|private key|access[ _-]?token|sk-[a-z0-9]{12}|gh[pousr]_|AKIA[A-Z0-9]{16}|eyJ[A-Za-z0-9_-]+\.|[\w.+-]+@[\w.-]+\.|https?:\/\/|\/[Uu]sers\/|\/home\/|\d{9}|[A-Za-z0-9_+=-]{40})/i
function check(value) {
  if (!value) throw Error('Invalid memory record')
}
function exact(obj,keys) {
  check(obj && Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj,k)))
}
function text(value) {
  check(typeof value === 'string' && value.trim() && value.length <= 384 &&
    !/[\p{C}\p{Zl}\p{Zp}<>]/u.test(value) && !sensitive.test(value))
  return value.trim().replace(/ +/g,' ')
}
function keyFor(key) {
  check(typeof key === 'string' && identifier.test(key) && !sensitive.test(key))
  return key
}

function normalize(record,personal) {
  const {kind} = record
  if (kind === 'failure' && !personal) {
    const fixed = Object.hasOwn(record,'verifiedFix')
    exact(record,['kind','failure','cause','prevention',...(fixed ? ['verifiedFix'] : [])])
    return {kind,failure:text(record.failure),cause:text(record.cause),prevention:text(record.prevention),
      ...(fixed ? {verifiedFix:text(record.verifiedFix)} : {})}
  }
  check(kind === 'preference' || kind === 'lesson')
  exact(record,['kind','value'])
  return {kind,value:text(record.value)}
}

function validate(events,personal) {
  for (const e of events) {
    exact(e,['key','at','op','record','session'])
    keyFor(e.key)
    const observation = e.op === 'observe' || e.op === 'stage'
    check(!observation || e.record.kind === 'preference')
    check(!personal || e.op !== 'stage')
    check(['remember','observe','stage','resolve'].includes(e.op) &&
      typeof e.at === 'string' && new Date(e.at).toISOString() === e.at &&
      (observation ? typeof e.session === 'string' && /^[a-f0-9]{64}$/.test(e.session) : e.session === null))
    check(JSON.stringify(e.record) === JSON.stringify(normalize(e.record,personal)))
  }
}

function state(key,history) {
  const current = history.slice(Math.max(0,history.findLastIndex(e => e.op === 'resolve')))
  const last = current.at(-1)
  const conflict = new Set(current.map(e => JSON.stringify(e.record))).size > 1
  const sessions = new Set(current.map(e => e.session).filter(Boolean)).size
  const active = sessions >= 2 || current.some(e => e.op !== 'observe')
  return {key,status:conflict ? 'conflict' : active ? 'active' : 'pending',
    observations:sessions,revision:history.length,updated:last.at,record:last.record}
}

export function records(events,personal) {
  validate(events,personal)
  const byKey = new Map()
  for (const e of events) {
    if (e.op === 'stage') continue
    if (!byKey.has(e.key)) byKey.set(e.key,[])
    byKey.get(e.key).push(e)
  }
  return [...byKey].map(([key,history]) => state(key,history))
}

export function change(events,personal,op,input) {
  validate(events,personal)
  const key = keyFor(input.key)
  const history = events.filter(e => e.key === key && e.op !== 'stage')
  if (op === 'forget' || op === 'resolve') {
    exact(input,op === 'forget' ? ['key','confirm'] : ['key','revision'])
    check(history.length || (op === 'forget' && events.some(e => e.key === key)))
    if (op === 'forget') {
      check(input.confirm === true)
      events.splice(0,events.length,...events.filter(e => e.key !== key))
      return {forgotten:true}
    }
    check(Number.isSafeInteger(input.revision) && input.revision >= 1 && input.revision <= history.length)
    history.push({key,op,record:history[input.revision-1].record,session:null,at:new Date().toISOString()})
    events.push(history.at(-1))
  } else {
    check(['remember','observe'].includes(op))
    exact(input,op === 'observe' ? ['key','record','session'] : ['key','record'])
    const record = normalize(input.record,personal)
    check(op !== 'observe' || record.kind === 'preference')
    if (op === 'observe') check(typeof input.session === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(input.session))
    const session = op === 'observe' ? digest(input.session) : null
    const recent = history.slice(Math.max(0,history.findLastIndex(e => e.op === 'resolve')))
    const duplicate = recent.some(e => e.session === session && JSON.stringify(e.record) === JSON.stringify(record))
    if (!duplicate || record.kind === 'failure') {
      const entry = {key,op,record,session,at:new Date().toISOString()}
      history.push(entry)
      events.push(entry)
    }
  }
  const {status,revision} = state(key,history)
  return {status,revision}
}

export function review(events,personal) {
  return records(events,personal).map(({key,status,observations,revision,updated,record}) => ({
    key,status,observations,revision,updated,kind:record.kind,
    reviewDue:status !== 'active' || Date.now() - Date.parse(updated) >= 30 * 86400000,
    suggestProcedure:record.kind === 'failure' && events.filter(e => e.key === key &&
      e.op === 'remember' && e.record.kind === 'failure').length >= 2
  }))
}

export function history(events,personal,key) {
  validate(events,personal)
  keyFor(key)
  return events.filter(e => e.key === key && e.op !== 'stage').map(({at,op,record},index) => ({revision:index+1,at,op,record}))
}

// Staged candidates share the transaction and erasure boundary of their key.
// Never select them as memory or count them as evidence before completion.
export function stage(events,agent,session,input) {
  validate(events,false)
  const draft = []
  change(draft,false,'observe',{...input,session})
  const entry = {...draft[0],op:'stage',session:digest([agent,session])}
  const index = events.findIndex(e => e.op === 'stage' && e.session === entry.session && e.key === entry.key)
  if (index < 0) events.push(entry)
  else events[index] = entry
  return {staged:true}
}

export function finish(events,agent,session) {
  validate(events,false)
  const id = digest([agent,session])
  const selected = e => e.op === 'stage' && e.session === id
  const queue = events.filter(selected)
  if (queue.length) {
    events.splice(0,events.length,...events.filter(e => !selected(e)))
    for (const {key,record} of queue) change(events,false,'observe',{key,record,session})
  }
  return {processed:queue.length}
}

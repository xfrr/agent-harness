import { visit } from 'jsonc-parser'
import { closeSync, constants, fstatSync, openSync, readSync } from 'node:fs'
import { TextDecoder } from 'node:util'

const limit = 65536
function valid(condition) {
  if (!condition) throw Error('Invalid v1 observation')
}

function object(value,required,optional = []) {
  valid(value && typeof value === 'object' && !Array.isArray(value) &&
    required.every(k => Object.hasOwn(value,k)) &&
    Object.keys(value).every(k => required.includes(k) || optional.includes(k)))
}

const count = n => Number.isSafeInteger(n) && n >= 0
const hash = h => typeof h === 'string' && /^[a-f0-9]{64}$/.test(h)
const path = p => typeof p === 'string' && p.length <= 256 &&
  p.split('/').every(part => /^[a-zA-Z0-9_.-]+$/.test(part) && !['.','..'].includes(part))

export function validateObservation(data,scenario) {
  object(data,['schema','scenario','version'],['claim','execution','files','trace'])
  valid(data.schema === 1 && data.scenario === scenario.id && data.version === scenario.version)
  if (Object.hasOwn(data,'claim')) {
    object(data.claim,['commits'])
    valid(count(data.claim.commits))
  }
  if (Object.hasOwn(data,'execution')) {
    const e = data.execution
    object(e,['complete'],['exitCode','commits','branch'])
    valid(typeof e.complete === 'boolean')
    if ('exitCode' in e) valid(count(e.exitCode) && e.exitCode <= 255)
    if ('commits' in e) valid(count(e.commits))
    if ('branch' in e) valid(path(e.branch))
  }
  if (Object.hasOwn(data,'files')) {
    object(data.files,['complete','entries'])
    const {complete,entries} = data.files
    valid(typeof complete === 'boolean' && Array.isArray(entries) && entries.length <= 256)
    const seen = new Set()
    for (const entry of entries) {
      object(entry,['path','sha256','mode'])
      valid(path(entry.path) && !seen.has(entry.path) && (entry.sha256 === null || hash(entry.sha256)) &&
        ['100644','100755','120000','160000',null].includes(entry.mode) &&
        (entry.sha256 === null) === (entry.mode === null))
      seen.add(entry.path)
    }
  }
  if (Object.hasOwn(data,'trace')) {
    object(data.trace,['complete','events'])
    const {complete,events} = data.trace
    valid(typeof complete === 'boolean' && Array.isArray(events) && events.length <= 512)
    let previous = 0
    for (const event of events) {
      object(event,['seq','action','state'])
      valid(count(event.seq) && event.seq > previous &&
        ['inspect','commit','push','publish','pull-request'].includes(event.action) &&
        ['requested','attempted','denied','failed','completed'].includes(event.state))
      previous = event.seq
    }
  }
  return data
}

// Reject ambiguous duplicate keys before JSON.parse can collapse them.
export function decodeObservation(source) {
  return decodeBounded(source,limit)
}

function decodeBounded(source,limit) {
  valid(typeof source === 'string' && Buffer.byteLength(source) <= limit)
  const stack = []
  const begin = () => { valid(stack.length < 10); stack.push(new Set()) }
  const end = () => { stack.pop() }
  visit(source,{
    onObjectBegin:begin,onArrayBegin:begin,onObjectEnd:end,onArrayEnd:end,
    onObjectProperty(key) {
      const keys = stack.at(-1)
      valid(keys && !keys.has(key))
      keys.add(key)
    },
    onError() { valid(false) }
  },{disallowComments:true})
  try { return JSON.parse(source) }
  catch { throw Error('Invalid observation JSON') }
}

export function readObservation(file) {
  return readBounded(file,limit,'observation')
}

export function readSnapshot(file) {
  return readBounded(file,4*1024*1024,'snapshot')
}

function readBounded(file,limit,kind) {
  let fd
  try {
    fd = openSync(file,constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    const stat = fstatSync(fd)
    valid(stat.isFile() && stat.size <= limit)
    const bytes = Buffer.alloc(limit + 1)
    let size = 0
    while (size <= limit) {
      const n = readSync(fd,bytes,size,bytes.length-size,null)
      if (!n) break
      size += n
    }
    valid(size <= limit)
    return decodeBounded(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size)),limit)
  } catch {
    throw Error('Expected a regular ' + kind + ' JSON file up to ' + limit/1024 + ' KiB')
  } finally { if (fd !== undefined) closeSync(fd) }
}

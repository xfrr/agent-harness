import { prefix } from '../runtime.mjs'
import { lstatSync, realpathSync, mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { compose } from '../engine.mjs'

export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const stat = path => lstatSync(path,{throwIfNoEntry:false})
function requireSafe(ok) {
  if (!ok) throw Error('Memory unavailable. Check identity, project, initialization and private storage.')
}

function privateFile(path,uid) {
  const info = stat(path)
  if (!info) return
  requireSafe(info.isFile() && info.nlink === 1 && info.uid === uid && !(info.mode & 0o077))
  return readFileSync(path,'utf8')
}

function outsideRepositories(root) {
  for (let dir = root; ; dir = dirname(dir)) {
    requireSafe(!stat(join(dir,'.git')) && !stat(join(dir,'.harness')))
    if (dirname(dir) === dir) break
  }
}

// Identity comes only from the host, never from project files or model arguments.
function location({personal,project,registry},init) {
  const uid = process.getuid?.()
  const user = process.env.HARNESS_MEMORY_USER
  requireSafe(Number.isSafeInteger(uid) && (user === undefined || (user.trim() && user.length <= 256)))
  const actor = user === undefined ? String(uid) : 'host:' + user
  const root = process.env.HARNESS_MEMORY_HOME ??
    (prefix ? join(prefix,'memory') : resolve(import.meta.dirname,'../../../.agent-harness-memory-' + uid))
  requireSafe(isAbsolute(root) && resolve(root) === root && dirname(root) !== root)
  const parent = realpathSync(dirname(root))
  const owner = stat(parent)
  requireSafe(owner.uid === uid && !(owner.mode & 0o022))
  const scope = registry ? 'registry' : personal ? 'personal' : 'project'
  let identity = null
  if (!personal && !registry) {
    requireSafe(project && stat(resolve(project))?.isDirectory())
    const path = realpathSync(project)
    const dir = stat(path)
    requireSafe(compose({project:path}).profile)
    identity = [path,dir.dev,dir.ino,dir.birthtimeMs]
  }
  const binding = digest([uid,actor,scope,identity])
  outsideRepositories(parent)
  if (init && !stat(root)) mkdirSync(root,{mode:0o700})
  const info = stat(root)
  requireSafe(info?.isDirectory() && info.uid === uid && !(info.mode & 0o077))
  outsideRepositories(realpathSync(root))
  return {uid,binding,path:join(root,binding + '.json')}
}

// Pin a private integration to one host identity, storage location and checkout.
export function integrationId(scope) {
  const {binding,path} = location(scope,false)
  return digest([binding,realpathSync(dirname(path))])
}

export function store(scope,action,update) {
  const init = action === 'init'
  const {uid,binding,path} = location(scope,init)
  if (scope.binding !== undefined)
    requireSafe(scope.binding === digest([binding,realpathSync(dirname(path))]))
  const writing = init || !!update
  const lock = path + '.lock'
  const temp = path + '.' + randomUUID()
  const options = {mode:0o600,flag:'wx',flush:true}
  if (writing) writeFileSync(lock,'',options)
  try {
    const raw = privateFile(path,uid)
    requireSafe(init || raw !== undefined)
    const data = raw === undefined ? {version:1,binding,events:[]} : JSON.parse(raw)
    requireSafe(data?.version === 1 && data.binding === binding && Array.isArray(data.events) &&
      Object.keys(data).length === 3)
    const result = update ? update(data.events) : data.events
    if (writing && JSON.stringify(data) !== raw) {
      writeFileSync(temp,JSON.stringify(data),options)
      requireSafe(privateFile(path,uid) === raw)
      renameSync(temp,path)
    }
    return result
  } finally {
    if (writing) {
      if (stat(temp)) unlinkSync(temp)
      unlinkSync(lock)
    }
  }
}

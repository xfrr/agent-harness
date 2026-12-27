import { dirname, join, relative, resolve } from 'node:path'
import { lstatSync, realpathSync, readFileSync, renameSync, writeFileSync, mkdirSync, unlinkSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

const stat = path => lstatSync(path,{throwIfNoEntry:false})
function safe(ok) {
  if (!ok) throw Error('Unsafe or changed private destination')
}

// Resolve the nearest existing parent and check both the logical and physical
// ancestors. Never create configuration or receipts inside a consumer checkout.
function validate(path,project) {
  let parent = dirname(path)
  while (!stat(parent)) parent = dirname(parent)
  const info = stat(parent)
  safe(info.isDirectory() && info.uid === process.getuid() && !(info.mode & 0o022))
  const canonical = realpathSync(parent)
  const candidate = resolve(canonical,relative(parent,path))
  safe(!candidate.startsWith(project + '/') && candidate !== project)
  for (let dir = parent; ; dir = dirname(dir)) {
    safe(stat(dir).isDirectory() || (process.platform === 'darwin' && ['/var','/tmp'].includes(dir) && realpathSync(dir) === '/private' + dir))
    if (dirname(dir) === dir) break
  }
  for (let dir = canonical; ; dir = dirname(dir)) {
    safe(!stat(join(dir,'.git')) && !stat(join(dir,'.harness')))
    if (dirname(dir) === dir) break
  }
}

export function inspect(path,project,receipt = false) {
  validate(path,project)
  const info = stat(path)
  if (!info) return {path,text:null,mode:0o600}
  safe(info.isFile() && info.nlink === 1 && info.uid === process.getuid() &&
    !(info.mode & (receipt ? 0o077 : 0o022)))
  const bytes = readFileSync(path)
  const text = bytes.toString('utf8')
  safe(Buffer.from(text).equals(bytes))
  return {path,text,mode:info.mode & 0o777}
}

function ensureCurrent(entry,project) {
  const now = inspect(entry.path,project)
  safe(now.text === entry.text && now.mode === entry.mode)
}

function write(entry,project,mode = entry.mode) {
  const {path,next} = entry
  ensureCurrent(entry,project)
  if (next === null) return unlinkSync(path)
  mkdirSync(dirname(path),{recursive:true,mode:0o700})
  const temp = path + '.' + randomUUID()
  try {
    writeFileSync(temp,next,{flag:'wx',mode,flush:true})
    ensureCurrent(entry,project)
    renameSync(temp,path)
  } finally {
    if (stat(temp)) unlinkSync(temp)
  }
}

export function commit(plans,project) {
  const locks = []
  const applied = []
  let recovered = true
  try {
    // The exclusive journal contains only owned fragments, never the rest of
    // the client configuration. A crash leaves a visible lock for inspection.
    for (const {state} of plans) {
      ensureCurrent(state,project)
      mkdirSync(dirname(state.path),{recursive:true,mode:0o700})
      const lock = state.path + '.pending'
      writeFileSync(lock,state.next,{flag:'wx',mode:0o600,flush:true})
      locks.push(lock)
    }
    const entries = plans.flatMap(p => p.changes).concat(plans.map(p => p.state))
    safe(new Set(entries.map(e => e.path)).size === entries.length)
    for (const entry of entries) {
      write(entry,project)
      applied.push(entry)
    }
  } catch {
    for (const entry of applied.reverse()) {
      try {
        write({...entry,text:entry.next,next:entry.text,mode:entry.next === null ? 0o600 : entry.mode},project,entry.mode)
      } catch { recovered = false }
    }
    throw Error(recovered ? 'Write failed. Changes rolled back.' : 'Rollback incomplete. Inspect private journals.')
  } finally {
    if (recovered) for (const path of locks) unlinkSync(path)
  }
}

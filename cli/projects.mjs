import { randomUUID } from 'node:crypto'
import { lstatSync, realpathSync } from 'node:fs'
import { dirname, join, relative, resolve, isAbsolute } from 'node:path'
import { parseArgs } from 'node:util'
import { integrationId, store } from './memory/store.mjs'
import { records } from './memory/records.mjs'

const registry = {registry:true}
const stat = path => lstatSync(path,{throwIfNoEntry:false})
const help = `harness project add [--project DIR] [--budget N] [--include-personal | --project-only]
harness project remove|current [--project DIR]
harness project list
harness project status [--json]
Private JSON output. Register configured roots separately for each worktree or nested project.`

function check(ok) {
  if (!ok) throw Error('Invalid or unavailable project')
}

function directory(path) {
  const full = resolve(path)
  check(stat(full)?.isDirectory())
  return realpathSync(full)
}

function validate(entries) {
  const seen = new Set()
  for (const e of entries) {
    check(isAbsolute(e.path) && resolve(e.path) === e.path && !seen.has(e.path) &&
      typeof e.personal === 'boolean' && typeof e.enabled === 'boolean' &&
      Number.isInteger(e.budget) && e.budget > 0 && e.budget <= 2048 &&
      typeof e.revision === 'string' && typeof e.binding === 'string' && /^[a-f0-9]{64}$/.test(e.binding))
    seen.add(e.path)
  }
  return entries
}

export function registryId() {
  validate(store(registry,'read'))
  return integrationId(registry)
}

// Only filesystem ancestry can select a project. Never follow a Git pointer,
// consult a remote URL or use the most recently active project.
export function activeProject(path = '.') {
  const cwd = directory(path)
  const entries = validate(store(registry,'read'))
  for (let root = cwd; ; root = dirname(root)) {
    const e = entries.find(entry => entry.path === root)
    if (e) {
      check(e.enabled && e.binding === integrationId({project:root}))
      return {project:root,binding:e.binding,revision:e.revision,budget:e.budget,allowPersonal:e.personal,
        subtree:relative(root,cwd) || '.'}
    }
    check(!stat(join(root,'.git')) && !stat(join(root,'.harness')) && root !== dirname(root))
  }
}

export function currentProject() {
  const active = activeProject()
  const launch = process.env.HARNESS_SESSION_PROJECT
  if (launch !== undefined) check(isAbsolute(launch) && activeProject(launch).binding === active.binding)
  return active
}

export function selectOptions(active,options) {
  check(options.budget === undefined || (/^[1-9][0-9]*$/.test(options.budget) && Number(options.budget) <= 2048))
  return {...options,budget:String(Math.min(active.budget,Number(options.budget ?? 384))),
    includePersonal:!!(active.allowPersonal && options.includePersonal)}
}

export function projects(args,reporter) {
  try {
    const {positionals,values:v} = parseArgs({args,allowPositionals:true,options:{
      project:{type:'string'},budget:{type:'string'},'include-personal':{type:'boolean'},
      'project-only':{type:'boolean'},help:{type:'boolean'}
    }})
    if (v.help) { console.log(help); return 0 }
    const [op] = positionals
    check(positionals.length === 1 && ['add','remove','current','list'].includes(op))
    check(!v['include-personal'] || !v['project-only'])
    if (op !== 'add') check(!v['include-personal'] && !v['project-only'] && v.budget === undefined)
    if (v.budget !== undefined) check(/^[1-9][0-9]*$/.test(v.budget) && Number(v.budget) <= 2048)
    const dir = v.project ?? '.'
    let result
    if (op === 'list') {
      check(v.project === undefined)
      result = validate(store(registry,'read')).filter(e => e.enabled).map(e => {
        let available = false
        try { available = activeProject(e.path).revision === e.revision } catch {}
        return {project:e.path,budget:e.budget,personal:e.personal,available}
      })
    } else if (op === 'current') {
      const {project,subtree,budget,allowPersonal:personal} = v.project === undefined ? currentProject() : activeProject(dir)
      result = {project,subtree,budget,personal}
    } else if (op === 'remove') {
      // Retain a disabled boundary even when a nested checkout is later removed.
      const path = stat(resolve(dir)) ? directory(dir) : resolve(dir)
      result = store(registry,'remove',entries => {
        const e = validate(entries).find(entry => entry.path === path)
        check(e)
        e.enabled = false
        return {removed:true}
      })
    } else {
      const path = directory(dir)
      if (v['include-personal']) records(store({personal:true},'read'),true)
      result = store(registry,'init',entries => {
        const binding = integrationId({project:path})
        const prior = validate(entries).find(e => e.path === path)
        if (prior?.enabled) check(prior.binding === binding)
        store({project:path,binding},'init',log => records(log,false))
        const budget = Number(v.budget ?? (prior?.enabled ? prior.budget : 384))
        const personal = !!(v['include-personal'] || (!v['project-only'] && prior?.enabled && prior.personal))
        if (!prior?.enabled || budget !== prior.budget || personal !== prior.personal) {
          const entry = {path,binding,budget,personal,enabled:true,revision:randomUUID()}
          if (prior) Object.assign(prior,entry)
          else entries.push(entry)
        }
        return {project:path,budget,personal}
      })
    }
    if (reporter) reporter(result)
    else console.log(JSON.stringify(result))
    return 0
  } catch {
    if (!reporter) console.error('Project unavailable. Check registration, configured root, identity, storage and options.')
    return 2
  }
}

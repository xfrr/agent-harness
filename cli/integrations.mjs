import { parseArgs, isDeepStrictEqual as equal } from 'node:util'
import { realpathSync, accessSync, constants, lstatSync } from 'node:fs'
import { join, delimiter, isAbsolute, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { adapters } from '../adapters/index.mjs'
import { destinations, patchJSON, patchToml } from '../adapters/integrations.mjs'
import { configuration } from '../adapters/session.mjs'
import { registryId, activeProject } from './projects.mjs'
import { digest, integrationId, store } from './memory/store.mjs'
import { records } from './memory/records.mjs'
import { inspect, commit } from './integration-files.mjs'

const help = `harness install | update | uninstall | restore | doctor --integrations
  --project DIR                 Initialized project (default current directory)
  --multi                       One private adapter for all registered projects
  --agent NAME                  codex, claude, gemini, cursor, copilot
  --only hooks|mcp              Select a component (restore undoes one agent transaction)
  --budget N                    Context limit for install or update
  --include-personal | --project-only
  --dry-run                     Preview changes
  --json                        Machine-readable diagnostics`
const kinds = ['hooks','mcp']
const binaries = {codex:['codex'],claude:['claude'],gemini:['gemini'],cursor:['cursor-agent','agent','cursor'],copilot:['copilot']}
export function detect(agent,project,version) {
  for (const name of binaries[agent]) for (const dir of (process.env.PATH ?? '').split(delimiter)) {
    if (!isAbsolute(dir)) continue
    try {
      const file = realpathSync(join(dir,name))
      if (name === 'agent' && !file.toLowerCase().includes('cursor')) continue
      if (file.startsWith(project + '/') || !lstatSync(file).isFile()) continue
      accessSync(file,constants.X_OK)
      if (!version) return {binary:name}
      const r = spawnSync(file,['--version'],{cwd:'/',timeout:3000,maxBuffer:16384,encoding:'utf8'})
      const found = r.status === 0 && r.stdout.match(/\b\d+\.\d+\.\d+(?:-[\w.]+)?/)?.[0]
      return {binary:name,version:found || 'unknown'}
    } catch { /* Continue through PATH. */ }
  }
  return {binary:null}
}

function receipt(text) {
  const {checksum,...data} = JSON.parse(text)
  if (checksum !== digest(data)) throw Error('modified receipt')
  return data
}

function plan(agent,op,v,scope) {
  const paths = destinations(agent)
  const {project,binding} = scope
  const state = inspect(paths.state,project,true)
  if (inspect(paths.state + '.pending',project,true).text !== null) throw Error('pending transaction')
  let saved = state.text === null ? {version:1,binding,agent,current:{},files:{}} : receipt(state.text)
  if (saved.version !== 1 || saved.agent !== agent) throw Error('modified receipt')
  if (op === 'migrate') {
    if (saved.multi || saved.binding !== integrationId({project})) throw Error('different identity or project')
  } else if (saved.binding !== binding) {
    if (op !== 'install' || Object.keys(saved.current).length) throw Error('different identity or project')
    saved = {version:1,binding,agent,current:{},files:{}}
  }
  const current = saved.current
  const destination = op === 'restore' && saved.previousScope ? saved.previousScope : {binding,multi:!!scope.multi}
  if (destination.binding !== binding) {
    const expected = destination.multi ? registryId() : integrationId({project})
    if (expected !== destination.binding) throw Error('different identity or project')
  }
  const files = structuredClone(saved.files)
  const selected = v.only ? [v.only] : kinds
  const target = {...current}
  if (op === 'restore') {
    if (!saved.previous) throw Error('no backup')
    for (const kind of kinds) target[kind] = saved.previous[kind]
  } else for (const kind of selected) {
    const prior = current[kind]
    if (op === 'uninstall') { delete target[kind]; continue }
    if (!prior && op !== 'install') continue
    const budget = v.budget ?? prior?.budget ?? '384'
    const personal = v['include-personal'] || (!v['project-only'] && !!prior?.personal)
    const fragment = configuration(agent,kind,scope,budget,personal)
    target[kind] = {budget,personal,fragment}
    if (op === 'install' && prior && !equal(prior,target[kind])) throw Error('Use update')
  }
  for (const kind of kinds) if (!target[kind]) delete target[kind]
  if (op !== 'uninstall' && Object.values(target).some(entry => entry.personal))
    records(store({personal:true},'read'),true)
  const grouped = new Map()
  for (const kind of kinds) {
    if (!current[kind] && !target[kind]) continue
    const file = paths[kind]
    if (!grouped.has(file)) grouped.set(file,[])
    grouped.get(file).push({kind,from:current[kind]?.fragment,to:target[kind]?.fragment})
  }
  const changes = []
  for (const [file,edits] of grouped) {
    const entry = inspect(file,project)
    const id = file === paths.hooks ? 'hooks' : 'mcp'
    const meta = files[id] ??= {created:entry.text === null,parents:[]}
    let next
    try {
      if (agent === 'claude' && id === 'mcp' && !!saved.multi !== destination.multi && current.mcp && target.mcp) {
        const stripped = patchJSON(entry.text,agent,saved.multi ? null : project,
          [{kind:'mcp',from:current.mcp.fragment}],meta)
        next = patchJSON(stripped,agent,destination.multi ? null : project,
          [{kind:'mcp',to:target.mcp.fragment}],meta)
      } else next = file.endsWith('.toml') ? patchToml(entry.text,edits[0].from,edits[0].to,meta) :
        patchJSON(entry.text,agent,scope.multi ? null : project,edits,meta)
    } catch { throw Error('invalid, unmanaged or edited ' + edits.map(e => e.kind).join('+')) }
    if (entry.text !== next) changes.push({...entry,next})
    if (!edits.some(e => e.to)) delete files[id]
  }
  const next = {version:1,agent,...destination,current:target,previous:current,files,
    previousScope:{binding:saved.binding,multi:!!saved.multi}}
  state.next = JSON.stringify({...next,checksum:digest(next)})
  const present = selected.filter(kind => current[kind])
  const missing = !present.length && ['doctor','update'].includes(op)
  const settings = Object.entries(target).map(([kind,c]) => kind + '=' + c.budget + (c.personal ? '+personal' : ''))
  return {state,changes,missing,settings:settings.join(' '),components:Object.keys(target),changed:changes.length > 0 || !equal(current,target)}
}

// Inspect all selected profiles before committing any client changes.
export function setupClients(project,agents,migrate,preview,expected) {
  const plans = [], actions = []
  const scope = {project,multi:true,binding:preview ? '0'.repeat(64) : registryId()}
  for (const agent of agents) {
    const raw = inspect(destinations(agent).state,project,true).text
    const saved = raw && receipt(raw)
    const managed = saved && Object.keys(saved.current).length
    const op = !managed ? 'install' : saved.multi ? 'update' : 'migrate'
    if (op === 'migrate' && !migrate) throw Error(agent + ' is pinned. Run setup --migrate at the original root.')
    if (preview && managed && saved.multi) scope.binding = registryId()
    const result = plan(agent,op,{},scope)
    if (result.changed) plans.push(result)
    actions.push({agent,action:result.changed ? op : 'keep',settings:result.settings})
  }
  if (!preview && !equal(actions,expected)) throw Error('Client plan changed. Retry setup.')
  if (!preview && plans.length) commit(plans,project)
  return actions
}

export function integrations([op,...args],reporter) {
  const string = {type:'string'}, flag = {type:'boolean'}
  const {values:v} = parseArgs({args,options:{agent:string,only:string,project:string,budget:string,
    integrations:flag,multi:flag,'dry-run':flag,'include-personal':flag,'project-only':flag,json:flag,help:flag}})
  if (v.help) { console.log(help); return 0 }
  if ((v.agent !== undefined && !Object.hasOwn(adapters,v.agent)) ||
      (v.only !== undefined && (!kinds.includes(v.only) || op === 'restore')) ||
      (v.budget !== undefined && (!/^[1-9][0-9]*$/.test(v.budget) || Number(v.budget)>2048)) ||
      (v['include-personal'] && v['project-only']) ||
      (!['install','update'].includes(op) && (v.budget !== undefined || v['include-personal'] || v['project-only'])))
    throw Error(help)
  const dir = resolve(v.project ?? '.')
  if (!lstatSync(dir).isDirectory()) throw Error('Expected project directory')
  const project = realpathSync(dir)
  const report = [], plans = []
  let failed = false, drift = false
  for (const agent of v.agent ? [v.agent] : Object.keys(adapters)) {
    const probe = detect(agent,project,op === 'doctor')
    let step = 'private destination'
    try {
      if (!v.agent) {
        const managedOnly = ['restore','uninstall','update'].includes(op)
        if ((managedOnly || (!probe.binary && op === 'doctor')) &&
            inspect(destinations(agent).state,project,true).text === null) {
          report.push({agent,...probe,status:probe.binary ? 'not managed' : 'not detected'})
          continue
        }
        if (!probe.binary && op === 'install') {
          report.push({agent,...probe,status:'not detected'})
          continue
        }
      }
      const installed = inspect(destinations(agent).state,project,true).text
      const prior = installed && receipt(installed)
      const multi = !!(v.multi || (prior?.multi && (op !== 'install' || Object.keys(prior.current).length)))
      step = multi ? 'private registry unavailable' : 'project memory or identity unavailable'
      const scope = {project,multi,binding:multi ? registryId() : integrationId({project})}
      if (op !== 'uninstall' && !multi) records(store(scope,'read'),false)
      step = 'private state or destination unavailable'
      const p = plan(agent,op,v,scope)
      let status = p.changed ? op : 'up to date'
      if (p.missing) status = 'not installed'
      else if (op === 'doctor') {
        if (multi) {
          step = 'no active registered project'
          const active = activeProject(project)
          records(store(active,'read'),false)
          if (process.env.HARNESS_SESSION_PROJECT !== undefined) {
            const launch = process.env.HARNESS_SESSION_PROJECT
            if (!isAbsolute(launch) || activeProject(launch).binding !== active.binding) status = 'launch mismatch'
          }
        }
        if (p.changed) status = 'outdated'
        else if (!probe.binary) status = 'client missing'
        else if (probe.version === 'unknown') status = 'version unavailable'
        else if (!multi && process.env.HARNESS_SESSION_PROJECT !== undefined) {
          step = 'invalid launch project'
          const launch = process.env.HARNESS_SESSION_PROJECT
          if (!isAbsolute(launch) || realpathSync(launch) !== project) status = 'launch mismatch'
        }
      }
      if (p.changed) plans.push(p)
      if (p.missing || (op === 'doctor' && status !== 'up to date')) drift = true
      report.push({agent,...probe,status,multi,components:p.components,settings:p.settings})
    } catch (error) {
      failed = true
      const known = /^(pending transaction|modified receipt|different identity or project|no backup|Use update|invalid, unmanaged or edited (hooks|mcp|hooks\+mcp))$/
      report.push({agent,...probe,status:'blocked',reason:known.test(error.message) ? error.message : step})
    }
  }
  const preview = op === 'doctor' || !!v['dry-run']
  if (!failed && !preview && plans.length) {
    try { commit(plans,project) }
    catch (error) {
      failed = true
      report.push({status:'transaction failed',reason:error.message.startsWith('Write failed') ? 'rolled back' : 'inspect journals'})
    }
  }
  if (reporter) reporter(report)
  else if (v.json) console.log(JSON.stringify({preview,failed,report}))
  else {
    console.table(report)
    if (failed) console.error('Integration operation blocked. Check the report.')
    else if (preview) console.log('Read only')
  }
  if (failed) return 2
  return drift || report.every(r => r.status === 'not detected') ? 1 : 0
}

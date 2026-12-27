import { root, version, prefix } from './runtime.mjs'
import { parse } from 'yaml'
import { parseArgs } from 'node:util'
import { createInterface } from 'node:readline/promises'
import { lstatSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { adapters } from '../adapters/index.mjs'
import { runNative } from './native.mjs'
import { detect, integrations, setupClients } from './integrations.mjs'
import { activeProject, projects } from './projects.mjs'
import { store } from './memory/store.mjs'
import { records } from './memory/records.mjs'
import { compose, read, validateConfig } from './engine.mjs'

const help = `harness setup [--project DIR] [--agent NAME ... | --no-agents] [--migrate] [--sync] [--dry-run | --yes]
harness doctor --all [--project DIR] [--agent NAME] [--json]
harness project status [--json]
Setup registers a project, initializes missing coding configuration and installs private multi-project integrations.
Use --migrate at the original pinned root. Use --sync to refresh existing shared files.`
const names = Object.keys(adapters)
const quiet = () => {}

function health(project) {
  let registration = 'unavailable', memory = 'unavailable', shared = 'blocked'
  try {
    const active = activeProject(project)
    if (active.project === project) {
      registration = 'ok'
      records(store(active,'read'),false)
      if (active.allowPersonal) records(store({personal:true},'read'),true)
      memory = 'ok'
    }
  } catch { /* Keep record contents and storage errors private. */ }
  try {
    shared = runNative(['check','--project',project],quiet) ? 'drift' : 'ok'
  } catch { /* Invalid configuration or edited managed files. */ }
  return {project,registration,memory,shared}
}

function diagnostics(project,agent,json) {
  const checks = {cli:version(),installation:prefix ? 'standalone' : 'checkout',...health(project)}
  try {
    const {composition,profiles} = parse(read(root,'harness.yaml'))
    const config = validateConfig(read(project,composition.project_config),profiles)
    checks.config = config.version
  } catch { checks.config = 'missing, invalid or incompatible' }
  let clients
  const code = integrations(['doctor','--integrations','--project',project,...(agent ? ['--agent',agent] : [])],
    report => { clients = report })
  const actions = []
  if (typeof checks.config !== 'number') actions.push('Check .harness/config.yaml and the required CLI version before registration.')
  else if (checks.registration !== 'ok') actions.push('Check project list and register the trusted root with harness project add.')
  else if (checks.memory !== 'ok') actions.push('Check private storage, identity and personal opt-in.')
  if (checks.shared !== 'ok') actions.push('Review harness doctor and harness sync --dry-run.')
  if (code) actions.push('Review harness doctor --integrations and harness setup --dry-run.')
  if (json) console.log(JSON.stringify({node:process.version,...checks,clients,actions}))
  else {
    console.table([checks])
    console.table(clients)
    for (const action of actions) console.log(action)
  }
  return code || Number(actions.length > 0)
}

function inventory(json) {
  let rows
  if (projects(['list'],list => { rows = list.map(({project,budget,personal,available}) =>
    ({budget,personal,...(available ? health(project) :
      {project,registration:'unavailable',memory:'unavailable',shared:'unchecked'})})) }))
    throw Error('Registry unavailable. Check your identity or run harness setup.')
  if (json) console.log(JSON.stringify(rows))
  else console.table(rows)
  return Number(rows.some(r => r.memory !== 'ok' || r.shared !== 'ok'))
}

async function setup(project,v) {
  const preview = v['dry-run']
  const interactive = !preview && !v.yes
  if (interactive && !process.stdin.isTTY) throw Error('Use an interactive terminal, --dry-run or --yes.')
  const rl = interactive && createInterface({input:process.stdin,output:process.stdout})
  try {
    const fresh = !lstatSync(join(project,'.harness/config.yaml'),{throwIfNoEntry:false})
    const root = ['--project',project]
    const sync = fresh || v.sync
    if (fresh) runNative(['init','--progressive',...root,'--dry-run'],quiet)
    else {
      if (!compose({project}).profile) throw Error('Invalid project configuration')
      if (sync) runNative(['sync',...root,'--dry-run'],quiet)
    }
    console.log('Project',JSON.stringify(project))
    let agents = v['no-agents'] ? [] : v.agent ?? names.filter(name => detect(name,project,false).binary)
    if (rl && !v.agent && !v['no-agents']) {
      console.log('Available agents',names.join(', '))
      const answer = (await rl.question('Agents, comma separated [' + (agents.join(',') || 'none') + '] ')).trim()
      if (answer) agents = answer === 'none' ? [] : answer.split(',').map(a => a.trim())
    }
    agents = [...new Set(agents)]
    if (agents.some(a => !names.includes(a))) throw Error('Unknown agent')
    const migrate = interactive || v.migrate
    const plan = setupClients(project,agents,migrate,true)
    if (plan.some(p => p.action === 'migrate'))
      console.log('Migration replaces pinned access with access to all registered projects. Restore from this root to undo.')
    console.log(fresh ? 'Initialize progressive coding profile' : 'Keep existing configuration')
    console.log(sync ? 'Sync shared instructions for all agents' : 'Leave shared instructions unchanged')
    console.log('Register private project memory. Selected clients can send recalled context to their providers.')
    if (agents.length) console.table(plan)
    else console.log('No client changes')
    if (preview) { console.log('Read only'); return 0 }
    if (rl && !/^y(es)?$/i.test((await rl.question('Apply these changes? [y/N] ')).trim())) {
      console.log('Cancelled')
      return 0
    }
    if (fresh) runNative(['init','--progressive',...root],quiet)
    if (sync) runNative(['sync',...root],quiet)
    if (projects(['add',...root],quiet)) throw Error('Registration failed. Check identity, storage and stale roots.')
    setupClients(project,agents,migrate,false,plan)
    console.log('Setup complete. Restart selected clients. Run harness doctor --all to check readiness.')
    return 0
  } finally { if (rl) rl.close() }
}

export async function manage([cmd,...args]) {
  const flag = {type:'boolean'}, string = {type:'string'}
  const options = cmd === 'project' ? {json:flag} : cmd === 'doctor' ?
    {all:flag,json:flag,agent:string,project:string} :
    {project:string,agent:{...string,multiple:true},migrate:flag,sync:flag,'no-agents':flag,'dry-run':flag,yes:flag}
  const {values:v} = parseArgs({args:cmd === 'project' ? args.slice(1) : args,options:{...options,help:flag}})
  if (v.help) { console.log(help); return 0 }
  if (cmd === 'project') return inventory(v.json)
  if (v.agent && v['no-agents'] || v.yes && v['dry-run']) throw Error(help)
  const dir = resolve(v.project ?? '.')
  if (!lstatSync(dir).isDirectory()) throw Error('Expected unlinked directory')
  let project = realpathSync(dir)
  if (!v.project) {
    try { project = activeProject().project } catch { /* Use the requested directory only. */ }
  }
  return cmd === 'doctor' ? diagnostics(project,v.agent,v.json) : setup(project,v)
}

import { homedir } from 'node:os'
import { join, isAbsolute } from 'node:path'
import { parseArgs } from 'node:util'
import { readFileSync, realpathSync } from 'node:fs'
import { configuration, decode, encode, events, eventDirectory } from '../adapters/session.mjs'
import { integrationId, store } from './memory/store.mjs'
import { stage, finish, records } from './memory/records.mjs'
import { registryId, activeProject, selectOptions } from './projects.mjs'
import { recall } from './memory/index.mjs'

const help = `harness session start [--project DIR] [--budget N] [--include-personal]
harness session stage|end --agent NAME [--project DIR]   (JSON stdin)
harness session config --format hooks|mcp --agent NAME (--multi | --project DIR) [--budget N] [--include-personal]
Generated hook and mcp commands are private. See docs/sessions.md.`

export async function runSession(args) {
  const hook = args[0] === 'hook'
  try {
    const string = {type:'string'}
    const {positionals,values:v} = parseArgs({args,allowPositionals:true,options:{
      multi:{type:'boolean'},project:string,agent:string,phase:string,format:string,budget:string,binding:string,
      'include-personal':{type:'boolean'},help:{type:'boolean'}
    }})
    if (v.help) { console.log(help); return 0 }
    const [op] = positionals
    const {agent,phase,format,budget = '384'} = v
    const automatic = hook || op === 'mcp'
    const multi = v.multi || (!automatic && op !== 'config' && v.project === undefined)
    if (positionals.length !== 1 || (multi ? v.project !== undefined : !v.project) ||
        (op !== 'start' && !Object.hasOwn(events,agent)) ||
        (op === 'config') !== (format !== undefined) || hook !== (phase !== undefined) ||
        automatic !== (v.binding !== undefined) || !/^[1-9][0-9]*$/.test(budget) || Number(budget) > 2048)
      throw Error()
    const requested = {budget,includePersonal:v['include-personal'],withReview:true}
    if (op === 'config') {
      const scope = multi ? {multi,binding:registryId()} : {project:realpathSync(v.project)}
      if (!multi) {
        scope.binding = integrationId(scope)
        records(store(scope,'read'),false)
      }
      if (requested.includePersonal) records(store({personal:true},'read'),true)
      const config = configuration(agent,format,scope,budget,requested.includePersonal)
      console.log(typeof config === 'string' ? config : JSON.stringify(config,null,2))
      return 0
    }

    const input = hook || op === 'stage' || op === 'end' ? JSON.parse(readFileSync(0,'utf8')) : null
    const eventRoot = hook ? eventDirectory(agent,input) : undefined
    const cwd = realpathSync('.')
    const launch = process.env.HARNESS_SESSION_PROJECT
    if ((automatic || multi) && launch !== undefined && !isAbsolute(launch)) throw Error()
    const codexHome = automatic && agent === 'codex' && launch && process.env.CODEX_HOME &&
      realpathSync(process.env.CODEX_HOME) === cwd
    const cursorHome = hook && agent === 'cursor' && cwd === join(realpathSync(homedir()),'.cursor')
    const origin = codexHome ? launch : cursorHome ? eventRoot : cwd
    let scope, options = requested
    if (multi) {
      if (automatic && registryId() !== v.binding) throw Error()
      const active = activeProject(origin)
      for (const other of [launch,eventRoot]) {
        if (other && realpathSync(other) !== realpathSync(origin) && activeProject(other).binding !== active.binding)
          throw Error()
      }
      scope = {...active,cwd,origin}
      options = selectOptions(active,requested)
    } else {
      scope = {project:realpathSync(v.project),binding:v.binding,cwd}
      if (automatic && (realpathSync(origin) !== scope.project ||
          (launch && realpathSync(launch) !== scope.project) || integrationId(scope) !== v.binding)) throw Error()
    }
    if (op === 'mcp') {
      await (await import('./session-mcp.mjs')).serve(scope,options)
      return 0
    }
    if (op === 'start') {
      console.log(JSON.stringify(await recall(scope,options)))
      return 0
    }
    if (!hook && !['stage','end'].includes(op)) throw Error()
    const signal = hook ? decode(agent,phase,input,multi ? eventRoot : scope.project) : input
    if (!signal) { console.log('{}'); return 0 }
    const {session,event} = signal
    if (typeof session !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(session)) throw Error()
    let result
    if (phase === 'start') {
      const data = await recall(scope,options)
      result = encode(agent,event,data && JSON.stringify(data))
    } else if (phase === 'failure') {
      result = encode(agent,event,'Check for a recurring failure. Suggest a sanitized preventive step if useful. Never persist raw tool data.')
    } else if (op === 'stage') {
      const {session:ignored,...draft} = input
      result = store(scope,'stage',log => stage(log,agent,session,draft))
    } else {
      result = store(scope,'end',log => finish(log,agent,session))
      if (hook) result = {}
    }
    console.log(JSON.stringify(result))
    return 0
  } catch {
    // Hooks must never block the agent or echo its input on a scope mismatch.
    if (hook) { console.log('{}'); return 0 }
    console.error('Session unavailable. Check project, identity, memory initialization and arguments.')
    return 2
  }
}

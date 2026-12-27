import { homedir } from 'node:os'
import { join, isAbsolute } from 'node:path'
import { parseArgs } from 'node:util'
import { readFileSync, realpathSync } from 'node:fs'
import { configuration, decode, encode, events } from '../adapters/session.mjs'
import { integrationId, store } from './memory/store.mjs'
import { stage, finish, records } from './memory/records.mjs'
import { recall } from './memory/index.mjs'

const help = `harness session start --project DIR [--budget N] [--include-personal]
harness session stage|end --agent NAME --project DIR   (JSON stdin)
harness session config --format hooks|mcp --agent NAME --project DIR [--budget N] [--include-personal]
Generated hook and mcp commands are private. See docs/sessions.md.`

export async function runSession(args) {
  const hook = args[0] === 'hook'
  try {
    const string = {type:'string'}
    const {positionals,values:v} = parseArgs({args,allowPositionals:true,options:{
      project:string,agent:string,phase:string,format:string,budget:string,binding:string,
      'include-personal':{type:'boolean'},help:{type:'boolean'}
    }})
    if (v.help) { console.log(help); return 0 }
    const [op] = positionals
    const {agent,phase,format,budget = '384'} = v
    const automatic = hook || op === 'mcp'
    if (positionals.length !== 1 || !v.project ||
        (op !== 'start' && !Object.hasOwn(events,agent)) ||
        (op === 'config') !== (format !== undefined) || hook !== (phase !== undefined) ||
        automatic !== (v.binding !== undefined) || !/^[1-9][0-9]*$/.test(budget) || Number(budget) > 2048)
      throw Error()
    const project = realpathSync(v.project)
    const scope = {project,binding:v.binding}
    const options = {budget,includePersonal:v['include-personal'],withReview:true}
    if (automatic) {
      const cwd = realpathSync('.')
      // Codex can spawn user-configured stdio servers from CODEX_HOME.
      // Only a trusted, per-launch workspace assertion can disambiguate that case.
      const launch = process.env.HARNESS_SESSION_PROJECT
      if (launch !== undefined && (!isAbsolute(launch) || realpathSync(launch) !== project)) throw Error()
      const codexHome = agent === 'codex' && launch && process.env.CODEX_HOME &&
        realpathSync(process.env.CODEX_HOME) === cwd
      // Cursor user hooks run in ~/.cursor. Decode still requires one matching workspace root.
      const cursorHome = hook && agent === 'cursor' && cwd === join(realpathSync(homedir()),'.cursor')
      if ((cwd !== project && !codexHome && !cursorHome) || integrationId(scope) !== v.binding) throw Error()
      scope.cwd = cwd
    }
    if (op === 'config') {
      scope.binding = integrationId(scope)
      records(store(scope,'read'),false)
      if (options.includePersonal) records(store({personal:true},'read'),true)
      const config = configuration(agent,format,scope,budget,options.includePersonal)
      console.log(typeof config === 'string' ? config : JSON.stringify(config,null,2))
      return 0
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
    const input = JSON.parse(readFileSync(0,'utf8'))
    const signal = hook ? decode(agent,phase,input,project) : input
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

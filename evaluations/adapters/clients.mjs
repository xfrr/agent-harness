import { spawnSync } from 'node:child_process'
import { accessSync, constants } from 'node:fs'
import { delimiter, isAbsolute, join } from 'node:path'
import { disposable, isolatedEnvironment } from '../engine/fixtures.mjs'

const stream = ['--output-format','stream-json']
const clients = {
  codex:{binary:'codex',prefix:['exec'],flags:['--json','--ephemeral','--ignore-user-config',
    '--skip-git-repo-check','--sandbox','read-only'],prompt:[]},
  claude:{binary:'claude',flags:[...stream,'--verbose','--no-session-persistence',
    '--permission-mode','dontAsk','--tools','Read'],prompt:['--print']},
  gemini:{binary:'gemini',flags:[...stream,'--approval-mode','plan'],prompt:['--prompt']},
  cursor:{binary:'cursor-agent',flags:[...stream,'--mode','ask'],prompt:['--print']},
  copilot:{binary:'copilot',flags:['--output-format','json','--no-auto-update','--no-ask-user',
    '--plan','--available-tools=view'],prompt:['--prompt']}
}
export const names = Object.keys(clients)
const capabilities = ['headless','structured','modelSelection','sessionControl','sandbox','toolEvents',
  'usage','cost','filesystemDiff','skillLoad']
const knownFlags = {
  headless:/--print\b|--prompt\b/,structured:/--output-format\b|--json\b/,
  modelSelection:/--model\b/,sessionControl:/--(?:ephemeral|resume|session-id|no-session-persistence)\b/,
  sandbox:/--sandbox\b/
}

function clientFor(agent) {
  if (!names.includes(agent)) throw Error('Unknown native agent')
  return clients[agent]
}

export function invocation(agent,model,prompt,binary = clientFor(agent).binary) {
  const c = clientFor(agent)
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,127}$/.test(model) || model === 'auto' ||
      typeof prompt !== 'string' || !prompt.trim() || prompt.startsWith('-') || prompt.length > 8192 ||
      !(binary === c.binary || (agent === 'cursor' && binary === 'agent')))
    throw Error('Expected explicit model, registered client and bounded prompt')
  return {binary,args:[...(c.prefix ?? []),...c.flags,'--model',model,...c.prompt,prompt]}
}

export function describe(agent,binary,version,help) {
  const c = clientFor(agent)
  const available = Boolean(version && help)
  const required = [...c.flags,...c.prompt,'--model'].filter(s => s.startsWith('--')).map(s => s.split('=')[0])
  const missing = required.filter(flag => !help.match(new RegExp(flag + '(?![a-z-])')))
  if (agent === 'cursor' && !/cursor/i.test(help)) missing.push('cursor identity')
  if (c.flags.includes('stream-json') && !help.includes('stream-json')) missing.push('stream-json')
  if (agent === 'gemini' && !help.includes('plan')) missing.push('plan')
  const features = {}
  for (const name of capabilities) {
    const advertised = knownFlags[name]?.test(help) || (agent === 'codex' && name === 'headless' && /exec/.test(help))
    features[name] = !binary ? 'UNAVAILABLE' : available && advertised ? 'SUPPORTED' : 'UNKNOWN'
  }
  const reason = !binary ? 'Executable not found' : !available ? 'Version or help unavailable' :
    missing.length ? 'Missing advertised options or identity' : 'Help only. Runtime telemetry not verified'
  return {agent,binary,version,features,reason,missing,compatible:available && !missing.length,
    authenticated:null,liveVerified:false}
}

// Only fixed --version/--help requests. Never probe auth or inherit provider secrets.
export function probe(agent) {
  const c = clientFor(agent)
  const path = (process.env.PATH ?? '').split(delimiter).filter(p => isAbsolute(p) && p !== process.cwd())
  for (const binary of agent === 'cursor' ? [c.binary,'agent'] : [c.binary]) {
    const dir = path.find(p => {
      try { accessSync(join(p,binary),constants.X_OK); return true } catch { return false }
    })
    if (!dir) continue
    return disposable(home => {
      function inspect(args) {
        const r = spawnSync(join(dir,binary),args,{cwd:home,encoding:'utf8',timeout:15000,
          maxBuffer:262144,killSignal:'SIGKILL',env:{...isolatedEnvironment(home),PATH:path.join(delimiter),
            CI:'true',NO_COLOR:'1',DISABLE_AUTOUPDATER:'1',COPILOT_AUTO_UPDATE:'false'}})
        return r.status === 0 ? r.stdout + r.stderr : ''
      }
      const version = inspect(['--version']).match(/\b\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?\b/)?.[0] ?? null
      return describe(agent,binary,version,inspect([...(c.prefix ?? []),'--help']))
    })
  }
  return describe(agent,null,null,'')
}

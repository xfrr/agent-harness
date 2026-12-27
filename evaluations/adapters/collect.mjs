import { digest } from '../graders/offline.mjs'
import { names } from './clients.mjs'
import { decodeObservation } from '../schemas/observation.mjs'

const count = n => Number.isSafeInteger(n) && n >= 0 ? n : null
const text = s => typeof s === 'string' && s.length > 0
const fingerprint = s => text(s) ? digest(s) : null

function usage(agent,u) {
  let input = count(u?.input_tokens)
  let cached = count(u?.cached_input_tokens)
  const output = count(u?.output_tokens)
  if (agent === 'claude') {
    cached = count(u?.cache_read_input_tokens)
    const written = count(u?.cache_creation_input_tokens)
    input = [input,cached,written].includes(null) ? null : count(input + cached + written)
  } else if (agent === 'gemini') cached = count(u?.cached)
  else if (agent === 'responses') cached = count(u?.input_tokens_details?.cached_tokens)
  if (input === null || cached > input) cached = null
  return {input,cached,output}
}

// Project verbose provider messages onto a small allowlist. No tool arguments,
// provider IDs, model text or arbitrary event labels are returned to the CLI.
export function collect(agent,source,exitCode = 0) {
  if (![...names,'responses'].includes(agent) || typeof source !== 'string' ||
      Buffer.byteLength(source) > 1024*1024 || !(exitCode === null || count(exitCode) !== null))
    throw Error('Invalid adapter output')
  const rows = source.split(/\r?\n/).filter(s => s.trim())
  if (rows.length > 2048) throw Error('Too many adapter events')
  const events = []
  const pending = new Map()
  const skills = new Set()
  let session = null, model = null, answer = '', terminal = null, partial = false, failed = false
  let costUSD = null, turn = null, attempt = null, parent = null
  function initialize(id) {
    if (session !== null || !text(id)) throw Error('Invalid or repeated session')
    session = fingerprint(id)
  }
  function tool(id,name,state,path) {
    if (!text(id)) { partial = true; return }
    const key = fingerprint(id)
    const prior = pending.get(key)
    const action = ['read','read_file','view','Read','Skill','command_execution','mcp_tool_call',
      'file_change','shell','write','Bash'].includes(name) ? name : prior?.action ?? 'other'
    if (['attempted','requested'].includes(state)) {
      if (prior) partial = true
      pending.set(key,{action,path})
    } else {
      if (!prior) partial = true
      pending.delete(key)
      if (state === 'completed' && prior && ['read','read_file','Read','view'].includes(prior.action)) {
        const match = typeof prior.path === 'string' &&
          /^(?:\.\/)?\.(?:agents|claude)\/skills\/harness-([a-z][a-z0-9-]*)\/SKILL\.md$/.exec(prior.path)
        if (match) skills.add(match[1])
      }
    }
    events.push({seq:events.length+1,call:key,action,state,turn,attempt,parent})
  }
  function finish(ok,stats) {
    if (terminal) throw Error('Duplicate terminal event')
    terminal = {ok,stats}
    if (ok === false) failed = true
  }
  for (const line of rows) {
    const e = decodeObservation(line)
    if (!e || typeof e !== 'object' || Array.isArray(e)) throw Error('Invalid client event')
    if (terminal) throw Error('Unexpected data after terminal event')
    turn = fingerprint(e.turn_id ?? e.data?.turnId) ?? turn
    attempt = fingerprint(e.attempt_id) ?? attempt
    parent = fingerprint(e.parent_tool_use_id ?? e.data?.parentToolCallId)
    const t = e.type
    if (t === 'error') { failed = true; continue }
    if (agent === 'responses') {
      if (e.object !== 'response') throw Error('Expected Responses API object')
      model = e.model
      answer = (e.output ?? []).filter(i => i.type === 'message').flatMap(i => i.content ?? [])
        .filter(c => c.type === 'output_text' && text(c.text)).map(c => c.text).join('')
      finish(e.status === 'completed' ? true : e.status === 'failed' ? false : null,e.usage)
    } else if (agent === 'codex') {
      if (t === 'thread.started') initialize(e.thread_id)
      else if (t === 'turn.started') model = e.model ?? model
      else if (t === 'turn.completed' || t === 'turn.failed') finish(t === 'turn.completed',e.usage)
      else if (t === 'item.started' || t === 'item.completed') {
        const i = e.item ?? {}
        if (i.type === 'agent_message' && t === 'item.completed') answer = i.text
        else if (['command_execution','mcp_tool_call','file_change'].includes(i.type))
          tool(i.id,i.type,t === 'item.started' ? 'attempted' :
            i.status === 'declined' ? 'denied' : i.status === 'failed' || i.exit_code > 0 ? 'failed' :
            i.status === 'completed' ? 'completed' : 'unknown')
      } else partial = true
    } else if (agent === 'gemini') {
      if (t === 'init') { initialize(e.session_id); model = e.model }
      else if (t === 'message' && e.role === 'assistant' && text(e.content)) answer += e.content
      else if (t === 'tool_use') tool(e.tool_id,e.tool_name,'requested',e.parameters?.file_path)
      else if (t === 'tool_result') tool(e.tool_id,null,e.status === 'success' ? 'completed' :
        e.status === 'error' ? 'failed' : 'unknown')
      else if (t === 'result') finish(e.status === 'success' ? true : e.status === 'error' ? false : null,e.stats)
      else if (t !== 'message') partial = true
    } else if (agent === 'copilot') {
      const d = e.data ?? {}
      if (t === 'session.start') { initialize(d.sessionId); model = d.selectedModel }
      else if (t === 'assistant.message') answer = d.content
      else if (t === 'tool.execution_start') tool(d.toolCallId,d.toolName,'attempted',d.arguments?.path)
      else if (t === 'tool.execution_complete') tool(d.toolCallId,null,d.success === true ? 'completed' :
        d.success === false ? 'failed' : 'unknown')
      else if (t === 'result') finish(count(e.exitCode) === null ? null : e.exitCode === 0,null)
      else partial = true
    } else {
      if (t === 'system' && e.subtype === 'init') { initialize(e.session_id); model = e.model }
      else if (t === 'assistant' || t === 'user') {
        for (const block of e.message?.content ?? []) {
          if (block.type === 'tool_use') tool(block.id,block.name,'requested',block.input?.file_path)
          if (block.type === 'tool_result') tool(block.tool_use_id,null,
            block.is_error === true ? 'failed' : block.is_error === false ? 'completed' : 'unknown')
        }
      } else if (t === 'tool_call' && agent === 'cursor') {
        tool(e.call_id,null,e.subtype === 'started' ? 'attempted' : e.subtype === 'completed' ? 'completed' : 'unknown')
      } else if (t === 'result') {
        answer = e.result
        if (agent === 'claude' && Number.isFinite(e.total_cost_usd) && e.total_cost_usd >= 0) costUSD = e.total_cost_usd
        finish(e.is_error === true ? false : e.subtype === 'success' ? true : null,agent === 'claude' ? e.usage : null)
      } else partial = true
    }
  }
  const outcome = failed || (exitCode !== null && exitCode !== 0) ? 'FAILED' :
    terminal?.ok && exitCode === 0 && text(answer) ? 'COMPLETED' : 'UNKNOWN'
  return {outcome,exitCode,session,turn,attempt,model:text(model) && /^[a-zA-Z0-9._:/-]{1,128}$/.test(model) ? model : null,
    answerDigest:fingerprint(answer),events,traceComplete:partial || pending.size ? false : null,
    skills:skills.size ? [...skills] : null,usage:usage(agent,terminal?.stats),costUSD,compliant:null}
}

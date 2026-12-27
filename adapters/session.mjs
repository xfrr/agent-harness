import { entrypoint } from '../cli/runtime.mjs'
import { isAbsolute } from 'node:path'
import { realpathSync } from 'node:fs'

export const events = {
  codex:['SessionStart','PostToolUse','SessionEnd'],
  claude:['SessionStart','PostToolUseFailure','SessionEnd'],
  gemini:['SessionStart','AfterTool','SessionEnd'],
  cursor:['sessionStart','postToolUseFailure','sessionEnd'],
  copilot:['sessionStart','postToolUseFailure','sessionEnd']
}

export function eventDirectory(agent,input) {
  const roots = agent === 'cursor' ? input.workspace_roots : [input.cwd]
  if (!Array.isArray(roots) || roots.length !== 1 || !isAbsolute(roots[0])) throw Error()
  return realpathSync(roots[0])
}

export function decode(agent,phase,input,project) {
  const event = events[agent][['start','failure','end'].indexOf(phase)]
  if (!event || (input.hook_event_name ?? input.hookEventName ?? event) !== event ||
      input.agent_id || input.agentId || input.subagent_id) throw Error()
  if (eventDirectory(agent,input) !== project) throw Error()
  const session = agent === 'copilot' ? input.sessionId : input.session_id ?? input.conversation_id
  if (agent === 'cursor' && input.conversation_id && session !== input.conversation_id) throw Error()
  if (phase === 'failure') {
    const response = input.tool_response
    if (agent === 'codex' && response?.isError !== true && !response?.error) return null
    if (agent === 'gemini' && !response?.error) return null
  }
  return {event,session}
}

export function encode(agent,event,context) {
  if (!context) return {}
  if (agent === 'cursor') return {additional_context:context}
  if (agent === 'copilot') return {additionalContext:context}
  return {hookSpecificOutput:{hookEventName:event,additionalContext:context}}
}

const quote = value => "'" + value.replaceAll("'","'\\''") + "'"
export function configuration(agent,format,scope,budget,personal) {
  const cli = entrypoint()
  const selection = scope.multi ? ['--multi'] : ['--project',scope.project]
  const common = ['--agent',agent,...selection,'--binding',scope.binding,
    '--budget',String(budget),...(personal ? ['--include-personal'] : [])]
  if (format === 'mcp') {
    const args = [cli,'session','mcp',...common]
    if (agent === 'codex') return '[mcp_servers.harness_memory]\ncommand = ' +
      JSON.stringify(process.execPath) + '\nargs = ' + JSON.stringify(args) +
      '\nenv_vars = ["HARNESS_MEMORY_HOME", "HARNESS_MEMORY_USER", "HARNESS_SESSION_PROJECT", "CODEX_HOME"]'
    const type = agent === 'gemini' ? {} : {type:agent === 'copilot' ? 'local' : 'stdio'}
    const extra = agent === 'copilot' ? {tools:['harness_recall','harness_review']} : {}
    return {mcpServers:{harness_memory:{...type,command:process.execPath,args,...extra}}}
  }
  if (format !== 'hooks') throw Error()
  const hooks = {}
  for (const [index,event] of events[agent].entries()) {
    const phase = ['start','failure','end'][index]
    const command = [process.execPath,cli,'session','hook','--phase',phase,...common].map(quote).join(' ')
    const handler = {type:'command',command}
    if (agent === 'cursor') hooks[event] = [{command}]
    else if (agent === 'copilot') hooks[event] = [{type:'command',bash:command}]
    else hooks[event] = [{hooks:[handler]}]
  }
  return ['cursor','copilot'].includes(agent) ? {version:1,hooks} : {hooks}
}

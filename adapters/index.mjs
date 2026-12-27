import { homedir } from 'node:os'
import { join, isAbsolute, resolve } from 'node:path'

export const adapters = {
  codex: { skills:'.agents/skills', project:'AGENTS.md', user:'AGENTS.md', env:'CODEX_HOME', dir:'.codex' },
  cursor: { dir:'.cursor', skills:'.agents/skills', goRule:'.cursor/rules/harness-go.mdc', project:'AGENTS.md', manual:'Cursor User Rules' },
  claude: { skills:'.claude/skills', goRule:'.claude/rules/harness-go.md', project:'CLAUDE.md', user:'CLAUDE.md', env:'CLAUDE_CONFIG_DIR', dir:'.claude' },
  gemini: { skills:'.agents/skills', project:'GEMINI.md', user:'GEMINI.md', env:'GEMINI_CLI_HOME', dir:'.gemini' },
  copilot: { skills:'.agents/skills', goRule:'.github/instructions/harness-go.instructions.md', project:'.github/copilot-instructions.md', user:'copilot-instructions.md',
    env:'COPILOT_HOME', dir:'.copilot' }
}

export function userRoot(adapter) {
  const custom = adapter.env && process.env[adapter.env]
  if (custom && !isAbsolute(custom)) throw Error('Expected absolute ' + adapter.env)
  const dir = custom && adapter.env !== 'GEMINI_CLI_HOME'
    ? resolve(custom) : resolve(custom || homedir(),adapter.dir)
  if (dir === homedir()) throw Error('User configuration must use a dedicated directory')
  return dir
}

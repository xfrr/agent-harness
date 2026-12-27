import { homedir } from 'node:os'
import { join, isAbsolute, resolve } from 'node:path'

export const adapters = {
  codex: { project:'AGENTS.md', user:'AGENTS.md', env:'CODEX_HOME', dir:'.codex' },
  cursor: { project:'AGENTS.md', manual:'Cursor User Rules' },
  claude: { project:'CLAUDE.md', user:'CLAUDE.md', env:'CLAUDE_CONFIG_DIR', dir:'.claude' },
  gemini: { project:'GEMINI.md', user:'GEMINI.md', env:'GEMINI_CLI_HOME', dir:'.gemini' },
  copilot: { project:'.github/copilot-instructions.md', user:'copilot-instructions.md',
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

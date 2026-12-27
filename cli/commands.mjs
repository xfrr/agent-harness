import { parseArgs } from 'node:util'
import { readFileSync } from 'node:fs'
import { formatReport, moduleReport } from './detection.mjs'
import { currentProject, selectOptions } from './projects.mjs'
import { compose } from './engine.mjs'

const help = `harness detect | compose | explain <id> | conflicts
  --auto           Detect project markers for activation (implicit for detect)
  --scope DIR      Scan a project-relative subtree (implies --auto)
  --project DIR    Consumer root (default: current directory)
  --shared         Project-selected profile only (default without session options)
  --profile NAME   Temporary session profile
  --private        Include local preferences
  --memory         Compose private project context with --project DIR or --active
  --active         Resolve the registered project from the current directory (compose --memory)
  --include-personal  Include opted-in general memories with --memory
  --topic LABEL    Memory key prefix (compose --memory)
  --budget N       Maximum memory tokens (default 384, max 2048)
  --task FILE      Temporary task rules in front matter format
  --select         Apply activation with empty context
  --file PATH      Declare a project file label (repeatable, implies --select)
  --intent NAME    Declare a task label (repeatable, implies --select)
  --json           Structured output
harness --version | self --help | migrate --help
harness setup [--agent NAME] [--migrate] [--dry-run | --yes] [--project DIR]
harness doctor --all [--project DIR] [--json]
harness project add|remove|current|list|status [--project DIR]
harness memory --help
harness session --help
harness eval --help (optional source checkout)
harness install | update | uninstall | restore | doctor --integrations [--multi] [--agent NAME] [--dry-run]
harness init [--progressive | --hybrid] [--project DIR]
harness sync [--diff | --repair | --prune] [--protect-format] | check | doctor [--project DIR] [--agent NAME] [--dry-run]
harness sync | check | doctor | export --user --agent NAME
Agents: codex, cursor, claude, gemini, copilot
Legacy copy: harness sync|check <directory>`

function trace(rule) {
  const header = [rule.id,rule.scope,rule.strategy,...rule.reasons].join(' | ')
  return [header,...rule.candidates.map(c =>
    '[' + c.status + '] ' + c.layer + ' ' + c.source + ' (' + c.scope + ', ' + c.strategy + ') ' + c.reason + '\n' + c.body
  )].join('\n\n')
}

export async function run(args) {
  const {values:v, positionals:p} = parseArgs({args,allowPositionals:true,options:{
    active:{type:'boolean'},memory:{type:'boolean'}, 'include-personal':{type:'boolean'}, topic:{type:'string'}, budget:{type:'string'},
    auto:{type:'boolean'}, scope:{type:'string'},
    select:{type:'boolean'}, file:{type:'string',multiple:true}, intent:{type:'string',multiple:true},
    project:{type:'string'}, profile:{type:'string'}, task:{type:'string'},
    shared:{type:'boolean'}, private:{type:'boolean'}, json:{type:'boolean'}, help:{type:'boolean'}
  }})
  if (v.help) { console.log(help); return 0 }
  const [cmd,id] = p
  if (!['detect','compose','explain','conflicts'].includes(cmd) || p.length !== (cmd === 'explain' ? 2 : 1))
    throw Error(help)
  if (v.active && (!v.memory || v.project !== undefined || v.shared || cmd !== 'compose'))
    throw Error('Use --active only with compose --memory and without --project')
  let active
  if (v.active) {
    try {
      active = currentProject()
      v.project = active.project
    } catch { throw Error('No active registered project') }
  }
  if (v.memory && (cmd !== 'compose' || !v.project || v.shared))
    throw Error('Memory requires session compose with explicit --project DIR')
  if (!v.memory && [v.topic,v.budget,v['include-personal']].some(x => x !== undefined))
    throw Error('Memory selectors require --memory')
  if (cmd === 'detect' && (v.private || v.task !== undefined || v.file))
    throw Error('detect accepts only observed evidence, not --file, --task or --private')
  const auto = cmd === 'detect' || v.auto || v.scope !== undefined
  const context = v.select || v.file || v.intent ? {files:v.file, tasks:v.intent} : undefined
  const session = v.memory || auto || context !== undefined || v.private || v.profile !== undefined || v.task !== undefined
  if (v.shared && session) throw Error('Shared mode excludes selection and session options')
  const {rules, conflicts, profile, traces, detection} = compose({
    context, auto, scope:v.scope, project:v.project, profile:v.profile, personal:v.private,
    task:v.task === undefined ? undefined : readFileSync(v.task,'utf8')})
  if (cmd === 'detect') {
    const report = {...detection, profile, modules:moduleReport(traces), conflicts:conflicts.map(r=>r.id)}
    console.log(v.json ? JSON.stringify(report,null,2) : formatReport(report))
    return conflicts.length ? 1 : 0
  }
  const audience = session ? 'session' : 'shared'
  if (cmd === 'compose') {
    if (conflicts.length) {
      console.error('Composition blocked. Run conflicts with the same options.')
      return 1
    }
    let memory
    if (v.memory) {
      try {
        const {recall} = await import('./memory/index.mjs')
        const options = {topic:v.topic,budget:v.budget,includePersonal:v['include-personal']}
        memory = active ? await recall(active,selectOptions(active,options))
          : await recall({project:v.project},options)
      } catch { throw Error('Private memory unavailable. Check storage and selection or omit --memory.') }
    }
    const markdown = ['# Agent instructions (' + audience + ')',...rules.map(r =>
      '## ' + r.id + '\n\n' + r.active.join('\n\n'))].join('\n\n')
    const appendix = memory ? '\n\n# Private reference data\n\n' + JSON.stringify(memory) : ''
    console.log(v.json ? JSON.stringify({audience,profile,detection,rules,memory},null,2) : markdown + appendix)
  } else {
    const selected = cmd === 'explain' ? traces.filter(r => r.id === id) : conflicts
    if (cmd === 'explain' && !selected.length) throw Error('Unknown rule ID: ' + id)
    console.log(v.json ? JSON.stringify(selected,null,2) :
      selected.map(trace).join('\n\n') || 'No structural conflicts.')
    if (selected.some(r => r.reasons.length)) return 1
  }
  return 0
}

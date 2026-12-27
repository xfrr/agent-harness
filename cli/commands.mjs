import { parseArgs } from 'node:util'
import { readFileSync } from 'node:fs'
import { compose } from './engine.mjs'

const help = `harness compose | explain <id> | conflicts
  --project DIR    Consumer root (default: current directory)
  --shared         Project-selected profile only (default without session options)
  --profile NAME   Temporary session profile
  --private        Include local preferences
  --task FILE      Temporary task rules in front matter format
  --select         Apply activation with empty context
  --file PATH      Declare a project file label (repeatable, implies --select)
  --intent NAME    Declare a task label (repeatable, implies --select)
  --json           Structured output
harness init | sync | check | doctor [--project DIR] [--agent NAME] [--dry-run]
harness sync | check | doctor | export --user --agent NAME
Agents: codex, cursor, claude, gemini, copilot
Legacy copy: harness sync|check <directory>`

function trace(rule) {
  const header = [rule.id,rule.scope,rule.strategy,...rule.reasons].join(' | ')
  return [header,...rule.candidates.map(c =>
    '[' + c.status + '] ' + c.layer + ' ' + c.source + ' (' + c.scope + ', ' + c.strategy + ') ' + c.reason + '\n' + c.body
  )].join('\n\n')
}

export function run(args) {
  const {values:v, positionals:p} = parseArgs({args,allowPositionals:true,options:{
    select:{type:'boolean'}, file:{type:'string',multiple:true}, intent:{type:'string',multiple:true},
    project:{type:'string'}, profile:{type:'string'}, task:{type:'string'},
    shared:{type:'boolean'}, private:{type:'boolean'}, json:{type:'boolean'}, help:{type:'boolean'}
  }})
  if (v.help) { console.log(help); return 0 }
  const [cmd,id] = p
  if (!['compose','explain','conflicts'].includes(cmd) || p.length !== (cmd === 'explain' ? 2 : 1))
    throw Error(help)
  const context = v.select || v.file || v.intent ? {files:v.file, tasks:v.intent} : undefined
  const session = context !== undefined || v.private || v.profile !== undefined || v.task !== undefined
  if (v.shared && session) throw Error('Shared mode excludes selection and session options')
  const {rules, conflicts, profile, traces} = compose({context,project:v.project,profile:v.profile,personal:v.private,
    task:v.task === undefined ? undefined : readFileSync(v.task,'utf8')})
  const audience = session ? 'session' : 'shared'
  if (cmd === 'compose') {
    if (conflicts.length) {
      console.error('Composition blocked. Run conflicts with the same options.')
      return 1
    }
    const markdown = ['# Agent instructions (' + audience + ')',...rules.map(r =>
      '## ' + r.id + '\n\n' + r.active.join('\n\n'))].join('\n\n')
    console.log(v.json ? JSON.stringify({audience,profile,rules},null,2) : markdown)
  } else {
    const selected = cmd === 'explain' ? traces.filter(r => r.id === id) : conflicts
    if (cmd === 'explain' && !selected.length) throw Error('Unknown rule ID: ' + id)
    console.log(v.json ? JSON.stringify(selected,null,2) :
      selected.map(trace).join('\n\n') || 'No structural conflicts.')
    if (selected.some(r => r.reasons.length)) return 1
  }
  return 0
}

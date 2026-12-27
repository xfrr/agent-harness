import { privateRoot } from './runtime.mjs'
import { parseArgs } from 'node:util'
import { dirname, join, relative, resolve, parse as pathInfo, sep } from 'node:path'
import { lstatSync, mkdirSync, writeFileSync, readdirSync, unlinkSync, statSync, realpathSync } from 'node:fs'
import { parse } from 'yaml'
import { distribution, owned } from '../adapters/progressive.mjs'
import { adapters, userRoot } from '../adapters/index.mjs'
import { compose, read as input } from './engine.mjs'
import { instructions } from './metadata.mjs'
import { read, inspectBlock, inspectGenerated, integrityError } from './blocks.mjs'
import { showDiff, protectFormat } from './sync-review.mjs'

const root = resolve(import.meta.dirname,'..')
const manifest = () => parse(input(root,'harness.yaml'))
const render = rules => rules.map(([id,text]) => '## ' + id + '\n\n' + text).join('\n\n')

function personal() {
  const c = manifest().composition
  const prefs = instructions(input(privateRoot(root),c.personal),'personal',c.scopes)
  return '# Personal preferences\n\n' + render([...prefs].map(([id,r])=>[id,r.body]))
}

function directory(path) {
  const stat = lstatSync(path,{throwIfNoEntry:false})
  if (stat && !stat.isDirectory()) throw Error('Expected unlinked directory: ' + path)
}

// A private destination must never be a worktree or a path inside one.
function checkUserRoot(path) {
  directory(path)
  let current = path
  while (!lstatSync(current,{throwIfNoEntry:false})) current = dirname(current)
  current = realpathSync(current)
  for (;;) {
    if (lstatSync(join(current,'.git'),{throwIfNoEntry:false}))
      throw Error('Refusing to place personal preferences inside a Git working tree')
    if (current === pathInfo(current).root) break
    current = dirname(current)
  }
}

function destination(dir, relative) {
  let parent = dir
  for (const part of relative.split(sep).slice(0,-1)) {
    if (!part || part === '..' || part === '.') throw Error('Invalid destination')
    parent = join(parent,part)
    directory(parent)
  }
  return join(dir,relative)
}

// Only consider generated files belonging to the selected native destinations.
function staleFiles(dir,names,files) {
  const paths = new Set()
  const roots = new Set()
  for (const name of names) {
    const {skills,goRule} = adapters[name]
    if (goRule) paths.add(goRule)
    roots.add(skills)
  }
  for (const folder of roots) {
    const path = destination(dir,folder)
    directory(path)
    if (!lstatSync(path,{throwIfNoEntry:false})) continue
    for (const entry of readdirSync(path)) {
      if (/^harness-[a-z0-9-]+$/.test(entry)) paths.add(join(folder,entry,'SKILL.md'))
    }
  }
  for (const path of paths) {
    const file = destination(dir,path)
    if (files.has(file)) continue
    const text = read(file)
    if (text?.includes('<!-- harness:generated ')) files.set(file,{remove:true})
  }
}

function apply(files,cmd,options,log) {
  const {user,prune,diff,repair} = options
  const changes = []
  let invalid = false
  for (const [file,{body,generated,remove,ignore}] of files) {
    directory(dirname(file))
    const old = read(file)
    if (!ignore && old?.includes('<!-- harness:start') && old.includes(user ? '# Shared instructions' : '# Personal preferences'))
      throw Error('Refusing to switch the audience of a managed block')
    let result
    if (ignore) result = {next:protectFormat(ignore,files,old ?? '')}
    else if (remove) {
      if (!owned(old ?? '')) throw Error('Unmanaged or edited native file: ' + file)
      result = {next:null}
    } else if (generated) {
      result = old === null || owned(old) ? {next:body} : inspectGenerated(old,body,file)
    } else if (cmd === 'init') result = {next:old ?? body}
    else result = inspectBlock(old ?? '',body,file)
    const {next,issue,repairable} = result
    if (issue) {
      if (user) throw Error('Edited personal block. Restore it before syncing: ' + file)
      if (diff) {
        invalid = true
        log(integrityError(file,result).message)
      } else if (!repair || !repairable) throw integrityError(file,result)
      else log('Repair',file,issue)
    }
    if (diff && old !== next)
      showDiff(relative(resolve(options.project ?? '.'),file),result.before ?? old ?? '',result.after ?? next ?? '',log)
    if (old !== next) changes.push({file,old,next})
    if (cmd === 'doctor' || old !== next)
      log(remove ? 'Obsolete' : old === next ? 'OK' : old === null ? 'Missing' : 'Changed',file)
  }
  if (!changes.length) log('Up to date')
  if (['check','doctor'].includes(cmd)) return changes.length ? 1 : 0
  if (diff) return invalid ? 2 : changes.length ? 1 : 0
  if (options['dry-run']) return 0
  if (!prune && changes.some(change => change.next === null))
    throw Error('Obsolete generated files. Review --dry-run before sync --prune.')
  for (const {file,old,next} of changes) {
    mkdirSync(dirname(file),{recursive:true,mode:user ? 0o700 : 0o755})
    if (read(file) !== old) throw Error('File changed during sync: ' + file)
    if (next === null) unlinkSync(file)
    else writeFileSync(file,next,{flag:old === null ? 'wx' : 'w',mode:user ? 0o600 : 0o644})
    if (read(file) !== next) throw Error('Sync verification failed: ' + file)
    log(next === null ? 'Removed' : 'Updated',file)
  }
  return 0
}

export function runNative([cmd,...args],log = console.log) {
  const {values:v} = parseArgs({args,options:{
    diff:{type:'boolean'}, repair:{type:'boolean'}, 'protect-format':{type:'boolean'},
    hybrid:{type:'boolean'}, progressive:{type:'boolean'}, prune:{type:'boolean'}, project:{type:'string'}, agent:{type:'string'}, user:{type:'boolean'},
    'dry-run':{type:'boolean'}, help:{type:'boolean'}
  }})
  if (v.help) {
    console.log('doctor --all [--project DIR] [--agent NAME] [--json] | doctor --integrations\ninit [--project DIR] [--progressive | --hybrid] | sync [--diff | --repair | --prune] [--protect-format] | check/doctor [--agent NAME] [--project DIR | --user] | export --user --agent NAME\nUse --dry-run with init or sync.\nProject sync only: --diff previews changes, --repair restores verified targets, --protect-format adds Prettier exclusions.')
    return 0
  }
  if ((v.diff || v.repair || v['protect-format']) && (cmd !== 'sync' || v.user))
    throw Error('Use --diff, --repair and --protect-format with project sync only')
  if (v.repair && (v.prune || v.diff)) throw Error('Review --diff separately before --repair. Do not combine repair and prune.')
  if (v.hybrid && (cmd !== 'init' || v.progressive)) throw Error('Use --hybrid with init only and without --progressive')
  if (v.progressive && cmd !== 'init') throw Error('Use --progressive with init only')
  if (v.prune && (cmd !== 'sync' || v.user)) throw Error('Use --prune with project sync only')
  const dry = v['dry-run']
  if (dry && !['init','sync'].includes(cmd)) throw Error('Use --dry-run with init or sync')
  if (v.agent !== undefined && !Object.hasOwn(adapters,v.agent)) throw Error('Unknown agent')
  if (cmd === 'export' && !v.user) throw Error('Export requires --user')
  const files = new Map()
  if (v.user) {
    if (!v.agent || v.project !== undefined || cmd === 'init')
      throw Error('Use --user with a single --agent and no project')
    const adapter = adapters[v.agent]
    if (cmd === 'export') { console.log(personal()); return 0 }
    if (adapter.manual) throw Error('Use export --user --agent cursor and paste into Cursor User Rules')
    const dir = userRoot(adapter)
    checkUserRoot(dir)
    if (v.agent === 'codex' && read(join(dir,'AGENTS.override.md'))?.trim())
      throw Error('AGENTS.override.md shadows the user AGENTS.md')
    files.set(join(dir,adapter.user),{body:personal()})
  } else {
    const dir = resolve(v.project ?? '.')
    directory(dir)
    if (!statSync(dir).isDirectory()) throw Error('Invalid project directory')
    if (cmd === 'init') {
      if (v.agent !== undefined) throw Error('init is agent independent')
      files.set(join(dir,'.harness/config.yaml'),{body:'version: 2\nrequires: 1.0.0\nprofile: coding\n' +
        (v.hybrid ? 'distribution: hybrid\n' : v.progressive ? 'distribution: progressive\n' : '')})
    } else {
      const plan = compose({project:dir,native:true})
      if (plan.conflicts.length) throw Error('Resolve composition conflicts before syncing')
      const names = v.agent ? [v.agent] : Object.keys(adapters)
      if (names.includes('codex') && read(join(dir,'AGENTS.override.md'))?.trim())
        throw Error('Project AGENTS.override.md shadows Codex instructions')
      const base = new Set(names.map(name=>adapters[name].project))
      for (const [path,body] of distribution(plan,names)) {
        const file = destination(dir,path)
        for (const candidate of Object.values(adapters)) {
          if (candidate.user && join(realpathSync(dir),path) === join(userRoot(candidate),candidate.user))
            throw Error('Project overlaps user configuration')
        }
        files.set(file,{body,generated:!base.has(path)})
      }
      staleFiles(dir,names,files)
      if (v['protect-format']) files.set(join(dir,'.prettierignore'),{ignore:dir})
    }
  }
  return apply(files,cmd,v,log)
}

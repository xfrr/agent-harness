import { parseArgs } from 'node:util'
import { dirname, join, resolve, parse as pathInfo } from 'node:path'
import { lstatSync, mkdirSync, writeFileSync, statSync, realpathSync } from 'node:fs'
import { parse } from 'yaml'
import { adapters, userRoot } from '../adapters/index.mjs'
import { compose, read as input } from './engine.mjs'
import { instructions } from './metadata.mjs'
import { read, merge } from './blocks.mjs'

const root = resolve(import.meta.dirname,'..')
const manifest = () => parse(input(root,'harness.yaml'))
const render = rules => rules.map(([id,text]) => '## ' + id + '\n\n' + text).join('\n\n')

function personal() {
  const c = manifest().composition
  const prefs = instructions(input(root,c.personal),'personal',c.scopes)
  return '# Personal preferences\n\n' + render([...prefs].map(([id,r])=>[id,r.body]))
}

function shared(project) {
  const {rules,conflicts} = compose({project})
  if (conflicts.length) throw Error('Resolve composition conflicts before syncing')
  return '# Shared instructions\n\n' + render(rules.map(r=>[r.id,r.active.join('\n\n')]))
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

function apply(files,cmd,dry,user) {
  const changes = []
  for (const [file,body] of files) {
    directory(dirname(file))
    const old = read(file)
    if (old?.includes('<!-- harness:start') && old.includes(user ? '# Shared instructions' : '# Personal preferences'))
      throw Error('Refusing to switch the audience of a managed block')
    const next = cmd === 'init' ? old ?? body : merge(old ?? '',body,file)
    if (old !== next) changes.push({file,old,next})
    if (cmd === 'doctor' || old !== next)
      console.log(old === next ? 'OK' : old === null ? 'Missing' : 'Changed',file)
  }
  if (!changes.length) console.log('Up to date')
  if (['check','doctor'].includes(cmd)) return changes.length ? 1 : 0
  if (dry) return 0
  for (const {file,old,next} of changes) {
    mkdirSync(dirname(file),{recursive:true,mode:user ? 0o700 : 0o755})
    if (read(file) !== old) throw Error('File changed during sync: ' + file)
    writeFileSync(file,next,{flag:old === null ? 'wx' : 'w',mode:user ? 0o600 : 0o644})
    console.log('Updated',file)
  }
  return 0
}

export function runNative([cmd,...args]) {
  const {values:v} = parseArgs({args,options:{
    project:{type:'string'}, agent:{type:'string'}, user:{type:'boolean'},
    'dry-run':{type:'boolean'}, help:{type:'boolean'}
  }})
  if (v.help) {
    console.log('init [--project DIR] | sync/check/doctor [--agent NAME] [--project DIR | --user] | export --user --agent NAME\nUse --dry-run with init or sync.')
    return 0
  }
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
    files.set(join(dir,adapter.user),personal())
  } else {
    const dir = resolve(v.project ?? '.')
    directory(dir)
    if (!statSync(dir).isDirectory()) throw Error('Invalid project directory')
    if (cmd === 'init') {
      if (v.agent !== undefined) throw Error('init is agent independent')
      files.set(join(dir,'.harness/config.yaml'),'version: 1\nprofile: coding\n')
    } else {
      const body = shared(dir)
      const names = v.agent ? [v.agent] : Object.keys(adapters)
      if (names.includes('codex') && read(join(dir,'AGENTS.override.md'))?.trim())
        throw Error('Project AGENTS.override.md shadows Codex instructions')
      for (const name of names) {
        const a = adapters[name]
        const file = join(dir,a.project)
        for (const candidate of Object.values(adapters)) {
          if (candidate.user && join(realpathSync(dir),a.project) === join(userRoot(candidate),candidate.user))
            throw Error('Project overlaps user configuration')
        }
        files.set(file,body)
      }
    }
  }
  return apply(files,cmd,dry,v.user)
}

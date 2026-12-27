import { parseArgs, isDeepStrictEqual } from 'node:util'
import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync, mkdirSync, mkdtempSync, realpathSync,
  writeFileSync, renameSync, unlinkSync, rmSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { releases, repository, withRelease } from './github.mjs'
import { root, prefix } from './runtime.mjs'
import { compare, compatible, stable } from './semver.mjs'

const help = `harness self install FILE --sha256 HEX --prefix DIR [--apply]
harness self update FILE --sha256 HEX [--apply]
harness self check [--repo OWNER/NAME] [--json]
harness self install --repo OWNER/NAME --tag vX.Y.Z --prefix DIR [--apply]
harness self update [--repo OWNER/NAME] --tag vX.Y.Z [--apply]
harness self rollback [--apply]
harness self status
Updates and rollback use the installed CLI. Preview is the default.`
const stat = path => lstatSync(path,{throwIfNoEntry:false})
const json = path => JSON.parse(readFileSync(path,'utf8'))
const metadata = path => json(join(path,'package.json'))
const api = metadata(root).harness
function check(value,message) { if (!value) throw Error(message) }

function privateDir(dir) {
  const info = stat(dir)
  check(info?.isDirectory() && info.uid === process.getuid() && !(info.mode & 0o022),'Unsafe installation directory')
  for (let p = realpathSync(dir); ; p = dirname(p)) {
    check(!stat(join(p,'.git')) && !stat(join(p,'.harness')),'Install outside projects')
    if (p === dirname(p)) break
  }
}

function tree(dir) {
  const hash = createHash('sha256')
  function visit(base) {
    for (const file of readdirSync(join(dir,base)).sort()) {
      const name = join(base,file), path = join(dir,name)
      const info = stat(path)
      if (info.isDirectory()) visit(name)
      else {
        check(info.isFile() && info.nlink === 1,'Unexpected link or special file')
        hash.update(JSON.stringify([name,info.size])).update(readFileSync(path))
      }
    }
  }
  visit('')
  return hash.digest('hex')
}

function verify(dir) {
  const pkg = metadata(dir)
  stable(pkg.version)
  check(pkg.name === 'agent-harness' && isDeepStrictEqual(pkg.harness,api),'Incompatible release format')
  const run = args => execFileSync(process.execPath,[join(dir,'cli/harness.mjs'),...args],
    {cwd:dir,encoding:'utf8',timeout:30000,stdio:['ignore','pipe','pipe']})
  check(run(['--version']).trim() === pkg.version,'Version mismatch')
  run(['compose','--project','examples/project','--shared'])
  run(['setup','--help'])
  run(['memory','--help'])
  return {version:pkg.version,digest:tree(dir)}
}

function unpack(file,digest,stage) {
  const input = readFileSync(file)
  check(createHash('sha256').update(input).digest('hex') === digest,'Archive SHA-256 mismatch')
  const tar = args => execFileSync('/usr/bin/tar',args,{input,encoding:'utf8',maxBuffer:8*1024*1024})
  const files = tar(['-tzf','-']).trimEnd().split('\n')
  check(files.every(name => name.startsWith('package/') && !name.split('/').includes('..')) &&
    tar(['-tvzf','-']).trimEnd().split('\n').every(line => /^[-d]/.test(line)),'Unsafe release entries')
  tar(['-xzf','-','-C',stage])
  return join(stage,'package')
}

function installed(home,record) {
  stable(record.version)
  const dir = join(home,'releases',record.version)
  privateDir(dir)
  check(tree(dir) === record.digest,'Installed release changed')
  return dir
}

export function available(current,tags) {
  const versions = tags.flatMap(tag => {
    if (typeof tag !== 'string' || !tag.startsWith('v')) return []
    try { stable(tag.slice(1)); return [tag.slice(1)] } catch { return [] }
  }).sort((a,b) => compare(b,a))
  const latest = versions[0] ?? null
  const update = versions.find(v => compare(v,current) > 0 && compatible(v,current)) ?? null
  return {current,latest,update}
}

export function manageRelease(args) {
  const flag = {type:'boolean'}, string = {type:'string'}
  const {values:v,positionals:p} = parseArgs({args,allowPositionals:true,options:{
    repo:string,tag:string,json:flag,help:flag,apply:flag,'dry-run':flag,prefix:string,sha256:string}})
  if (v.help) return console.log(help)
  const [op,file] = p
  const install = op === 'install', archive = install || op === 'update'
  if (op === 'check') {
    check(p.length === 1 && Object.keys(v).every(key => ['json','repo'].includes(key)),help)
    const pkg = metadata(root)
    const repo = repository(v.repo ?? pkg.releaseRepository)
    const report = {repo,...available(pkg.version,releases(repo))}
    if (v.json) console.log(JSON.stringify(report))
    else {
      console.table([report])
      if (!report.update) console.log('No newer compatible stable version found.')
      else if (prefix) console.log('Preview with harness self update --repo ' + repo + ' --tag v' + report.update)
      else console.log('Development checkout. Use self install to create a standalone installation.')
    }
    return
  }
  if (v.tag !== undefined) {
    check(archive && p.length === 1 && v.sha256 === undefined && !v.json &&
      install === (v.prefix !== undefined) && !(v.apply && v['dry-run']),help)
    if (!install) check(prefix,'Run updates from a standalone installation')
    const repo = repository(v.repo ?? metadata(root).releaseRepository)
    return withRelease(repo,v.tag,(path,digest) => manageRelease([op,path,'--sha256',digest,
      ...(install ? ['--prefix',v.prefix] : []),...(v.apply ? ['--apply'] : [])]))
  }
  check(v.repo === undefined && !v.json,help)
  check(['install','update','rollback','status'].includes(op) && p.length === (archive ? 2 : 1) &&
    install === (v.prefix !== undefined) && archive === (v.sha256 !== undefined) &&
    !(v.apply && (v['dry-run'] || op === 'status')),help)
  check(Number(process.versions.node.split('.')[0]) >= 22,'Node 22 or newer required')
  if (!prefix && op === 'status') return console.log(JSON.stringify({checkout:true,version:metadata(root).version,compatibility:api}))
  if (!install) check(prefix,'Run this command from a standalone installation')
  const home = install ? resolve(v.prefix) : prefix
  if (install) {
    check(v.prefix && !stat(home),'Choose a new installation directory')
    privateDir(dirname(home))
  } else {
    privateDir(home)
    privateDir(join(home,'releases'))
  }
  const statePath = join(home,'state.json')
  const state = install ? {} : json(statePath)
  if (!install) {
    check(installed(home,state.current) === root,'Active version changed. Retry from the launcher.')
    if (op === 'status') return console.log(JSON.stringify({prefix:home,...state,compatibility:api}))
  }
  const stage = mkdtempSync(join(v.apply ? (install ? dirname(home) : home) : tmpdir(),'.harness-release-'))
  const lock = join(home,'.update.lock')
  let locked = false
  try {
    let source
    if (archive) source = unpack(file,v.sha256,stage)
    else {
      check(state.previous,'No previous release')
      source = installed(home,state.previous)
    }
    const proposed = metadata(source).version
    if (op === 'update') check(compatible(proposed,state.current.version) &&
      compare(proposed,state.current.version) > 0,'Expected a newer compatible stable version')
    const candidate = verify(source)
    const next = {current:candidate,previous:state.current ?? null}
    console.log(op,state.current?.version ?? 'new','->',candidate.version)
    if (!v.apply) return console.log('Read only. Use --apply to activate.')
    const target = install ? join(stage,'installation') : home
    if (install) {
      mkdirSync(target,{mode:0o700})
      mkdirSync(join(target,'bin'))
      mkdirSync(join(target,'releases'))
      mkdirSync(join(target,'local'),{mode:0o700})
      writeFileSync(join(target,'bin/harness'),readFileSync(join(source,'cli/launcher.cjs')),{flag:'wx',mode:0o755})
    } else {
      writeFileSync(lock,String(process.pid),{flag:'wx',mode:0o600})
      locked = true
      check(isDeepStrictEqual(json(statePath),state),'Installation changed. Retry.')
    }
    const dest = join(target,'releases',candidate.version)
    if (!stat(dest)) renameSync(source,dest)
    else installed(target,candidate)
    const temp = join(stage,randomUUID())
    writeFileSync(temp,JSON.stringify(next),{flag:'wx',mode:0o600,flush:true})
    renameSync(temp,join(target,'state.json'))
    if (install) {
      check(!stat(home),'Installation directory appeared')
      renameSync(target,home)
    }
    console.log('Active',join(home,'bin/harness'),candidate.version)
  } finally {
    if (locked) unlinkSync(lock)
    rmSync(stage,{recursive:true,force:true})
  }
}

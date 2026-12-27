import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { compare, stable } from '../cli/semver.mjs'
import { root } from '../cli/runtime.mjs'
import { join } from 'node:path'

export function plan(base,commits) {
  const groups = new Map(['Breaking changes','Added','Fixed','Changed'].map(k => [k,[]]))
  let level = 3
  for (const {subject,body} of commits) {
    const match = /^(\w+)(?:\([^)]+\))?(!)?: (.+)$/.exec(subject)
    if (!match) continue
    const [,type,bang,message] = match
    const breaking = bang || /^BREAKING[ -]CHANGE: /m.test(body)
    const section = breaking ? 'Breaking changes' : type === 'feat' ? 'Added' :
      type === 'fix' ? 'Fixed' : ['perf','revert'].includes(type) ? 'Changed' : null
    if (!section) continue
    level = Math.min(level,breaking ? 0 : type === 'feat' ? 1 : 2)
    groups.get(section).push('- ' + message)
  }
  if (level === 3) return null
  const parts = stable(base)
  parts[level]++
  for (let i=level+1;i<3;i++) parts[i] = 0n
  const notes = [...groups].filter(([,items]) => items.length)
    .map(([heading,items]) => '### ' + heading + '\n\n' + items.join('\n')).join('\n\n')
  return {version:parts.join('.'),notes}
}

function main() {
  const flag = {type:'boolean'}
  const {values:v} = parseArgs({options:{apply:flag,verify:flag}})
  if (v.apply && v.verify) throw Error('Choose apply or verify')
  const git = (...args) => execFileSync('git',args,{cwd:root,encoding:'utf8'}).trimEnd()
  if (git('rev-parse','--is-shallow-repository') !== 'false') throw Error('Fetch the complete Git history and tags')
  const tags = git('tag','--merged','HEAD','--list','v*').split('\n').filter(tag => {
    try { stable(tag.slice(1)); return true } catch { return false }
  }).sort((a,b) => compare(b.slice(1),a.slice(1)))
  // Before the first hosted release, start at the commit introducing package versioning.
  const ref = tags[0] ?? git('log','--reverse','-G','^  "version":','--format=%H','--','package.json').split('\n')[0]
  if (!ref) throw Error('Missing version baseline')
  const base = JSON.parse(git('show',ref+':package.json')).version
  if (tags.length && tags[0] !== 'v'+base) throw Error('Tag and package version disagree')
  const log = git('log','--no-merges','--format=%s%x00%b','-z',ref+'..HEAD').split('\0')
  const commits = []
  for (let i=0;i<log.length-1;i+=2) commits.push({subject:log[i],body:log[i+1]})
  const next = plan(base,commits)
  if (!next) {
    if (v.apply || v.verify) throw Error('No releasable changes')
    return console.log('No releasable changes')
  }
  const read = file => readFileSync(join(root,file),'utf8')
  const pkg = JSON.parse(read('package.json')), lock = JSON.parse(read('package-lock.json'))
  const history = read('CHANGELOG.md')
  const entry = '## ' + next.version + '\n\n' + next.notes + '\n\n'
  if (pkg.version !== lock.version || pkg.version !== lock.packages[''].version || !history.startsWith('# Changelog\n\n'))
    throw Error('Inconsistent package metadata or changelog')
  if (v.verify) {
    if (pkg.version !== next.version || !history.startsWith('# Changelog\n\n'+entry))
      throw Error('Release preparation missing or stale')
    process.stdout.write(next.notes+'\n')
    return
  }
  if (v.apply) {
    if (pkg.version !== base || git('status','--porcelain','--','package.json','package-lock.json','CHANGELOG.md'))
      throw Error('Expected clean, unprepared release files')
    pkg.version = lock.version = lock.packages[''].version = next.version
    const write = (file,data) => writeFileSync(join(root,file),data)
    write('package.json',JSON.stringify(pkg,null,2)+'\n')
    write('package-lock.json',JSON.stringify(lock,null,2)+'\n')
    write('CHANGELOG.md','# Changelog\n\n'+entry+history.slice('# Changelog\n\n'.length))
  }
  console.log(entry)
}

if (process.argv[1] === import.meta.filename) main()

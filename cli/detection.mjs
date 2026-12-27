import { lstatSync, readdirSync } from 'node:fs'
import { join, resolve, posix } from 'node:path'

const markers = new Map([
  ['go.mod','go'], ['go.work','go'],
  ['package.json','node'], ['tsconfig.json','typescript'],
  ['pyproject.toml','python'], ['requirements.txt','python'], ['setup.py','python'],
  ['Cargo.toml','rust'],
  ['pom.xml','jvm'], ['build.gradle','jvm'], ['build.gradle.kts','jvm'],
  ['Dockerfile','docker'],
  ['compose.yaml','docker-compose'], ['compose.yml','docker-compose'],
  ['docker-compose.yaml','docker-compose'], ['docker-compose.yml','docker-compose']
])

const ignored = new Set([
  'node_modules','vendor','dist','build','coverage','target','out','venv',
  '__pycache__','site-packages','bower_components'
])
const skip = name => name.startsWith('.') || ignored.has(name)

function technology(name) {
  if (markers.has(name)) return markers.get(name)
  if (name.endsWith('.tf') && name.length > 3) return 'terraform'
  if (/^Dockerfile\.[\w.-]+$/.test(name)) return 'docker'
  if (/^tsconfig\.[\w.-]+\.json$/.test(name)) return 'typescript'
}

// Inspect filenames only. A scope is a subtree of the consumer, not a new
// configuration root. Never follow a symlink along a user-supplied scope.
export function detect(project = '.', scope = '.') {
  const root = resolve(project)
  let start = root
  if (!lstatSync(root).isDirectory()) throw Error('Expected unlinked project directory')
  if (scope !== '.') {
    for (const part of scope.split('/')) {
      if (!part || skip(part) || part.includes('\\')) throw Error('Invalid detection scope')
      start = join(start,part)
      if (!lstatSync(start).isDirectory()) throw Error('Expected unlinked scope directory')
    }
  }

  const evidence = []
  const pending = [scope]
  while (pending.length) {
    const directory = pending.pop()
    for (const item of readdirSync(join(root,directory),{withFileTypes:true})) {
      const file = posix.join(directory,item.name)
      if (item.isDirectory() && !skip(item.name)) pending.push(file)
      if (!item.isFile()) continue
      const id = technology(item.name)
      if (id) evidence.push({technology:id, file})
    }
  }
  evidence.sort((a,b) => a.file < b.file ? -1 : a.file > b.file ? 1 : 0)
  const technologies = [...new Set(evidence.map(e => e.technology))].sort()
  const groups = new Map()
  for (const {file,technology} of evidence) {
    const directory = posix.dirname(file)
    if (!groups.has(directory)) groups.set(directory,new Set())
    groups.get(directory).add(technology)
  }
  const projects = [...groups].map(([directory,ids]) => ({directory,technologies:[...ids].sort()}))
  return {scope,technologies,evidence,projects}
}

export function detectionContext(report) {
  const files = new Set()
  for (const {file} of report.evidence) {
    // Match go.mod at any depth and support exact project-relative selectors.
    for (const label of [posix.basename(file),file])
      if (/^[a-zA-Z0-9_./-]+$/.test(label)) files.add(label)
  }
  return {files:[...files], technologies:report.technologies}
}

// Summarize actual resolution, including always-on rules in otherwise idle modules.
export function moduleReport(traces) {
  const modules = new Map()
  for (const rule of traces) {
    for (const candidate of rule.candidates) {
      if (candidate.layer !== 'profile') continue
      const path = candidate.source.split('#')[0]
      if (!modules.has(path)) modules.set(path,{path,active:[],total:0})
      const entry = modules.get(path)
      entry.total++
      if (['winner','merged','restriction','duplicate'].includes(candidate.status))
        entry.active.push(rule.id)
    }
  }
  return [...modules.values()]
}

export function formatReport(report) {
  const lines = ['Scope: ' + JSON.stringify(report.scope), 'Profile: ' + report.profile,
    'Technologies: ' + (report.technologies.join(', ') || 'none')]
  for (const e of report.evidence) lines.push('  ' + e.technology + '  ' + JSON.stringify(e.file))
  lines.push('Active rules by profile module:')
  for (const m of report.modules) lines.push('  ' + m.active.length + '/' + m.total + '  ' + m.path)
  if (report.conflicts.length) lines.push('Conflicts: ' + report.conflicts.join(', '))
  return lines.join('\n')
}

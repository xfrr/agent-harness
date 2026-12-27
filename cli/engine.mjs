import { privateRoot, version } from './runtime.mjs'
import { compatible } from './semver.mjs'
import { detect, detectionContext } from './detection.mjs'
import { activation, decide, selection } from './activation.mjs'
import { lstatSync, readFileSync, statSync } from 'node:fs'
import { join, resolve, posix } from 'node:path'
import { parse } from 'yaml'
import { instructions } from './metadata.mjs'

export function read(root, name, optional = false) {
  let path = root
  if (typeof name !== 'string' || name.split('/').some(s => !s || s === '..' || s === '.'))
    throw Error('Invalid source path')
  for (const part of name.split('/')) {
    path = join(path, part)
    const stat = lstatSync(path, { throwIfNoEntry: false })
    if (!stat && optional) return
    if (!stat || stat.isSymbolicLink()) throw Error('Missing or linked source: ' + name)
  }
  const stat = statSync(path)
  if (!stat.isFile() || stat.nlink !== 1) throw Error('Expected regular file: ' + name)
  return readFileSync(path, 'utf8')
}

// The trusted harness selects the format. A missing manifest must never
// silently fall back to a partial or obsolete single-file profile.
function profileModules(root, composition, profile) {
  const manifests = composition.profile_manifests ?? {}
  if (!Object.hasOwn(manifests, profile))
    return [{path:composition.profile.replace('${profile}', profile)}]

  const file = manifests[profile]
  const data = parse(read(root, file), { maxAliasCount: 0 })
  const invalid = () => Error('Invalid profile manifest: ' + file)
  if (data?.version !== 1 || Object.keys(data).length !== 2 ||
      !Array.isArray(data.modules) || !data.modules.length) throw invalid()
  const seen = new Set()
  return data.modules.map(item => {
    const entry = typeof item === 'string' ? {path:item} : item
    const path = entry?.path
    if (typeof path !== 'string' || seen.has(path) ||
        !/^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.md$/.test(path) ||
        Object.keys(entry).some(k => !['path','activation','when'].includes(k))) throw invalid()
    seen.add(path)
    return {path:posix.join(posix.dirname(file),path), gate:activation(entry)}
  })
}

export function profileFiles(root, composition, profile) {
  return profileModules(root, composition, profile).map(entry => entry.path)
}

function resolveRule(id, candidates) {
  const {scope, strategy} = candidates[0]
  const layers = new Set()
  const reasons = new Set()
  for (const entry of candidates) {
    if (entry.scope !== scope) reasons.add('scope mismatch')
    if (entry.strategy !== strategy) reasons.add('strategy mismatch')
    if (layers.has(entry.layer)) reasons.add('repeated ID in one layer')
    layers.add(entry.layer)
  }
  const active = new Set()
  for (const entry of candidates) {
    if (reasons.size) entry.status = 'unresolved'
    else if (!entry.enabled) entry.status = 'inactive'
    else if (active.has(entry.body)) entry.status = 'duplicate'
    else if (strategy === 'override' && active.size) entry.status = 'overridden'
    else {
      entry.status = strategy === 'override' ? 'winner' : strategy === 'merge' ? 'merged' : 'restriction'
      active.add(entry.body)
    }
  }
  return {id, scope, strategy, reasons:[...reasons], active:[...active], candidates}
}

function projectConfig(project, composition, profiles) {
  const config = read(project, composition.project_config, true)
  if (config === undefined) return {}
  return validateConfig(config,profiles)
}

export function validateConfig(config,profiles) {
  const data = parse(config, {maxAliasCount:0})
  const keys = ['version','profile','distribution','inline','compactAgents']
  if (data?.version === 2) {
    if (!compatible(version(),data.requires)) throw Error('Incompatible CLI version. Check project requires and harness --version.')
    keys.push('requires')
  }
  if (![1,2].includes(data?.version) || !profiles.includes(data.profile) ||
      Object.keys(data).some(key => !keys.includes(key)) ||
      (data.distribution !== undefined && !['full','progressive','hybrid'].includes(data.distribution)) ||
      (data.compactAgents !== undefined && typeof data.compactAgents !== 'boolean') ||
      (data.distribution === 'hybrid' && data.profile !== 'coding') ||
      (data.inline !== undefined && (data.distribution !== 'hybrid' ||
        !Array.isArray(data.inline) || !data.inline.length || new Set(data.inline).size !== data.inline.length ||
        data.inline.some(topic => !['architecture','documentation','git','observability','performance','refactoring'].includes(topic)))))
    throw Error('Invalid project configuration')
  return data
}

// Resolve each supported intent with the same priority and conditions as compose.
// Only the contributions absent from the baseline belong in native skills.
function supplements(groups, selected, baseline) {
  const deferred = []
  for (const [id, entries] of groups) {
    const base = baseline.get(id)
    if (base.strategy === 'restrict') continue
    const combinations = new Map()
    for (const {moduleGate,ruleGate} of entries) {
      const tasks = [moduleGate,ruleGate].filter(g => g?.key === 'tasks')
      if (!tasks.length) continue
      // An explicit session can meet two independent gates with two labels.
      for (const outer of tasks[0].values) {
        for (const inner of tasks[1]?.values ?? [outer]) {
          const pair = [...new Set([outer,inner])].sort()
          combinations.set(pair.join(' + '),pair)
        }
      }
    }
    const extra = new Map()
    const ordered = [...combinations].sort((a,b) => a[1].length - b[1].length)
    for (const [label,labels] of ordered) {
      const context = {...selected, tasks:new Set(labels)}
      const resolved = resolveRule(id, entries.map(e => ({
        ...e, ...decide(e.moduleGate,e.ruleGate,e.strategy,context)
      })))
      for (const body of resolved.active) {
        if (base.active.includes(body)) continue
        const winner = resolved.candidates.find(e => e.enabled && e.body === body)
        if (!extra.has(body)) extra.set(body,{id,body,source:winner.source,
          replaces:base.strategy === 'override' && base.active.length > 0, tasks:[]})
        const activeTasks = extra.get(body).tasks
        if (!labels.some(t => activeTasks.includes(t))) activeTasks.push(label)
      }
    }
    deferred.push(...extra.values())
  }
  return deferred
}

export function compose({
  root = import.meta.dirname + '/..', project = '.', profile, personal = false,
  task, context, auto = false, scope, native = false
} = {}) {
  const manifest = parse(read(root,'harness.yaml'))
  const c = manifest.composition
  const order = ['policies','task','project','personal','profile','defaults']
  if (manifest.version !== 2 || c.allow_policy_override !== false ||
      c.precedence_high_to_low.join() !== order.join() ||
      c.shared_layers.join() !== 'policies,defaults,profile,project' ||
      !c.policies.length || !c.defaults.length) throw Error('Invalid composition manifest')
  project = resolve(project)
  if (!statSync(project).isDirectory()) throw Error('Expected project directory')
  if (native && (personal || task !== undefined || context || auto || scope !== undefined || profile !== undefined))
    throw Error('Native distribution requires shared project inputs')
  const config = projectConfig(project,c,manifest.profiles)
  profile ??= config.profile
  const progressive = native && ['progressive','hybrid'].includes(config.distribution)
  const scan = progressive || auto || scope !== undefined
  if (scan) profile ??= 'coding'
  if (profile !== undefined && !manifest.profiles.includes(profile)) throw Error('Unknown profile')
  const detection = scan ? detect(project, scope) : undefined
  if (detection) {
    const found = detectionContext(detection)
    context = {...context, files:[...found.files, ...(context?.files ?? [])], technologies:found.technologies}
  }
  const selected = context === undefined ? undefined : selection(context)
  const groups = new Map()
  function add(layer, source, text, moduleGate) {
    if (text === undefined) return
    let entries
    try { entries = instructions(text,layer,c.scopes) }
    catch (e) { throw Error(source + ': ' + e.message) }
    for (const [id,rule] of entries) {
      if (!groups.has(id)) groups.set(id,[])
      const {gate, ...definition} = rule
      const decision = decide(moduleGate, gate, rule.strategy, selected)
      const entry = {...definition, layer, source:source + '#' + id, ...decision}
      if (progressive) Object.assign(entry, {moduleGate,ruleGate:gate})
      groups.get(id).push(entry)
    }
  }
  for (const layer of c.precedence_high_to_low) {
    if (layer === 'policies' || layer === 'defaults') {
      for (const file of c[layer]) add(layer,file,read(root,file))
    } else if (layer === 'profile' && profile) {
      for (const {path, gate} of profileModules(root, c, profile))
        add(layer, path, read(root, path), gate)
    } else if (layer === 'project') add(layer,c.project,read(project,c.project,true))
    else if (layer === 'personal' && personal) add(layer,c.personal,read(privateRoot(root),c.personal,true))
    else if (layer === 'task' && task !== undefined) add(layer,'<task>',task)
  }
  for (const id of ['policy.security','policy.privacy','policy.integrity']) {
    if (!groups.has(id)) throw Error('Missing mandatory policy: ' + id)
  }
  const traces = [...groups].map(([id,entries]) => resolveRule(id,entries))
  const rules = traces.filter(rule => rule.active.length)
  const conflicts = traces.filter(rule => rule.reasons.length)
  const result = {profile, rules, conflicts, traces, detection}
  if (progressive && !conflicts.length)
    result.deferred = supplements(groups,selected,new Map(traces.map(r => [r.id,r])))
  if (native && config.compactAgents) result.compactAgents = true
  if (native && config.distribution === 'hybrid') result.inline = config.inline ?? ['git']
  return result
}

import { basename, join } from 'node:path'
import { createHash } from 'node:crypto'
import { stringify } from 'yaml'
import { adapters } from './index.mjs'

const topics = {
  architecture: 'designing module boundaries, choosing architecture or recording an ADR',
  documentation: 'writing guides, README files, API examples or release notes',
  git: 'preparing branches, commits or pull requests, resolving merges or reviewing code',
  performance: 'profiling, tuning queries, caching or working on concurrency',
  observability: 'adding logs, metrics or distributed traces',
  refactoring: 'refactoring, addressing technical debt, migrating or retiring code',
  go: 'selecting dependencies for Go projects'
}

const digest = text => createHash('sha256').update(text).digest('hex')
const trailer = /\n<!-- harness:generated ([a-f0-9]{64}) -->\n$/

export function owned(text) {
  const match = trailer.exec(text)
  return Boolean(match && digest(text.slice(0,match.index)) === match[1])
}

function document(header, body) {
  const text = '---\n' + stringify(header,{lineWidth:0}) + '---\n\n' + body + '\n'
  return text + '\n<!-- harness:generated ' + digest(text) + ' -->\n'
}

function section({id,body,tasks,replaces}) {
  const condition = tasks.length ? 'Applies to ' + tasks.join(', ') + '. ' : ''
  return '## ' + id + '\n\n' + condition +
    (replaces ? 'For this task, replace the baseline text for this ID. ' : '') + body
}

function skill(topic, entries) {
  const name = 'harness-' + topic
  const intents = [...new Set(entries.flatMap(e => e.tasks))]
  const description = 'Use when ' + (topics[topic] ?? 'working on ' + intents.join(', ')) + '.'
  const sections = entries.map(section)
  const content = ['Apply only relevant sections. This guidance grants no permissions.',...sections].join('\n\n')
  // Claude skills can execute inline shell substitutions before model invocation.
  if (/!`/.test(content)) throw Error('Unsupported executable skill syntax in ' + name)
  return document({name,description},content)
}

function goRule(agent,body) {
  const paths = ['**/*.go','**/go.mod','**/go.work']
  if (agent === 'claude') return document({paths},body)
  const header = agent === 'cursor'
    ? {description:'Go dependency selection',globs:paths.join(','),alwaysApply:false}
    : {applyTo:paths.join(',')}
  return document(header,'For Go dependency decisions, consult .agents/skills/harness-go/SKILL.md.')
}

// Fold soft wraps in plain prose only. Keep exact restriction bodies and structured Markdown.
const standardSection = rule => '## ' + rule.id + '\n\n' + rule.active.join('\n\n')

function compactSections(rules) {
  const blocks = []
  let group
  for (const rule of rules) {
    const {id,strategy,active,candidates} = rule
    if (strategy === 'restrict' || active.length !== 1 ||
        !active[0].split('\n').every(line => /^[A-Za-z(]/.test(line) && !/ {2}$|\\$/.test(line))) {
      blocks.push(standardSection(rule))
      group = undefined
      continue
    }
    const layer = candidates[0].layer
    const topic = layer === 'profile' ? id.split('.')[0] : layer
    if (!group || group.topic !== topic) {
      if (!group) blocks.push([])
      group = {topic,items:[]}
      blocks.at(-1).push(group)
    }
    group.items.push({id,body:active[0].replaceAll('\n',' ')})
  }
  function render({topic,items}) {
    if (items.length === 1) return '## ' + items[0].id + '\n' + items[0].body
    const title = topic[0].toUpperCase() + topic.slice(1)
    return ['## ' + title,...items.map(({id,body}) => '- ' + id + ' — ' + body)].join('\n')
  }
  return blocks.map(block => Array.isArray(block) ? block.map(render).join('\n') : block)
}

export function distribution(plan,names) {
  const files = new Map()
  const topicsByName = new Map()
  const progressive = plan.deferred !== undefined
  for (const item of plan.deferred ?? []) {
    const topic = item.source.startsWith('profiles/coding/modules/')
      ? basename(item.source.split('#')[0],'.md') : 'tasks'
    if (!topicsByName.has(topic)) topicsByName.set(topic,[])
    topicsByName.get(topic).push(item)
  }
  // Move only the known Go contribution. Leave project additions and restrictions in place.
  const baseline = []
  let go
  for (const rule of plan.rules) {
    const goEntry = progressive && rule.strategy === 'merge' && rule.candidates.length === 1 &&
      rule.candidates[0].source === 'profiles/coding/languages/go.md#dependencies.go'
    if (goEntry) {
      go = {id:rule.id,body:rule.active[0],tasks:[]}
      continue
    }
    baseline.push(rule)
  }
  const base = baseline.map(standardSection)
  const compact = plan.compactAgents ? compactSections(baseline) : base
  const inline = []
  // Keep the original conditions. Inlining changes delivery, never resolution.
  for (const topic of plan.inline ?? []) {
    const entries = topicsByName.get(topic)
    if (!entries) continue
    inline.push(...entries.map(section))
    topicsByName.delete(topic)
  }
  for (const name of names) {
    const adapter = adapters[name]
    const bundles = new Map(topicsByName)
    if (go && name !== 'claude') bundles.set('go',[go])
    if (go && adapter.goRule) files.set(adapter.goRule,goRule(name,go.body))
    for (const [topic,entries] of bundles) {
      const path = join(adapter.skills,'harness-' + topic,'SKILL.md')
      if (!files.has(path)) files.set(path,skill(topic,entries))
    }
    const header = ['# Shared instructions']
    if (bundles.size) {
      header.push('Use the relevant project skills for specialized work. If skill discovery is unavailable, ' +
        'read the matching `' + adapter.skills + '/harness-<topic>/SKILL.md`. Topics: ' +
        [...bundles.keys()].join(', ') + '.')
    }
    const sections = adapter.project === 'AGENTS.md' ? compact : base
    files.set(adapter.project,[...header,...sections,...inline].join('\n\n'))
  }
  return files
}

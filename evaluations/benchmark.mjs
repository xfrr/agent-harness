import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getEncoding } from 'js-tiktoken'
import { parse } from 'yaml'
import { adapters } from '../adapters/index.mjs'
import { compose } from '../cli/engine.mjs'
import { fixture } from './fixtures.mjs'
import { scenarios } from './scenarios.mjs'

const encoding = getEncoding('o200k_base')
const modes = ['full','progressive']
const skillsFor = (s,agent,mode) => mode === 'full' ? [] :
  s.topics.filter(topic => topic !== 'go' || agent !== 'claude')

export function verifyBaseline(base,restrictions) {
  const sections = base.replace(/\n<!-- harness:end -->\n$/,'').split(/^## /m)
  for (const {id,active} of restrictions) {
    const matches = sections.filter(section => section.startsWith(id + '\n'))
    if (matches.length !== 1 || matches[0].trimEnd() !== id + '\n\n' + active.join('\n\n'))
      throw Error('Missing or changed restriction: ' + id)
  }
}

function inspect({files},agent,mode,scenario,expected,restrictions,count) {
  const adapter = adapters[agent]
  const base = files.get(adapter.project)
  verifyBaseline(base,restrictions)
  const catalog = []
  const bodies = new Map()
  for (const [path,text] of files) {
    if (!path.startsWith(adapter.skills + '/')) continue
    const [,header,body] = text.split(/^---\n/m)
    const {name,description} = parse(header)
    if (path !== join(adapter.skills,name,'SKILL.md') || !description || !body)
      throw Error('Invalid skill ' + path)
    catalog.push(name + ': ' + description)
    bodies.set(name.slice('harness-'.length),body.trim())
  }
  // Derive needed bundles from actual sections and the resolver's active IDs.
  // Compare to an independent oracle before modeling any loads.
  const active = new Set(expected.map(rule => rule.id))
  const skills = [...bodies].filter(([,body]) =>
    [...body.matchAll(/^## (.+)$/gm)].some(([,id]) => active.has(id) && !base.includes('\n## ' + id + '\n'))
  ).map(([topic]) => topic).sort()
  if (skills.join() !== skillsFor(scenario,agent,mode).sort().join())
    throw Error([agent,mode,scenario.id,'unexpected routing',skills].join(' '))
  const loaded = skills.map(topic => {
    if (!bodies.has(topic)) throw Error('Missing skill ' + topic)
    return bodies.get(topic)
  })
  if (mode === 'progressive' && scenario.fixture === 'mono' && adapter.goRule) {
    const pathRule = files.get(adapter.goRule)
    if (!pathRule?.includes('**/go.mod')) throw Error('Missing Go path rule for ' + agent)
    loaded.push(pathRule)
  }
  const context = [base,...loaded].join('\n\n')
  for (const {id,active} of expected) {
    // Claude's path rule embeds the Go body directly without a heading.
    const section = id === 'dependencies.go' && agent === 'claude' && mode === 'progressive'
      ? files.get(adapter.goRule) : context.split(/^## /m).find(text => text.startsWith(id + '\n'))
    if (!section || !active.every(body => section.includes(body)))
      throw Error([agent,mode,scenario.id,'missing guidance',id].join(' '))
  }
  const initial = count(base) + count(catalog.join('\n'))
  return {skills,initial,total:initial + loaded.reduce((sum,text) => sum + count(text),0)}
}

export function benchmark(destination) {
  const root = destination ?? mkdtempSync(join(tmpdir(),'harness-eval-'))
  const cache = new Map()
  const count = text => {
    if (!cache.has(text)) cache.set(text,encoding.encode(text,[],[]).length)
    return cache.get(text)
  }
  const hash = createHash('sha256').update(JSON.stringify(scenarios))
  const rows = []
  const required = [...new Set(scenarios.map(s => s.restriction))].sort()
  try {
    for (const kind of ['node','mono']) {
      const pair = {}
      for (const mode of modes) {
        pair[mode] = fixture(root,kind,mode)
        hash.update(JSON.stringify([...pair[mode].files]))
      }
      const restrictions = pair.full.plan.rules.filter(r => r.strategy === 'restrict')
      if (restrictions.map(r => r.id).sort().join() !== required.join())
        throw Error('Every restriction needs a scenario')
      for (const scenario of scenarios.filter(s => s.fixture === kind)) {
        const tasks = scenario.intent ? [scenario.intent] : []
        const expected = compose({project:pair.progressive.project,auto:true,context:{tasks}})
        if (expected.conflicts.length) throw Error('Scenario conflict')
        for (const agent of Object.keys(adapters)) {
          const row = {agent,id:scenario.id}
          for (const mode of modes)
            row[mode] = inspect(pair[mode],agent,mode,scenario,expected.rules,restrictions,count)
          rows.push(row)
        }
      }
    }
    return {suite:hash.digest('hex'),encoding:'o200k_base',required,scenarios,rows}
  } finally {
    if (!destination) rmSync(root,{recursive:true,force:true})
  }
}

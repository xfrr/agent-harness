import { parse } from 'yaml'
import { profileFiles, read } from '../../cli/engine.mjs'
import { instructions } from '../../cli/metadata.mjs'
import { adapters } from '../../adapters/index.mjs'
import { benchmark } from '../benchmark.mjs'

const root = import.meta.dirname + '/../..'
const {composition:c} = parse(read(root,'harness.yaml'))
const sources = {policies:c.policies, defaults:c.defaults, profile:profileFiles(root,c,'coding')}
const definitions = (path,layer) => instructions(read(root,path),layer,c.scopes)
export const project = [...definitions(c.project,'project').keys()]
export const cohorts = Object.keys(adapters).flatMap(agent =>
  ['full','progressive','hybrid'].map(mode => agent + '/' + mode))

// Enumerate declarations independently from resolver selection and generated files.
function declarations() {
  const rules = new Map()
  for (const [layer,paths] of Object.entries(sources)) {
    for (const path of paths) {
      for (const [id,{scope,strategy,body}] of definitions(path,layer)) {
        if (rules.has(id)) throw Error('Repeated shared rule ' + id)
        rules.set(id,{id,layer,source:path + '#' + id,scope,strategy,body,delivery:{},modeled:[]})
      }
    }
  }
  return rules
}

// Inspect the monorepo with Go present. A bundled rule may never be selected
// by the current prompts, so keep artifact delivery separate from modeled loads.
export function locate({id,body,strategy}, files, agent) {
  const adapter = adapters[agent]
  const found = []
  for (const [path,text] of files) {
    if (path === adapter.goRule && agent === 'claude' && id === 'dependencies.go') {
      if (text.includes('\n' + body + '\n')) found.push(path)
    } else if (path === adapter.project || path.startsWith(adapter.skills + '/')) {
      for (const section of text.split(/^## /m).slice(1)) {
        if (!section.startsWith(id + '\n\n')) continue
        const content = section.slice(id.length + 2).split('\n<!-- harness:')[0].trimEnd()
        const actual = strategy === 'restrict' ? content :
          content.replace(/^Applies to [a-z0-9-]+(?:, [a-z0-9-]+)*\. /,'')
        if (actual !== body) throw Error('Invalid delivery for ' + agent + ' ' + id)
        found.push(path)
      }
    }
  }
  if (found.length !== 1 || (strategy === 'restrict' && found[0] !== adapter.project))
    throw Error('Invalid delivery for ' + agent + ' ' + id)
  return found[0]
}

export function inventory() {
  const rules = declarations()
  const {suite,scenarios} = benchmark(undefined,{
    artifacts(kind,pair) {
      if (kind !== 'mono') return
      const resolved = new Map(pair.full.plan.rules.map(r => [r.id,r]))
      for (const rule of rules.values()) {
        const match = resolved.get(rule.id)
        if (match?.candidates.length !== 1 || match.candidates[0].source !== rule.source ||
            match.active.length !== 1 || match.active[0] !== rule.body)
          throw Error('Unresolved declaration ' + rule.id)
        for (const cohort of cohorts) {
          const [agent,mode] = cohort.split('/')
          rule.delivery[cohort] = locate(rule,pair[mode].files,agent)
        }
      }
    },
    verified(scenario,ids) {
      for (const id of ids) rules.get(id).modeled.push(scenario)
    }
  })
  return {suite,scenarios,rules:[...rules.values()].map(({body,...rule}) => rule)}
}

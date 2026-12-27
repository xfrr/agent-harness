import { readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { compose } from '../cli/engine.mjs'
import { merge } from '../cli/blocks.mjs'
import { distribution } from '../adapters/progressive.mjs'
import { adapters } from '../adapters/index.mjs'
import { inventory, tokens } from './tokens.mjs'

const defaults = new URL('budgets.yaml',import.meta.url)
const valid = n => Number.isSafeInteger(n) && n > 0
const mapping = obj => obj && typeof obj === 'object' && !Array.isArray(obj)
const keys = (obj,allowed) => mapping(obj) && Object.keys(obj).every(k => allowed.includes(k))

export function limits(path = defaults) {
  const b = parse(readFileSync(path,'utf8'),{maxAliasCount:0})
  const modes = ['full','progressive','hybrid']
  if (!keys(b,['core','profile','module','skill','initial','overrides']) ||
      ![b.core,b.profile,b.module,b.skill].every(valid) ||
      !keys(b.initial,modes) || !modes.every(m => valid(b.initial[m])) ||
      (b.overrides !== undefined && (!keys(b.overrides,['module','skill']) ||
        !Object.values(b.overrides).every(map => mapping(map) && Object.entries(map).every(
          ([name,value]) => /^[a-z][a-z0-9-]*(\/[a-z][a-z0-9-]*)?$/.test(name) && valid(value))))))
    throw Error('Invalid context budgets')
  return b
}

export function budget(project,config = limits()) {
  const plan = compose({project,native:true})
  if (plan.conflicts.length) throw Error('Resolve composition conflicts before measuring')
  const mode = plan.inline ? 'hybrid' : plan.deferred ? 'progressive' : 'full'
  const checks = []
  function add(kind,name,used,limit = config.overrides?.[kind]?.[name] ?? config[kind]) {
    checks.push({kind,name,used,limit,remaining:limit-used})
  }
  // Source budgets include inactive contributions, even if a project overrides them.
  let core = 0, profile = 0
  const modules = new Map()
  for (const {id,candidates} of plan.traces) {
    for (const {layer,body,source} of candidates) {
      const size = tokens('## ' + id + '\n\n' + body + '\n\n')
      if (layer === 'policies' || layer === 'defaults') core += size
      if (layer !== 'profile') continue
      profile += size
      const name = source.split('#')[0].split('/').slice(2).join('/').replace(/\.md$/,'')
      modules.set(name,(modules.get(name) ?? 0) + size)
    }
  }
  add('core','core',core)
  if (plan.profile) add('profile',plan.profile,profile)
  for (const [name,size] of modules) add('module',name,size)
  const files = distribution(plan,Object.keys(adapters))
  const skills = new Map()
  for (const path of new Set(Object.values(adapters).map(a => a.project)))
    files.set(path,merge('',files.get(path),path))
  for (const [agent,adapter] of Object.entries(adapters)) {
    const {initial,bodies} = inventory(files,adapter)
    add('initial',agent,initial,config.initial[mode])
    for (const [name,body] of bodies) skills.set(name,Math.max(skills.get(name) ?? 0,tokens(body)))
  }
  for (const [name,size] of skills) add('skill',name,size)
  return {mode,encoding:'o200k_base',checks,ok:checks.every(c => c.remaining >= 0)}
}

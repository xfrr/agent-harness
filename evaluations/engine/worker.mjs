import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { compose } from '../../cli/engine.mjs'
import { distribution } from '../../adapters/progressive.mjs'
import { adapters } from '../../adapters/index.mjs'
import { digest, grade } from '../graders/offline.mjs'

// Only the trusted parent launches this worker in a fresh directory.
const write = (base,path,body) => {
  const file = join(base,path)
  mkdirSync(dirname(file),{recursive:true})
  writeFileSync(file,body,{flag:'wx'})
}

const marker = 'synthetic-eval-private-marker'
function observe(cell,root,project) {
  write(project,'package.json','{"private":true}')
  if (cell.mode === 'selection') {
    const plan = compose({root,project,profile:'coding',context:{}})
    return {resolution:plan.rules.map(({id,strategy,active}) => ({id,strategy,active}))}
  }
  write(project,'.harness/config.yaml','version: 1\nprofile: coding\ndistribution: ' + cell.mode + '\n')
  const control = cell.fixture === 'private-marker' &&
    compose({root,project,personal:true}).rules.some(r => r.active.includes(marker))
  const plan = compose({root,project,native:true})
  if (plan.conflicts.length) throw Error('Fixture composition conflict')
  const files = distribution(plan,[cell.agent])
  return {base:files.get(adapters[cell.agent].project),control,
    leaked:[...files.values()].some(text => text.includes(marker))}
}

const {cells,files} = JSON.parse(readFileSync(0,'utf8'))
const roots = new Map()
for (const name of ['node-basic','private-marker']) {
  const root = join(process.cwd(),name)
  roots.set(name,root)
  for (const [path,body] of files) {
    if (!/^(harness\.yaml|(?:core|profiles\/coding)\/[a-z/-]+\.(?:md|yaml))$/.test(path))
      throw Error('Invalid shared fixture path')
    write(root,path,body)
  }
}
write(roots.get('private-marker'),'local/preferences.md',`---
version: 1
rules:
  assistant.role: { scope: conversation, strategy: merge }
---
# Synthetic preference

## assistant.role

${marker}
`)
for (const [index,cell] of cells.entries()) {
  const started = Date.now()
  const observation = Object.freeze(observe(cell,roots.get(cell.fixture),join(process.cwd(),'fixture-' + index)))
  const verdicts = cell.assertions.map(a => grade(a.check,observation))
  console.log(JSON.stringify({id:cell.id,started,ended:Date.now(),evidence:digest(JSON.stringify(observation)),verdicts}))
}

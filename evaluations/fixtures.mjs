import { mkdirSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { compose } from '../cli/engine.mjs'
import { merge } from '../cli/blocks.mjs'
import { adapters } from '../adapters/index.mjs'
import { distribution } from '../adapters/progressive.mjs'

export function fixture(root, kind, mode) {
  const project = join(root,kind,mode)
  mkdirSync(project,{recursive:true})
  const write = (file,text) => {
    const path = join(project,file)
    mkdirSync(dirname(path),{recursive:true})
    writeFileSync(path,text,{flag:'wx'})
  }
  write('.harness/config.yaml','version: 1\nprofile: coding\ndistribution: ' + mode + '\n')
  write('package.json','{"private":true}\n')
  if (kind === 'mono') write('services/api/go.mod','module example.invalid/api\n')
  const plan = compose({project,native:true})
  if (plan.conflicts.length) throw Error('Fixture composition failed')
  const files = distribution(plan,Object.keys(adapters))
  const bases = new Set(Object.values(adapters).map(a => a.project))
  for (const [file,body] of files) {
    if (bases.has(file)) files.set(file,merge('',body,file))
    write(file,files.get(file))
  }
  return {project,files,plan}
}

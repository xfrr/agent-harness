import { parseArgs, isDeepStrictEqual } from 'node:util'
import { join, resolve } from 'node:path'
import { lstatSync, writeFileSync, renameSync, unlinkSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { parse, parseDocument } from 'yaml'
import { read, validateConfig } from './engine.mjs'
import { root } from './runtime.mjs'

const help = 'harness migrate [--project DIR] [--to 1|2] [--dry-run | --apply] (preview by default)'
export function migrate(args) {
  const flag = {type:'boolean'}, string = {type:'string'}
  const {values:v} = parseArgs({args,options:{help:flag,project:string,to:string,apply:flag,'dry-run':flag}})
  if (v.help) return console.log(help)
  if ((v.apply && v['dry-run']) || !['1','2'].includes(v.to ?? '2')) throw Error(help)
  const dir = resolve(v.project ?? '.')
  if (!lstatSync(dir).isDirectory()) throw Error('Expected unlinked project root')
  const {profiles,composition} = parse(read(root,'harness.yaml'))
  const name = composition.project_config
  const path = join(dir,name)
  const original = read(dir,name)
  const config = validateConfig(original,profiles)
  const to = Number(v.to ?? 2)
  if (config.version === to) return console.log('Up to date')
  const doc = parseDocument(original)
  doc.set('version',to)
  if (to === 2) doc.set('requires','1.0.0')
  else {
    if (config.requires !== '1.0.0') throw Error('Cannot remove a custom compatibility requirement')
    doc.delete('requires')
  }
  const next = doc.toString({lineWidth:0})
  const expected = {...config,version:to}
  if (to === 2) expected.requires = '1.0.0'
  else delete expected.requires
  if (!isDeepStrictEqual(validateConfig(next,profiles),expected)) throw Error('Migration changed settings')
  console.log(name,config.version,'->',to,to === 2 ? 'add requires 1.0.0' : 'remove requires 1.0.0')
  if (!v.apply) return console.log('Read only. Use --apply to write.')
  const temp = path + '.' + randomUUID()
  const mode = lstatSync(path).mode & 0o777
  writeFileSync(temp,next,{flag:'wx',mode,flush:true})
  try {
    if (read(dir,name) !== original) throw Error('Configuration changed during migration')
    renameSync(temp,path)
  } finally {
    if (lstatSync(temp,{throwIfNoEntry:false})) unlinkSync(temp)
  }
}

import { accessSync, constants, lstatSync, mkdirSync, readlinkSync, symlinkSync, unlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const {values} = parseArgs({options:{dir:{type:'string'},remove:{type:'boolean'}}})
const target = join(import.meta.dirname,'harness.mjs')
const binary = dirname(process.execPath)
const local = join(homedir(),'.local/bin')
const stat = path => lstatSync(path,{throwIfNoEntry:false})
function defaultDir() {
  const prior = join(local,'harness')
  if (stat(prior)?.isSymbolicLink() && readlinkSync(prior) === target) return local
  try { accessSync(binary,constants.W_OK); return binary }
  catch { return local }
}
const dir = resolve(values.dir ?? defaultDir())
const link = join(dir,'harness')
const existing = stat(link)
if (existing && (!existing.isSymbolicLink() || readlinkSync(link) !== target))
  throw Error('Refusing to replace another harness command in ' + dir)
if (values.remove) {
  if (existing) unlinkSync(link)
  console.log(existing ? 'Unlinked' : 'No link at',link)
} else {
  if (!existing) {
    mkdirSync(dir,{recursive:true})
    symlinkSync(target,link)
  }
  console.log('Linked',link)
  if (!process.env.PATH.split(':').includes(dir)) console.log('Add this directory to your Bash PATH',dir)
}

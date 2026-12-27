#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync, lstatSync } from 'node:fs'
import { read, merge } from './blocks.mjs'
import { dirname, resolve } from 'node:path'

const targets = ['CLAUDE.md', 'GEMINI.md', '.github/copilot-instructions.md']
function main([mode, dir = '.', ...extra]) {
  if (!['sync', 'check'].includes(mode) || extra.length)
    throw Error('Uso: node harness.mjs sync|check [directorio]')
  const path = file => resolve(dir, file)
  const rules = read(path('AGENTS.md'))?.trim()
  if (!rules || rules.includes('<!-- harness:')) throw Error('Revisa AGENTS.md. Debe contener reglas sin marcadores reservados.')
  if (lstatSync(path('.github'), { throwIfNoEntry: false })?.isSymbolicLink())
    throw Error('.github es un enlace simbólico')
  const changes = targets.map(file => {
    const old = read(path(file))
    return { file, old, next: merge(old ?? '', rules, file) }
  }).filter(item => item.old !== item.next)
  if (!changes.length) console.log('Reglas sincronizadas')
  for (const { file, old, next } of changes) {
    if (mode === 'check') {
      console.log('Pendiente:', file)
      process.exitCode = 1
    } else {
      mkdirSync(dirname(path(file)), { recursive: true })
      writeFileSync(path(file), next, { flag: old === null ? 'wx' : 'w' })
      console.log('Actualizado:', file)
    }
  }
}

try {
  const args = process.argv.slice(2)
  if (args.length === 1 && ['--version','-v','version'].includes(args[0]))
    console.log((await import('./runtime.mjs')).version())
  else if (args[0] === 'eval') {
    try {
      if (!lstatSync(new URL('../evaluations/engine/cli.mjs',import.meta.url),{throwIfNoEntry:false}))
        throw Error('Optional Evals unavailable. Use the Agent Harness source checkout with npm ci.')
      process.exitCode = await (await import('../evaluations/engine/cli.mjs')).execute(args.slice(1))
    } catch (error) {
      if (!args.includes('--json')) throw error
      console.log(JSON.stringify({schema:1,status:'ERROR',error:error.message}))
      process.exitCode = 2
    }
  }
  else if (args[0] === 'self')
    await (await import('./self.mjs')).manageRelease(args.slice(1))
  else if (args[0] === 'migrate')
    (await import('./migrate.mjs')).migrate(args.slice(1))
  else if (['sync','check'].includes(args[0]) && args.length === 2 && !args[1].startsWith('-')) {
    const [cmd,dir] = args
    if (lstatSync(resolve(dir,'.harness'),{throwIfNoEntry:false}) ||
        read(resolve(dir,'AGENTS.md'))?.includes('<!-- harness:start'))
      process.exitCode = (await import('./native.mjs')).runNative([cmd,'--project',dir])
    else main(args)
  }
  else if (args[0] === 'setup' || (args[0] === 'doctor' && args.includes('--all')) ||
      (args[0] === 'project' && args[1] === 'status'))
    process.exitCode = await (await import('./setup.mjs')).manage(args)
  else if (['install','update','uninstall','restore'].includes(args[0]) ||
      (args[0] === 'doctor' && args.includes('--integrations')))
    process.exitCode = (await import('./integrations.mjs')).integrations(args)
  else if (['sync','check','doctor','init','export'].includes(args[0]))
    process.exitCode = (await import('./native.mjs')).runNative(args)
  else if (args[0] === 'project')
    process.exitCode = (await import('./projects.mjs')).projects(args.slice(1))
  else if (args[0] === 'session')
    process.exitCode = await (await import('./session.mjs')).runSession(args.slice(1))
  else if (args[0] === 'memory')
    process.exitCode = await (await import('./memory/index.mjs')).memory(args.slice(1))
  else process.exitCode = await (await import('./commands.mjs')).run(args)
}
catch (error) { console.error(error.message); process.exitCode = 2 }

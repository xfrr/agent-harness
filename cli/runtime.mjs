import { join, resolve } from 'node:path'
import { readFileSync } from 'node:fs'

export const root = resolve(import.meta.dirname,'..')
export let prefix
export function installedAt(path) { prefix = path }
export const entrypoint = () => prefix ? join(prefix,'bin/harness') : join(root,'cli/harness.mjs')
export const privateRoot = source => prefix && resolve(source) === root ? prefix : source
export const version = () => JSON.parse(readFileSync(join(root,'package.json'),'utf8')).version

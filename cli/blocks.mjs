import { readFileSync, lstatSync } from 'node:fs'
import { createHash } from 'node:crypto'
const digest = text => createHash('sha256').update(text).digest('hex')
const end = '<!-- harness:end -->'

export function read(file) {
  const stat = lstatSync(file, { throwIfNoEntry: false })
  if (!stat) return null
  if (!stat.isFile() || stat.nlink !== 1) throw Error('Archivo no admitido: ' + file)
  return readFileSync(file, 'utf8')
}

export function merge(old, rules, file) {
  const block = '<!-- harness:start ' + digest(rules) + ' -->\n' + rules + '\n' + end
  if (!old.includes('<!-- harness:')) return old + (old ? '\n\n' : '') + block + '\n'
  const match = /<!-- harness:start ([a-f0-9]{64}) -->\n([\s\S]*?)\n<!-- harness:end -->/.exec(old)
  if (!match || old.split('<!-- harness:').length !== 3 || digest(match[2]) !== match[1])
    throw Error('Bloque alterado en ' + file + '. Revisa los cambios antes de sincronizar.')
  return old.replace(match[0], () => block)
}


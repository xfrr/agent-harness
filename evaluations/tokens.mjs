import { join } from 'node:path'
import { getEncoding } from 'js-tiktoken'
import { parse } from 'yaml'

const encoding = getEncoding('o200k_base')
export const tokens = text => encoding.encode(text,[],[]).length

export function inventory(files,adapter,count = tokens) {
  const base = files.get(adapter.project)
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
  return {base,bodies,initial:count(base) + count(catalog.join('\n'))}
}

import { read, profileFiles } from './engine.mjs'
import { parse } from 'yaml'
import { instructions, register } from './metadata.mjs'

const root = import.meta.dirname + '/..'
const {composition:c, profiles} = parse(read(root, 'harness.yaml'))
const includePrivate = process.argv.includes('--private')
const sources = ['policies','defaults'].flatMap(layer => c[layer].map(file => [layer,file]))
sources.push(['project','examples/project/' + c.project])
if (includePrivate) sources.push(['personal',c.personal])
const parsed = new Map()
let count = 0
for (const profile of profiles) {
  const catalog = new Map()
  const files = profileFiles(root, c, profile).map(file => ['profile', file])
  for (const [layer,path] of [...sources, ...files]) {
    try {
      if (!parsed.has(path)) {
        const text = read(root, path, layer === 'personal')
        if (text === undefined) continue
        const rules = instructions(text,layer,c.scopes)
        parsed.set(path,rules)
        count += rules.size
      }
      register(catalog,parsed.get(path),layer)
    } catch (error) {
      console.error(layer === 'personal' ? 'Private preferences invalid' : path + ': ' + error.message)
      process.exit(1)
    }
  }
}
console.log('Validated %d files and %d rule definitions',parsed.size,count)

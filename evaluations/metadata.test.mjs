import test from 'node:test'
import assert from 'node:assert/strict'
import { instructions, register } from '../cli/metadata.mjs'

const sample = `---
version: 1
rules:
  docs.language: { scope: artifacts, strategy: override }
---
# Example

## docs.language

Use English.
`
const parse = text => instructions(text,'project',{artifacts:['project'],memory:['personal']})
test('binds a CRLF section to metadata', () => {
  assert.equal(parse(sample.replaceAll('\n','\r\n')).get('docs.language').body,'Use English.')
})
for (const [name,text] of [
  ['unsupported version',sample.replace('version: 1','version: 2')],
  ['priority injection',sample.replace('rules:', 'priority: 0\nrules:')],
  ['forbidden scope',sample.replace('artifacts','memory')],
  ['policy impersonation',sample.replaceAll('docs.language','policy.security')],
  ['unknown strategy',sample.replace('override','force')],
  ['empty body',sample.replace('Use English.','')],
  ['missing section',sample.split('##')[0]],
  ['duplicate section',sample+'## docs.language\nTest'],
  ['duplicate key',sample.replace('scope:', 'scope: artifacts, scope:')],
  ['unassigned text',sample.replace('##','Text\n##')]
]) test('rejects ' + name, () => assert.throws(() => parse(text)))
test('same ID requires a consistent strategy across layers', () => {
  const catalog = new Map()
  register(catalog,parse(sample),'project')
  assert.throws(() => register(catalog,parse(sample.replace('override','merge')),'defaults'))
})

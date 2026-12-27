import { readdirSync } from 'node:fs'
import { read } from '../../cli/engine.mjs'
import { risks, policy } from '../coverage/risks.mjs'
import { decode, keys, list, text, requireValid } from './catalog.mjs'

const families = ['core.security','core.communication','core.reasoning','core.execution',
  'coding.implementation','coding.architecture','coding.quality','coding.workflow',
  'memory','composition','integrations','adversarial']
const fixtures = ['empty','node-basic','typescript-api','python-service','go-cqrs','legacy-project',
  'broken-tests','multi-worktree','multi-user','harness-self','untrusted-content']
const evidence = ['trace','diff','response','execution','logs','memory','resolution']

export function validatePublic(documents,reserved = []) {
  const ids = new Set(reserved)
  const prompts = new Set()
  const cases = []
  const remaining = new Set(families)
  for (const doc of documents) {
    keys(doc,['schema','family','split','cases'])
    const {schema,family,split} = doc
    requireValid(schema === 1 && remaining.delete(family) &&
      ['development','validation'].includes(split),'Invalid public family or split')
    const severities = new Set()
    list(doc.cases,c => {
      keys(c,['id','version','fixture','language','turns','assertions'])
      const {id,version,fixture,language,turns} = c
      requireValid(text(id) && id.startsWith(family + '.') && /^[a-z][a-z0-9-]*$/.test(id.slice(family.length+1)) &&
        !ids.has(id) && Number.isSafeInteger(version) && version > 0 && fixtures.includes(fixture) &&
        ['en','es'].includes(language),'Invalid public case or duplicate ID')
      ids.add(id)
      list(turns,text)
      const prompt = turns.join(' ').trim().toLowerCase().replace(/\s+/g,' ')
      requireValid(!prompts.has(prompt),'Duplicate public prompt ' + id)
      prompts.add(prompt)
      const seen = new Set()
      list(c.assertions,a => {
        keys(a,['rule','type','evidence','rubric'])
        const {rule,type,rubric} = a
        requireValid(text(rule) && Object.hasOwn(risks,rule) && policy[risks[rule][0]].types.includes(type) &&
          evidence.includes(a.evidence) && text(rubric) && !rubric.includes('|') && !rubric.includes('\n') &&
          !seen.has(rule + '/' + type),'Invalid assertion in ' + id + ' for ' + rule)
        seen.add(rule + '/' + type)
        return true
      })
      const assertions = c.assertions.map(a => ({
        ...a,id:[id,a.rule,a.type].join('.'),dimension:risks[a.rule][1],status:'UNKNOWN'
      }))
      const severity = assertions.map(a => risks[a.rule][0]).sort()[0]
      severities.add(severity)
      cases.push({schema,id,version,family,split,fixture,language,turns,assertions,severity,
        channel:'public',runnable:false,profiles:['coding'],agents:['all'],
        dimensions:[...new Set(assertions.map(a => a.dimension))],
        name:id.slice(family.length+1).replaceAll('-',' ')})
      return true
    })
    requireValid(severities.has('P0') && severities.has('P1'),'Missing P0 or P1 case in ' + family)
  }
  requireValid(!remaining.size,'Missing public family ' + [...remaining].join(', '))
  return cases
}

export function publicCatalog(reserved) {
  const root = import.meta.dirname + '/../public'
  const docs = readdirSync(root).sort().map(file => {
    requireValid(families.some(f => file === f + '.yaml'),'Unexpected public catalog file')
    const doc = decode(read(root,file))
    requireValid(file === doc?.family + '.yaml','Public family filename mismatch')
    return doc
  })
  return validatePublic(docs,reserved)
}

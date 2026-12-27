import { readFileSync, lstatSync } from 'node:fs'
import { createHash } from 'node:crypto'
const digest = text => createHash('sha256').update(text).digest('hex')
const end = '<!-- harness:end -->'

export function read(file) {
  const stat = lstatSync(file, { throwIfNoEntry: false })
  if (!stat) return null
  if (!stat.isFile() || stat.nlink !== 1) throw Error('Archivo no admitido: ' + file)
  return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(readFileSync(file))
}

// Heuristics are diagnostic only. Never hash normalized text or authorize
// replacement based on the apparent nature of an edit.
function classify(actual,expected) {
  const quotes = s => s.replace(/[‘’]/g,"'").replace(/[“”]/g,'"')
  const space = s => s.replace(/[ \t\r\n\u00a0]+/g,' ').trim()
  if (actual === expected) return 'Marker mismatch'
  if (space(quotes(actual)) !== space(quotes(expected))) return 'Content differs'
  const details = []
  if (space(actual) !== space(expected)) details.push('quotes')
  if (actual.includes('\r')) details.push('line endings')
  if (quotes(actual.replaceAll('\r\n','\n')) !== quotes(expected)) details.push('spacing or wrapping')
  return 'Possible typography change (' + details.join(', ') + ')'
}

const reserved = /<!--\s*harness\s*:/gi
const blockPattern = /^<!-- harness:start ([a-f0-9]{64}) -->\r?\n([\s\S]*?)\r?\n<!-- harness:end -->(?=\r?$)/m
const trailer = /\r?\n<!-- harness:generated ([a-f0-9]{64}) -->\r?\n$/

export function inspectBlock(old,rules,file) {
  if (rules.match(reserved)) throw Error('Reserved marker in rule source: ' + file)
  const block = '<!-- harness:start ' + digest(rules) + ' -->\n' + rules + '\n' + end
  const markers = old.match(reserved)
  if (!markers && /^(?:# Shared instructions|# Personal preferences|<!--\s*harness\b)/im.test(old))
    throw Error('Missing managed markers. Review ' + file + ' before syncing.')
  if (!markers) return {next:old + (old ? '\n\n' : '') + block + '\n',before:'',after:block}
  const match = blockPattern.exec(old)
  if (!match || markers.length !== 2)
    throw Error('Bloque alterado en ' + file + '. Invalid or ambiguous markers. Restore from version control.')
  const [before,hash,actual] = match
  const next = old.replace(before,() => block)
  const valid = digest(actual) === hash && before === '<!-- harness:start ' + hash + ' -->\n' + actual + '\n' + end
  return {next,before,after:block,issue:valid ? null : before.replaceAll('\r\n','\n') === block ?
    'Possible typography change (line endings)' : classify(actual,rules),
    repairable:hash === digest(rules)}
}

export function inspectGenerated(old,body,file) {
  const match = trailer.exec(old)
  if (!match || old.match(reserved)?.length !== 1)
    throw Error('Unmanaged or edited native file: ' + file + '. Restore the original generated marker.')
  return {next:body,before:old,after:body,issue:classify(old,body),
    repairable:match[1] === trailer.exec(body)?.[1]}
}

export function integrityError(file,result) {
  const action = result.repairable ? 'Review sync --diff before sync --repair.' :
    'Source or marker changed. Restore the original from version control.'
  return Error('Bloque alterado en ' + file + '. ' + result.issue + '. ' + action)
}

export function merge(old,rules,file) {
  const result = inspectBlock(old,rules,file)
  if (result.issue) throw integrityError(file,result)
  return result.next
}

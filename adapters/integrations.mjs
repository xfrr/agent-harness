import { homedir } from 'node:os'
import { join } from 'node:path'
import { isDeepStrictEqual as equal } from 'node:util'
import { parse as toml } from 'smol-toml'
import { parseTree, getNodeValue, modify, applyEdits, visit, findNodeAtLocation, createScanner, SyntaxKind } from 'jsonc-parser'
import { adapters, userRoot } from './index.mjs'

const locations = {
  codex:['hooks.json','config.toml'],
  claude:['settings.json','.claude.json'],
  cursor:['hooks.json','mcp.json'],
  gemini:['settings.json','settings.json'],
  copilot:['hooks/agent-harness.json','mcp-config.json']
}

export function destinations(agent) {
  const root = userRoot(adapters[agent])
  const [hooks,mcp] = locations[agent]
  const localClaude = agent === 'claude' && !process.env.CLAUDE_CONFIG_DIR
  return {root,hooks:join(root,hooks),mcp:join(localClaude ? homedir() : root,mcp),
    state:join(root,'.agent-harness',agent + '.json')}
}

const map = v => v !== null && typeof v === 'object' && !Array.isArray(v)
function ensure(ok) {
  if (!ok) throw Error('Configuration collision, invalid document or edited integration')
}

function document(text) {
  const errors = []
  const tree = parseTree(text,errors,{allowTrailingComma:true})
  ensure(!errors.length && tree?.type === 'object')
  function unique(node) {
    if (node.type === 'object') {
      const keys = node.children.map(p => p.children[0].value)
      ensure(new Set(keys).size === keys.length)
    }
    node.children?.forEach(unique)
  }
  unique(tree)
  return JSON.parse(JSON.stringify(getNodeValue(tree)))
}

function comments(text) {
  const result = []
  visit(text,{onComment:(offset,n) => result.push(text.slice(offset,offset+n))},{allowTrailingComma:true})
  return result
}

// Delete exactly the node and one separator, retaining surrounding comments.
// jsonc-parser 3.3.1 can leave a stray character on compact array removal.
function remove(text,path) {
  const tree = parseTree(text,[],{allowTrailingComma:true})
  const value = findNodeAtLocation(tree,path)
  const node = value.parent.type === 'property' ? value.parent : value
  const siblings = node.parent.children
  const prior = siblings[siblings.indexOf(node)-1]
  const scanner = createScanner(text,true)
  const edits = [{offset:node.offset,length:node.length,content:''}]
  scanner.setPosition(prior ? prior.offset + prior.length : node.offset + node.length)
  if (scanner.scan() === SyntaxKind.CommaToken)
    edits.push({offset:scanner.getTokenOffset(),length:1,content:''})
  return applyEdits(text,edits)
}

// Patch only managed leaves. Remember which ancestors we introduced so an
// empty pre-existing object or list survives removal.
export function patchJSON(original,agent,project,changes,meta) {
  let text = original ?? '{}\n'
  const before = comments(text)
  let data = document(text)
  if (agent === 'claude') JSON.parse(text)
  const get = path => path.reduce((v,k) => v && Object.hasOwn(v,k) ? v[k] : undefined,data)
  function set(path,value) {
    text = value === undefined ? remove(text,path) : applyEdits(text,modify(text,path,value,{}))
    data = document(text)
  }
  function parents(path) {
    for (let i=1;i<path.length;i++) {
      const prefix = path.slice(0,i)
      if (get(prefix) === undefined) {
        meta.parents.push(prefix)
        set(prefix,{})
      }
      ensure(map(get(prefix)))
    }
  }
  for (const {kind,from,to} of changes) {
    if (kind === 'mcp') {
      const local = agent === 'claude' && project !== null
      const path = [...(local ? ['projects',project] : []),'mcpServers','harness_memory']
      if (local) ensure(get(['mcpServers','harness_memory']) === undefined)
      if (agent === 'claude' && !local)
        ensure(!Object.values(data.projects ?? {}).some(p => p?.mcpServers?.harness_memory !== undefined))
      parents(path)
      ensure(equal(get(path),from?.mcpServers.harness_memory))
      if (!equal(from,to)) set(path,to?.mcpServers.harness_memory)
      continue
    }
    if ((from ?? to).version) {
      if (data.version === undefined && !from) { set(['version'],1); meta.version = true }
      ensure(data.version === 1)
    }
    for (const event of Object.keys((from ?? to).hooks)) {
      const path = ['hooks',event]
      parents(path)
      if (get(path) === undefined && !from) {
        meta.parents.push(path)
        set(path,[])
      }
      const list = get(path)
      ensure(Array.isArray(list))
      const item = from?.hooks[event][0]
      const matches = list.flatMap((e,i) => equal(e,item) ? [i] : [])
      ensure(matches.length === (from ? 1 : 0))
      for (const [i,e] of list.entries()) {
        if (i !== matches[0]) ensure(!JSON.stringify(e).includes('harness.mjs') || !JSON.stringify(e).includes('--binding'))
      }
      if (!equal(from,to)) set([...path,matches[0] ?? -1],to?.hooks[event][0])
    }
  }
  for (const prefix of [...meta.parents].reverse()) {
    const node = get(prefix)
    if (node && Object.keys(node).length === 0) set(prefix,undefined)
  }
  meta.parents = meta.parents.filter(p => get(p) !== undefined)
  if (meta.version && Object.keys(data).length === 1 && data.version === 1) {
    set(['version'],undefined)
    delete meta.version
  }
  ensure(equal(comments(text),before))
  if (agent === 'claude') JSON.parse(text)
  return meta.created && !Object.keys(data).length && !before.length ? null : text
}

export function patchToml(original,from,to,meta) {
  const text = original ?? ''
  const block = value => '\n' + value + '\n'
  const current = toml(text)
  let rest = text
  if (from) {
    ensure(text.split(block(from)).length === 2)
    ensure(equal(current.mcp_servers?.harness_memory,toml(from).mcp_servers.harness_memory))
    rest = text.replace(block(from),'')
  }
  const other = toml(rest)
  ensure(!Object.hasOwn(other.mcp_servers ?? {},'harness_memory'))
  if (equal(from,to)) return original
  const next = to ? rest + block(to) : rest
  const checked = toml(next)
  if (to) ensure(equal(checked.mcp_servers?.harness_memory,toml(to).mcp_servers.harness_memory))
  return meta.created && !next ? null : next
}

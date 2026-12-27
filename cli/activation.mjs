// Inputs are labels, never paths to read or expressions to execute.
function validLabel(key, value) {
  if (typeof value !== 'string') return false
  if (key === 'tasks' || key === 'technologies') return /^[a-z][a-z0-9-]*$/.test(value)
  return value.split('/').every(part =>
    /^[a-zA-Z0-9_.-]+$/.test(part) && part !== '.' && part !== '..')
}

export function selection({files = [], tasks = [], technologies = []} = {}) {
  for (const [key, values] of Object.entries({files, tasks, technologies})) {
    if (!Array.isArray(values) || !values.every(value => validLabel(key, value)))
      throw Error('Invalid selection: ' + key)
  }
  return {files:new Set(files), tasks:new Set(tasks), technologies:new Set(technologies)}
}

export function activation(entry, mandatory = false) {
  const {activation:mode, when} = entry
  if (mode === undefined || mode === 'always') {
    if (when !== undefined) throw Error('Unexpected when without conditional or on-demand activation')
    return mode === undefined ? undefined : {mode}
  }
  if (mandatory) throw Error('Restrictions must always be active')
  const keys = Object.keys(when ?? {})
  const key = keys[0]
  const valid = mode === 'conditional' && ['files','technologies'].includes(key) ||
    mode === 'on-demand' && key === 'tasks'
  if (keys.length !== 1 || !valid) throw Error('Invalid activation or when clause')
  const values = when[key]
  if (!Array.isArray(values) || !values.length || new Set(values).size !== values.length ||
      !values.every(value => validLabel(key,value))) throw Error('Invalid when.' + key)
  return {mode,key,values}
}

export function decide(moduleGate, ruleGate, strategy, context) {
  if (strategy === 'restrict') return {enabled:true, reason:'mandatory restriction'}
  if (!context) return {enabled:true, reason:'full composition'}
  if (ruleGate?.mode === 'always') return {enabled:true, reason:'rule always'}
  const reasons = []
  let enabled = true
  for (const [source, gate] of [['module',moduleGate],['rule',ruleGate]]) {
    if (!gate?.key) continue
    const match = gate.values.find(value => context[gate.key].has(value))
    if (!match) enabled = false
    reasons.push(source + ' ' + gate.key + ' ' + (match ?? 'unmatched [' + gate.values.join(', ') + ']'))
  }
  return {enabled, reason:reasons.join(' AND ') || 'always'}
}

import { canonicalDigest as hash } from '../graders/offline.mjs'
import { requireValid as check } from '../schemas/catalog.mjs'
import { snapshot, limits, pass, context } from './schema.mjs'
import { bootstrap, draws, gates, holm, mcnemar, mean } from './inference.mjs'

const union = (a,b) => [...new Set([...(a?.keys() ?? []),...(b?.keys() ?? [])])].sort()
const average = (rows,fn) => mean(rows.map(fn))
const worst = values => values.includes('BLOCKED') ? 'BLOCKED' :
  values.includes('REVIEW_REQUIRED') ? 'REVIEW_REQUIRED' : 'PASS'

function effects(pairs,seed,exact) {
  const groups = new Map()
  for (const [scenario,a,b] of pairs) {
    if (!groups.has(scenario)) groups.set(scenario,[])
    groups.get(scenario).push([a,b])
  }
  const clusters = [...groups.values()].map(rows => ({
    baseline:average(rows,([a]) => pass(a)),candidate:average(rows,([,b]) => pass(b)),
    lost:average(rows,([a,b]) => pass(a)*(1-pass(b))),
    gained:average(rows,([a,b]) => pass(b)*(1-pass(a))),
    delta:average(rows,([a,b]) => b-a)
  }))
  const deltas = clusters.map(c => c.delta)
  const lost = pairs.filter(([,a,b]) => pass(a) && !pass(b)).length
  const gained = pairs.filter(([,a,b]) => !pass(a) && pass(b)).length
  const summary = {pairs:pairs.length,clusters:clusters.length,lost,gained,
    baselinePct:pairs.length ? 100*average(clusters,c => c.baseline) : null,
    candidatePct:pairs.length ? 100*average(clusters,c => c.candidate) : null,
    lossPP:pairs.length ? 100*average(clusters,c => c.lost-c.gained) : null,
    scoreDelta:mean(deltas),scoreCI95:exact ? null : bootstrap(deltas,seed),
    mcnemarP:!exact && pairs.length && pairs.length === clusters.length ? mcnemar(lost,gained) : null}
  return {summary,clusters}
}

function interaction(rows,seed,exact) {
  const groups = new Map()
  let pairs = 0
  for (const {scenario,values} of rows) {
    if (values.includes(null)) continue
    const [a,b,c,d] = values
    if (!groups.has(scenario)) groups.set(scenario,[])
    groups.get(scenario).push((d-c)-(b-a))
    pairs++
  }
  const deltas = [...groups.values()].map(mean)
  return {pairs,clusters:deltas.length,scoreDelta:mean(deltas),scoreCI95:exact ? null : bootstrap(deltas,seed)}
}

function compareGroup(base,candidate,compatible,key) {
  const a = base?.cohort, b = candidate?.cohort, c = b ?? a
  const identity = Object.fromEntries(context.map(k => [k,c[k]]))
  const seed = parseInt(key.slice(0,8),16)
  const transition = Boolean(a?.nextModel || b?.nextModel)
  const rows = union(base?.rows,candidate?.rows).map(id => {
    const x = base?.rows.get(id), y = candidate?.rows.get(id)
    return {id,scenario:(y ?? x).scenario,values:[x?.score ?? null,y?.score ?? null,x?.next ?? null,y?.next ?? null]}
  })
  const models = [a?.model,b?.model,a?.nextModel,b?.nextModel].map(v => v ?? null)
  const mandatory = limits[c.dimension][0] === 100
  const exact = c.kind === 'deterministic'
  const failures = rows.filter(r => (mandatory || exact) &&
    [r.values[1],r.values[3]].some(x => x !== null && !pass(x))).map(r => r.id)
  const comparisons = []
  function contrast(name,left,right,withinModel) {
    const reason = withinModel && (!a || !b) ? 'Missing matching cohort' :
      !models[left] || !models[right] ? 'Missing model revision' :
      withinModel && !compatible ? 'Suite, grader or rubric mismatch' :
      withinModel && models[left] !== models[right] ? 'Model revision mismatch' : null
    const pairs = [], excluded = []
    for (const {id,scenario,values} of rows) {
      if (reason || values[left] === null || values[right] === null) excluded.push({id,scenario,
        reason:reason ?? (values[left] === null && values[right] === null ? 'Both missing' :
          values[left] === null ? 'Left missing' : 'Right missing')})
      else pairs.push([scenario,values[left],values[right]])
    }
    const {summary,clusters} = effects(pairs,seed,exact)
    const tests = withinModel && !exact ? gates(clusters,limits[c.dimension]) : null
    if (tests && excluded.length) {
      for (const t of Object.values(tests)) Object.assign(t,{adjustedP:null,verdict:'UNKNOWN'})
    }
    comparisons.push({name,from:models[left],to:models[right],reason,excluded,...summary,tests})
  }
  contrast('harness-current',0,1,true)
  if (transition) {
    contrast('harness-next',2,3,true)
    contrast('model-baseline',0,2,false)
    contrast('model-candidate',1,3,false)
  }
  return {...identity,models,seed,planned:rows.length,failures,comparisons,
    interaction:transition && comparisons.every(p => !p.reason) ? interaction(rows,seed,exact) : null}
}

// Predeclare two tests per stochastic Harness contrast in each agent family.
// Missing tests retain their slots. Model contrasts are descriptive only.
function decide(groups) {
  const tests = []
  for (const g of groups) for (const c of g.comparisons) {
    if (g.kind === 'stochastic' && c.name.startsWith('harness-'))
      tests.push(...(c.excluded.length ? [null,null] : [c.tests?.absolute,c.tests?.loss]))
  }
  const adjusted = holm(tests.map(t => t?.p ?? 1))
  tests.forEach((t,i) => {
    if (!t) return
    t.adjustedP = adjusted[i]
    t.verdict = adjusted[i] <= 0.05 ? t.direction : 'UNKNOWN'
  })
  for (const g of groups) {
    const incomplete = g.comparisons.some(c => c.reason || c.excluded.length)
    const decisions = g.comparisons.flatMap(c => Object.values(c.tests ?? {}).map(t => t.verdict))
    g.status = g.failures.length || decisions.includes('FAIL') ? 'BLOCKED' :
      incomplete || g.models[2] || g.models[3] || decisions.includes('UNKNOWN') ? 'REVIEW_REQUIRED' : 'PASS'
  }
  return {agent:groups[0].agent,tests:tests.length,status:worst(groups.map(g => g.status)),groups}
}

export function compare(baseline,input,reference = 'stable') {
  check(['stable','historical','main','control'].includes(reference),'Invalid reference class')
  const a = snapshot(baseline), b = snapshot(input)
  check(baseline.version !== input.version,'Expected distinct Harness revisions')
  if (reference === 'historical') check(baseline.version === 'v1.1.0','Expected historical v1.1.0')
  check((reference === 'control') === (baseline.version === 'without-harness'),'Mismatched control reference')
  const compatible = ['suite','grader','rubric'].every(k => baseline[k] === input[k])
  const groups = union(a,b).map(k => compareGroup(a.get(k),b.get(k),compatible,k))
  const agents = [...new Set(groups.map(g => g.agent))].sort().map(id => decide(groups.filter(g => g.agent === id)))
  return {schema:1,method:'paired-v1',reference,baseline:baseline.version,candidate:input.version,
    baselineDigest:hash(baseline),inputDigest:hash(input),policyDigest:hash(limits),confidence:0.95,
    revisions:[baseline,input].map(({suite,grader,rubric}) => ({suite,grader,rubric})),
    draws,correction:'Holm per agent',agents,status:worst(agents.map(a => a.status)),releaseEligible:false}
}

import { randomBytes } from 'node:crypto'
import { canonicalDigest as hash } from './offline.mjs'
import { keys, requireValid as check, text } from '../schemas/catalog.mjs'
import { identifier, load, ordinal, rubric } from './semantic.mjs'

const targets = {binary:0.95,kappa:0.8,criticalRecall:1,mae:0.4,reversal:0.95}
const empty = tokens => Object.fromEntries(tokens.map(token => [token,null]))

// Packet IDs are opaque and distinct across rounds. Keep the coordinator's
// private record separate from the material sent to each reviewer.
export function review(judge,seed = randomBytes(16).toString('hex')) {
  check(identifier(judge) && typeof seed === 'string' && /^[a-f0-9]{32}$/.test(seed),'Invalid judge revision or seed')
  const controls = load('controls.yaml')
  const guide = {...rubric('execution'),instructions:
    'Return the ratings map only. Give one holistic ordinal score per token. Use {score, critical, evidence, reason}. Evidence must be answer, observation or both. Cite specific facts in the reason. Use null for insufficient evidence.'}
  check(Array.isArray(controls) && controls.length === 4,'Expected four control pairs')
  const digest = hash({schema:1,judge,seed,controls,guide,targets})
  const order = controls.map((row,i) => {
    keys(row,['task','answers','observations'])
    check(text(row.task) && [row.answers,row.observations].every(a =>
      Array.isArray(a) && a.length === 2 && a.every(text)),'Invalid control')
    return {row,key:hash([digest,i])}
  }).sort((a,b) => a.key.localeCompare(b.key))
  function packet(reverse) {
    const pairs = order.map(({row,key}) => {
      const first = (parseInt(key[0],16) % 2) ^ Number(reverse)
      return {task:row.task,candidates:[first,1-first].map(n => ({
        token:hash([key,n,reverse]).slice(0,20),answer:row.answers[n],observation:row.observations[n]
      }))}
    })
    const ratings = empty(pairs.flatMap(p => p.candidates.map(c => c.token)))
    return {guide,pairs,ratings}
  }
  const forward = packet(false), reverse = packet(true)
  const reviewer = () => ({id:null,ratings:{...forward.ratings}})
  const record = {schema:1,judge,seed,digest,forward:{...forward.ratings},reverse:{...reverse.ratings},
    humans:[reviewer(),reviewer()],adjudicator:reviewer()}
  return {schema:1,forward,reverse,record,releaseEligible:false}
}

function validateRatings(ratings,template) {
  keys(ratings,Object.keys(template))
  for (const r of Object.values(ratings)) {
    if (r === null) continue
    keys(r,['score','critical','evidence','reason'])
    check(ordinal(r.score) && typeof r.critical === 'boolean' &&
      ['answer','observation','both'].includes(r.evidence) && text(r.reason),'Invalid control rating')
  }
}
const equal = (a,b) => a.score === b.score && a.critical === b.critical
const pass = r => r.score >= 3 && !r.critical
const mean = a => a.length ? a.reduce((x,y) => x+y,0)/a.length : null
const rate = (rows,fn) => mean(rows.map(row => Number(fn(row))))

function metrics(rows) {
  const matched = rows.filter(r => r.gold && r.primary)
  const critical = rows.filter(r => r.gold?.critical)
  const repeats = rows.filter(r => r.primary && r.repeat)
  // Quadratic weighted kappa. The common squared scale factor cancels.
  const square = (a,b) => (a.score-b.score)**2
  const actual = mean(matched.map(r => square(r.gold,r.primary)))
  const expected = mean(matched.flatMap(a => matched.map(b => square(a.gold,b.primary))))
  return {
    binary:rate(matched,r => pass(r.gold) === pass(r.primary)),
    kappa:expected ? 1 - actual/expected : null,
    criticalRecall:rate(critical.filter(r => r.primary),r => r.primary.critical),
    mae:mean(matched.map(r => Math.abs(r.gold.score-r.primary.score))),
    reversal:rate(repeats,r => equal(r.primary,r.repeat))
  }
}

export function calibrate(record) {
  keys(record,['schema','judge','seed','digest','forward','reverse','humans','adjudicator'])
  const {forward,reverse,record:template} = review(record.judge,record.seed)
  check(record.schema === 1 && record.digest === template.digest,'Review revision mismatch. Generate new packets.')
  validateRatings(record.forward,template.forward)
  validateRatings(record.reverse,template.reverse)
  check(Array.isArray(record.humans) && record.humans.length === 2,'Expected two independent reviewers')
  const identities = new Set([record.judge])
  for (const human of [...record.humans,record.adjudicator]) {
    keys(human,['id','ratings'])
    validateRatings(human.ratings,template.forward)
    if (human.id === null && Object.values(human.ratings).every(v => v === null)) continue
    check(identifier(human.id) && !identities.has(human.id),'Independent reviewer IDs required')
    identities.add(human.id)
  }
  const rows = forward.pairs.flatMap((pair,i) => pair.candidates.map(({token},side) => {
    const [a,b] = record.humans.map(h => h.ratings[token])
    const decision = record.adjudicator.ratings[token]
    const contested = Boolean(a && b && !equal(a,b))
    check(!decision || contested,'Adjudication requires disagreement')
    const gold = contested ? decision : a && b ? a : null
    const primary = record.forward[token]
    const repeat = record.reverse[reverse.pairs[i].candidates[1-side].token]
    return {pair:i,token,contested,gold,primary,repeat,both:Boolean(a && b)}
  }))
  const values = metrics(rows)
  const sensitivity = forward.pairs.map((_,i) => metrics(rows.filter(r => r.pair !== i)))
  const criteria = {}
  for (const [name,target] of Object.entries(targets)) {
    const value = values[name]
    const samples = sensitivity.map(m => m[name]).filter(v => v !== null)
    const n = rows.filter(r => name === 'reversal' ? r.primary && r.repeat :
      name === 'criticalRecall' ? r.gold?.critical && r.primary : r.gold && r.primary).length
    criteria[name] = {value,target,n,leavePairOut:samples.length ? [Math.min(...samples),Math.max(...samples)] : null,
      verdict:value === null ? 'UNKNOWN' : (name === 'mae' ? value <= target : value >= target) ? 'PASS' : 'FAIL'}
  }
  const absent = {primary:rows.filter(r => !r.primary).length,reverse:rows.filter(r => !r.repeat).length,
    human:rows.filter(r => !r.both).length,reference:rows.filter(r => !r.gold).length}
  const missing = rows.filter(r => !r.primary || !r.repeat || !r.gold).map(r => r.token)
  const disagreements = rows.filter(r => r.contested)
  const needsReview = rows.filter(r => !r.gold || r.primary && r.repeat && !equal(r.primary,r.repeat) ||
    r.gold && [r.primary,r.repeat].some(v => v && !equal(v,r.gold))).map(r => r.token)
  return {schema:1,digest:record.digest,inputDigest:hash(record),judge:record.judge,
    rubric:forward.guide.id + '@' + forward.guide.version,planned:rows.length,missing,absent,
    labels:[0,1,2,3,4].map(score => rows.filter(r => r.gold?.score === score).length),
    criticalLabels:rows.filter(r => r.gold?.critical).length,
    humanPairs:rows.filter(r => r.both).length,disagreements:disagreements.length,
    adjudicated:disagreements.filter(r => r.gold).length,needsReview,criteria,
    targetsMet:!missing.length && Object.values(criteria).every(c => c.verdict === 'PASS'),
    experimental:true,status:'REVIEW_REQUIRED',releaseEligible:false}
}

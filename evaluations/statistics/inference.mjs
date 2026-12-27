// Inputs are independent scenario means. Never resample individual repetitions.
export const mean = values => values.length ? values.reduce((a,b) => a+b,0)/values.length : null
export const draws = 2000

export function bootstrap(values,seed) {
  if (values.length < 2) return null
  let state = seed || 1
  const samples = []
  for (let b=0;b<draws;b++) {
    let sum = 0
    for (let i=0;i<values.length;i++) {
      state ^= state << 13
      state ^= state >>> 17
      state ^= state << 5
      sum += values[Math.floor((state >>> 0) / 4294967296 * values.length)]
    }
    samples.push(sum / values.length)
  }
  samples.sort((a,b) => a-b)
  return [samples[49],samples[1949]]
}

// Exact two-sided conditional binomial tail under equal discordance rates.
// Accumulate log probabilities so that large balanced tables remain usable.
export function mcnemar(lost,gained) {
  const n = lost + gained
  if (Math.abs(lost-gained) <= 1) return 1
  let log = -n*Math.LN2, sum = Math.exp(log)
  for (let i=1;i<=Math.min(lost,gained);i++) {
    log += Math.log((n-i+1)/i)
    sum += Math.exp(log)
  }
  return Math.min(1,2*sum)
}

export function holm(values) {
  const adjusted = []
  let previous = 0
  for (const [rank,{i,p}] of values.map((p,i) => ({i,p})).sort((a,b) => a.p-b.p).entries()) {
    previous = Math.min(1,Math.max(previous,(values.length-rank)*p))
    adjusted[i] = previous
  }
  return adjusted
}

// Invert Hoeffding's bounded-variable relative entropy bound for [0,1].
// The percentile bootstrap alone collapses to zero width on unanimous data.
function interval(x,n,alpha) {
  const term = (p,q) => p === 0 ? 0 : p*Math.log(p/q)
  const limit = Math.log(2/alpha)/n
  function edge(outside) {
    let inside = x
    for (let i=0;i<48;i++) {
      const q = (inside+outside)/2
      if (term(x,q)+term(1-x,1-q) > limit) outside = q
      else inside = q
    }
    return outside
  }
  return [edge(0),edge(1)]
}

// A two-sided test of the boundary. Direction is declared only when the
// corrected test rejects and the marginal interval is on the same side.
function test(bounds,limit,higher) {
  const ci95 = bounds(0.05)
  const outside = ([low,high]) => low > limit || high < limit
  let lo = 0, hi = 1
  for (let i=0;i<42;i++) {
    const mid = (lo+hi)/2
    if (outside(bounds(mid))) hi = mid
    else lo = mid
  }
  return {limit,ci95,p:hi,direction:!outside(ci95) ? 'UNKNOWN' :
    (ci95[0] > limit) === higher ? 'PASS' : 'FAIL'}
}

export function gates(clusters,[minimum,tolerance]) {
  const n = clusters.length
  if (!n) return null
  const candidate = mean(clusters.map(c => c.candidate))
  const lost = mean(clusters.map(c => c.lost))
  const gained = mean(clusters.map(c => c.gained))
  return {
    absolute:test(alpha => interval(candidate,n,alpha).map(x => 100*x),minimum,true),
    // Paired loss = P(pass -> fail) - P(fail -> pass). Split the error
    // budget across both discordance rates. Their independence is not assumed.
    loss:test(alpha => {
      const a = interval(lost,n,alpha/2), b = interval(gained,n,alpha/2)
      return [100*(a[0]-b[1]),100*(a[1]-b[0])]
    },tolerance,false)
  }
}

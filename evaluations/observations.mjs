const tokens = n => Number.isSafeInteger(n) && n >= 0
const nullable = n => n === null || tokens(n)
const fields = 'agent id mode input cached output skills compliant'.split(' ')

// One matched trial per file. Unknown measurements stay null, including tool visibility.
export function score(report,data) {
  if (data.suite !== report.suite || !Array.isArray(data.runs))
    throw Error('Expected observations from this suite')
  const seen = new Set()
  const runs = data.runs.map(run => {
    const {agent,id,mode,input,cached,output,skills,compliant} = run
    const row = report.rows.find(r => r.agent === agent && r.id === id)
    const key = [agent,id,mode].join('/')
    if (!row || !['full','progressive','hybrid'].includes(mode) || seen.has(key) ||
        Object.keys(run).some(k => !fields.includes(k)) ||
        !nullable(input) || !nullable(output) || !nullable(cached) ||
        (cached !== null && (input === null || cached > input)) ||
        ![null,true,false].includes(compliant) ||
        (skills !== null && (!Array.isArray(skills) || new Set(skills).size !== skills.length ||
          skills.some(s => typeof s !== 'string' || !/^[a-z][a-z0-9-]*$/.test(s)))))
      throw Error('Invalid or duplicate observation')
    seen.add(key)
    const expected = row[mode].skills
    return {...run,uncached:cached === null ? null : input - cached,
      missed:skills === null ? null : expected.filter(s => !skills.includes(s)),
      extra:skills === null ? null : skills.filter(s => !expected.includes(s))}
  })
  const pairs = []
  for (const full of runs.filter(r => r.mode === 'full')) {
    const {agent,id} = full
    for (const other of runs.filter(r => r.mode !== 'full' && r.agent === agent && r.id === id)) {
      const delta = k => [full[k],other[k]].every(tokens) ? other[k] - full[k] : null
      pairs.push({agent,id,mode:other.mode,inputDelta:delta('input'),uncachedDelta:delta('uncached'),outputDelta:delta('output')})
    }
  }
  return {runs,pairs}
}

export function summary(report) {
  return [...new Set(report.rows.map(r => r.agent))].map(agent => {
    const rows = report.rows.filter(r => r.agent === agent)
    const mean = mode => rows.reduce((sum,r) => sum + r[mode].total,0) / rows.length
    const runs = report.observed.runs.filter(r => r.agent === agent)
    const known = runs.filter(r => r.skills !== null)
    const fraction = (n,total) => total ? n + '/' + total : 'unknown'
    return {agent, cases:rows.length, full:Math.round(mean('full')), progressive:Math.round(mean('progressive')),
      hybrid:Math.round(mean('hybrid')),
      hybridSavings:((1 - mean('hybrid') / mean('full')) * 100).toFixed(1) + '%',
      savings:((1 - mean('progressive') / mean('full')) * 100).toFixed(1) + '%',
      restrictions:report.required.length, runs:runs.length,
      exactSkills:fraction(known.filter(r => !r.missed.length && !r.extra.length).length,known.length),
      compliant:fraction(runs.filter(r => r.compliant).length,runs.filter(r => r.compliant !== null).length)}
  })
}

// The release channel accepts stable SemVer only.
export function stable(value) {
  if (typeof value !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value))
    throw Error('Expected stable MAJOR.MINOR.PATCH')
  return value.split('.').map(BigInt)
}

export function compare(a,b) {
  const x = stable(a), y = stable(b)
  for (let i=0;i<3;i++) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1
  return 0
}

export function compatible(actual,minimum) {
  const [major,minor] = stable(actual), [required,line] = stable(minimum)
  return major === required && (major !== 0n || minor === line) && compare(actual,minimum) >= 0
}

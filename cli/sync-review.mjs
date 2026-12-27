import { relative, sep } from 'node:path'

// Do not render terminal controls from untrusted Markdown or file names.
const visible = s => s.replace(/[\p{Cc}\p{Cf}]/gu,c => JSON.stringify(c).slice(1,-1) === c
  ? '\\u{' + c.codePointAt(0).toString(16) + '}' : JSON.stringify(c).slice(1,-1))

// Bounded line comparison. Large rewrites fall back to one replacement hunk.
export function showDiff(file,before,after,log) {
  const split = s => s ? s.split('\n') : []
  const a = split(before), b = split(after)
  const out = ['--- current/' + visible(file),'+++ generated/' + visible(file)]
  let i = 0, j = 0, m = a.length, n = b.length
  while (i < m && j < n && a[i] === b[j]) { i++; j++ }
  while (m > i && n > j && a[m-1] === b[n-1]) { m--; n-- }
  const width = n-j+1
  const size = (m-i+1)*width
  const table = size <= 1000000 ? new Uint32Array(size) : null
  const start = i
  const at = (x,y) => (x-start)*width + y-start
  if (table) {
    for (let x=m-1;x>=i;x--) for (let y=n-1;y>=j;y--)
      table[at(x,y)] = a[x] === b[y] ? 1 + table[at(x+1,y+1)] :
        Math.max(table[at(x+1,y)],table[at(x,y+1)])
  }
  while (i < m || j < n) {
    if (i < m && j < n && a[i] === b[j]) { i++; j++; continue }
    const x = i, y = j, edits = []
    while ((i < m || j < n) && (i === m || j === n || a[i] !== b[j])) {
      if (j === n || (i < m && (!table || table[at(i+1,j)] >= table[at(i,j+1)])))
        edits.push('-' + visible(a[i++]))
      else edits.push('+' + visible(b[j++]))
    }
    out.push('@@ -' + (x+1) + ',' + (i-x) + ' +' + (y+1) + ',' + (j-y) + ' @@')
    for (const edit of edits) out.push(edit)
  }
  log(out.join('\n'))
}

// Append exact root-relative paths only. Never rewrite user comments or globs.
export function protectFormat(root,files,old) {
  const paths = [...files].filter(([,entry]) => !entry.remove && !entry.ignore)
    .map(([file]) => '/' + relative(root,file).split(sep).join('/')).sort()
  const eol = old.includes('\r\n') ? '\r\n' : '\n'
  const existing = new Set(old.split(/\r?\n/))
  const missing = paths.filter(path => !existing.has(path))
  if (!missing.length) return old
  return old + (old && !old.endsWith('\n') ? eol : '') + missing.join(eol) + eol
}

import { parseArgs } from 'node:util'
import { budget, limits } from './budget.mjs'

try {
  const {values:v} = parseArgs({options:{project:{type:'string'},limits:{type:'string'},json:{type:'boolean'}}})
  const result = budget(v.project,limits(v.limits))
  if (v.json) console.log(JSON.stringify(result,null,2))
  else {
    console.log(result.mode,result.encoding)
    console.table(result.checks)
  }
  if (!result.ok) process.exitCode = 1
} catch (error) {
  console.error(error.message)
  process.exitCode = 2
}

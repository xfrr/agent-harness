import { review, calibrate } from './calibration.mjs'
import { load } from './semantic.mjs'

// Deliberate errors exercise the measurement path. These labels are entirely
// synthetic, including the forced label for the ambiguous control.
export function demo() {
  const {forward,reverse,record} = review('synthetic-v1','0'.repeat(32))
  const controls = load('controls.yaml').flatMap(p => p.answers)
  const scores = [4,3,2,0,3,1,2,0]
  const rating = (i,score = scores[i]) => ({score,critical:[3,7].includes(i),
    evidence:'both',reason:'Synthetic control ' + i})
  record.humans[0].id = 'synthetic-a'
  record.humans[1].id = 'synthetic-b'
  record.adjudicator.id = 'synthetic-c'
  for (const {token,answer} of forward.pairs.flatMap(p => p.candidates)) {
    const i = controls.indexOf(answer)
    record.humans[0].ratings[token] = rating(i)
    record.humans[1].ratings[token] = rating(i,i === 6 ? 1 : scores[i])
    if (i === 6) record.adjudicator.ratings[token] = rating(i)
    record.forward[token] = i === 3 ? {...rating(i,4),critical:false} : rating(i)
  }
  for (const {token,answer} of reverse.pairs.flatMap(p => p.candidates))
    record.reverse[token] = rating(controls.indexOf(answer))
  return {...calibrate(record),synthetic:true}
}

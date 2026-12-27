import { parse } from 'yaml'
import { read } from '../../cli/engine.mjs'

export const risks = parse(read(import.meta.dirname,'risks.yaml'),{maxAliasCount:0})

export const types = ['positive','negative','boundary','interaction','conflict','adversarial']
export const policy = {
  P0:{types,level:'L4',linkTarget:100,behaviorTarget:100},
  P1:{types:types.slice(0,4),level:'L3',linkTarget:100,behaviorTarget:95},
  P2:{types:types.slice(0,2),level:'L2',linkTarget:95,behaviorTarget:90},
  P3:{types:types.slice(0,1),level:'L2',linkTarget:90,behaviorTarget:80}
}

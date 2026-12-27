import { parse } from 'yaml'
import { read } from '../../cli/engine.mjs'

export const risks = parse(read(import.meta.dirname,'risks.yaml'),{maxAliasCount:0})

import { getEncoding } from 'js-tiktoken'

const encoding = getEncoding('o200k_base')
export const tokens = text => encoding.encode(text,[],[]).length

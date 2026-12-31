import { readFileSync } from 'node:fs'

import { WaffoPancake } from '@waffo/pancake-ts'

import { WAFFO_MERCHANT_ID } from '../../src/server/waffo-ids'

// Scripts sign with the test-mode private key in .dev.vars (WAFFO_API).
const vars = Object.fromEntries(
  readFileSync(new URL('../../.dev.vars', import.meta.url), 'utf8')
    .split('\n')
    .map((l) => l.match(/^([A-Z_]+)=(.*)$/))
    .filter((m): m is RegExpMatchArray => Boolean(m))
    .map((m) => [m[1], m[2].replace(/^"|"$/g, '')]),
)

export const client = new WaffoPancake({ merchantId: WAFFO_MERCHANT_ID, privateKey: vars.WAFFO_API })

// Waffo Pancake account ids. Not secrets: the private key that signs requests is the WAFFO_API secret. The merchant
// (and so the key) is shared with the owner's other sites (Tapemoon, Saybrush); the store is akeomepost's own
// (made 2026-12-31). The products are made by scripts/waffo/sync-product.mts.
export const WAFFO_MERCHANT_ID = 'MER_7h98bsQV8sLPOeyG6GwTdH'
export const WAFFO_STORE_ID = 'STO_2PE9l4stiuvGitr3djmt5N'
/** 年賀状アルバム, a one-time product. Its stored price is not used: each checkout carries the price (ALBUM_CENTS). */
export const WAFFO_ALBUM_PRODUCT = 'PROD_0iltfOzNES37MQHbYkMhT5'
/** The owner's songs after New Year, one-time products. Their stored prices are not used: each checkout carries ours. */
export const WAFFO_SONG_PRODUCTS = {
  all: 'PROD_7QoomPi7WDUKROwwgGIuCv', // みんなからの歌
  both: 'PROD_3SaeRdvtbw7oweiKBgMSRF', // みんなからの歌と動画
  film: 'PROD_6n7WaB7OmQddlsnkqSztch', // the video of a song already paid for
  one: 'PROD_7RUpsW1qCLbL0nxdF96CKB', // この手紙を歌に
}

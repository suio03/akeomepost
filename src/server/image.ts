// Pictures attached to letters: accept JPEG, PNG and WebP only, and strip what a camera or editor writes into the file
// (EXIF with GPS position, XMP, text chunks) before storing it. The browser already re-encodes most pictures; this runs anyway,
// since uploads can come from anywhere.

export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp'

export function sniff(b: Uint8Array): ImageType | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.length > 16 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png'
  if (b.length > 16 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'image/webp'
  return null
}

/** The picture without metadata, or null when the file is not a well-formed picture of its type. */
export function stripMetadata(b: Uint8Array, type: ImageType): Uint8Array | null {
  try {
    if (type === 'image/jpeg') return stripJpeg(b)
    if (type === 'image/png') return stripPng(b)
    return stripWebp(b)
  } catch {
    return null
  }
}

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n))

function concat(parts: Uint8Array[]) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

/** JPEG: keep JFIF (APP0), the ICC colour profile (APP2) and Adobe's colour flag (APP14); drop every other APPn and comments. */
function stripJpeg(b: Uint8Array) {
  const parts: Uint8Array[] = [b.subarray(0, 2)]
  let i = 2
  while (i < b.length) {
    if (b[i] !== 0xff) return null
    const m = b[i + 1]
    if (m === 0xff) { i++; continue }
    if (m === 0xd9) { parts.push(b.subarray(i, i + 2)); return concat(parts) }
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { parts.push(b.subarray(i, i + 2)); i += 2; continue }
    const len = (b[i + 2] << 8) | b[i + 3]
    if (len < 2 || i + 2 + len > b.length) return null
    const seg = b.subarray(i, i + 2 + len)
    // Start of scan: the compressed picture runs to the end of the file.
    if (m === 0xda) { parts.push(b.subarray(i)); return concat(parts) }
    const app = m >= 0xe0 && m <= 0xef
    const keep =
      !app && m !== 0xfe ? true
      : m === 0xe0 ? true
      : m === 0xe2 ? ascii(seg, 4, 11) === 'ICC_PROFILE'
      : m === 0xee ? ascii(seg, 4, 5) === 'Adobe'
      : false
    if (keep) parts.push(seg)
    i += 2 + len
  }
  return null
}

const PNG_KEEP = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'cHRM', 'gAMA', 'iCCP', 'sBIT', 'sRGB', 'cICP', 'bKGD', 'pHYs', 'acTL', 'fcTL', 'fdAT'])

/** PNG: keep the chunks that draw the picture; drop eXIf, tEXt, zTXt, iTXt, tIME and anything unknown. */
function stripPng(b: Uint8Array) {
  const parts: Uint8Array[] = [b.subarray(0, 8)]
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let i = 8
  while (i + 12 <= b.length) {
    const len = dv.getUint32(i)
    const type = ascii(b, i + 4, 4)
    const end = i + 12 + len
    if (end > b.length) return null
    if (PNG_KEEP.has(type)) parts.push(b.subarray(i, end))
    i = end
    if (type === 'IEND') return concat(parts)
  }
  return null
}

/** WebP: drop the EXIF and XMP chunks and clear their flags in the VP8X header. */
function stripWebp(b: Uint8Array) {
  const parts: Uint8Array[] = []
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const riffEnd = Math.min(b.length, 8 + dv.getUint32(4, true))
  let i = 12
  while (i + 8 <= riffEnd) {
    const type = ascii(b, i, 4)
    const len = dv.getUint32(i + 4, true)
    const end = i + 8 + len + (len & 1)
    if (i + 8 + len > riffEnd) return null
    if (type === 'VP8X') {
      const c = b.slice(i, Math.min(end, b.length))
      c[8] &= ~0x0c // EXIF (0x08) and XMP (0x04) flags
      parts.push(c)
    } else if (type !== 'EXIF' && type !== 'XMP ') {
      parts.push(b.subarray(i, Math.min(end, b.length)))
    }
    i = end
  }
  if (!parts.length) return null
  const body = concat(parts)
  const head = new Uint8Array(12)
  head.set(b.subarray(0, 12))
  new DataView(head.buffer).setUint32(4, body.length + 4, true)
  return concat([head, body])
}

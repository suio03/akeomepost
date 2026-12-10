// Shrink a chosen picture in the browser before upload. Redrawing it on a canvas also drops what the camera wrote into the
// file (position, device). PNG and WebP that are already small enough keep their original bytes (transparency, pixel art);
// the server strips their metadata.
import { LIMITS } from './shared'

export type Prepared = { blob: Blob; width: number; height: number; before: number }

const PASS = new Set(['image/png', 'image/webp'])

export async function prepareImage(file: File): Promise<Prepared> {
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('image_read')
  }
  try {
    const { width: w0, height: h0 } = bmp
    if (PASS.has(file.type) && file.size <= LIMITS.imageBytes && Math.max(w0, h0) <= 4096) {
      return { blob: file, width: w0, height: h0, before: file.size }
    }
    const webp = canEncode('image/webp')
    let edge = LIMITS.imageEdge
    let quality = 0.9
    for (let i = 0; i < 8; i++) {
      const scale = Math.min(1, edge / Math.max(w0, h0))
      const width = Math.max(1, Math.round(w0 * scale))
      const height = Math.max(1, Math.round(h0 * scale))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')!
      if (!webp) {
        // JPEG has no transparency: paint it on paper white.
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, width, height)
      }
      ctx.drawImage(bmp, 0, 0, width, height)
      const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, webp ? 'image/webp' : 'image/jpeg', quality))
      if (!blob) throw new Error('image_read')
      if (blob.size <= LIMITS.imageBytes) return { blob, width, height, before: file.size }
      if (quality > 0.75) quality -= 0.08
      else edge = Math.round(edge * 0.8)
    }
    throw new Error('image_too_big')
  } finally {
    bmp.close()
  }
}

let webpOk: boolean | null = null
function canEncode(type: string) {
  if (webpOk === null) {
    const c = document.createElement('canvas')
    c.width = c.height = 1
    webpOk = c.toDataURL(type).startsWith(`data:${type}`)
  }
  return webpOk
}

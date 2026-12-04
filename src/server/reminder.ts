// GET /p/<id>/reminder.ics — one reminder at 00:00 on New Year's Day (Japan time) to open the post.
// Only the public link goes in: the owner's browser already holds the key and opens the owner view.

type Env = { DB: D1Database }

const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

/** RFC 5545 folding: lines longer than 75 octets continue on the next line after a space. */
function fold(line: string) {
  const bytes = new TextEncoder().encode(line)
  if (bytes.length <= 75) return line
  const out: string[] = []
  let cur = ''
  let len = 0
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length
    if (len + n > (out.length ? 74 : 75)) {
      out.push(cur)
      cur = ''
      len = 0
    }
    cur += ch
    len += n
  }
  out.push(cur)
  return out.join('\r\n ')
}

export async function reminderIcs(env: Env, id: string, url: URL) {
  if (!/^[a-z0-9]{8}$/.test(id)) return new Response('Not found', { status: 404 })
  const post = await env.DB.prepare('SELECT id, name, season FROM posts WHERE id = ? AND hidden = 0')
    .bind(id).first<{ id: string; name: string; season: number }>()
  if (!post) return new Response('Not found', { status: 404 })

  const link = `${url.origin}/p/${post.id}`
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  const summary = `あけおめポストを開ける：${post.name}`
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AkeomePost//New Year//JA',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Tokyo',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0900',
    'TZOFFSETTO:+0900',
    'TZNAME:JST',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:${post.id}-${post.season}-open@akeomepost.com`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Asia/Tokyo:${post.season}0101T000000`,
    'DURATION:PT15M',
    `SUMMARY:${icsText(summary)}`,
    `DESCRIPTION:${icsText(`届いた年賀状が開けられるようになりました。\n${link}`)}`,
    `URL:${link}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsText(summary)}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return new Response(lines.map(fold).join('\r\n') + '\r\n', {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': `inline; filename="akeome-${post.id}.ics"`,
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex',
    },
  })
}

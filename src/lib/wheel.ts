/** What the zodiac wheels share: where a longitude falls, and how crowded bodies are set apart. */

export interface Point {
  x: number
  y: number
}

/** Where a longitude falls at a radius round a centre: 0° on the left, increasing anticlockwise. */
export function wheelPoint(lng: number, r: number, cx: number, cy: number): Point {
  const a = ((180 + lng) * Math.PI) / 180
  return { x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) }
}

/**
 * Sets bodies closer than `minGap` degrees apart, by moving `shown` as little as possible from
 * their longitudes and keeping their order. The circle is opened at its widest gap, and each
 * crowd is then spaced evenly about its own middle, taking in any neighbour it grows into.
 */
export function setApart(list: { lng: number; shown: number }[], minGap: number): void {
  const n = list.length
  if (n < 2 || n * minGap >= 360) return
  const order = [...list].sort((p, q) => p.lng - q.lng)
  const ahead = (k: number) => (order[(k + 1) % n]!.lng - order[k]!.lng + 360) % 360
  const widest = order.reduce((best, _, k) => (ahead(k) > ahead(best) ? k : best), 0)
  const open = [...order.slice(widest + 1), ...order.slice(0, widest + 1)]
  const first = open[0]!.lng
  // A crowd's `start` is where its first body goes; the rest follow at `minGap`.
  const crowds: { count: number; start: number }[] = []
  for (const body of open) {
    let crowd = { count: 1, start: first + ((body.lng - first + 360) % 360) }
    for (let last = crowds[crowds.length - 1]; last && last.start + last.count * minGap > crowd.start; last = crowds[crowds.length - 1]) {
      crowds.pop()
      const count = last.count + crowd.count
      crowd = { count, start: (last.start * last.count + (crowd.start - last.count * minGap) * crowd.count) / count }
    }
    crowds.push(crowd)
  }
  let k = 0
  for (const { count, start } of crowds) for (let i = 0; i < count; i++) open[k++]!.shown = start + i * minGap
}

/** A label's box: its centre, half its width and height, and the angle it is turned by, in radians. */
export interface Box extends Point {
  hw: number
  hh: number
  angle: number
}

/** A point seen from a box: its distance along and across it from the centre. */
function within(box: Box, p: Point): Point {
  const [c, s] = [Math.cos(box.angle), Math.sin(box.angle)]
  const [dx, dy] = [p.x - box.x, p.y - box.y]
  return { x: dx * c + dy * s, y: dy * c - dx * s }
}

export function corners(box: Box): Point[] {
  const [c, s] = [Math.cos(box.angle), Math.sin(box.angle)]
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({
    x: box.x + i! * box.hw * c - j! * box.hh * s,
    y: box.y + i! * box.hw * s + j! * box.hh * c,
  }))
}

/** Whether two turned boxes overlap: they do not if a side of either has the whole other box beyond it. */
export function boxesOverlap(a: Box, b: Box): boolean {
  const clear = (box: Box, other: Box) => {
    const seen = corners(other).map((p) => within(box, p))
    const beyond = (values: number[], half: number) => Math.min(...values) >= half || Math.max(...values) <= -half
    return beyond(seen.map((p) => p.x), box.hw) || beyond(seen.map((p) => p.y), box.hh)
  }
  return !clear(a, b) && !clear(b, a)
}

/** Whether the line from `p` to `q` passes through a turned box. */
export function lineCrosses(box: Box, p: Point, q: Point): boolean {
  const a = within(box, p)
  const b = within(box, q)
  let [from, to] = [0, 1]
  for (const [start, step, half] of [[a.x, b.x - a.x, box.hw], [a.y, b.y - a.y, box.hh]] as const) {
    if (Math.abs(step) < 1e-9) {
      if (Math.abs(start) > half) return false
      continue
    }
    const t = [(-half - start) / step, (half - start) / step]
    from = Math.max(from, Math.min(...t))
    to = Math.min(to, Math.max(...t))
  }
  return from < to
}

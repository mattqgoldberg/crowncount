import templates from './templates.json'

export interface Frame {
  width: number
  height: number
  data: Uint8Array | Uint8ClampedArray
}
export interface Card {
  x: number
  y: number
  angle: number
  width: number
  height: number
  rank: number
  suit: string
  uncertain: boolean
}
export interface Scan {
  cards: Card[]
  warning: boolean
}
type Blob = {
  x: number
  y: number
  w: number
  h: number
  size: number
  start: number
  n: number
  color: number[]
}
type Corner = {
  x: number
  y: number
  dx: number
  dy: number
  d: number
  rank: number
  suit: string
  cost: number
  gap: number
  blob: Blob
  icon: Blob
}
const sq = (x: number) => x * x
const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y)
const cols = 12,
  rows = 16
function normalize(a: Float32Array) {
  let norm = 0
  for (let i = 0; i < a.length; i++) norm += a[i] * a[i]
  const inv = 1 / Math.sqrt(norm || 1)
  for (let i = 0; i < a.length; i++) a[i] *= inv
  return a
}
const patterns = templates.map(([id, shape]) => ({
  id,
  grid: normalize(Float32Array.from(shape.split('').map((s) => parseInt(s, 16) / 15))),
}))
const letters = patterns.filter((p) => +p.id)
const suits = patterns.filter((p) => !+p.id)

function classify(sample: Float32Array, library: typeof patterns) {
  let first = 0,
    second = 0,
    id = ''
  for (const t of library) {
    let dot = 0
    for (let k = 0; k < sample.length; k++) dot += t.grid[k] * sample[k]
    if (dot > first) {
      if (id !== t.id) second = first
      first = dot
      id = t.id
    } else if (id !== t.id && dot > second) second = dot
  }
  return { id, loss: 1 - first, gap: first - second }
}

// Estimate the white stock locally, even under a shadow or a warm light.
// The least bright channel also picks up yellow stars and pale blue ink.
function components({ width: w, height: h, data }: Frame, cut: number) {
  const len = w * h,
    m = Math.min(w, h)
  const luma = new Uint8Array(len)
  const block = Math.max(10, Math.floor(m / 48)),
    stride = Math.ceil(w / block) + 2
  const light = new Uint8Array((Math.ceil(h / block) + 2) * stride)
  for (let y = 0; y < h; y++)
    for (let x = 0, p = y * w; x < w; x++, p++) {
      const v = (luma[p] = Math.min(data[4 * p], data[4 * p + 1], data[4 * p + 2]))
      const k = (1 + Math.floor(y / block)) * stride + Math.floor(x / block) + 1
      if (v > light[k]) light[k] = v
    }
  const threshold = light.slice()
  for (let p = stride + 1; p < light.length - stride - 1; p++) {
    let max = 0
    for (let i = p - stride; i <= p + stride; i += stride)
      max = Math.max(max, light[i - 1], light[i], light[i + 1])
    threshold[p] = max * cut
  }
  const mask = new Uint8Array(len)
  for (let y = 1; y < h - 1; y++)
    for (let x = 1, p = y * w + 1; x < w - 1; x++, p++) {
      const k = (1 + Math.floor(y / block)) * stride + Math.floor(x / block) + 1
      if (luma[p] < threshold[k]) mask[p] = 1
    }
  const pixels = new Int32Array(len),
    blobs: Blob[] = []
  const offsets = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1]
  let tail = 0
  for (let i = w; i < len - w; i++) {
    if (!mask[i]) continue
    let left = w,
      right = 0,
      top = h,
      bottom = 0
    const start = tail
    pixels[tail++] = i
    mask[i] = 0
    for (let j = start; j < tail; j++) {
      const p = pixels[j],
        x = p % w,
        y = (p / w) | 0
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      for (let k = 0; k < 8; k++) {
        const q = p + offsets[k]
        if (mask[q]) {
          mask[q] = 0
          pixels[tail++] = q
        }
      }
    }
    const n = tail - start,
      bw = right - left + 1,
      bh = bottom - top + 1,
      size = Math.max(bw, bh)
    if (
      n < 7 ||
      size < Math.max(5, m / 260) ||
      size > m * 0.34 ||
      Math.min(bw, bh) < size * 0.19 ||
      n < bw * bh * 0.11
    )
      continue
    const color = [0, 0, 0]
    for (let j = start; j < tail; j++) {
      const p = pixels[j] * 4
      for (let k = 0; k < 3; k++) color[k] += data[p + k] / n
    }
    blobs.push({ x: (left + right) / 2, y: (top + bottom) / 2, w: bw, h: bh, size, start, n, color })
  }
  return { blobs, pixels, luma, w, h }
}
type MapData = ReturnType<typeof components>
function project(map: MapData, b: Blob, dx: number, dy: number) {
  const { w, pixels } = map
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (let i = b.start; i < b.start + b.n; i++) {
    const p = pixels[i],
      x = (p % w) - b.x,
      y = ((p / w) | 0) - b.y
    const u = x * dy - y * dx,
      v = x * dx + y * dy
    left = Math.min(left, u)
    right = Math.max(right, u)
    top = Math.min(top, v)
    bottom = Math.max(bottom, v)
  }
  const width = right - left + 1,
    height = bottom - top + 1
  const grid = new Float32Array(cols * rows)
  for (let i = b.start; i < b.start + b.n; i++) {
    const p = pixels[i],
      x = (p % w) - b.x,
      y = ((p / w) | 0) - b.y
    const u = ((x * dy - y * dx - left + 0.5) * cols) / width - 0.5,
      v = ((x * dx + y * dy - top + 0.5) * rows) / height - 0.5
    const ix = Math.floor(u),
      iy = Math.floor(v),
      ex = u - ix,
      ey = v - iy
    const j = iy * cols + ix
    if (ix >= 0 && iy >= 0) grid[j] += (1 - ex) * (1 - ey)
    if (ix < cols - 1 && iy >= 0) grid[j + 1] += ex * (1 - ey)
    if (ix >= 0 && iy < rows - 1) grid[j + cols] += (1 - ex) * ey
    if (ix < cols - 1 && iy < rows - 1) grid[j + cols + 1] += ex * ey
  }
  return { width, height, grid: normalize(grid), density: b.n / (width * height) }
}

// On older decks the five letters of Joker change color. When blur
// joins the letters, trace the green J, red O and blue K in color space.
function colorJokers(frame: Frame): Corner[] {
  const { width: w, height: h, data } = frame
  const pixels = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4],
      g = data[i * 4 + 1],
      b = data[i * 4 + 2]
    const dominant =
      g - r > 24 && g - b > 3 ? 0 : r - g > 28 && r - b > 15 ? 1 : b - r > 27 && b - g > 6 ? 2 : 3
    pixels[i] = dominant
  }
  const parts: Blob[][] = []
  for (let j = 0; j < 3; j++) {
    const single = new Uint8Array(data.length)
    for (let i = 0; i < w * h; i++) {
      const val = pixels[i] === j ? 0 : 255
      single[i * 4] = single[i * 4 + 1] = single[i * 4 + 2] = val
    }
    parts.push(
      components({ width: w, height: h, data: single }, 0.5).blobs.filter(
        (c) => c.size < Math.min(w, h) * 0.06,
      ),
    )
  }
  const out: Corner[] = []
  for (const a of parts[0]) {
    for (const b of parts[1]) {
      const d = distance(a, b)
      if (d < a.size * 0.7 || d > 1.82 * a.size || b.size / d < 0.48 || b.size / d > 1.4) continue
      const c = parts[2].find(
        (c) =>
          c.size / d > 0.46 &&
          c.size / d < 1.4 &&
          distance(c, { x: b.x * 2 - a.x, y: b.y * 2 - a.y }) < d * 0.39,
      )
      if (!c) continue
      const step = distance(a, c) / 2,
        dx = (c.x - a.x) / (step * 2),
        dy = (c.y - a.y) / (step * 2)
      if (Math.min(a.n, b.n, c.n) < 0.26 * step * step) continue
      let black = 0,
        white = 0
      for (let i = 0; i <= 24; i++)
        for (let j = -4; j <= 4; j++) {
          const u = (i / 20 + 3.35) * step,
            v = (j / 10) * step
          const x = Math.round(a.x + u * dx + v * dy),
            y = Math.round(a.y + u * dy - v * dx)
          if (x < 0 || x >= w || y < 0 || y >= h) continue
          const p = (y * w + x) * 4
          const low = Math.min(data[p], data[p + 1], data[p + 2]),
            high = Math.max(data[p], data[p + 1], data[p + 2])
          if (high < 164 && high - low < 42) black++
          if (low > 198) white++
        }
      if (black >= 6 && white >= 30)
        out.push({
          x: a.x,
          y: a.y,
          dx,
          dy,
          d: step * 2.23,
          rank: 50,
          suit: '',
          cost: 0.08,
          gap: 1,
          blob: a,
          icon: b,
        })
    }
  }
  return out
}
function corners(map: MapData) {
  const { blobs, luma, w, h } = map
  const out: Corner[] = []
  // Bucket neighbors spatially so tabletop texture cannot force a quadratic search.
  const scale = Math.max(12, Math.ceil(Math.min(w, h) / 45))
  const stride = Math.ceil(w / scale) + 1,
    bins: Blob[][] = []
  for (const b of blobs) (bins[Math.floor(b.y / scale) * stride + Math.floor(b.x / scale)] ??= []).push(b)
  function near(b: Blob, r: number) {
    const list: Blob[] = []
    for (let y = Math.max(0, Math.floor((b.y - r) / scale)); y <= Math.floor((b.y + r) / scale); y++)
      for (
        let x = Math.max(0, Math.floor((b.x - r) / scale));
        x <= Math.min(stride - 1, Math.floor((b.x + r) / scale));
        x++
      ) {
        const bin = bins[y * stride + x]
        if (bin) for (const other of bin) if (other !== b && distance(b, other) <= r) list.push(other)
      }
    return list
  }
  for (const a of blobs) {
    if (a.n < 10 || a.size < 6 || a.n > a.w * a.h * 0.88) continue
    const nearby = near(a, a.size * 2.32)
    if (nearby.length > 26) continue
    for (const b of nearby) {
      const d = distance(a, b)
      if (d < a.size * 0.62 || d > b.size * 2 || d < b.size * 0.59 || b.n < a.n * 0.28 || b.n > a.n * 8.2)
        continue
      const diff = Math.sqrt(a.color.reduce((s, c, k) => s + sq(c - b.color[k]), 0))
      if (diff > 115) continue
      const dx = (b.x - a.x) / d,
        dy = (b.y - a.y) / d
      const A = project(map, a, dx, dy),
        B = project(map, b, dx, dy)
      if (
        A.height < d * 0.47 ||
        A.height > d * 1.14 ||
        A.width > d * 1.45 ||
        A.density > 0.803 ||
        B.density < 0.28 ||
        B.height < d * 0.52 ||
        B.height > d * 1.22 ||
        B.width < d * 0.52 ||
        B.width > d * 1.68
      )
        continue
      // A small gap between the digits can disappear. A joined ten has
      // a hollow oval on its right and one narrow stem on its left.
      let joined = false
      if (A.width / A.height > 1.16 && B.width < 0.86 * A.width && A.density < 0.68) {
        const grid = A.grid
        let hole = 0,
          edge = 0
        for (let row = 5; row <= 10; row++) {
          hole += grid[row * 12 + 7] + grid[row * 12 + 8]
          edge += grid[row * 12 + 5] + grid[row * 12 + 10]
        }
        joined = hole < edge * 0.48 && edge > 0.5 && A.width > d * 0.98
      }
      if (!joined && b.n < a.n * 0.49) continue
      const suit = classify(B.grid, suits)
      if (suit.loss > 0.153 && !joined) continue
      // Check for a clear margin around the index, including the gutter beside it.
      function paper(u: number, v: number) {
        const x = Math.round(a.x + (dy * u + dx * v) * d),
          y = Math.round(a.y + (dy * v - dx * u) * d)
        return x < 0 || y < 0 || x >= w || y >= h ? 0 : luma[y * w + x]
      }
      const white = [
        paper(-0.57, -0.48),
        paper(0, -0.59),
        paper(0.57, -0.48),
        paper(-0.64, 0.36),
        paper(-0.66, 1),
        paper(0.68, 1),
        paper(0, 1.61),
        paper(0.61, 0.45),
      ].sort((x, y) => x - y)
      if (white[5] < Math.max(65, white[6] * 0.69) || white[5] < Math.min(...a.color) * 1.12) continue
      let rank = classify(A.grid, letters)
      // A ten has a narrow leading 1 with a hollow 0 to its right. The
      // suit usually sits directly below the 1, not the center of both digits.
      let ten = joined
      if (ten) rank = { id: '10', loss: 0.066, gap: 0.16 }
      if (A.width / A.height < 0.8) {
        for (const z of nearby) {
          const u = (z.x - a.x) * dy - (z.y - a.y) * dx,
            v = (z.x - a.x) * dx + (z.y - a.y) * dy
          if (
            u < 0.28 * d ||
            u > 1.02 * d ||
            v < -0.25 * d ||
            v > 0.56 * d ||
            z.size < a.size * 0.64 ||
            z.size > a.size * 1.52
          )
            continue
          if (Math.hypot(...z.color.map((c, i) => c - a.color[i])) > 100) continue
          const zero = project(map, z, -(z.y - a.y) / distance(a, z), (z.x - a.x) / distance(a, z))
          if (
            classify(
              zero.grid,
              letters.filter((t) => t.id === '10'),
            ).loss < 0.19
          ) {
            ten = true
            rank = { id: '10', loss: 0.042, gap: 0.15 }
            break
          }
        }
      }
      if (rank.id === '10' && !ten) continue
      let adjustment = 0
      if (!ten && rank.loss > 0.055) {
        for (const theta of [-0.135, 0.135, -0.26, 0.26]) {
          const adj = classify(
            project(
              map,
              a,
              dx * Math.cos(theta) + dy * Math.sin(theta),
              dy * Math.cos(theta) - dx * Math.sin(theta),
            ).grid,
            letters,
          )
          if (adj.loss + 0.008 < rank.loss && adj.id !== '10') {
            rank = adj
            adjustment = 0.008
          }
        }
      }
      const cost =
        rank.loss +
        adjustment +
        suit.loss * 0.78 +
        Math.max(0, 0.042 - rank.gap) * 0.58 +
        Math.max(0, diff - 52) * 0.00062 +
        Math.abs(A.height / d - 0.84) * 0.11 +
        Math.abs(B.height / d - 0.9) * 0.09
      const alt = Math.min(classify(A.grid, suits).loss, classify(A.grid.slice().reverse(), suits).loss)
      if (alt + 0.012 < rank.loss || alt < 0.055) continue
      // Two identical suit symbols in the body of a card can also be vertical.
      // Reject pairs where neither silhouette is a convincing printed number.
      if (
        !ten &&
        ((alt < 0.16 && rank.loss > 0.1 && A.density > 0.59) ||
          (alt < 0.19 && suit.loss > 0.08 && A.density > 0.59))
      )
        continue
      if (cost < 0.355)
        out.push({
          x: a.x,
          y: a.y,
          dx,
          dy,
          d,
          rank: +rank.id,
          suit: suit.id,
          cost,
          gap: rank.gap,
          blob: a,
          icon: b,
        })
    }
    // A vertical J-O-K-E-R has five aligned letters at even intervals.
    for (const b of nearby) {
      const d = distance(a, b)
      if (d < a.size * 0.7 || b.size < 0.66 * a.size || b.size > 1.62 * a.size || b.n > a.n * 3.6) continue
      const dx = (b.x - a.x) / d,
        dy = (b.y - a.y) / d
      const lead = classify(
        project(map, a, dx, dy).grid,
        letters.filter((t) => t.id === '11'),
      )
      if (lead.loss > 0.39) continue
      const line = near(a, 5.1 * d)
      const chain = [2, 3, 4].map((i) => {
        const expected = { x: a.x + dx * i * d, y: a.y + dy * i * d }
        let best: Blob | undefined,
          dist = d * 1.15
        for (const c of line) {
          if (c === b || c.size / a.size < 0.54 || c.size / a.size > 1.75) continue
          const delta = distance(c, expected)
          if (delta < dist) {
            best = c
            dist = delta
          }
        }
        return best
      })
      if (!chain[0] || !chain[2] || new Set([a, b, ...chain]).size !== 5) continue
      const end = chain[2]!,
        len = distance(a, end)
      const ux = (end.x - a.x) / len,
        uy = (end.y - a.y) / len
      if (
        [b, ...chain].some(
          (c, i) =>
            c &&
            distance(c, { x: a.x + (ux * len * (i + 1)) / 4, y: a.y + (uy * len * (i + 1)) / 4 }) > d * 0.28,
        )
      )
        continue
      const initial = classify(
        project(map, a, ux, uy).grid,
        letters.filter((t) => t.id === '11'),
      ).loss
      const o = classify(
        project(map, b, ux, uy).grid,
        letters.filter((t) => t.id === '10'),
      ).loss
      const k = classify(
        project(map, chain[0]!, ux, uy).grid,
        letters.filter((t) => t.id === '13'),
      )
      const multicolor = chain[1] && a.size < 18 && Math.hypot(...a.color.map((c, i) => c - b.color[i])) > 38
      const loss = initial + k.loss + o
      if (
        multicolor
          ? loss > 1.12
          : k.loss > 0.33 || o > 0.29 || loss > (chain[1] ? 0.75 : 0.7) || initial > 0.4
      )
        continue
      out.push({
        x: a.x,
        y: a.y,
        dx: ux,
        dy: uy,
        d: len * 0.442,
        rank: 50,
        suit: '',
        cost: loss > 0.75 ? 0.145 : 0.06,
        gap: 1,
        blob: a,
        icon: b,
      })
    }
  }
  return out
}

function candidates(frame: Frame, cut = 0.75) {
  return corners(components(frame, cut)).sort((a, b) => a.cost - b.cost)
}
export function detect(frame: Frame, quick = false): Scan {
  // Recheck faint ink and merged letters at other thresholds on still images.
  const all = candidates(frame, quick ? 0.65 : 0.75)
  if (!quick) {
    all.push(...candidates(frame, 0.63))
    if (Math.max(frame.width, frame.height) <= 1200) {
      all.push(...candidates(frame, 0.83), ...candidates(frame, 0.535), ...colorJokers(frame))
      // Closely spaced gold stars may join at a lighter threshold.
      const gold = candidates(frame, 0.45).filter(
        (c) => c.blob.color[0] - c.blob.color[2] > 55 && c.blob.color[1] - c.blob.color[2] > 32,
      )
      all.push(
        ...gold.filter((c) =>
          gold.some(
            (p) => p.rank === c.rank && p.dx * c.dx + p.dy * c.dy < -0.96 && distance(p, c) > 5 * c.d,
          ),
        ),
      )
      const thin = candidates(frame, 0.395).filter((a) => a.rank === 10 && a.cost < 0.21)
      all.push(...thin)
    }
  }
  // Penalize isolated matches which do not recur at another threshold.
  if (!quick)
    for (const a of all) {
      const support = all.some(
        (b) =>
          b !== a &&
          b.rank === a.rank &&
          a.dx * b.dx + a.dy * b.dy > 0.91 &&
          Math.abs(a.d - b.d) < 0.2 * a.d &&
          distance(a, b) < 0.26 * a.d,
      )
      if (!support && a.rank !== 50) a.cost += 0.017
    }
  all.sort((a, b) => a.cost - b.cost)
  const found: Corner[] = []
  const close = (a: Corner, b: Corner) => distance(a, b) < 0.45 * Math.min(a.d, b.d)
  for (const a of all) {
    if (
      !found.some(
        (b) =>
          close(a, b) ||
          distance(a, b.icon) < b.d * 0.44 ||
          distance(a.icon, b) < b.d * 0.44 ||
          distance(a.icon, b.icon) < b.d * 0.44,
      )
    )
      found.push(a)
  }
  // Some editions print ranks in all four corners. Identify those hands
  // from a same-direction pair across one short edge and a third index.
  const four = found.some((a) =>
    found.some((b) => {
      if (a === b || a.rank !== b.rank || a.dx * b.dx + a.dy * b.dy < 0.96) return false
      const d = (a.d + b.d) / 2,
        span = distance(a, b) / d
      if (span < 4 || span > 6.65 || Math.abs((b.x - a.x) * a.dx + (b.y - a.y) * a.dy) > d) return false
      return found.some(
        (c) =>
          c.rank === a.rank &&
          a.dx * c.dx + a.dy * c.dy < -0.94 &&
          distance(a, c) / d > 5 &&
          distance(a, c) / d < 11,
      )
    }),
  )
  const used = new Set<Corner>()
  // Corroborate ambiguous readings across ink thresholds. In a pair
  // both ends of the same card vote, even when one is less sharp.
  function resolve(a: Corner, b?: Corner) {
    const votes = new Map<number, number>()
    for (const c of all) {
      if (!(close(a, c) && c.cost <= a.cost + 0.085) && !(b && close(b, c) && c.cost <= b.cost + 0.085))
        continue
      const weight = Math.exp(-12 * c.cost) * (1 + Math.min(0.1, c.gap) * 3)
      votes.set(c.rank, (votes.get(c.rank) || 0) + weight)
    }
    return [...votes].sort((x, y) => y[1] - x[1])[0]?.[0] || a.rank
  }
  const cards: Card[] = []
  // Look for the same rank on the opposite diagonal. Use the average
  // direction of the two indices to tolerate slight perspective distortion.
  for (const a of found) {
    if (used.has(a)) continue
    let b: Corner | undefined,
      best = Infinity
    for (const other of found) {
      const dot = a.dx * other.dx + a.dy * other.dy
      if (used.has(other) || dot > -0.875 || other.d / a.d < 0.54 || other.d / a.d > 1.85) continue
      const vx = other.x - a.x,
        vy = other.y - a.y,
        d = (a.d + other.d) / 2
      const dx = (a.dx - other.dx) / 2,
        dy = (a.dy - other.dy) / 2
      const x = (vx * dy - vy * dx) / d,
        y = (vx * dx + vy * dy) / d
      if (y < 4.8 || y > 12.6 || x > (a.rank === 50 ? 11 : 9) || x < (four ? -3.1 : 2.38)) continue
      if (four && x < 2.38 && a.rank !== other.rank && a.suit !== other.suit) continue
      if (four && x >= 2.38 && a.rank !== other.rank) continue
      if (a.rank !== other.rank && (a.suit !== other.suit || dot > -0.97 || x > 6.6 || y > 9.8)) continue
      const colorDistance = Math.hypot(...a.blob.color.map((v, k) => v - other.blob.color[k]))
      const metric =
        other.cost +
        Math.min(0.28, 0.002 * colorDistance) +
        (four ? 0.07 * Math.abs(x) : 0.025 * Math.abs(x - 5)) +
        0.035 * Math.abs(y - 7.6) +
        (a.rank !== other.rank ? 0.25 : 0)
      if (metric < best) {
        b = other
        best = metric
      }
    }
    if (!b && four && found.some((p) => used.has(p) && p.d > 1.95 * a.d && p.rank !== 50)) continue
    if (
      !b &&
      !quick &&
      a.cost > 0.23 &&
      a.rank !== 50 &&
      !all.some((c) => c !== a && c.rank === a.rank && close(c, a))
    )
      continue
    if (!b && (a.cost > (a.gap > 0.09 ? 0.278 : 0.236) || (a.gap < 0.012 && a.cost > 0.16))) continue
    used.add(a)
    if (b) used.add(b)
    const ang = Math.atan2(-(a.dx - (b?.dx || 0)), a.dy - (b?.dy || 0))
    const angle = ang + (ang > Math.PI / 2 ? -Math.PI : ang < -Math.PI / 2 ? Math.PI : 0)
    const dx = -Math.sin(angle),
      dy = Math.cos(angle),
      d = b ? (a.d + b.d) / 2 : a.d
    const side = four && b && Math.abs((b.x - a.x) * dy - (b.y - a.y) * dx) < 2.38 * d
    if (side && b && a.rank !== 10) {
      for (const c of found) {
        if (c === a || c === b || a.rank !== c.rank) continue
        const q = c.dx * a.dx + c.dy * a.dy > 0 ? a : b
        const dist = distance(q, c) / d
        if (
          dist > 3.8 &&
          dist < (a.rank === 50 ? 10.5 : 6.58) &&
          Math.abs((c.x - q.x) * dx + (c.y - q.y) * dy) < 1.3 * d
        )
          used.add(c)
      }
    }
    const w = side ? d * 1.7 : b ? Math.abs((b.x - a.x) * dy - (b.y - a.y) * dx) + d * 1.65 : 1.54 * d
    const h = b ? Math.abs((b.x - a.x) * dx + (b.y - a.y) * dy) + d * 1.65 : 2.52 * d
    const x = b ? (a.x + b.x) / 2 : a.x + a.dx * d * 0.5
    const y = b ? (a.y + b.y) / 2 : a.y + a.dy * d * 0.5
    cards.push({
      x,
      y,
      angle,
      width: w,
      height: h,
      rank: resolve(a, b),
      suit: a.suit,
      uncertain: !b || b.rank !== a.rank || a.cost > 0.245,
    })
  }
  // Ignore extra printed indices on four-corner decks and patterns in
  // face illustrations once both ends of the surrounding card are known.
  const filtered = cards.filter(
    (c) =>
      !cards.some((p) => {
        if (c === p || p.uncertain) return false
        if (c.uncertain && distance(c, p) < p.width * 0.27) return true
        if (p.width < c.width * 1.65) return false
        const dx = c.x - p.x,
          dy = c.y - p.y,
          cos = Math.cos(p.angle),
          sin = Math.sin(p.angle)
        return (
          Math.abs(dx * cos + dy * sin) < p.width * 0.51 && Math.abs(dy * cos - dx * sin) < p.height * 0.51
        )
      }),
  )
  return { cards: filtered, warning: filtered.some((c) => c.uncertain || c.height < 205 || c.width < 48) }
}

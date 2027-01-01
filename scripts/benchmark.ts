import sharp from 'sharp'
import { table } from './table'
import { detect } from '../src/detect'
import { total } from '../src/cards'
const ranks = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 50]
export function scene(i: number) {
  const face = ['bold Georgia', 'bold Arial', 'Arial', 'Trebuchet MS', 'Times New Roman'][i % 5]
  const baseAngle = i * 2.39996
  const scale = [0.76, 0.66, 0.83, 0.59][i % 4]
  const bg = ['#3f5444', '#b89c78', '#46364e', '#ebebed', '#995933', '#35312d'][i % 6]
  const specs = Array.from({ length: 6 }, (_, j) => ({
    rank: ranks[(i * 7 + j * 5) % 12],
    suit: (i * 3 + j) % 5,
    angle: baseAngle + j * 0.73,
    x: 235 + (j % 3) * 480,
    y: 235 + Math.floor(j / 3) * 480,
    scale,
    face,
  }))
  const canvas = table(specs, 1440, 960, bg)
  return { canvas, specs }
}
export async function trial(i: number) {
  const { canvas, specs } = scene(i)
  const img = sharp(canvas.data(), {
    raw: { width: canvas.width, height: canvas.height, channels: 4 },
  }).resize([1440, 1152, 960][i % 3])
  const jpeg = await img
    .modulate({ brightness: [0.68, 0.86, 1, 1.1][i % 4] })
    .blur([0.36, 0.55, 0.74][Math.floor(i / 4) % 3])
    .jpeg({ quality: 76 + (i % 20) })
    .toBuffer()

  const {
    data,
    info: { width, height },
  } = await sharp(jpeg).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { cards, warning } = detect({ data, width, height })
  const got = cards.map((c) => c.rank),
    expected = specs.map((s) => s.rank)
  const missing = expected.slice()
  const extra = got.filter((n) => {
    const index = missing.indexOf(n)
    if (index < 0) return true
    missing.splice(index, 1)
    return false
  })
  return {
    missing,
    extra,
    matched: !missing.length && !extra.length,
    exact: total(got) === total(expected),
    warning,
    count: expected.length,
  }
}
async function run() {
  const n = Number(process.argv[2] || 60)
  let exact = 0,
    matched = 0,
    review = 0,
    missed = 0,
    extras = 0,
    count = 0
  for (let i = Number(process.argv[3] || 0); i < Number(process.argv[3] || 0) + n; i++) {
    const result = await trial(i)
    exact += +result.exact
    matched += +result.matched
    review += +result.warning
    missed += result.missing.length
    extras += result.extra.length
    count += result.count
    if (!result.matched && process.env.DETAIL)
      console.log(i, 'missing', result.missing, 'extra', result.extra)
  }
  console.log({ scenes: n, exact, matched, review, count, missed, extras })
}
if (process.argv[1]?.endsWith('benchmark.ts')) void run()

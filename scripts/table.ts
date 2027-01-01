import { createCanvas, Path2D, type SKRSContext2D } from '@napi-rs/canvas'
import { label } from '../src/cards'
export const colors = ['#c92d4f', '#23304a', '#147b64', '#1c6db8', '#cf870b']
export const paths = [
  'M0 45C-12 22 -49 8 -49 -18C-49 -50 -10 -55 0 -29C10 -55 49 -50 49 -18C49 8 12 22 0 45Z',
  'M0 -50C-14 -28 -47 -9 -47 12C-47 37 -17 44 -5 23Q-6 39 -21 47H21Q6 39 5 23C17 44 47 37 47 12C47 -9 14 -28 0 -50Z',
  'M-20 48Q-3 40 -5 23C-36 64 -71 -5 -24 -7L-12 -5C-62 -62 62 -62 12 -5L24 -7C71 -5 36 64 5 23Q3 40 20 48Z',
  'M0 -50L43 0L0 50L-43 0Z',
  'M0 -50L14 -16L52 -14L23 10L32 47L0 26L-32 47L-23 10L-52 -14L-14 -16Z',
].map((p) => new Path2D(p))
function suit(ctx: SKRSContext2D, s: number, x: number, y: number, width: number, flip = false) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(width / 100, ((flip ? -1 : 1) * width) / 100)
  ctx.fillStyle = colors[s]
  ctx.fill(paths[s])
  ctx.restore()
}
export interface Spec {
  rank: number
  suit: number
  x: number
  y: number
  angle: number
  scale?: number
  face?: string
  shadow?: boolean
}
function card(
  ctx: SKRSContext2D,
  { x, y, angle, rank, suit: s, scale = 1, face = 'bold Georgia', shadow = true }: Spec,
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(scale, scale)
  ctx.beginPath()
  ctx.roundRect(-148, -208, 296, 416, 18)
  ctx.fillStyle = '#cbbfb7'
  ctx.save()
  if (shadow) {
    ctx.shadowColor = '#0400199c'
    ctx.shadowBlur = 22 * scale
    ctx.shadowOffsetY = 14 * scale
    ctx.shadowOffsetX = 5 * scale
  }
  ctx.fill()
  ctx.restore()
  ctx.translate(0, -4)
  ctx.beginPath()
  ctx.roundRect(-148, -208, 296, 416, 18)
  const grad = ctx.createLinearGradient(-148, -208, 148, 208)
  grad.addColorStop(0, '#ffffff')
  grad.addColorStop(1, '#fff9ec')
  ctx.fillStyle = grad
  ctx.fill()
  ctx.strokeStyle = '#d8cda3'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.roundRect(-87, -158, 174, 316, 8)
  ctx.stroke()
  ctx.textAlign = 'center'
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = colors[s]
    if (rank === 50) {
      ctx.font = 'bold 28px Arial'
      for (const [j, c] of [...'JOKER'].entries()) ctx.fillText(c, -116, -165 + j * 27)
    } else {
      ctx.font = face.replace(/^(bold )?(.+)$/, '$1 52px "$2"')
      ctx.fillText(label(rank), rank === 10 ? -104 : -116, -149, rank === 10 ? 48 : 40)
      suit(ctx, s, -116, -114, 41)
    }
    ctx.rotate(Math.PI)
  }
  if (rank <= 10) {
    const n = rank >= 8 ? 4 : rank >= 6 ? 3 : rank >= 4 ? 2 : 0
    if (n)
      for (let i = 0; i < n; i++)
        for (const xx of [-45, 45]) suit(ctx, s, xx, -116 + (i * 232) / (n - 1), 63, i >= n / 2)
    if (rank === 2 || rank === 3) for (const yy of [-108, 108]) suit(ctx, s, 0, yy, 74, yy > 0)
    if (rank === 7 || rank === 10) suit(ctx, s, 0, -67, 56)
    if (rank === 10) suit(ctx, s, 0, 67, 56, true)
    if ([1, 3, 5, 9].includes(rank)) suit(ctx, s, 0, 0, rank === 1 ? 112 : 63)
  } else {
    const gold = '#ecb443',
      purple = '#453467'
    ctx.fillStyle = purple
    ctx.beginPath()
    ctx.roundRect(-81, -152, 162, 304, 6)
    ctx.fill()
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = gold
      ctx.fill(new Path2D('M-48 -80L-60 -127L-26 -108L0 -139L26 -108L60 -127L48 -80Z M-47 -74H47V-67H-47Z'))
      ctx.fillStyle = colors[s]
      ctx.fill(new Path2D('M0 -119L10 -106L0 -93L-10 -106Z'))
      for (const x of [-62, 62]) {
        ctx.fillStyle = gold
        ctx.fill(new Path2D('M' + x + ' -69l5 16l-5 16l-5 -16Z'))
      }
      ctx.rotate(Math.PI)
    }
    ctx.fillStyle = '#fff9ed'
    ctx.beginPath()
    ctx.arc(0, 0, 53, 0, 2 * Math.PI)
    ctx.fill()
    ctx.strokeStyle = gold
    ctx.lineWidth = 4
    ctx.stroke()
    suit(ctx, s, 0, 0, 72)
  }
  ctx.restore()
}
export function table(cards: Spec[], width = 1600, height = 1200, background?: string) {
  const canvas = createCanvas(width, height),
    ctx = canvas.getContext('2d')
  const grad = ctx.createRadialGradient(
    width * 0.38,
    height * 0.36,
    0,
    width * 0.38,
    height * 0.36,
    width * 0.72,
  )
  grad.addColorStop(0, '#3c8175')
  grad.addColorStop(1, '#10433f')
  ctx.fillStyle = background || grad
  ctx.fillRect(0, 0, width, height)
  const grain = ctx.getImageData(0, 0, width, height)
  let seed = 17
  for (let i = 0; i < grain.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    const n = (seed / 2147483648) * 12
    for (let j = 0; j < 3; j++) grain.data[i + j] += n
  }
  ctx.putImageData(grain, 0, 0)
  for (const c of cards) card(ctx, c)
  return canvas
}
export const demo: Spec[] = [
  { scale: 0.93, x: 355, y: 442, angle: -0.116, rank: 8, suit: 0 },
  { scale: 0.93, x: 795, y: 432, angle: 0.048, rank: 11, suit: 1 },
  { scale: 0.93, x: 1238, y: 435, angle: 0.136, rank: 3, suit: 4 },
  { scale: 0.93, x: 362, y: 927, angle: 0.074, rank: 13, suit: 3 },
  { scale: 0.93, x: 794, y: 916, angle: -0.082, rank: 10, suit: 2 },
  { scale: 0.93, x: 1234, y: 923, angle: 0.059, rank: 12, suit: 0 },
]

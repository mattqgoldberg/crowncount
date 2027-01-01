import assert from 'node:assert/strict'
import test from 'node:test'
import { table, demo, type Spec } from '../scripts/table'
import { detect } from '../src/detect'
import { points, total, ranks } from '../src/cards'

function scan(specs: Spec[], w: number, h: number, quick = false) {
  const canvas = table(specs, w, h)
  return detect({ width: w, height: h, data: canvas.data() }, quick)
}
const sorted = (n: number[]) => n.slice().sort((a, b) => a - b)
test('normal values, face cards, jokers, optional round wild and duplicate copies', () => {
  assert.equal(total([3, 6, 10, 11, 12, 13]), 55)
  assert.equal(total([11, 11, 12, 13, 50], 11), 115)
  assert.equal(points(50, 50), 50)
  assert.equal(total([]), 0)
})
test('detects the sample in live mode and photo mode', () => {
  for (const quick of [true, false]) {
    const scanResult = scan(demo, 1600, 1200, quick)
    assert.deepEqual(sorted(scanResult.cards.map((c) => c.rank)), [3, 8, 10, 11, 12, 13])
    if (!quick) assert.equal(scanResult.warning, false)
  }
})
test('recognizes the full rank range, including rotated cards', () => {
  for (let i = 0; i < ranks.length; i += 4) {
    const hand = ranks.slice(i, i + 4)
    const specs = hand.map((rank, j) => ({
      rank,
      suit: (i + j) % 5,
      angle: (i + j) * 1.38,
      x: 240 + (j % 2) * 490,
      y: 240 + Math.floor(j / 2) * 490,
      scale: 0.81,
    }))
    assert.deepEqual(sorted(scan(specs, 980, 980).cards.map((c) => c.rank)), sorted(hand))
  }
})
test('keeps separate copies with the same rank and suit', () => {
  const cards = Array.from({ length: 4 }, (_, j) => ({
    rank: 9,
    suit: 2,
    x: 200 + 360 * j,
    y: 250,
    angle: 0,
  }))
  assert.deepEqual(
    scan(cards, 1480, 500).cards.map((c) => c.rank),
    [9, 9, 9, 9],
  )
})
test('blank table, solid white frame and all black return no readings', () => {
  assert.equal(scan([], 640, 480).cards.length, 0)
  for (const v of [0, 255])
    assert.equal(
      detect({ width: 640, height: 480, data: new Uint8Array(640 * 480 * 4).fill(v) }).cards.length,
      0,
    )
})
test('one visible corner counts once and triggers review', () => {
  const hand = scan([{ x: 213, y: 240, angle: 0, suit: 0, rank: 7 }], 400, 275)
  assert.deepEqual(
    hand.cards.map((c) => c.rank),
    [7],
  )
  assert.ok(hand.warning)
})

test('color segmentation works when frame dimensions come from browser getters', () => {
  // Render an older multicolored index on its own.
  const canvas = table([], 490, 460, '#fcfcfc')
  const context = canvas.getContext('2d')
  context.font = 'bold 24px Arial'
  context.textAlign = 'center'
  for (const [index, letter] of [...'JOKER'].entries()) {
    context.fillStyle = ['#138753', '#bb3240', '#215fac', '#d79624', '#24212a'][index]
    context.fillText(letter, 130, 84 + index * 26)
  }
  const frame = Object.create({ width: 490, height: 460 })
  frame.data = canvas.data()
  assert.deepEqual(
    detect(frame).cards.map((c) => c.rank),
    [50],
  )
})

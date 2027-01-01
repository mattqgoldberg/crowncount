import { createCanvas, Path2D } from '@napi-rs/canvas'
import { writeFileSync } from 'node:fs'
import { label } from '../src/cards'

const canvas = createCanvas(160, 160)
const ctx = canvas.getContext('2d')
const templates: [string, string][] = []
function save(id: string) {
  const pixels = ctx.getImageData(0, 0, 160, 160).data
  let x0 = 160,
    y0 = 160,
    x1 = 0,
    y1 = 0
  for (let i = 0; i < pixels.length; i += 4)
    if (pixels[i + 3] > 128) {
      const x = (i / 4) % 160,
        y = Math.floor(i / 640)
      x0 = Math.min(x, x0)
      y0 = Math.min(y, y0)
      x1 = Math.max(x, x1)
      y1 = Math.max(y, y1)
    }
  const mini = createCanvas(12, 16)
  mini.getContext('2d').imageSmoothingQuality = 'high'
  mini.getContext('2d').drawImage(canvas, x0, y0, x1 - x0 + 1, y1 - y0 + 1, 0, 0, 12, 16)
  const bits = mini.getContext('2d').getImageData(0, 0, 12, 16).data
  templates.push([
    id,
    Array.from(bits)
      .filter((_, i) => i % 4 === 3)
      .map((b) => Math.round(b / 17).toString(16))
      .join(''),
  ])
  ctx.clearRect(0, 0, 160, 160)
}
for (const font of ['bold Arial', 'Arial', 'bold Georgia', 'Times New Roman', 'Trebuchet MS']) {
  ctx.font = font.replace(/^(bold )?(.+)$/, '$1 118px "$2"')
  ctx.textAlign = 'center'
  for (let rank = 1; rank <= 13; rank++) {
    ctx.fillText(rank === 10 ? '0' : label(rank), 80, 120)
    save(String(rank))
  }
  for (const [symbol, key] of Object.entries({ '♥': 'heart', '♠': 'spade', '♦': 'diamond', '♣': 'club' })) {
    ctx.fillText(symbol, 80, 120)
    save(key)
  }
}
// Stroke skeletons for geometric, open and angular type.
const shapes: Record<string, string[]> = {
  '3': [
    'M25 18H87L52 60C103 51 112 118 65 129Q35 135 15 109',
    'M19 44Q30 8 66 16C106 26 89 71 52 68C105 55 116 136 55 130Q27 129 17 106',
  ],
  '4': ['M20 18V76H109M86 14V134', 'M85 136V18L12 96H110'],
  '5': ['M97 20H35L30 66C115 50 112 127 60 130Q39 132 14 116'],
  '6': [
    'M96 45Q48 -14 20 38V102C24 146 107 142 98 96C90 60 39 59 20 97',
    'M87 11L27 76C-15 140 104 149 99 94C94 44 44 57 25 78',
  ],
  '7': ['M17 19H98L48 137'],
  '8': ['M54 65C-44 4 145 -7 81 56L37 78C-48 143 154 150 83 82Z'],
  '9': [
    'M20 98Q68 157 96 105V41C92 -3 9 1 18 47C26 83 77 84 96 46',
    'M27 136L88 68C134 0 8 -1 14 56C21 101 70 89 90 64',
    'M91 31Q42 -3 21 40C-1 93 75 89 89 31V89Q82 145 21 112',
  ],
  '10': ['M42 15H80L99 32V115L80 133H38L18 115V33Z'],
  '11': ['M48 18H94V95C95 147 30 136 15 109'],
  '12': ['M100 136L64 96M104 73C104 -4 13 -4 13 73C13 150 104 150 104 73Z'],
  '13': ['M20 14V135M101 15L20 74L105 133'],
}
for (const [rank, paths] of Object.entries(shapes)) {
  for (const path of paths)
    for (const w of [17, 25]) {
      ctx.lineWidth = w
      ctx.lineJoin = 'round'
      ctx.stroke(new Path2D(path))
      save(rank)
    }
}
const suits: Record<string, string[]> = {
  diamond: ['M70 8L132 70L70 137L8 70Z', 'M70 8Q101 56 132 70Q96 96 70 137Q42 91 8 70Q42 40 70 8'],
  heart: ['M70 135L14 65C-14 14 50 -6 70 30C90 -6 154 14 126 65Z'],
  club: [
    'M70 137H44Q63 126 64 101C26 154 -21 82 28 66Q45 61 56 72C-16 -9 156 -13 84 72Q95 61 112 66C161 82 114 154 76 101Q77 126 96 137Z',
  ],
  spade: [
    'M70 3L126 73C151 120 95 138 76 103Q77 121 98 137H42Q63 121 64 103C45 138 -11 120 14 73Z',
    'M70 3L126 73C150 123 86 139 70 107C54 139 -10 123 14 73Z',
  ],
  star: ['M70 5L86 53H137L96 84L112 132L70 102L28 132L44 84L3 53H54Z'],
}
for (const [key, paths] of Object.entries(suits))
  for (const path of paths) {
    ctx.fill(new Path2D(path))
    save(key)
  }
writeFileSync('src/templates.json', JSON.stringify(templates) + '\n')

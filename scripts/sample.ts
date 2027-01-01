import { writeFileSync } from 'node:fs'
import { demo, table } from './table'
writeFileSync('assets/sample.webp', table(demo).toBuffer('image/webp', 89))

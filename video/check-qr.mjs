import fs from 'node:fs'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'

const [file, expected] = process.argv.slice(2)
const png = PNG.sync.read(fs.readFileSync(file))
const qr = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)
if (qr?.data !== expected) {
  console.error(`QR check failed: expected ${expected}, got ${qr?.data ?? 'no QR'}`)
  process.exit(1)
}
console.log(`QR ok: ${qr.data}`)

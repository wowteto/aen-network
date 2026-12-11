const fs = require('fs')
const path = require('path')
const sharp = require('sharp')

const out = path.join(__dirname, '..', 'public', 'icons')
fs.mkdirSync(out, { recursive: true })

const svg = `
<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
  <rect width="512" height="512" rx="112" fill="#08090B"/>
  <circle cx="256" cy="248" r="168" fill="none" stroke="#34D399" stroke-opacity="0.16" stroke-width="10"/>
  <circle cx="256" cy="248" r="118" fill="none" stroke="#8C8577" stroke-opacity="0.22" stroke-width="2"/>
  <path d="M256 108 L378 402 H318 L256 238 L194 402 H134 Z" fill="#34D399"/>
  <circle cx="256" cy="238" r="13" fill="#F5F1E8"/>
  <circle cx="118" cy="248" r="10" fill="#8C8577"/>
  <circle cx="394" cy="248" r="10" fill="#8C8577"/>
  <circle cx="256" cy="86" r="10" fill="#F5F1E8"/>
</svg>`

const maskable = `
<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
  <rect width="512" height="512" fill="#08090B"/>
  <circle cx="256" cy="248" r="140" fill="none" stroke="#34D399" stroke-opacity="0.18" stroke-width="8"/>
  <path d="M256 148 L350 390 H302 L256 268 L210 390 H162 Z" fill="#34D399"/>
  <circle cx="256" cy="268" r="11" fill="#F5F1E8"/>
</svg>`

async function write(size, name, source = svg) {
  await sharp(Buffer.from(source)).resize(size, size).png().toFile(path.join(out, name))
  console.log(`icons/${name} ${size}x${size}`)
}

(async () => {
  await write(192, 'icon-192.png')
  await write(512, 'icon-512.png')
  await write(180, 'apple-touch-icon.png')
  await write(512, 'maskable-512.png', maskable)
})().catch((error) => {
  console.error(error)
  process.exit(1)
})

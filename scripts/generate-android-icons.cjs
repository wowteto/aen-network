const fs = require('fs')
const path = require('path')
const sharp = require('sharp')

const source = path.join(__dirname, '..', 'apps', 'web', 'public', 'icons', 'icon-512.png')
const out = path.join(__dirname, '..', 'apps', 'android', 'app', 'src', 'main', 'res')
const sizes = {
  'mipmap-mdpi': 48,
  'mipmap-hdpi': 72,
  'mipmap-xhdpi': 96,
  'mipmap-xxhdpi': 144,
  'mipmap-xxxhdpi': 192,
}
;(async () => {
for (const [dir, size] of Object.entries(sizes)) {
  const target = path.join(out, dir)
  fs.mkdirSync(target, { recursive: true })
  await sharp(source).resize(size, size).png().toFile(path.join(target, 'ic_launcher.png'))
  await sharp(source).resize(size, size).png().toFile(path.join(target, 'ic_launcher_round.png'))
  console.log(`${dir} ${size}`)
}
})()

// Draws the words on the gauge's own screens into gauge/code_text.h, compressed.
// Needs `npm install` in app/, and Playwright:  node firmware/tools/make_code_text.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { deflateRawSync } from 'node:zlib'
const { chromium } = createRequire(import.meta.url)('playwright')
const at = (p) => new URL(p, import.meta.url)
const font = readFileSync(at('../../app/node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2')).toString('base64')
const browser = await chromium.launch()
const page = await browser.newPage()
const TEXTS = {
  CODE_TEXT: ['To connect your phone,', 'type this in the app'],
  SETUP_TEXT: ['Open the app', 'to set me up'],
}
const made = []
for (const [name, lines] of Object.entries(TEXTS)) {
  const { w, h, bytes } = await page.evaluate(async ({ font, lines }) => {
    const face = new FontFace('T', `url(data:font/woff2;base64,${font})`)
    document.fonts.add(await face.load())
    const c = Object.assign(document.createElement('canvas'), { width: 300, height: 84 }), g = c.getContext('2d')
    g.font = '36px T'
    g.fillStyle = '#fff'
    g.textAlign = 'center'
    lines.forEach((t, i) => g.fillText(t, 150, 32 + 40 * i))
    const px = g.getImageData(0, 0, c.width, c.height).data, bytes = []
    for (let i = 0; i < c.width * c.height; i += 2) bytes.push(Math.round(px[i * 4 + 3] / 17) << 4 | Math.round(px[i * 4 + 7] / 17))
    return { w: c.width, h: c.height, bytes }
  }, { font, lines })
  const packed = deflateRawSync(Buffer.from(bytes), { level: 9 })
  console.log(name, packed.length, 'bytes')
  const rows = []
  for (let i = 0; i < packed.length; i += 24) rows.push([...packed.subarray(i, i + 24)].join(',') + ',')
  made.push(`// ${lines.join(' ')}\nstatic const uint8_t ${name}_DATA[] = {\n${rows.join('\n')}\n};\n` +
    `static const PackedText ${name} = {${made.length}, ${w}, ${h}, ${name}_DATA, sizeof ${name}_DATA};\n`)
}
await browser.close()
writeFileSync(at('../gauge/code_text.h'), `// Made by tools/make_code_text.mjs, so do not edit it here.
#pragma once
#include <stddef.h>
#include <stdint.h>

// 4 bits of opacity per pixel, packed with raw deflate.
struct PackedText {
  int index, w, h;
  const uint8_t *data;
  size_t size;
};
static const int TEXT_COUNT = ${made.length};

${made.join('\n')}`)

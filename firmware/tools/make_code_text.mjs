// Draws the words on the gauge's code screen into gauge/code_text.h.
// Needs `npm install` in app/, and Playwright:  node firmware/tools/make_code_text.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const at = (p) => new URL(p, import.meta.url)
const font = readFileSync(at('../../app/node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2')).toString('base64')
const browser = await chromium.launch()
const page = await browser.newPage()
const { w, h, rows } = await page.evaluate(async (font) => {
  const face = new FontFace('T', `url(data:font/woff2;base64,${font})`)
  document.fonts.add(await face.load())
  const c = Object.assign(document.createElement('canvas'), { width: 300, height: 84 }), g = c.getContext('2d')
  g.font = '36px T'
  g.fillStyle = '#fff'
  g.textAlign = 'center'
  g.fillText('To connect your phone,', 150, 32)
  g.fillText('type this in the app', 150, 72)
  const px = g.getImageData(0, 0, c.width, c.height).data, rows = []
  for (let y = 0; y < c.height; y++) {
    const row = []
    for (let x = 0; x < c.width; x += 2)
      row.push(Math.round(px[(y * c.width + x) * 4 + 3] / 17) << 4 | Math.round(px[(y * c.width + x + 1) * 4 + 3] / 17))
    rows.push(row.join(','))
  }
  return { w: c.width, h: c.height, rows }
}, font)
await browser.close()
writeFileSync(at('../gauge/code_text.h'), `// Made by tools/make_code_text.mjs, so do not edit it here. 4 bits of opacity per pixel.
#pragma once
#include <stdint.h>

static const int CODE_TEXT_W = ${w}, CODE_TEXT_H = ${h};
static const uint8_t CODE_TEXT[] = {\n${rows.join(',\n')}\n};\n`)

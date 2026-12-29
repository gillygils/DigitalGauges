// Packs gauge_tool.html into gauge/web_page.h, for the page the gauge serves over
// Wi-Fi. Run it after changing gauge_tool.html:  node firmware/tools/make_web_page.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const at = (p) => new URL(p, import.meta.url)
const bytes = gzipSync(readFileSync(at('gauge_tool.html')), { level: 9 })
const rows = []
for (let i = 0; i < bytes.length; i += 24) rows.push([...bytes.subarray(i, i + 24)].join(',') + ',')
writeFileSync(at('../gauge/web_page.h'),
  `// tools/gauge_tool.html, compressed. Made by tools/make_web_page.mjs, so do not edit it here.\n` +
  `#pragma once\n#include <stdint.h>\n\nstatic const uint8_t WEB_PAGE[] = {\n${rows.join('\n')}\n};\n`)
console.log(`${bytes.length} bytes`)

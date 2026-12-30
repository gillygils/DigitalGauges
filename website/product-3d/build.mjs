// Makes dist/index.html: one file with everything in it, so it can be opened or placed anywhere.
import { build } from 'esbuild'
import { gzipSync } from 'node:zlib'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const { outputFiles } = await build({ entryPoints: ['main.js'], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, legalComments: 'inline' })
const b64 = (path) => readFileSync(path).toString('base64')
const font = (name) => b64(`node_modules/@fontsource-variable/${name.toLowerCase()}/files/${name.toLowerCase()}-latin-wght-normal.woff2`)
const parts = {
  FONTS: ['Inter', 'Sora'].map((n) => `@font-face{font-family:${n};font-weight:400 700;src:url(data:font/woff2;base64,${font(n)}) format('woff2')}`).join(''),
  BOARD: gzipSync(readFileSync('board.bin'), { level: 9 }).toString('base64'),
  SCRIPT: outputFiles[0].text.replaceAll('</script', '<\\/script'),
}
const html = readFileSync('page.html', 'utf8').replace(/\/\*(FONTS|BOARD|SCRIPT)\*\//g, (_, k) => parts[k])
mkdirSync('dist', { recursive: true })
writeFileSync('dist/index.html', html)
console.log((html.length / 1e6).toFixed(1) + ' MB')

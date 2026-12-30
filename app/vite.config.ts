import { existsSync, readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** Puts the license of every font and library in the build, which they require. */
const licenses = (): Plugin => ({
  name: 'licenses',
  apply: 'build',
  generateBundle() {
    const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
    const names = [...Object.keys(JSON.parse(read('package.json')).dependencies), 'scheduler']
    const texts = names.map((name) => {
      // This package comes without its license file.
      const path = name === '@fontsource/dseg7' ? 'licenses/dseg7.txt' : `node_modules/${name}/LICENSE`
      if (!existsSync(new URL(path, import.meta.url))) this.error(`No license file for ${name}`)
      return `${name}\n\n${read(path).trim()}`
    })
    texts.push(`opendbc (places of readings in some cars' messages)\n\n${read('licenses/opendbc.txt').trim()}`)
    this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: texts.join(`\n\n${'='.repeat(72)}\n\n`) + '\n' })
  },
})

// The gauge's release notes come from ../firmware, which `npm run dev` must be allowed to read.
// Relative paths, so the build works in a subfolder of a website and inside a phone app wrapper.
export default defineConfig({ base: './', server: { fs: { allow: ['..'] } }, plugins: [react(), licenses()] })

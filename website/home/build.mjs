// Builds the pages' scripts. APP can point to another copy of the app folder, such as one on a branch with newer faces.
import { build } from 'esbuild'
import { resolve } from 'node:path'
const app = resolve(process.env.APP ?? '../../app')
await build({
  entryPoints: { page: 'main.js', 'faces-page': 'faces.js', 'how-page': 'how.js', 'waitlist-page': 'waitlist.js' }, bundle: true, format: 'esm', target: 'es2022', outdir: '.',
  plugins: [{ name: 'app', setup: (b) => b.onResolve({ filter: /^\.\.\/\.\.\/app\// }, (a) => ({ path: resolve(app, a.path.slice('../../app/'.length)) })) }],
})

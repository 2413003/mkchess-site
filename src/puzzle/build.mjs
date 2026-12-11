// Rebuilds assets/js/puzzle.js from puzzle-src.js.  Run: cd src/puzzle && npm install && npm run build
import { build } from 'esbuild'
import { fileURLToPath } from 'url'
const here = fileURLToPath(new URL('.', import.meta.url))
const r = await build({
  entryPoints: [here + 'puzzle-src.js'], bundle: true, format: 'iife', minify: true, target: ['es2018'],
  legalComments: 'inline', outfile: here + '../../assets/js/puzzle.js', metafile: true, logLevel: 'warning'
})
console.log('assets/js/puzzle.js:', Object.values(r.metafile.outputs)[0].bytes, 'bytes')

// Rebuilds assets/js/account.js.  Run: cd src/account && npm install && npm run build
// --test <file>  the same, but talking to the Firebase emulator on this computer.   --demo <file>  the preview, with no Firebase.
import { build } from 'esbuild'
import { fileURLToPath } from 'url'
const here = fileURLToPath(new URL('.', import.meta.url))
const [mode, to] = process.argv.slice(2)
const out = to || here + '../../assets/js/account.js'
const r = await build({
  entryPoints: [here + 'account-src.js'], bundle: true, format: 'iife', minify: true, target: ['es2020'], legalComments: 'none',
  alias: { backend: here + (mode === '--demo' ? 'demo.js' : 'firebase.js') }, define: { TESTING: String(mode === '--test') },
  outfile: out, metafile: true, logLevel: 'warning'
})
console.log(out + ':', Object.values(r.metafile.outputs)[0].bytes, 'bytes')

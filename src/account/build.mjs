// Rebuilds the account page's scripts.  Run: cd src/account && npm install && npm run build
//   assets/js/account.js            the page itself: small, draws at once
//   assets/js/account-firebase.js   signing in and saving: large, loaded behind it
// and puts in the first where to find the list of schools (assets/data/schools.json, made by tools/make-schools.mjs).
// It also puts each file's version on its address in account/index.html, so browsers fetch the new ones.
// --test <folder>  the same pair, talking to the Firebase emulator on this computer.   --demo <file>  the preview, in one file, with no Firebase.
import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const here = fileURLToPath(new URL('.', import.meta.url))
const [mode, to] = process.argv.slice(2)
const base = { bundle: true, minify: true, target: ['es2020'], legalComments: 'none', logLevel: 'warning', write: false }
const make = async (o) => (await build({ ...base, ...o })).outputFiles[0].text
const v = (text) => createHash('sha256').update(text).digest('hex').slice(0, 8)
const LIST = JSON.stringify('../assets/data/schools.json?v=' + v(readFileSync(here + '../../assets/data/schools.json')))   // from account/

if (mode === '--demo') writeFileSync(to, await make({ entryPoints: [here + 'account-src.js'], format: 'iife', alias: { backend: here + 'demo.js' }, define: { LIST } }))
else {
  const dir = to ? to + '/' : here + '../../assets/js/'; mkdirSync(dir, { recursive: true })
  const back = await make({ entryPoints: [here + 'firebase.js'], format: 'esm', define: { TESTING: String(mode === '--test') } })
  const page = await make({ entryPoints: [here + 'account-src.js'], format: 'esm', alias: { backend: here + 'later.js' }, external: ['./account-firebase.js*'], define: { LIST, BACK: JSON.stringify('./account-firebase.js?v=' + v(back)) } })
  writeFileSync(dir + 'account-firebase.js', back); writeFileSync(dir + 'account.js', page)
  if (!mode) {
    const f = here + '../../account/index.html', html = readFileSync(f, 'utf8')
    writeFileSync(f, html.replace(/account\.js\?v=\w+/g, 'account.js?v=' + v(page)).replace(/account-firebase\.js\?v=\w+/g, 'account-firebase.js?v=' + v(back)))
  }
  console.log('account.js', page.length, 'bytes; account-firebase.js', back.length, 'bytes')
}

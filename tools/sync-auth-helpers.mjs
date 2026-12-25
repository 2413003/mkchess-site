#!/usr/bin/env node
/*
  The sign-in helper pages, served from mkchess.co.uk itself so that Google's sign-in window says mkchess.co.uk.

    node tools/sync-auth-helpers.mjs            download the current helpers into __/auth
    node tools/sync-auth-helpers.mjs --check    say whether they are still the current ones (changes nothing)

  They are exact copies of Firebase's own files. Firebase asks sites that host them to refresh them now and
  then, for its fixes: run this every few months and publish what it changes. Don't edit or move them: the
  addresses (/__/auth/handler and so on) are fixed. The pages are saved as .html because GitHub Pages then
  serves them at the address without it.
*/
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
const root = new URL('../', import.meta.url), from = 'https://mkchess-co-uk.firebaseapp.com/__/auth/'
const files = { handler: 'handler.html', 'handler.js': 'handler.js', 'experiments.js': 'experiments.js', iframe: 'iframe.html', 'iframe.js': 'iframe.js', links: 'links.html', 'links.js': 'links.js' }
const check = process.argv.includes('--check'), changed = []
await mkdir(new URL('__/auth/', root), { recursive: true })
for (const [name, file] of Object.entries(files)) {
  const now = execFileSync('curl', ['-sSf', '-m', '30', from + name]), at = new URL('__/auth/' + file, root)
  const old = await readFile(at).catch(() => null)
  if (old && old.equals(now)) continue
  changed.push(file)
  if (!check) await writeFile(at, now)
}
console.log(changed.length ? (check ? 'Out of date: ' : 'Updated: ') + changed.join(', ') : 'The sign-in helpers are current.')
if (check && changed.length) process.exitCode = 1

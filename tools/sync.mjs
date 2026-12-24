// SWITCHED OFF (see README.md): the site now lives in this repo, so there is nothing to bring it in line with.
// It was the one command that rebuilt the fast page from the old Carrd site:
//   node sync.mjs            capture -> analyse -> plan -> encode -> build -> verify
//   node sync.mjs --quick    skip the browser analysis when only wording changed (falls back to the full run if it cannot)
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
import { TOOLS, CACHE, needsSource } from './lib/paths.mjs';
needsSource('sync.mjs');
const quick = process.argv.includes('--quick'); const noVerify = process.argv.includes('--no-verify');
const run = (script, args = []) => { console.log('\n== ' + script + ' ' + args.join(' ')); execFileSync(process.execPath, [path.join(TOOLS, script), ...args], { stdio: 'inherit' }); };
fs.mkdirSync(CACHE, { recursive: true });
run('1-capture.mjs');
const have = (f) => fs.existsSync(path.join(CACHE, f));
if (!(quick && have('measure.json') && have('css-analysis.json'))) run('2-analyse.mjs');
run('3-plan.mjs');
run('4-encode.mjs');
try { run('5-build.mjs'); } catch (e) { if (!quick) throw e; console.log('\nquick build not possible (the page structure changed) - running the full analysis'); run('2-analyse.mjs'); run('3-plan.mjs'); run('4-encode.mjs'); run('5-build.mjs'); }
if (!noVerify) { run('6-verify.mjs', ['390,1440']); run('7-behaviour.mjs'); }
console.log('\nDone. Review with `git status`, then commit and push to publish.');

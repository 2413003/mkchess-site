/*
  Puts runtime.js into the home page, as the first <script> in its <head>, after runtime.js has been changed.
      node tools/make-loader.mjs            writes it
      node tools/make-loader.mjs --check    says whether the page has the latest
  What the site builder filled in (the list of sections, the stylesheet, the main photo) is taken from the copy already there.
*/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { minify } from 'terser';

const HERE = path.dirname(fileURLToPath(import.meta.url)), PAGE = path.join(HERE, '..', 'index.html');
const page = fs.readFileSync(PAGE, 'utf8'), OPEN = '<script>!function(e,t){var a=e.mkFast', start = page.indexOf(OPEN) + 8, end = page.indexOf('</script>', start), old = page.slice(start, end);
if (start < 8) throw new Error('The home page has no loader to replace.');
const find = (re) => { const m = re.exec(old); if (!m) throw new Error('Could not find ' + re + ' in the loader on the page.'); return m[1]; };
const fill = {
  SECTIONS: find(/=(\["home",[^\]]*\])/), POINTS: find(/\],\w=(\{[^}]*\})/), CSS: find(/\.href=("assets\/c\/site\.[0-9a-f]+\.css")/), AVIF: find(/data:image\/avif;base64,([^"]+)"/),
  LCP: `[${find(/setAttribute\("imagesrcset",("(?:[^"\\]|\\.)*")\)/)},${find(/setAttribute\("imagesizes",("(?:[^"\\]|\\.)*")\)/)}]`, TP_DELAY: '4000',
};
const source = fs.readFileSync(path.join(HERE, 'runtime.js'), 'utf8').replace(/__([A-Z_]+)__/g, (all, k) => (k in fill ? fill[k] : all));
const made = (await minify(source, { compress: { passes: 2 }, mangle: true, ecma: 5, format: { comments: false } })).code;
if (made === old) console.log(`The home page has the latest loader (${(made.length / 1024).toFixed(1)} KB).`);
else if (process.argv.includes('--check')) { console.log('✗ The loader in the home page is not the one in runtime.js. Run: node tools/make-loader.mjs'); process.exit(1); }
else {
  if (!('<script>' + made).startsWith(OPEN)) throw new Error('The new loader starts differently, so this tool would not find it next time.');
  fs.writeFileSync(PAGE, page.slice(0, start) + made + page.slice(end)); console.log(`Wrote the loader into the home page (${(made.length / 1024).toFixed(1)} KB).`);
}

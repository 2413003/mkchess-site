// Where things live. Everything is relative to the repo so the pipeline runs anywhere.
import path from 'node:path'; import { fileURLToPath } from 'node:url';
export const TOOLS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ROOT = process.env.MK_OUT ? path.resolve(process.env.MK_OUT) : path.resolve(TOOLS, '..');   // the published site
export const CACHE = process.env.MK_CACHE ? path.resolve(process.env.MK_CACHE) : path.join(TOOLS, '.cache'); // scratch, not committed
export const LIVE = path.join(CACHE, 'live');                                                              // capture of the source site
// mkchess.co.uk has been served from this repo since 24 Dec 2026, so there is no source site left to copy.
// The copy steps stop unless a source address is given on purpose (MK_SITE): copying overwrites index.html.
export const SITE = process.env.MK_SITE ? process.env.MK_SITE.replace(/\/?$/, '/') : null;
export function needsSource(step) {
  if (SITE) return;
  console.error(step + ': switched off.\n\nmkchess.co.uk is served from this repo, so index.html is the page itself: edit it directly.\n'
    + 'This step copied the page from the old Carrd site and would overwrite every edit made here since. See tools/README.md.');
  process.exit(1);
}

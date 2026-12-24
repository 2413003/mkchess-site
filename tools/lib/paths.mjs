// Where things live. Everything is relative to the repo so the pipeline runs anywhere.
import path from 'node:path'; import { fileURLToPath } from 'node:url';
export const TOOLS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ROOT = process.env.MK_OUT ? path.resolve(process.env.MK_OUT) : path.resolve(TOOLS, '..');   // the published site
export const CACHE = process.env.MK_CACHE ? path.resolve(process.env.MK_CACHE) : path.join(TOOLS, '.cache'); // scratch, not committed
export const LIVE = path.join(CACHE, 'live');                                                              // capture of the source site
export const SITE = (process.env.MK_SITE || 'https://mkchess.co.uk/').replace(/\/?$/, '/');                // the site being mirrored

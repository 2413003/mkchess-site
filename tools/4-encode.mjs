// Step 4 — make the media files: AVIF photos at each planned width (+ one WebP fallback each), video posters,
// and the videos themselves. Skips anything already made from the same source, so re-runs are quick.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { LIVE, CACHE, ROOT } from './lib/paths.mjs';
sharp.concurrency(1); sharp.cache(false);
const plan = JSON.parse(fs.readFileSync(path.join(CACHE, 'plan.json'), 'utf8'));
const OUT = path.join(ROOT, 'assets/i'); fs.mkdirSync(OUT, { recursive: true });
const md5 = (f) => crypto.createHash('md5').update(fs.readFileSync(f)).digest('hex');
// remember which source each output was made from (so a photo replaced under the same name is re-made)
const stateFile = path.join(CACHE, 'encoded.json'); const state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : {};

// The smallest files are the ones drawn 1:1 on ordinary desktop screens, where compression shows most: they get the most quality.
// Larger files are shown on denser screens, where it is far less visible, so they can be squeezed a little more.
const qFor = (w) => (w <= 580 ? 70 : w <= 880 ? 62 : w <= 1320 ? 57 : 52);
export const fallbackWidth = (nat) => Math.min(800, nat[0]);
const jobs = [];
for (const [src, v] of Object.entries(plan.variants)) {
  const srcFile = path.join(LIVE, src); const png = /\.png$/i.test(src);
  for (const w of v.ws) jobs.push({ src: srcFile, out: `${v.name}-${w}.avif`, w, nat: v.nat, kind: 'avif', png });
  jobs.push({ src: srcFile, out: `${v.name}-${fallbackWidth(v.nat)}.webp`, w: fallbackWidth(v.nat), nat: v.nat, kind: 'webp' });
}
for (const v of Object.values(plan.posterPlan)) jobs.push({ src: path.join(LIVE, v.canon), out: `${v.name}-p.webp`, w: Math.min(v.nat[0], 1080), nat: v.nat, kind: 'webp', q: 78 });
const seen = new Set(); const hashes = {};
const todo = jobs.filter((j) => { if (seen.has(j.out)) return false; seen.add(j.out); hashes[j.src] = hashes[j.src] || md5(j.src); j.h = hashes[j.src]; return !(fs.existsSync(path.join(OUT, j.out)) && state[j.out] === j.h); });
console.log(`photos: ${seen.size} files planned, ${todo.length} to make`);
let done = 0; const t0 = Date.now();
async function run(j) {
  let img = sharp(j.src).rotate(); if (j.w < j.nat[0]) img = img.resize({ width: j.w, kernel: 'lanczos3' });
  const tmp = path.join(OUT, j.out + '.tmp');
  if (j.kind === 'avif') await img.avif({ quality: j.png ? 72 : qFor(j.w), effort: 3, chromaSubsampling: j.png ? '4:4:4' : '4:2:0' }).toFile(tmp);
  else await img.webp({ quality: j.q || 76, effort: 4, smartSubsample: true }).toFile(tmp);
  fs.renameSync(tmp, path.join(OUT, j.out)); state[j.out] = j.h;
  if (++done % 50 === 0) { console.log(`  ${done}/${todo.length}  ${((Date.now() - t0) / 1000) | 0}s`); fs.writeFileSync(stateFile, JSON.stringify(state)); }
}
let idx = 0; await Promise.all(Array.from({ length: 2 }, async () => { while (idx < todo.length) { const j = todo[idx++]; try { await run(j); } catch (e) { console.log('  FAILED', j.out, e.message); process.exitCode = 1; } } }));
// drop generated files the plan no longer uses
for (const f of fs.readdirSync(OUT)) if (/\.(avif|webp)$/.test(f) && !seen.has(f)) { fs.rmSync(path.join(OUT, f)); delete state[f]; }

// ---- videos: identical files stored once; the page only fetches them when someone presses play
const VDIR = path.join(LIVE, 'assets/videos'); const VOUT = path.join(ROOT, 'assets/v'); fs.mkdirSync(VOUT, { recursive: true });
const probe = (f) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', f]).toString());
const firstBoxes = (f) => { const fd = fs.openSync(f, 'r'); const out = []; let pos = 0; const size = fs.statSync(f).size; const b = Buffer.alloc(16); while (pos < size && out.length < 6) { fs.readSync(fd, b, 0, 16, pos); let n = b.readUInt32BE(0); const t = b.toString('latin1', 4, 8); if (n === 1) n = Number(b.readBigUInt64BE(8)); if (n === 0) n = size - pos; out.push(t); pos += n; } fs.closeSync(fd); return out; };
const vseen = {}; const videoMap = {};
for (const f of fs.existsSync(VDIR) ? fs.readdirSync(VDIR).filter((f) => /\.mp4$/.test(f)).sort() : []) {
  const src = path.join(VDIR, f); const h = md5(src); if (!vseen[h]) vseen[h] = f; const outName = vseen[h]; videoMap[f] = outName; if (vseen[h] !== f) continue;
  const out = path.join(VOUT, outName); if (fs.existsSync(out) && state['v:' + outName] === h) continue;
  const info = probe(src); const v = info.streams.find((s) => s.codec_type === 'video'); const mbps = +info.format.bit_rate / 1e6; const boxes = firstBoxes(src); const fast = boxes.indexOf('moov') > -1 && boxes.indexOf('moov') < boxes.indexOf('mdat');
  if (mbps > 8) {
    // far heavier than it needs to be: re-encode at the same size, same codec family and same colour format
    const hevc = v.codec_name === 'hevc'; const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-map', '0:v:0', '-map', '0:a:0?'];
    if (hevc) args.push('-c:v', 'libx265', '-preset', 'medium', '-crf', '24', '-pix_fmt', v.pix_fmt, '-x265-params', `colorprim=${v.color_primaries || 'bt709'}:transfer=${v.color_transfer || 'bt709'}:colormatrix=${v.color_space || 'bt709'}:range=limited:log-level=error`, '-tag:v', 'hvc1');
    else args.push('-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-pix_fmt', v.pix_fmt);
    if (v.color_primaries) args.push('-color_primaries', v.color_primaries); if (v.color_transfer) args.push('-color_trc', v.color_transfer); if (v.color_space) args.push('-colorspace', v.color_space);
    args.push('-c:a', 'copy', '-movflags', '+faststart', out + '.tmp.mp4');
    console.log(`  video ${f}: ${mbps.toFixed(1)} Mbit/s -> re-encoding (takes a few minutes)`); execFileSync('ffmpeg', args, { stdio: 'inherit' }); fs.renameSync(out + '.tmp.mp4', out);
  } else if (!fast) { execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-c', 'copy', '-movflags', '+faststart', out + '.tmp.mp4']); fs.renameSync(out + '.tmp.mp4', out); }
  else fs.copyFileSync(src, out);
  state['v:' + outName] = h;
}
fs.writeFileSync(path.join(CACHE, 'videos.json'), JSON.stringify(videoMap));
fs.writeFileSync(stateFile, JSON.stringify(state));
const total = fs.readdirSync(OUT).reduce((a, f) => a + fs.statSync(path.join(OUT, f)).size, 0);
console.log(`media ready: ${fs.readdirSync(OUT).length} photo files (${(total / 1e6).toFixed(0)} MB), ${Object.keys(vseen).length} videos`);

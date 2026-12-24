// Minimal static server with gzip (mimics GitHub Pages closely enough for testing). CLI: node lib/serve.mjs <dir> <port>
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8' };
export function serve(dir, port = 0) {
  const root = path.resolve(dir);
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); let f = path.join(root, p);
    if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('not found'); }
    const type = types[path.extname(f).toLowerCase()] || 'application/octet-stream'; const stat = fs.statSync(f);
    const h = { 'content-type': type, 'cache-control': 'max-age=600', 'accept-ranges': 'bytes' }; const range = req.headers.range;
    if (range) { const m = /bytes=(\d*)-(\d*)/.exec(range); const s = m[1] ? +m[1] : 0; let e = m[2] ? +m[2] : stat.size - 1; if (e >= stat.size) e = stat.size - 1; res.writeHead(206, { ...h, 'content-range': `bytes ${s}-${e}/${stat.size}`, 'content-length': e - s + 1 }); return fs.createReadStream(f, { start: s, end: e }).pipe(res); }
    if (/text|javascript|json|svg|xml/.test(type) && /gzip/.test(req.headers['accept-encoding'] || '')) { const buf = zlib.gzipSync(fs.readFileSync(f), { level: 6 }); res.writeHead(200, { ...h, 'content-encoding': 'gzip', 'content-length': buf.length, vary: 'Accept-Encoding' }); return res.end(buf); }
    res.writeHead(200, { ...h, 'content-length': stat.size }); fs.createReadStream(f).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() })));
}
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) { const s = await serve(process.argv[2] || '.', +(process.argv[3] || 8800)); console.log('serving', path.resolve(process.argv[2] || '.'), 'at', s.url); }

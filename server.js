import http from 'node:http';
import { readFile } from 'node:fs/promises';
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/mapper.js', ['mapper.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/assets/processing-high-five.svg', ['assets/processing-high-five.svg', 'image/svg+xml']],
  ['/assets/F-logo-h-b.svg', ['assets/F-logo-h-b.svg', 'image/svg+xml']],
  ['/assets/fonts/InterVariable.ttf', ['assets/fonts/InterVariable.ttf', 'font/ttf']],
  ['/assets/fonts/RethinkSans-SemiBold.ttf', ['assets/fonts/RethinkSans-SemiBold.ttf', 'font/ttf']],
]);
const server = http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'");
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
  if (path === '/health') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(req.method === 'HEAD' ? undefined : '{"status":"ok"}'); }
  const asset = assets.get(path);
  if (!asset) { res.writeHead(404); return res.end('Not found'); }
  try {
    const body = await readFile(new URL(`./public/${asset[0]}`, import.meta.url));
    res.writeHead(200, { 'Content-Type': asset[1], 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch { res.writeHead(500); res.end('Unable to load page'); }
});
server.listen(Number(process.env.PORT || 3000), '0.0.0.0', () => console.log(`Device Mapper: http://localhost:${server.address().port}`));

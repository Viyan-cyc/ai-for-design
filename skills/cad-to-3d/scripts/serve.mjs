// serve.mjs — zero-dependency static file server for local preview.
// Serves the current directory; handles ES modules with correct MIME.
// Usage: node scripts/serve.mjs [port]  (default 8123)

import http from 'http';
import fs from 'fs';
import path from 'path';

const port = parseInt(process.argv[2] || '8123', 10);
const root = process.cwd();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath === '/') urlPath = '/templates/index.html';
  const fp = path.join(root, urlPath.replace(/\.\.\//g, ''));
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404); res.end('404: ' + urlPath); return; }
    const ext = path.extname(fp);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(port, () => {
  console.log(`cad-to-3d preview: http://localhost:${port}/`);
  console.log(`  serving from: ${root}`);
});

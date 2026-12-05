// [v3.0.6.17-1] 本地部署: 把 dist 作为静态站点提供服务 (默认 http://localhost, 端口 80)
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';

const ROOT = process.cwd();
const DIST = join(ROOT, 'dist');
const PORT = Number(process.env['PORT'] ?? 80);
const HOST = process.env['HOST'] ?? '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
  '.dcm': 'application/dicom',
  '.map': 'application/json; charset=utf-8',
};

async function resolveFile(urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  const rel = normalize(decoded).replace(/^([/\\])+/, '');
  const candidate = join(DIST, rel || 'index.html');
  try {
    const info = await stat(candidate);
    if (info.isDirectory()) return join(candidate, 'index.html');
    return candidate;
  } catch {
    return null;
  }
}

const server = createServer(async (req, res) => {
  try {
    const file = (await resolveFile(req.url || '/')) ?? join(DIST, 'index.html');
    const body = await readFile(file);
    const ext = extname(file).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found — 请先运行 pnpm build');
  }
});

server.on('error', (err) => {
  console.error(`[serve-local] 无法监听 ${HOST}:${PORT}: ${err.message}`);
  process.exitCode = 1;
});

server.listen(PORT, HOST, () => {
  console.log(`[serve-local] G005 RIS 本地部署已启动: http://localhost${PORT === 80 ? '' : ':' + PORT}`);
  console.log(`[serve-local] 静态目录: ${DIST}`);
});

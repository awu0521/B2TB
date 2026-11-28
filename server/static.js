// Static file server for public/ (the frontend).
import fs from 'node:fs';
import path from 'node:path';
import { PUBLIC_DIR } from './config.js';

// The file types public/ contains, plus the audio formats a trip sound may come in.
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
};

// Everything comes from this server except the two Google Fonts; `data:` images are the
// favicon and the pixel frames in styles.css. No inline scripts or styles, and no other
// site may frame the UI (it can start agent runs: clickjacking).
const CSP = [
  "default-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com',
  "img-src 'self' data:",
  "frame-ancestors 'none'",
].join('; ');

/** Resolves a URL path to a file inside `root`, or null (traversal, dotfiles, missing). */
export function resolveStatic(pathname, root = PUBLIC_DIR) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0') || decoded.split('/').some((part) => part.startsWith('.'))) return null;
  let file = path.join(root, decoded);
  if (file !== root && !file.startsWith(root + path.sep)) return null;
  try {
    if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    // A symlink inside public/ must not lead outside it.
    const real = fs.realpathSync(file);
    const realRoot = fs.realpathSync(root);
    return real.startsWith(realRoot + path.sep) && fs.statSync(real).isFile() ? real : null;
  } catch {
    return null;
  }
}

export function serveStatic(req, res, pathname) {
  const file = resolveStatic(pathname);
  // A folder asked for without its trailing slash (/game) gets one, so the page's
  // relative links (game.css, game.js) resolve inside the folder.
  if (file && !pathname.endsWith('/') && path.basename(file) === 'index.html' && path.extname(pathname) === '') {
    res.writeHead(301, { Location: `${pathname}/` });
    res.end();
    return;
  }
  if (!file) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': fs.statSync(file).size,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': CSP,
  });
  if (req.method === 'HEAD') res.end();
  else fs.createReadStream(file).pipe(res);
}

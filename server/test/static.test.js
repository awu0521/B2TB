import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { resolveStatic } from '../static.js';

test('static files resolve only to real files inside the root', (t) => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bttb-static-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'public');
  fs.mkdirSync(path.join(root, 'js'), { recursive: true });
  fs.writeFileSync(path.join(root, 'index.html'), 'home');
  fs.writeFileSync(path.join(root, 'js', 'app.js'), 'code');
  fs.writeFileSync(path.join(root, '.env'), 'dotfile');
  fs.writeFileSync(path.join(dir, 'secret.txt'), 'outside');
  fs.symlinkSync(path.join(dir, 'secret.txt'), path.join(root, 'link.txt'));
  fs.symlinkSync(dir, path.join(root, 'up'));

  assert.equal(resolveStatic('/', root), path.join(root, 'index.html'));
  assert.equal(resolveStatic('/js/app.js', root), path.join(root, 'js', 'app.js'));

  const blocked = [
    '/../secret.txt',
    '/js/../../secret.txt',
    '/%2e%2e/secret.txt', // encoded dots
    '/%2e%2e%2fsecret.txt',
    '/..%5csecret.txt',
    '/.env',
    '/%2eenv',
    '/link.txt', // symlink to a file outside the root
    '/up/secret.txt', // symlinked directory leading outside
    '/js/app.js%00.html',
    '/%zz',
    '/missing.js',
  ];
  for (const pathname of blocked) assert.equal(resolveStatic(pathname, root), null, pathname);
});

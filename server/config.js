import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PUBLIC_DIR = path.join(ROOT, 'public');
export const WORKSPACE_DIR = path.join(ROOT, 'workspace');
export const DATA_DIR = path.join(ROOT, 'data');

// Loopback only: this server can drive an agent with file-write tools.
export const HOST = '127.0.0.1';
export const PORT = Number.parseInt(process.env.PORT, 10) || 1985;

export const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

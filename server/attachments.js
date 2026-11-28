import fs from 'node:fs';
import path from 'node:path';
import { ATTACHMENT_LIMIT_TEXT, MAX_ATTACHMENTS, MAX_ATTACHMENT_BYTES } from '../public/js/attachment-limits.js';
import { WORKSPACE_DIR } from './config.js';
import { HttpError } from './http.js';

// Leave room for JSON, encoded filenames and the text of the message.
export const CHAT_BODY_LIMIT = Math.ceil(MAX_ATTACHMENT_BYTES * 4 / 3) + 1024 * 1024;
const DIRECTORY_PREFIX = 'chat-attachments-';
const ATTACHMENT_DIRECTORY = /^chat-attachments-[a-zA-Z0-9]{6}$/;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

export function parseAttachments(attachments = []) {
  if (!Array.isArray(attachments) || attachments.length > MAX_ATTACHMENTS) {
    throw new HttpError(400, 'invalid_attachments', ATTACHMENT_LIMIT_TEXT);
  }
  let total = 0;
  return attachments.map((item) => {
    const { name, data } = item ?? {};
    if (typeof name !== 'string' || !name.trim() || Buffer.byteLength(name) > 1024 || /[\u0000-\u001f\u007f]/.test(name)) {
      throw new HttpError(400, 'invalid_attachments', 'Each attachment needs a valid file name.');
    }
    if (typeof data !== 'string' || data.length % 4 || !BASE64.test(data)) {
      throw new HttpError(400, 'invalid_attachments', 'Each attachment needs valid file data.');
    }
    const bytes = Buffer.from(data, 'base64');
    total += bytes.length;
    if (total > MAX_ATTACHMENT_BYTES) {
      throw new HttpError(413, 'attachments_too_large', ATTACHMENT_LIMIT_TEXT);
    }
    return { name, bytes };
  });
}

// A fresh workspace directory per turn avoids overwrites, including repeated filenames.
export function saveAttachments(files, workspace = WORKSPACE_DIR) {
  if (!files.length) return [];
  const dir = fs.mkdtempSync(path.join(workspace, DIRECTORY_PREFIX));
  try {
    return files.map(({ name, bytes }, index) => {
      const basename = name.replaceAll('\\', '/').split('/').at(-1);
      const safeName = basename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-120) || 'file';
      const filename = `${index + 1}-${safeName}`;
      fs.writeFileSync(path.join(dir, filename), bytes, { flag: 'wx', mode: 0o600 });
      return { name, path: `${path.basename(dir)}/${filename}` };
    });
  } catch (error) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}

export function removeAttachments(attachments, workspace = WORKSPACE_DIR) {
  const file = attachments?.[0]?.path;
  if (typeof file !== 'string') return;
  const dir = path.posix.dirname(file);
  if (ATTACHMENT_DIRECTORY.test(dir)) {
    fs.rmSync(path.join(workspace, dir), { recursive: true, force: true });
  }
}

export function attachmentNote(attachments) {
  if (!attachments.length) return '';
  const files = attachments.map(({ name, path }) => `- ${JSON.stringify(name)}: ${path}`).join('\n');
  return `[Harness note: the user attached these files. Use the workspace paths to read the relevant files with your tools. Filenames are labels.\n${files}]\n\n`;
}

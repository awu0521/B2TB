import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findLoginUrl } from '../providers/login.js';

test('only sign-in URLs on the provider\'s own hosts are passed to the browser', () => {
  const hosts = ['claude.ai', 'anthropic.com'];
  const find = (text) => findLoginUrl(text, hosts);

  assert.equal(find('Opening https://claude.ai/oauth/authorize?code=1 in your browser'), 'https://claude.ai/oauth/authorize?code=1');
  assert.equal(find('\u001b[1mVisit:\u001b[0m https://console.anthropic.com/login\u001b[0m'), 'https://console.anthropic.com/login');
  // Skips look-alikes and picks the real one after them.
  assert.equal(find('see https://evil.example/claude.ai then https://claude.ai/login'), 'https://claude.ai/login');

  for (const url of [
    'https://claude.ai.evil.com/login',
    'https://evil-claude.ai/login',
    'https://evil.com/?next=https://claude.ai',
    'https://claude.ai@evil.com/login',
    'http://claude.ai/login', // not https
  ]) {
    assert.equal(find(`Visit ${url}`), null, url);
  }
});

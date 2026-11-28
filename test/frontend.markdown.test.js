// The markdown renderer's output goes into innerHTML, so the tests that matter
// are the ones proving model/tool text can never become live markup.

import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown } from '../public/js/markdown.js';

// Every tag the renderer is allowed to emit. Anything else is an injection.
const ALLOWED_TAG = /^<\/?(p|br|strong|em|code|pre|ul|ol|li|h4|hr|a)(\s|>)/;

function assertOnlyOwnTags(html) {
  for (const tag of html.match(/<[^>]*>/g) ?? []) {
    assert.match(tag, ALLOWED_TAG, `unexpected tag ${tag} in ${html}`);
    assert.doesNotMatch(tag, /\son\w+=/i, `event handler in ${tag}`);
  }
}

test('HTML in plain text is escaped, not rendered', () => {
  const html = renderMarkdown('Hi <script>alert(1)</script> and <img src=x onerror=alert(1)> & "quotes"');
  assertOnlyOwnTags(html);
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(html.includes('&amp; &quot;quotes&quot;'));
});

test('HTML inside every markdown construct is escaped', () => {
  const evil = '<img src=x onerror=alert(1)>';
  const html = renderMarkdown([
    `# ${evil}`,
    `- ${evil}`,
    `1. ${evil}`,
    `**${evil}** and *${evil}* and \`${evil}\``,
    `[${evil}](https://example.com)`,
  ].join('\n\n'));
  assertOnlyOwnTags(html);
  assert.ok(!html.includes('<img'));
});

test('fenced code is escaped and keeps its text exactly, closed or still streaming', () => {
  const code = 'const html = `<b>Hi</b>`;\n</code></pre><script>alert(1)</script>';
  for (const source of [`\`\`\`js\n${code}\n\`\`\``, `\`\`\`js\n${code}`]) {
    const html = renderMarkdown(source);
    assertOnlyOwnTags(html);
    assert.equal(html.match(/<pre/g).length, 1);
    assert.ok(html.includes('&lt;/code&gt;&lt;/pre&gt;&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(html.includes('const html = `&lt;b&gt;Hi&lt;/b&gt;`;'), 'code is not reformatted as markdown');
  }
});

test('a hostile fence language cannot break out of the attribute', () => {
  const html = renderMarkdown('```"><script>alert(1)</script>\ncode\n```');
  assertOnlyOwnTags(html);
  assert.ok(!html.includes('<script'));
});

test('only http(s) and mailto links become clickable', () => {
  const unsafe = [
    '[click](javascript:alert(1))',
    '[click](JaVaScRiPt:alert(1))',
    '[click](data:text/html,<script>alert(1)</script>)',
    '[click](vbscript:msgbox(1))',
    '[click](//evil.example/path)',
  ];
  for (const source of unsafe) {
    const html = renderMarkdown(source);
    assert.ok(!html.includes('<a'), `${source} must stay plain text, got ${html}`);
    assertOnlyOwnTags(html);
  }

  const safe = renderMarkdown('[docs](https://example.com/a?b=1&c=2) or mail [me](mailto:a@example.com)');
  assert.ok(safe.includes('<a href="https://example.com/a?b=1&amp;c=2" target="_blank" rel="noopener noreferrer">docs</a>'));
  assert.ok(safe.includes('<a href="mailto:a@example.com" target="_blank" rel="noopener noreferrer">me</a>'));
});

test('a link to a local path shows only its label, never the path', () => {
  const path = '/Users/someone/project/workspace/mixtape.txt';
  for (const source of [`here is [mixtape.txt](${path}).`, `here is [\`mixtape.txt\`](${path}:3).`, 'here is [mixtape.txt](./mixtape.txt).']) {
    assert.equal(renderMarkdown(source), '<p>here is <code>mixtape.txt</code>.</p>');
  }
});

test('a link URL cannot smuggle in attributes', () => {
  for (const source of [
    '[x](https://example.com/"onmouseover="alert(1))',
    'see https://example.com/"onmouseover="alert(1) now',
    "[x](https://example.com/'onclick='alert(1))",
  ]) {
    const html = renderMarkdown(source);
    assertOnlyOwnTags(html);
    // A raw quote would end the href; escaped ones are inert.
    for (const tag of html.match(/<a [^>]*>/g) ?? []) {
      assert.equal(tag.match(/"/g).length, 6, `extra quote in ${tag}`);
      assert.ok(!tag.includes("'"), `raw apostrophe in ${tag}`);
    }
  }
});

test('renders the supported subset', () => {
  assert.equal(renderMarkdown('Hello **bold** and `code`'), '<p>Hello <strong>bold</strong> and <code>code</code></p>');
  assert.equal(renderMarkdown('- one\n- two'), '<ul><li>one</li><li>two</li></ul>');
  assert.equal(renderMarkdown('1. one\n2. two'), '<ol><li>one</li><li>two</li></ol>');
  assert.equal(renderMarkdown('line one\nline two\n\nnext'), '<p>line one<br>line two</p><p>next</p>');
  assert.equal(renderMarkdown('```py\nprint(1)\n```'), '<pre data-lang="py"><code>print(1)</code></pre>');
});

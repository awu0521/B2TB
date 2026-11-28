// Tiny markdown subset for bot replies: fenced code, inline code, bold, italic,
// links, simple lists, headings. DOM-free so it can be tested from Node.
//
// Safety model: every piece of input is HTML-escaped before any tag is added,
// so the only markup in the output is what this file writes itself.

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
}

// Only these schemes become clickable. A link to anything else (a local path, which is how
// Codex cites the files it touched, or javascript:, data:, …) is shown as its label alone.
const SAFE_URL = /^(https?:\/\/|mailto:)/i;

const link = (href, label) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;

// `raw` is unescaped text for a single block (it may contain newlines).
function renderInline(raw) {
  // Finished pieces (code spans, links) are swapped for NUL-delimited tokens so
  // later passes cannot rewrite their insides. NULs are stripped from the
  // input first, so a message cannot forge a token.
  const kept = [];
  const keep = (html) => `\u0000${kept.push(html) - 1}\u0000`;
  const restore = (s) => s.replace(/\u0000(\d+)\u0000/g, (_, i) => restore(kept[i]));

  let s = raw.replace(/\u0000/g, '');
  s = s.replace(/`([^`\n]+)`/g, (_, code) => keep(`<code>${escapeHtml(code)}</code>`));
  s = escapeHtml(s);
  s = s.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
    if (SAFE_URL.test(url)) return keep(link(url, label));
    return label.startsWith('\u0000') ? label : keep(`<code>${label}</code>`); // already a code span
  });
  // Bare URLs: stop at whitespace or an escaped quote/bracket, drop trailing punctuation.
  s = s.replace(/(^|[\s(])(https?:\/\/(?:(?!&(?:quot|#39|lt|gt);)\S)+)/g, (_, before, url) => {
    const trail = url.match(/[.,;:!?)\]]+$/)?.[0] ?? '';
    const clean = trail ? url.slice(0, -trail.length) : url;
    return before + keep(link(clean, clean)) + trail;
  });
  s = s.replace(/\*\*(?!\s)([^*\n]+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*(?![\s*])([^*\n]+?)(?<!\s)\*/g, '<em>$1</em>');
  return restore(s).replace(/\n/g, '<br>');
}

const FENCE_OPEN = /^\s*```\s*([\w+#.-]*)/;
const FENCE_CLOSE = /^\s*```\s*$/;
const LIST_ITEM = /^\s*([-*+]|\d+[.)])\s+(.*)$/;
const HEADING = /^#{1,6}\s+(.*)$/;
const RULE = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/;

export function renderMarkdown(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let para = [];   // lines of the paragraph being collected
  let list = null; // { tag: 'ul' | 'ol', start: number, items: string[] }

  const flush = () => {
    if (para.length) out.push(`<p>${renderInline(para.join('\n'))}</p>`);
    if (list) {
      const items = list.items.map((item) => `<li>${renderInline(item)}</li>`).join('');
      // Keep the model's numbering when a list resumes after a code block.
      const start = list.tag === 'ol' && list.start !== 1 ? ` start="${list.start}"` : '';
      out.push(`<${list.tag}${start}>${items}</${list.tag}>`);
    }
    para = [];
    list = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const fence = line.match(FENCE_OPEN);
    if (fence) {
      flush();
      const lang = fence[1];
      const code = [];
      // A fence that never closes (reply still streaming) runs to the end.
      for (i++; i < lines.length && !FENCE_CLOSE.test(lines[i]); i++) code.push(lines[i]);
      const attr = lang ? ` data-lang="${escapeHtml(lang)}"` : '';
      out.push(`<pre${attr}><code>${escapeHtml(code.join('\n'))}</code></pre>`);
      continue;
    }

    if (!line.trim()) { flush(); continue; }

    if (RULE.test(line)) { flush(); out.push('<hr>'); continue; }

    const heading = line.match(HEADING);
    if (heading) { flush(); out.push(`<h4>${renderInline(heading[1])}</h4>`); continue; }

    const item = line.match(LIST_ITEM);
    if (item) {
      const tag = /\d/.test(item[1]) ? 'ol' : 'ul';
      if (para.length || (list && list.tag !== tag)) flush();
      list ??= { tag, start: parseInt(item[1], 10) || 1, items: [] };
      list.items.push(item[2]);
      continue;
    }

    // An indented line right after a list item continues that item.
    if (list && /^\s+\S/.test(line)) {
      list.items[list.items.length - 1] += '\n' + line.trim();
      continue;
    }

    if (list) flush();
    para.push(line);
  }
  flush();
  return out.join('');
}

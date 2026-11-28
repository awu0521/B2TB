// Small DOM helpers shared by the views.

import { say } from './store.js';

export const $ = (selector) => document.querySelector(selector);

// Every per-era style in styles.css hangs off this one attribute. The page's fixed text
// (index.html marks it with data-say, or data-say-label for an aria-label) is put in the
// era's words.
export function setTheme(era) {
  const root = document.documentElement;
  root.dataset.era = era;
  root.lang = say('lang', era);
  for (const node of document.querySelectorAll('[data-say]')) node.textContent = say(node.dataset.say, era);
  for (const node of document.querySelectorAll('[data-say-label]')) node.ariaLabel = say(node.dataset.sayLabel, era);
}

// h('button', { class: 'btn', onclick: fn }, 'Label', childNode, …)
// Strings become text nodes, so nothing passed here is ever parsed as HTML.
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((child) => child != null && child !== false));
  return node;
}

// An era's mascot art, or the pixel robot while the eras have not loaded (server unreachable).
export function mascot(era) {
  return era?.mascot ? h('img', { class: 'mascot', src: `assets/${era.mascot}`, alt: '' }) : icon('bot');
}

const SVG_NS = 'http://www.w3.org/2000/svg';

// One of the <symbol> pixel icons defined in index.html.
export function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

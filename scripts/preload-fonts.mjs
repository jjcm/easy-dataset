#!/usr/bin/env node
/**
 * Inject <link rel="preload"> tags for the webfonts the entry page paints
 * with into prerendered HTML.
 *
 * The fonts are declared inside the stylesheet, so the browser only
 * discovers them after the render-blocking CSS round trip completes.
 * Preloading them from the document head lets the font fetches start with
 * the document and finish sooner, which pulls in the text repaint that the
 * largest contentful paint waits on.
 *
 * Runs after `next build` (see package.json).
 */
import { promises as fs } from 'node:fs';
import { join } from 'node:path';

const CSS_DIR = join(process.cwd(), '.next', 'static', 'css');
const APP_DIR = join(process.cwd(), '.next', 'server', 'app');
// The weights the entry page actually paints (body text, headings, nav).
const FONT_RE = /url\((\/_next\/static\/media\/inter-latin-(?:400|500|600|700)-normal\.[^)]+\.woff2)\)/g;

async function* walk(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else yield path;
  }
}

const fonts = new Set();
for await (const cssPath of walk(CSS_DIR)) {
  if (!cssPath.endsWith('.css')) continue;
  const css = await fs.readFile(cssPath, 'utf8');
  for (const match of css.matchAll(FONT_RE)) fonts.add(match[1]);
}

if (fonts.size === 0) {
  console.log('preload-fonts: no entry fonts found, nothing to do');
  process.exit(0);
}

const tags = [...fonts]
  .sort()
  .map(href => `<link rel="preload" href="${href}" as="font" type="font/woff2" crossorigin="anonymous"/>`)
  .join('');

let patched = 0;
for await (const htmlPath of walk(APP_DIR)) {
  if (!htmlPath.endsWith('.html')) continue;
  const html = await fs.readFile(htmlPath, 'utf8');
  if (html.includes('as="font"')) continue;
  const next = html.replace(/<head>/, `<head>${tags}`);
  if (next !== html) {
    await fs.writeFile(htmlPath, next);
    patched += 1;
  }
}
console.log(`preload-fonts: ${fonts.size} fonts preloaded in ${patched} HTML files`);

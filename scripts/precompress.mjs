#!/usr/bin/env node
/**
 * Precompress static build assets with Brotli (max quality) and Gzip (level 9),
 * writing .br / .gz siblings next to each file. The production server
 * (server.js) serves these precompressed siblings so clients get smaller
 * transfers than runtime gzip, with zero per-request CPU cost.
 *
 * Runs after `next build`. Only text-based assets are compressed; already
 * compressed formats (woff2, png, ...) are skipped.
 */
import { promises as fs } from 'node:fs';
import { join, extname } from 'node:path';
import { brotliCompress, gzip, constants } from 'node:zlib';
import { promisify } from 'node:util';

const brotliAsync = promisify(brotliCompress);
const gzipAsync = promisify(gzip);

const ROOT = join(process.cwd(), '.next', 'static');
const COMPRESSIBLE = new Set(['.js', '.css', '.svg', '.json', '.txt', '.map', '.html']);
const MIN_SIZE = 1024; // tiny files gain nothing

async function* walk(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else yield path;
  }
}

let files = 0;
let rawBytes = 0;
let brBytes = 0;

try {
  await fs.access(ROOT);
} catch {
  console.error(`precompress: ${ROOT} not found — run next build first`);
  process.exit(1);
}

const jobs = [];
for await (const path of walk(ROOT)) {
  const ext = extname(path);
  if (!COMPRESSIBLE.has(ext)) continue;
  jobs.push(
    (async () => {
      const raw = await fs.readFile(path);
      if (raw.length < MIN_SIZE) return;
      const [br, gz] = await Promise.all([
        brotliAsync(raw, {
          params: {
            [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
            [constants.BROTLI_PARAM_SIZE_HINT]: raw.length
          }
        }),
        gzipAsync(raw, { level: constants.Z_BEST_COMPRESSION })
      ]);
      await Promise.all([fs.writeFile(`${path}.br`, br), fs.writeFile(`${path}.gz`, gz)]);
      files += 1;
      rawBytes += raw.length;
      brBytes += br.length;
    })()
  );
}
await Promise.all(jobs);
console.log(
  `precompress: ${files} files, ${(rawBytes / 1024).toFixed(0)}KB raw -> ${(brBytes / 1024).toFixed(0)}KB brotli`
);

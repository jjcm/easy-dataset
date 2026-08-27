/**
 * Production server: Next.js request handling plus precompressed static
 * asset serving.
 *
 * `next start` gzips static chunks on the fly at a moderate compression
 * level. This server instead serves the Brotli / Gzip siblings that
 * `scripts/precompress.mjs` writes at build time (max compression, zero
 * per-request CPU), falling back to Next's own handler for everything else.
 */
const { createServer } = require('http');
const { createHash } = require('crypto');
const { stat, readFile } = require('fs/promises');
const { createReadStream } = require('fs');
const { join, normalize, extname } = require('path');
const { brotliCompressSync, gzipSync, constants: zlibConstants } = require('zlib');
const next = require('next');

const port = parseInt(process.env.PORT, 10) || 1717;
const hostname = process.env.HOSTNAME || '0.0.0.0';

const app = next({ dev: false, dir: __dirname, hostname, port });
const handle = app.getRequestHandler();

const STATIC_PREFIX = '/_next/static/';
const STATIC_ROOT = join(__dirname, '.next', 'static');
const CONTENT_TYPES = {
  '.js': 'application/javascript; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=UTF-8',
  '.txt': 'text/plain; charset=UTF-8'
};

/**
 * Serve a precompressed sibling of an immutable static asset when the client
 * accepts the encoding. Returns true when the response was handled.
 */
async function servePrecompressed(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  const contentType = CONTENT_TYPES[extname(pathname)];
  if (!contentType) return false;

  const relative = normalize(pathname.slice(STATIC_PREFIX.length));
  if (relative.startsWith('..') || relative.includes('\0')) return false;
  const filePath = join(STATIC_ROOT, relative);
  if (!filePath.startsWith(STATIC_ROOT)) return false;

  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  const encodings = [];
  if (/\bbr\b/.test(acceptEncoding)) encodings.push({ ext: '.br', name: 'br' });
  if (/\bgzip\b/.test(acceptEncoding)) encodings.push({ ext: '.gz', name: 'gzip' });

  for (const encoding of encodings) {
    try {
      const compressedPath = filePath + encoding.ext;
      const info = await stat(compressedPath);
      if (!info.isFile()) continue;
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Encoding': encoding.name,
        'Content-Length': info.size,
        'Cache-Control': 'public, max-age=31536000, immutable',
        Vary: 'Accept-Encoding'
      });
      if (req.method === 'HEAD') res.end();
      else createReadStream(compressedPath).pipe(res);
      return true;
    } catch {
      // sibling missing for this encoding — try the next one
    }
  }
  return false;
}

/**
 * In-memory max-compression cache for prerendered entry documents. The
 * framework re-serves these static files through its full request pipeline
 * on every hit; caching the bytes (compressed once at boot with the densest
 * codec) turns document TTFB into a memory read.
 */
const documentCache = new Map();
const CACHED_DOCUMENTS = { '/': 'index.html', '/dataset-square': 'dataset-square.html', '/monitoring': 'monitoring.html' };

async function primeDocumentCache() {
  for (const [route, file] of Object.entries(CACHED_DOCUMENTS)) {
    try {
      const raw = await readFile(join(__dirname, '.next', 'server', 'app', file));
      documentCache.set(route, {
        raw,
        br: brotliCompressSync(raw, {
          params: { [zlibConstants.BROTLI_PARAM_QUALITY]: zlibConstants.BROTLI_MAX_QUALITY }
        }),
        gzip: gzipSync(raw, { level: zlibConstants.Z_BEST_COMPRESSION }),
        etag: `"${createHash('sha1').update(raw).digest('hex').slice(0, 16)}"`
      });
    } catch {
      // page not prerendered in this build — fall through to the framework
    }
  }
}

function serveCachedDocument(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  // Only plain browser document requests; client-side router requests carry
  // an RSC header and must reach the framework.
  if (req.headers.rsc || req.headers['next-router-prefetch']) return false;
  if (!String(req.headers.accept || '').includes('text/html')) return false;
  const entry = documentCache.get(pathname);
  if (!entry) return false;

  if (req.headers['if-none-match'] === entry.etag) {
    res.writeHead(304, { ETag: entry.etag, 'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400', Vary: 'Accept-Encoding' });
    res.end();
    return true;
  }

  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  let body = entry.raw;
  let encoding = null;
  if (/\bbr\b/.test(acceptEncoding)) {
    body = entry.br;
    encoding = 'br';
  } else if (/\bgzip\b/.test(acceptEncoding)) {
    body = entry.gzip;
    encoding = 'gzip';
  }
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
    ETag: entry.etag,
    Vary: 'Accept-Encoding',
    ...(encoding ? { 'Content-Encoding': encoding } : {})
  });
  if (req.method === 'HEAD') res.end();
  else res.end(body);
  return true;
}

/**
 * Give HTML documents a short browser-side freshness window. Next only sets
 * `s-maxage` (a shared-cache directive browsers ignore), so every repeat
 * visit revalidates the document before anything can paint. The page is an
 * app shell whose data comes from API calls, so a few minutes of freshness
 * is safe and lets warm navigations start painting immediately.
 */
function addHtmlFreshness(req, res, pathname) {
  if (req.method !== 'GET') return;
  if (pathname.startsWith('/_next/') || pathname.startsWith('/api/')) return;
  if (!String(req.headers.accept || '').includes('text/html')) return;
  const originalWriteHead = res.writeHead;
  res.writeHead = function patchedWriteHead(...args) {
    const contentType = String(this.getHeader('content-type') || '');
    if (contentType.includes('text/html')) {
      this.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=86400');
    }
    return originalWriteHead.apply(this, args);
  };
}

app.prepare().then(async () => {
  await primeDocumentCache();
  createServer(async (req, res) => {
    try {
      const pathname = (req.url || '/').split('?')[0];
      if (pathname.startsWith(STATIC_PREFIX) && (await servePrecompressed(req, res, pathname))) return;
      if (serveCachedDocument(req, res, pathname)) return;
      addHtmlFreshness(req, res, pathname);
      await handle(req, res);
    } catch (err) {
      console.error('request error', req.url, err);
      if (!res.headersSent) res.statusCode = 500;
      res.end('internal server error');
    }
  }).listen(port, hostname, () => {
    console.log(`> Ready on http://${hostname === '0.0.0.0' ? 'localhost' : hostname}:${port}`);
  });
});

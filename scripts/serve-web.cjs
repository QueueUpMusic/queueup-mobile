const { createReadStream } = require('node:fs');
const { stat } = require('node:fs/promises');
const http = require('node:http');
const https = require('node:https');
const path = require('node:path');

const root = path.resolve(process.argv[2] || 'dist');
const port = Number(process.env.QUEUEUP_WEB_PORT || 1200);
const backend = process.env.QUEUEUP_DJANGO_ORIGIN ? new URL(process.env.QUEUEUP_DJANGO_ORIGIN) : null;
if (backend && (!['http:', 'https:'].includes(backend.protocol) || backend.href !== backend.origin + '/')) {
  throw new Error('QUEUEUP_DJANGO_ORIGIN must be an HTTP or HTTPS origin.');
}
const base = backend || new URL('http://localhost');

const types = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

const requestHeaders = [
  'accept', 'accept-encoding', 'accept-language', 'content-type', 'content-length',
  'cookie', 'origin', 'range', 'referer', 'user-agent', 'x-csrftoken', 'x-queueup-filename',
  'x-queueup-raw-upload',
];
const responseHeaders = [
  'accept-ranges', 'content-encoding', 'content-length', 'content-range', 'content-type',
  'set-cookie', 'vary',
];

function isDjangoPath(pathname) {
  return /^\/(?:api\/v1\/|api\/seasons\/\d+\/welcome-seen\/$|media\/|password-reset\/(?:sent\/)?$)/.test(pathname);
}

function copyHeaders(headers, names) {
  return Object.fromEntries(names.filter((name) => headers[name] !== undefined).map((name) => [name, headers[name]]));
}

function proxy(req, res, target) {
  const request = backend.protocol === 'https:' ? https.request : http.request;
  const upstream = request(target, {
    method: req.method,
    headers: copyHeaders(req.headers, requestHeaders),
  }, (response) => {
    const headers = copyHeaders(response.headers, responseHeaders);
    const location = response.headers.location;
    if (location) {
      headers.location = location;
      try {
        const redirect = new URL(location, target);
        if (redirect.origin === backend.origin && isDjangoPath(redirect.pathname)) {
          headers.location = redirect.pathname + redirect.search + redirect.hash;
        }
      } catch { /* Preserve the upstream response if it sends a malformed redirect. */ }
    }
    headers['Cache-Control'] = 'private, no-store';
    res.writeHead(response.statusCode, headers);
    response.on('error', (error) => res.destroy(error));
    response.pipe(res);
  });
  upstream.setTimeout(20000, () => upstream.destroy(new Error('Django request timed out')));
  upstream.on('error', () => {
    if (res.headersSent) res.destroy();
    else res.writeHead(502).end('QueueUp Django upstream is unavailable.');
  });
  res.on('close', () => upstream.destroy());
  req.pipe(upstream);
}

async function fileAt(relative) {
  const file = path.resolve(root, relative);
  if (!file.startsWith(root + path.sep)) return null;
  const info = await stat(file).catch(() => null);
  return info?.isFile() ? { file, size: info.size } : null;
}

function dynamicPage(relative) {
  return relative
    .replace(/^profile\/[^/]+(?=\/|$)/, 'profile/[username]')
    .replace(/^(round|season|admin\/rounds)\/\d+(?=\/|$)/, '$1/[id]');
}

async function serveFile(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  const relative = pathname.replace(/^\/+|\/+$/g, '');
  const isAsset = /^(?:_expo|assets|icons|api|media)(?:\/|$)/.test(relative)
    || (path.extname(relative) && !/^profile\//.test(relative));
  const template = dynamicPage(relative);
  const entry = relative
    ? await fileAt(relative) || (!isAsset && (
      await fileAt(relative + '.html') ||
      (template !== relative && await fileAt(template + '.html')) ||
      await fileAt('index.html')
    ))
    : await fileAt('index.html');
  if (!entry) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    'Cache-Control': 'no-cache',
    'Content-Length': entry.size,
    'Content-Type': types[path.extname(entry.file)] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
  });
  if (req.method === 'HEAD') res.end();
  else createReadStream(entry.file).on('error', (error) => res.destroy(error)).pipe(res);
}

const server = http.createServer((req, res) => {
  if (!req.url?.startsWith('/') || req.url.startsWith('//') || req.url.includes('\\')) {
    res.writeHead(400).end();
    return;
  }
  const target = new URL(req.url, base);
  if (target.origin !== base.origin) {
    res.writeHead(400).end();
    return;
  }
  if (backend && isDjangoPath(target.pathname)) {
    proxy(req, res, target);
    return;
  }
  if (backend && req.method === 'GET' && target.pathname === '/account/delete/') {
    res.writeHead(302, { Location: target.href, 'Cache-Control': 'no-store' }).end();
    return;
  }
  let pathname;
  try { pathname = decodeURIComponent(target.pathname); } catch {
    res.writeHead(400).end();
    return;
  }
  void serveFile(req, res, pathname).catch(() => res.writeHead(500).end());
});

server.listen(port, '127.0.0.1', () => {
  const proxyInfo = backend ? ` and proxies Django to ${backend.origin}` : '';
  console.log(`QueueUp web serves ${root} at http://127.0.0.1:${port}${proxyInfo}`);
});

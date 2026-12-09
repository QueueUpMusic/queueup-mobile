const { getDefaultConfig } = require('expo/metro-config');
const { request: requestHttp } = require('node:http');
const { request: requestHttps } = require('node:https');

const config = getDefaultConfig(__dirname);
const proxyPrefix = '/_queueup';
const proxiedPath = /^\/(?:api\/v1\/|api\/seasons\/\d+\/welcome-seen\/$|password-reset\/(?:sent\/)?$)/;
const forwardedHeaders = [
  'accept', 'content-type', 'content-length', 'cookie', 'x-csrftoken',
  'x-queueup-raw-upload', 'x-queueup-filename',
];
const responseHeaders = ['content-type', 'content-length', 'content-encoding', 'set-cookie'];

if (process.env.EXPO_PUBLIC_WEB_API_PROXY === '1') {
  const configuredUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!configuredUrl) throw new Error('The web API proxy requires EXPO_PUBLIC_API_URL.');
  const backend = new URL(/^https?:\/\//i.test(configuredUrl) ? configuredUrl : `https://${configuredUrl}`);
  const requestBackend = backend.protocol === 'https:' ? requestHttps : requestHttp;
  const enhanceMiddleware = config.server.enhanceMiddleware;

  config.server.enhanceMiddleware = (middleware, server) => {
    const next = enhanceMiddleware?.(middleware, server) ?? middleware;
    return (req, res, nextHandler) => {
      if (!req.url?.startsWith(`${proxyPrefix}/`)) return next(req, res, nextHandler);

      const host = req.headers.host ?? '';
      const localHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host);
      const loopback = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
      const origin = req.headers.origin;
      if (!localHost || !loopback || (origin && origin !== `http://${host}` && origin !== `https://${host}`)) {
        res.writeHead(403).end();
        return;
      }

      const incoming = new URL(req.url, 'http://localhost');
      const path = incoming.pathname.slice(proxyPrefix.length);
      if (!proxiedPath.test(path)) {
        res.writeHead(404).end();
        return;
      }

      const headers = {};
      for (const name of forwardedHeaders) {
        if (req.headers[name] !== undefined) headers[name] = req.headers[name];
      }
      if (origin) headers.origin = backend.origin;

      const upstream = requestBackend(new URL(path + incoming.search, backend), { method: req.method, headers }, (reply) => {
        for (const name of responseHeaders) {
          if (reply.headers[name] !== undefined) res.setHeader(name, reply.headers[name]);
        }
        const location = reply.headers.location;
        if (location) {
          const target = new URL(location, backend);
          if (target.origin === backend.origin && proxiedPath.test(target.pathname)) {
            res.setHeader('Location', proxyPrefix + target.pathname + target.search);
          }
        }
        res.setHeader('Cache-Control', 'no-store');
        res.statusCode = reply.statusCode ?? 502;
        reply.on('error', (error) => res.destroy(error));
        reply.pipe(res);
      });
      upstream.setTimeout(15_000, () => upstream.destroy());
      upstream.on('error', () => {
        if (res.headersSent) res.destroy();
        else res.writeHead(502).end('The QueueUp development API is unavailable.');
      });
      res.on('close', () => upstream.destroy());
      req.pipe(upstream);
    };
  };
}

module.exports = config;

import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerApi } from './modules/api.js';
import { attachRealtime } from './realtime/socket.js';

const port = Number(process.env.PORT || 3001);
const host = process.env.HOST || '0.0.0.0';
const isProduction = process.env.NODE_ENV === 'production';

const app = Fastify({
  logger: {
    level: process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug'),
  },
  bodyLimit: 1024 * 1024,
  // Never trust arbitrary X-Forwarded-For. Configure the actual deployment proxy:
  // TRUSTED_PROXY_IPS=10.0.0.1,10.0.0.2 or TRUST_PROXY_HOPS=1 for exactly one known proxy hop.
  // Embarko serves the app behind exactly one proxy hop, so production
  // defaults to trusting 1 hop; override with TRUST_PROXY_HOPS / TRUSTED_PROXY_IPS.
  // Without this every visitor shares the proxy IP and one rate-limit bucket.
  trustProxy: process.env.TRUSTED_PROXY_IPS
    ? process.env.TRUSTED_PROXY_IPS.split(',').map((item) => item.trim()).filter(Boolean)
    : process.env.TRUST_PROXY_HOPS
      ? (_address: string, hop: number) => hop < Number(process.env.TRUST_PROXY_HOPS)
      : isProduction
        ? (_address: string, hop: number) => hop < 1
        : false,
});

await app.register(cookie);
await registerApi(app);

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const clientDir = path.resolve(currentDir, '../client');
if (existsSync(clientDir)) {
  await app.register(fastifyStatic, {
    root: clientDir,
    prefix: '/',
    wildcard: false,
    cacheControl: false,
    setHeaders: (reply, filePath) => {
      const normalized = filePath.replace(/\\/g, '/');
      if (normalized.endsWith('/index.html') || normalized.endsWith('index.html')) {
        reply.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      } else if (/\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.[^/]+$/.test(normalized)) {
        reply.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else {
        reply.setHeader('Cache-Control', 'public, max-age=3600');
      }
    },
  });
  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith('/api/') || request.url.startsWith('/socket.io/') || request.url.startsWith('/models/') || request.url.startsWith('/assets/')) {
      return reply.code(404).send({ error: 'Not found.' });
    }
    return reply.header('Cache-Control', 'no-cache, no-store, must-revalidate').sendFile('index.html', { cacheControl: false });
  });
}

attachRealtime(app.server);

const shutdown = async (signal: string) => {
  app.log.info({ signal }, 'Shutting down Virtual Indore');
  await app.close();
  process.exit(0);
};
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

try {
  await app.listen({ port, host });
  app.log.info(`Virtual Indore is running at http://${host}:${port}`);
} catch (error) {
  app.log.error(error);
  process.exit(1);
}

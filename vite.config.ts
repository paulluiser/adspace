import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Runs the Vercel functions in api/ inside the Vite dev server, so `npm run dev`
 * behaves like the deployed app. Without Redis/Blob credentials they use memory.
 */
function devApi(): Plugin {
  const PASS = ['content-type', 'x-admin-key', 'authorization', 'user-agent'];
  return {
    name: 'adspace-dev-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        const name = req.url.slice(5).split('?')[0].replace(/[^a-z0-9-]/gi, '');
        try {
          const mod = await server.ssrLoadModule(`/api/${name}.ts`);
          const handler = mod[req.method ?? 'GET'] as ((r: Request) => Response | Promise<Response>) | undefined;
          if (!handler) {
            res.statusCode = 405;
            return res.end();
          }
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          const headers = new Headers();
          for (const h of PASS) {
            const v = req.headers[h];
            if (typeof v === 'string') headers.set(h, v);
          }
          const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
          const response = await handler(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers, body: hasBody ? Buffer.concat(chunks) : undefined }));
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (e) {
          if (String(e).includes('Failed to load url')) {
            res.statusCode = 404;
            return res.end('Not found');
          }
          server.ssrFixStacktrace(e as Error);
          console.error(e);
          res.statusCode = 500;
          res.end(String(e));
        }
      });
    },
  };
}

// The deploy's commit id. Players compare it with the server's and reload when a newer version is live.
const BUILD = process.env.VERCEL_GIT_COMMIT_SHA ?? '';

export default defineConfig({ plugins: [react(), devApi()], server: { port: 5173 }, define: { __BUILD__: JSON.stringify(BUILD) } });

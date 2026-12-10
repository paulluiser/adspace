import { execFileSync } from 'node:child_process';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import legacy from '@vitejs/plugin-legacy';
import browserslist from 'browserslist';
import { browserslistToTargets } from 'lightningcss';

/**
 * Browsers the player supports: roughly anything from 2016–2018 on, including
 * Samsung Tizen 4+ and LG webOS 4+ TV browsers. Old browsers get a separate
 * transpiled, polyfilled bundle automatically (same URL); modern ones get the
 * fast bundle. CSS variables set the floor at Chrome 49 / Safari 10.
 */
const LEGACY_TARGETS = ['chrome >= 49', 'safari >= 10', 'firefox >= 52', 'samsung >= 5', 'edge >= 79'];
const MODERN_TARGETS = ['chrome >= 64', 'safari >= 12', 'firefox >= 67', 'edge >= 79'];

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

function adminBuildLabel(): string {
  try {
    return execFileSync('git', [
      'show', '-s', '--abbrev=7', '--format=%h.%cd',
      '--date=format-local:%Y%m%d.%H%M%S', '--end-of-options', BUILD || 'HEAD', '--',
    ], {
      encoding: 'utf8',
      env: { ...process.env, TZ: 'Asia/Manila' },
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    // Source archives may be built without Git metadata.
    return '';
  }
}

export default defineConfig({
  plugins: [react(), legacy({ targets: LEGACY_TARGETS, modernTargets: MODERN_TARGETS, modernPolyfills: true }), devApi()],
  server: { port: 5173 },
  define: {
    __BUILD__: JSON.stringify(BUILD),
    __ADMIN_BUILD_LABEL__: JSON.stringify(adminBuildLabel()),
  },
  css: { transformer: 'lightningcss', lightningcss: { targets: browserslistToTargets(browserslist(LEGACY_TARGETS)) } },
  build: { cssMinify: 'lightningcss' },
});

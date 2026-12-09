import { createReadStream, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { assetBuild } from './tools/asset-build.mjs';

/** In dev, the "how it was built" page reads the data tools/build-log/export.ts wrote; live, the Worker serves it from R2. */
function buildLogData(): Plugin {
  const dir = resolve(import.meta.dirname, '.artifacts/build-log/data');
  return {
    name: 'build-log-data',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/built/data/', (req, res, next) => {
        const key = (req.url ?? '').split('?')[0].replace(/^\//, '');
        const file = resolve(dir, key);
        if (!/^(index\.json|threads\/[0-9a-f]{10}\.json)$/.test(key) || !existsSync(file)) return next();
        res.setHeader('content-type', 'application/json; charset=utf-8');
        createReadStream(file).pipe(res);
      });
    },
  };
}

// The game is the index.html at the root; built/index.html is the "how it was built" page. Each demo is its own
// small page, built by tools/demo.mjs.
export default defineConfig({
  base: './',
  plugins: [assetBuild(), buildLogData()],
  worker: { format: 'es' },
  build: {
    assetsDir: 'assets/fingerprinted',
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), built: resolve(import.meta.dirname, 'built/index.html') } },
  },
  server: { port: Number(process.env.PORT) || 5300, strictPort: true },
});

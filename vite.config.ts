// npm run build        -> dist/: the folder build, for shipping (itch.io, a website)
// npm run build:single -> dist-single/index.html: one file with everything
//                         inlined, which every check opens from disk
// Vitest reads the test block; Playwright has its own config.
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * Dev-only middleware plugin allowing DevLayoutEditor to persist map node coordinates
 * directly into `data/map-chapters.json` so they are baked into production builds.
 */
function devSaveLayoutPlugin(): Plugin {
  return {
    name: 'dev-save-layout',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/save-map-chapters', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end('Method Not Allowed');
          return;
        }
        let body = '';
        req.on('data', chunk => {
          body += String(chunk);
        });
        req.on('end', () => {
          try {
            const payload = JSON.parse(body) as { bgKey: string; points: Array<[number, number]> };
            const filePath = path.resolve(process.cwd(), 'data/map-chapters.json');
            const chapters = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Array<{
              bgKey: string;
              name: string;
              points: Array<[number, number]>;
            }>;
            const target = chapters.find(c => c.bgKey === payload.bgKey);
            if (!target || !Array.isArray(payload.points)) {
              res.statusCode = 400;
              res.end(JSON.stringify({ ok: false, error: 'Invalid chapter or points' }));
              return;
            }
            target.points = payload.points.map(([x, y]) => [Math.round(x), Math.round(y)]);
            fs.writeFileSync(filePath, JSON.stringify(chapters, null, 2) + '\n', 'utf-8');
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: true, file: 'data/map-chapters.json' }));
          } catch (err) {
            res.statusCode = 500;
            res.end(JSON.stringify({ ok: false, error: String(err) }));
          }
        });
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  // Relative paths, so the build works from any folder, itch.io included.
  base: './',
  // Assets are imported in the code (new URL('../assets/x.png', import.meta.url)),
  // so Vite hashes them and the single file inlines them. A public folder would
  // not be inlined, so there is none.
  publicDir: false,
  plugins: mode === 'single' ? [viteSingleFile()] : [devSaveLayoutPlugin()],
  // The game's page only: other pages in the project (one-shots in prototypes/)
  // are not scanned for packages.
  optimizeDeps: { entries: ['index.html'] },
  build: {
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    emptyOutDir: true,
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
  },
}));

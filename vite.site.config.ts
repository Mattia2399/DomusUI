import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { i18nCatalogPlugin } from './scripts/i18n-catalog-plugin';
import { buildPresentationSiteCsp } from './src/security/contentSecurityPolicy';
import { packageVersion, productionCspPlugin } from './vite.shared';

/**
 * Standalone build of the public presentation website (`npm run build:site`).
 *
 * It renders only the /beta experience, in Italian at / and English at /en/,
 * and outputs a static folder (dist-site/) ready for any static host. It
 * deliberately omits the Home Assistant panel bridge and every dashboard route.
 */
export default defineConfig({
  root: path.resolve(__dirname, 'site'),
  // Relative asset URLs: works on a custom domain root and on sub-paths alike.
  base: './',
  // Host files copied verbatim to dist-site/ (_headers, robots.txt).
  publicDir: path.resolve(__dirname, 'site/public'),
  // Only the languages of its pages, without the texts of Settings: the site has no Settings
  // (check-site-budget.mjs stops the release if its code ever asks for one).
  plugins: [
    {
      name: 'presentation-shared-styles',
      buildStart() {
        // Reuse canonical app styles without the app's scanner exclusions:
        // those exclusions remove SiteNav's lg:flex even with explicit @source.
        // Only this build reads the generated file; no app stylesheet changes.
        const source = readFileSync(path.resolve(__dirname, 'src/assets/index.css'), 'utf8');
        const shared = source.replace(/^@(?:import|config|source)\s[^\n]*\n/gm, '');
        mkdirSync(path.resolve(__dirname, 'build'), { recursive: true });
        writeFileSync(path.resolve(__dirname, 'build/presentation-shared.css'), shared);
      },
    },
    productionCspPlugin(buildPresentationSiteCsp()), i18nCatalogPlugin({ locales: ['it', 'en'], omit: ['settings.'] }), react(), tailwindcss(),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(packageVersion),
  },
  resolve: {
    preserveSymlinks: true,
    alias: [
      { find: '@', replacement: path.resolve(__dirname, '.') },
      // The site shows the cards and never opens a panel: they are not fetched ahead.
      { find: /^\.\.\/panels\/panelPreload$/, replacement: path.resolve(__dirname, 'src/components/site/demo/sitePanelPreload.ts') },
    ],
  },
  esbuild: {
    legalComments: 'eof',
  },
  build: {
    manifest: true,
    outDir: path.resolve(__dirname, 'dist-site'),
    emptyOutDir: true,
    // One HTML page per language: / (Italian) and /en/ (English).
    rollupOptions: {
      input: {
        it: path.resolve(__dirname, 'site/index.html'),
        en: path.resolve(__dirname, 'site/en/index.html'),
      },
    },
  },
});

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { buildProductionCsp } from './src/security/contentSecurityPolicy';
import { bundleGraphPlugin } from './scripts/bundle-graph-plugin.mjs';
import { hostSafeAreaPlugin } from './scripts/host-safe-area-plugin';
import { i18nCatalogPlugin } from './scripts/i18n-catalog-plugin';
import { loadLocalHttpsOptions } from './vite.localHttps';
import { packageVersion, productionCspPlugin } from './vite.shared';

function panelBridgeDistributionPlugin(): Plugin {
  return {
    name: 'panel-bridge-distribution',
    apply: 'build',
    buildStart() {
      const documentation = readFileSync(
        new URL('./docs/home-assistant-panel-bridge.md', import.meta.url),
        'utf8',
      );
      const bridgeMatch = documentation.match(/```js\r?\n([\s\S]*?)\r?\n```/);
      if (!bridgeMatch) {
        this.error('Il bridge panel non è presente nella documentazione ufficiale del progetto.');
        return;
      }
      this.emitFile({
        type: 'asset',
        fileName: 'ha-dashboard-builder-panel.js',
        source: `${bridgeMatch[1].trim()}\n`,
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const localHttps = loadLocalHttpsOptions(process.cwd());
  const configuredOrigins = (env.VITE_CSP_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  // The Demo of the website (src/config/siteDemo.ts): the same app, served at
  // /demo/ next to the presentation pages. No Home Assistant panel bridge, and
  // the performance budget keeps measuring the HACS build only.
  const siteDemo = mode === 'site-demo';
  return {
  plugins: [
    productionCspPlugin(buildProductionCsp(configuredOrigins)),
    ...(siteDemo ? [] : [panelBridgeDistributionPlugin()]),
    i18nCatalogPlugin(),
    react(),
    tailwindcss(),
    hostSafeAreaPlugin(),
    // build/bundle-graph.json for the performance budget; dist is unchanged.
    ...(siteDemo ? [] : [bundleGraphPlugin({ root: __dirname })]),
  ],
  base: siteDemo ? '/demo/' : './',
  define: {
    __APP_VERSION__: JSON.stringify(packageVersion),
  },
  resolve: {
    preserveSymlinks: true,
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  esbuild: {
    // Keep every third-party license notice once per file instead of once per
    // module: each lucide icon otherwise repeats the same ISC header.
    legalComments: 'eof',
  },
  build: {
    ...(siteDemo ? { outDir: 'dist-site/demo', emptyOutDir: true } : {}),
    rollupOptions: {
      input: [path.resolve(__dirname, 'index.html')],
      output: {
        entryFileNames: 'assets/[name]-[hash].js',
        // No manual chunks: Rollup keeps the dashboard cards in the Home chunk and
        // orders their modules itself. A separate cards chunk (0985b01) imported
        // icons and helpers back from Home, the two chunks formed a cycle and the
        // cards' module-level code read Home bindings before they existed: the
        // production Home failed to load. Splitting it safely would need either
        // the shared icons in the cards chunk, which Rollup then preloads at
        // startup, or a hand-made ownership analysis that barrel re-exports
        // defeat. The performance budget checks the Home critical path instead.
        //
        // The one exception is a leaf of libraries with no app code, so no cycle:
        // the menus and popovers (headlessui with floating-ui and react-aria).
        // Home loads them at once and the pages with dropdowns find them there,
        // but in their own file, which keeps the Home file under its limit.
        // Only these libraries and what they alone use, so they import nothing
        // back from Home: React itself stays where Rollup puts it, or startup
        // would load the popovers too. The react-dom wrapper is the import form
        // their portals use; Home then takes it from here.
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          return /node_modules[\\/](@headlessui|@floating-ui|react-aria|@react-aria|react-stately|@tanstack|use-sync-external-store|tabbable)[\\/]/.test(id) ||
            /node_modules[\\/]react-dom[\\/]index\.js\?commonjs-es-import$/.test(id)
            ? 'vendor-popover'
            : undefined;
        },
      },
    },
  },
  server: {
    port: 3000,
    strictPort: true,
    ...(localHttps ? { https: localHttps } : {}),
    hmr: process.env.DISABLE_HMR !== 'true',
  },
  preview: {
    port: 4173,
    strictPort: true,
    ...(localHttps ? { https: localHttps } : {}),
  },
  };
});

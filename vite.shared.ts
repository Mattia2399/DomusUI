import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/** Pieces shared by the app build (vite.config.ts) and the website build (vite.site.config.ts). */

const sourceVersion = (
  JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }
).version;
// Keep the compiled UI version aligned with the manifest in local release builds.
export const packageVersion = process.env.DOMUSOS_PACKAGE_VERSION?.trim() || sourceVersion;

export function productionCspPlugin(policy: string): Plugin {
  return {
    name: 'production-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        /(<meta\s+http-equiv="Content-Security-Policy"\s+content=")[^"]*("\s*\/?>)/i,
        `$1${policy}$2`,
      );
    },
  };
}

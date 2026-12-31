import type { Plugin } from 'vite';

/** Every `env(safe-area-inset-*)` of the styles reads first what Home Assistant says (src/services/hostSafeArea.ts): in its iframe the browser's own value is zero. */
export const withHostSafeArea = (css: string) =>
  css.replace(/(?<!var\(--safe-area-inset-[a-z]+, ?)env\((safe-area-inset-(?:top|right|bottom|left))(?:,[^()]*)?\)/g, (value, name) => `var(--${name}, ${value})`);

export function hostSafeAreaPlugin(): Plugin {
  return {
    name: 'host-safe-area',
    transform: (code, id) => (/\.css(?:$|\?)/.test(id) && code.includes('env(safe-area-inset-') ? { code: withHostSafeArea(code), map: null } : null),
  };
}

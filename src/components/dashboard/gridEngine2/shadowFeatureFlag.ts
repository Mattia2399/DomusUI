type ShadowEnvironment = {
  readonly DEV?: boolean;
  readonly VITE_GRID_ENGINE_2_SHADOW?: unknown;
};

export function isGridEngine2ShadowEnabled(environment: ShadowEnvironment) {
  return environment.DEV === true && environment.VITE_GRID_ENGINE_2_SHADOW === 'true';
}

/**
 * False by default and statically false in Vite production builds: `import.meta.env.DEV` is read at
 * build time, so the production build drops the dynamic imports of the shadow diagnostics.
 */
export const GRID_ENGINE_2_SHADOW_ENABLED = import.meta.env.DEV && isGridEngine2ShadowEnabled(import.meta.env);

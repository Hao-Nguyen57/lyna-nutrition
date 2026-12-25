declare const __APP_VERSION__: string | undefined;

/**
 * Single runtime source of truth for the LYNA NUTRITION application version.
 * Injected at build/dev/test time by Vite from root `package.json`.
 */
export const APP_VERSION: string =
  typeof __APP_VERSION__ === 'string' && __APP_VERSION__.trim().length > 0
    ? __APP_VERSION__.trim()
    : '0.5.3';

export const APP_VERSION_TAG = `v${APP_VERSION}`;

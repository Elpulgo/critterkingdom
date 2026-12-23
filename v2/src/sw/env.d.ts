/**
 * Every file of the build, relative to the folder of sw.js, with the page as
 * "./". Set by the Vite plugin in tools/pwa/vitePlugin.ts, like the version.
 */
declare const __PRECACHE__: readonly string[];

/** Changes when any file of the build does. */
declare const __BUILD_VERSION__: string;

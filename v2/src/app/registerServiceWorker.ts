/** The part of the browser's navigator that the registration uses. */
export interface WorkerNavigator {
  /** Browsers leave it out on a page that is served without https. */
  readonly serviceWorker?: {
    register(url: string): Promise<unknown>;
  };
}

export interface RegisterOptions {
  /** Only a built game has a worker, so the dev server registers none. */
  enabled: boolean;
  /** The folder of the built game, with its last "/". */
  baseUrl: string;
}

/**
 * Registers the worker that stores the game for playing without a network. It
 * never rejects: without the worker, the game plays the same while online.
 */
export async function registerServiceWorker(
  navigator: WorkerNavigator,
  { enabled, baseUrl }: RegisterOptions,
): Promise<void> {
  if (!enabled) {
    return;
  }
  try {
    await navigator.serviceWorker?.register(`${baseUrl}sw.js`);
  } catch (error) {
    console.warn("The game is not stored for offline play:", error);
  }
}

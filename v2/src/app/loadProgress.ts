import type { ProgressCallback } from "../assets/loader";

/** The parts of loading the game; each reports its progress, from 0 to 1. */
export interface LoadProgress {
  /**
   * The whole game's texts, quests, dialogues, items, species, pots and enemies.
   */
  readonly content: ProgressCallback;
  /** The map that the critter starts on, with its music. */
  readonly firstMap: ProgressCallback;
}

/**
 * How much of the whole the content is. It is many small files, but most of the
 * bytes are in the map and its music.
 */
const CONTENT_SHARE = 0.2;

/**
 * Combines the progress of both parts into one fraction for onProgress. It
 * starts at 0, never goes back and is 1 when both parts are done.
 */
export function createLoadProgress(onProgress: ProgressCallback): LoadProgress {
  const done = { content: 0, firstMap: 0 };
  let reported = 0;
  onProgress(reported);

  const report = (part: keyof typeof done) => (fraction: number) => {
    done[part] = fraction;
    const combined =
      done.content * CONTENT_SHARE + done.firstMap * (1 - CONTENT_SHARE);
    reported = Math.max(reported, combined);
    onProgress(reported);
  };
  return { content: report("content"), firstMap: report("firstMap") };
}

/** What downloadTotal reads of the browser's entry for one request. */
export type DownloadEntry = Pick<PerformanceResourceTiming, "encodedBodySize">;

export interface DownloadTotal {
  bytes: number;
  files: number;
}

/**
 * Adds up the files as they were sent, so still compressed. A file that came
 * from the browser's cache counts too.
 */
export function downloadTotal(
  entries: readonly DownloadEntry[],
): DownloadTotal {
  return {
    bytes: entries.reduce((sum, entry) => sum + entry.encodedBodySize, 0),
    files: entries.length,
  };
}

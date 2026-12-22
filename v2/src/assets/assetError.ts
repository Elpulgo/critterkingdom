/** Says which asset could not be loaded, from where, and why. */
export class AssetError extends Error {
  override readonly name = "AssetError";
  /** The asset's logical path, such as maps/village.tmj. */
  readonly path: string;
  /** Where it was requested; undefined when the manifest does not list it. */
  readonly url: string | undefined;

  /** The cause is the error behind the failure, when there is one. */
  constructor(
    path: string,
    url: string | undefined,
    reason: string,
    cause?: unknown,
  ) {
    const asset = url === undefined ? path : `${path} (${url})`;
    const detail = cause === undefined ? "" : `: ${messageOf(cause)}`;
    super(`${asset} ${reason}${detail}`, { cause });
    this.path = path;
    this.url = url;
  }
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

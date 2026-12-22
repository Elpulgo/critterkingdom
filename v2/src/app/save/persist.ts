/** The part of navigator.storage that asks for persistent storage. */
export type PersistenceManager = Pick<StorageManager, "persisted" | "persist">;

/**
 * Asks the browser not to drop the saves when it runs low on space, unless it
 * already promised that. Resolves to whether the saves are safe from that. A
 * browser without navigator.storage, or one that fails the request, counts as
 * a no: saving works without it. Never rejects.
 *
 * Firefox shows the player a prompt, so call it only once there is a save.
 */
export async function requestPersistence(
  storageManager: Partial<PersistenceManager> | null | undefined,
): Promise<boolean> {
  if (!storageManager?.persisted || !storageManager.persist) {
    return false;
  }
  try {
    return (
      (await storageManager.persisted()) || (await storageManager.persist())
    );
  } catch {
    return false;
  }
}

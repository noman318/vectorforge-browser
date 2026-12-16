/**
 * Storage quota and persistence (AGENTS.md §4.6, §5). Both APIs are optional;
 * every helper degrades to `null` / `false` instead of throwing.
 */

export interface StorageEstimate {
  /** Bytes used by this site. */
  usageBytes: number;
  /** Bytes the browser lets this site use in total. */
  quotaBytes: number;
}

export async function getStorageEstimate(): Promise<StorageEstimate | null> {
  try {
    if (!navigator.storage?.estimate) return null;
    const { usage, quota } = await navigator.storage.estimate();
    if (usage === undefined || quota === undefined) return null;
    return { usageBytes: usage, quotaBytes: quota };
  } catch {
    return null;
  }
}

/** Whether the browser has granted persistent storage. */
export async function isStoragePersisted(): Promise<boolean> {
  try {
    return (await navigator.storage?.persisted?.()) ?? false;
  } catch {
    return false;
  }
}

/**
 * Asks the browser not to evict our data under storage pressure. Some
 * browsers decide silently, Firefox asks the user. Returns the outcome.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

/**
 * Whether localStorage can be written in this tab. It throws when blocked
 * (some private modes, disabled site data) and can be full. Callers use this
 * to avoid behaviour that only makes sense when a preference can be kept.
 */
export function isLocalStorageAvailable(): boolean {
  try {
    const key = "vectorforge-browser:probe";
    localStorage.setItem(key, "1");
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

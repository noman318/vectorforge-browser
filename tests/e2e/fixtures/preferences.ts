/** Where the static build is served for tests and the guide. */
export const BASE_URL = "http://localhost:4173";

/** localStorage key and format of `usePreferencesStore` (Zustand `persist`). */
export const PREFERENCES_KEY = "vectorforge-browser:preferences";

export function storedPreferences(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    state: { defaultMode: "color", pngScale: 1, recentItemsLimit: 20, tourSeen: true, ...overrides },
    version: 1,
  });
}

/**
 * Browser state where the guided tour was already seen, so its first-visit
 * dialog does not cover the app. The default for every test; the tour tests
 * start from an empty state instead.
 */
export const TOUR_SEEN = {
  cookies: [],
  origins: [{ origin: BASE_URL, localStorage: [{ name: PREFERENCES_KEY, value: storedPreferences() }] }],
};

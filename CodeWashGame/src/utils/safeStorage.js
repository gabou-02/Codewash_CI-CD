/**
 * Guarded localStorage reads (D03).
 *
 * `JSON.parse(localStorage.getItem(...))` used to run bare inside App.jsx
 * useState initializers, so one corrupted entry crashed the first render
 * into a white screen with no recovery path. Every JSON read now goes
 * through `readJSON`: missing or corrupt data returns the caller's
 * fallback instead of throwing.
 *
 * A corrupt value is not discarded. The next autosave would overwrite it
 * with the fallback and lose the player's data for good, so the raw string
 * is first copied under `<key>.corrupt` where it can be inspected and
 * recovered by hand (see RUNBOOK.md).
 *
 * The `storage` parameter is injectable for tests, like
 * `src/profile/profileStorage.js` and `src/i18n/storage.js` (D06).
 */

/** Key under which the raw value of a corrupt entry is preserved. */
export const quarantineKey = (key) => `${key}.corrupt`;

/**
 * Reads `key` from `storage` and JSON-parses it.
 *
 * Returns `fallback` when the key is missing, holds invalid JSON, or
 * holds the JSON value `null`. On invalid JSON the raw value is copied to
 * `quarantineKey(key)` and a warning is logged in dev builds.
 */
export const readJSON = (key, fallback, storage = localStorage) => {
  const raw = storage.getItem(key);
  if (raw === null || raw === undefined) return fallback;
  try {
    return JSON.parse(raw) ?? fallback;
  } catch {
    try {
      storage.setItem(quarantineKey(key), raw);
    } catch {
      // Storage full or read-only: recovering the app matters more than
      // preserving the broken value.
    }
    if (import.meta.env.DEV) {
      console.warn(
        `[safeStorage] Corrupt JSON in "${key}"; using the fallback. ` +
          `The raw value was kept under "${quarantineKey(key)}".`,
      );
    }
    return fallback;
  }
};

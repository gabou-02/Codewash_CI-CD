/**
 * Snapshot of the game's save data for a bug report (D24).
 *
 * The game keeps everything in localStorage (heroSkills_v23_p*,
 * heroProfileNames_v1, borderEffect_p*, language_v1...). Every key is taken,
 * so a new save key never needs registering here, except keys whose name
 * looks like a secret: a bug report leaves the machine.
 */

const SENSITIVE_KEY = /pass|pwd|secret|token|pin/i;

export const isSensitiveKey = (key) => SENSITIVE_KEY.test(key);

/** JSON values are parsed so the report reads as one JSON document. */
const parseValue = (raw) => {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
};

export const collectGameFiles = (storage = globalThis.localStorage) => {
  const keys = [];
  for (let i = 0; i < storage.length; i += 1) keys.push(storage.key(i));

  return Object.fromEntries(
    keys
      .filter((key) => !isSensitiveKey(key))
      .sort()
      .map((key) => [key, parseValue(storage.getItem(key))]),
  );
};

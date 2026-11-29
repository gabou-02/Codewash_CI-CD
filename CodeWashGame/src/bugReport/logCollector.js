/**
 * Keeps the last console messages and uncaught errors in memory so a bug
 * report can ship them (D24). The game is a packaged .exe with devtools
 * blocked: without this, the player has no way to reach its error logs.
 *
 * Installed once in src/main.jsx; everything is injectable for the tests.
 */

export const LOG_LEVELS = ["log", "info", "warn", "error", "debug"];
export const DEFAULT_LOG_LIMIT = 500;

/** Turns one console argument into readable text, whatever its type. */
export const formatArg = (arg) => {
  if (arg instanceof Error) return arg.stack || `${arg.name}: ${arg.message}`;
  if (typeof arg === "string") return arg;
  try {
    const json = JSON.stringify(arg);
    return json === undefined ? String(arg) : json;
  } catch {
    return String(arg); // circular structures
  }
};

export const createLogCollector = ({
  limit = DEFAULT_LOG_LIMIT,
  now = () => new Date().toISOString(),
} = {}) => {
  const entries = [];

  const push = (level, args) => {
    entries.push({
      time: now(),
      level,
      message: args.map(formatArg).join(" "),
    });
    if (entries.length > limit) entries.shift();
  };

  /**
   * Wraps target.console and listens to target's error events. The original
   * console methods still run. Returns a function that undoes everything.
   */
  const install = (target) => {
    const originals = {};
    for (const level of LOG_LEVELS) {
      const original = target.console[level];
      originals[level] = original;
      target.console[level] = (...args) => {
        push(level, args);
        original.apply(target.console, args);
      };
    }

    const onError = (event) =>
      push("error", ["Uncaught:", event.error ?? event.message]);
    const onRejection = (event) =>
      push("error", ["Unhandled rejection:", event.reason]);
    target.addEventListener("error", onError);
    target.addEventListener("unhandledrejection", onRejection);

    return () => {
      Object.assign(target.console, originals);
      target.removeEventListener("error", onError);
      target.removeEventListener("unhandledrejection", onRejection);
    };
  };

  const getEntries = () => entries.slice();

  const toText = () =>
    entries
      .map((e) => `[${e.time}] ${e.level.toUpperCase()} ${e.message}`)
      .join("\n");

  return { push, install, getEntries, toText };
};

/** The collector the game uses, installed by src/main.jsx. */
export const logCollector = createLogCollector();

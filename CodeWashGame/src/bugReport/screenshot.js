/**
 * Captures the game screen for a bug report (D24).
 *
 * In the .exe the Electron bridge captures the real window (capturePage): it
 * is fast but photographs whatever is on screen, so the caller captures
 * before opening the form (see capturesWindow). In a browser, html-to-image
 * renders the DOM: it takes seconds, so the form opens at once and the
 * capture runs behind it, leaving out every node marked data-bug-report.
 *
 * Either way, a failed capture returns null: a missing screenshot must never
 * block a report.
 */

/** Attribute that keeps a node (the bug report modal) out of the capture. */
export const EXCLUDE_ATTRIBUTE = "data-bug-report";

export const isOutsideBugReport = (node) =>
  !(node.hasAttribute && node.hasAttribute(EXCLUDE_ATTRIBUTE));

/** True when the screenshot comes from the window, not from the DOM. */
export const capturesWindow = (bridge = globalThis.codewash) =>
  Boolean(bridge) && typeof bridge.captureScreen === "function";

const htmlToPng = async (node, options) => {
  const { toPng } = await import("html-to-image");
  return toPng(node, options);
};

export const captureScreenshot = async ({
  bridge = globalThis.codewash,
  toPng = htmlToPng,
  node = globalThis.document?.body,
} = {}) => {
  try {
    if (capturesWindow(bridge)) {
      const fromWindow = await bridge.captureScreen();
      if (fromWindow) return fromWindow;
    }
    if (!node) return null;
    return await toPng(node, { pixelRatio: 1, filter: isOutsideBugReport });
  } catch {
    return null;
  }
};

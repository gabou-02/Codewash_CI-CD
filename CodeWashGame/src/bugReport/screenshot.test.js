import { describe, it, expect, vi } from "vitest";
import {
  captureScreenshot,
  capturesWindow,
  EXCLUDE_ATTRIBUTE,
  isOutsideBugReport,
} from "./screenshot";

describe("isOutsideBugReport", () => {
  it("leaves out nodes marked with the exclude attribute", () => {
    const marked = { hasAttribute: (name) => name === EXCLUDE_ATTRIBUTE };
    const plain = { hasAttribute: () => false };
    const text = {}; // text nodes have no attributes
    expect(isOutsideBugReport(marked)).toBe(false);
    expect(isOutsideBugReport(plain)).toBe(true);
    expect(isOutsideBugReport(text)).toBe(true);
  });
});

describe("capturesWindow", () => {
  it("is true only with an Electron bridge that can capture", () => {
    expect(capturesWindow({ captureScreen: () => {} })).toBe(true);
    expect(capturesWindow({})).toBe(false);
    expect(capturesWindow(null)).toBe(false);
    expect(capturesWindow()).toBe(false); // no bridge in tests
  });
});

const PNG = "data:image/png;base64,AAAA";

describe("captureScreenshot", () => {
  it("uses the Electron window capture when available", async () => {
    const toPng = vi.fn();
    const bridge = { captureScreen: async () => PNG };
    expect(await captureScreenshot({ bridge, toPng, node: {} })).toBe(PNG);
    expect(toPng).not.toHaveBeenCalled();
  });

  it("renders the DOM when the bridge returns nothing", async () => {
    const node = {};
    const toPng = vi.fn(async () => PNG);
    const bridge = { captureScreen: async () => null };
    expect(await captureScreenshot({ bridge, toPng, node })).toBe(PNG);
    expect(toPng).toHaveBeenCalledWith(node, {
      pixelRatio: 1,
      filter: isOutsideBugReport,
    });
  });

  it("renders the DOM when there is no bridge", async () => {
    const toPng = async () => PNG;
    expect(await captureScreenshot({ bridge: {}, toPng, node: {} })).toBe(PNG);
  });

  it("returns null without a node to render", async () => {
    expect(await captureScreenshot({ bridge: null, node: null })).toBeNull();
  });

  it("returns null when the capture fails", async () => {
    const toPng = async () => {
      throw new Error("tainted canvas");
    };
    expect(
      await captureScreenshot({ bridge: null, toPng, node: {} }),
    ).toBeNull();
  });

  it("goes through html-to-image by default, and survives its failure", async () => {
    // No DOM in the node test environment: html-to-image throws, the
    // capture must still resolve to null rather than reject.
    expect(await captureScreenshot({ bridge: null, node: {} })).toBeNull();
    // And with every default: no window, no document, no bridge.
    expect(await captureScreenshot()).toBeNull();
  });
});

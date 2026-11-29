import { describe, it, expect, vi } from "vitest";
import {
  CONFIG_PATH,
  DEFAULT_MAX_ATTACHMENT_MB,
  isDiscordWebhookUrl,
  loadBugReportConfig,
  parseBugReportConfig,
} from "./config";

const valid = {
  webhookUrl: "https://discord.com/api/webhooks/123456/abc_DEF-ghi",
  contactName: "  QA team  ",
  maxAttachmentMB: 5,
};

const jsonResponse = (body, ok = true) => ({ ok, json: async () => body });

describe("parseBugReportConfig", () => {
  it("normalises a valid config", () => {
    expect(parseBugReportConfig(valid)).toEqual({
      webhookUrl: valid.webhookUrl,
      contactName: "QA team",
      maxAttachmentMB: 5,
    });
  });

  it("fills the optional fields with defaults", () => {
    expect(parseBugReportConfig({ webhookUrl: valid.webhookUrl })).toEqual({
      webhookUrl: valid.webhookUrl,
      contactName: null,
      maxAttachmentMB: DEFAULT_MAX_ATTACHMENT_MB,
    });
    expect(
      parseBugReportConfig({
        webhookUrl: valid.webhookUrl,
        contactName: "   ",
        maxAttachmentMB: -1,
      }),
    ).toMatchObject({ contactName: null, maxAttachmentMB: 8 });
  });

  it.each([
    ["null", null],
    ["a string", "http://x.test"],
    ["no webhook", { contactName: "x" }],
    ["a non-string webhook", { webhookUrl: 42 }],
    ["a malformed URL", { webhookUrl: "not a url" }],
    ["plain http", { webhookUrl: "http://discord.com/api/webhooks/1/a" }],
    ["another host", { webhookUrl: "https://evil.test/api/webhooks/1/a" }],
    [
      "a lookalike host",
      { webhookUrl: "https://discord.com.evil.test/api/webhooks/1/a" },
    ],
    ["a missing token", { webhookUrl: "https://discord.com/api/webhooks/1/" }],
    [
      "the example placeholder",
      { webhookUrl: "https://discord.com/api/webhooks/<id>/<token>" },
    ],
  ])("rejects %s", (_, raw) => {
    expect(parseBugReportConfig(raw)).toBeNull();
  });
});

describe("isDiscordWebhookUrl", () => {
  it.each([
    "https://discord.com/api/webhooks/1/tok",
    "https://ptb.discord.com/api/webhooks/1/tok",
    "https://canary.discord.com/api/webhooks/1/tok",
    "https://discordapp.com/api/webhooks/1/tok",
  ])("accepts %s", (url) => expect(isDiscordWebhookUrl(url)).toBe(true));
});

describe("loadBugReportConfig", () => {
  it("prefers the Electron bridge", async () => {
    const fetchFn = vi.fn();
    const bridge = { getBugReportConfig: async () => valid };
    const config = await loadBugReportConfig({ fetchFn, bridge });
    expect(config.webhookUrl).toBe(valid.webhookUrl);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("falls back to HTTP when the bridge has nothing valid", async () => {
    const fetchFn = vi.fn(async () => jsonResponse(valid));
    const bridge = { getBugReportConfig: async () => null };
    const config = await loadBugReportConfig({ fetchFn, bridge });
    expect(config.contactName).toBe("QA team");
    expect(fetchFn).toHaveBeenCalledWith(CONFIG_PATH, { cache: "no-store" });
  });

  it("survives a bridge that throws", async () => {
    const bridge = {
      getBugReportConfig: async () => {
        throw new Error("ipc down");
      },
    };
    const fetchFn = async () => jsonResponse(valid);
    expect(await loadBugReportConfig({ fetchFn, bridge })).not.toBeNull();
  });

  it("ignores a bridge without the method", async () => {
    const fetchFn = async () => jsonResponse(valid);
    expect(await loadBugReportConfig({ fetchFn, bridge: {} })).not.toBeNull();
  });

  it("returns null on a 404", async () => {
    const fetchFn = async () => jsonResponse(null, false);
    expect(await loadBugReportConfig({ fetchFn, bridge: null })).toBeNull();
  });

  it("returns null when the network fails", async () => {
    const fetchFn = async () => {
      throw new TypeError("offline");
    };
    expect(await loadBugReportConfig({ fetchFn, bridge: null })).toBeNull();
  });

  it("uses the global fetch and bridge by default", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => jsonResponse(valid));
    try {
      expect((await loadBugReportConfig()).webhookUrl).toBe(valid.webhookUrl);
    } finally {
      globalThis.fetch = original;
    }
  });
});

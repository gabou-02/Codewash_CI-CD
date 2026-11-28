import { describe, it, expect, vi, afterEach } from "vitest";
import {
  buildDiscordMessage,
  buildDiscordPayload,
  MAX_DISCORD_FILES,
  sendToDiscord,
  truncate,
} from "./discord";

const WEBHOOK = "https://discord.com/api/webhooks/1/token";

const input = (overrides = {}) => ({
  createdAt: "2026-11-28T10:00:00.000Z",
  description: "Game froze @everyone",
  steps: "Win the math battle",
  reporterContact: "parent@example.test",
  context: {
    appVersion: "1.0.0",
    theme: "minecraft",
    language: "fr",
    profile: 2,
    profileName: "Lea",
    viewport: "1280x720",
  },
  logsText: "[t] ERROR boom",
  gameFiles: { language_v1: "fr" },
  screenshot: "data:image/png;base64,UE5H",
  attachments: [new File(["save"], "save.json")],
  ...overrides,
});

afterEach(() => {
  vi.useRealTimers();
});

describe("truncate", () => {
  it("keeps short text and marks the cut of long text", () => {
    expect(truncate("abc", 3)).toBe("abc");
    expect(truncate("abcd", 3)).toBe("ab…");
  });
});

describe("buildDiscordMessage", () => {
  it("sends the summary as payload_json and every file as files[n]", async () => {
    const form = buildDiscordMessage(input());
    const files = [...form.entries()].filter(([k]) => k !== "payload_json");
    expect(files.map(([key, file]) => [key, file.name])).toEqual([
      ["files[0]", "report.json"],
      ["files[1]", "logs.txt"],
      ["files[2]", "game-files.json"],
      ["files[3]", "screenshot.png"],
      ["files[4]", "save.json"],
    ]);

    const payload = JSON.parse(form.get("payload_json"));
    expect(payload.allowed_mentions).toEqual({ parse: [] });
    expect(payload.attachments[3]).toEqual({
      id: 3,
      filename: "screenshot.png",
    });
    const [embed] = payload.embeds;
    expect(embed.description).toBe("Game froze @everyone");
    expect(embed.timestamp).toBe("2026-11-28T10:00:00.000Z");
    expect(embed.image).toEqual({ url: "attachment://screenshot.png" });
    expect(embed.fields.map((f) => [f.name, f.value])).toEqual([
      ["Steps to reproduce", "Win the math battle"],
      ["Reporter", "parent@example.test"],
      ["Version", "1.0.0"],
      ["Theme", "minecraft"],
      ["Language", "fr"],
      ["Profile", "2 (Lea)"],
      ["Screen", "1280x720"],
    ]);

    const manifest = JSON.parse(await form.get("files[0]").text());
    expect(manifest.report.description).toBe("Game froze @everyone");
  });

  it("leaves out empty fields and the image when nothing was captured", () => {
    const form = buildDiscordMessage(
      input({
        steps: "",
        reporterContact: "",
        context: { profile: 1 },
        screenshot: null,
        attachments: [],
      }),
    );
    const [embed] = JSON.parse(form.get("payload_json")).embeds;
    expect(embed.image).toBeUndefined();
    expect(embed.fields).toEqual([
      { name: "Profile", value: "1 (?)", inline: true },
    ]);
  });

  it("never exceeds Discord's file limit", () => {
    const many = Array.from(
      { length: 12 },
      (_, i) => new File(["x"], `${i}.txt`),
    );
    const form = buildDiscordMessage(input({ attachments: many }));
    const files = [...form.keys()].filter((k) => k.startsWith("files["));
    expect(files).toHaveLength(MAX_DISCORD_FILES);
    expect(JSON.parse(form.get("payload_json")).attachments).toHaveLength(
      MAX_DISCORD_FILES,
    );
  });
});

describe("buildDiscordPayload", () => {
  it("cuts a long description to fit the embed", () => {
    const manifest = {
      createdAt: "t",
      report: { description: "x".repeat(5000) },
      environment: {},
    };
    const [embed] = buildDiscordPayload(manifest, []).embeds;
    expect(embed.description).toHaveLength(3000);
  });
});

describe("sendToDiscord", () => {
  it("posts with wait=true and returns the message id", async () => {
    const form = new FormData();
    const fetchFn = vi.fn(async () => ({
      ok: true,
      json: async () => ({ id: "1234567890" }),
    }));
    expect(await sendToDiscord(WEBHOOK, form, { fetchFn })).toEqual({
      ok: true,
      reportId: "1234567890",
    });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe(`${WEBHOOK}?wait=true`);
    expect(init.method).toBe("POST");
    expect(init.body).toBe(form);
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("accepts a success without a readable body", async () => {
    const fetchFn = async () => ({
      ok: true,
      json: async () => {
        throw new SyntaxError("empty");
      },
    });
    expect(await sendToDiscord(WEBHOOK, null, { fetchFn })).toEqual({
      ok: true,
      reportId: null,
    });
  });

  it("reports an HTTP error, such as a deleted webhook", async () => {
    const fetchFn = async () => ({ ok: false, status: 404 });
    expect(await sendToDiscord(WEBHOOK, null, { fetchFn })).toEqual({
      ok: false,
      error: "HTTP 404",
    });
  });

  it("reports a network error", async () => {
    const fetchFn = async () => {
      throw new TypeError("Failed to fetch");
    };
    expect(await sendToDiscord(WEBHOOK, null, { fetchFn })).toEqual({
      ok: false,
      error: "Failed to fetch",
    });
  });

  it("aborts after the timeout", async () => {
    vi.useFakeTimers();
    const fetchFn = (_, { signal }) =>
      new Promise((_, reject) =>
        signal.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        ),
      );
    const pending = sendToDiscord(WEBHOOK, null, { fetchFn, timeoutMs: 50 });
    await vi.advanceTimersByTimeAsync(50);
    expect(await pending).toEqual({ ok: false, error: "timeout" });
  });

  it("uses the global fetch by default", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 500 }));
    try {
      expect((await sendToDiscord(WEBHOOK, null)).error).toBe("HTTP 500");
    } finally {
      globalThis.fetch = original;
    }
  });
});

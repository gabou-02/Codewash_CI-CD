import { describe, it, expect, vi, afterEach } from "vitest";
import {
  blobToBase64,
  buildAttachmentParts,
  buildManifest,
  buildReportDownload,
  collectEnvironment,
  dataUrlToBlob,
  downloadText,
  REPORT_KIND,
  REPORT_SCHEMA_VERSION,
  splitBySize,
} from "./buildReport";

// "PNG" in base64, enough to check bytes survive the round trip.
const SCREENSHOT = "data:image/png;base64,UE5H";

const fullInput = () => ({
  createdAt: "2026-11-28T10:00:00.000Z",
  description: "Game froze",
  steps: "Win the math battle",
  reporterContact: "parent@example.test",
  context: { appVersion: "1.0.0", theme: "minecraft", profile: 2 },
  logsText: "[t] ERROR boom",
  gameFiles: { language_v1: "fr" },
  screenshot: SCREENSHOT,
  attachments: [
    new File(["save"], "save.json", { type: "application/json" }),
    new File(["raw"], "notes"),
  ],
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("dataUrlToBlob / blobToBase64", () => {
  it("round-trips a base64 data URL", async () => {
    const blob = dataUrlToBlob(SCREENSHOT);
    expect(blob.type).toBe("image/png");
    expect(await blob.text()).toBe("PNG");
    expect(await blobToBase64(blob)).toBe("UE5H");
  });

  it.each([null, undefined, "", "data:image/png,plain", "http://x/y.png"])(
    "returns null for %s",
    (value) => expect(dataUrlToBlob(value)).toBeNull(),
  );

  it("encodes blobs larger than one chunk", async () => {
    const bytes = new Uint8Array(0x8000 + 10).fill(65); // "A" * n
    const base64 = await blobToBase64(new Blob([bytes]));
    expect(atob(base64)).toBe("A".repeat(bytes.length));
  });
});

describe("splitBySize", () => {
  it("separates files over the limit", () => {
    const small = { name: "a", size: 1024 * 1024 };
    const big = { name: "b", size: 1024 * 1024 + 1 };
    expect(splitBySize([small, big], 1)).toEqual({
      accepted: [small],
      rejected: [big],
    });
  });
});

describe("collectEnvironment", () => {
  it("reads the browser description", () => {
    const win = {
      navigator: { userAgent: "UA", language: "fr-FR" },
      innerWidth: 1280,
      innerHeight: 720,
    };
    expect(collectEnvironment(win)).toEqual({
      userAgent: "UA",
      systemLanguage: "fr-FR",
      viewport: "1280x720",
    });
  });

  it("reads window by default", () => {
    vi.stubGlobal("window", {
      navigator: { userAgent: "UA", language: "en" },
      innerWidth: 1,
      innerHeight: 2,
    });
    expect(collectEnvironment().viewport).toBe("1x2");
  });
});

describe("buildAttachmentParts", () => {
  it("lists every included file with its role", () => {
    const parts = buildAttachmentParts(fullInput());
    expect(parts.map(({ field, name, type }) => [field, name, type])).toEqual([
      ["logs", "logs.txt", "text/plain"],
      ["gameFiles", "game-files.json", "application/json"],
      ["screenshot", "screenshot.png", "image/png"],
      ["attachment", "save.json", "application/json"],
      ["attachment", "notes", "application/octet-stream"],
    ]);
    expect(parts.every((p) => p.role.length > 0)).toBe(true);
  });

  it("leaves out what the reporter unticked", () => {
    expect(buildAttachmentParts({})).toEqual([]);
    expect(
      buildAttachmentParts({ screenshot: "not a data url", attachments: [] }),
    ).toEqual([]);
  });
});

describe("buildManifest", () => {
  it("documents the report and every file", () => {
    const input = fullInput();
    const manifest = buildManifest(input, buildAttachmentParts(input));
    expect(manifest).toMatchObject({
      kind: REPORT_KIND,
      schemaVersion: REPORT_SCHEMA_VERSION,
      createdAt: input.createdAt,
      report: {
        description: "Game froze",
        stepsToReproduce: "Win the math battle",
        reporterContact: "parent@example.test",
      },
      environment: input.context,
    });
    expect(manifest.about).toMatch(/files/);
    expect(manifest.files[0]).toEqual({
      name: "logs.txt",
      type: "text/plain",
      size: 14,
      role: expect.any(String),
    });
  });

  it("fills missing optional fields", () => {
    const manifest = buildManifest({ description: "x" }, []);
    expect(manifest.report).toEqual({
      description: "x",
      stepsToReproduce: "",
      reporterContact: "",
    });
    expect(manifest.environment).toEqual({});
    expect(manifest.files).toEqual([]);
  });
});

describe("buildReportDownload", () => {
  it("embeds every file in base64", async () => {
    const parsed = JSON.parse(await buildReportDownload(fullInput()));
    expect(parsed.kind).toBe(REPORT_KIND);
    expect(parsed.contents.map((c) => c.name)).toEqual([
      "logs.txt",
      "game-files.json",
      "screenshot.png",
      "save.json",
      "notes",
    ]);
    expect(atob(parsed.contents[2].base64)).toBe("PNG");
  });
});

describe("downloadText", () => {
  const fakeDom = () => {
    const link = { click: vi.fn(), remove: vi.fn() };
    const doc = {
      createElement: vi.fn(() => link),
      body: { appendChild: vi.fn() },
    };
    const url = {
      createObjectURL: vi.fn(() => "blob:1"),
      revokeObjectURL: vi.fn(),
    };
    return { link, doc, url };
  };

  it("clicks a temporary link and cleans up", () => {
    const { link, doc, url } = fakeDom();
    downloadText("r.json", "{}", { doc, url });
    expect(link).toMatchObject({ href: "blob:1", download: "r.json" });
    expect(doc.body.appendChild).toHaveBeenCalledWith(link);
    expect(link.click).toHaveBeenCalled();
    expect(link.remove).toHaveBeenCalled();
    expect(url.revokeObjectURL).toHaveBeenCalledWith("blob:1");
  });

  it("uses document and URL by default", () => {
    const { link, doc, url } = fakeDom();
    vi.stubGlobal("document", doc);
    vi.stubGlobal("URL", url);
    downloadText("r.json", "{}");
    expect(link.click).toHaveBeenCalled();
  });
});

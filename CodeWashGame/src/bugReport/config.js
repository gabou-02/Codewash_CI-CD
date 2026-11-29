/**
 * Where bug reports go: a Discord webhook, read at runtime so the destination
 * changes without touching the code (D24).
 *
 * Two sources, first valid one wins:
 * 1. The Electron bridge (electron/preload.cjs), which reads a
 *    bug-report.config.json placed next to the .exe, then the copy shipped in
 *    dist/. This is how a packaged build is re-pointed without a rebuild.
 * 2. ./bug-report.config.json fetched over HTTP: the copy from public/,
 *    served by Vite in development and by any web host.
 *
 * A missing or invalid config is not an error: the modal falls back to
 * "download the report and send it by hand".
 */

export const CONFIG_PATH = "./bug-report.config.json";
// Discord's free upload limit is 10 MB per file; keep a margin.
export const DEFAULT_MAX_ATTACHMENT_MB = 8;

// https://discord.com/api/webhooks/<id>/<token>, also on the ptb/canary and
// legacy discordapp.com hosts.
const WEBHOOK_URL =
  /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;

export const isDiscordWebhookUrl = (value) =>
  typeof value === "string" && WEBHOOK_URL.test(value);

/**
 * Validates a raw config object. Returns a normalised config, or null when
 * the webhook URL is unusable: a half-valid config must never send reports to
 * the wrong place.
 */
export const parseBugReportConfig = (raw) => {
  if (!raw || typeof raw !== "object" || !isDiscordWebhookUrl(raw.webhookUrl)) {
    return null;
  }

  const contactName =
    typeof raw.contactName === "string" && raw.contactName.trim() !== ""
      ? raw.contactName.trim()
      : null;

  const maxAttachmentMB =
    typeof raw.maxAttachmentMB === "number" && raw.maxAttachmentMB > 0
      ? raw.maxAttachmentMB
      : DEFAULT_MAX_ATTACHMENT_MB;

  return { webhookUrl: raw.webhookUrl, contactName, maxAttachmentMB };
};

const fromBridge = async (bridge) => {
  if (!bridge || typeof bridge.getBugReportConfig !== "function") return null;
  try {
    return parseBugReportConfig(await bridge.getBugReportConfig());
  } catch {
    return null;
  }
};

const fromHttp = async (fetchFn) => {
  try {
    const response = await fetchFn(CONFIG_PATH, { cache: "no-store" });
    if (!response.ok) return null;
    return parseBugReportConfig(await response.json());
  } catch {
    return null;
  }
};

export const loadBugReportConfig = async ({
  fetchFn = globalThis.fetch,
  bridge = globalThis.codewash,
} = {}) => (await fromBridge(bridge)) ?? (await fromHttp(fetchFn));

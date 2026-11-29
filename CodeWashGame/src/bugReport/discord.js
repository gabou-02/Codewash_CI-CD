/**
 * Posts a bug report to a Discord channel through a webhook (D24).
 *
 * One message per report: an embed with what the player wrote and where it
 * happened, the screenshot shown inline, and every file attached (report.json
 * with the full manifest, logs, save data, the player's own files).
 *
 * `?wait=true` makes Discord answer with the created message, so a success
 * here means the report really is in the channel: its message id is the
 * report id shown to the player.
 */
import { buildAttachmentParts, buildManifest } from "./buildReport";

// Discord accepts 10 files per message; the game attaches up to 4 itself.
export const MAX_DISCORD_FILES = 10;
export const MAX_USER_FILES = 6;
export const DEFAULT_TIMEOUT_MS = 30000;

const EMBED_COLOR = 0xef4444; // the red of the bug button

/** Cuts text to Discord's field limits, marking the cut. */
export const truncate = (text, max) =>
  text.length <= max ? text : `${text.slice(0, max - 1)}…`;

const field = (name, value, inline = false) => ({ name, value, inline });

/** The JSON part of the message: one embed summarising the report. */
export const buildDiscordPayload = (manifest, fileNames) => {
  const { report, environment: env } = manifest;
  const fields = [
    report.stepsToReproduce &&
      field("Steps to reproduce", truncate(report.stepsToReproduce, 1024)),
    report.reporterContact &&
      field("Reporter", truncate(report.reporterContact, 1024)),
    ...[
      ["Version", env.appVersion],
      ["Theme", env.theme],
      ["Language", env.language],
      ["Profile", env.profile && `${env.profile} (${env.profileName ?? "?"})`],
      ["Screen", env.viewport],
    ]
      .filter(([, value]) => value)
      .map(([name, value]) => field(name, String(value), true)),
  ].filter(Boolean);

  return {
    username: "CodeWash Bug Report",
    // Player text goes in the embed, and mentions are disabled: a report
    // containing "@everyone" must not ping the whole server.
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: "🐞 New bug report",
        description: truncate(report.description, 3000),
        color: EMBED_COLOR,
        timestamp: manifest.createdAt,
        fields,
        ...(fileNames.includes("screenshot.png") && {
          image: { url: "attachment://screenshot.png" },
        }),
      },
    ],
    attachments: fileNames.map((filename, id) => ({ id, filename })),
  };
};

/** The multipart body Discord expects: payload_json, then files[n]. */
export const buildDiscordMessage = (input) => {
  const parts = buildAttachmentParts(input);
  const manifest = buildManifest(input, parts);
  const reportFile = {
    name: "report.json",
    blob: new Blob([JSON.stringify(manifest, null, 2)], {
      type: "application/json",
    }),
  };
  const files = [reportFile, ...parts].slice(0, MAX_DISCORD_FILES);

  const form = new FormData();
  form.append(
    "payload_json",
    JSON.stringify(
      buildDiscordPayload(
        manifest,
        files.map((f) => f.name),
      ),
    ),
  );
  files.forEach(({ name, blob }, i) => form.append(`files[${i}]`, blob, name));
  return form;
};

/** Never throws: { ok, reportId } or { ok: false, error }. */
export const sendToDiscord = async (
  webhookUrl,
  form,
  { fetchFn = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {},
) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchFn(`${webhookUrl}?wait=true`, {
      method: "POST",
      body: form,
      signal: controller.signal,
    });
    if (!response.ok) return { ok: false, error: `HTTP ${response.status}` };
    const message = await response.json().catch(() => ({}));
    return { ok: true, reportId: message.id ?? null };
  } catch (error) {
    return {
      ok: false,
      error: error?.name === "AbortError" ? "timeout" : String(error?.message),
    };
  } finally {
    clearTimeout(timer);
  }
};

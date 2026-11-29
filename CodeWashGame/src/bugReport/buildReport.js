/**
 * Assembles a bug report (D24). The report documents itself: report.json
 * carries the reporter's text, the environment, and a manifest naming every
 * other file with its role, so whoever opens it needs no other doc.
 *
 * The same parts feed two outputs:
 * - discord.js: the message posted to the bug_report channel;
 * - buildReportDownload: one JSON file (attachments in base64), the fallback
 *   when nothing is configured or the network fails.
 */

export const REPORT_SCHEMA_VERSION = 1;
export const REPORT_KIND = "codewash-bug-report";

const ROLES = {
  logs: "Last console messages and uncaught errors, oldest first.",
  gameFiles:
    "Save data: every localStorage key of the game, values parsed as JSON when possible.",
  screenshot: "The game screen when the bug button was clicked.",
  attachment: "File added by the reporter.",
};

/** "data:image/png;base64,..." to a Blob, or null when it is not one. */
export const dataUrlToBlob = (dataUrl) => {
  const match = /^data:([^;,]+);base64,(.*)$/.exec(dataUrl ?? "");
  if (!match) return null;
  const binary = atob(match[2]);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new Blob([bytes], { type: match[1] });
};

export const blobToBase64 = async (blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const CHUNK = 0x8000; // String.fromCharCode has an argument limit
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
};

/** Splits user files into those under the size limit and the rest. */
export const splitBySize = (files, maxMB) => {
  const maxBytes = maxMB * 1024 * 1024;
  return {
    accepted: files.filter((file) => file.size <= maxBytes),
    rejected: files.filter((file) => file.size > maxBytes),
  };
};

/** What the reporter's machine looks like, read from `win`. */
export const collectEnvironment = (win = globalThis.window) => ({
  userAgent: win.navigator.userAgent,
  systemLanguage: win.navigator.language,
  viewport: `${win.innerWidth}x${win.innerHeight}`,
});

const part = (field, name, type, blob, role) => ({
  field,
  name,
  type,
  blob,
  role,
});

/** Every file of the report except report.json itself. */
export const buildAttachmentParts = ({
  logsText = null,
  gameFiles = null,
  screenshot = null,
  attachments = [],
}) => {
  const parts = [];
  if (logsText !== null) {
    const blob = new Blob([logsText], { type: "text/plain" });
    parts.push(part("logs", "logs.txt", "text/plain", blob, ROLES.logs));
  }
  if (gameFiles !== null) {
    const json = JSON.stringify(gameFiles, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    parts.push(
      part("gameFiles", "game-files.json", blob.type, blob, ROLES.gameFiles),
    );
  }
  const screenshotBlob = dataUrlToBlob(screenshot);
  if (screenshotBlob) {
    parts.push(
      part(
        "screenshot",
        "screenshot.png",
        screenshotBlob.type,
        screenshotBlob,
        ROLES.screenshot,
      ),
    );
  }
  for (const file of attachments) {
    const type = file.type || "application/octet-stream";
    parts.push(part("attachment", file.name, type, file, ROLES.attachment));
  }
  return parts;
};

export const buildManifest = (input, parts) => ({
  kind: REPORT_KIND,
  schemaVersion: REPORT_SCHEMA_VERSION,
  about:
    "CodeWash bug report. 'report' is what the player wrote, 'environment' " +
    "where it happened, 'files' lists every other file of this report.",
  createdAt: input.createdAt,
  report: {
    description: input.description,
    stepsToReproduce: input.steps ?? "",
    reporterContact: input.reporterContact ?? "",
  },
  environment: input.context ?? {},
  files: parts.map(({ name, type, blob, role }) => ({
    name,
    type,
    size: blob.size,
    role,
  })),
});

/** The whole report as one JSON string, attachments in base64. */
export const buildReportDownload = async (input) => {
  const parts = buildAttachmentParts(input);
  const manifest = buildManifest(input, parts);
  const contents = await Promise.all(
    parts.map(async ({ name, type, blob }) => ({
      name,
      type,
      base64: await blobToBase64(blob),
    })),
  );
  return JSON.stringify({ ...manifest, contents }, null, 2);
};

/** Saves `text` as a file through a temporary link. */
export const downloadText = (
  filename,
  text,
  { doc = globalThis.document, url = globalThis.URL } = {},
) => {
  const href = url.createObjectURL(
    new Blob([text], { type: "application/json" }),
  );
  const link = doc.createElement("a");
  link.href = href;
  link.download = filename;
  doc.body.appendChild(link);
  link.click();
  link.remove();
  url.revokeObjectURL(href);
};

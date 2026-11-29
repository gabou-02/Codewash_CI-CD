// Reception test against the real Discord channel (D24): answers "how do you
// test that the report has been received?".
//
// It posts a report built by the game's own code, reads the message back
// through the same webhook to check every file arrived, then deletes it so
// the channel stays clean.
//
// Needs the webhook URL, which is a secret, so it is skipped without it:
//   DISCORD_BUG_REPORT_WEBHOOK="https://discord.com/api/webhooks/..." npm test
// In CI it comes from the repository secret of the same name.
import { describe, it, expect } from "vitest";
import { buildDiscordMessage, sendToDiscord } from "./discord";

const WEBHOOK = process.env.DISCORD_BUG_REPORT_WEBHOOK;

describe.skipIf(!WEBHOOK)("Discord reception (live)", () => {
  it("delivers a complete report to the channel", async () => {
    const form = buildDiscordMessage({
      createdAt: new Date().toISOString(),
      description: "[automated test] reception check, deleted right away",
      steps: "Run discord.live.test.js",
      reporterContact: "",
      context: { appVersion: "test", theme: "minecraft", profile: 1 },
      logsText: "[t] INFO live test",
      gameFiles: { language_v1: "en" },
      screenshot: "data:image/png;base64,iVBORw0KGgo=",
      attachments: [new File(["save"], "save.json")],
    });

    const sent = await sendToDiscord(WEBHOOK, form);
    expect(sent).toMatchObject({ ok: true });
    expect(sent.reportId).toMatch(/^\d+$/);

    const messageUrl = `${WEBHOOK}/messages/${sent.reportId}`;
    try {
      const response = await fetch(messageUrl);
      expect(response.ok).toBe(true);
      const message = await response.json();
      expect(message.embeds[0].description).toContain("reception check");
      expect(message.attachments.map((a) => a.filename).sort()).toEqual([
        "game-files.json",
        "logs.txt",
        "report.json",
        "save.json",
      ]);
      // Discord moves the attachment the embed displays into the embed
      // itself: the screenshot is received, but not listed as an attachment.
      expect(new URL(message.embeds[0].image.url).pathname).toMatch(
        /\/screenshot\.png$/,
      );
    } finally {
      await fetch(messageUrl, { method: "DELETE" });
    }
  }, 30000);
});

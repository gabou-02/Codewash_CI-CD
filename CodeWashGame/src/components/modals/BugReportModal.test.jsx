// @vitest-environment jsdom
// Bug report form (D24): every I/O goes through injected deps, so these tests
// drive the real form with no network, storage or console.
import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import {
  render,
  screen,
  cleanup,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import BugReportModal from "./BugReportModal";
import { I18nProvider } from "../../i18n/I18nProvider";
import { LANGUAGE_STORAGE_KEY } from "../../i18n/storage";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const CONFIG = {
  webhookUrl: "https://discord.com/api/webhooks/1/token",
  contactName: "QA team",
  maxAttachmentMB: 1,
};
const SCREENSHOT = "data:image/png;base64,UE5H";

const makeDeps = (overrides = {}) => ({
  loadConfig: vi.fn(async () => CONFIG),
  send: vi.fn(async () => ({ ok: true, reportId: "r-42" })),
  getLogs: vi.fn(() => "[t] ERROR boom"),
  getGameFiles: vi.fn(() => ({ language_v1: "en" })),
  getEnvironment: vi.fn(() => ({ viewport: "1280x720" })),
  download: vi.fn(),
  now: () => new Date("2026-11-28T10:00:00.000Z"),
  ...overrides,
});

const storageWith = (language) => ({
  getItem: (key) => (key === LANGUAGE_STORAGE_KEY ? language : null),
  setItem: () => {},
});

const renderModal = ({ language = "en", ...props } = {}) => {
  const onClose = vi.fn();
  const deps = props.deps ?? makeDeps();
  render(
    <I18nProvider storage={storageWith(language)} systemLanguage="en-GB">
      <BugReportModal
        isOpen
        onClose={onClose}
        screenshot={SCREENSHOT}
        context={{ theme: "minecraft", profile: 1 }}
        {...props}
        deps={deps}
      />
    </I18nProvider>,
  );
  return { onClose, deps };
};

const describeBug = (text = "  The game froze  ") =>
  fireEvent.change(screen.getByLabelText(/what happened/i), {
    target: { value: text },
  });

/** Reads back the Discord message passed to send(). */
const sentForm = async (deps) => {
  const [webhookUrl, form] = deps.send.mock.calls[0];
  const files = [...form.entries()]
    .filter(([key]) => key.startsWith("files["))
    .map(([, file]) => file.name);
  const manifest = JSON.parse(await form.get("files[0]").text());
  return { webhookUrl, files, manifest };
};

describe("BugReportModal", () => {
  it("renders nothing when closed", () => {
    const { container } = render(
      <I18nProvider storage={storageWith("en")} systemLanguage="en-GB">
        <BugReportModal isOpen={false} onClose={() => {}} />
      </I18nProvider>,
    );
    expect(container.innerHTML).toBe("");
  });

  it("shows the form in English with the configured recipient", async () => {
    renderModal();
    expect(screen.getByRole("dialog", { name: "Report a bug" })).toBeDefined();
    expect(
      await screen.findByText("This report will be sent to QA team."),
    ).toBeDefined();
    expect(screen.getByAltText("Screenshot of the game")).toBeDefined();
  });

  it("is translated in French", async () => {
    renderModal({ language: "fr" });
    expect(
      screen.getByRole("dialog", { name: "Signaler un bug" }),
    ).toBeDefined();
    expect(
      await screen.findByRole("button", { name: "Envoyer" }),
    ).toBeDefined();
  });

  it("requires a description", async () => {
    const { deps } = renderModal();
    await screen.findByText(/QA team/);
    describeBug("   ");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(
      screen.getByText("Please describe the bug before sending."),
    ).toBeDefined();
    expect(deps.send).not.toHaveBeenCalled();

    describeBug("now it is described");
    expect(screen.queryByText(/describe the bug before/)).toBeNull();
  });

  it("sends a complete report and thanks the reporter", async () => {
    const { deps, onClose } = renderModal();
    await screen.findByText(/QA team/);
    describeBug();
    fireEvent.change(screen.getByLabelText(/make it happen again/i), {
      target: { value: " open math " },
    });
    fireEvent.change(screen.getByLabelText(/your email/i), {
      target: { value: " dad@example.test " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(
      await screen.findByText("Thank you! Report r-42 was received."),
    ).toBeDefined();
    const { webhookUrl, files, manifest } = await sentForm(deps);
    expect(webhookUrl).toBe(CONFIG.webhookUrl);
    expect(manifest.report).toEqual({
      description: "The game froze",
      stepsToReproduce: "open math",
      reporterContact: "dad@example.test",
    });
    expect(manifest.environment).toEqual({
      theme: "minecraft",
      profile: 1,
      viewport: "1280x720",
    });
    expect(manifest.createdAt).toBe("2026-11-28T10:00:00.000Z");
    expect(files).toEqual([
      "report.json",
      "logs.txt",
      "game-files.json",
      "screenshot.png",
    ]);

    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[1]);
    expect(onClose).toHaveBeenCalled();
  });

  it("shows a placeholder id when Discord gives none", async () => {
    const deps = makeDeps({ send: vi.fn(async () => ({ ok: true })) });
    renderModal({ deps });
    await screen.findByText(/QA team/);
    describeBug();
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText(/Report - was received/)).toBeDefined();
  });

  it("leaves out what the reporter unticks", async () => {
    const { deps } = renderModal();
    await screen.findByText(/QA team/);
    describeBug();
    fireEvent.click(screen.getByLabelText("Error logs"));
    fireEvent.click(screen.getByLabelText("Save data"));
    fireEvent.click(screen.getByLabelText(/^Screenshot/));
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await screen.findByText(/Thank you/);
    const { files } = await sentForm(deps);
    expect(files).toEqual(["report.json"]);
    expect(deps.getLogs).not.toHaveBeenCalled();
    expect(deps.getGameFiles).not.toHaveBeenCalled();
  });

  it("explains when no screenshot was taken", async () => {
    renderModal({ screenshot: null });
    expect(screen.getByText("No screenshot could be taken.")).toBeDefined();
    expect(screen.queryByLabelText(/^Screenshot/)).toBeNull();
  });

  it("opens before the capture ends, then shows it", async () => {
    let deliver;
    const pending = new Promise((resolve) => {
      deliver = resolve;
    });
    renderModal({ screenshot: pending });
    expect(screen.getByText("(capturing...)")).toBeDefined();
    expect(screen.getByLabelText(/^Screenshot/).checked).toBe(true);

    deliver(SCREENSHOT);
    expect(await screen.findByAltText("Screenshot of the game")).toBeDefined();
    expect(screen.queryByText("(capturing...)")).toBeNull();
  });

  it("waits for a capture still running before sending", async () => {
    let deliver;
    const pending = new Promise((resolve) => {
      deliver = resolve;
    });
    const { deps } = renderModal({ screenshot: pending });
    await screen.findByText(/QA team/);
    describeBug();
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(deps.send).not.toHaveBeenCalled();

    deliver(SCREENSHOT);
    await screen.findByText(/Thank you/);
    const { files } = await sentForm(deps);
    expect(files).toContain("screenshot.png");
  });

  it("explains when the capture fails after opening", async () => {
    renderModal({ screenshot: Promise.resolve(null) });
    expect(
      await screen.findByText("No screenshot could be taken."),
    ).toBeDefined();
  });

  it("ignores a capture that ends after closing", async () => {
    let deliver;
    const pending = new Promise((resolve) => {
      deliver = resolve;
    });
    renderModal({ screenshot: pending });
    cleanup();
    deliver(SCREENSHOT); // must not update an unmounted form
    await pending;
  });

  it("keeps the modal out of the screenshot", () => {
    renderModal();
    expect(
      screen.getByRole("dialog").closest("[data-bug-report]"),
    ).not.toBeNull();
  });

  it("adds files under the limit, rejects bigger ones, and removes them", async () => {
    const { deps } = renderModal();
    await screen.findByText(/QA team/);
    const input = document.querySelector('input[type="file"]');
    const small = new File(["ok"], "save.json");
    const big = new File([new Uint8Array(1024 * 1024 + 1)], "video.mp4");
    fireEvent.change(input, { target: { files: [small, big] } });

    expect(screen.getByText("save.json")).toBeDefined();
    expect(
      screen.getByText("video.mp4 is larger than 1 MB and was not added."),
    ).toBeDefined();

    const other = new File(["ok"], "other.png");
    fireEvent.change(input, { target: { files: [other] } });
    fireEvent.click(screen.getByRole("button", { name: "Remove save.json" }));
    expect(screen.queryByText("save.json")).toBeNull();
    expect(screen.queryByText(/video.mp4 is larger/)).toBeNull();

    describeBug();
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByText(/Thank you/);
    const { files } = await sentForm(deps);
    expect(files.slice(-1)).toEqual(["other.png"]);
  });

  it("refuses files beyond Discord's limit", async () => {
    renderModal();
    await screen.findByText(/QA team/);
    const input = document.querySelector('input[type="file"]');
    const files = (n, prefix) =>
      Array.from({ length: n }, (_, i) => new File(["x"], `${prefix}${i}.png`));
    fireEvent.change(input, { target: { files: files(5, "a") } });
    fireEvent.change(input, { target: { files: files(2, "b") } });

    expect(screen.getByText("b0.png")).toBeDefined();
    expect(
      screen.getByText("b1.png was not added: 6 files at most."),
    ).toBeDefined();
  });

  it("offers the download when sending fails", async () => {
    let finish;
    const deps = makeDeps({
      send: vi.fn(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      ),
    });
    renderModal({ deps });
    await screen.findByText(/QA team/);
    describeBug();
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const sending = screen.getByRole("button", { name: "Sending..." });
    expect(sending.disabled).toBe(true);
    await waitFor(() => expect(deps.send).toHaveBeenCalled());
    finish({ ok: false, error: "HTTP 500" });

    expect(
      await screen.findByText(/could not be sent \(HTTP 500\)/),
    ).toBeDefined();
    fireEvent.click(
      screen.getByRole("button", { name: "Download the report" }),
    );
    await waitFor(() => expect(deps.download).toHaveBeenCalled());
    const [filename, text] = deps.download.mock.calls[0];
    expect(filename).toBe("codewash-bug-report-2026-11-28T10-00-00-000Z.json");
    expect(JSON.parse(text).report.description).toBe("The game froze");
  });

  it("only offers the download when nothing is configured", async () => {
    const deps = makeDeps({ loadConfig: vi.fn(async () => null) });
    renderModal({ deps });
    expect(
      await screen.findByText(/No report destination is set up/),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "Send" }).disabled).toBe(true);
    expect(screen.getByText("Up to 6 files, 8 MB each.")).toBeDefined();
  });

  it("hides the recipient line when the config names nobody", async () => {
    const deps = makeDeps({
      loadConfig: vi.fn(async () => ({ ...CONFIG, contactName: null })),
    });
    renderModal({ deps });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Send" }).disabled).toBe(false),
    );
    expect(screen.queryByText(/will be sent to/)).toBeNull();
  });

  it("ignores a config that arrives after closing", async () => {
    let deliver;
    const deps = makeDeps({
      loadConfig: vi.fn(
        () =>
          new Promise((resolve) => {
            deliver = resolve;
          }),
      ),
    });
    renderModal({ deps });
    cleanup();
    deliver(CONFIG); // must not warn about updating an unmounted component
    await Promise.resolve();
  });

  it("closes with the X button, the backdrop and Escape", () => {
    const { onClose } = renderModal();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(document.querySelector(".backdrop-blur-sm"));
    fireEvent.keyDown(document, { key: "Enter" });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("works with the real dependencies by default", async () => {
    const onClose = vi.fn();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue({ ok: false });
    render(
      <I18nProvider storage={storageWith("en")} systemLanguage="en-GB">
        <BugReportModal isOpen onClose={onClose} />
      </I18nProvider>,
    );
    expect(
      await screen.findByText(/No report destination is set up/),
    ).toBeDefined();
    fetchSpy.mockRestore();

    // The download path runs the real collectors: logs, localStorage saves,
    // window environment, clock, and the temporary-link download.
    localStorage.setItem("language_v1", "en");
    const createObjectURL = vi.fn(() => "blob:report");
    // jsdom has no object URLs; add them for this test only.
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    describeBug();
    fireEvent.click(
      screen.getByRole("button", { name: "Download the report" }),
    );
    await waitFor(() => expect(click).toHaveBeenCalled());
    const report = JSON.parse(await createObjectURL.mock.calls[0][0].text());
    expect(report.environment.viewport).toMatch(/^\d+x\d+$/);
    expect(report.contents.map((c) => c.name)).toEqual([
      "logs.txt",
      "game-files.json",
    ]);
    click.mockRestore();
    delete URL.createObjectURL;
    delete URL.revokeObjectURL;
    localStorage.clear();
  });

  it("sends through the real transport by default", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce({ ok: true, json: async () => CONFIG })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: "real-1" }),
      });
    render(
      <I18nProvider storage={storageWith("en")} systemLanguage="en-GB">
        <BugReportModal isOpen onClose={() => {}} />
      </I18nProvider>,
    );
    await screen.findByText(/QA team/);
    describeBug();
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText(/Report real-1 was received/)).toBeDefined();
    expect(fetchSpy.mock.calls[1][0]).toBe(`${CONFIG.webhookUrl}?wait=true`);
    fetchSpy.mockRestore();
  });
});

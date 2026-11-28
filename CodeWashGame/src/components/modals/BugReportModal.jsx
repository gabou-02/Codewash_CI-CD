import React, { useEffect, useState } from "react";
import { Bug, Download, Paperclip, Send, X } from "lucide-react";
import { useTranslation } from "../../i18n/context";
import {
  DEFAULT_MAX_ATTACHMENT_MB,
  loadBugReportConfig,
} from "../../bugReport/config";
import { logCollector } from "../../bugReport/logCollector";
import { collectGameFiles } from "../../bugReport/gameFiles";
import {
  buildDiscordMessage,
  MAX_USER_FILES,
  sendToDiscord,
} from "../../bugReport/discord";
import {
  buildReportDownload,
  collectEnvironment,
  downloadText,
  splitBySize,
} from "../../bugReport/buildReport";

/**
 * Bug report form (D24). Sends a self-documented report (text, logs, save
 * data, screenshot, user files) to the Discord webhook in bug-report.config.json,
 * and falls back to a downloadable file when that is impossible.
 *
 * Every I/O dependency is a prop with a real default, so the tests drive the
 * form without network, storage or console.
 */
const defaultDeps = {
  loadConfig: () => loadBugReportConfig(),
  send: sendToDiscord,
  getLogs: () => logCollector.toText(),
  getGameFiles: () => collectGameFiles(),
  getEnvironment: () => collectEnvironment(),
  download: downloadText,
  now: () => new Date(),
};

const fieldClass =
  "w-full bg-stone-800 border-2 border-stone-600 rounded-lg p-2 text-stone-100 text-base focus:border-slate-300 outline-none";

const isPromise = (value) => typeof value?.then === "function";

/**
 * `screenshot` is a data URL, null, or a promise of either: in a browser the
 * capture takes seconds and the form opens without waiting for it.
 */
const BugReportForm = ({ onClose, screenshot, context, deps }) => {
  const { t } = useTranslation();
  const [shot, setShot] = useState(() =>
    isPromise(screenshot)
      ? { pending: true, value: null }
      : { pending: false, value: screenshot },
  );
  const [config, setConfig] = useState(undefined); // undefined = loading
  const [description, setDescription] = useState("");
  const [steps, setSteps] = useState("");
  const [reporterContact, setReporterContact] = useState("");
  const [include, setInclude] = useState({
    logs: true,
    gameFiles: true,
    screenshot: screenshot !== null,
  });
  const [attachments, setAttachments] = useState([]);
  const [rejected, setRejected] = useState([]);
  const [status, setStatus] = useState({ state: "idle" });
  const [showRequired, setShowRequired] = useState(false);

  useEffect(() => {
    if (!isPromise(screenshot)) return undefined;
    let cancelled = false;
    screenshot.then((value) => {
      if (!cancelled) setShot({ pending: false, value });
    });
    return () => {
      cancelled = true;
    };
  }, [screenshot]);

  // Depends on loadConfig alone: `deps` is a new object on every render.
  const { loadConfig } = deps;
  useEffect(() => {
    let cancelled = false;
    loadConfig().then((loaded) => {
      if (!cancelled) setConfig(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [loadConfig]);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const maxMB = config?.maxAttachmentMB ?? DEFAULT_MAX_ATTACHMENT_MB;

  const toggle = (key) =>
    setInclude((prev) => ({ ...prev, [key]: !prev[key] }));

  // Each refused file keeps the translation key explaining why.
  const addFiles = (event) => {
    const { accepted, rejected: tooBig } = splitBySize(
      Array.from(event.target.files),
      maxMB,
    );
    const free = MAX_USER_FILES - attachments.length;
    setAttachments([...attachments, ...accepted.slice(0, free)]);
    setRejected([
      ...tooBig.map((file) => ({ name: file.name, reason: "tooLarge" })),
      ...accepted
        .slice(free)
        .map((file) => ({ name: file.name, reason: "tooMany" })),
    ]);
    event.target.value = "";
  };

  const removeFile = (index) =>
    setAttachments((prev) => prev.filter((_, i) => i !== index));

  // Waits for a capture still running: sending never drops the screenshot.
  const buildInput = async () => ({
    createdAt: deps.now().toISOString(),
    description: description.trim(),
    steps: steps.trim(),
    reporterContact: reporterContact.trim(),
    context: { ...context, ...deps.getEnvironment() },
    logsText: include.logs ? deps.getLogs() : null,
    gameFiles: include.gameFiles ? deps.getGameFiles() : null,
    screenshot: include.screenshot ? await screenshot : null,
    attachments,
  });

  const handleSend = async (event) => {
    event.preventDefault();
    if (description.trim() === "") {
      setShowRequired(true);
      return;
    }
    setStatus({ state: "sending" });
    const result = await deps.send(
      config.webhookUrl,
      buildDiscordMessage(await buildInput()),
    );
    setStatus(
      result.ok
        ? { state: "sent", reportId: result.reportId }
        : { state: "error", error: result.error },
    );
  };

  const handleDownload = async () => {
    const input = await buildInput();
    const stamp = input.createdAt.replace(/[:.]/g, "-");
    deps.download(
      `codewash-bug-report-${stamp}.json`,
      await buildReportDownload(input),
    );
  };

  if (status.state === "sent") {
    return (
      <div className="flex flex-col items-center text-center gap-6">
        <p role="status" className="text-xl text-green-400">
          {t("bugReport.sent", { id: status.reportId ?? "-" })}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="bg-stone-700 hover:bg-stone-600 text-white px-6 py-2 rounded-lg"
        >
          {t("bugReport.close")}
        </button>
      </div>
    );
  }

  const sending = status.state === "sending";
  const canSend = Boolean(config) && !sending;

  return (
    <form onSubmit={handleSend} className="flex flex-col gap-4 text-left">
      <p className="text-stone-400 text-base">{t("bugReport.intro")}</p>
      {config === null && (
        <p className="text-amber-400 text-sm">{t("bugReport.noConfig")}</p>
      )}
      {config?.contactName && (
        <p className="text-stone-400 text-sm">
          {t("bugReport.recipient", { contact: config.contactName })}
        </p>
      )}

      <label className="flex flex-col gap-1 text-stone-200">
        {t("bugReport.description")}
        <textarea
          className={fieldClass}
          rows={3}
          value={description}
          placeholder={t("bugReport.descriptionPlaceholder")}
          onChange={(e) => {
            setDescription(e.target.value);
            setShowRequired(false);
          }}
        />
      </label>
      {showRequired && (
        <p role="alert" className="text-red-400 text-sm">
          {t("bugReport.descriptionRequired")}
        </p>
      )}

      <label className="flex flex-col gap-1 text-stone-200">
        {t("bugReport.steps")}
        <textarea
          className={fieldClass}
          rows={3}
          value={steps}
          placeholder={t("bugReport.stepsPlaceholder")}
          onChange={(e) => setSteps(e.target.value)}
        />
      </label>

      <label className="flex flex-col gap-1 text-stone-200">
        {t("bugReport.contact")}
        <input
          className={fieldClass}
          type="text"
          value={reporterContact}
          onChange={(e) => setReporterContact(e.target.value)}
        />
      </label>

      <fieldset className="flex flex-col gap-1 text-stone-200">
        <legend className="mb-1">{t("bugReport.include")}</legend>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={include.logs}
            onChange={() => toggle("logs")}
          />
          {t("bugReport.includeLogs")}
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={include.gameFiles}
            onChange={() => toggle("gameFiles")}
          />
          {t("bugReport.includeGameFiles")}
        </label>
        {shot.pending || shot.value ? (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={include.screenshot}
              onChange={() => toggle("screenshot")}
            />
            {t("bugReport.includeScreenshot")}
            {shot.pending ? (
              <span className="text-stone-500 text-sm">
                {t("bugReport.screenshotPending")}
              </span>
            ) : (
              <img
                src={shot.value}
                alt={t("bugReport.screenshotAlt")}
                className="h-12 border border-stone-600 rounded"
              />
            )}
          </label>
        ) : (
          <p className="text-stone-500 text-sm">
            {t("bugReport.noScreenshot")}
          </p>
        )}
      </fieldset>

      <div className="flex flex-col gap-1 text-stone-200">
        <label className="flex items-center gap-2 cursor-pointer">
          <Paperclip size={18} />
          {t("bugReport.attachments")}
          <input type="file" multiple className="sr-only" onChange={addFiles} />
        </label>
        <p className="text-stone-500 text-sm">
          {t("bugReport.attachmentsHint", {
            count: MAX_USER_FILES,
            max: maxMB,
          })}
        </p>
        <ul className="text-sm">
          {attachments.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="flex items-center gap-2"
            >
              {file.name}
              <button
                type="button"
                onClick={() => removeFile(index)}
                aria-label={t("bugReport.removeAttachment", {
                  name: file.name,
                })}
                className="text-stone-400 hover:text-white"
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
        {rejected.map(({ name, reason }) => (
          <p key={name} role="alert" className="text-red-400 text-sm">
            {t(`bugReport.${reason}`, {
              name,
              max: maxMB,
              count: MAX_USER_FILES,
            })}
          </p>
        ))}
      </div>

      {status.state === "error" && (
        <p role="alert" className="text-red-400 text-sm">
          {t("bugReport.error", { error: status.error })}
        </p>
      )}

      <div className="flex flex-wrap gap-3 justify-end">
        <button
          type="button"
          onClick={handleDownload}
          className="flex items-center gap-2 bg-stone-700 hover:bg-stone-600 text-white px-4 py-2 rounded-lg"
        >
          <Download size={18} />
          {t("bugReport.download")}
        </button>
        <button
          type="submit"
          disabled={!canSend}
          className="flex items-center gap-2 bg-red-700 hover:bg-red-600 disabled:opacity-50 text-white px-4 py-2 rounded-lg"
        >
          <Send size={18} />
          {sending ? t("bugReport.sending") : t("bugReport.send")}
        </button>
      </div>
    </form>
  );
};

const BugReportModal = ({
  isOpen,
  onClose,
  screenshot = null,
  context = {},
  deps = defaultDeps,
}) => {
  const { t } = useTranslation();
  if (!isOpen) return null;

  // The form is only mounted while open, so every opening starts blank.
  // data-bug-report keeps the whole modal out of the screenshot.
  return (
    <div
      data-bug-report
      className="fixed inset-0 z-50 flex items-center justify-center"
    >
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      ></div>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bug-report-title"
        className="relative bg-stone-900 border-4 border-stone-600 rounded-2xl p-6 w-full max-w-lg mx-4 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t("bugReport.close")}
          className="absolute top-4 right-4 text-gray-400 hover:text-white transition-colors"
        >
          <X size={24} />
        </button>
        <h2
          id="bug-report-title"
          className="flex items-center gap-3 text-2xl font-bold text-slate-300 uppercase tracking-wider mb-4"
        >
          <Bug size={28} className="text-red-400" />
          {t("bugReport.title")}
        </h2>
        <BugReportForm
          onClose={onClose}
          screenshot={screenshot}
          context={context}
          deps={{ ...defaultDeps, ...deps }}
        />
      </div>
    </div>
  );
};

export default BugReportModal;

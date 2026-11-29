// Bridge between the game page and the Electron main process (D24).
// Exposes exactly two calls, nothing else: the page keeps
// contextIsolation and no Node access.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("codewash", {
  // Bug report destination, read from bug-report.config.json (see main.cjs).
  getBugReportConfig: () => ipcRenderer.invoke("bug-report:get-config"),
  // PNG data URL of the game window, for the bug report screenshot.
  captureScreen: () => ipcRenderer.invoke("bug-report:capture"),
});

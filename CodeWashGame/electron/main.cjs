const { app, BrowserWindow, ipcMain } = require("electron");
const fs = require("fs");
const path = require("path");

// Bug report destination (D24). The first file found wins:
// 1. next to the portable .exe, so an admin re-points reports without a rebuild;
// 2. next to the unpacked executable (installed or dev builds);
// 3. the default copy shipped in dist/ (from public/).
function bugReportConfigCandidates() {
  return [process.env.PORTABLE_EXECUTABLE_DIR, path.dirname(app.getPath("exe"))]
    .filter(Boolean)
    .map((dir) => path.join(dir, "bug-report.config.json"))
    .concat(path.join(__dirname, "../dist/bug-report.config.json"));
}

function readBugReportConfig() {
  for (const file of bugReportConfigCandidates()) {
    try {
      return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      // missing or invalid: try the next one
    }
  }
  return null;
}

ipcMain.handle("bug-report:get-config", () => readBugReportConfig());
ipcMain.handle("bug-report:capture", async (event) => {
  const image = await event.sender.capturePage();
  return image.isEmpty() ? null : image.toDataURL();
});

let mainWindow;

function createWindow() {
  // Create the browser window with appropriate size for the game
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, "preload.cjs"),
    },
    // Remove menu bar for cleaner experience
    autoHideMenuBar: true,
  });

  // Load the built game
  mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));

  // Prevent opening developer tools in production for a cleaner experience
  if (app.isPackaged) {
    mainWindow.webContents.on("before-input-event", (event, input) => {
      // Block F12 and common devtools shortcuts
      if (
        input.key === "F12" ||
        (input.control && input.shift && input.key === "I") ||
        (input.control && input.shift && input.key === "C")
      ) {
        event.preventDefault();
      }
    });
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

// Create window when Electron is ready
app.whenReady().then(createWindow);

// Quit when all windows are closed (Windows & Linux behavior)
app.on("window-all-closed", () => {
  // On macOS, apps typically stay active until user quits explicitly
  // But for a game meant for children, it's better to quit immediately
  app.quit();
});

app.on("activate", () => {
  // On macOS, re-create window when dock icon is clicked and no windows exist
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

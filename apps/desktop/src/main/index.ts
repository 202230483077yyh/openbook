import { app, shell, BrowserWindow } from "electron";
import { join } from "path";
import { electronApp, optimizer, is } from "@electron-toolkit/utils";
import { initDatabase, closeDatabase } from "./database/init.js";
import { registerIpcHandlers } from "./ipc/handlers.js";
import { mkdirSync, existsSync } from "fs";

let mainWindow: BrowserWindow | null = null;
let db: ReturnType<typeof initDatabase> | null = null;

function getStoragePath(): string {
  const storagePath = join(app.getPath("userData"), "openbook-data");
  if (!existsSync(storagePath)) {
    mkdirSync(storagePath, { recursive: true });
  }
  return storagePath;
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 15, y: 15 },
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.on("ready-to-show", () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: "deny" };
  });

  // Load the renderer
  if (is.dev && process.env["ELECTRON_RENDERER_URL"]) {
    mainWindow.loadURL(process.env["ELECTRON_RENDERER_URL"]);
  } else {
    mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
  }
}

app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId("com.openbook.app");

  // Register keyboard shortcut optimizer
  app.on("browser-window-created", (_, window) => {
    optimizer.watchWindowShortcuts(window);
  });

  // Initialize storage path
  const storagePath = getStoragePath();

  // Initialize database
  const dbPath = join(storagePath, "openbook.db");
  db = initDatabase(dbPath);
  console.log(`Database initialized at: ${dbPath}`);

  // Register IPC handlers
  registerIpcHandlers(db, storagePath);

  // Create main window
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  if (db) {
    closeDatabase(db);
    db = null;
  }
});

import { ipcMain, dialog, BrowserWindow } from "electron";
import type Database from "better-sqlite3";
import { IPC_CHANNELS } from "@openbook/shared";
import {
  PaperRepository,
  SessionRepository,
  MessageRepository,
  CacheEventRepository,
  SettingsRepository,
} from "../database/repositories.js";
import { PaperImportService } from "../services/paper-import.js";
import { ChatService } from "../services/chat.js";

/**
 * Register all IPC handlers for main <-> renderer communication.
 */
export function registerIpcHandlers(db: Database.Database, storagePath: string): void {
  const paperRepo = new PaperRepository(db);
  const sessionRepo = new SessionRepository(db);
  const messageRepo = new MessageRepository(db);
  const cacheEventRepo = new CacheEventRepository(db);
  const settingsRepo = new SettingsRepository(db);

  const paperImport = new PaperImportService(paperRepo, storagePath);
  const chatService = new ChatService(sessionRepo, messageRepo, cacheEventRepo, settingsRepo);

  // ── Paper operations ──

  ipcMain.handle(IPC_CHANNELS.PAPER_IMPORT, async (_event, filePath: string) => {
    return paperImport.importPdf(filePath);
  });

  ipcMain.handle(IPC_CHANNELS.PAPER_LIST, () => {
    return paperRepo.listAll();
  });

  ipcMain.handle(IPC_CHANNELS.PAPER_GET, (_event, id: string) => {
    return paperRepo.getById(id);
  });

  ipcMain.handle(IPC_CHANNELS.PAPER_DELETE, (_event, id: string) => {
    paperRepo.delete(id);
    return { success: true };
  });

  ipcMain.handle(IPC_CHANNELS.PAPER_GET_PDF_PATH, (_event, id: string) => {
    return paperRepo.getPdfPath(id);
  });

  // ── Session operations ──

  ipcMain.handle(
    IPC_CHANNELS.SESSION_CREATE,
    (_event, params: { paperId: string | null; provider: string | null; model: string | null; cacheMode: string }) => {
      return sessionRepo.create(params);
    }
  );

  ipcMain.handle(IPC_CHANNELS.SESSION_LIST, () => {
    return sessionRepo.listAll();
  });

  ipcMain.handle(IPC_CHANNELS.SESSION_GET, (_event, id: string) => {
    return sessionRepo.getById(id);
  });

  ipcMain.handle(IPC_CHANNELS.SESSION_MESSAGES, (_event, sessionId: string) => {
    return messageRepo.listBySession(sessionId);
  });

  // ── Chat operations ──

  ipcMain.handle(
    IPC_CHANNELS.CHAT_SEND,
    async (_event, params: { sessionId: string; text: string; selectedText?: string }) => {
      return chatService.send(params);
    }
  );

  // Streaming chat — sends events to the renderer via webContents
  ipcMain.handle(
    IPC_CHANNELS.CHAT_STREAM,
    async (event, params: { sessionId: string; text: string; selectedText?: string }) => {
      const window = BrowserWindow.fromWebContents(event.sender);
      if (!window) return;

      try {
        for await (const streamEvent of chatService.stream(params)) {
          window.webContents.send(IPC_CHANNELS.CHAT_STREAM_EVENT, streamEvent);
        }
      } catch (error) {
        window.webContents.send(IPC_CHANNELS.CHAT_STREAM_EVENT, {
          type: "done",
          result: {
            content: `Error: ${error instanceof Error ? error.message : "Unknown error"}`,
            usage: { inputTokens: 0, outputTokens: 0 },
            finishReason: "error",
          },
        });
      }
    }
  );

  // ── Settings operations ──

  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, (_event, key: string) => {
    return settingsRepo.get(key);
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_SET, (_event, key: string, value: string) => {
    settingsRepo.set(key, value);
    return { success: true };
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET_PROVIDERS, () => {
    const all = settingsRepo.getAll();
    const providers: Record<string, unknown>[] = [];

    // Extract provider configs from settings
    for (const [key, value] of Object.entries(all)) {
      if (key.startsWith("provider_") && key.endsWith("_api_key")) {
        const providerName = key.replace("provider_", "").replace("_api_key", "");
        providers.push({
          provider: providerName,
          apiKey: value ? "configured" : "", // Don't expose raw key to renderer
          enabled: !!value,
        });
      }
    }

    return providers;
  });

  ipcMain.handle(
    IPC_CHANNELS.SETTINGS_SET_PROVIDER,
    (_event, provider: string, apiKey: string, baseUrl?: string) => {
      settingsRepo.set(`provider_${provider}_api_key`, apiKey);
      if (baseUrl) {
        settingsRepo.set(`provider_${provider}_base_url`, baseUrl);
      }
      return { success: true };
    }
  );

  // ── Cache telemetry ──

  ipcMain.handle(IPC_CHANNELS.CACHE_STATS, (_event, sessionId?: string) => {
    return cacheEventRepo.getStats(sessionId);
  });

  // ── File dialog ──

  ipcMain.handle(IPC_CHANNELS.OPEN_FILE_DIALOG, async () => {
    const result = await dialog.showOpenDialog({
      properties: ["openFile", "multiSelections"],
      filters: [{ name: "PDF Files", extensions: ["pdf"] }],
    });
    return result.filePaths;
  });
}

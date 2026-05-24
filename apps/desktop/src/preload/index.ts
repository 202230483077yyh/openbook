import { contextBridge, ipcRenderer } from "electron";
import { IPC_CHANNELS } from "@openbook/shared";

/**
 * Preload script — exposes a typed API to the renderer process.
 * All IPC communication goes through this bridge.
 */
const api = {
  // Paper operations
  paper: {
    import: (filePath: string) => ipcRenderer.invoke(IPC_CHANNELS.PAPER_IMPORT, filePath),
    list: () => ipcRenderer.invoke(IPC_CHANNELS.PAPER_LIST),
    get: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.PAPER_GET, id),
    delete: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.PAPER_DELETE, id),
    getPdfPath: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.PAPER_GET_PDF_PATH, id),
  },

  // Session operations
  session: {
    create: (params: {
      paperId: string | null;
      provider: string | null;
      model: string | null;
      cacheMode: string;
    }) => ipcRenderer.invoke(IPC_CHANNELS.SESSION_CREATE, params),
    list: () => ipcRenderer.invoke(IPC_CHANNELS.SESSION_LIST),
    get: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.SESSION_GET, id),
    messages: (sessionId: string) => ipcRenderer.invoke(IPC_CHANNELS.SESSION_MESSAGES, sessionId),
  },

  // Chat operations
  chat: {
    send: (params: { sessionId: string; text: string; selectedText?: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.CHAT_SEND, params),
    stream: (params: { sessionId: string; text: string; selectedText?: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.CHAT_STREAM, params),
    onStreamEvent: (callback: (event: unknown) => void) => {
      const handler = (_event: unknown, data: unknown) => callback(data);
      ipcRenderer.on(IPC_CHANNELS.CHAT_STREAM_EVENT, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.CHAT_STREAM_EVENT, handler);
      };
    },
  },

  // Settings
  settings: {
    get: (key: string) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET, key),
    set: (key: string, value: string) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_SET, key, value),
    getProviders: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET_PROVIDERS),
    setProvider: (provider: string, apiKey: string, baseUrl?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_SET_PROVIDER, provider, apiKey, baseUrl),
  },

  // Cache telemetry
  cache: {
    stats: (sessionId?: string) => ipcRenderer.invoke(IPC_CHANNELS.CACHE_STATS, sessionId),
  },

  // File operations
  dialog: {
    openFile: () => ipcRenderer.invoke(IPC_CHANNELS.OPEN_FILE_DIALOG),
  },
};

contextBridge.exposeInMainWorld("openbook", api);

export type OpenBookAPI = typeof api;

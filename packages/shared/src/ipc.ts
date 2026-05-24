/**
 * IPC channel definitions for Electron main <-> renderer communication.
 * Using typed channels to ensure type safety across the IPC boundary.
 */

export const IPC_CHANNELS = {
  // Paper operations
  PAPER_IMPORT: "paper:import",
  PAPER_LIST: "paper:list",
  PAPER_GET: "paper:get",
  PAPER_DELETE: "paper:delete",
  PAPER_GET_PDF_PATH: "paper:getPdfPath",

  // Session operations
  SESSION_CREATE: "session:create",
  SESSION_LIST: "session:list",
  SESSION_GET: "session:get",
  SESSION_MESSAGES: "session:messages",

  // Chat / Model Gateway
  CHAT_SEND: "chat:send",
  CHAT_STREAM: "chat:stream",
  CHAT_STREAM_EVENT: "chat:stream:event",
  CHAT_ABORT: "chat:abort",

  // Settings
  SETTINGS_GET: "settings:get",
  SETTINGS_SET: "settings:set",
  SETTINGS_GET_PROVIDERS: "settings:getProviders",
  SETTINGS_SET_PROVIDER: "settings:setProvider",

  // Cache telemetry
  CACHE_EVENTS_LIST: "cache:events:list",
  CACHE_STATS: "cache:stats",

  // File / system
  OPEN_FILE_DIALOG: "dialog:openFile",
  GET_APP_PATH: "app:getPath",
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

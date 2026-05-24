/**
 * Settings types for the application.
 */

import type { ProviderName } from "./model-gateway.js";

export type ProviderConfig = {
  provider: ProviderName;
  apiKey: string;
  baseUrl?: string;
  enabled: boolean;
};

export type AppSettings = {
  providers: ProviderConfig[];
  defaultProvider: ProviderName;
  defaultModel: string;
  theme: "light" | "dark" | "system";
  language: "en" | "zh";
  storagePath: string;
};

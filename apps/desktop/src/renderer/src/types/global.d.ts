import type { OpenBookAPI } from "../../preload/index";

declare global {
  interface Window {
    openbook: OpenBookAPI;
  }
}

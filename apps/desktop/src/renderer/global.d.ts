import type { OmniHostApi } from "../shared/contracts";

declare global {
  interface Window {
    readonly omniHost?: OmniHostApi;
  }
}

export {};


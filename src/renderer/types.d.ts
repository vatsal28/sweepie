import type { SweepieBridge } from '../preload/index';

declare global {
  interface Window {
    sweepie: SweepieBridge;
  }
}

export {};

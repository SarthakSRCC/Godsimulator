import type { OverlayId, ScenarioId, SimulationSpeed, WorldSnapshot } from "../../shared/contracts";

export interface WorldAdapter {
  readonly scenarioId: ScenarioId;
  start(onSnapshot: (snapshot: WorldSnapshot) => void, onError: (message: string) => void): void;
  play(): void;
  pause(): void;
  step(): void;
  setSpeed(speed: SimulationSpeed): void;
  setOverlay(overlay: OverlayId): void;
  raiseRidge(): void;
  saveOriginal(): void;
  reloadOriginal(): void;
  setCameraMode(mode: "automatic" | "manual"): void;
  dispose(): void;
}

export type WorldAdapterFactory = (scenarioId: ScenarioId) => WorldAdapter;


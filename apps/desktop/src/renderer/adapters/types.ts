import type { OverlayId, RidgeChoiceId, ScenarioId, SimulationSpeed, WorldSnapshot } from "../../shared/contracts";

export interface WorldAdapter {
  readonly scenarioId: ScenarioId;
  start(onSnapshot: (snapshot: WorldSnapshot) => void, onError: (message: string) => void): void;
  play(): void;
  pause(): void;
  step(): void;
  setSpeed(speed: SimulationSpeed): void;
  setOverlay(overlay: OverlayId): void;
  previewRidge(choice: RidgeChoiceId): void;
  cancelRidgePreview(): void;
  commitRidge(choice: RidgeChoiceId, checkpointId: string): void;
  tryAnotherHistory(): void;
  saveOriginal(): void;
  reloadOriginal(): void;
  setCameraMode(mode: "automatic" | "manual"): void;
  dispose(): void;
}

export type WorldAdapterFactory = (scenarioId: ScenarioId) => WorldAdapter;


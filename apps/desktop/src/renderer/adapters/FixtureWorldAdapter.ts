import type { WorkerCommand, WorkerMessage, ScenarioId, OverlayId, SimulationSpeed, WorldSnapshot } from "../../shared/contracts";
import type { WorldAdapter } from "./types";

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

export class FixtureWorldAdapter implements WorldAdapter {
  private worker?: Worker;
  private onSnapshot?: (snapshot: WorldSnapshot) => void;
  private onError?: (message: string) => void;

  constructor(readonly scenarioId: ScenarioId) {}

  start(onSnapshot: (snapshot: WorldSnapshot) => void, onError: (message: string) => void): void {
    this.onSnapshot = onSnapshot;
    this.onError = onError;
    this.worker = new Worker(new URL("../../workers/simulation.worker.ts", import.meta.url), { type: "module", name: `omniworld-${this.scenarioId}` });
    this.worker.addEventListener("message", this.handleMessage);
    this.worker.addEventListener("error", (event) => this.onError?.(event.message || "The simulation worker stopped unexpectedly."));
    this.send({ type: "configure", scenarioId: this.scenarioId });
  }

  private readonly handleMessage = (event: MessageEvent<WorkerMessage>): void => {
    if (event.data.type === "error") this.onError?.(event.data.message);
    else this.onSnapshot?.(deepFreeze(event.data.snapshot));
  };

  private send(command: WorkerCommand): void {
    if (!this.worker) throw new Error("The world adapter has not started.");
    this.worker.postMessage(command);
  }

  play(): void { this.send({ type: "play" }); }
  pause(): void { this.send({ type: "pause" }); }
  step(): void { this.send({ type: "step" }); }
  setSpeed(speed: SimulationSpeed): void { this.send({ type: "speed", speed }); }
  setOverlay(overlay: OverlayId): void { this.send({ type: "overlay", overlay }); }
  raiseRidge(): void { this.send({ type: "raise-ridge" }); }
  saveOriginal(): void { this.send({ type: "save-original" }); }
  reloadOriginal(): void { this.send({ type: "reload-original" }); }
  setCameraMode(mode: "automatic" | "manual"): void { this.send({ type: "camera", mode }); }

  dispose(): void {
    this.worker?.removeEventListener("message", this.handleMessage);
    this.worker?.terminate();
    this.worker = undefined;
  }
}

export const createFixtureWorldAdapter = (scenarioId: ScenarioId): WorldAdapter => new FixtureWorldAdapter(scenarioId);


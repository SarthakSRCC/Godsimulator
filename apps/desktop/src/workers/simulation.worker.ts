/// <reference lib="webworker" />
import type { OverlayId, ScenarioId, SimulationSpeed, WorkerCommand, WorkerMessage } from "../shared/contracts";
import { createFixtureSnapshot } from "../renderer/adapters/developmentFixtures";

let scenarioId: ScenarioId = "living-valley";
let tick = 0;
let paused = true;
let speed: SimulationSpeed = 1;
let overlay: OverlayId = "terrain";
let ridgeRaisedAtTick: number | undefined;
let presentationSequence = 0;

function emitSnapshot(): void {
  presentationSequence += 1;
  const message: WorkerMessage = {
    type: "snapshot",
    snapshot: createFixtureSnapshot(scenarioId, {
      tick,
      paused,
      speed,
      overlay,
      ridgeRaisedAtTick,
      presentationSequence,
      wallClockMilliseconds: performance.now()
    })
  };
  self.postMessage(message);
}

setInterval(() => {
  if (!paused) {
    tick += speed;
    emitSnapshot();
  }
}, 500);

self.addEventListener("message", (event: MessageEvent<WorkerCommand>) => {
  try {
    switch (event.data.type) {
      case "configure":
        scenarioId = event.data.scenarioId;
        tick = 0;
        paused = true;
        speed = 1;
        overlay = scenarioId === "living-valley" ? "terrain" : "income";
        ridgeRaisedAtTick = undefined;
        break;
      case "play":
        paused = false;
        break;
      case "pause":
        paused = true;
        break;
      case "step":
        paused = true;
        tick += 1;
        break;
      case "speed":
        speed = event.data.speed;
        break;
      case "overlay":
        overlay = event.data.overlay;
        break;
      case "raise-ridge":
        if (scenarioId !== "living-valley") throw new Error("Raise ridge is only valid in Living Valley.");
        if (ridgeRaisedAtTick === undefined) ridgeRaisedAtTick = tick;
        break;
    }
    emitSnapshot();
  } catch (error) {
    const message: WorkerMessage = { type: "error", message: error instanceof Error ? error.message : "Simulation worker failed." };
    self.postMessage(message);
  }
});

export {};


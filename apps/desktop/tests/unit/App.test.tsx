import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { App } from "../../src/renderer/App";
import type { WorldAdapter, WorldAdapterFactory } from "../../src/renderer/adapters/types";
import { createFixtureSnapshot } from "../../src/renderer/adapters/developmentFixtures";
import type { OmniHostApi, OverlayId, RecordingState, RidgeChoiceId, ScenarioId, SimulationSpeed, WorldSnapshot } from "../../src/shared/contracts";

const baseRecordingState: RecordingState = {
  status: "idle",
  health: "ready",
  elapsedMilliseconds: 0,
  droppedFrames: 0,
  encoder: { attached: false, name: "Test recorder", achievedSettings: "Metadata only" },
  message: "Ready"
};

function createHost(overrides: Partial<OmniHostApi> = {}): OmniHostApi {
  return {
    getRecordingState: vi.fn(async () => baseRecordingState),
    startRecording: vi.fn(async (): Promise<RecordingState> => ({ ...baseRecordingState, status: "recording", health: "degraded" })),
    stopRecording: vi.fn(async () => baseRecordingState),
    addBookmark: vi.fn(async (): Promise<RecordingState> => ({ ...baseRecordingState, status: "recording" })),
    openExportFolder: vi.fn(async () => ({ opened: true, message: "Opened" })),
    ...overrides
  };
}

class TestAdapter implements WorldAdapter {
  tick = 0;
  paused = true;
  speed: SimulationSpeed = 1;
  overlay: OverlayId;
  ridgeRaisedAtTick?: number;
  previewChoice?: RidgeChoiceId;
  choice?: RidgeChoiceId;
  sequence = 0;
  onSnapshot?: (snapshot: WorldSnapshot) => void;

  constructor(readonly scenarioId: ScenarioId) {
    this.overlay = scenarioId === "living-valley" ? "terrain" : "income";
  }

  start(onSnapshot: (snapshot: WorldSnapshot) => void): void { this.onSnapshot = onSnapshot; this.emit(); }
  play(): void { this.paused = false; this.emit(); }
  pause(): void { this.paused = true; this.emit(); }
  step(): void { this.paused = true; this.tick += 1; this.emit(); }
  setSpeed(speed: SimulationSpeed): void { this.speed = speed; this.emit(); }
  setOverlay(overlay: OverlayId): void { this.overlay = overlay; this.emit(); }
  previewRidge(choice: RidgeChoiceId): void { this.previewChoice = choice; this.emit(); }
  cancelRidgePreview(): void { this.previewChoice = undefined; this.emit(); }
  commitRidge(choice: RidgeChoiceId): void { this.choice = choice; this.previewChoice = undefined; this.ridgeRaisedAtTick = this.tick; this.emit(); }
  tryAnotherHistory(): void { this.choice = undefined; this.ridgeRaisedAtTick = undefined; this.emit(); }
  saveOriginal(): void { this.emit(); }
  reloadOriginal(): void { this.emit(); }
  setCameraMode(): void { this.emit(); }
  dispose(): void {}
  private emit(): void {
    this.sequence += 1;
    const snapshot = createFixtureSnapshot(this.scenarioId, {
      tick: this.tick,
      paused: this.paused,
      speed: this.speed,
      overlay: this.overlay,
      ridgeRaisedAtTick: this.ridgeRaisedAtTick,
      presentationSequence: this.sequence,
      wallClockMilliseconds: this.sequence * 20
    });
    this.onSnapshot?.(snapshot.ridge ? { ...snapshot, ridge: { ...snapshot.ridge, checkpointId: "test-checkpoint", previewChoice: this.previewChoice, choice: this.choice, raised: this.choice !== undefined && this.choice !== "leave-unchanged", raisedAtTick: this.ridgeRaisedAtTick } } : snapshot);
  }
}

function adapterHarness(): { factory: WorldAdapterFactory; adapters: TestAdapter[] } {
  const adapters: TestAdapter[] = [];
  return {
    adapters,
    factory: (scenarioId) => {
      const adapter = new TestAdapter(scenarioId);
      adapters.push(adapter);
      return adapter;
    }
  };
}

describe("OmniWorld first playable", () => {
  it("navigates from both playable entry points into a scenario", async () => {
    const user = userEvent.setup();
    const harness = adapterHarness();
    render(<App adapterFactory={harness.factory} host={createHost()} />);

    expect(screen.getByRole("button", { name: "Play Living Valley" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Play Reels vs Games" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Play Reels vs Games" }));

    expect(await screen.findByRole("heading", { name: "Reels vs Games" })).toBeVisible();
    expect(screen.getByText("Ranked short-form reels")).toBeVisible();
    expect(screen.getByText("Co-op and creator games")).toBeVisible();
    expect(document.title).toBe("Reels vs Games — OmniWorld");

    await user.click(screen.getByRole("button", { name: /Worlds/ }));
    expect(screen.getByRole("button", { name: "Play Living Valley" })).toBeVisible();
  });

  it("keeps pause, single-step and speed keyboard controls deterministic", async () => {
    const user = userEvent.setup();
    const harness = adapterHarness();
    render(<App adapterFactory={harness.factory} host={createHost()} />);
    await user.click(screen.getByRole("button", { name: "Play Living Valley" }));
    await screen.findByRole("heading", { name: "Living Valley" });

    await user.keyboard(" ");
    expect(screen.getByRole("button", { name: /Pause/ })).toBeVisible();
    await user.keyboard(" ");
    expect(screen.getByRole("button", { name: /Play/ })).toBeVisible();
    await user.keyboard(".");
    expect(screen.getAllByText("Tick 1").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /Play/ })).toBeVisible();
    await user.keyboard("4");
    expect(screen.getByRole("combobox", { name: "Simulation speed" })).toHaveValue("4");
    expect(harness.adapters[0]?.tick).toBe(1);
  });

  it("previews and commits a validated ridge choice", async () => {
    const user = userEvent.setup();
    const harness = adapterHarness();
    render(<App adapterFactory={harness.factory} host={createHost()} />);
    await user.click(screen.getByRole("button", { name: "Play Living Valley" }));
    await user.click(await screen.findByRole("button", { name: /Alder ridge/ }));
    await user.click(screen.getByRole("button", { name: "Confirm this history" }));
    expect(screen.getByText("Committed at tick 0; both histories now advance together.")).toBeVisible();
    expect(screen.getByText(/Values are measured on both independent worlds/)).toBeVisible();
  });

  it("shows recorder host failures without claiming success", async () => {
    const user = userEvent.setup();
    const harness = adapterHarness();
    const host = createHost({
      startRecording: vi.fn(async () => { throw new Error("Encoder service unavailable."); })
    });
    render(<App adapterFactory={harness.factory} host={host} />);
    await user.click(screen.getByRole("button", { name: "Play Reels vs Games" }));
    await user.click(await screen.findByRole("button", { name: "Run & Record" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Encoder service unavailable.");
    expect(screen.queryByText("Recording session started and the world is running.")).not.toBeInTheDocument();
    expect(harness.adapters[0]?.paused).toBe(true);
  });

  it("links chronicle entries to a resident inspector", async () => {
    const user = userEvent.setup();
    const harness = adapterHarness();
    render(<App adapterFactory={harness.factory} host={createHost()} />);
    await user.click(screen.getByRole("button", { name: "Play Reels vs Games" }));
    await user.click(await screen.findByRole("button", { name: /Paired cities cloned/ }));
    expect(screen.getByRole("heading", { name: "Aya Lumen" })).toBeVisible();
    expect(screen.getByText("resident-lumen-aya")).toBeVisible();
  });
});


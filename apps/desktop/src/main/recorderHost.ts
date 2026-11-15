import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { app, shell } from "electron";
import type { BookmarkInput, RecordingState, StartRecordingInput } from "../shared/contracts";

interface SessionManifest {
  readonly formatVersion: 1;
  readonly sessionId: string;
  readonly createdAt: string;
  readonly scenarioId: string;
  readonly branchId: string;
  readonly startingTick: number;
  readonly startingWorldYear: number;
  readonly recorder: "development-manifest";
  stoppedAt?: string;
}

const idleState = (): RecordingState => ({
  status: "idle",
  health: "ready",
  elapsedMilliseconds: 0,
  droppedFrames: 0,
  encoder: {
    attached: false,
    name: "Development manifest recorder",
    achievedSettings: "Metadata only — encoder adapter not attached"
  },
  message: "Ready to create a session manifest. No video encoder is attached."
});

export class RecorderHost {
  private state: RecordingState = idleState();
  private manifestPath?: string;

  getState(): RecordingState {
    if (this.state.status !== "recording" || !this.state.startedAt) {
      return this.state;
    }

    return {
      ...this.state,
      elapsedMilliseconds: Math.max(0, Date.now() - Date.parse(this.state.startedAt))
    };
  }

  async start(input: StartRecordingInput): Promise<RecordingState> {
    if (this.state.status === "recording" || this.state.status === "starting") {
      throw new Error("A recording session is already active.");
    }

    this.state = { ...idleState(), status: "starting", message: "Creating recording session…" };

    if (process.env.OMNIWORLD_FORCE_RECORDING_ERROR === "1") {
      this.state = {
        ...idleState(),
        status: "error",
        health: "unavailable",
        message: "Development fault: the recorder host rejected session creation."
      };
      throw new Error(this.state.message);
    }

    const sessionId = `rec-${randomUUID()}`;
    const startedAt = new Date().toISOString();
    const exportRoot = process.env.OMNIWORLD_TEST_EXPORT_ROOT ?? join(app.getPath("videos"), "OmniWorld");
    const outputFolder = join(exportRoot, sessionId);
    await mkdir(outputFolder, { recursive: true });

    const manifest: SessionManifest = {
      formatVersion: 1,
      sessionId,
      createdAt: startedAt,
      scenarioId: input.scenarioId,
      branchId: input.branchId,
      startingTick: input.tick,
      startingWorldYear: input.worldYear,
      recorder: "development-manifest"
    };

    this.manifestPath = join(outputFolder, "recording-session.json");
    await writeFile(this.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
    await writeFile(join(outputFolder, "bookmarks.ndjson"), "", "utf8");

    this.state = {
      status: "recording",
      health: "degraded",
      sessionId,
      outputFolder,
      startedAt,
      elapsedMilliseconds: 0,
      droppedFrames: 0,
      encoder: {
        attached: false,
        name: "Development manifest recorder",
        achievedSettings: "Metadata only — encoder adapter not attached"
      },
      message: "Session manifest is recording bookmarks; no video frames are being encoded."
    };
    return this.getState();
  }

  async stop(): Promise<RecordingState> {
    if (this.state.status !== "recording") {
      throw new Error("There is no active recording session to stop.");
    }

    this.state = { ...this.getState(), status: "stopping", message: "Finalizing session manifest…" };
    if (this.manifestPath) {
      const manifest = JSON.parse(await readFile(this.manifestPath, "utf8")) as SessionManifest;
      manifest.stoppedAt = new Date().toISOString();
      await writeFile(this.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
    }

    this.state = {
      ...this.state,
      status: "idle",
      health: "ready",
      message: "Session manifest finalized. No video was encoded."
    };
    return this.getState();
  }

  async addBookmark(input: BookmarkInput): Promise<RecordingState> {
    if (this.state.status !== "recording" || !this.state.outputFolder) {
      throw new Error("Start a recording session before adding a bookmark.");
    }

    const bookmark = {
      id: `bookmark-${randomUUID()}`,
      createdAt: new Date().toISOString(),
      presentationMilliseconds: this.getState().elapsedMilliseconds,
      ...input
    };
    await appendFile(join(this.state.outputFolder, "bookmarks.ndjson"), `${JSON.stringify(bookmark)}\n`, "utf8");
    this.state = { ...this.getState(), message: `Bookmark saved at world tick ${input.tick}.` };
    return this.getState();
  }

  async openExportFolder(): Promise<{ opened: boolean; message: string }> {
    const exportRoot = this.state.outputFolder ?? process.env.OMNIWORLD_TEST_EXPORT_ROOT ?? join(app.getPath("videos"), "OmniWorld");
    await mkdir(exportRoot, { recursive: true });
    const error = await shell.openPath(exportRoot);
    return error
      ? { opened: false, message: `Windows could not open the export folder: ${error}` }
      : { opened: true, message: "Export folder opened." };
  }
}


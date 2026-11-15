import { randomUUID } from "node:crypto";
import { statfs } from "node:fs/promises";
import { join } from "node:path";
import { discoverEncoder, estimateStorage, startSyntheticEncoder, type EncoderHandle } from "./encoder.js";
import { OfflineDirector, closeShot } from "./director.js";
import { LocalSessionIndex, type SessionMetadata } from "./session-index.js";
import type { BookmarkRecord, CameraShot, CameraState, Director, FrameSubmission, HistoricalEvent, RecorderConfig, RecordingHealth, SessionSummary, StorageEstimate } from "./types.js";

const DEFAULTS = {
  width: 1920,
  height: 1080,
  frameRate: 60,
  segmentSeconds: 60,
  videoBitrate: "12M",
  keyframeSeconds: 2,
  dramaThreshold: 75,
  shotHoldSeconds: 4,
} as const;

function sessionId(): string {
  return `session-${new Date().toISOString().replace(/[:.]/gu, "-")}-${randomUUID().slice(0, 8)}`;
}

export class CreatorSession {
  readonly id: string;
  readonly index: LocalSessionIndex;
  readonly storageEstimate: StorageEstimate;
  private readonly config: RecorderConfig & {
    width: number;
    height: number;
    frameRate: number;
    segmentSeconds: number;
    videoBitrate: string;
    keyframeSeconds: number;
    dramaThreshold: number;
    shotHoldSeconds: number;
  };
  private readonly director: Director;
  private encoder!: EncoderHandle;
  private metadata!: SessionMetadata;
  private state: RecordingHealth["state"] = "starting";
  private errors: string[] = [];
  private submittedFrames = 0;
  private droppedFrames = 0;
  private startedAt = performance.now();
  private lastFrameNumber = -1;
  private lastTick = 0;
  private lastPtsMs = 0;
  private lastCamera: CameraState = { mode: "world", visibleSubjectIds: [] };
  private manualCamera = false;
  private activeShot: CameraShot | undefined;
  private encoderSettled = false;
  private availableStorageBytes: number | undefined;

  private constructor(config: RecorderConfig, id: string, director: Director) {
    this.id = id;
    this.config = { ...DEFAULTS, ...config };
    this.director = director;
    this.index = new LocalSessionIndex(config.rootDirectory, id);
    this.storageEstimate = estimateStorage(config.syntheticDurationSeconds ?? 10 * 60 * 60, this.config.videoBitrate);
  }

  static async start(config: RecorderConfig, director?: Director): Promise<CreatorSession> {
    if (config.syntheticDurationSeconds !== undefined && config.syntheticDurationSeconds <= 0) throw new Error("syntheticDurationSeconds must be positive");
    const id = config.sessionId ?? sessionId();
    const selectedDirector = director ?? new OfflineDirector({ dramaThreshold: config.dramaThreshold ?? DEFAULTS.dramaThreshold, shotHoldSeconds: config.shotHoldSeconds ?? DEFAULTS.shotHoldSeconds });
    const session = new CreatorSession(config, id, selectedDirector);
    await session.begin();
    return session;
  }

  private async begin(): Promise<void> {
    const encoder = await discoverEncoder(this.config);
    const recordingConfig = {
      width: this.config.width,
      height: this.config.height,
      frameRate: this.config.frameRate,
      segmentSeconds: this.config.segmentSeconds,
      videoBitrate: this.config.videoBitrate,
      keyframeSeconds: this.config.keyframeSeconds,
      ...(this.config.syntheticDurationSeconds !== undefined ? { syntheticDurationSeconds: this.config.syntheticDurationSeconds } : {}),
      ...(this.config.realtime !== undefined ? { realtime: this.config.realtime } : {}),
    };
    this.metadata = {
      formatVersion: 1,
      id: this.id,
      branch: this.config.branch,
      seed: this.config.seed,
      createdAt: new Date().toISOString(),
      state: "recording",
      config: recordingConfig,
      encoder: { ffmpegPath: encoder.ffmpegPath, ffprobePath: encoder.ffprobePath, version: encoder.version, selectedVideoEncoder: encoder.selectedVideoEncoder },
      submittedFrames: 0,
      droppedFrames: 0,
      errors: [],
    };
    await this.index.initialize(this.metadata);
    const fileSystem = await statfs(this.index.sessionDirectory).catch(() => undefined);
    if (fileSystem) {
      this.availableStorageBytes = Number(fileSystem.bavail) * Number(fileSystem.bsize);
      if (this.availableStorageBytes < this.storageEstimate.totalBytes) {
        this.errors.push(`Estimated recording/export storage ${this.storageEstimate.totalBytes} bytes exceeds available storage ${this.availableStorageBytes} bytes.`);
      }
    }
    this.encoder = await startSyntheticEncoder(recordingConfig, encoder, this.index.segmentDirectory);
    this.encoder.completion.then(({ code, stderr }) => {
      this.encoderSettled = true;
      this.metadata.encoderExitCode = code;
      if (code !== 0 && this.state !== "stopping") {
        const error = `Encoder exited unexpectedly with code ${code}${stderr.trim() ? `: ${stderr.trim()}` : ""}`;
        this.errors.push(error);
        this.state = "error";
      }
    }).catch((error: unknown) => {
      this.encoderSettled = true;
      this.errors.push(error instanceof Error ? error.message : String(error));
      this.state = "error";
    });
    this.state = "recording";
  }

  async submitFrame(frame: FrameSubmission, tick: number): Promise<void> {
    if (this.state !== "recording" && this.state !== "error") throw new Error(`Cannot submit a frame while session is ${this.state}`);
    if (!Number.isInteger(frame.frameNumber) || frame.frameNumber < 0) throw new Error("frameNumber must be a non-negative integer");
    const skipped = Math.max(0, frame.frameNumber - this.lastFrameNumber - 1);
    this.droppedFrames += skipped;
    const ptsMs = frame.presentationTimestampMs ?? frame.frameNumber * 1000 / this.config.frameRate;
    const camera = frame.camera ?? this.lastCamera;
    await this.index.addFrame({ frameNumber: frame.frameNumber, presentationTimestampMs: ptsMs, tick, segmentOrdinal: Math.floor(ptsMs / (this.config.segmentSeconds * 1000)), camera, status: "captured" });
    this.submittedFrames += 1;
    this.lastFrameNumber = frame.frameNumber;
    this.lastTick = tick;
    this.lastPtsMs = ptsMs;
    this.lastCamera = camera;
  }

  async submitEvent(event: HistoricalEvent): Promise<void> {
    await this.index.addEvent(event);
    if (event.replayReference) await this.index.addReplayReference({ eventId: event.id, tick: event.replayReference.tick, checkpointId: event.replayReference.checkpointId, ...(event.replayReference.integrityHash ? { integrityHash: event.replayReference.integrityHash } : {}) });
    const decision = this.director.consider(event, {
      currentTick: this.lastTick,
      presentationTimestampMs: this.lastPtsMs,
      visibleSubjectIds: this.lastCamera.visibleSubjectIds ?? [],
      ...(this.activeShot ? { currentShot: this.activeShot } : {}),
    });
    if (decision.action === "follow") {
      if (this.activeShot) await this.index.addShot(closeShot(this.activeShot, this.lastTick, this.lastPtsMs));
      this.activeShot = {
        id: `shot-${event.id}`,
        startTick: this.lastTick,
        startPresentationTimestampMs: this.lastPtsMs,
        mode: "follow",
        ...(decision.subjectId ? { subjectId: decision.subjectId } : {}),
        reason: decision.reason,
        eventIds: [event.id],
        origin: "original",
        manualTakeover: false,
      };
    } else if (decision.action === "bookmark") {
      await this.addBookmark(`AUTO: ${event.title}`, [event.id], decision.needsReplay ? "replay" : "original", event.replayReference);
      if (decision.needsReplay) {
        await this.index.addShot({
          id: `shot-replay-${event.id}`,
          startTick: event.tick,
          endTick: event.tick,
          startPresentationTimestampMs: this.lastPtsMs,
          endPresentationTimestampMs: this.lastPtsMs,
          mode: "follow",
          ...(decision.subjectId ? { subjectId: decision.subjectId } : {}),
          reason: decision.reason,
          eventIds: [event.id],
          origin: "replay",
          manualTakeover: false,
        });
      }
    }
  }

  async bookmark(label: string): Promise<BookmarkRecord> { return this.addBookmark(label, [], "original"); }

  private async addBookmark(label: string, eventIds: string[], origin: "original" | "replay", replayReference?: HistoricalEvent["replayReference"]): Promise<BookmarkRecord> {
    const value: BookmarkRecord = {
      id: `bookmark-${randomUUID()}`,
      label,
      tick: this.lastTick,
      presentationTimestampMs: this.lastPtsMs,
      eventIds,
      origin,
      ...(replayReference ? { replayReference } : {}),
    };
    await this.index.addBookmark(value);
    return value;
  }

  async setManualCamera(active: boolean): Promise<void> {
    if (active === this.manualCamera) return;
    if (this.activeShot) {
      await this.index.addShot(closeShot(this.activeShot, this.lastTick, this.lastPtsMs));
      this.activeShot = undefined;
    }
    this.manualCamera = active;
    this.director.setManualCamera(active, this.lastTick, this.lastPtsMs);
    const shot: CameraShot = {
      id: `shot-manual-${randomUUID()}`,
      startTick: this.lastTick,
      endTick: this.lastTick,
      startPresentationTimestampMs: this.lastPtsMs,
      endPresentationTimestampMs: this.lastPtsMs,
      mode: active ? "manual" : "world",
      reason: active ? "Player took camera control" : "Player returned camera control",
      eventIds: [],
      origin: "original",
      manualTakeover: active,
    };
    await this.index.addShot(shot);
  }

  health(): RecordingHealth {
    const estimatedRemainingSeconds = this.config.syntheticDurationSeconds === undefined ? undefined : Math.max(0, this.config.syntheticDurationSeconds - this.lastPtsMs / 1000);
    const achievedFrameRate = this.submittedFrames > 1 && this.lastPtsMs > 0 ? (this.submittedFrames - 1) / (this.lastPtsMs / 1000) : 0;
    const estimatedRecordingRemainingBytes = estimatedRemainingSeconds === undefined || this.config.syntheticDurationSeconds === undefined
      ? undefined
      : Math.ceil(this.storageEstimate.recordingBytes * estimatedRemainingSeconds / this.config.syntheticDurationSeconds);
    return {
      state: this.state,
      encoder: {
        ffmpegPath: this.metadata.encoder.ffmpegPath,
        ffprobePath: this.metadata.encoder.ffprobePath,
        version: this.metadata.encoder.version,
        selectedVideoEncoder: this.metadata.encoder.selectedVideoEncoder,
        availableVideoEncoders: [this.metadata.encoder.selectedVideoEncoder],
      },
      submittedFrames: this.submittedFrames,
      droppedFrames: this.droppedFrames,
      achievedFrameRate,
      queueDepth: 0,
      errors: [...this.errors],
      ...(estimatedRemainingSeconds !== undefined ? { estimatedRemainingSeconds } : {}),
      ...(this.availableStorageBytes !== undefined ? { availableStorageBytes: this.availableStorageBytes } : {}),
      ...(estimatedRecordingRemainingBytes !== undefined ? { estimatedRecordingRemainingBytes } : {}),
    };
  }

  terminateEncoderForTest(): void { this.encoder.terminate(); }

  async stop(): Promise<SessionSummary> {
    if (this.state === "stopped") return this.summary();
    const previousState = this.state;
    this.state = "stopping";
    if (this.activeShot) {
      await this.index.addShot(closeShot(this.activeShot, this.lastTick, this.lastPtsMs));
      this.activeShot = undefined;
    }
    if (!this.encoderSettled) {
      if (this.config.syntheticDurationSeconds === undefined) this.encoder.requestStop();
      const result = await this.encoder.completion;
      this.metadata.encoderExitCode = result.code;
      if (result.code !== 0 && previousState !== "error") this.errors.push(`Encoder exited with code ${result.code}: ${result.stderr.trim()}`);
    }
    this.metadata = {
      ...this.metadata,
      stoppedAt: new Date().toISOString(),
      state: this.errors.length ? "interrupted" : "stopped",
      submittedFrames: this.submittedFrames,
      droppedFrames: this.droppedFrames,
      errors: [...this.errors],
    };
    await this.index.writeMetadata(this.metadata);
    this.state = this.errors.length ? "error" : "stopped";
    return this.summary();
  }

  private async summary(): Promise<SessionSummary> {
    const recovery = await this.index.recoverSegments();
    return { id: this.id, directory: this.index.sessionDirectory, health: this.health(), segments: recovery.segments, gaps: recovery.gaps };
  }
}

export function default1080p60Config(rootDirectory: string, branch: string, seed: string): RecorderConfig {
  return { rootDirectory, branch, seed, width: 1920, height: 1080, frameRate: 60, segmentSeconds: 60, keyframeSeconds: 2, videoBitrate: "12M" };
}

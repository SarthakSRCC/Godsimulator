import { join } from "node:path";
import { appendJsonLine, ensureDirectory, readJson, readJsonLines, writeJsonAtomic } from "./fs-utils.js";
import { scanSegments } from "./encoder.js";
import type { BookmarkRecord, CameraShot, FrameIndexEntry, HistoricalEvent, RecorderConfig, SegmentRecord } from "./types.js";

export interface SessionMetadata {
  formatVersion: 1;
  id: string;
  branch: string;
  seed: string;
  createdAt: string;
  stoppedAt?: string;
  state: "recording" | "stopped" | "interrupted" | "error";
  config: Required<Pick<RecorderConfig, "width" | "height" | "frameRate" | "segmentSeconds" | "videoBitrate" | "keyframeSeconds">> & Pick<RecorderConfig, "syntheticDurationSeconds" | "realtime">;
  encoder: { ffmpegPath: string; ffprobePath: string; version: string; selectedVideoEncoder: string };
  submittedFrames: number;
  droppedFrames: number;
  encoderExitCode?: number;
  errors: string[];
}

export class LocalSessionIndex {
  readonly sessionDirectory: string;
  readonly segmentDirectory: string;
  readonly exportDirectory: string;
  readonly metadataPath: string;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(rootDirectory: string, sessionId: string) {
    this.sessionDirectory = join(rootDirectory, sessionId);
    this.segmentDirectory = join(this.sessionDirectory, "segments");
    this.exportDirectory = join(this.sessionDirectory, "exports");
    this.metadataPath = join(this.sessionDirectory, "session.json");
  }

  async initialize(metadata: SessionMetadata): Promise<void> {
    await Promise.all([ensureDirectory(this.segmentDirectory), ensureDirectory(this.exportDirectory)]);
    await writeJsonAtomic(this.metadataPath, metadata);
  }

  enqueue(relativePath: string, value: unknown): Promise<void> {
    this.writeChain = this.writeChain.then(() => appendJsonLine(join(this.sessionDirectory, relativePath), value));
    return this.writeChain;
  }

  addFrame(value: FrameIndexEntry): Promise<void> { return this.enqueue("frames.jsonl", value); }
  addEvent(value: HistoricalEvent): Promise<void> { return this.enqueue("events.jsonl", value); }
  addShot(value: CameraShot): Promise<void> { return this.enqueue("shots.jsonl", value); }
  addBookmark(value: BookmarkRecord): Promise<void> { return this.enqueue("bookmarks.jsonl", value); }
  addReplayReference(value: { eventId: string; tick: number; checkpointId: string; integrityHash?: string }): Promise<void> { return this.enqueue("replays.jsonl", value); }

  async flush(): Promise<void> { await this.writeChain; }
  async readMetadata(): Promise<SessionMetadata> { return readJson<SessionMetadata>(this.metadataPath); }
  async writeMetadata(metadata: SessionMetadata): Promise<void> { await this.flush(); await writeJsonAtomic(this.metadataPath, metadata); }
  async frames(): Promise<FrameIndexEntry[]> { await this.flush(); return readJsonLines(join(this.sessionDirectory, "frames.jsonl")); }
  async events(): Promise<HistoricalEvent[]> { await this.flush(); return readJsonLines(join(this.sessionDirectory, "events.jsonl")); }
  async shots(): Promise<CameraShot[]> { await this.flush(); return readJsonLines(join(this.sessionDirectory, "shots.jsonl")); }
  async bookmarks(): Promise<BookmarkRecord[]> { await this.flush(); return readJsonLines(join(this.sessionDirectory, "bookmarks.jsonl")); }

  async recoverSegments(): Promise<{ segments: SegmentRecord[]; gaps: Array<{ startMs: number; endMs: number; reason: string }> }> {
    const metadata = await this.readMetadata();
    const segments = await scanSegments(this.segmentDirectory, metadata.encoder.ffprobePath, metadata.config.segmentSeconds);
    const frames = await this.frames();
    const expectedEndMs = frames.length ? Math.max(...frames.map((frame) => frame.presentationTimestampMs)) + 1000 / metadata.config.frameRate : 0;
    const gaps: Array<{ startMs: number; endMs: number; reason: string }> = [];
    let cursor = 0;
    for (const segment of segments) {
      if (segment.startPresentationTimestampMs > cursor + 1) gaps.push({ startMs: cursor, endMs: segment.startPresentationTimestampMs, reason: "missing segment" });
      if (segment.status !== "finalized") gaps.push({ startMs: segment.startPresentationTimestampMs, endMs: segment.endPresentationTimestampMs, reason: segment.probeError ?? "incomplete segment" });
      cursor = Math.max(cursor, segment.status === "finalized" ? segment.endPresentationTimestampMs : segment.startPresentationTimestampMs);
    }
    if (expectedEndMs > cursor + 1) gaps.push({ startMs: cursor, endMs: expectedEndMs, reason: "recorded frame index extends beyond finalized footage" });
    await Promise.all([
      writeJsonAtomic(join(this.sessionDirectory, "segments.json"), segments),
      writeJsonAtomic(join(this.sessionDirectory, "recovery.json"), { scannedAt: new Date().toISOString(), gaps }),
    ]);
    return { segments, gaps };
  }
}

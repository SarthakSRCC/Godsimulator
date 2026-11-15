export type CameraMode = "world" | "location" | "follow" | "orbit" | "manual";
export type FootageOrigin = "original" | "replay";

export interface RecorderConfig {
  rootDirectory: string;
  sessionId?: string;
  branch: string;
  seed: string;
  width?: number;
  height?: number;
  frameRate?: number;
  segmentSeconds?: number;
  videoBitrate?: string;
  keyframeSeconds?: number;
  encoderPath?: string;
  ffprobePath?: string;
  syntheticDurationSeconds?: number;
  realtime?: boolean;
  dramaThreshold?: number;
  shotHoldSeconds?: number;
}

export interface FrameSubmission {
  frameNumber: number;
  presentationTimestampMs?: number;
  camera?: CameraState;
}

export interface CameraState {
  mode: CameraMode;
  subjectId?: string;
  location?: { x: number; y: number };
  visibleSubjectIds?: string[];
}

export interface HistoricalEvent {
  id: string;
  tick: number;
  type: string;
  title: string;
  description: string;
  significance?: number;
  subjects: string[];
  location?: { x: number; y: number };
  contributingEventIds?: string[];
  observedChanges?: Record<string, string | number | boolean>;
  replayReference?: ReplayReference;
}

export interface ReplayReference {
  checkpointId: string;
  tick: number;
  integrityHash?: string;
}

export interface FrameIndexEntry {
  frameNumber: number;
  presentationTimestampMs: number;
  tick: number;
  segmentOrdinal: number;
  camera: CameraState;
  status: "captured" | "dropped";
}

export interface SegmentRecord {
  ordinal: number;
  path: string;
  startPresentationTimestampMs: number;
  endPresentationTimestampMs: number;
  status: "recording" | "finalized" | "incomplete" | "missing";
  durationSeconds?: number;
  sizeBytes?: number;
  probeError?: string;
}

export interface CameraShot {
  id: string;
  startTick: number;
  endTick?: number;
  startPresentationTimestampMs: number;
  endPresentationTimestampMs?: number;
  mode: CameraMode;
  subjectId?: string;
  reason: string;
  eventIds: string[];
  origin: FootageOrigin;
  manualTakeover: boolean;
}

export interface BookmarkRecord {
  id: string;
  label: string;
  tick: number;
  presentationTimestampMs: number;
  eventIds: string[];
  origin: FootageOrigin;
  replayReference?: ReplayReference;
}

export interface RecordingHealth {
  state: "starting" | "recording" | "stopping" | "stopped" | "error";
  encoder: EncoderDiscovery;
  submittedFrames: number;
  droppedFrames: number;
  achievedFrameRate: number;
  queueDepth: number;
  errors: string[];
  estimatedRemainingSeconds?: number;
  availableStorageBytes?: number;
  estimatedRecordingRemainingBytes?: number;
}

export interface EncoderDiscovery {
  ffmpegPath: string;
  ffprobePath: string;
  version: string;
  selectedVideoEncoder: string;
  availableVideoEncoders: string[];
}

export interface StorageEstimate {
  recordingBytes: number;
  masterBytes: number;
  temporaryBytes: number;
  totalBytes: number;
}

export interface SessionSummary {
  id: string;
  directory: string;
  health: RecordingHealth;
  segments: SegmentRecord[];
  gaps: Array<{ startMs: number; endMs: number; reason: string }>;
}

export interface ExportResult {
  sessionId: string;
  exportDirectory: string;
  masterPath: string;
  highlightPaths: string[];
  chapterPath: string;
  narratorPath: string;
  wikiPath: string;
  manifestPath: string;
  verifiedFiles: Array<{ path: string; durationSeconds?: number; sizeBytes: number }>;
}

export interface DirectorDecision {
  score: number;
  action: "hold" | "follow" | "bookmark" | "manual" | "ignore";
  eventId?: string;
  subjectId?: string;
  reason: string;
  needsReplay: boolean;
}

export interface Director {
  readonly kind: "offline" | "cloud";
  setManualCamera(active: boolean, tick: number, ptsMs: number): void;
  consider(event: HistoricalEvent, context: DirectorContext): DirectorDecision;
}

export interface DirectorContext {
  currentTick: number;
  presentationTimestampMs: number;
  visibleSubjectIds: string[];
  currentShot?: CameraShot;
}

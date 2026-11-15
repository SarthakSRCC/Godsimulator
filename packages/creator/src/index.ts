import { CreatorSession } from "./session.js";
import { exportIndexedSession } from "./exporter.js";
import { dirname } from "node:path";
import type { Director, RecorderConfig } from "./types.js";

const liveSessions = new Map<string, CreatorSession>();

export async function startSession(config: RecorderConfig, director?: Director): Promise<CreatorSession> {
  const session = await CreatorSession.start(config, director);
  liveSessions.set(session.id, session);
  return session;
}

export async function exportSession(id: string, rootDirectory?: string) {
  const active = liveSessions.get(id);
  const directory = rootDirectory ?? (active ? dirname(active.index.sessionDirectory) : undefined);
  if (!directory) throw new Error("rootDirectory is required when exporting a session not started in this process.");
  return exportIndexedSession(directory, id);
}

export { CreatorSession, default1080p60Config } from "./session.js";
export { OfflineDirector, CloudDirectorAdapter } from "./director.js";
export { LocalSessionIndex } from "./session-index.js";
export { discoverEncoder, estimateStorage, probeMedia, scanSegments } from "./encoder.js";
export { exportIndexedSession } from "./exporter.js";
export { inspectEncodedVideo, extractInspectionFrames } from "./verifier.js";
export type * from "./types.js";

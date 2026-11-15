import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  OfflineDirector,
  exportSession,
  inspectEncodedVideo,
  startSession,
} from "../dist/index.js";

async function tempRoot(name) { return mkdtemp(join(tmpdir(), `omniworld-${name}-`)); }

async function submitFrames(session, frameRate, seconds, camera = { mode: "world", visibleSubjectIds: [] }) {
  const count = Math.round(frameRate * seconds);
  for (let frame = 0; frame < count; frame += 1) await session.submitFrame({ frameNumber: frame, camera }, frame * 10);
}

function tinyConfig(rootDirectory, sessionId, overrides = {}) {
  return { rootDirectory, sessionId, branch: "test", seed: "fixed", width: 320, height: 180, frameRate: 10, segmentSeconds: 1, syntheticDurationSeconds: 2.4, videoBitrate: "500k", keyframeSeconds: 0.5, ...overrides };
}

test("normal stop finalizes segments and exports a playable master", async () => {
  const root = await tempRoot("normal");
  const session = await startSession(tinyConfig(root, "normal"));
  await submitFrames(session, 10, 2.4);
  await session.bookmark("Normal stop");
  const summary = await session.stop();
  assert.equal(summary.health.errors.length, 0);
  assert.ok(summary.segments.length >= 2);
  assert.ok(summary.segments.every((segment) => segment.status === "finalized"));
  const result = await exportSession(session.id);
  const inspection = await inspectEncodedVideo(summary.health.encoder.ffmpegPath, summary.health.encoder.ffprobePath, result.masterPath);
  assert.equal(inspection.width, 320);
  assert.equal(inspection.height, 180);
  assert.ok(inspection.frameRate > 9 && inspection.frameRate <= 10.1);
  assert.ok(inspection.decodedFrames >= 20);
  assert.ok(inspection.uniqueFrameHashes > 5);
  assert.equal(inspection.monotonicTimestamps, true);
});

test("encoder termination recovers finalized files and reports indexed footage gap", async () => {
  const root = await tempRoot("termination");
  const session = await startSession(tinyConfig(root, "terminated", { realtime: true, syntheticDurationSeconds: 6 }));
  await submitFrames(session, 10, 6);
  await new Promise((resolve) => setTimeout(resolve, 3000));
  session.terminateEncoderForTest();
  await new Promise((resolve) => setTimeout(resolve, 250));
  const summary = await session.stop();
  assert.ok(summary.segments.some((segment) => segment.status === "finalized"));
  assert.ok(summary.gaps.length > 0);
  assert.ok(summary.health.errors.some((error) => error.includes("Encoder exited")));
});

test("off-camera event produces replay bookmark and distinguishable replay shot", async () => {
  const root = await tempRoot("off-camera");
  const session = await startSession(tinyConfig(root, "off-camera", { syntheticDurationSeconds: 0.8 }));
  await submitFrames(session, 10, 0.8, { mode: "world", visibleSubjectIds: ["other"] });
  await session.submitEvent({ id: "event-hidden", tick: 70, type: "fire", title: "Hidden fire", description: "A fire started beyond the camera.", significance: 95, subjects: ["house-hidden"], replayReference: { checkpointId: "cp-1", tick: 69 } });
  await session.stop();
  const bookmarks = await session.index.bookmarks();
  const shots = await session.index.shots();
  assert.equal(bookmarks[0]?.origin, "replay");
  assert.equal(shots[0]?.origin, "replay");
  assert.equal(shots[0]?.eventIds[0], "event-hidden");
});

test("offline direction is deterministic, holds shots, follows visible subjects and respects takeover", () => {
  const event = { id: "e1", tick: 100, type: "migration", title: "Arrival", description: "Arrival", significance: 90, subjects: ["b", "a"] };
  const first = new OfflineDirector({ dramaThreshold: 75, shotHoldSeconds: 4 });
  const second = new OfflineDirector({ dramaThreshold: 75, shotHoldSeconds: 4 });
  const context = { currentTick: 100, presentationTimestampMs: 5000, visibleSubjectIds: ["a", "b"] };
  assert.deepEqual(first.consider(event, context), second.consider(event, context));
  assert.equal(first.consider(event, context).subjectId, "a");
  const held = first.consider({ ...event, id: "e2", tick: 101 }, { ...context, presentationTimestampMs: 6000, currentShot: { id: "shot", startTick: 90, startPresentationTimestampMs: 5000, mode: "follow", reason: "test", eventIds: [], origin: "original", manualTakeover: false } });
  assert.equal(held.action, "hold");
  first.setManualCamera(true, 102, 6100);
  assert.equal(first.consider({ ...event, id: "e3" }, context).action, "manual");
});

test("highlight crosses a source segment boundary and remains playable", async () => {
  const root = await tempRoot("boundary");
  const session = await startSession(tinyConfig(root, "boundary", { frameRate: 12, segmentSeconds: 1.5, syntheticDurationSeconds: 3.4 }));
  for (let frame = 0; frame < 41; frame += 1) {
    await session.submitFrame({ frameNumber: frame }, frame * 10);
    if (frame === 17) await session.bookmark("Cross boundary");
  }
  const summary = await session.stop();
  const result = await exportSession(session.id);
  assert.equal(result.highlightPaths.length, 1);
  const inspection = await inspectEncodedVideo(summary.health.encoder.ffmpegPath, summary.health.encoder.ffprobePath, result.highlightPaths[0]);
  assert.ok(inspection.durationSeconds > 2.5);
  assert.equal(inspection.monotonicTimestamps, true);
  const manifest = JSON.parse(await readFile(result.manifestPath, "utf8"));
  assert.ok(manifest.highlights[0].startMs < 1500 && manifest.highlights[0].endMs > 1500);
  assert.ok((await readdir(result.exportDirectory)).includes("chapters.txt"));
});

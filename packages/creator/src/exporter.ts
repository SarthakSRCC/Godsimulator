import { writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { ensureDirectory, writeJsonAtomic } from "./fs-utils.js";
import { probeMedia } from "./encoder.js";
import { runProcess } from "./process-utils.js";
import { LocalSessionIndex } from "./session-index.js";
import type { ExportResult } from "./types.js";

function concatLine(path: string): string {
  return `file '${resolve(path).replace(/\\/gu, "/").replace(/'/gu, "'\\''")}'`;
}

function safeName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/gu, "-").replace(/^-|-$/gu, "").slice(0, 48) || "highlight";
}

export async function exportIndexedSession(rootDirectory: string, sessionId: string): Promise<ExportResult> {
  const index = new LocalSessionIndex(rootDirectory, sessionId);
  const metadata = await index.readMetadata();
  const { segments, gaps } = await index.recoverSegments();
  const finalized = segments.filter((segment) => segment.status === "finalized");
  if (!finalized.length) throw new Error(`Session ${sessionId} has no finalized playable segments.`);
  await ensureDirectory(index.exportDirectory);
  const concatPath = join(index.exportDirectory, "segments.ffconcat");
  await writeFile(concatPath, `ffconcat version 1.0\n${finalized.map((segment) => concatLine(segment.path)).join("\n")}\n`, "utf8");
  const masterPath = join(index.exportDirectory, `${sessionId}-master.mp4`);
  let masterMode: "remux" | "reencode" = "remux";
  let masterResult = await runProcess(metadata.encoder.ffmpegPath, [
    "-hide_banner", "-loglevel", "warning", "-y", "-safe", "0", "-f", "concat", "-i", concatPath,
    "-map", "0:v:0", "-an", "-c", "copy", "-movflags", "+faststart", masterPath,
  ]);
  if (masterResult.code !== 0) {
    masterMode = "reencode";
    masterResult = await runProcess(metadata.encoder.ffmpegPath, [
      "-hide_banner", "-loglevel", "warning", "-y", "-safe", "0", "-f", "concat", "-i", concatPath,
      "-map", "0:v:0", "-an", "-c:v", metadata.encoder.selectedVideoEncoder,
      ...(metadata.encoder.selectedVideoEncoder === "libx264" ? ["-preset", "veryfast"] : []),
      "-pix_fmt", "yuv420p", "-fps_mode", "passthrough", "-movflags", "+faststart", masterPath,
    ]);
  }
  if (masterResult.code !== 0) throw new Error(`Master export failed: ${masterResult.stderr}`);
  const masterProbe = await probeMedia(metadata.encoder.ffprobePath, masterPath);
  const [bookmarks, events, shots, frames] = await Promise.all([index.bookmarks(), index.events(), index.shots(), index.frames()]);
  const highlightPaths: string[] = [];
  const highlightManifest: Array<{ path: string; startMs: number; endMs: number; bookmarkId: string; eventIds: string[]; origin: "original" | "replay" }> = [];
  for (const bookmark of bookmarks.filter((candidate) => candidate.origin === "original").slice(0, 8)) {
    const startSeconds = Math.max(0, bookmark.presentationTimestampMs / 1000 - 1.5);
    const durationSeconds = Math.min(5, masterProbe.durationSeconds - startSeconds);
    if (durationSeconds < 0.25) continue;
    const highlightPath = join(index.exportDirectory, `${String(highlightPaths.length + 1).padStart(2, "0")}-${safeName(bookmark.label)}.mp4`);
    const result = await runProcess(metadata.encoder.ffmpegPath, [
      "-hide_banner", "-loglevel", "warning", "-y", "-ss", startSeconds.toFixed(6), "-i", masterPath,
      "-t", durationSeconds.toFixed(6), "-map", "0:v:0", "-an", "-c:v", metadata.encoder.selectedVideoEncoder,
      ...(metadata.encoder.selectedVideoEncoder === "libx264" ? ["-preset", "veryfast"] : []),
      "-pix_fmt", "yuv420p", "-movflags", "+faststart", highlightPath,
    ]);
    if (result.code !== 0) throw new Error(`Highlight export failed: ${result.stderr}`);
    await probeMedia(metadata.encoder.ffprobePath, highlightPath);
    highlightPaths.push(highlightPath);
    highlightManifest.push({ path: highlightPath, startMs: startSeconds * 1000, endMs: (startSeconds + durationSeconds) * 1000, bookmarkId: bookmark.id, eventIds: bookmark.eventIds, origin: bookmark.origin });
  }
  const chapterPath = join(index.exportDirectory, "chapters.txt");
  const chapterRows = bookmarks
    .filter((bookmark) => bookmark.origin === "original")
    .sort((left, right) => left.presentationTimestampMs - right.presentationTimestampMs)
    .map((bookmark) => `${new Date(bookmark.presentationTimestampMs).toISOString().slice(11, 23)} ${bookmark.label} [${bookmark.eventIds.join(", ") || "manual"}]`);
  await writeFile(chapterPath, `${chapterRows.join("\n")}\n`, "utf8");
  const narratorPath = join(index.exportDirectory, "narrator.md");
  const narratorRows = events.map((event) => {
    const causes = event.contributingEventIds?.length ? `Contributing evidence: ${event.contributingEventIds.map((id) => `\`${id}\``).join(", ")}.` : "No causal claim is made; this is an observed change.";
    return `## ${event.title}\n\n${event.description}\n\nEvidence: event \`${event.id}\`, tick ${event.tick}; subjects ${event.subjects.map((id) => `\`${id}\``).join(", ") || "none"}. ${causes}`;
  });
  await writeFile(narratorPath, `# Narrator draft\n\nEvery statement below is linked to recorded world evidence.\n\n${narratorRows.join("\n\n")}\n`, "utf8");
  const wikiPath = join(index.exportDirectory, "world-wiki.md");
  const subjects = [...new Set(events.flatMap((event) => event.subjects))].sort();
  const wikiRows = subjects.map((subject) => {
    const subjectEvents = events.filter((event) => event.subjects.includes(subject));
    return `## ${subject}\n\nAppears in ${subjectEvents.map((event) => `\`${event.id}\` (tick ${event.tick})`).join(", ")}.`;
  });
  await writeFile(wikiPath, `# World wiki\n\nSession \`${sessionId}\`, branch \`${metadata.branch}\`, seed \`${metadata.seed}\`.\n\n${wikiRows.join("\n\n")}\n`, "utf8");
  const manifestPath = join(index.exportDirectory, "manifest.json");
  const manifest = {
    formatVersion: 1,
    sessionId,
    branch: metadata.branch,
    seed: metadata.seed,
    createdAt: new Date().toISOString(),
    source: {
      segments: finalized,
      frameRange: frames.length ? { first: frames[0], last: frames.at(-1) } : null,
      gaps,
    },
    master: { path: masterPath, mode: masterMode, durationSeconds: masterProbe.durationSeconds, width: masterProbe.width, height: masterProbe.height, frameRate: masterProbe.frameRate },
    highlights: highlightManifest,
    chapters: bookmarks.map((bookmark) => ({ id: bookmark.id, label: bookmark.label, presentationTimestampMs: bookmark.presentationTimestampMs, eventIds: bookmark.eventIds, origin: bookmark.origin, replayReference: bookmark.replayReference ?? null })),
    evidence: events.map((event) => ({ id: event.id, tick: event.tick, subjects: event.subjects, contributingEventIds: event.contributingEventIds ?? [] })),
    shots: shots.map((shot) => ({ ...shot, replayGenerated: shot.origin === "replay" })),
    files: { chapters: chapterPath, narrator: narratorPath, worldWiki: wikiPath },
  };
  await writeJsonAtomic(manifestPath, manifest);
  const mediaPaths = [masterPath, ...highlightPaths];
  const verifiedFiles: Array<{ path: string; durationSeconds?: number; sizeBytes: number }> = await Promise.all(mediaPaths.map(async (path) => {
    const probe = await probeMedia(metadata.encoder.ffprobePath, path);
    return { path, durationSeconds: probe.durationSeconds, sizeBytes: probe.sizeBytes };
  }));
  for (const path of [chapterPath, narratorPath, wikiPath, manifestPath]) {
    const { size } = await import("node:fs/promises").then(({ stat }) => stat(path));
    verifiedFiles.push({ path, sizeBytes: size });
  }
  return { sessionId, exportDirectory: index.exportDirectory, masterPath, highlightPaths, chapterPath, narratorPath, wikiPath, manifestPath, verifiedFiles };
}

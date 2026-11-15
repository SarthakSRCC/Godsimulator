import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { runProcess } from "./process-utils.js";
import { probeMedia } from "./encoder.js";

export interface VideoInspection {
  path: string;
  durationSeconds: number;
  width?: number;
  height?: number;
  frameRate?: number;
  decodedFrames: number;
  uniqueFrameHashes: number;
  monotonicTimestamps: boolean;
}

export async function inspectEncodedVideo(ffmpegPath: string, ffprobePath: string, path: string): Promise<VideoInspection> {
  const probe = await probeMedia(ffprobePath, path);
  const decode = await runProcess(ffmpegPath, ["-hide_banner", "-loglevel", "error", "-i", path, "-map", "0:v:0", "-f", "framemd5", "-"]);
  if (decode.code !== 0) throw new Error(`Decode inspection failed: ${decode.stderr}`);
  const rows = decode.stdout.split(/\r?\n/u).filter((line) => line && !line.startsWith("#"));
  const timestamps = rows.map((row) => Number(row.split(",")[2]?.trim())).filter(Number.isFinite);
  const hashes = rows.map((row) => row.split(",").at(-1)?.trim()).filter((value): value is string => Boolean(value));
  const monotonicTimestamps = timestamps.every((value, index) => index === 0 || value > (timestamps[index - 1] ?? Number.NEGATIVE_INFINITY));
  return {
    path,
    durationSeconds: probe.durationSeconds,
    ...(probe.width !== undefined ? { width: probe.width } : {}),
    ...(probe.height !== undefined ? { height: probe.height } : {}),
    ...(probe.frameRate !== undefined ? { frameRate: probe.frameRate } : {}),
    decodedFrames: rows.length,
    uniqueFrameHashes: new Set(hashes).size,
    monotonicTimestamps,
  };
}

export async function extractInspectionFrames(ffmpegPath: string, videoPath: string, outputDirectory: string, timestampsSeconds: number[]): Promise<string[]> {
  await mkdir(outputDirectory, { recursive: true });
  const outputs: string[] = [];
  for (const [index, timestamp] of timestampsSeconds.entries()) {
    const output = join(outputDirectory, `inspection-${String(index + 1).padStart(2, "0")}-${timestamp.toFixed(2).replace(".", "_")}s.png`);
    const result = await runProcess(ffmpegPath, ["-hide_banner", "-loglevel", "error", "-y", "-ss", timestamp.toFixed(6), "-i", videoPath, "-frames:v", "1", output]);
    if (result.code !== 0) throw new Error(`Inspection frame extraction failed: ${result.stderr}`);
    outputs.push(output);
  }
  return outputs;
}

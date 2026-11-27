import { expect, test } from "@playwright/test";
import { _electron as electron } from "playwright";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import ffmpeg from "ffmpeg-static";

test("slow capture preserves elapsed video time and bookmark position", async ({}, testInfo) => {
  const app = await electron.launch({
    args: [resolve(__dirname, "../.."), "--disable-gpu"],
    env: { ...process.env, OMNIWORLD_TEST_EXPORT_ROOT: testInfo.outputPath("recordings") },
  });
  try {
    const page = await app.firstWindow();
    await page.getByRole("button", { name: "Play Reels vs Games" }).click();
    await app.evaluate(({ BrowserWindow }) => {
      const window = BrowserWindow.getAllWindows()[0]!;
      const capture = window.capturePage.bind(window);
      window.capturePage = async () => {
        await new Promise(resolve => setTimeout(resolve, 600));
        return capture();
      };
    });
    await page.getByRole("button", { name: "Run & Record" }).click();
    await expect(page.getByText(/Capturing real application frames/)).toBeVisible();
    await page.waitForTimeout(2000);
    await page.evaluate(() => window.omniHost!.addBookmark({ tick: 12, worldYear: 2038, note: "Slow capture" }));
    await page.waitForTimeout(1100);
    const state = await page.evaluate(() => window.omniHost!.stopRecording());
    expect(state.droppedFrames).toBeGreaterThan(0);
    const folder = state.outputFolder!;
    const manifest = JSON.parse(await readFile(join(folder, "recording-session.json"), "utf8"));
    const progress = execFileSync(ffmpeg!, ["-v", "error", "-i", manifest.masterPath, "-progress", "pipe:1", "-f", "null", "-"], {encoding: "utf8"});
    const frames = Number([...progress.matchAll(/^frame=(\d+)/gm)].at(-1)![1]);
    const frameMs = 1000 / manifest.frameRate;
    const duration = frames * frameMs;
    const timestamps = execFileSync(ffmpeg!, ["-v", "error", "-i", manifest.masterPath, "-f", "framecrc", "-"], { encoding: "utf8" });
    const lastFrame = timestamps.trim().split("\n").at(-1)!.split(",").map(Number);
    expect(timestamps).toContain(`#tb 0: 1/${manifest.frameRate}`);
    expect((lastFrame[2]! + lastFrame[3]!) * frameMs).toBe(duration);
    expect(duration).toBeGreaterThanOrEqual(state.elapsedMilliseconds);
    expect(duration - state.elapsedMilliseconds).toBeLessThan(frameMs);
    const bookmark = manifest.bookmarks[0];
    expect(bookmark.mediaMilliseconds).toBe(Math.floor(bookmark.presentationMilliseconds / frameMs) * frameMs);
    const entries = (await readFile(join(folder, "frame-index.ndjson"), "utf8")).trim().split("\n").map(line => JSON.parse(line));
    expect(bookmark.sourceFrame).toBe(entries.filter(entry => entry.presentationTimestampMs <= bookmark.mediaMilliseconds).at(-1)?.frame ?? entries[0].frame);
    console.log({ elapsedMs: state.elapsedMilliseconds, encodedMs: duration, captures: entries.length, bookmarkMs: bookmark.mediaMilliseconds });
  } finally {
    await app.close();
  }
});

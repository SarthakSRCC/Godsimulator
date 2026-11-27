import { expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { _electron as electron } from "playwright";
import { spawn } from "node:child_process";
import { access, mkdir, readFile, readdir, rm, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { createWorld, PairedValley } from "../../../../packages/sim/src/index";

const executablePath = resolve(__dirname, "../../release/win-unpacked/OmniWorld.exe");
const screenshotDir = resolve(__dirname, "../../test-results/screenshots");
const exportRoot = resolve(__dirname, "../../test-results/recordings");

async function launch(extraEnv: Record<string, string> = {}, extraArgs: string[] = []): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await electron.launch({
    args: [resolve(__dirname, "../.."), "--disable-gpu", ...extraArgs],
    env: { ...process.env, OMNIWORLD_TEST_EXPORT_ROOT: exportRoot, ...extraEnv }
  });
  const page = await app.firstWindow();
  await page.waitForLoadState("domcontentloaded");
  return { app, page };
}

async function latestSession(): Promise<{ path: string; manifest: any }> {
  const sessions = await readdir(exportRoot);
  const candidates = await Promise.all(sessions.map(async (name) => {
    const path = resolve(exportRoot, name);
    const manifest = JSON.parse(await readFile(resolve(path, "recording-session.json"), "utf8"));
    return { path, manifest };
  }));
  return candidates.sort((left, right) => Date.parse(right.manifest.createdAt) - Date.parse(left.manifest.createdAt))[0]!;
}

test.beforeAll(async () => {
  await mkdir(screenshotDir, { recursive: true });
  await rm(exportRoot, { recursive: true, force: true });
});

test("packaged Windows executable remains running after launch", async () => {
  const child = spawn(executablePath, ["--disable-gpu"], {
    env: { ...process.env, OMNIWORLD_TEST_EXPORT_ROOT: exportRoot, OMNIWORLD_FORCE_RECORDING_ERROR: "0" },
    stdio: "ignore",
    windowsHide: true
  });
  try {
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 2500));
    expect(child.exitCode).toBeNull();
    expect(child.pid).toBeGreaterThan(0);
  } finally {
    child.kill();
  }
});

test("packaged app launches, navigates, records truthful state and captures both scenarios", async () => {
  const { app, page } = await launch({ OMNIWORLD_FORCE_RECORDING_ERROR: "0" });
  try {
    await test.step("capture start screen", async () => {
      await expect(page.getByRole("heading", { name: /Choose a world/ })).toBeVisible();
      expect(await page.evaluate(() => window.crossOriginIsolated)).toBe(true);
      await page.screenshot({ path: resolve(screenshotDir, "01-start-screen.png") });
    });

    await test.step("record paired cities", async () => {
      await page.getByRole("button", { name: "Play Reels vs Games" }).click();
      await expect(page.getByRole("heading", { name: "Reels vs Games" })).toBeVisible();
      const residents = page.locator('button[aria-label^="Inspect "]');
      await residents.nth(0).click();
      await expect(page.locator("code").filter({ hasText: /^left-hh-/ })).toBeVisible();
      await residents.nth(4).click();
      await expect(page.locator("code").filter({ hasText: /^right-hh-/ })).toBeVisible();
      await page.locator(".chronicle-entry").first().click();
      await page.getByRole("button", { name: "Take over camera" }).click();
      await expect(page.getByRole("button", { name: "Return to automatic" })).toBeVisible();
      await page.getByRole("button", { name: "Return to automatic" }).click();
      await page.getByRole("button", { name: "Run & Record" }).click();
      await expect(page.getByText(/Capturing real application frames/)).toBeVisible();
      await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Pause", exact: true }).click();
      const pausedTick = await page.locator(".clock-display span").textContent();
      await page.waitForTimeout(1200);
      await expect(page.locator(".clock-display span")).toHaveText(pausedTick!);
      await page.getByRole("button", { name: "Bookmark" }).click();
      await expect(page.getByRole("status").filter({ hasText: /recording timestamp/ })).toBeVisible();
      await page.getByRole("button", { name: "Play", exact: true }).click();
      await page.waitForTimeout(2400);
      await page.screenshot({ path: resolve(screenshotDir, "02-reels-vs-games-recording.png") });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: resolve(screenshotDir, "02-reels-vs-games.png") });
      await page.getByRole("button", { name: "Stop" }).click();
      await expect(page.getByText(/Export complete/)).toBeVisible({ timeout: 30_000 });
      const { path: session, manifest } = await latestSession();
      await access(resolve(session, "master.mp4"));
      await access(resolve(session, "highlight-01.mp4"));
      expect((await stat(resolve(session, "highlight-01.mp4"))).size).toBeGreaterThan(1_000);
      expect(manifest.segments.length).toBeGreaterThanOrEqual(2);
      expect(manifest.bookmarks[0].eventId).toBeTruthy();
      expect(manifest.bookmarks[0].presentationMilliseconds).toBeGreaterThan(2_000);
      expect(manifest.bookmarks[0].sourceFrame).toBeGreaterThanOrEqual(0);
      expect(manifest.bookmarks[0].mediaMilliseconds).toBeLessThanOrEqual(manifest.segments.at(-1).endMs);
    });

    await test.step("capture paired ridge histories", async () => {
      await page.getByRole("button", { name: /Worlds/ }).click();
      await page.getByRole("button", { name: "Play Living Valley" }).click();
      await page.getByRole("button", { name: "Save original" }).click();
      await expect(page.getByRole("button", { name: "Original saved" })).toBeVisible();
      await page.screenshot({ path: resolve(screenshotDir, "03-living-valley-before.png") });
      await page.getByRole("button", { name: /Alder ridge/ }).click();
      await expect(page.locator(".ridge-choice--selected")).toContainText("7 exact terrain cells");
      await page.screenshot({ path: resolve(screenshotDir, "03-living-valley-alder-preview.png") });
      await page.getByRole("button", { name: "Cancel preview" }).click();
      await page.getByRole("button", { name: /Dunmere ridge/ }).click();
      await page.getByRole("button", { name: "Confirm this history" }).click();
      await expect(page.getByText(/both histories now advance together/)).toBeVisible();
      for (let step = 0; step < 8; step += 1) await page.keyboard.press(".");
      await expect(page.getByText("Tick 8").first()).toBeVisible();
      await page.getByRole("button", { name: "rainfall", exact: true }).click();
      const expected = new PairedValley();
      const expectedCheckpoint = expected.createCheckpoint(createWorld("living-valley-1042"));
      expected.confirm(expectedCheckpoint.save, expectedCheckpoint.id, "dunmere-ridge");
      expected.advance(8);
      const controlDunmere = expected.state!.control.settlements.find((item) => item.id === "settlement-dunmere")!;
      const treatmentDunmere = expected.state!.treatment.settlements.find((item) => item.id === "settlement-dunmere")!;
      const controlRain = expected.state!.control.weather.settlementRainfall[controlDunmere.id]!;
      const treatmentRain = expected.state!.treatment.weather.settlementRainfall[treatmentDunmere.id]!;
      const controlHarvest = expected.state!.control.farms.filter((farm) => farm.settlementId === controlDunmere.id).reduce((sum, farm) => sum + farm.lastYield, 0);
      const treatmentHarvest = expected.state!.treatment.farms.filter((farm) => farm.settlementId === treatmentDunmere.id).reduce((sum, farm) => sum + farm.lastYield, 0);
      const display = (value: number): string => String(Number(value.toFixed(2)));
      await expect(page.locator(".branch-metrics")).toContainText(`${display(controlRain)} → ${display(treatmentRain)} mm/tick`);
      await expect(page.locator(".branch-metrics")).toContainText(`${display(controlHarvest)} → ${display(treatmentHarvest)} food/tick`);
      await expect(page.locator(".branch-metrics")).toContainText(`${display(controlDunmere.food)} → ${display(treatmentDunmere.food)} food`);
      await page.screenshot({ path: resolve(screenshotDir, "03-living-valley-dunmere-after.png") });
      await page.getByRole("button", { name: "Try another history" }).click();
      await expect(page.getByText("Tick 0").first()).toBeVisible();
      await page.getByRole("button", { name: /Leave valley as it is/ }).click();
      await page.getByRole("button", { name: "Confirm this history" }).click();
      for (let step = 0; step < 8; step += 1) await page.keyboard.press(".");
      const values = await page.locator(".branch-metrics strong").allTextContents();
      expect(values.every((value) => { const match = value.match(/^([\d.]+) → ([\d.]+)/); return !match || match[1] === match[2]; })).toBe(true);
      await page.screenshot({ path: resolve(screenshotDir, "03-living-valley-unchanged-after.png") });
      await page.getByRole("button", { name: "Reload original" }).click();
      await expect(page.getByText("Tick 0").first()).toBeVisible();
      for (let step = 0; step < 4; step += 1) await page.getByRole("button", { name: "Step", exact: true }).click();
      await expect(page.getByText("Grain in motion")).toBeVisible();
      await page.evaluate(() => Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.includes("Take over camera"))?.click());
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(500);
      await page.screenshot({ path: resolve(screenshotDir, "04-grain-carry.png") });
      await page.evaluate(() => Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.includes("Run & Record"))?.click());
      await expect(page.getByText(/Capturing real application frames/)).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(2400);
      await page.screenshot({ path: resolve(screenshotDir, "04-grain-unload.png") });
      await page.evaluate(() => Array.from(document.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Stop")?.click());
      await expect(page.getByText(/Export complete/)).toBeVisible({ timeout: 30_000 });
      const valleyRecording = await latestSession();
      await access(resolve(valleyRecording.path, "master.mp4"));
      expect(valleyRecording.manifest.scenarioId).toBe("living-valley");
    });
  } finally {
    await app.close();
  }
});

test("offline launch works and encoder termination recovers later segments", async () => {
  const { app, page } = await launch({ OMNIWORLD_FORCE_ENCODER_FAIL_AFTER_SEGMENT: "1", OMNIWORLD_OFFLINE: "1" }, ["--host-resolver-rules=MAP * 0.0.0.0"]);
  try {
    await page.getByRole("button", { name: "Play Reels vs Games" }).click();
    await page.getByRole("button", { name: "Run & Record" }).click();
    await page.waitForTimeout(2600);
    await page.locator(".chronicle-entry").first().click();
    await page.getByRole("button", { name: "Bookmark" }).click();
    await page.waitForTimeout(2600);
    await page.getByRole("button", { name: "Stop" }).click();
    await expect(page.getByText(/Export complete/)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("degraded", { exact: true })).toBeVisible();
    const { path: session, manifest } = await latestSession();
    expect(manifest.segments.some((segment: { status: string }) => segment.status === "incomplete")).toBe(true);
    expect(manifest.segments.some((segment: { status: string }) => segment.status === "finalized")).toBe(true);
    await access(resolve(session, "master.mp4"));
  } finally {
    await app.close();
  }
});

test("packaged app surfaces recorder host errors", async () => {
  const { app, page } = await launch({ OMNIWORLD_FORCE_RECORDING_ERROR: "1" });
  try {
    await page.getByRole("button", { name: "Play Reels vs Games" }).click();
    await page.getByRole("button", { name: "Run & Record" }).click();
    await expect(page.getByRole("alert")).toContainText("recorder host rejected session creation");
  } finally {
    await app.close();
  }
});


import { expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { _electron as electron } from "playwright";
import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { resolve } from "node:path";

const executablePath = resolve(__dirname, "../../release/win-unpacked/OmniWorld.exe");
const screenshotDir = resolve(__dirname, "../../test-results/screenshots");
const exportRoot = resolve(__dirname, "../../test-results/recordings");

async function launch(extraEnv: Record<string, string> = {}): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await electron.launch({
    args: [resolve(__dirname, "../.."), "--disable-gpu"],
    env: { ...process.env, OMNIWORLD_TEST_EXPORT_ROOT: exportRoot, ...extraEnv }
  });
  const page = await app.firstWindow();
  await page.waitForLoadState("domcontentloaded");
  return { app, page };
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
      await page.getByRole("button", { name: "Run & Record" }).click();
      await expect(page.getByText(/Session manifest is recording bookmarks/)).toBeVisible();
      await page.getByRole("button", { name: "Bookmark" }).click();
      await expect(page.getByRole("status").filter({ hasText: /Bookmark saved at world tick/ })).toBeVisible();
      await page.screenshot({ path: resolve(screenshotDir, "02-reels-vs-games-recording.png") });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: resolve(screenshotDir, "02-reels-vs-games.png") });
      await page.getByRole("button", { name: "Stop" }).click();
      await expect(page.getByText(/Session manifest finalized/)).toBeVisible();
    });

    await test.step("capture ridge branch", async () => {
      await page.getByRole("button", { name: /Worlds/ }).click();
      await page.getByRole("button", { name: "Play Living Valley" }).click();
      await page.getByRole("button", { name: "Raise western ridge" }).click();
      await expect(page.getByRole("button", { name: /Ridge raised at tick/ })).toBeDisabled();
      for (let step = 0; step < 8; step += 1) await page.keyboard.press(".");
      await expect(page.getByText("Tick 8").first()).toBeVisible();
      await page.screenshot({ path: resolve(screenshotDir, "03-living-valley-ridge.png") });
    });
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


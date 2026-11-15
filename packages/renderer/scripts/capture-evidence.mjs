import { spawn, spawnSync } from "node:child_process";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const evidenceRoot = resolve(packageRoot, "evidence");
const screenshotRoot = resolve(evidenceRoot, "screenshots");
const videoRoot = resolve(evidenceRoot, "motion");
await mkdir(screenshotRoot, { recursive: true });
await mkdir(videoRoot, { recursive: true });

const server = spawn(process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", "npm run dev -- --port 4178 --strictPort"], {
  cwd: packageRoot,
  stdio: "pipe",
  windowsHide: true
});

let serverOutput = "";
server.stdout.on("data", (chunk) => { serverOutput += String(chunk); });
server.stderr.on("data", (chunk) => { serverOutput += String(chunk); });

const waitForServer = async () => {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch("http://127.0.0.1:4178");
      if (response.ok) return;
    } catch {}
    await new Promise((resolveWait) => setTimeout(resolveWait, 250));
  }
  throw new Error(`Preview server did not start.\n${serverOutput}`);
};

try {
  await waitForServer();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const captures = [
    ["01-regional-valley.png", "?capture=1&scene=valley&scale=regional&tick=15"],
    ["02-settlement-valley.png", "?capture=1&scene=valley&scale=settlement&tick=90"],
    ["03-closeup-work.png", "?capture=1&scene=valley&scale=closeup&tick=175"],
    ["04-synchronized-cities.png", "?capture=1&scene=compare&scale=settlement&tick=80"]
  ];
  for (const [file, query] of captures) {
    await page.goto(`http://127.0.0.1:4178/${query}`);
    await page.waitForFunction(() => window.omniReady === true);
    await page.waitForTimeout(1300);
    await page.screenshot({ path: resolve(screenshotRoot, file) });
  }

  await page.goto("http://127.0.0.1:4178/?capture=1&performance=1&residents=50000&scale=regional");
  await page.waitForFunction(() => window.omniReady === true);
  await page.waitForTimeout(6000);
  const metrics = await page.evaluate(() => window.omniRenderer.getMetrics());
  const browserVersion = browser.version();
  await writeFile(resolve(evidenceRoot, "performance.json"), JSON.stringify({
    capturedAt: new Date().toISOString(),
    scene: "renderer-performance-50000",
    resolution: "1440x900",
    residentCount: 50000,
    browser: `Chromium ${browserVersion}`,
    hardware: { platform: process.platform, arch: process.arch, cpu: process.env.PROCESSOR_IDENTIFIER ?? "unknown" },
    metrics
  }, null, 2));
  await page.close();

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: videoRoot, size: { width: 1280, height: 720 } }
  });
  const motionPage = await context.newPage();
  await motionPage.goto("http://127.0.0.1:4178/?capture=1&scene=valley&scale=closeup&tick=150");
  await motionPage.waitForFunction(() => window.omniReady === true);
  await motionPage.waitForTimeout(7000);
  const video = motionPage.video();
  await motionPage.close();
  const temporaryPath = await video.path();
  await context.close();
  const samplePath = resolve(videoRoot, "omniworld-work-loop.webm");
  await copyFile(temporaryPath, samplePath);
  await browser.close();

  const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration,size,format_name", "-show_entries", "stream=codec_name,width,height,avg_frame_rate", "-of", "json", samplePath], { encoding: "utf8", windowsHide: true });
  const probeResult = probe.status === 0 ? JSON.parse(probe.stdout) : { unavailable: true, error: probe.stderr || "ffprobe not installed" };
  await writeFile(resolve(videoRoot, "omniworld-work-loop.probe.json"), JSON.stringify(probeResult, null, 2));
  console.log(JSON.stringify({ screenshots: captures.map(([name]) => resolve(screenshotRoot, name)), motionSample: samplePath, metrics }, null, 2));
} finally {
  server.kill();
}

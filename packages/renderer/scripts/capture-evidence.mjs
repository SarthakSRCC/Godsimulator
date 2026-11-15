import { spawn, spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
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
  const browserCandidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
  ];
  const executablePath = browserCandidates.find((candidate) => existsSync(candidate));
  if (!executablePath) throw new Error("No installed Chromium browser found for visual evidence capture.");
  const browser = await chromium.launch({ headless: true, executablePath });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const captures = [
    ["01-regional-valley.png", "?capture=1&scene=valley&scale=regional&tick=15"],
    ["02-settlement-valley.png", "?capture=1&scene=valley&scale=settlement&tick=90"],
    ["03-closeup-work.png", "?capture=1&scene=valley&scale=closeup&tick=175"],
    ["04-synchronized-cities.png", "?capture=1&scene=compare&scale=regional&tick=80"]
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

  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const motionPage = await context.newPage();
  await motionPage.goto("http://127.0.0.1:4178/?capture=1&scene=valley&scale=closeup&tick=150");
  await motionPage.waitForFunction(() => window.omniReady === true);
  const recorded = await motionPage.evaluate(async () => {
    const canvas = document.querySelector("#world-canvas");
    if (!(canvas instanceof HTMLCanvasElement)) throw new Error("Motion canvas missing");
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm;codecs=vp8";
    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 });
    const chunks = [];
    recorder.addEventListener("dataavailable", (event) => { if (event.data.size > 0) chunks.push(event.data); });
    const stopped = new Promise((resolve) => recorder.addEventListener("stop", resolve, { once: true }));
    recorder.start(500);
    await new Promise((resolve) => setTimeout(resolve, 7000));
    recorder.stop();
    await stopped;
    stream.getTracks().forEach((track) => track.stop());
    const blob = new Blob(chunks, { type: mimeType });
    const video = document.createElement("video");
    video.muted = true;
    video.src = URL.createObjectURL(blob);
    video.style.display = "none";
    document.body.append(video);
    await new Promise((resolve, reject) => {
      video.addEventListener("loadedmetadata", resolve, { once: true });
      video.addEventListener("error", reject, { once: true });
    });
    let decodedFrames = 0;
    const countFrame = () => {
      decodedFrames += 1;
      if (!video.ended && "requestVideoFrameCallback" in video) video.requestVideoFrameCallback(countFrame);
    };
    if ("requestVideoFrameCallback" in video) video.requestVideoFrameCallback(countFrame);
    await video.play();
    await new Promise((resolve) => video.addEventListener("ended", resolve, { once: true }));
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener("load", () => resolve(reader.result), { once: true });
      reader.addEventListener("error", reject, { once: true });
      reader.readAsDataURL(blob);
    });
    const result = { dataUrl, mimeType, duration: video.duration, width: video.videoWidth, height: video.videoHeight, decodedFrames, bytes: blob.size };
    URL.revokeObjectURL(video.src);
    video.remove();
    return result;
  });
  const samplePath = resolve(videoRoot, "omniworld-work-loop.webm");
  await writeFile(samplePath, Buffer.from(recorded.dataUrl.split(",")[1], "base64"));
  await motionPage.close();
  await context.close();
  await browser.close();
  await writeFile(resolve(videoRoot, "omniworld-work-loop.probe.json"), JSON.stringify({
    inspectedBy: `Chromium ${browserVersion}`,
    fullTimelineDecoded: true,
    ...Object.fromEntries(Object.entries(recorded).filter(([key]) => key !== "dataUrl"))
  }, null, 2));
  console.log(JSON.stringify({ screenshots: captures.map(([name]) => resolve(screenshotRoot, name)), motionSample: samplePath, metrics }, null, 2));
} finally {
  server.kill();
}

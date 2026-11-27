import { expect, test } from "@playwright/test";
import { spawn, spawnSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { resolve } from "node:path";

interface CdpResponse { id?: number; result?: { result?: { value?: unknown }; data?: string; exceptionDetails?: { text?: string; exception?: { description?: string } } }; error?: unknown }

test("packaged maps stay painted at 125% display scale", async ({}, testInfo) => {
  test.setTimeout(90_000);
  const app = spawn(resolve(__dirname, "../../release/win-unpacked/OmniWorld.exe"), [
    "--disable-gpu", "--force-device-scale-factor=1.25", "--remote-debugging-port=0",
    `--user-data-dir=${testInfo.outputPath("profile")}`
  ], { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  let socket: WebSocket | undefined;
  try {
    const browserEndpoint = await new Promise<string>((accept, reject) => {
      app.once("error", reject);
      app.once("exit", (code) => reject(new Error(`OmniWorld exited with code ${code}`)));
      createInterface({ input: app.stderr }).on("line", (line) => {
        const match = line.match(/DevTools listening on ws:\/\/([^/]+)/);
        if (match) accept(`http://${match[1]}`);
      });
    });
    const targets = await fetch(`${browserEndpoint}/json/list`).then((response) => response.json()) as Array<{ type: string; url: string; webSocketDebuggerUrl: string }>;
    const target = targets.find((item) => item.type === "page" && !item.url.startsWith("devtools:"));
    if (!target) throw new Error("Packaged app did not expose a page target");
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise<void>((accept, reject) => { socket!.addEventListener("open", () => accept(), { once: true }); socket!.addEventListener("error", () => reject(new Error("CDP socket failed")), { once: true }); });
    let sequence = 0;
    const send = (method: string, params: object = {}): Promise<CdpResponse> => new Promise((accept, reject) => {
      const id = ++sequence;
      const listener = (event: MessageEvent): void => { const message = JSON.parse(String(event.data)) as CdpResponse; if (message.id !== id) return; socket!.removeEventListener("message", listener); if (message.error) reject(new Error(JSON.stringify(message.error))); else accept(message); };
      socket!.addEventListener("message", listener); socket!.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async (expression: string): Promise<unknown> => { const response = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); const exception = response.result?.exceptionDetails; if (exception) throw new Error(exception.exception?.description ?? exception.text ?? "CDP evaluation failed"); return response.result?.result?.value; };
    await send("Runtime.enable"); await send("Page.enable");
    for (const scenario of ["Living Valley", "Reels vs Games"]) {
      await evaluate(`(async () => { let button; for (let attempt = 0; attempt < 100; attempt += 1) { button = Array.from(document.querySelectorAll('button')).find(item => item.getAttribute('aria-label') === ${JSON.stringify(`Play ${scenario}`)}); if (button) break; await new Promise(done => setTimeout(done, 50)); } if (!button) throw new Error('Scenario button did not mount'); button.click(); })()`);
      const measurements = await evaluate(`(async () => {
        let element;
        for (let attempt = 0; attempt < 100; attempt += 1) { element = document.querySelector('.map-frame canvas'); if (element) break; await new Promise(done => setTimeout(done, 50)); }
        if (!element) throw new Error('Map canvas did not mount');
        const parent = element.parentElement; let largestError = 0;
        for (let frame = 0; frame < 120; frame += 1) { await new Promise(done => requestAnimationFrame(done)); if (frame < 2) continue; largestError = Math.max(largestError, Math.abs(element.width - parent.clientWidth * devicePixelRatio), Math.abs(element.height - parent.clientHeight * devicePixelRatio)); if (largestError > 2) break; }
        const image = element.getContext('2d').getImageData(0, 0, element.width, element.height); const colors = new Set();
        for (let y = 8; y < image.height; y += 29) for (let x = 8; x < image.width; x += 29) { const i = (y * image.width + x) * 4; colors.add((image.data[i] << 16) | (image.data[i + 1] << 8) | image.data[i + 2]); }
        return { largestError, colors: colors.size, scale: devicePixelRatio };
      })()`) as { largestError: number; colors: number; scale: number };
      expect(measurements.scale).toBe(1.25);
      expect(measurements.largestError).toBeLessThanOrEqual(2);
      expect(measurements.colors).toBeGreaterThan(20);
      const capture = await send("Page.captureScreenshot", { format: "png" });
      await writeFile(testInfo.outputPath(`${scenario}.png`), Buffer.from(capture.result!.data!, "base64"));
      await evaluate("Array.from(document.querySelectorAll('button')).find(button => button.textContent?.includes('Worlds'))?.click()");
    }
  } finally {
    socket?.close();
    if (process.platform === "win32" && app.pid) spawnSync("taskkill", ["/pid", String(app.pid), "/t", "/f"], { windowsHide: true });
    else app.kill();
  }
});

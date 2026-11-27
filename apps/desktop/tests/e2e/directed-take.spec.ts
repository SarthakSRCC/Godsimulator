import { expect, test } from "@playwright/test";
import { spawn, spawnSync } from "node:child_process";
import { access, readFile, readdir, rm, stat } from "node:fs/promises";
import { createInterface } from "node:readline";
import { resolve } from "node:path";

interface CdpResponse { id?: number; result?: { result?: { value?: unknown }; exceptionDetails?: { text?: string; exception?: { description?: string } } }; error?: unknown }

test("packaged Living Valley exports a chaptered directed gameplay take", async () => {
  test.setTimeout(120_000);
  const executable = resolve(__dirname, "../../release/win-unpacked/OmniWorld.exe");
  const exportRoot = resolve(__dirname, "../../../../artifacts/recordings/living-valley-directed");
  await rm(exportRoot, { recursive: true, force: true });
  const app = spawn(executable, ["--disable-gpu", "--remote-debugging-port=0", `--user-data-dir=${resolve(exportRoot, "profile")}`], {
    env: { ...process.env, OMNIWORLD_TEST_EXPORT_ROOT: exportRoot }, stdio: ["ignore", "ignore", "pipe"], windowsHide: true
  });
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
    const evaluate = async <T>(expression: string): Promise<T> => { const response = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); const exception = response.result?.exceptionDetails; if (exception) throw new Error(exception.exception?.description ?? exception.text ?? "CDP evaluation failed"); return response.result?.result?.value as T; };
    await send("Runtime.enable");
    await evaluate(`(async () => { let button; for (let i = 0; i < 100; i++) { button = document.querySelector('button[aria-label="Play Living Valley"]'); if (button) break; await new Promise(r => setTimeout(r, 50)); } if (!button) throw new Error('Living Valley button missing'); button.click(); })()`);
    await evaluate(`(async () => { let button; for (let i = 0; i < 100; i++) { button = Array.from(document.querySelectorAll('button')).find(item => item.textContent?.includes('Alder ridge')); if (button) break; await new Promise(r => setTimeout(r, 50)); } if (!button) throw new Error('Alder ridge choice missing'); button.click(); await new Promise(r => setTimeout(r, 150)); Array.from(document.querySelectorAll('button')).find(item => item.textContent?.includes('Confirm this history'))?.click(); })()`);
    await evaluate(`(async () => { let button; for (let i = 0; i < 100; i++) { button = Array.from(document.querySelectorAll('button')).find(item => item.textContent?.includes('Record directed take')); if (button) break; window.scrollBy(0, 300); await new Promise(r => setTimeout(r, 50)); } if (!button) throw new Error('Directed take control missing'); button.click(); })()`);
    const outputFolder = await evaluate<string>(`(async () => { for (let i = 0; i < 800; i++) { const state = await window.omniHost.getRecordingState(); if (state.status === 'idle' && state.outputFolder && state.message.includes('Export complete')) return state.outputFolder; if (state.status === 'error') throw new Error(state.message); await new Promise(r => setTimeout(r, 100)); } throw new Error('Directed export timed out'); })()`);
    const manifest = JSON.parse(await readFile(resolve(outputFolder, "recording-session.json"), "utf8"));
    expect(manifest.bookmarks.map((bookmark: { note: string }) => bookmark.note)).toEqual([
      "Establishing view — Living Valley", "Alder field — harvest source", "Anya Morrow — grain in transit", "Alder store — delivery destination",
      "Dunmere field — rainfall and harvest", "Dunmere store — available food", "Final valley comparison"
    ]);
    expect(manifest.durationMs).toBeGreaterThanOrEqual(28_500);
    expect(manifest.durationMs).toBeLessThan(31_000);
    expect(manifest.captureBounds).toMatchObject({ x: expect.any(Number), y: expect.any(Number), width: expect.any(Number), height: expect.any(Number) });
    expect(manifest.captureBounds.x).toBeGreaterThanOrEqual(0);
    expect(manifest.captureBounds.y).toBeGreaterThan(0);
    expect(manifest.captureBounds.width / manifest.captureBounds.height).toBeGreaterThan(1.5);
    await access(manifest.masterPath);
    expect((await stat(manifest.masterPath)).size).toBeGreaterThan(100_000);
    expect(manifest.highlightPaths).toHaveLength(7);
    expect((await readdir(outputFolder)).filter((name) => name.startsWith("highlight-")).length).toBe(7);
    console.log(JSON.stringify({ outputFolder, masterPath: manifest.masterPath, durationMs: manifest.durationMs, bookmarks: manifest.bookmarks.length }));
  } finally {
    socket?.close();
    if (process.platform === "win32" && app.pid) spawnSync("taskkill", ["/pid", String(app.pid), "/t", "/f"], { windowsHide: true }); else app.kill();
  }
});

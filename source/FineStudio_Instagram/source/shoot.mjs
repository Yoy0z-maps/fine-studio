// node shoot.mjs <jobs.json>
// jobs: [{ url, width, height, out, scale, meta? }]. Opens each page in headless Chrome, waits until the page sets
// document.title to "ready" (its layout script finished), then captures exactly width x height.
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const jobs = JSON.parse(readFileSync(process.argv[2], "utf8"));
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const port = 9333;
const profile = mkdtempSync(join(process.env.SCRATCH ?? tmpdir(), "chrome-"));
const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
  `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function target() {
  for (let i = 0; i < 100; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(200);
  }
  throw new Error("Chrome did not start");
}

const ws = new WebSocket(await target());
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let nextId = 0;
const pending = new Map();
ws.addEventListener("message", (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  }
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

try {
  for (const job of jobs) {
    await send("Emulation.setDeviceMetricsOverride", {
      width: job.width, height: job.height, deviceScaleFactor: job.scale || 1, mobile: false,
    });
    await send("Page.navigate", { url: job.url });
    let ready = false;
    for (let i = 0; i < 150 && !ready; i++) {
      await sleep(100);
      const r = await send("Runtime.evaluate", { expression: "document.title", returnByValue: true });
      ready = r.result.value === "ready";
    }
    if (!ready) throw new Error(`not ready: ${job.url}`);
    await sleep(300); // let the last paint land
    const fit = await send("Runtime.evaluate", { expression: "document.body.dataset.fit || ''", returnByValue: true });
    const shot = await send("Page.captureScreenshot", {
      format: "png", captureBeyondViewport: false,
      clip: { x: 0, y: 0, width: job.width, height: job.height, scale: 1 },
    });
    writeFileSync(job.out, Buffer.from(shot.data, "base64"));
    if (job.meta) {
      // Pages can hand data back (document.body.dataset.meta / .error), e.g. the shapes a chord post picked.
      const m = await send("Runtime.evaluate", {
        expression: "JSON.stringify({ meta: document.body.dataset.meta || null, error: document.body.dataset.error || null })",
        returnByValue: true,
      });
      writeFileSync(job.meta, m.result.value);
    }
    console.log(`${job.out.split("/").pop()} ${fit.result.value}`);
  }
} finally {
  ws.close();
  chrome.kill();
}

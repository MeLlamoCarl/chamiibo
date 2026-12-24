// Minimal headless Chrome driver over CDP (no npm). Fresh profile on every run.
import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".webmanifest": "application/manifest+json" };

export async function serve(root) {
  const s = http.createServer((q, r) => {
    let p = path.join(root, decodeURIComponent(new URL(q.url, "http://x").pathname));
    if (p.endsWith("/")) p += "index.html";
    fs.readFile(p, (e, b) => { r.writeHead(e ? 404 : 200, { "content-type": TYPES[path.extname(p)] || "application/octet-stream" }); r.end(e ? "" : b); });
  });
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  return { url: `http://localhost:${s.address().port}/`, close: () => { s.closeAllConnections(); s.close(); } };
}

export async function launch({ width = 390, height = 844 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chamiibo-chrome-"));
  const proc = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "about:blank"], { stdio: "ignore" });
  const portFile = path.join(dir, "DevToolsActivePort");
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
  await sleep(200);
  const port = fs.readFileSync(portFile, "utf8").split("\n")[0];
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map(), errors = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { const w = wait.get(d.id); wait.delete(d.id); d.error ? w.rej(new Error(d.error.message)) : w.res(d.result); }
    else if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    else if (d.method === "Page.javascriptDialogOpening") cdp("Page.handleJavaScriptDialog", { accept: true });
  };
  const cdp = (method, params = {}) => new Promise((res, rej) => { wait.set(++id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
  for (const d of ["Page", "Runtime", "DOM", "Network"]) await cdp(`${d}.enable`);
  await cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: true });
  const js = async (expression) => {
    const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  return {
    cdp, js, errors,
    until: async (expr, ms = 60000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) if (await js(expr).catch(() => false)) return; throw new Error(`timeout: ${expr}`); },
    files: async (sel, list) => {
      const { root } = await cdp("DOM.getDocument");
      const { nodeId } = await cdp("DOM.querySelector", { nodeId: root.nodeId, selector: sel });
      await cdp("DOM.setFileInputFiles", { nodeId, files: list });
    },
    shot: async (f) => fs.writeFileSync(f, Buffer.from((await cdp("Page.captureScreenshot")).data, "base64")),
    close: async () => { ws.close(); proc.kill(); await sleep(500); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); },
  };
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

class CdpTab {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.seq = 0; this.pending = new Map(); }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => { this.ws.onopen = resolve; this.ws.onerror = reject; });
    this.ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (!msg.id || !this.pending.has(msg.id)) return;
      const { resolve, reject } = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    };
  }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.seq;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text || 'evaluation failed');
    return result.result?.value;
  }
  close() { try { this.ws?.close(); } catch {} }
}

async function waitPort(port, timeoutMs = 7000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try { await fetch(`http://127.0.0.1:${port}/json/version`); return true; } catch {}
    await sleep(150);
  }
  throw new Error('chrome debug port not ready');
}

export class RenderBrowser {
  constructor({ port = 9555, concurrency = 3 } = {}) {
    this.port = port + Math.floor(Math.random() * 500);
    this.concurrency = concurrency;
    this.userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bvr-render-'));
  }
  async start() {
    if (!fs.existsSync(CHROME)) throw new Error(`Chrome not found: ${CHROME}`);
    this.child = spawn(CHROME, ['--headless', '--disable-gpu', '--disable-dev-shm-usage', `--remote-debugging-port=${this.port}`, `--user-data-dir=${this.userDir}`, 'about:blank'], { stdio: 'ignore' });
    await waitPort(this.port);
  }
  async newTab() {
    const response = await fetch(`http://127.0.0.1:${this.port}/json/new?about:blank`, { method: 'PUT' });
    if (!response.ok) throw new Error(`target create failed: ${response.status}`);
    const target = await response.json();
    const tab = new CdpTab(target.webSocketDebuggerUrl);
    await tab.connect();
    await tab.send('Page.enable');
    await tab.send('Runtime.enable');
    return { tab, targetId: target.id };
  }
  async closeTab(handle) {
    try { handle?.tab?.close(); } catch {}
    if (handle?.targetId) await fetch(`http://127.0.0.1:${this.port}/json/close/${handle.targetId}`).catch(() => {});
  }
  async renderUrl(tab, url, { readyExpression = 'document.readyState==="complete"', timeoutMs = 12000, stableMs = 350 } = {}) {
    await tab.send('Page.navigate', { url });
    const start = Date.now();
    let ready = false;
    while (Date.now() - start < timeoutMs) {
      try { ready = Boolean(await tab.evaluate(readyExpression)); } catch {}
      if (ready) break;
      await sleep(450);
    }
    await sleep(stableMs);
    const html = await tab.evaluate('document.documentElement.outerHTML').catch(() => '');
    return { url, html, ready, elapsedMs: Date.now() - start };
  }
  async renderBatch(urls, options = {}) {
    const results = new Map();
    let cursor = 0;
    const workers = Array.from({ length: Math.min(this.concurrency, urls.length) }, async () => {
      const handle = await this.newTab();
      try {
        while (cursor < urls.length) {
          const index = cursor++;
          const current = urls[index];
          if (!current) break;
          try { results.set(current, await this.renderUrl(handle.tab, current, options)); }
          catch (error) { results.set(current, { url: current, html: '', ready: false, error: error.message, elapsedMs: 0 }); }
        }
      } finally { await this.closeTab(handle); }
    });
    await Promise.all(workers);
    return results;
  }
  async stop() {
    try { this.child?.kill(); } catch {}
    await sleep(250);
    try { fs.rmSync(this.userDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }); } catch {}
  }
}

export async function renderUrls(urls, options = {}) {
  const browser = new RenderBrowser(options);
  await browser.start();
  try { return await browser.renderBatch(urls, options); }
  finally { await browser.stop(); }
}

// Small Chrome DevTools Protocol helper used only by report-maker's browser
// acceptance tests. Runtime users never need Node.js or this file.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function launchBrowser({ width = 1440, height = 1000, mobile = false, dpr = 1, port = 9333 + Math.floor(Math.random() * 500), url = 'about:blank' } = {}) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsar-edge-'));
  const args = [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--metrics-recording-only',
    '--mute-audio', `--remote-debugging-port=${port}`, `--user-data-dir=${userDataDir}`, `--window-size=${Math.ceil(width)},${Math.ceil(height)}`,
    'about:blank',
  ];
  const proc = spawn(EDGE, args, { stdio: 'ignore', windowsHide: true });
  let version = null;
  for (let i = 0; i < 160; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) { version = await res.json(); break; }
    } catch { /* not ready */ }
    await sleep(100);
  }
  if (!version) { try { proc.kill(); } catch { /* ignore */ } throw new Error('Edge DevTools endpoint did not start'); }
  let pageInfo = null;
  for (let i = 0; i < 50; i++) {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    pageInfo = list.find((target) => target.type === 'page');
    if (pageInfo) break;
    await sleep(100);
  }
  if (!pageInfo) throw new Error('No page target found');
  const ws = new WebSocket(pageInfo.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject); });
  const cdp = new CDP(ws, proc, userDataDir, port);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Network.enable');
  await cdp.setViewport({ width, height, mobile, dpr });
  await cdp.navigate(url);
  return cdp;
}

class CDP {
  constructor(ws, proc, userDataDir, port) {
    this.ws = ws; this.proc = proc; this.userDataDir = userDataDir; this.port = port;
    this.nextId = 1; this.pending = new Map(); this.waiters = []; this.events = [];
    this.exceptions = []; this.consoleErrors = []; this.logErrors = []; this.requests = [];
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id) {
        const pending = this.pending.get(msg.id);
        if (!pending) return;
        this.pending.delete(msg.id);
        if (msg.error) pending.reject(new Error(msg.error.message + ' ' + JSON.stringify(msg.error.data || '')));
        else pending.resolve(msg.result);
        return;
      }
      this.events.push(msg);
      if (msg.method === 'Runtime.exceptionThrown') this.exceptions.push(msg.params.exceptionDetails);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        this.consoleErrors.push(msg.params.args.map((arg) => arg.value || arg.description || '').join(' '));
      }
      if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') this.logErrors.push(msg.params.entry);
      if (msg.method === 'Network.requestWillBeSent') this.requests.push(msg.params.request.url);
      for (const waiter of [...this.waiters]) {
        if (waiter.method !== msg.method) continue;
        clearTimeout(waiter.timer);
        this.waiters.splice(this.waiters.indexOf(waiter), 1);
        waiter.resolve(msg.params);
      }
    });
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  waitForEvent(method, timeout = 30000) {
    return new Promise((resolve, reject) => {
      const waiter = {
        method,
        resolve,
        timer: setTimeout(() => {
          this.waiters.splice(this.waiters.indexOf(waiter), 1);
          reject(new Error('Timeout waiting for ' + method));
        }, timeout),
      };
      this.waiters.push(waiter);
    });
  }
  async setViewport({ width, height, mobile = false, dpr = 1 }) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile, screenWidth: width, screenHeight: height });
  }
  async navigate(url, waitForLoad = true) {
    const loaded = waitForLoad ? this.waitForEvent('Page.loadEventFired', 30000).catch(() => null) : null;
    await this.send('Page.navigate', { url });
    if (loaded) await loaded;
    await sleep(700);
  }
  async evaluate(expression, awaitPromise = true) {
    const result = await this.send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true, userGesture: true });
    if (result.exceptionDetails) throw new Error('Evaluation failed: ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text));
    return result.result?.value;
  }
  async screenshot(file, fullPage = false) {
    let params = { format: 'png', fromSurface: true };
    if (fullPage) {
      const metrics = await this.send('Page.getLayoutMetrics');
      const size = metrics.cssContentSize || metrics.contentSize;
      params = { ...params, captureBeyondViewport: true, clip: { x: 0, y: 0, width: size.width, height: size.height, scale: 1 } };
    }
    const shot = await this.send('Page.captureScreenshot', params);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
    return file;
  }
  async scrollTo(selector, offset = 70) {
    await this.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const previous = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = 'auto';
      window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - ${offset}));
      document.documentElement.style.scrollBehavior = previous;
      return true;
    })()`);
    await sleep(450);
  }
  async close() {
    try { await Promise.race([this.send('Browser.close'), sleep(1500)]); } catch { /* ignore */ }
    try { this.ws.close(); } catch { /* ignore */ }
    try { this.proc.kill(); } catch { /* ignore */ }
    await sleep(250);
    try { fs.rmSync(this.userDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

export const fileUrl = (target) => pathToFileURL(path.resolve(target)).href;

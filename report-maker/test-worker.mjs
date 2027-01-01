import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const html = fs.readFileSync(path.join(ROOT, 'release', 'DeepSeek年度报告制作工具.html'), 'utf8');
const match = html.match(/<script id="worker-code" type="application\/octet-stream">([\s\S]*?)<\/script>/);
if (!match) throw new Error('worker-code not found');
const source = Buffer.from(match[1].trim(), 'base64').toString('utf8');
const dir = path.join(ROOT, '2027', 'deepseek_data-2027-01-01', 'chat_sessions');
const allNames = fs.readdirSync(dir).filter((name) => name.toLowerCase().endsWith('.json')).sort();
const limit = Number(process.env.REPORT_TEST_LIMIT || allNames.length);
const names = allNames.slice(0, limit);
const files = names.map((name) => ({
  name,
  size: fs.statSync(path.join(dir, name)).size,
  text: async () => fs.readFileSync(path.join(dir, name), 'utf8'),
  __path: path.join(dir, name),
}));

let resolveDone;
const events = [];
const self = {
  onmessage: null,
  postMessage(message) {
    events.push({ at: Date.now(), type: message.type, done: message.done, phase: message.phase, stage: message.stage });
    if (message.type === 'scanDone') {
      console.log('SCAN', { years: message.years, errors: message.errors });
      if (process.env.REPORT_TEST_SCAN_ONLY === '1') { resolveDone(message); return; }
      self.onmessage({ data: { type: 'generate', jobId: 2, files, names, year: 2026, rootLabel: 'deepseek_data-2027-01-01', exportFormat: 3, excludeIds: [], includeFull: true, includeSafe: true, signature: 'test' } });
    }
    if (message.type === 'error') { console.error('ERROR', message.message); resolveDone(message); }
    if (message.type === 'done') resolveDone(message);
  },
};
class FileReaderSync {
  readAsText(file) { return fs.readFileSync(file.__path, 'utf8'); }
}
const context = vm.createContext({ self, FileReaderSync, console, Intl, TextDecoder, setTimeout, clearTimeout });
vm.runInContext(source, context, { filename: 'worker-bundle.js' });

const started = Date.now();
self.onmessage({ data: { type: 'scan', jobId: 1, files, tzOffsetHours: 8 } });
const result = await new Promise((resolve) => { resolveDone = resolve; });
if (process.env.REPORT_TEST_SCAN_ONLY === '1') process.exit(0);
if (result.type !== 'done') throw new Error('worker did not produce a report');
console.log('DONE', { ms: Date.now() - started, summary: result.summary, events: events.length });
const artifacts = path.join(HERE, 'test-artifacts');
fs.mkdirSync(artifacts, { recursive: true });
fs.writeFileSync(path.join(artifacts, 'worker-sim-full.html'), result.fullHtml, 'utf8');
fs.writeFileSync(path.join(artifacts, 'worker-sim-safe.html'), result.safeHtml, 'utf8');
const safeText = result.safeHtml;
console.log('files', {
  fullHasExcerptAttr: result.fullHtml.includes('data-excerpts="on"'),
  safeHasExcerptAttr: safeText.includes('data-excerpts="on"'),
  fullLength: result.fullHtml.length,
  safeLength: safeText.length,
});

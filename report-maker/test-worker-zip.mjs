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
const artifacts = path.join(HERE, 'test-artifacts');
const zipPath = path.join(artifacts, 'deepseek_data-2027-01-01.zip');
const zipFile = new File([fs.readFileSync(zipPath)], 'deepseek_data-2027-01-01.zip', { type: 'application/zip' });

let resolveDone;
const events = [];
const self = {
  onmessage: null,
  postMessage(message) {
    events.push({ at: Date.now(), type: message.type, done: message.done, phase: message.phase, stage: message.stage });
    if (message.type === 'scanDone') {
      console.log('SCAN', {
        archiveName: message.archiveName,
        rootKey: message.rootKey,
        rootLabel: message.rootLabel,
        files: message.files,
        totalBytes: message.totalBytes,
        exportFormat: message.exportFormat,
        years: message.years,
        errors: message.errors,
      });
      if (process.env.REPORT_TEST_SCAN_ONLY === '1') { resolveDone(message); return; }
      self.onmessage({ data: {
        type: 'generateZip', jobId: 2, zipFile, rootKey: message.rootKey, archiveName: message.archiveName,
        rootLabel: message.rootLabel, exportFormat: message.exportFormat, year: 2026, excludeIds: [],
        includeFull: true, includeSafe: true, signature: 'zip-test',
      } });
    }
    if (message.type === 'error') { console.error('ERROR', message.message); resolveDone(message); }
    if (message.type === 'done') resolveDone(message);
  },
};
class FileReaderSync { readAsText() { throw new Error('not used in ZIP test'); } }
const context = vm.createContext({
  self, FileReaderSync, console, Intl, TextDecoder, TextEncoder, Blob, Response, DecompressionStream,
  setTimeout, clearTimeout,
});
vm.runInContext(source, context, { filename: 'worker-zip-bundle.js' });

const started = Date.now();
self.onmessage({ data: { type: 'scanZip', jobId: 1, zipFile, archiveName: zipFile.name, tzOffsetHours: 8 } });
const result = await new Promise((resolve) => { resolveDone = resolve; });
if (process.env.REPORT_TEST_SCAN_ONLY === '1') process.exit(result.type === 'scanDone' && result.files === 4314 ? 0 : 1);
if (result.type !== 'done') throw new Error('worker did not produce a ZIP report');
console.log('DONE', { ms: Date.now() - started, summary: result.summary, events: events.length });
fs.writeFileSync(path.join(artifacts, 'worker-zip-full.html'), result.fullHtml, 'utf8');
fs.writeFileSync(path.join(artifacts, 'worker-zip-safe.html'), result.safeHtml, 'utf8');
console.log('bytes', {
  full: Buffer.byteLength(result.fullHtml, 'utf8'),
  safe: Buffer.byteLength(result.safeHtml, 'utf8'),
});

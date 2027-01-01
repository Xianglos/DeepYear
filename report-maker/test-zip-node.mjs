import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const zipPath = path.join(HERE, 'test-artifacts', 'deepseek_data-2027-01-01.zip');
const source = fs.readFileSync(path.join(HERE, 'src', 'zip-reader.js'), 'utf8')
  + '\nexport { zipReadDirectory, zipFindExportRoots, zipManifestEntry, zipReadEntryText, zipRootLabel };\n';
const reader = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const file = new File([fs.readFileSync(zipPath)], 'deepseek_data-2027-01-01.zip', { type: 'application/zip' });
const started = Date.now();
const entries = await reader.zipReadDirectory(file);
const roots = reader.zipFindExportRoots(entries);
const root = roots[0];
const manifest = reader.zipManifestEntry(entries, root.rootKey);
const manifestData = JSON.parse(await reader.zipReadEntryText(file, manifest));
const years = new Map();
let failed = 0;
for (const entry of root.entries) {
  try {
    const raw = JSON.parse(await reader.zipReadEntryText(file, entry));
    for (const message of raw.messages || []) {
      const timestamp = Date.parse(message.inserted_at || '');
      if (!Number.isFinite(timestamp)) continue;
      const year = new Date(timestamp + 8 * 3600000).getUTCFullYear();
      const bucket = years.get(year) || { messages: 0, questions: 0 };
      bucket.messages += 1;
      if (message.role === 'USER') bucket.questions += 1;
      years.set(year, bucket);
    }
  } catch (error) {
    failed += 1;
    if (failed === 1) console.error(error);
  }
}
console.log({
  ms: Date.now() - started,
  allEntries: entries.length,
  roots: roots.map((item) => ({ rootKey: item.rootKey, sessions: item.entries.length })),
  manifest: manifestData,
  failed,
  years: Object.fromEntries([...years].sort((a, b) => b[0] - a[0])),
});
if (entries.length !== 4683 || roots.length !== 1 || root.entries.length !== 4314 || failed || manifestData.export_format_version !== 3) {
  process.exitCode = 1;
}
if (years.get(2026)?.questions !== 7681 || years.get(2026)?.messages !== 15546) process.exitCode = 2;

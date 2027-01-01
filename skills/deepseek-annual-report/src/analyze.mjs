import fs from 'node:fs';
import path from 'node:path';
import { analyzeRecords, classifySession } from './analyze-core.mjs';

export { classifySession, analyzeRecords };

export function findExportRoot(input) {
  const abs = path.resolve(input);
  if (fs.existsSync(path.join(abs, 'chat_sessions'))) return abs;
  const queue = [{ dir: abs, depth: 0 }];
  const found = [];
  while (queue.length) {
    const { dir, depth } = queue.shift();
    if (depth > 4) continue;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      const p = path.join(dir, e.name);
      if (e.name === 'chat_sessions') { found.push(dir); continue; }
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      queue.push({ dir: p, depth: depth + 1 });
    }
  }
  const unique = [...new Set(found)];
  if (unique.length === 1) return unique[0];
  if (!unique.length) throw new Error(`未找到 chat_sessions。请传入解压后的导出目录（包含 chat_sessions 与 manifest.json），当前：${abs}`);
  throw new Error(`找到多个可能的导出目录，请传入更具体的目录：\n${unique.join('\n')}`);
}

/**
 * Node.js adapter: locate and read a DeepSeek export, then run the shared core.
 */
export function analyzeExport(options) {
  const root = findExportRoot(options.input);
  const sessionDir = path.join(root, 'chat_sessions');
  const files = fs.readdirSync(sessionDir).filter((f) => f.toLowerCase().endsWith('.json')).sort();
  const exclude = new Set(options.excludeIds || []);
  const excludeFile = options.excludeFile ? path.resolve(options.excludeFile) : null;
  if (excludeFile) {
    if (!fs.existsSync(excludeFile)) throw new Error(`排除列表不存在：${excludeFile}`);
    for (const line of fs.readFileSync(excludeFile, 'utf8').split(/\r?\n/)) {
      const id = line.trim();
      if (id && !id.startsWith('#')) exclude.add(id);
    }
  }
  const manifestPath = path.join(root, 'manifest.json');
  let exportFormat = null;
  if (fs.existsSync(manifestPath)) {
    try { exportFormat = JSON.parse(fs.readFileSync(manifestPath, 'utf8')).export_format_version ?? null; } catch { /* metadata only */ }
  }
  const records = files.map((name) => ({
    name,
    readText: () => fs.readFileSync(path.join(sessionDir, name), 'utf8'),
  }));
  return analyzeRecords({
    records,
    year: options.year,
    tzOffsetHours: options.tzOffsetHours,
    excludeIds: [...exclude],
    exportFormat,
    rootLabel: root,
    onProgress: options.onProgress,
  });
}

#!/usr/bin/env node
/**
 * Build the single-file offline report maker.
 *
 * The browser bundle reuses the same rules and template as the CLI generator,
 * so there is only one source of truth for every statistic and every section.
 * Usage: node report-maker/build.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SKILL = path.join(ROOT, 'skills', 'deepseek-annual-report');
const SRC = path.join(SKILL, 'src');
const ASSETS = path.join(SKILL, 'assets');
const UI = path.join(HERE, 'src');
const OUT = path.join(ROOT, 'release');

const read = (file) => fs.readFileSync(file, 'utf8');
const readBase = (name) => read(path.join(SRC, name));

function exportedNames(code) {
  return [...code.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|class)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);
}
function stripModule(code) {
  return code
    .replace(/^import\s[\s\S]*?;\s*$/gm, '')
    .replace(/^export\s+/gm, '');
}

function buildWorker() {
  const lexiconCode = readBase('lexicon.mjs');
  const analyzeCode = readBase('analyze-core.mjs');
  const renderCode = readBase('render-core.mjs');
  const reportAssets = {
    template: read(path.join(ASSETS, 'template.html')),
    css: read(path.join(ASSETS, 'report.css')),
    js: read(path.join(ASSETS, 'report.js')),
  };

  const lexiconExports = exportedNames(lexiconCode);
  if (!lexiconExports.length) throw new Error('lexicon.mjs 没有识别到导出项');
  const lexiconBundle = [
    'const LEXICON = (() => {',
    stripModule(lexiconCode),
    `return { ${lexiconExports.join(', ')} };`,
    '})();',
  ].join('\n');

  const importMatch = analyzeCode.match(/import\s*\{([\s\S]*?)\}\s*from\s*['"]\.\/lexicon\.mjs['"];?/);
  if (!importMatch) throw new Error('analyze-core.mjs 的词典导入方式已变化，请更新构建脚本');
  const imported = importMatch[1].split(',').map((name) => name.trim()).filter(Boolean);
  const analyzeExports = exportedNames(analyzeCode);
  for (const required of ['analyzeRecords', 'classifySession']) {
    if (!analyzeExports.includes(required)) throw new Error(`analyze-core.mjs 缺少导出：${required}`);
  }
  const analyzeBundle = [
    `const ANALYZE_CORE = (({ ${imported.join(', ')} }) => {`,
    stripModule(analyzeCode),
    'return { analyzeRecords, classifySession };',
    '})(LEXICON);',
  ].join('\n');

  const renderExports = exportedNames(renderCode);
  if (!renderExports.includes('renderDocument')) throw new Error('render-core.mjs 缺少 renderDocument 导出');
  const renderBundle = [
    'const RENDER_CORE = (() => {',
    stripModule(renderCode),
    'return { renderDocument };',
    '})();',
  ].join('\n');

  const workerTail = read(path.join(UI, 'worker-tail.js'));
  const zipReader = read(path.join(UI, 'zip-reader.js'));
  const workerSource = [
    `const REPORT_ASSETS = ${JSON.stringify(reportAssets)};`,
    lexiconBundle,
    analyzeBundle,
    renderBundle,
    zipReader,
    workerTail,
  ].join('\n\n');
  // Fail at build time instead of in the browser if a transformation left a
  // module-only construct behind.
  if (/^\s*(?:import|export)\s/m.test(workerSource)) throw new Error('浏览器内核里仍残留 import/export 语法');
  new Function(workerSource);
  return workerSource;
}

function main() {
  const workerSource = buildWorker();
  const workerBase64 = Buffer.from(workerSource, 'utf8').toString('base64');
  const template = read(path.join(UI, 'index.html'));
  const css = read(path.join(UI, 'tool.css'));
  const js = read(path.join(UI, 'tool.js'));
  const html = template
    .replace('{{TOOL_CSS}}', () => css)
    .replace('{{WORKER_B64}}', () => workerBase64)
    .replace('{{TOOL_JS}}', () => js.replace(/<\/script/gi, '<\\/script'));
  if (html.includes('{{')) throw new Error('构建结果里仍有未替换的占位符');
  fs.mkdirSync(OUT, { recursive: true });
  const target = path.join(OUT, 'DeepSeek年度报告制作工具.html');
  fs.writeFileSync(target, html, 'utf8');
  const usageSource = path.join(HERE, 'USAGE.md');
  if (fs.existsSync(usageSource)) fs.copyFileSync(usageSource, path.join(OUT, '使用说明.md'));
  console.log('✓ 离线工具已构建');
  console.log(`  输出   ${target}`);
  console.log(`  大小   ${(Buffer.byteLength(html, 'utf8') / 1024).toFixed(0)} KB`);
  console.log(`  内核   ${(Buffer.byteLength(workerSource, 'utf8') / 1024).toFixed(0)} KB（内嵌，无外部依赖）`);
}

main();

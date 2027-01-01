#!/usr/bin/env node
/**
 * DeepSeek Annual Report generator
 * Usage: node scripts/generate.mjs --input <export-dir> --year 2026 --out report.html
 * No npm dependencies. Node.js 20+.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeExport, findExportRoot } from '../src/analyze.mjs';
import { renderDocument } from '../src/render.mjs';

const args = process.argv.slice(2);
function flag(name) { return args.includes(name); }
function value(name, fallback = null) {
  const i = args.indexOf(name);
  if (i === -1) return fallback;
  const v = args[i + 1];
  if (v === undefined || v.startsWith('--')) throw new Error(`${name} 需要一个参数`);
  return v;
}
function multi(name) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === name) {
      const v = args[i + 1];
      if (v === undefined || v.startsWith('--')) throw new Error(`${name} 需要一个参数`);
      out.push(...v.split(',').map((x) => x.trim()).filter(Boolean));
    }
  }
  return out;
}
function printHelp() {
  console.log(`DeepSeek 年度报告生成器\n\n用法：\n  node scripts/generate.mjs --input <导出目录或上级目录> [选项]\n\n选项：\n  --input, -i <dir>       解压后的导出目录，或其上级目录；也支持自动在当前目录寻找\n  --year <YYYY>           报告年份；默认取上一年（可随时用 --year 指定）\n  --out, -o <file>        输出 HTML 路径；默认 ./DeepSeek-<year>-年度报告.html\n  --no-excerpts           不把任何对话原文摘录写入 HTML（对外发送时推荐）\n  --exclude <id,id>       从统计中排除会话 ID，可重复；逗号分隔\n  --exclude-file <file>   排除列表文本，每行一个会话 ID，# 开头为注释\n  --profile <json>        可选的文案覆盖文件（alias、persona.keywords、newYearLine、narrative）\n  --summary-json <file>   额外写出统计 JSON（含摘要，默认不写；注意其中可能含私密内容）\n  --help, -h              显示此帮助\n\n说明：\n  · 生成器只读取 chat_sessions/*.json，不读取图片附件，不修改导出。\n  · 提问与回应按每条消息所属年份（北京时间）归入年度；延续到其他年份的会话，属于各年份的消息分别计入对应年度报告。\n  · 输出是自包含单文件 HTML，无外部字体、脚本、图片或网络请求。\n  · 默认会把短摘录写入 HTML（界面上默认模糊遮罩）；发送给他人前请用 --no-excerpts 重新生成。`);
}
function fail(message) {
  console.error(`\n✗ ${message}\n`);
  process.exit(1);
}

try {
  if (flag('--help') || flag('-h')) { printHelp(); process.exit(0); }

  const inputArg = value('--input', value('-i', process.cwd()));
  const yearArg = value('--year', null);
  const year = yearArg ? Number(yearArg) : new Date().getFullYear() - 1;
  if (!Number.isInteger(year) || year < 2000 || year > 2200) throw new Error('--year 必须是 2000–2200 之间的整数年份');
  const outArg = value('--out', value('-o', `DeepSeek-${year}-年度报告.html`));
  const outPath = path.resolve(outArg);
  const excludeIds = multi('--exclude');
  const excludeFile = value('--exclude-file', null);
  const profileArg = value('--profile', null);
  const summaryArg = value('--summary-json', null);

  const exportRoot = findExportRoot(inputArg);
  const started = Date.now();
  const stats = analyzeExport({ input: exportRoot, year, excludeIds, excludeFile });

  // Optional editorial overrides. This only changes presentation copy, never
  // the underlying computed numbers or definitions.
  if (profileArg) {
    const pPath = path.resolve(profileArg);
    if (!fs.existsSync(pPath)) throw new Error(`--profile 文件不存在：${pPath}`);
    let profile;
    try { profile = JSON.parse(fs.readFileSync(pPath, 'utf8')); } catch (err) { throw new Error(`--profile 不是有效 JSON：${err.message}`); }
    if (profile && typeof profile === 'object') {
      if (typeof profile.alias === 'string' && profile.alias.trim()) stats.share.aliasDefault = profile.alias.trim().slice(0, 24);
      if (profile.persona && typeof profile.persona === 'object') {
        if (Array.isArray(profile.persona.keywords) && profile.persona.keywords.length) {
          const keys = profile.persona.keywords
            .filter((k) => k && typeof k.name === 'string' && k.name.trim())
            .slice(0, 5)
            .map((k) => ({ name: String(k.name).trim().slice(0, 16), line: String(k.line || '').trim().slice(0, 48), evidence: String(k.evidence || '').trim().slice(0, 80) }));
          if (keys.length) { stats.persona.keywords = keys; stats.persona.headline = keys[0].name; stats.share.keywords = keys; stats.share.persona.headline = keys[0].name; }
        }
        if (typeof profile.persona.narrative === 'string' && profile.persona.narrative.trim()) stats.persona.narrative = profile.persona.narrative.trim();
        if (typeof profile.persona.newYearLine === 'string' && profile.persona.newYearLine.trim()) stats.persona.newYearLine = profile.persona.newYearLine.trim();
      }
    }
  }

  const includeExcerpts = !flag('--no-excerpts');
  const html = renderDocument(stats, { includeExcerpts });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, 'utf8');
  if (summaryArg) {
    const summaryPath = path.resolve(summaryArg);
    fs.mkdirSync(path.dirname(summaryPath), { recursive: true });
    fs.writeFileSync(summaryPath, JSON.stringify(stats, null, 2), 'utf8');
  }
  const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(0);
  console.log(`✓ 年度报告已生成`);
  console.log(`  报告年份   ${year}`);
  console.log(`  数据来源   ${exportRoot}`);
  console.log(`  年度会话   ${stats.identity.sessions} 场（${stats.identity.questions} 次提问，${stats.identity.activeDays} 个在场日）`);
  console.log(`  原文摘录   ${includeExcerpts ? '已写入短摘录（界面默认遮罩，可用 --no-excerpts 去除）' : '未写入'}`);
  if (stats.dataQuality.excludedSessions) console.log(`  已排除     ${stats.dataQuality.excludedSessions} 个会话`);
  if (stats.dataQuality.parseErrors) console.log(`  跳过损坏   ${stats.dataQuality.parseErrors} 个文件`);
  console.log(`  输出       ${outPath}`);
  console.log(`  文件大小   ${kb} KB · 用时 ${((Date.now() - started) / 1000).toFixed(1)}s`);
  console.log(`  隐私       CSP connect-src 'none'；无外链；原始导出未被修改`);
} catch (err) {
  fail(err && err.message ? err.message : String(err));
}

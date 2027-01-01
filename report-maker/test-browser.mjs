import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, fileUrl, sleep } from './cdp.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SOURCE = process.env.REPORT_TEST_SOURCE === 'folder' ? 'folder' : 'zip';
const TOOL = path.join(ROOT, 'release', 'DeepSeek年度报告制作工具.html');
const EXPORT_ROOT = path.join(ROOT, '2027', 'deepseek_data-2027-01-01');
const ARTIFACTS = path.join(HERE, 'test-artifacts');
const ZIP_PATH = path.join(ARTIFACTS, 'deepseek_data-2027-01-01.zip');
const DOWNLOADS = path.join(ARTIFACTS, `browser-downloads-${SOURCE}`);
const SHOTS = path.join(ARTIFACTS, 'shots');
fs.rmSync(DOWNLOADS, { recursive: true, force: true });
fs.mkdirSync(DOWNLOADS, { recursive: true });
fs.mkdirSync(SHOTS, { recursive: true });

const failures = [];
const check = (condition, message) => {
  if (!condition) failures.push(message);
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${message}`);
};
async function waitFor(browser, expression, timeout, label) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    try {
      const value = await browser.evaluate(expression);
      if (value) return value;
    } catch { /* page is navigating or worker is busy */ }
    await sleep(500);
  }
  throw new Error(`等待超时：${label}`);
}

const browser = await launchBrowser({ width: 1440, height: 1120, dpr: 1, url: fileUrl(TOOL) });
try {
  const boot = await browser.evaluate(`(() => ({
    title: document.title,
    h1: document.querySelector('h1')?.innerText,
    worker: document.querySelector('#worker-code')?.textContent.length || 0,
    generateDisabled: document.querySelector('#generateBtn')?.disabled,
    selectionHidden: document.querySelector('#selectionCard')?.hidden && getComputedStyle(document.querySelector('#selectionCard')).display === 'none',
    resultsHidden: document.querySelector('#results')?.hidden && getComputedStyle(document.querySelector('#results')).display === 'none',
    zipButton: document.querySelector('#zipBtn')?.textContent.trim(),
    folderButton: document.querySelector('#folderBtn')?.textContent.trim(),
    zipInput: document.querySelector('#zipInput')?.getAttribute('accept'),
    externalScripts: [...document.querySelectorAll('script[src], link[href]')].length,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
  }))()`);
  console.log('BOOT', boot);
  check(boot.title === 'DeepSeek 年度报告制作工具', '页面标题正确');
  check(boot.h1.includes('做成一份报告'), '主标题渲染');
  check(boot.worker > 100000, '内嵌内核已随 HTML 提供');
  check(boot.generateDisabled === true, '未选择记录前不能生成');
  check(boot.selectionHidden === true, '初始状态不显示未完成的文件选择卡');
  check(boot.resultsHidden === true, '初始状态不显示结果区');
  check(boot.zipButton === '选择 ZIP 文件' && boot.folderButton === '选择文件夹', '提供 ZIP 与文件夹两种入口');
  check(String(boot.zipInput).includes('.zip'), 'ZIP 文件选择器接受 .zip');
  check(boot.externalScripts === 0, '无外部脚本或样式依赖');
  check(boot.overflow <= 0, '桌面初始页面无横向溢出');
  await sleep(700);
  await browser.screenshot(path.join(SHOTS, `tool-initial-${SOURCE}.png`));
  await browser.screenshot(path.join(SHOTS, `tool-initial-${SOURCE}-full.png`), true);

  const doc = await browser.send('DOM.getDocument', { depth: 1 });
  const inputSelector = SOURCE === 'zip' ? '#zipInput' : '#folderInput';
  const input = await browser.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: inputSelector });
  await browser.send('DOM.setFileInputFiles', { nodeId: input.nodeId, files: [SOURCE === 'zip' ? ZIP_PATH : EXPORT_ROOT] });
  await waitFor(browser, `!document.querySelector('#selectionCard').hidden && !document.querySelector('#yearSelect').disabled`, 60000, '年份扫描');

  const selected = await browser.evaluate(`(() => ({
    name: document.querySelector('#selectionName').textContent,
    meta: document.querySelector('#selectionMeta').textContent,
    years: [...document.querySelectorAll('#yearSelect option')].map((o) => ({ value: o.value, label: o.textContent, disabled: o.disabled })),
    chosen: document.querySelector('#yearSelect').value,
    yearNote: document.querySelector('#yearNote').textContent,
    tag: document.querySelector('#selectionTag').textContent,
    generateDisabled: document.querySelector('#generateBtn').disabled,
  }))()`);
  console.log('SELECTED', selected);
  check(selected.name === (SOURCE === 'zip' ? 'deepseek_data-2027-01-01.zip' : 'deepseek_data-2027-01-01'), '识别到正确的导出目录');
  check(selected.meta.includes('4,314') && selected.meta.includes('导出格式 v3'), '展示会话数量与导出格式');
  check(selected.tag === (SOURCE === 'zip' ? '已读取 ZIP' : '已读取'), '显示正确的读取来源');
  check(SOURCE !== 'zip' || selected.meta.includes('(解压后)') || selected.meta.includes('（解压后）'), 'ZIP 模式说明体积为解压后大小');
  check(selected.years.length === 3 && selected.years[0].value === '2027', '可用年份按倒序排列');
  check(selected.chosen === '2026', '默认推荐上一年 2026');
  check(selected.generateDisabled === false, '扫描完成后可以生成');
  await sleep(500);
  await browser.screenshot(path.join(SHOTS, `tool-selected-${SOURCE}.png`));

  try { await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOADS, eventsEnabled: true }); }
  catch { await browser.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOADS }); }

  await browser.evaluate(`document.querySelector('#generateBtn').click(); true`);
  await sleep(1200);
  const during = await browser.evaluate(`(() => ({
    progressVisible: !document.querySelector('#progressBox').hidden,
    label: document.querySelector('#progressLabel').textContent,
    generateDisabled: document.querySelector('#generateBtn').disabled,
  }))()`);
  console.log('DURING', during);
  check(during.progressVisible, '生成时显示进度区域');
  check(during.generateDisabled, '生成过程中按钮禁用');

  await waitFor(browser, `!document.querySelector('#results').hidden || !document.querySelector('#generateError').hidden`, 240000, '报告生成');
  const error = await browser.evaluate(`document.querySelector('#generateError').hidden ? '' : document.querySelector('#generateError').textContent`);
  check(!error, `报告生成无错误${error ? `：${error}` : ''}`);
  if (error) throw new Error(error);

  const result = await browser.evaluate(`(() => ({
    year: document.querySelector('#resultYear').textContent,
    meta: document.querySelector('#resultMeta').textContent,
    stats: [...document.querySelectorAll('.result-stat')].map((el) => el.innerText.replace(/\\n/g, ' | ')),
    cards: [...document.querySelectorAll('.result-card')].map((el) => ({
      title: el.querySelector('h3')?.textContent,
      file: el.querySelector('.result-file span')?.textContent,
      previewHref: el.querySelector('.result-actions a')?.getAttribute('href'),
      downloadName: el.querySelector('.result-actions a.primary')?.getAttribute('download'),
      hasBlob: (el.querySelector('.result-actions a')?.getAttribute('href') || '').startsWith('blob:'),
    })),
    staleHidden: document.querySelector('#staleNote').hidden,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    ready: !document.querySelector('#results').hidden,
  }))()`);
  console.log('RESULT', result);
  check(result.year === '2026', '结果属于所选年份');
  check(result.stats.length === 4 && result.stats[0].includes('2,791') && result.stats[1].includes('7,681'), '结果摘要数字正确');
  check(result.stats[2].includes('355') && result.stats[3].includes('702'), '在场日与字数正确');
  check(result.cards.length === 2, '同时生成个人版与对外分享版');
  check(result.cards.every((card) => card.hasBlob), '报告预览与下载使用本地 Blob');
  check(result.cards[0].downloadName === 'DeepSeek-2026-年度报告.html', '个人版文件名正确');
  check(result.cards[1].downloadName === 'DeepSeek-2026-年度报告-无原文摘录版.html', '分享版文件名正确');
  check(result.overflow <= 0, '桌面结果页无横向溢出');
  check(result.staleHidden, '刚生成的结果不显示过期提示');

  await browser.scrollTo('#results', 40);
  await sleep(900);
  await browser.screenshot(path.join(SHOTS, `tool-results-${SOURCE}.png`));
  await browser.screenshot(path.join(SHOTS, `tool-results-${SOURCE}-full.png`), true);

  // Download both reports using the same buttons the user sees.
  await browser.evaluate(`document.querySelectorAll('.result-actions a.primary')[0].click(); true`);
  await waitFor(browser, `document.querySelector('#toast') && true`, 1000, 'toast').catch(() => {});
  await sleep(1600);
  await browser.evaluate(`document.querySelectorAll('.result-actions a.primary')[1].click(); true`);
  await sleep(2600);
  const downloaded = fs.readdirSync(DOWNLOADS).filter((name) => name.endsWith('.html')).sort();
  console.log('DOWNLOADS', downloaded);
  check(downloaded.includes('DeepSeek-2026-年度报告.html'), '个人版 HTML 已真实下载');
  check(downloaded.includes('DeepSeek-2026-年度报告-无原文摘录版.html'), '分享版 HTML 已真实下载');
  for (const name of downloaded) {
    const file = path.join(DOWNLOADS, name);
    const content = fs.readFileSync(file, 'utf8');
    check(content.includes('<!doctype html>') && content.includes('data-section="identity"'), `${name} 是完整报告`);
    check(!/https?:\/\/(?!www\.w3\.org)/.test(content), `${name} 没有外部网络资源引用`);
  }
  if (downloaded.length >= 2) {
    const full = fs.readFileSync(path.join(DOWNLOADS, 'DeepSeek-2026-年度报告.html'), 'utf8');
    const safe = fs.readFileSync(path.join(DOWNLOADS, 'DeepSeek-2026-年度报告-无原文摘录版.html'), 'utf8');
    check(full.length > safe.length, '个人版包含摘录，分享版已去除摘录');
    check(full.includes('data-excerpts') && safe.includes('data-excerpts'), '两份报告都带摘录控制状态');
  }

  // Preview: open the first Blob URL in a new tab and verify it became a page target.
  const beforeTargets = new Set((await (await fetch(`http://127.0.0.1:${browser.port}/json/list`)).json()).map((t) => t.id));
  await browser.evaluate(`document.querySelectorAll('.result-actions a:not(.primary)')[0].click(); true`);
  await sleep(2200);
  const targets = await (await fetch(`http://127.0.0.1:${browser.port}/json/list`)).json();
  const opened = targets.find((t) => t.type === 'page' && !beforeTargets.has(t.id) && String(t.url).startsWith('blob:'));
  console.log('PREVIEW', opened ? { id: opened.id, url: opened.url.slice(0, 40), title: opened.title } : targets.map((t) => ({ type: t.type, url: String(t.url).slice(0, 40) })));
  check(!!opened, '点击预览会打开本地报告新标签页');
  if (opened) check(String(opened.title).includes('DeepSeek 2026 年度报告'), '预览标签页加载了报告标题');

  // Changing an option must mark the displayed result as stale.
  await browser.evaluate(`(() => { const el = document.querySelector('#optSafe'); el.click(); return true; })()`);
  await sleep(300);
  const stale = await browser.evaluate(`!document.querySelector('#staleNote').hidden`);
  check(stale, '修改生成设置后会提示结果已过期');
  await browser.evaluate(`(() => { const el = document.querySelector('#optSafe'); el.click(); return true; })()`);
  await sleep(200);

  // Mobile layout.
  await browser.setViewport({ width: 390, height: 844, mobile: true, dpr: 2 });
  await sleep(800);
  const mobile = await browser.evaluate(`(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    heroVisible: !!document.querySelector('.hero h1') && getComputedStyle(document.querySelector('.hero h1')).display !== 'none',
    resultsVisible: !document.querySelector('#results').hidden,
  }))()`);
  console.log('MOBILE', mobile);
  check(mobile.overflow <= 0, '移动端无页面级横向溢出');
  check(mobile.resultsVisible, '移动端结果区仍在');
  await browser.evaluate(`document.querySelector('#results').scrollIntoView({ behavior: 'instant', block: 'start' }); true`);
  await sleep(500);
  await browser.screenshot(path.join(SHOTS, `tool-mobile-results-${SOURCE}.png`));
  await browser.evaluate(`window.scrollTo({ top: 0, behavior: 'instant' }); true`);
  await sleep(300);
  await browser.screenshot(path.join(SHOTS, `tool-mobile-top-${SOURCE}.png`));

  const httpRequests = browser.requests.filter((url) => /^https?:/i.test(url));
  check(httpRequests.length === 0, `页面没有发出 HTTP(S) 请求${httpRequests.length ? `：${httpRequests.join(', ')}` : ''}`);
  check(browser.exceptions.length === 0, `页面没有未捕获脚本异常${browser.exceptions.length ? `：${JSON.stringify(browser.exceptions[0]).slice(0, 300)}` : ''}`);
  check(browser.consoleErrors.length === 0, `页面没有 console error${browser.consoleErrors.length ? `：${browser.consoleErrors.join(' | ').slice(0, 400)}` : ''}`);
  console.log('FAILURES', failures.length);
  if (failures.length) process.exitCode = 1;
} finally {
  await browser.close();
}

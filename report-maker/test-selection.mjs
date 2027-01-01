import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, fileUrl, sleep } from './cdp.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const TOOL = path.join(ROOT, 'release', 'DeepSeek年度报告制作工具.html');
const ARTIFACTS = path.join(HERE, 'test-artifacts');
const FIXTURES = path.join(ARTIFACTS, 'test-fixtures');
const SAMPLE_PARENT = path.join(FIXTURES, 'sample-parent');
const EXPORT_DIR = path.join(SAMPLE_PARENT, 'deepseek_data-fixture');
const SESSIONS = path.join(EXPORT_DIR, 'chat_sessions');
const INVALID_ZIP = path.join(FIXTURES, 'not-a-zip.zip');

// A tiny synthetic export lets this test run without any real user records.
fs.rmSync(FIXTURES, { recursive: true, force: true });
fs.mkdirSync(SESSIONS, { recursive: true });
fs.writeFileSync(INVALID_ZIP, 'this is not a zip', 'utf8');
fs.writeFileSync(path.join(EXPORT_DIR, 'manifest.json'), JSON.stringify({ export_format_version: 3 }), 'utf8');
fs.writeFileSync(path.join(SESSIONS, 'fixture-session.json'), JSON.stringify({
  id: 'fixture-session',
  title: '测试对话',
  messages: [
    { role: 'USER', inserted_at: '2026-06-01T01:00:00.000Z', fragments: [{ type: 'REQUEST', content: '这是测试问题' }] },
    { role: 'ASSISTANT', inserted_at: '2026-06-01T01:00:01.000Z', fragments: [{ type: 'RESPONSE', content: '这是测试回答。' }] },
  ],
}), 'utf8');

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
    } catch { /* page is busy */ }
    await sleep(400);
  }
  throw new Error(`等待超时：${label}`);
}
async function setInput(browser, selector, files) {
  const doc = await browser.send('DOM.getDocument', { depth: 1 });
  const input = await browser.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector });
  await browser.send('DOM.setFileInputFiles', { nodeId: input.nodeId, files });
}

const browser = await launchBrowser({ width: 1440, height: 1000, mobile: false, dpr: 1, url: fileUrl(TOOL) });
try {
  // Invalid ZIPs must fail clearly and reset the picker for another attempt.
  await setInput(browser, '#zipInput', [INVALID_ZIP]);
  await waitFor(browser, `!document.querySelector('#folderError').hidden`, 15000, '无效 ZIP 的错误提示');
  const badZip = await browser.evaluate(`(() => ({
    error: document.querySelector('#folderError').innerText,
    selectionHidden: document.querySelector('#selectionCard').hidden,
    generateDisabled: document.querySelector('#generateBtn').disabled,
    pickReset: document.querySelector('#pickTitle').textContent,
  }))()`);
  console.log('INVALID ZIP', badZip);
  check(badZip.error.includes('ZIP'), '无效 ZIP 给出明确提示');
  check(badZip.selectionHidden && badZip.generateDisabled, '无效 ZIP 后清空选择并禁用生成');
  check(badZip.pickReset.includes('选择导出的 ZIP'), '错误后允许重新选择');
  await sleep(700);

  // A parent folder containing exactly one export must be located automatically.
  await setInput(browser, '#folderInput', [SAMPLE_PARENT]);
  await waitFor(browser, `document.querySelector('#folderError').hidden`, 10000, '开始扫描上一级目录');
  await waitFor(browser, `!document.querySelector('#selectionCard').hidden && !document.querySelector('#yearSelect').disabled`, 30000, '选择上一级目录并扫描');
  const folderIssue = await browser.evaluate(`document.querySelector('#folderError').hidden ? '' : document.querySelector('#folderError').innerText`);
  if (folderIssue) {
    console.error('FOLDER ERROR', folderIssue);
    failures.push(`选择上一级目录失败：${folderIssue}`);
  }
  const parent = await browser.evaluate(`(() => ({
    name: document.querySelector('#selectionName').textContent,
    meta: document.querySelector('#selectionMeta').textContent,
    selected: document.querySelector('#yearSelect').value,
    generateDisabled: document.querySelector('#generateBtn').disabled,
  }))()`);
  console.log('PARENT', parent);
  check(parent.name === 'deepseek_data-fixture', '选择上一级目录时自动定位唯一导出');
  check(parent.meta.includes('1 个会话文件') && parent.meta.includes('导出格式 v3') && parent.selected === '2026', '上一级目录识别会话、格式与年份');
  check(parent.generateDisabled === false, '上一级目录扫描后可生成');

  // Reload under mobile emulation so file picking above always happened in a
  // desktop context; this part checks the initial mobile layout.
  await browser.setViewport({ width: 390, height: 844, mobile: true, dpr: 2 });
  await browser.navigate(fileUrl(TOOL));
  await sleep(500);
  const mobile = await browser.evaluate(`(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    pill: document.querySelector('.offline-pill').innerText,
    pillFont: getComputedStyle(document.querySelector('.offline-pill')).fontSize,
    selectionHidden: document.querySelector('#selectionCard').hidden && getComputedStyle(document.querySelector('#selectionCard')).display === 'none',
    zipVisible: !!document.querySelector('#zipBtn') && getComputedStyle(document.querySelector('#zipBtn')).display !== 'none',
    folderVisible: !!document.querySelector('#folderBtn') && getComputedStyle(document.querySelector('#folderBtn')).display !== 'none',
  }))()`);
  console.log('MOBILE INITIAL', mobile);
  check(mobile.overflow <= 0, '移动端初始页无横向溢出');
  check(mobile.pill.includes('离线') && parseFloat(mobile.pillFont) >= 9, '移动端保留可读的离线标识');
  check(mobile.selectionHidden, '移动端初始状态不显示空的选择卡');
  check(mobile.zipVisible && mobile.folderVisible, '移动端可见 ZIP 与文件夹入口');
  check(browser.exceptions.length === 0, '页面没有未捕获脚本异常');
  check(browser.consoleErrors.length === 0, '页面没有 console error');
  fs.mkdirSync(path.join(ARTIFACTS, 'shots'), { recursive: true });
  await browser.screenshot(path.join(ARTIFACTS, 'shots', 'tool-mobile-initial-zip.png'));
  console.log('FAILURES', failures.length);
  if (failures.length) process.exitCode = 1;
} finally {
  await browser.close();
  fs.rmSync(FIXTURES, { recursive: true, force: true });
}

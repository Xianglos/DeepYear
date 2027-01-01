import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, fileUrl, sleep } from '../tools/cdp.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const TOOL = path.join(ROOT, 'release', 'DeepSeek年度报告制作工具.html');
const PARENT = path.join(ROOT, '2027');
const NO_EXPORT = path.join(ROOT, 'tools', 'test-fixtures', 'no-export');
fs.rmSync(NO_EXPORT, { recursive: true, force: true });
fs.mkdirSync(NO_EXPORT, { recursive: true });
fs.writeFileSync(path.join(NO_EXPORT, 'readme.txt'), 'not an export', 'utf8');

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
async function setFolder(browser, folder) {
  const doc = await browser.send('DOM.getDocument', { depth: 1 });
  const input = await browser.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#folderInput' });
  await browser.send('DOM.setFileInputFiles', { nodeId: input.nodeId, files: [folder] });
}

const browser = await launchBrowser({ width: 390, height: 844, mobile: true, dpr: 2, url: fileUrl(TOOL) });
try {
  await sleep(500);
  const mobile = await browser.evaluate(`(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    pill: document.querySelector('.offline-pill').innerText,
    pillFont: getComputedStyle(document.querySelector('.offline-pill')).fontSize,
    selectionHidden: document.querySelector('#selectionCard').hidden && getComputedStyle(document.querySelector('#selectionCard')).display === 'none',
  }))()`);
  console.log('MOBILE INITIAL', mobile);
  check(mobile.overflow <= 0, '移动端初始页无横向溢出');
  check(mobile.pill.includes('离线') && parseFloat(mobile.pillFont) >= 9, '移动端保留可读的离线标识');
  check(mobile.selectionHidden, '移动端初始状态不显示空的选择卡');
  await browser.screenshot(path.join(ROOT, 'tools', 'shots', 'tool-mobile-initial.png'));

  await browser.setViewport({ width: 1440, height: 1000, mobile: false, dpr: 1 });
  await setFolder(browser, PARENT);
  await waitFor(browser, `!document.querySelector('#selectionCard').hidden && !document.querySelector('#yearSelect').disabled`, 60000, '选择上一级目录并扫描');
  const parent = await browser.evaluate(`(() => ({
    name: document.querySelector('#selectionName').textContent,
    meta: document.querySelector('#selectionMeta').textContent,
    selected: document.querySelector('#yearSelect').value,
    generateDisabled: document.querySelector('#generateBtn').disabled,
  }))()`);
  console.log('PARENT', parent);
  check(parent.name === 'deepseek_data-2027-01-01', '选择上一级目录时自动定位唯一导出');
  check(parent.meta.includes('4,314') && parent.selected === '2026', '上一级目录扫描结果与直接选择一致');
  check(parent.generateDisabled === false, '上一级目录扫描后可生成');

  await setFolder(browser, NO_EXPORT);
  await waitFor(browser, `!document.querySelector('#folderError').hidden`, 15000, '无导出目录的错误提示');
  const failure = await browser.evaluate(`(() => ({
    error: document.querySelector('#folderError').innerText,
    selectionHidden: document.querySelector('#selectionCard').hidden,
    generateDisabled: document.querySelector('#generateBtn').disabled,
    pickReset: document.querySelector('#pickTitle').textContent,
  }))()`);
  console.log('NO EXPORT', failure);
  check(failure.error.includes('chat_sessions') && failure.error.includes('ZIP'), '错误提示说明解压与正确目录');
  check(failure.selectionHidden && failure.generateDisabled, '错误后清空选择并禁用生成');
  check(failure.pickReset.includes('选择解压后的文件夹'), '错误后允许重新选择');
  console.log('FAILURES', failures.length);
  if (failures.length) process.exitCode = 1;
} finally {
  await browser.close();
  fs.rmSync(NO_EXPORT, { recursive: true, force: true });
}

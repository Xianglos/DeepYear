import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, fileUrl, sleep } from './cdp.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const TOOL = path.join(ROOT, 'release', 'DeepYear.html');
const ARTIFACTS = path.join(HERE, 'test-artifacts');
const FIXTURES = path.join(ARTIFACTS, 'analysis-fixtures');
const DOWNLOADS = path.join(ARTIFACTS, 'analysis-downloads');

const thisYear = new Date().getFullYear();
const defaultYear = thisYear - 1;
const olderYear = defaultYear - 1;
const onlyYear = defaultYear - 2;

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buffer) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buffer.length; i++) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function u16(value) { const b = Buffer.alloc(2); b.writeUInt16LE(value); return b; }
function u32(value) { const b = Buffer.alloc(4); b.writeUInt32LE(value >>> 0); return b; }
function writeStoredZip(target, entries) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name, 'utf8');
    const content = Buffer.from(data, 'utf8');
    const crc = crc32(content);
    const header = Buffer.concat([
      u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0),
      u32(crc), u32(content.length), u32(content.length), u16(nameBytes.length), u16(0), nameBytes,
    ]);
    local.push(header, content);
    central.push(Buffer.concat([
      u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0),
      u32(crc), u32(content.length), u32(content.length), u16(nameBytes.length), u16(0), u16(0),
      u16(0), u16(0), u32(0), u32(offset), nameBytes,
    ]));
    offset += header.length + content.length;
  }
  const centralBuffer = Buffer.concat(central);
  const eocd = Buffer.concat([
    u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length),
    u32(centralBuffer.length), u32(offset), u16(0),
  ]);
  fs.writeFileSync(target, Buffer.concat([...local, centralBuffer, eocd]));
}

function message(role, at, content) {
  return {
    role,
    inserted_at: at,
    fragments: [{ type: role === 'USER' ? 'REQUEST' : 'RESPONSE', content }],
  };
}
function session(id, title, messages) {
  return { id, title, messages };
}
function exportEntries(rootName, sessions) {
  return [
    { name: `${rootName}/manifest.json`, data: JSON.stringify({ export_format_version: 3 }) },
    ...sessions.map((item) => ({
      name: `${rootName}/chat_sessions/${item.id}.json`,
      data: JSON.stringify(item),
    })),
  ];
}

fs.rmSync(FIXTURES, { recursive: true, force: true });
fs.mkdirSync(FIXTURES, { recursive: true });
fs.rmSync(DOWNLOADS, { recursive: true, force: true });
fs.mkdirSync(DOWNLOADS, { recursive: true });

// Two calendar years plus a session whose UTC date differs from its Beijing date.
const multiRoot = 'deepseek_data-analysis';
const multiSessions = [
  session('target-session', '目标年份对话', [
    message('USER', `${defaultYear}-06-01T01:00:00.000Z`, '目标年份第一次提问'),
    message('ASSISTANT', `${defaultYear}-06-01T01:00:01.000Z`, '目标年份第一次回答。'),
    message('USER', `${defaultYear}-06-02T01:00:00.000Z`, '目标年份第二次提问'),
  ]),
  session('older-session', '较早年份对话', [
    message('USER', `${olderYear}-03-10T02:00:00.000Z`, '较早年份第一次提问'),
    message('ASSISTANT', `${olderYear}-03-10T02:00:01.000Z`, '较早年份回答。'),
    message('USER', `${olderYear}-03-10T03:00:00.000Z`, '较早年份第二次提问'),
  ]),
  session('boundary-session', '跨年边界对话', [
    // 2026-12-31 16:30 UTC is 2027-01-01 00:30 in Beijing, so it belongs to defaultYear.
    message('USER', `${olderYear}-12-31T16:30:00.000Z`, '跨年边界提问'),
    message('ASSISTANT', `${olderYear}-12-31T16:30:01.000Z`, '跨年边界回答。'),
  ]),
  session('cross-session', '跨年长会话', [
    message('USER', `${defaultYear}-12-20T10:00:00.000Z`, '跨年长会话的第一次提问'),
    message('ASSISTANT', `${defaultYear}-12-20T10:00:01.000Z`, '跨年长会话的第一次回答。'),
    message('USER', `${thisYear}-01-05T10:00:00.000Z`, '跨年长会话的新年追问'),
    message('ASSISTANT', `${thisYear}-01-05T10:00:01.000Z`, '跨年长会话的新年回答。'),
  ]),
];
const multiZip = path.join(FIXTURES, 'deepseek_data-analysis.zip');
writeStoredZip(multiZip, exportEntries(multiRoot, multiSessions));

const noDefaultRoot = 'deepseek_data-only-older';
const noDefaultSessions = [
  session('only-session', '只有更早年份的对话', [
    message('USER', `${onlyYear}-05-01T01:00:00.000Z`, '只有更早年份的提问'),
    message('ASSISTANT', `${onlyYear}-05-01T01:00:01.000Z`, '只有更早年份的回答。'),
  ]),
];
const noDefaultZip = path.join(FIXTURES, 'deepseek_data-only-older.zip');
writeStoredZip(noDefaultZip, exportEntries(noDefaultRoot, noDefaultSessions));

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
    } catch { /* page is busy while the worker scans */ }
    await sleep(250);
  }
  throw new Error(`等待超时：${label}`);
}
async function setInput(browser, selector, files) {
  const doc = await browser.send('DOM.getDocument', { depth: 1 });
  const input = await browser.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector });
  await browser.send('DOM.setFileInputFiles', { nodeId: input.nodeId, files });
}

const browser = await launchBrowser({ width: 1440, height: 1180, mobile: false, dpr: 1, url: fileUrl(TOOL) });
try {
  try { await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOADS, eventsEnabled: true }); }
  catch { await browser.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOADS }); }

  const initial = await browser.evaluate(`(() => ({
    analysisEmptyVisible: !document.querySelector('#analysisEmpty').hidden,
    analysisResultHidden: document.querySelector('#analysisResult').hidden,
    progressHidden: document.querySelector('#analysisProgress').hidden,
    yearDisabled: document.querySelector('#yearSelect').disabled,
    yearHint: document.querySelector('#yearHint').textContent,
    generateDisabled: document.querySelector('#generateBtn').disabled,
    resultsHidden: document.querySelector('#results').hidden,
    stepNumbers: [...document.querySelectorAll('.step-no')].map((el) => el.textContent),
    analysisBeforeOptions: !!(document.querySelector('.panel-analysis').compareDocumentPosition(document.querySelector('.panel-options')) & Node.DOCUMENT_POSITION_FOLLOWING),
  }))()`);
  console.log('INITIAL', initial);
  check(initial.analysisEmptyVisible && initial.analysisResultHidden && initial.progressHidden, '初始状态展示待分析的说明，不展示分析结果');
  check(initial.yearDisabled && initial.generateDisabled && initial.resultsHidden, '初步分析前不能选年份、不能生成');
  check(initial.yearHint.includes(String(defaultYear)), '初始提示即说明默认年份为当前年份的上一年');
  check(initial.stepNumbers.join(',') === '01,02,03', '流程分为选择记录、初步分析、生成设置三步');
  check(initial.analysisBeforeOptions, '初步分析步骤位于选择记录之后、生成设置之前');

  await setInput(browser, '#zipInput', [multiZip]);
  await waitFor(browser, `!document.querySelector('#analysisResult').hidden && !document.querySelector('#yearSelect').disabled`, 30000, 'ZIP 初步分析');

  const analyzed = await browser.evaluate(`(() => ({
    name: document.querySelector('#selectionName').textContent,
    meta: document.querySelector('#selectionMeta').textContent,
    tag: document.querySelector('#selectionTag').textContent,
    analysisEmptyHidden: document.querySelector('#analysisEmpty').hidden,
    analysisResultVisible: !document.querySelector('#analysisResult').hidden,
    progressHidden: document.querySelector('#analysisProgress').hidden,
    stats: [...document.querySelectorAll('.analysis-stat')].map((el) => ({ value: el.querySelector('b')?.textContent, label: el.querySelector('span')?.textContent })),
    rows: [...document.querySelectorAll('.analysis-year-row')].map((el) => ({
      year: Number(el.dataset.year),
      text: el.innerText.replace(/\\n/g, ' | '),
      selected: el.classList.contains('is-selected'),
    })),
    hasCrossYearReminder: !!document.querySelector('#analysisCrossYear, .analysis-crossyear'),
    toastText: document.querySelector('#toast').textContent,
    chosen: document.querySelector('#yearSelect').value,
    options: [...document.querySelectorAll('#yearSelect option')].map((el) => ({ value: el.value, label: el.textContent, disabled: el.disabled, selected: el.selected })),
    yearHint: document.querySelector('#yearHint').textContent,
    yearNote: document.querySelector('#yearNote').textContent,
    yearWarn: document.querySelector('#yearNote').classList.contains('is-warn'),
    generateDisabled: document.querySelector('#generateBtn').disabled,
    resultsHidden: document.querySelector('#results').hidden,
    analysisMeta: document.querySelector('#analysisMeta').textContent,
  }))()`);
  console.log('ANALYZED', JSON.stringify(analyzed, null, 2));
  check(analyzed.name === 'deepseek_data-analysis.zip' && analyzed.tag === '已读取 ZIP', '分析完成后显示 ZIP 名称与已读取状态');
  check(analyzed.meta.includes('4 个会话文件'), '选择卡展示 ZIP 内会话数量');
  check(analyzed.analysisEmptyHidden && analyzed.analysisResultVisible && analyzed.progressHidden, 'ZIP 选择后自动完成初步分析并展示结果');
  check(analyzed.stats.map((item) => item.value).join(',') === '3,12,7,6', '初步分析按消息年份汇总年份、消息、提问与活跃天数');
  check(analyzed.rows.some((row) => row.year === defaultYear && row.text.includes('3 场会话') && row.text.includes('7 条消息') && row.text.includes('4 次提问') && row.text.includes('4 个活跃日')), '目标年份只统计属于该年的跨年对话片段');
  check(analyzed.rows.some((row) => row.year === olderYear && row.text.includes('1 场会话') && row.text.includes('3 条消息') && row.text.includes('2 次提问') && row.text.includes('1 个活跃日')), '较早年份统计正确');
  check(analyzed.rows.some((row) => row.year === thisYear && row.text.includes('1 场会话') && row.text.includes('2 条消息') && row.text.includes('1 次提问') && row.text.includes('1 个活跃日')), '跨年对话在后续年份的聊天也能作为普通对话分析');
  check(analyzed.options.some((item) => item.value === String(thisYear) && !item.disabled), '后续年份出现在年份下拉框中并可正常生成');
  check(!analyzed.hasCrossYearReminder && !analyzed.toastText.includes('跨年'), '工具界面不显示跨年长对话提醒');
  check(analyzed.chosen === String(defaultYear), '年份下拉框默认选中当前年份的上一年');
  check(analyzed.options.length === 3 && analyzed.options.find((item) => item.value === String(defaultYear))?.selected, '年份选项包含全部有消息的年份且默认年为其选中项');
  check(analyzed.options.find((item) => item.value === String(defaultYear))?.label.includes('默认'), '默认年份在选项中明确标记');
  check(analyzed.options.find((item) => item.value === String(defaultYear))?.label.includes('7 条消息') && analyzed.options.find((item) => item.value === String(defaultYear))?.label.includes('4 次提问'), '年份选项按消息年份显示统计摘要');
  check(analyzed.rows.find((row) => row.year === defaultYear)?.selected, '初步分析高亮默认年份');
  check(analyzed.yearHint.includes(String(defaultYear)) && analyzed.yearHint.includes(String(thisYear)), '页面显示默认年份的计算依据');
  check(!analyzed.yearWarn && analyzed.yearNote.includes(`${defaultYear}-01-01`) && !analyzed.yearNote.includes('跨年'), '默认年份说明按消息年份统计，不额外提示长对话');
  check(!analyzed.generateDisabled && analyzed.resultsHidden, '初步分析后可以生成，但尚未生成任何报告');
  check(analyzed.analysisMeta.includes('按每条消息的北京时间归入年份') && analyzed.analysisMeta.includes('此步骤尚未生成报告'), '初步分析结果明确说明按消息年份统计且不会直接生成报告');
  await browser.scrollTo('.maker', 24);
  await browser.screenshot(path.join(ARTIFACTS, 'shots', 'analysis-zip-desktop.png'));

  // The default year contains messages from three sessions, including the part
  // of a cross-year session that belongs to this year. The annual totals must
  // count those messages normally without a dedicated long-dialog reminder.
  await browser.evaluate(`document.querySelector('#generateBtn').click(); true`);
  await waitFor(browser, `!document.querySelector('#results').hidden || !document.querySelector('#generateError').hidden`, 60000, '按默认年份生成报告');
  const defaultGenerated = await browser.evaluate(`(() => ({
    error: document.querySelector('#generateError').hidden ? '' : document.querySelector('#generateError').textContent,
    year: document.querySelector('#resultYear').textContent,
    meta: document.querySelector('#resultMeta').textContent,
    stats: [...document.querySelectorAll('.result-stat')].map((el) => el.querySelector('b')?.textContent),
    cards: [...document.querySelectorAll('.result-card')].map((el) => ({ title: el.querySelector('h3')?.textContent, file: el.querySelector('.result-file span')?.textContent })),
  }))()`);
  console.log('DEFAULT YEAR GENERATED', defaultGenerated);
  check(!defaultGenerated.error, `默认年份生成无错误${defaultGenerated.error ? `：${defaultGenerated.error}` : ''}`);
  check(defaultGenerated.year === String(defaultYear), '默认年份报告使用所选年份作为报告年份');
  check(defaultGenerated.stats[0] === '3' && defaultGenerated.stats[1] === '4' && defaultGenerated.stats[2] === '4', '年度合计正常包含跨年对话在该年份内的消息');
  check(defaultGenerated.meta.includes(`${defaultYear} 年按消息所属时间（北京时间）统计`) && !defaultGenerated.meta.includes('跨年'), '结果摘要不提示跨年长对话');
  check(defaultGenerated.cards[0]?.file === `DeepSeek-${defaultYear}-年度报告.html`, '默认年份报告文件名正确');

  await browser.evaluate(`document.querySelectorAll('.result-actions a.primary')[0].click(); document.querySelectorAll('.result-actions a.primary')[1].click(); true`);
  await sleep(1800);
  const fullFile = path.join(DOWNLOADS, `DeepSeek-${defaultYear}-年度报告.html`);
  const safeFile = path.join(DOWNLOADS, `DeepSeek-${defaultYear}-年度报告-无原文摘录版.html`);
  check(fs.existsSync(fullFile) && fs.existsSync(safeFile), '个人版与分享版均成功下载');
  if (fs.existsSync(fullFile) && fs.existsSync(safeFile)) {
    const fullHtml = fs.readFileSync(fullFile, 'utf8');
    const safeHtml = fs.readFileSync(safeFile, 'utf8');
    check(!fullHtml.includes('data-section="crossyear"') && !fullHtml.includes('data-nav="crossyear"'), '年度报告不再设置独立的跨年长会话章节');
    check(!fullHtml.includes('crossyear-aside') && !fullHtml.includes('顺便提一句'), '年度报告不单独提示存在跨年长对话');
    check(fullHtml.includes('目标年份第一次提问'), '完整版保留年度普通会话的原文摘录');
    check(!safeHtml.includes('跨年长会话的第一次提问') && !safeHtml.includes('跨年长会话的新年追问'), '分享版不写入原文摘录');
    check(!safeHtml.includes('crossyear-aside') && !safeHtml.includes('顺便提一句'), '分享版同样不提示跨年长对话');
    check(fullHtml.length > 100000 && !/https?:\/\/(?!www\.w3\.org)/.test(fullHtml), '生成的完整报告自包含且不含外部网络资源');
  }

  // The later year now has its own ordinary report: the cross-year session's
  // messages from that year count normally and become the longest session.
  await browser.evaluate(`(() => {
    const select = document.querySelector('#yearSelect');
    select.value = String(${thisYear});
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await sleep(150);
  const laterYearSelected = await browser.evaluate(`(() => ({
    chosen: document.querySelector('#yearSelect').value,
    yearNote: document.querySelector('#yearNote').textContent,
    yearWarn: document.querySelector('#yearNote').classList.contains('is-warn'),
    generateDisabled: document.querySelector('#generateBtn').disabled,
    selectedRows: [...document.querySelectorAll('.analysis-year-row.is-selected')].map((el) => Number(el.dataset.year)),
  }))()`);
  console.log('LATER YEAR SELECTED', laterYearSelected);
  check(laterYearSelected.chosen === String(thisYear) && laterYearSelected.selectedRows.join(',') === String(thisYear), '跨年对话延续到的后续年份可选中并高亮');
  check(!laterYearSelected.yearWarn && laterYearSelected.yearNote.includes(`${thisYear}-01-01`) && !laterYearSelected.generateDisabled, '后续年份有用户提问时可以正常生成报告');
  await browser.evaluate(`document.querySelector('#generateBtn').click(); true`);
  await waitFor(browser, `!document.querySelector('#results').hidden || !document.querySelector('#generateError').hidden`, 60000, '按跨年对话的后续年份生成报告');
  const laterGenerated = await browser.evaluate(`(() => ({
    error: document.querySelector('#generateError').hidden ? '' : document.querySelector('#generateError').textContent,
    year: document.querySelector('#resultYear').textContent,
    stats: [...document.querySelectorAll('.result-stat')].map((el) => el.querySelector('b')?.textContent),
    meta: document.querySelector('#resultMeta').textContent,
    cards: [...document.querySelectorAll('.result-card')].map((el) => el.querySelector('.result-file span')?.textContent),
  }))()`);
  console.log('LATER YEAR GENERATED', laterGenerated);
  check(!laterGenerated.error && laterGenerated.year === String(thisYear), '跨年对话的后续年份可独立成报');
  check(laterGenerated.stats[0] === '1' && laterGenerated.stats[1] === '1' && laterGenerated.stats[2] === '1', '后续年份只统计属于该年份的消息，不重复计算创建年份部分');
  check(laterGenerated.meta.includes(`${thisYear} 年按消息所属时间（北京时间）统计`) && !laterGenerated.meta.includes('跨年'), '后续年份工具结果也不提示跨年长对话');
  check(laterGenerated.cards[0] === `DeepSeek-${thisYear}-年度报告.html`, '后续年份报告文件名使用所选年份');
  await browser.evaluate(`document.querySelectorAll('.result-actions a.primary')[0].click(); true`);
  await sleep(1500);
  const laterFullFile = path.join(DOWNLOADS, `DeepSeek-${thisYear}-年度报告.html`);
  check(fs.existsSync(laterFullFile), '后续年份报告可正常下载');
  if (fs.existsSync(laterFullFile)) {
    const laterHtml = fs.readFileSync(laterFullFile, 'utf8');
    check(laterHtml.includes('跨年长会话的新年追问'), '后续年份报告把跨年对话当作普通会话分析');
    check(!laterHtml.includes('data-section="crossyear"') && !laterHtml.includes('crossyear-aside') && !laterHtml.includes('顺便提一句'), '后续年份报告不单独提示跨年长对话');
  }

  await browser.evaluate(`(() => {
    const select = document.querySelector('#yearSelect');
    select.value = String(${olderYear});
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await sleep(150);
  const switched = await browser.evaluate(`(() => ({
    chosen: document.querySelector('#yearSelect').value,
    selectedRows: [...document.querySelectorAll('.analysis-year-row.is-selected')].map((el) => Number(el.dataset.year)),
    yearNote: document.querySelector('#yearNote').textContent,
    yearWarn: document.querySelector('#yearNote').classList.contains('is-warn'),
    generateDisabled: document.querySelector('#generateBtn').disabled,
  }))()`);
  console.log('SWITCHED', switched);
  check(switched.chosen === String(olderYear) && switched.selectedRows.join(',') === String(olderYear), '切换年份后选中并高亮指定年份');
  check(!switched.yearWarn && switched.yearNote.includes(`${olderYear}-01-01`) && !switched.yearNote.includes('跨年') && !switched.generateDisabled, '有数据的指定年份可以直接生成');

  await browser.evaluate(`document.querySelector('#generateBtn').click(); true`);
  await waitFor(browser, `!document.querySelector('#results').hidden || !document.querySelector('#generateError').hidden`, 60000, '按所选年份生成报告');
  const generated = await browser.evaluate(`(() => ({
    error: document.querySelector('#generateError').hidden ? '' : document.querySelector('#generateError').textContent,
    year: document.querySelector('#resultYear').textContent,
    cards: [...document.querySelectorAll('.result-card')].map((el) => el.querySelector('.result-file span')?.textContent),
    resultsVisible: !document.querySelector('#results').hidden,
  }))()`);
  console.log('GENERATED', generated);
  check(!generated.error, `按指定年份生成无错误${generated.error ? `：${generated.error}` : ''}`);
  check(generated.resultsVisible && generated.year === String(olderYear), '生成的报告属于用户指定的年份');
  check(generated.cards.some((name) => name.includes(String(olderYear))), '报告文件名使用用户指定的年份');

  // A ZIP that lacks the required previous-year records still keeps lastYear
  // as the selected default, but must not allow an empty report to be generated.
  await setInput(browser, '#zipInput', [noDefaultZip]);
  await waitFor(browser, `document.querySelector('#selectionName').textContent === 'deepseek_data-only-older.zip' && !document.querySelector('#analysisResult').hidden && !document.querySelector('#yearSelect').disabled`, 30000, '无默认年份 ZIP 初步分析');
  const missing = await browser.evaluate(`(() => ({
    chosen: document.querySelector('#yearSelect').value,
    selectedOption: (() => { const el = document.querySelector('#yearSelect').selectedOptions[0]; return el ? { value: el.value, label: el.textContent, disabled: el.disabled } : null; })(),
    options: [...document.querySelectorAll('#yearSelect option')].map((el) => ({ value: el.value, label: el.textContent, disabled: el.disabled })),
    yearNote: document.querySelector('#yearNote').textContent,
    yearWarn: document.querySelector('#yearNote').classList.contains('is-warn'),
    generateDisabled: document.querySelector('#generateBtn').disabled,
    stats: [...document.querySelectorAll('.analysis-stat')].map((el) => el.querySelector('b')?.textContent),
    rows: [...document.querySelectorAll('.analysis-year-row')].map((el) => Number(el.dataset.year)),
    chosenLabel: document.querySelector('#yearSelect option:checked')?.textContent || '',
  }))()`);
  console.log('MISSING DEFAULT YEAR', JSON.stringify(missing, null, 2));
  check(missing.chosen === String(defaultYear), '日志缺少上一年记录时仍默认选中当前年份的上一年');
  check(missing.selectedOption?.value === String(defaultYear) && missing.selectedOption.disabled, '缺失的默认年份显示为选中但禁用');
  check(missing.options.length === 2 && missing.options.find((item) => item.value === String(defaultYear))?.label.includes('暂无记录'), '缺失的默认年份在下拉框中标记为暂无记录');
  check(missing.yearWarn && missing.yearNote.includes(`日志中没有 ${defaultYear} 年的用户提问`), '缺失默认年份时给出明确警告');
  check(missing.generateDisabled, '默认年份没有数据时禁止生成，避免空报告');
  check(missing.stats.join(',') === '1,2,1,1' && missing.rows.join(',') === String(onlyYear), '新 ZIP 的初步分析只统计自己的日志');
  check(missing.rows.includes(onlyYear) && !missing.rows.includes(olderYear), '切换 ZIP 后不残留上一次分析结果');

  await browser.evaluate(`(() => {
    const select = document.querySelector('#yearSelect');
    select.value = String(${onlyYear});
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await sleep(150);
  const recovered = await browser.evaluate(`(() => ({
    chosen: document.querySelector('#yearSelect').value,
    yearWarn: document.querySelector('#yearNote').classList.contains('is-warn'),
    generateDisabled: document.querySelector('#generateBtn').disabled,
    selectedRows: [...document.querySelectorAll('.analysis-year-row.is-selected')].map((el) => Number(el.dataset.year)),
  }))()`);
  console.log('RECOVERED', recovered);
  check(recovered.chosen === String(onlyYear) && !recovered.yearWarn && !recovered.generateDisabled, '改选有记录的年份后恢复正常生成');
  check(recovered.selectedRows.join(',') === String(onlyYear), '改选后高亮对应年份');

  await browser.setViewport({ width: 390, height: 844, mobile: true, dpr: 2 });
  await sleep(500);
  const mobile = await browser.evaluate(`(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    statsColumns: getComputedStyle(document.querySelector('.analysis-stats')).gridTemplateColumns.split(' ').length,
    inputBeforeAnalysis: !!(document.querySelector('.panel-input').compareDocumentPosition(document.querySelector('.panel-analysis')) & Node.DOCUMENT_POSITION_FOLLOWING),
    analysisBeforeOptions: !!(document.querySelector('.panel-analysis').compareDocumentPosition(document.querySelector('.panel-options')) & Node.DOCUMENT_POSITION_FOLLOWING),
  }))()`);
  console.log('MOBILE ANALYSIS', mobile);
  check(mobile.overflow <= 0, '移动端初步分析结果无横向溢出');
  check(mobile.statsColumns === 2, '移动端分析摘要使用两列布局');
  check(mobile.inputBeforeAnalysis && mobile.analysisBeforeOptions, '移动端按选择记录、初步分析、生成设置的顺序排列');
  await browser.scrollTo('.panel-analysis', 16);
  await browser.screenshot(path.join(ARTIFACTS, 'shots', 'analysis-mobile.png'));
  await browser.scrollTo('.maker', 16);
  await sleep(250);
  await browser.screenshot(path.join(ARTIFACTS, 'shots', 'analysis-maker-mobile.png'));

  const httpRequests = browser.requests.filter((url) => /^https?:/i.test(url));
  check(httpRequests.length === 0, `初步分析流程没有发出 HTTP(S) 请求${httpRequests.length ? `：${httpRequests.join(', ')}` : ''}`);
  check(browser.exceptions.length === 0, `初步分析流程没有未捕获脚本异常${browser.exceptions.length ? `：${JSON.stringify(browser.exceptions[0]).slice(0, 300)}` : ''}`);
  check(browser.consoleErrors.length === 0, `初步分析流程没有 console error${browser.consoleErrors.length ? `：${browser.consoleErrors.join(' | ').slice(0, 300)}` : ''}`);
  console.log('FAILURES', failures.length);
  if (failures.length) process.exitCode = 1;
} finally {
  await browser.close();
  fs.rmSync(FIXTURES, { recursive: true, force: true });
}

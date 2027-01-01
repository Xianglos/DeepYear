// Runs inside a dedicated Web Worker. ANALYZE_CORE, RENDER_CORE,
// REPORT_ASSETS and the ZIP reader are injected above this file by
// report-maker/build.mjs.

const TZ_OFFSET_HOURS = 8;

function localYearAndDay(timestamp) {
  const date = new Date(timestamp + TZ_OFFSET_HOURS * 3600000);
  const year = date.getUTCFullYear();
  return {
    year,
    dayKey: year * 10000 + (date.getUTCMonth() + 1) * 100 + date.getUTCDate(),
  };
}

function errorMessage(error) {
  if (!error) return '未知错误';
  return String(error.message || error);
}

function addSessionToYear(raw, years) {
  const messages = Array.isArray(raw.messages) ? raw.messages : [];
  const sessionYears = new Set();
  let firstTimestamp = Infinity;
  let lastTimestamp = -Infinity;
  for (const item of messages) {
    const timestamp = Date.parse(item.inserted_at || '');
    if (!Number.isFinite(timestamp)) continue;
    if (timestamp < firstTimestamp) firstTimestamp = timestamp;
    if (timestamp > lastTimestamp) lastTimestamp = timestamp;
    const { year, dayKey } = localYearAndDay(timestamp);
    let entry = years.get(year);
    if (!entry) {
      entry = {
        year,
        messages: 0,
        questions: 0,
        answers: 0,
        sessions: 0,
        activeDays: new Set(),
        firstTimestamp: timestamp,
        lastTimestamp: timestamp,
      };
      years.set(year, entry);
    }
    entry.messages += 1;
    if (item.role === 'USER') entry.questions += 1;
    else if (item.role === 'ASSISTANT') entry.answers += 1;
    entry.activeDays.add(dayKey);
    if (timestamp < entry.firstTimestamp) entry.firstTimestamp = timestamp;
    if (timestamp > entry.lastTimestamp) entry.lastTimestamp = timestamp;
    if (!sessionYears.has(year)) {
      entry.sessions += 1;
      sessionYears.add(year);
    }
  }
}

async function scanYears(message) {
  const years = new Map();
  let errors = 0;
  const files = Array.isArray(message.files) ? message.files : [];
  for (let i = 0; i < files.length; i++) {
    try {
      addSessionToYear(JSON.parse(await files[i].text()), years);
    } catch {
      errors += 1;
    }
    const done = i + 1;
    if (done % 100 === 0 || done === files.length) {
      self.postMessage({ type: 'scanProgress', jobId: message.jobId, done, total: files.length, source: 'folder' });
    }
  }
  postScanDone(message, {
    sourceType: 'folder',
    years,
    errors,
  });
}

async function scanZip(message) {
  const file = message.zipFile;
  const archiveName = message.archiveName || file.name || '导出的 ZIP';
  const entries = await zipReadDirectory(file);
  const roots = zipFindExportRoots(entries);
  if (!roots.length) {
    throw new Error('这个 ZIP 里没有找到 chat_sessions/*.json。请确认它是未修改的 DeepSeek 导出包。');
  }
  if (roots.length > 1) {
    const names = roots.slice(0, 4).map((root) => zipRootLabel(root.rootKey, archiveName)).join('、');
    throw new Error(`压缩包内有多个可能的导出目录：${names}${roots.length > 4 ? ' 等' : ''}。请解压后选择目标文件夹，或只保留一个导出目录后重新压缩。`);
  }
  const root = roots[0];
  const manifest = zipManifestEntry(entries, root.rootKey);
  let exportFormat = null;
  if (manifest) {
    try {
      const parsed = JSON.parse(await zipReadEntryText(file, manifest));
      if (parsed && Number.isFinite(Number(parsed.export_format_version))) exportFormat = Number(parsed.export_format_version);
    } catch { /* metadata only */ }
  }

  const years = new Map();
  let errors = 0;
  let firstError = '';
  for (let i = 0; i < root.entries.length; i++) {
    try {
      addSessionToYear(JSON.parse(await zipReadEntryText(file, root.entries[i])), years);
    } catch (error) {
      errors += 1;
      if (!firstError) firstError = errorMessage(error);
    }
    const done = i + 1;
    if (done % 50 === 0 || done === root.entries.length) {
      self.postMessage({ type: 'scanProgress', jobId: message.jobId, done, total: root.entries.length, source: 'zip' });
    }
  }
  if (!years.size && firstError) throw new Error(`无法读取 ZIP 内的会话文件：${firstError}`);
  postScanDone(message, {
    sourceType: 'zip',
    years,
    errors,
    archiveName,
    rootKey: root.rootKey,
    rootLabel: zipRootLabel(root.rootKey, archiveName),
    files: root.entries.length,
    totalBytes: root.entries.reduce((sum, entry) => sum + (Number(entry.uncompressedSize) || 0), 0),
    exportFormat,
  });
}

function postScanDone(message, data) {
  const years = [...data.years.values()]
    .map(({ activeDays, ...entry }) => ({ ...entry, activeDays: activeDays.size }))
    .sort((a, b) => b.year - a.year);
  const summary = years.reduce((total, item) => {
    total.sessions += item.sessions;
    total.messages += item.messages;
    total.questions += item.questions;
    total.answers += item.answers;
    total.activeDays += item.activeDays;
    return total;
  }, { years: years.length, sessions: 0, messages: 0, questions: 0, answers: 0, activeDays: 0 });
  self.postMessage({
    type: 'scanDone',
    jobId: message.jobId,
    ...data,
    years,
    summary,
  });
}

function analyzeAndReply(message, records) {
  const stats = ANALYZE_CORE.analyzeRecords({
    records,
    year: message.year,
    tzOffsetHours: message.tzOffsetHours ?? TZ_OFFSET_HOURS,
    excludeIds: message.excludeIds || [],
    exportFormat: message.exportFormat ?? null,
    rootLabel: message.rootLabel || '已选择的导出文件夹',
    onProgress: (progress) => self.postMessage({ type: 'progress', jobId: message.jobId, ...progress }),
  });
  self.postMessage({ type: 'stage', jobId: message.jobId, stage: 'rendering' });
  const fullHtml = message.includeFull
    ? RENDER_CORE.renderDocument(stats, { includeExcerpts: true, assets: REPORT_ASSETS })
    : null;
  const safeHtml = message.includeSafe
    ? RENDER_CORE.renderDocument(stats, { includeExcerpts: false, assets: REPORT_ASSETS })
    : null;
  self.postMessage({
    type: 'done',
    jobId: message.jobId,
    signature: message.signature || null,
    year: message.year,
    fullHtml,
    safeHtml,
    summary: {
      year: message.year,
      sessions: stats.identity.sessions,
      questions: stats.identity.questions,
      activeDays: stats.identity.activeDays,
      totalChars: stats.identity.totalChars,
      files: stats.dataQuality.files,
      parseErrors: stats.dataQuality.parseErrors,
      excludedSessions: stats.dataQuality.excludedSessions,
      full: !!fullHtml,
      safe: !!safeHtml,
    },
  });
}

function generate(message) {
  self.postMessage({ type: 'stage', jobId: message.jobId, stage: 'reading' });
  const files = Array.isArray(message.files) ? message.files : [];
  const names = Array.isArray(message.names) ? message.names : [];
  const reader = new FileReaderSync();
  const records = files.map((file, index) => ({
    name: names[index] || file.name || `session-${index + 1}.json`,
    readText: () => reader.readAsText(file, 'utf-8'),
  }));
  analyzeAndReply(message, records);
}

async function generateZip(message) {
  self.postMessage({ type: 'stage', jobId: message.jobId, stage: 'reading' });
  const file = message.zipFile;
  const entries = await zipReadDirectory(file);
  const roots = zipFindExportRoots(entries);
  const root = roots.find((item) => item.rootKey === (message.rootKey || ''));
  if (!root) throw new Error('ZIP 内没有找到之前选择的导出目录。请重新选择 ZIP。');

  const total = root.entries.length;
  if (!total) throw new Error('ZIP 内没有可读取的会话文件。');
  const texts = new Array(total);
  let failed = 0;
  let firstError = '';
  for (let i = 0; i < total; i++) {
    try {
      texts[i] = await zipReadEntryText(file, root.entries[i]);
    } catch (error) {
      texts[i] = null;
      failed += 1;
      if (!firstError) firstError = errorMessage(error);
    }
    const done = i + 1;
    if (done % 25 === 0 || done === total) {
      self.postMessage({ type: 'progress', jobId: message.jobId, phase: 'zip', done, total });
    }
  }
  if (failed === total) throw new Error(`ZIP 内的会话文件都无法解压：${firstError}`);
  const records = root.entries.map((entry, index) => ({
    name: entry.baseName,
    readText: () => {
      const text = texts[index];
      texts[index] = null;
      return text === null ? '{' : text;
    },
  }));
  analyzeAndReply(message, records);
}

function reportError(message, error) {
  self.postMessage({ type: 'error', jobId: message.jobId, message: errorMessage(error) });
}

self.onmessage = (event) => {
  const message = event.data || {};
  try {
    if (message.type === 'scan') {
      scanYears(message).catch((error) => reportError(message, error));
    } else if (message.type === 'scanZip') {
      scanZip(message).catch((error) => reportError(message, error));
    } else if (message.type === 'generate') {
      generate(message);
    } else if (message.type === 'generateZip') {
      generateZip(message).catch((error) => reportError(message, error));
    }
  } catch (error) {
    reportError(message, error);
  }
};

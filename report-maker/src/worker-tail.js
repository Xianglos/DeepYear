// Runs inside a dedicated Web Worker. ANALYZE_CORE, RENDER_CORE and
// REPORT_ASSETS are injected above this file by report-maker/build.mjs.

const TZ_OFFSET_HOURS = 8;

function localYear(timestamp) {
  return new Date(timestamp + TZ_OFFSET_HOURS * 3600000).getUTCFullYear();
}

function errorMessage(error) {
  if (!error) return '未知错误';
  return String(error.message || error);
}

async function scanYears(message) {
  const years = new Map();
  let errors = 0;
  const files = Array.isArray(message.files) ? message.files : [];
  for (let i = 0; i < files.length; i++) {
    try {
      const raw = JSON.parse(await files[i].text());
      const messages = Array.isArray(raw.messages) ? raw.messages : [];
      for (const item of messages) {
        const timestamp = Date.parse(item.inserted_at || '');
        if (!Number.isFinite(timestamp)) continue;
        const year = localYear(timestamp);
        let entry = years.get(year);
        if (!entry) {
          entry = { year, messages: 0, questions: 0 };
          years.set(year, entry);
        }
        entry.messages += 1;
        if (item.role === 'USER') entry.questions += 1;
      }
    } catch {
      errors += 1;
    }
    const done = i + 1;
    if (done % 100 === 0 || done === files.length) {
      self.postMessage({ type: 'scanProgress', jobId: message.jobId, done, total: files.length });
    }
  }
  self.postMessage({
    type: 'scanDone',
    jobId: message.jobId,
    years: [...years.values()].sort((a, b) => b.year - a.year),
    errors,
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

self.onmessage = (event) => {
  const message = event.data || {};
  try {
    if (message.type === 'scan') {
      scanYears(message).catch((error) => {
        self.postMessage({ type: 'error', jobId: message.jobId, message: errorMessage(error) });
      });
    } else if (message.type === 'generate') {
      generate(message);
    }
  } catch (error) {
    self.postMessage({ type: 'error', jobId: message.jobId, message: errorMessage(error) });
  }
};

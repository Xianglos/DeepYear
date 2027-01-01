(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const els = {
    pickZone: $('#pickZone'),
    folderInput: $('#folderInput'),
    zipInput: $('#zipInput'),
    zipBtn: $('#zipBtn'),
    folderBtn: $('#folderBtn'),
    pickTitle: $('#pickTitle'),
    pickSub: $('#pickSub'),
    folderError: $('#folderError'),
    selectionCard: $('#selectionCard'),
    selectionName: $('#selectionName'),
    selectionMeta: $('#selectionMeta'),
    selectionTag: $('#selectionTag'),
    analysisEmpty: $('#analysisEmpty'),
    analysisProgress: $('#analysisProgress'),
    analysisLabel: $('#analysisLabel'),
    analysisElapsed: $('#analysisElapsed'),
    analysisTrack: $('#analysisTrack'),
    analysisBar: $('#analysisBar'),
    analysisDetail: $('#analysisDetail'),
    analysisResult: $('#analysisResult'),
    analysisStats: $('#analysisStats'),
    analysisBreakdown: $('#analysisBreakdown'),
    analysisMeta: $('#analysisMeta'),
    yearSelect: $('#yearSelect'),
    yearHint: $('#yearHint'),
    yearNote: $('#yearNote'),
    optFull: $('#optFull'),
    optSafe: $('#optSafe'),
    optionError: $('#optionError'),
    excludeIds: $('#excludeIds'),
    generateBtn: $('#generateBtn'),
    progressBox: $('#progressBox'),
    progressLabel: $('#progressLabel'),
    progressElapsed: $('#progressElapsed'),
    progressTrack: $('#progressTrack'),
    progressBar: $('#progressBar'),
    progressDetail: $('#progressDetail'),
    generateError: $('#generateError'),
    results: $('#results'),
    resultYear: $('#resultYear'),
    resultMeta: $('#resultMeta'),
    resultStats: $('#resultStats'),
    resultGrid: $('#resultGrid'),
    staleNote: $('#staleNote'),
    toast: $('#toast'),
  };

  const state = {
    selection: null,
    years: [],
    analysis: null,
    worker: null,
    workerUrl: null,
    jobId: 0,
    busyKind: null,
    timer: 0,
    startedAt: 0,
    generatedSignature: null,
    reports: null,
    toastTimer: 0,
  };

  const nf = new Intl.NumberFormat('zh-CN');
  const nf1 = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }
  function formatNumber(n) { return nf.format(Number(n) || 0); }
  function formatWan(n) {
    const value = (Number(n) || 0) / 10000;
    return value >= 100 ? nf.format(Math.round(value)) : nf1.format(value);
  }
  function formatBytes(bytes) {
    const mb = (Number(bytes) || 0) / 1048576;
    return mb >= 1024 ? `${nf1.format(mb / 1024)} GB` : `${nf1.format(mb)} MB`;
  }
  function formatElapsed(ms) {
    const seconds = Math.max(0, Math.floor(ms / 1000));
    return seconds >= 60 ? `${Math.floor(seconds / 60)} 分 ${String(seconds % 60).padStart(2, '0')} 秒` : `${seconds} 秒`;
  }
  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => els.toast.classList.remove('is-visible'), 3000);
  }
  function currentYear() {
    return new Date().getFullYear();
  }
  function defaultReportYear() {
    return currentYear() - 1;
  }
  function resetYearSelector(placeholder = '完成初步分析后选择年份', hint = `完成初步分析后可选，默认 ${defaultReportYear()} 年`) {
    els.yearSelect.innerHTML = '';
    const option = document.createElement('option');
    option.textContent = placeholder;
    els.yearSelect.appendChild(option);
    els.yearSelect.disabled = true;
    els.yearHint.textContent = hint;
    updateYearNote();
  }
  function resetAnalysis() {
    state.analysis = null;
    els.analysisEmpty.hidden = false;
    els.analysisResult.hidden = true;
    els.analysisStats.innerHTML = '';
    els.analysisBreakdown.innerHTML = '';
    els.analysisMeta.textContent = '';
  }

  // ---------- Worker lifecycle ----------
  function ensureWorker() {
    if (state.worker) return state.worker;
    try {
      const base64 = $('#worker-code').textContent.trim();
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const code = new TextDecoder('utf-8').decode(bytes);
      state.workerUrl = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      state.worker = new Worker(state.workerUrl);
      state.worker.onmessage = onWorkerMessage;
      state.worker.onerror = (event) => {
        event.preventDefault();
        const kind = state.busyKind;
        setBusy(null);
        if (kind === 'scan') failFolder('工具内核没有启动成功。请刷新页面后重试；如果仍失败，请换用最新版 Edge 或 Chrome。');
        else showGenerateError('生成过程中断。请刷新页面后重试，并确认浏览器为最新版 Edge 或 Chrome。');
      };
      return state.worker;
    } catch (err) {
      throw new Error(`无法启动本地分析内核：${err && err.message ? err.message : err}`);
    }
  }

  function onWorkerMessage(event) {
    const message = event.data;
    if (!message || message.jobId !== state.jobId) return;
    if (message.type === 'scanProgress') {
      const fromZip = message.source === 'zip';
      setAnalysisProgress({
        label: `正在初步分析日志 · ${formatNumber(message.done)} / ${formatNumber(message.total)}`,
        detail: fromZip ? '只解压会话 JSON 与清单，汇总每年的消息、提问与活跃天数，不读取图片附件。' : '只读取会话时间，汇总每年的消息、提问与活跃天数，不读取图片附件。',
        percent: message.total ? (message.done / message.total) * 100 : 0,
        indeterminate: false,
      });
    } else if (message.type === 'scanDone') {
      finishScan(message);
    } else if (message.type === 'progress') {
      if (message.phase === 'zip') {
        setProgress({
          label: `正在解压会话 · ${formatNumber(message.done)} / ${formatNumber(message.total)}`,
          detail: '从 ZIP 中按需解压会话 JSON，不写入磁盘，也不读取图片附件。',
          percent: message.total ? (message.done / message.total) * 100 : 0,
          indeterminate: false,
        });
      } else if (message.phase === 'sessions') {
        setProgress({
          label: `正在分析会话 · ${formatNumber(message.done)} / ${formatNumber(message.total)}`,
          detail: '正在识别话题、提问方式和表达信号。请不要关闭页面。',
          percent: message.total ? (message.done / message.total) * 100 : 0,
          indeterminate: false,
        });
      }
    } else if (message.type === 'stage') {
      if (message.stage === 'reading') {
        setProgress({ label: '正在读取并分析记录', detail: '会话归类完成后会立即汇总统计。请不要关闭页面。', indeterminate: true });
      } else if (message.stage === 'rendering') {
        setProgress({ label: '正在排版报告', detail: '把统计结果填进离线模板并生成图表。', percent: 100, indeterminate: false });
      }
    } else if (message.type === 'done') {
      finishGenerate(message);
    } else if (message.type === 'error') {
      const kind = state.busyKind;
      setBusy(null);
      if (kind === 'scan') failFolder(message.message || '读取记录时发生错误。');
      else showGenerateError(message.message || '生成报告时发生错误。');
    }
  }

  // ---------- Busy / progress ----------
  function applyProgress(target, { label, detail, percent = null, indeterminate = false }) {
    target.label.textContent = label;
    target.detail.textContent = detail;
    target.track.classList.toggle('is-indeterminate', indeterminate);
    target.track.removeAttribute('aria-valuenow');
    if (indeterminate || percent === null) {
      target.bar.style.width = '';
    } else {
      const safe = Math.max(0, Math.min(100, percent));
      target.bar.style.width = `${safe}%`;
      target.track.setAttribute('aria-valuenow', String(Math.round(safe)));
    }
  }
  function setProgress(options) {
    applyProgress({
      label: els.progressLabel,
      detail: els.progressDetail,
      track: els.progressTrack,
      bar: els.progressBar,
    }, options);
  }
  function setAnalysisProgress(options) {
    applyProgress({
      label: els.analysisLabel,
      detail: els.analysisDetail,
      track: els.analysisTrack,
      bar: els.analysisBar,
    }, options);
  }
  function tickTimer() {
    if (!state.startedAt) return;
    const elapsed = formatElapsed(Date.now() - state.startedAt);
    if (state.busyKind === 'scan') els.analysisElapsed.textContent = elapsed;
    else if (state.busyKind === 'generate') els.progressElapsed.textContent = elapsed;
  }
  function setBusy(kind) {
    state.busyKind = kind;
    const busy = !!kind;
    els.folderInput.disabled = busy;
    els.zipInput.disabled = busy;
    els.zipBtn.disabled = busy;
    els.folderBtn.disabled = busy;
    els.pickZone.classList.toggle('is-busy', busy);
    els.yearSelect.disabled = busy || !state.selection || !state.years.length;
    els.optFull.disabled = busy;
    els.optSafe.disabled = busy;
    els.excludeIds.disabled = busy;
    clearInterval(state.timer);
    els.analysisProgress.hidden = kind !== 'scan';
    els.progressBox.hidden = kind !== 'generate';
    if (busy) {
      state.startedAt = Date.now();
      if (kind === 'scan') {
        els.analysisEmpty.hidden = true;
        els.analysisResult.hidden = true;
        els.analysisElapsed.textContent = '0 秒';
        setAnalysisProgress({
          label: '正在初步分析日志',
          detail: '只读取会话 JSON，汇总每年的消息、提问与活跃天数。请不要关闭页面。',
          indeterminate: true,
        });
      } else {
        els.progressElapsed.textContent = '0 秒';
        setProgress({ label: '正在准备分析', detail: '请不要关闭页面。', indeterminate: true });
      }
      state.timer = setInterval(tickTimer, 1000);
    } else {
      state.startedAt = 0;
    }
    updateGenerateButton();
  }

  // ---------- Folder selection ----------
  function failFolder(message) {
    els.folderError.textContent = message;
    els.folderError.hidden = false;
    els.pickZone.classList.remove('is-selected', 'is-busy');
    els.pickTitle.textContent = '点击选择导出的 ZIP，不用解压';
    els.folderInput.disabled = false;
    els.folderInput.value = '';
    els.zipInput.disabled = false;
    els.zipInput.value = '';
    els.zipBtn.disabled = false;
    els.folderBtn.disabled = false;
    state.selection = null;
    state.years = [];
    state.analysis = null;
    resetYearSelector();
    resetAnalysis();
    els.selectionCard.hidden = true;
    updateGenerateButton();
  }

  function locateExportRoots(fileList) {
    const roots = new Map();
    for (const raw of fileList) {
      const file = raw.file || raw;
      const rel = String(raw.path || file.webkitRelativePath || file.name || '').replace(/\\/g, '/');
      const segments = rel.split('/').filter(Boolean);
      const name = file.name || segments[segments.length - 1] || '';
      for (let i = 0; i < segments.length - 1; i++) {
        if (segments[i] !== 'chat_sessions') continue;
        if (i + 2 !== segments.length) continue;
        if (!name.toLowerCase().endsWith('.json')) continue;
        const rootKey = segments.slice(0, i).join('/');
        let bucket = roots.get(rootKey);
        if (!bucket) {
          bucket = { rootKey, label: rootKey ? rootKey.split('/').pop() : '所选 chat_sessions 文件夹', files: [] };
          roots.set(rootKey, bucket);
        }
        bucket.files.push({ name, file, path: rel });
      }
    }
    for (const bucket of roots.values()) bucket.files.sort((a, b) => a.name.localeCompare(b.name));
    return [...roots.values()];
  }

  async function readManifest(allFiles, rootKey) {
    if (!rootKey) return null;
    const manifestPath = `${rootKey}/manifest.json`;
    const item = allFiles.find((entry) => entry.path === manifestPath);
    if (!item) return null;
    try {
      const parsed = JSON.parse(await item.file.text());
      return parsed && Number.isFinite(Number(parsed.export_format_version)) ? Number(parsed.export_format_version) : null;
    } catch { return null; }
  }

  async function handleFolder(fileList) {
    if (!fileList || !fileList.length) return;
    const selectedFiles = [...fileList];
    clearReports();
    els.folderError.hidden = true;
    els.generateError.hidden = true;
    els.folderInput.value = '';
    els.zipInput.value = '';
    state.years = [];
    state.selection = null;
    resetAnalysis();
    resetYearSelector('等待初步分析…', `初步分析完成后可选，默认 ${defaultReportYear()} 年`);
    els.selectionCard.hidden = true;
    updateGenerateButton();

    const allFiles = selectedFiles.map((file) => ({
      file,
      name: file.name,
      path: String(file.webkitRelativePath || file.name).replace(/\\/g, '/'),
      size: file.size || 0,
    }));
    const roots = locateExportRoots(allFiles);
    if (!roots.length) {
      failFolder('没有找到 chat_sessions/*.json。请选择解压后的 deepseek_data-… 文件夹（或它的上一级），或者回到上方直接选择原始 ZIP 文件。');
      return;
    }
    if (roots.length > 1) {
      const names = roots.slice(0, 4).map((root) => root.label).join('、');
      failFolder(`检测到多个可能的导出目录：${names}${roots.length > 4 ? ' 等' : ''}。请直接选择目标 deepseek_data-… 文件夹，或只包含一个导出目录的上一级文件夹。`);
      return;
    }
    const root = roots[0];
    if (!root.files.length) {
      failFolder('chat_sessions 文件夹里没有可读取的 JSON 会话文件。');
      return;
    }

    const exportFormat = await readManifest(allFiles, root.rootKey);
    const selection = {
      sourceType: 'folder',
      rootKey: root.rootKey,
      label: root.label,
      files: root.files,
      exportFormat,
      totalBytes: root.files.reduce((sum, entry) => sum + (Number(entry.file.size) || 0), 0),
    };
    state.selection = selection;
    els.selectionName.textContent = root.label;
    els.selectionMeta.textContent = `${formatNumber(root.files.length)} 个会话文件 · 等待初步分析`;
    els.selectionTag.textContent = '已选择';
    els.selectionCard.hidden = false;
    setBusy('scan');
    try {
      const worker = ensureWorker();
      state.jobId += 1;
      worker.postMessage({ type: 'scan', jobId: state.jobId, files: selection.files.map((entry) => entry.file), tzOffsetHours: 8 });
    } catch (err) {
      setBusy(null);
      failFolder(err && err.message ? err.message : '无法启动本地分析内核。');
    }
  }

  async function handleZip(file) {
    if (!file) return;
    if (!/\.zip$/i.test(file.name || '')) {
      failFolder('请选择从 DeepSeek 导出的 .zip 文件。如果记录已经解压，也可以选择文件夹。');
      return;
    }
    clearReports();
    els.folderError.hidden = true;
    els.generateError.hidden = true;
    els.folderInput.value = '';
    els.zipInput.value = '';
    state.years = [];
    state.analysis = null;
    state.selection = {
      sourceType: 'zip',
      zipFile: file,
      archiveName: file.name || '导出的 ZIP',
      rootKey: '',
      label: file.name || '导出的 ZIP',
      exportFormat: null,
      files: [],
      fileCount: 0,
      totalBytes: 0,
    };
    resetAnalysis();
    resetYearSelector('等待初步分析…', `初步分析完成后可选，默认 ${defaultReportYear()} 年`);
    els.selectionName.textContent = file.name || '导出的 ZIP';
    els.selectionMeta.textContent = '已选择 ZIP · 等待初步分析';
    els.selectionTag.textContent = '已选择';
    els.selectionCard.hidden = false;
    updateGenerateButton();
    setBusy('scan');
    try {
      const worker = ensureWorker();
      state.jobId += 1;
      worker.postMessage({ type: 'scanZip', jobId: state.jobId, zipFile: file, archiveName: file.name || '导出的 ZIP', tzOffsetHours: 8 });
    } catch (err) {
      setBusy(null);
      failFolder(err && err.message ? err.message : '无法启动本地分析内核。');
    }
  }

  function finishScan(message) {
    setBusy(null);
    if (!state.selection) return;
    if (message.sourceType === 'zip') {
      state.selection = {
        ...state.selection,
        rootKey: message.rootKey || '',
        label: message.rootLabel || state.selection.archiveName,
        archiveName: message.archiveName || state.selection.archiveName,
        exportFormat: message.exportFormat ?? state.selection.exportFormat ?? null,
        fileCount: Number(message.files) || 0,
        totalBytes: Number(message.totalBytes) || 0,
      };
    }
    const detectedYears = Array.isArray(message.years) ? message.years.filter((item) => item && Number.isFinite(Number(item.year)) && Number(item.messages) > 0) : [];
    if (!detectedYears.length) {
      failFolder('这些会话文件里没有可读取的消息时间。请确认选择的是未修改的 DeepSeek 导出目录。');
      return;
    }
    if (!detectedYears.some((item) => Number(item.questions) > 0)) {
      failFolder('这些会话里没有用户提问，无法生成年度报告。请检查是否选对了导出目录。');
      return;
    }
    const nowYear = currentYear();
    const lastYear = defaultReportYear();
    const yearMap = new Map(detectedYears.map((item) => [Number(item.year), { ...item, year: Number(item.year) }]));
    // Keep the required default visible even when the archive has no records
    // for that year. It stays disabled so a report cannot be generated from an
    // empty default by accident.
    if (!yearMap.has(lastYear)) {
      yearMap.set(lastYear, {
        year: lastYear,
        messages: 0,
        questions: 0,
        answers: 0,
        sessions: 0,
        activeDays: 0,
        missing: true,
      });
    }
    const years = [...yearMap.values()].sort((a, b) => b.year - a.year);
    state.years = years;

    els.yearSelect.innerHTML = '';
    for (const item of years) {
      const option = document.createElement('option');
      option.value = String(item.year);
      const summary = item.missing
        ? '暂无记录'
        : `${formatNumber(item.messages)} 条消息 · ${formatNumber(item.questions)} 次提问`;
      const suffix = item.year === lastYear ? ' · 默认' : '';
      option.textContent = `${item.year} 年 · ${summary}${suffix}`;
      option.disabled = Number(item.questions) === 0;
      els.yearSelect.appendChild(option);
    }
    els.yearSelect.value = String(lastYear);
    els.yearSelect.disabled = false;

    const s = state.selection;
    const formatText = s.exportFormat ? ` · 导出格式 v${s.exportFormat}` : '';
    const invalidText = message.errors ? ` · ${formatNumber(message.errors)} 个文件无法解析` : '';
    const fromZip = s.sourceType === 'zip';
    const fileCount = fromZip ? s.fileCount : s.files.length;
    const prefix = fromZip ? `${s.label} · ` : '';
    const sizeNote = fromZip ? '（解压后）' : '';
    els.selectionName.textContent = fromZip ? s.archiveName : s.label;
    els.selectionMeta.textContent = `${prefix}${formatNumber(fileCount)} 个会话文件 · ${formatBytes(s.totalBytes)}${sizeNote}${formatText}${invalidText}`;
    els.selectionTag.textContent = fromZip ? '已读取 ZIP' : '已读取';
    els.selectionCard.hidden = false;
    els.pickZone.classList.add('is-selected');
    els.pickZone.classList.remove('is-busy');
    els.pickTitle.textContent = '点击重新选择 ZIP 或文件夹';
    els.folderInput.disabled = false;
    els.zipInput.disabled = false;
    els.zipBtn.disabled = false;
    els.folderBtn.disabled = false;
    els.yearHint.textContent = `默认 ${lastYear} 年（${nowYear} - 1）· ${detectedYears.length} 个有记录的年份`;
    const summary = message.summary || {
      years: detectedYears.length,
      sessions: detectedYears.reduce((total, item) => total + (Number(item.sessions) || 0), 0),
      messages: detectedYears.reduce((total, item) => total + (Number(item.messages) || 0), 0),
      questions: detectedYears.reduce((total, item) => total + (Number(item.questions) || 0), 0),
      activeDays: detectedYears.reduce((total, item) => total + (Number(item.activeDays) || 0), 0),
    };
    renderAnalysis(summary, detectedYears, fileCount, Number(message.errors) || 0);
    updateYearNote();
    updateGenerateButton();
    showGenerateError(null);
    toast(`初步分析完成，默认年份 ${lastYear} 年，可以确认后生成报告`);
  }

  function renderAnalysis(summary, detectedYears, fileCount, parseErrors) {
    state.analysis = { summary, years: detectedYears };
    els.analysisEmpty.hidden = true;
    els.analysisResult.hidden = false;
    els.analysisStats.innerHTML = [
      [formatNumber(summary.years), '个有记录的年份'],
      [formatNumber(summary.messages), '条消息'],
      [formatNumber(summary.questions), '次用户提问'],
      [formatNumber(summary.activeDays), '个活跃日'],
    ].map(([value, label]) => `<div class="analysis-stat"><b>${escapeHtml(value)}</b><span>${escapeHtml(label)}</span></div>`).join('');

    const maxMessages = Math.max(1, ...detectedYears.map((item) => Number(item.messages) || 0));
    const rows = [...detectedYears].sort((a, b) => Number(b.year) - Number(a.year)).map((item) => {
      const messages = Number(item.messages) || 0;
      const sessions = Number(item.sessions) || 0;
      const width = Math.max(messages > 0 ? 4 : 0, Math.round((messages / maxMessages) * 100));
      return `<div class="analysis-year-row" data-year="${escapeHtml(item.year)}">
        <span class="analysis-year-label">${escapeHtml(item.year)}</span>
        <div class="analysis-year-main">
          <div class="analysis-year-top"><b>${formatNumber(sessions)} 场会话 · ${formatNumber(messages)} 条消息</b><span>${formatNumber(item.questions)} 次提问 · ${formatNumber(item.activeDays)} 个活跃日</span></div>
          <div class="analysis-year-bar" aria-hidden="true"><i style="width:${width}%"></i></div>
        </div>
      </div>`;
    }).join('');
    els.analysisBreakdown.innerHTML = `<div class="analysis-breakdown-head"><span>各年日志分布</span><small>按消息数显示</small></div>${rows}`;

    const invalidText = parseErrors ? ` · ${formatNumber(parseErrors)} 个文件无法解析` : '';
    els.analysisMeta.textContent = `已初步分析 ${formatNumber(fileCount)} 个会话文件${invalidText} · 按每条消息的北京时间归入年份；此步骤尚未生成报告`;
    syncAnalysisSelection();
  }

  function syncAnalysisSelection() {
    const selectedYear = els.yearSelect.value;
    for (const row of els.analysisBreakdown.querySelectorAll('.analysis-year-row')) {
      row.classList.toggle('is-selected', row.dataset.year === selectedYear);
    }
  }

  function updateYearNote() {
    const year = Number(els.yearSelect.value);
    syncAnalysisSelection();
    els.yearNote.classList.remove('is-warn');
    if (!state.selection || !state.years.length || !Number.isFinite(year)) {
      els.yearNote.textContent = '年份按每条消息在本地的北京时间归属。';
      return;
    }
    els.yearNote.textContent = `统计 ${year}-01-01 00:00 至 ${year}-12-31 23:59（北京时间）内的用户提问与 AI 回应。`;
    const item = state.years.find((x) => Number(x.year) === year);
    if (!item || Number(item.questions) === 0) {
      const missing = !item || item.missing;
      els.yearNote.textContent = `${missing ? `日志中没有 ${year} 年的用户提问` : `${year} 年没有用户提问`}，无法生成该年报告。请从下拉框选择其他有记录的年份。`;
      els.yearNote.classList.add('is-warn');
    }
  }

  // ---------- Settings / generation ----------
  function syncOptionCards() {
    for (const card of document.querySelectorAll('.option-card')) {
      const input = card.querySelector('input');
      card.classList.toggle('is-checked', !!(input && input.checked));
    }
  }
  function normalizeExcludeIds(value) {
    return [...new Set(String(value || '').split(/[\s,，;；]+/).map((id) => id.trim().replace(/\.json$/i, '')).filter(Boolean))];
  }
  function currentSignature() {
    return JSON.stringify([
      state.selection ? state.selection.rootKey : '',
      els.yearSelect.value,
      els.optFull.checked,
      els.optSafe.checked,
      normalizeExcludeIds(els.excludeIds.value),
    ]);
  }
  function updateGenerateButton() {
    const atLeastOne = els.optFull.checked || els.optSafe.checked;
    els.optionError.hidden = atLeastOne;
    const year = Number(els.yearSelect.value);
    const yearOK = state.years.some((item) => Number(item.year) === year && Number(item.questions) > 0);
    els.generateBtn.disabled = !!state.busyKind || !state.selection || !state.years.length || !yearOK || !atLeastOne;
    if (state.reports && state.generatedSignature && !els.results.hidden) {
      els.staleNote.hidden = currentSignature() === state.generatedSignature;
    } else {
      els.staleNote.hidden = true;
    }
  }
  function showGenerateError(message) {
    els.generateError.hidden = !message;
    els.generateError.textContent = message || '';
  }
  function revokeReports() {
    if (!state.reports) return;
    for (const report of state.reports) {
      try { URL.revokeObjectURL(report.url); } catch { /* already released */ }
    }
    state.reports = null;
  }
  function clearReports() {
    revokeReports();
    els.results.hidden = true;
    els.resultGrid.innerHTML = '';
    els.resultStats.innerHTML = '';
    state.generatedSignature = null;
  }
  function startGenerate() {
    if (state.busyKind || !state.selection) return;
    const includeFull = els.optFull.checked;
    const includeSafe = els.optSafe.checked;
    if (!includeFull && !includeSafe) { updateGenerateButton(); return; }
    const year = Number(els.yearSelect.value);
    if (!Number.isFinite(year)) return;
    const excludeIds = normalizeExcludeIds(els.excludeIds.value);
    const signature = currentSignature();
    clearReports();
    showGenerateError(null);
    els.folderError.hidden = true;
    setBusy('generate');
    try {
      const worker = ensureWorker();
      state.jobId += 1;
      const common = {
        jobId: state.jobId,
        rootLabel: state.selection.label,
        exportFormat: state.selection.exportFormat,
        year,
        tzOffsetHours: 8,
        excludeIds,
        includeFull,
        includeSafe,
        signature,
      };
      if (state.selection.sourceType === 'zip') {
        worker.postMessage({
          ...common,
          type: 'generateZip',
          zipFile: state.selection.zipFile,
          archiveName: state.selection.archiveName,
          rootKey: state.selection.rootKey,
        });
      } else {
        worker.postMessage({
          ...common,
          type: 'generate',
          files: state.selection.files.map((entry) => entry.file),
          names: state.selection.files.map((entry) => entry.name),
        });
      }
    } catch (err) {
      setBusy(null);
      showGenerateError(err && err.message ? err.message : '无法启动本地分析内核。');
    }
  }

  function finishGenerate(message) {
    const signature = state.busyKind === 'generate' ? currentSignature() : null;
    setBusy(null);
    showGenerateError(null);
    const year = Number(message.year);
    const reports = [];
    if (message.fullHtml) {
      reports.push({
        key: 'full',
        year,
        label: '完整个人版',
        pill: '个人留存',
        description: '含少量对话原文摘录，打开后默认以遮罩隐藏。适合自己留存或给信任的人查看。',
        safety: '注意：短摘录仍在 HTML 源码里，遮罩只是视觉隐藏，不宜直接外发。',
        filename: `DeepSeek-${year}-年度报告.html`,
        html: message.fullHtml,
      });
    }
    if (message.safeHtml) {
      reports.push({
        key: 'safe',
        year,
        label: '对外分享版',
        pill: '已移除原文',
        description: '生成阶段就没有写入任何对话原文摘录，保留统计、会话标题与日期。适合对外发送。',
        safety: '页面仍含会话标题、日期与统计，请确认这些内容可以分享，再进行转发。',
        filename: `DeepSeek-${year}-年度报告-无原文摘录版.html`,
        html: message.safeHtml,
      });
    }
    if (!reports.length) {
      showGenerateError('没有生成任何报告，请检查生成选项后重试。');
      return;
    }
    revokeReports();
    for (const report of reports) {
      report.url = URL.createObjectURL(new Blob([report.html], { type: 'text/html;charset=utf-8' }));
      delete report.html;
    }
    state.reports = reports;
    state.generatedSignature = message.signature || signature || currentSignature();
    renderResults(message.summary || {}, year, reports);
    els.results.hidden = false;
    els.staleNote.hidden = true;
    updateGenerateButton();
    els.results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    toast('报告已生成，可以预览或下载');
  }

  function renderResults(summary, year, reports) {
    els.resultYear.textContent = String(year);
    const skipped = [];
    if (Number(summary.parseErrors) > 0) skipped.push(`跳过 ${formatNumber(summary.parseErrors)} 个无法解析的文件`);
    if (Number(summary.excludedSessions) > 0) skipped.push(`排除 ${formatNumber(summary.excludedSessions)} 个指定会话`);
    els.resultMeta.textContent = `${year} 年按消息所属时间（北京时间）统计${skipped.length ? ` · ${skipped.join('；')}` : ''}`;
    els.resultStats.innerHTML = [
      [formatNumber(summary.sessions), '场有提问的会话'],
      [formatNumber(summary.questions), '次提问'],
      [formatNumber(summary.activeDays), '个在场日'],
      [formatWan(summary.totalChars), '万字（提问 + 回应）'],
    ].map(([value, label]) => `<div class="result-stat"><b>${escapeHtml(value)}</b><span>${escapeHtml(label)}</span></div>`).join('');

    const iconFile = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l4 4v14H7V3Z"/><path d="M14 3v4h4"/></svg>';
    const iconEye = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.5"/></svg>';
    const iconDown = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14"/></svg>';
    els.resultGrid.innerHTML = reports.map((report) => {
      const safe = report.key === 'safe';
      const url = escapeHtml(report.url);
      const filename = escapeHtml(report.filename);
      return `<article class="result-card${safe ? ' safe' : ''}">
        <div class="result-card-head"><h3>${escapeHtml(report.label)}</h3><span class="version-pill">${escapeHtml(report.pill)}</span></div>
        <p>${escapeHtml(report.description)} <span style="color:#d9b56c">${escapeHtml(report.safety)}</span></p>
        <div class="result-file">${iconFile}<span>${filename}</span></div>
        <div class="result-actions">
          <a href="${url}" target="_blank" rel="noopener">${iconEye}<span>打开预览</span></a>
          <a class="primary" href="${url}" download="${filename}">${iconDown}<span>下载 HTML</span></a>
        </div>
      </article>`;
    }).join('');
  }

  // ---------- Events ----------
  els.zipBtn.addEventListener('click', () => {
    if (!els.zipInput.disabled) els.zipInput.click();
  });
  els.folderBtn.addEventListener('click', () => {
    if (!els.folderInput.disabled) els.folderInput.click();
  });
  els.pickZone.addEventListener('click', (event) => {
    if (event.target.closest('button')) return;
    if (!els.zipInput.disabled) els.zipInput.click();
  });
  els.zipInput.addEventListener('change', () => {
    const file = els.zipInput.files && els.zipInput.files[0];
    if (file) handleZip(file);
  });
  els.folderInput.addEventListener('change', () => {
    if (els.folderInput.files && els.folderInput.files.length) handleFolder(els.folderInput.files);
  });
  els.yearSelect.addEventListener('change', () => {
    updateYearNote();
    updateGenerateButton();
  });
  els.optFull.addEventListener('change', () => { syncOptionCards(); updateGenerateButton(); });
  els.optSafe.addEventListener('change', () => { syncOptionCards(); updateGenerateButton(); });
  els.excludeIds.addEventListener('input', updateGenerateButton);
  els.generateBtn.addEventListener('click', startGenerate);
  document.querySelectorAll('.option-card').forEach((card) => {
    card.addEventListener('click', () => setTimeout(() => { syncOptionCards(); updateGenerateButton(); }, 0));
  });

  syncOptionCards();
  els.yearHint.textContent = `完成初步分析后可选，默认 ${defaultReportYear()} 年`;
  updateYearNote();
  updateGenerateButton();
})();

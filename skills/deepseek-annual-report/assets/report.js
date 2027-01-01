(() => {
  'use strict';
  const dataEl = document.getElementById('report-data');
  if (!dataEl) return;
  let REPORT;
  try { REPORT = JSON.parse(dataEl.textContent); } catch (err) { console.error(err); return; }
  const SHARE = REPORT.share;
  const root = document.documentElement;
  const YEAR = REPORT.meta.year;
  const DEFAULT_ALIAS = SHARE.aliasDefault || '一位好奇的提问者';
  const STORAGE_KEY = `deepseek-annual-report:${REPORT.meta.reportId}`;
  const ALL_SECTION_IDS = REPORT.sectionLabels.map((x) => x[0]);
  const TOGGLE_SECTION_IDS = ALL_SECTION_IDS.filter((id) => id !== 'next');
  const state = { excerpts: false, alias: DEFAULT_ALIAS, hiddenSections: [], records: {} };
  let storageOK = true;
  let storageWarned = false;
  let toastTimer = 0;

  const $ = (sel, scope = document) => scope.querySelector(sel);
  const $$ = (sel, scope = document) => [...scope.querySelectorAll(sel)];
  const fmtInt = (n) => new Intl.NumberFormat('en-US').format(Number(n) || 0);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function toast(message, duration = 2600) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), duration);
  }

  // ---------- state ----------
  function readStoredState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      state.excerpts = !!parsed.excerpts && REPORT.hasExcerpts;
      state.alias = typeof parsed.alias === 'string' ? parsed.alias.slice(0, 24) : DEFAULT_ALIAS;
      state.hiddenSections = Array.isArray(parsed.hiddenSections) ? parsed.hiddenSections.filter((id) => ALL_SECTION_IDS.includes(id)) : [];
      state.records = parsed.records && typeof parsed.records === 'object' && !Array.isArray(parsed.records) ? parsed.records : {};
    } catch (err) {
      storageOK = false;
    }
  }
  function saveState() {
    if (!storageOK) {
      if (!storageWarned) { storageWarned = true; toast('浏览器没有允许本地保存：这次修改只在当前页面生效。', 3600); }
      return false;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      storageOK = false;
      if (!storageWarned) { storageWarned = true; toast('浏览器没有允许本地保存：这次修改只在当前页面生效。', 3600); }
      return false;
    }
    return true;
  }

  // ---------- sections & excerpt mask ----------
  function applyExcerpts() {
    const allowed = !!REPORT.hasExcerpts;
    if (!allowed) state.excerpts = false;
    root.dataset.excerpts = state.excerpts ? 'on' : 'off';
    const toggle = $('[data-setting-excerpts]');
    if (toggle) { toggle.checked = state.excerpts; toggle.disabled = !allowed; }
  }
  function applySections() {
    for (const [id] of REPORT.sectionLabels) {
      const hidden = state.hiddenSections.includes(id);
      const sec = $(`section[data-section="${id}"]`);
      if (sec) sec.hidden = hidden;
      $$(`[data-nav="${id}"]`).forEach((a) => { a.hidden = hidden; });
      const chk = $(`[data-section-toggle="${id}"]`);
      if (chk) chk.checked = !hidden;
    }
    updateShareAvailability();
    updateScrollUI();
  }
  function applyRecordState() {
    $$('.record-card').forEach((card) => {
      const id = card.dataset.recordId;
      const saved = state.records[id];
      if (!saved || typeof saved !== 'object') return;
      card.classList.toggle('is-skipped', !!saved.hidden);
      for (const field of ['label', 'title', 'value', 'unit', 'detail']) {
        if (typeof saved[field] === 'string') {
          const node = $(`[data-field="${field}"]`, card);
          if (node) node.textContent = saved[field];
        }
      }
    });
  }
  function applyAllState() {
    applyExcerpts();
    applyRecordState();
    applySections();
    const aliasInput = $('#aliasInput');
    if (aliasInput) aliasInput.value = state.alias;
  }

  // ---------- reveal + counters ----------
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function initReveal() {
    const items = $$('.reveal');
    if (reduceMotion || !('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('in-view'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          io.unobserve(entry.target);
        }
      }
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.06 });
    items.forEach((el) => io.observe(el));
  }
  function initCounters() {
    // Only the three hero figures use the count-up treatment. Word-cloud
    // tokens carry their own frequency attribute and must never be rewritten.
    const els = $$('.hero-stat strong[data-count]');
    if (reduceMotion) return;
    for (const el of els) {
      const target = Number(el.dataset.count) || 0;
      const duration = 1150;
      let start = null;
      const step = (ts) => {
        if (start === null) start = ts;
        const p = clamp((ts - start) / duration, 0, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = fmtInt(Math.round(target * eased));
        if (p < 1) requestAnimationFrame(step);
        else el.textContent = fmtInt(target);
      };
      requestAnimationFrame(step);
    }
  }

  // ---------- hero star field ----------
  function initStars() {
    const canvas = $('#stars');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const draw = () => {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      let seed = 20260101;
      const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
      const count = Math.round(clamp(w * h / 9500, 50, 190));
      for (let i = 0; i < count; i++) {
        const x = rnd() * w, y = rnd() * h;
        const r = 0.3 + rnd() * 1.25;
        const a = 0.12 + rnd() * 0.46;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = `rgba(${200 + Math.floor(rnd() * 45)},${210 + Math.floor(rnd() * 35)},255,${a})`; ctx.fill();
      }
      // two faint constellation arcs
      ctx.save();
      ctx.strokeStyle = 'rgba(151,164,255,.07)'; ctx.lineWidth = 1;
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.ellipse(w * 0.72, h * 0.43, w * (0.22 + i * 0.12), h * (0.12 + i * 0.06), i ? -0.35 : 0.28, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    };
    draw();
    let t = 0;
    window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(draw, 120); });
  }

  // ---------- scroll chrome ----------
  let scrollQueued = false;
  function updateScrollUI() {
    const y = window.scrollY || window.pageYOffset || 0;
    const doc = document.documentElement;
    const max = Math.max(1, doc.scrollHeight - window.innerHeight);
    const bar = $('#scrollProgress i');
    if (bar) bar.style.width = `${clamp(y / max * 100, 0, 100).toFixed(2)}%`;
    const topbar = $('#topbar');
    if (topbar) topbar.classList.toggle('is-scrolled', y > 24);
    const sections = $$('main section[data-spy]').filter((s) => !s.hidden);
    const probe = y + Math.max(150, window.innerHeight * 0.35);
    let current = null;
    for (const sec of sections) { if (sec.offsetTop <= probe) current = sec; }
    const hero = $('#cover');
    if (hero && y < (sections[0]?.offsetTop || window.innerHeight) - window.innerHeight * 0.38) current = null;
    const idx = $('#topIndex'), name = $('#topName');
    if (idx) idx.textContent = current ? current.dataset.index : '00';
    if (name) name.textContent = current ? current.dataset.title : '封面';
    $$('.rail a').forEach((a) => a.classList.toggle('is-active', !!current && a.dataset.nav === current.id));
  }
  function onScroll() {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => { scrollQueued = false; updateScrollUI(); });
  }

  // ---------- tooltip & topic focus ----------
  function initTooltip() {
    const tip = $('#toolTip');
    const heat = $('.heatmap');
    if (!tip || !heat) return;
    const hide = () => tip.classList.remove('is-visible');
    heat.addEventListener('pointermove', (event) => {
      const cell = event.target.closest('.heat-cell[data-tip]');
      if (!cell) { hide(); return; }
      tip.textContent = cell.dataset.tip;
      tip.style.left = `${clamp(event.clientX, 120, window.innerWidth - 120)}px`;
      tip.style.top = `${Math.max(54, event.clientY)}px`;
      tip.classList.add('is-visible');
    });
    heat.addEventListener('pointerleave', hide);
    heat.addEventListener('pointerdown', (event) => {
      if (event.target.closest('.heat-cell[data-tip]')) toast(event.target.closest('.heat-cell[data-tip]').dataset.tip, 2200);
    });
    window.addEventListener('scroll', hide, { passive: true });
  }
  function initTopicFocus() {
    const layout = $('.topic-layout');
    if (!layout) return;
    const nodes = $$('[data-topic-id]', layout);
    for (const el of nodes) {
      const id = el.dataset.topicId;
      const enter = () => {
        layout.classList.add('has-focus');
        nodes.forEach((n) => n.classList.toggle('is-focus', n.dataset.topicId === id));
      };
      const leave = () => {
        layout.classList.remove('has-focus');
        nodes.forEach((n) => n.classList.remove('is-focus'));
      };
      el.addEventListener('mouseenter', enter);
      el.addEventListener('mouseleave', leave);
      if (el.tagName.toLowerCase() === 'g') {
        el.addEventListener('focus', enter);
        el.addEventListener('blur', leave);
      }
    }
  }

  // ---------- dialogs ----------
  function showDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    document.body.style.overflow = 'hidden';
  }
  function closeDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
    document.body.style.overflow = '';
  }
  function initDialogs() {
    $$('dialog.modal').forEach((dialog) => {
      $$('[data-close-dialog]', dialog).forEach((btn) => btn.addEventListener('click', () => closeDialog(dialog)));
      dialog.addEventListener('click', (event) => { if (event.target === dialog) closeDialog(dialog); });
      dialog.addEventListener('close', () => { document.body.style.overflow = ''; });
    });
    $$('[data-open-privacy]').forEach((btn) => btn.addEventListener('click', () => showDialog($('#privacyDialog'))));
    $$('[data-open-share]').forEach((btn) => btn.addEventListener('click', () => openShare()));
  }

  // ---------- privacy controls ----------
  function initPrivacy() {
    const excerptToggle = $('[data-setting-excerpts]');
    if (excerptToggle) {
      excerptToggle.addEventListener('change', () => {
        state.excerpts = excerptToggle.checked && REPORT.hasExcerpts;
        applyExcerpts();
        saveState();
        toast(state.excerpts ? '已显示原文摘录（仅本机视线内）' : '已遮罩原文摘录');
      });
    }
    $$('[data-section-toggle]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const id = chk.dataset.sectionToggle;
        const next = new Set(state.hiddenSections);
        if (chk.checked) next.delete(id); else next.add(id);
        state.hiddenSections = [...next];
        applySections();
        saveState();
        if (chk.checked) {
          const sec = $(`section[data-section="${id}"]`);
          if (sec) sec.hidden = false;
        }
        if ($('#shareDialog')?.open) { ensureValidShareMode(); renderShare(); }
        toast(chk.checked ? '已恢复该章节' : '已隐藏该章节（可在隐私与控制中恢复）', 2000);
      });
    });
    const aliasInput = $('#aliasInput');
    if (aliasInput) {
      aliasInput.addEventListener('input', () => {
        state.alias = aliasInput.value.slice(0, 24);
        saveState();
        if ($('#shareDialog')?.open && shareMode) renderShare();
      });
      aliasInput.addEventListener('blur', () => {
        if (!aliasInput.value.trim()) {
          state.alias = DEFAULT_ALIAS;
          aliasInput.value = DEFAULT_ALIAS;
          saveState();
          if ($('#shareDialog')?.open && shareMode) renderShare();
        }
      });
    }
    const resetBtn = $('#resetLocal');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (!window.confirm('重置本机保存的编辑、跳过、章节隐藏与显示偏好？')) return;
        try { localStorage.removeItem(STORAGE_KEY); } catch (err) { /* the reload still restores defaults */ }
        window.location.reload();
      });
    }
  }

  // ---------- annual records: edit / skip ----------
  function recordFields(card) { return $$('.edit-field', card); }
  function initRecords() {
    const cards = $$('.record-card');
    for (const card of cards) {
      const id = card.dataset.recordId;
      const fields = recordFields(card);
      fields.forEach((node) => { if (!node.dataset.defaultText) node.dataset.defaultText = node.textContent; });
      const editBtn = $('[data-record-edit]', card);
      const hideBtn = $('[data-record-hide]', card);
      const restoreBtn = $('[data-record-restore]', card);
      const setEditUI = (editing) => {
        card.classList.toggle('is-editing', editing);
        fields.forEach((node) => { node.contentEditable = editing ? 'true' : 'false'; });
        if (editBtn) {
          const label = $('span', editBtn);
          if (label) label.textContent = editing ? '完成' : '编辑';
        }
      };
      const persistVisibleFields = () => {
        const fromDom = {};
        fields.forEach((node) => {
          const key = node.dataset.field;
          let value = (node.innerText || node.textContent || '').replace(/\s+/g, ' ').trim();
          if (!value && key !== 'unit') value = node.dataset.defaultText || '';
          node.textContent = value;
          fromDom[key] = value;
        });
        const existing = state.records[id] && typeof state.records[id] === 'object' ? state.records[id] : {};
        state.records[id] = { ...existing, ...fromDom, hidden: false };
        return saveState();
      };
      if (editBtn) {
        editBtn.addEventListener('click', () => {
          if (card.classList.contains('is-editing')) {
            setEditUI(false);
            const saved = persistVisibleFields();
            if (saved) toast('已保存到本机');
          } else {
            if (card.classList.contains('is-skipped')) return;
            setEditUI(true);
            const titleNode = $('[data-field="title"]', card);
            if (titleNode) {
              titleNode.focus();
              const range = document.createRange();
              range.selectNodeContents(titleNode);
              const sel = window.getSelection();
              if (sel) { sel.removeAllRanges(); sel.addRange(range); }
            }
          }
        });
      }
      if (hideBtn) {
        hideBtn.addEventListener('click', () => {
          if (card.classList.contains('is-editing')) setEditUI(false);
          const existing = state.records[id] && typeof state.records[id] === 'object' ? state.records[id] : {};
          state.records[id] = { ...existing, hidden: true };
          card.classList.add('is-skipped');
          saveState();
          toast('已跳过这一条，可在本卡片恢复', 2200);
        });
      }
      if (restoreBtn) {
        restoreBtn.addEventListener('click', () => {
          const existing = state.records[id] && typeof state.records[id] === 'object' ? state.records[id] : {};
          state.records[id] = { ...existing, hidden: false };
          card.classList.remove('is-skipped');
          setEditUI(false);
          // apply any saved text after reload-safe defaults
          for (const field of ['label', 'title', 'value', 'unit', 'detail']) {
            if (typeof state.records[id][field] === 'string') {
              const node = $(`[data-field="${field}"]`, card);
              if (node) node.textContent = state.records[id][field];
            }
          }
          saveState();
          toast('已恢复显示');
        });
      }
    }
  }

  // ---------- share state ----------
  const MODE_DEFS = {
    keywords: {
      section: REPORT.shareSections.keywords || 'keywords',
      title: () => '我的年度关键词，是这五个词。',
      copy: (alias) => ({
        heading: '我的年度关键词，是这五个词。',
        paras: [
          `${YEAR} 年，我在 DeepSeek 留下了 ${fmtInt(SHARE.identity.days)} 天在场、${fmtInt(SHARE.identity.questions)} 次提问、${fmtInt(SHARE.identity.sessions)} 场对话。`,
          '这些词不是标签，是这一年最清晰的回声。',
        ],
        quote: SHARE.keywords.map((k) => k.name).join(' · '),
        alias,
      }),
    },
    highlight: {
      section: REPORT.shareSections.highlight || 'highlights',
      title: () => '一场跨越多日的对话。',
      copy: (alias) => ({
        heading: `一场时间跨度 ${fmtInt(SHARE.highlight.spanDays)} 天的对话。`,
        paras: [
          `年度最长的一场对话，你提问 ${fmtInt(SHARE.highlight.turns)} 次，合计 ${fmtInt(SHARE.highlight.messages)} 条消息，时间跨度 ${fmtInt(SHARE.highlight.spanDays)} 天。`,
          '这里省去了它的标题与原文，只留下被认真对待的长度。',
        ],
        quote: SHARE.highlight.tone,
        alias,
      }),
    },
    timemap: {
      section: REPORT.shareSections.timemap || 'timemap',
      title: () => '我的时间地图。',
      copy: (alias) => ({
        heading: `${fmtInt(SHARE.timemap.days)} 天在场，问题有自己的节律。`,
        paras: [
          `${YEAR} 年，我在 DeepSeek 问了 ${fmtInt(SHARE.timemap.questions)} 个问题。最活跃的月份是 ${SHARE.timemap.topMonth} 月，最常出现的时间是 ${SHARE.timemap.topHour}。`,
          '每月的柱子，是这一年的心跳。',
        ],
        quote: '我把一年，过成了很多个在场日。',
        alias,
      }),
    },
    persona: {
      section: REPORT.shareSections.persona || 'persona',
      title: () => 'AI 眼中的我。',
      copy: (alias) => ({
        heading: `${SHARE.persona.headline}，是 AI 记住我的方式。`,
        paras: [
          `好奇心 ${SHARE.persona.scores[0].value}、严谨度 ${SHARE.persona.scores[1].value}、创造力 ${SHARE.persona.scores[2].value}、执行力 ${SHARE.persona.scores[3].value}、情绪感知 ${SHARE.persona.scores[4].value}。`,
          '这不是心理测评，只是一份由行为信号拼成的趣味画像。',
        ],
        quote: SHARE.keywords[0]?.line || '保持好奇，继续追问。',
        alias,
      }),
    },
  };
  let shareMode = 'keywords';
  const ctx = $('#shareCanvas')?.getContext('2d');
  const CW = 1080, CH = 1440;

  function shareSectionHidden(mode) { return state.hiddenSections.includes(MODE_DEFS[mode].section); }
  function availableModes() { return Object.keys(MODE_DEFS).filter((m) => !shareSectionHidden(m)); }
  function ensureValidShareMode() {
    const avail = availableModes();
    if (!shareMode || !avail.includes(shareMode)) shareMode = avail[0] || null;
  }
  function updateShareAvailability() {
    const avail = availableModes();
    if (!shareMode || !avail.includes(shareMode)) shareMode = avail[0] || null;
    $$('.share-tab').forEach((tab) => {
      const mode = tab.dataset.shareMode;
      const ok = avail.includes(mode);
      tab.disabled = !ok;
      tab.title = ok ? '' : '对应章节已在隐私与控制中隐藏';
      const active = mode === shareMode;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    const download = $('#downloadCard'), copy = $('#copyCardText');
    if (download) download.disabled = !shareMode;
    if (copy) copy.disabled = !shareMode;
  }
  function openShare(preferredMode) {
    if (preferredMode && Object.prototype.hasOwnProperty.call(MODE_DEFS, preferredMode) && !shareSectionHidden(preferredMode)) shareMode = preferredMode;
    updateShareAvailability();
    renderShare();
    showDialog($('#shareDialog'));
    requestAnimationFrame(renderShare);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if ($('#shareDialog')?.open) renderShare(); }).catch(() => {});
  }

  function setShareCopy(mode) {
    const box = $('#shareCopy');
    if (!box) return;
    while (box.firstChild) box.removeChild(box.firstChild);
    if (!mode) {
      const p = document.createElement('p');
      p.textContent = '对应的章节都已被隐藏，暂时没有可以生成的分享卡片。请在「隐私与控制」中恢复至少一个章节。';
      box.appendChild(p);
      return;
    }
    const def = MODE_DEFS[mode];
    const copy = def.copy(currentAlias());
    const h = document.createElement('h4'); h.textContent = copy.heading; box.appendChild(h);
    for (const para of copy.paras) { const p = document.createElement('p'); p.textContent = para; box.appendChild(p); }
    if (copy.quote) { const q = document.createElement('p'); q.className = 'share-quote'; q.textContent = copy.quote; box.appendChild(q); }
  }
  function currentAlias() { return (state.alias || '').trim().slice(0, 24) || DEFAULT_ALIAS; }
  function shareText(mode) {
    const copy = MODE_DEFS[mode].copy(currentAlias());
    const quote = copy.quote ? [copy.quote] : [];
    return [copy.heading, '', ...copy.paras, '', ...quote, '', `—— ${currentAlias()}`, `${YEAR} · DeepSeek 年度报告`].join('\n');
  }

  // ---------- canvas drawing ----------
  function roundRect(x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function drawBase() {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, CW, CH);
    const bg = ctx.createLinearGradient(0, 0, CW, CH);
    bg.addColorStop(0, '#0d1534'); bg.addColorStop(.5, '#070b1a'); bg.addColorStop(1, '#0d1124');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, CW, CH);
    let rg = ctx.createRadialGradient(900, 150, 0, 900, 150, 680);
    rg.addColorStop(0, 'rgba(92,110,255,.36)'); rg.addColorStop(.55, 'rgba(62,74,188,.12)'); rg.addColorStop(1, 'rgba(62,74,188,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, CW, CH);
    rg = ctx.createRadialGradient(90, 1320, 0, 90, 1320, 620);
    rg.addColorStop(0, 'rgba(71,203,185,.14)'); rg.addColorStop(1, 'rgba(71,203,185,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, CW, CH);
    let seed = 20261231;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 110; i++) {
      const x = rnd() * CW, y = rnd() * CH, r = .6 + rnd() * 2.1, a = .12 + rnd() * .48;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = `rgba(${198 + Math.floor(rnd() * 50)},${208 + Math.floor(rnd() * 36)},255,${a})`; ctx.fill();
    }
    roundRect(28, 28, CW - 56, CH - 56, 42);
    ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.lineWidth = 1.5; ctx.stroke();
    // very large faint year
    ctx.save();
    ctx.globalAlpha = .024; ctx.fillStyle = '#ffffff'; ctx.font = '700 510px Georgia, "Times New Roman", serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(String(YEAR), 1066, 1398);
    ctx.restore();
    // brand
    ctx.textBaseline = 'alphabetic';
    ctx.font = '600 30px "Microsoft YaHei", "PingFang SC", sans-serif'; ctx.fillStyle = '#f6f1e7'; ctx.textAlign = 'left'; ctx.fillText('DeepSeek', 84, 112);
    const bw = ctx.measureText('DeepSeek').width;
    ctx.font = '400 22px "Microsoft YaHei", "PingFang SC", sans-serif'; ctx.fillStyle = '#9da8c2'; ctx.fillText('年度报告', 84 + bw + 12, 112);
    ctx.textAlign = 'right'; ctx.font = '500 25px Georgia, serif'; ctx.fillStyle = '#f5c76a'; ctx.fillText(String(YEAR), 996, 112);
    ctx.restore();
  }
  function microLabel(text, x, y, color = '#93a0ff') {
    ctx.save(); ctx.font = '600 21px "Microsoft YaHei", "PingFang SC", sans-serif'; ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    try { ctx.letterSpacing = '2.5px'; } catch (err) { /* optional */ }
    ctx.fillText(text, x, y);
    try { ctx.letterSpacing = '0px'; } catch (err) { /* optional */ }
    ctx.restore();
  }
  function drawFooter(alias) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(84, 1312); ctx.lineTo(996, 1312); ctx.stroke();
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.fillStyle = '#a2acc7';
    let fs = 22; ctx.font = `500 ${fs}px "Microsoft YaHei", "PingFang SC", sans-serif`;
    while (ctx.measureText(alias).width > 560 && fs > 15) { fs -= 1; ctx.font = `500 ${fs}px "Microsoft YaHei", "PingFang SC", sans-serif`; }
    ctx.fillText(alias, 84, 1361);
    ctx.textAlign = 'right'; ctx.fillStyle = '#6c7692'; ctx.font = '500 18px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(`DEEPSEEK · ${YEAR} 年度报告`, 996, 1361);
    ctx.restore();
  }
  function gradientText(text, x, y, font, from, to, maxWidth = 860) {
    ctx.save(); ctx.font = font; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const w = Math.min(maxWidth, ctx.measureText(text).width);
    const g = ctx.createLinearGradient(x, y - 100, x + w, y + 10); g.addColorStop(0, from); g.addColorStop(1, to);
    ctx.fillStyle = g; ctx.fillText(text, x, y); ctx.restore();
  }
  function fitFont(text, weight, maxSize, minSize, family, maxWidth) {
    let size = maxSize;
    while (size > minSize) {
      ctx.font = `${weight} ${size}px ${family}`;
      if (ctx.measureText(text).width <= maxWidth) break;
      size -= 2;
    }
    return `${weight} ${size}px ${family}`;
  }
  const SERIF = '"Songti SC", "Noto Serif SC", "STSong", "SimSun", Georgia, serif';
  const SANS = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
  const LATIN = '"Bahnschrift", "DIN Alternate", "Georgia", "Segoe UI", sans-serif';

  function drawKeywordsCard() {
    drawBase();
    microLabel('年度关键词 / ANNUAL KEYWORDS', 84, 208);
    ctx.save(); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#f4efe6'; ctx.font = `600 68px ${SERIF}`;
    ctx.fillText(`我的 ${YEAR}，`, 84, 304); ctx.fillText('由这些问题组成。', 84, 388);
    ctx.restore();
    const items = SHARE.keywords || [];
    for (let i = 0; i < items.length; i++) {
      const y = 530 + i * 133;
      ctx.save(); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      ctx.font = `600 21px ${LATIN}`; ctx.fillStyle = 'rgba(246,241,231,.35)'; ctx.fillText(String(i + 1).padStart(2, '0'), 84, y - 4);
      if (i === 0) {
        const font = fitFont(items[i].name, 700, 84, 52, SERIF, 780);
        gradientText(items[i].name, 148, y + 4, font, '#f8f4ea', '#99a7ff', 800);
      } else {
        ctx.font = fitFont(items[i].name, 600, 63, 42, SERIF, 790); ctx.fillStyle = '#f4efe6'; ctx.fillText(items[i].name, 148, y);
      }
      ctx.font = `400 22px ${SANS}`; ctx.fillStyle = '#9da8c2';
      let line = items[i].line || '';
      if (ctx.measureText(line).width > 790) { while (line.length > 2 && ctx.measureText(`${line.slice(0, -1)}…`).width > 790) line = line.slice(0, -1); line += '…'; }
      ctx.fillText(line, 150, y + 39);
      ctx.restore();
    }
    ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(84, 1174, 912, 1.2);
    const cols = [[fmtInt(SHARE.identity.days), '天在场'], [fmtInt(SHARE.identity.questions), '次提问'], [fmtInt(SHARE.identity.sessions), '场对话']];
    cols.forEach((col, i) => {
      const x = 84 + i * 310;
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#f4efe6'; ctx.font = `600 51px ${LATIN}`; ctx.fillText(col[0], x, 1246);
      ctx.fillStyle = '#9da8c2'; ctx.font = `400 21px ${SANS}`; ctx.fillText(col[1], x, 1282);
    });
    ctx.restore();
  }
  function drawHighlightCard() {
    drawBase();
    microLabel('高光对话 / A MOMENT', 84, 208);
    ctx.save(); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#f4efe6'; ctx.font = `600 75px ${SERIF}`;
    ctx.fillText('有些问题，', 84, 312); ctx.fillText('值得多问几遍。', 84, 402);
    const num = fmtInt(SHARE.highlight.turns);
    const numFont = num.length > 2 ? `700 250px Georgia, serif` : `700 320px Georgia, serif`;
    ctx.font = numFont; const nw = ctx.measureText(num).width;
    gradientText(num, 82, 875, numFont, '#f8f4ea', '#99a7ff', 800);
    ctx.fillStyle = '#f4efe6'; ctx.font = `600 52px ${SERIF}`; ctx.fillText('次提问', 82 + Math.min(nw + 28, 510), 822);
    ctx.fillStyle = '#a4aec7'; ctx.font = `400 27px ${SANS}`;
    ctx.fillText(`时间跨度 ${fmtInt(SHARE.highlight.spanDays)} 天的一场对话，`, 88, 990);
    ctx.fillText(`留下了 ${fmtInt(SHARE.highlight.messages)} 条消息。`, 88, 1038);
    ctx.restore();
    ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(84, 1116, 912, 1.2);
    ctx.fillStyle = '#f4efe6'; ctx.font = `500 34px ${SERIF}`; ctx.fillText('“' + (SHARE.highlight.tone || '有些问题，值得多问几遍。') + '”', 84, 1200);
    ctx.fillStyle = '#6c7692'; ctx.font = `400 22px ${SANS}`; ctx.fillText('已隐藏会话标题、原文与精确日期', 84, 1252);
    ctx.restore();
  }
  function drawTimemapCard() {
    drawBase();
    microLabel('时间地图 / YOUR YEAR IN RHYTHM', 84, 208);
    ctx.save(); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#f4efe6'; ctx.font = `600 68px ${SERIF}`;
    const days = fmtInt(SHARE.timemap.days);
    ctx.fillText(`${days} 天在场，`, 84, 304); ctx.fillText('问题有自己的节律。', 84, 388);
    ctx.fillStyle = '#9da8c2'; ctx.font = `400 24px ${SANS}`;
    ctx.fillText('点击提问的月份，画出了这一年的心跳', 84, 456);
    ctx.restore();
    const values = SHARE.timemap.monthly || [];
    const max = Math.max(1, ...values);
    const left = 84, slot = 76, barW = 48, baseY = 1028, maxH = 350;
    ctx.save();
    // subtle baseline
    ctx.strokeStyle = 'rgba(255,255,255,.11)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(84, baseY + 1); ctx.lineTo(996, baseY + 1); ctx.stroke();
    for (let i = 0; i < values.length; i++) {
      const v = values[i];
      const h = Math.max(8, maxH * v / max);
      const x = left + i * slot + (slot - barW) / 2;
      const active = i + 1 === SHARE.timemap.topMonth;
      const g = ctx.createLinearGradient(0, baseY - h, 0, baseY);
      if (active) { g.addColorStop(0, '#ffd690'); g.addColorStop(1, 'rgba(255,143,117,.5)'); }
      else { g.addColorStop(0, 'rgba(147,158,255,.9)'); g.addColorStop(1, 'rgba(89,104,221,.24)'); }
      ctx.fillStyle = g; roundRect(x, baseY - h, barW, h, 12); ctx.fill();
      ctx.fillStyle = active ? '#ffd690' : '#7d88a7'; ctx.font = `500 ${active ? 22 : 20}px ${SANS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillText(`${i + 1}月`, x + barW / 2, baseY + 40);
    }
    ctx.restore();
    ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(84, 1114, 912, 1.2);
    const stats = [
      ['最活跃时段', SHARE.timemap.topHour],
      ['最活跃月份', `${SHARE.timemap.topMonth} 月`],
      ['年度提问', `${fmtInt(SHARE.timemap.questions)} 次`],
    ];
    stats.forEach((row, i) => {
      const x = 84 + i * 310;
      ctx.textAlign = 'left'; ctx.fillStyle = '#8b96b3'; ctx.font = `400 20px ${SANS}`; ctx.fillText(row[0], x, 1168);
      ctx.fillStyle = '#f4efe6'; ctx.font = fitFont(row[1], 600, 43, 28, SANS, 275); ctx.fillText(row[1], x, 1222);
    });
    ctx.restore();
  }
  function radarPoints(cx, cy, R, vals) {
    return vals.map((v, i) => {
      const a = (-90 + i * 72) * Math.PI / 180;
      return [cx + Math.cos(a) * R * v / 100, cy + Math.sin(a) * R * v / 100];
    });
  }
  function drawRadarOnCanvas(cx, cy, R, labelR, scores) {
    const vals = scores.map((s) => s.value);
    const angles = scores.map((_, i) => (-90 + i * 72) * Math.PI / 180);
    ctx.save();
    for (const level of [20, 40, 60, 80, 100]) {
      const pts = radarPoints(cx, cy, R, scores.map(() => level));
      ctx.beginPath(); pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); }); ctx.closePath();
      ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1.3; ctx.stroke();
    }
    for (let i = 0; i < 5; i++) {
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(angles[i]) * R, cy + Math.sin(angles[i]) * R); ctx.strokeStyle = 'rgba(255,255,255,.11)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    const dataPts = radarPoints(cx, cy, R, vals);
    ctx.beginPath(); dataPts.forEach((p, i) => { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); }); ctx.closePath();
    const fg = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    fg.addColorStop(0, 'rgba(127,140,255,.64)'); fg.addColorStop(1, 'rgba(103,226,208,.28)');
    ctx.fillStyle = fg; ctx.fill();
    ctx.strokeStyle = '#a9b4ff'; ctx.lineWidth = 3; ctx.stroke();
    const dotColors = ['#a4afff', '#7ce7da', '#ffbd86', '#9ad3ff', '#ffa5b5'];
    dataPts.forEach((p, i) => {
      ctx.beginPath(); ctx.arc(p[0], p[1], 8, 0, Math.PI * 2); ctx.fillStyle = '#091023'; ctx.fill(); ctx.strokeStyle = dotColors[i]; ctx.lineWidth = 3.5; ctx.stroke();
    });
    scores.forEach((s, i) => {
      const x = cx + Math.cos(angles[i]) * labelR, y = cy + Math.sin(angles[i]) * labelR;
      ctx.font = `500 21px ${SANS}`; ctx.fillStyle = '#e8eaf2'; ctx.textBaseline = 'alphabetic';
      ctx.textAlign = Math.abs(x - cx) < 12 ? 'center' : x > cx ? 'left' : 'right';
      ctx.fillText(`${s.label} ${s.value}`, x, y + (y > cy ? 6 : 0));
    });
    ctx.restore();
  }
  function drawPersonaCard() {
    drawBase();
    microLabel('AI 印象 / A PORTRAIT', 84, 208);
    ctx.save(); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#9da8c2'; ctx.font = `400 29px ${SANS}`; ctx.fillText('如果用一个词记住我', 84, 276);
    ctx.restore();
    const head = SHARE.persona.headline || '提问者';
    const font = fitFont(head, 700, 168, 80, SERIF, 900);
    gradientText(head, 82, 470, font, '#f8f4ea', '#95e6d8', 900);
    const topKw = SHARE.keywords[0] || {};
    ctx.save(); ctx.fillStyle = '#cbd2e6'; ctx.font = fitFont(topKw.line || '保持好奇，继续追问。', 400, 30, 21, SANS, 880); ctx.textAlign = 'left'; ctx.fillText(topKw.line || '保持好奇，继续追问。', 86, 532);
    ctx.restore();
    drawRadarOnCanvas(540, 905, 178, 229, SHARE.persona.scores);
    ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = '#6c7692'; ctx.font = `400 20px ${SANS}`; ctx.fillText('行为信号拼成的趣味画像 · 不是心理测评', 540, 1254);
    ctx.restore();
  }
  function drawShareCard(mode, alias) {
    if (!ctx || !mode || !MODE_DEFS[mode]) return;
    if (mode === 'keywords') drawKeywordsCard();
    else if (mode === 'highlight') drawHighlightCard();
    else if (mode === 'timemap') drawTimemapCard();
    else if (mode === 'persona') drawPersonaCard();
    drawFooter(alias);
  }
  function renderShare() {
    ensureValidShareMode();
    if (!shareMode) {
      setShareCopy(null);
      if (ctx) { ctx.clearRect(0, 0, CW, CH); ctx.fillStyle = '#080c1b'; ctx.fillRect(0, 0, CW, CH); }
      return;
    }
    setShareCopy(shareMode);
    drawShareCard(shareMode, currentAlias());
  }
  function downloadCard() {
    if (!shareMode) return;
    const name = `deepseek-${YEAR}-${shareMode}-card.png`;
    const canvasEl = $('#shareCanvas');
    const save = (url) => {
      const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    };
    if (canvasEl.toBlob) {
      canvasEl.toBlob((blob) => {
        if (!blob) { toast('这张卡片生成失败，请重试。'); return; }
        const url = URL.createObjectURL(blob);
        save(url);
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        toast('已开始下载 PNG');
      }, 'image/png');
    } else {
      try { save(canvasEl.toDataURL('image/png')); toast('已开始下载 PNG'); } catch (err) { toast('无法下载，请长按或截图保存卡片。'); }
    }
  }
  async function copyCardText() {
    if (!shareMode) return;
    const text = shareText(shareMode);
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); ok = true; }
    } catch (err) { ok = false; }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
        document.body.appendChild(ta); ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      } catch (err) { ok = false; }
    }
    toast(ok ? '分享文案已复制' : '复制失败，请手动选择文字复制');
  }
  function initShare() {
    $$('.share-tab').forEach((tab) => tab.addEventListener('click', () => {
      if (tab.disabled) return;
      shareMode = tab.dataset.shareMode;
      updateShareAvailability();
      renderShare();
    }));
    const download = $('#downloadCard'), copy = $('#copyCardText');
    if (download) download.addEventListener('click', downloadCard);
    if (copy) copy.addEventListener('click', copyCardText);
    updateShareAvailability();
  }

  // ---------- boot ----------
  function init() {
    readStoredState();
    initReveal();
    initCounters();
    initStars();
    initTooltip();
    initTopicFocus();
    initRecords();
    initShare();
    initPrivacy();
    initDialogs();
    applyAllState();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    updateScrollUI();
  }
  init();
})();

const DAY = 86400000;

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const fmtInt = (n) => new Intl.NumberFormat('en-US').format(Number(n) || 0);
const fmt1 = (n) => (Math.round(Number(n) * 10) / 10).toFixed(1);
const fmtWan = (n) => fmt1(Number(n) / 10000).replace(/\.0$/, '');
const weekdayNames = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
const dateCN = (key) => { const [, m, d] = key.split('-').map(Number); return `${m} 月 ${d} 日`; };
const weekdayCN = (key) => weekdayNames[new Date(`${key}T00:00:00Z`).getUTCDay()];
const clockLabel = (h) => `${String(h).padStart(2, '0')}:00–${String(h).padStart(2, '0')}:59`;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

const ICONS = {
  share: '<path d="M12 15V4m0 0L8 8m4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
  shield: '<path d="M12 3 19 6v6c0 4.2-2.8 7.4-7 9-4.2-1.6-7-4.8-7-9V6l7-3Z"/><path d="m9 12 2 2 4-4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
  eyeoff: '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.5"/><path d="m4 4 16 16"/>',
  reset: '<path d="M4 10a8 8 0 1 1 2.3 7.1M4 4v6h6"/>',
  download: '<path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14"/>',
  copy: '<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h2"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  arrow: '<path d="M12 4v15m0 0 6-6m-6 6-6-6"/>',
  spark: '<path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5L12 3Z"/><path d="m19 16 .6 2.4L22 19l-2.4.6L19 22l-.6-2.4L16 19l2.4-.6L19 16Z"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H11v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Zm16 0A2.5 2.5 0 0 0 17.5 3H13v16h4.5a2.5 2.5 0 0 1 2.5 2.5v-16Z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.2 2"/>',
  moon: '<path d="M20 15.2A8.5 8.5 0 0 1 8.8 4 8.5 8.5 0 1 0 20 15.2Z"/><path d="M17 4.5 18 2l1 2.5L21.5 5 19 6l-1 2.5L17 6l-2.5-1L17 4.5Z"/>',
  route: '<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8 18h5.5a3 3 0 0 0 0-6h-3a3 3 0 0 1 0-6H16"/>',
  heart: '<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z"/>',
  quote: '<path d="M9.5 11H5.8C5.8 8.1 7 6.2 9 5L7.7 3.2C4.5 5.2 3 8 3 11.8V18h6.5v-7Zm11 0h-3.7c0-2.9 1.2-4.8 3.2-6l-1.3-1.8C15.5 5.2 14 8 14 11.8V18h6.5v-7Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2 12h2.5M19.5 12H22M4.2 19.8 6 18M18 6l1.8-1.8"/>',
  cloud: '<path d="M7.5 18a4.5 4.5 0 0 1-.7-8.9A5.8 5.8 0 0 1 18 10.2 4 4 0 0 1 17.5 18h-10Z"/>',
  rain: '<path d="M7.5 15a4.3 4.3 0 0 1-.6-8.5A5.6 5.6 0 0 1 18 7.6 3.8 3.8 0 0 1 17.5 15h-10Z"/><path d="m9 18-1 2.5M13 18l-1 2.5M17 18l-1 2.5"/>',
  lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 10v6M12 7.5v.2"/>',
};
const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.spark}</svg>`;

function niceCeil(value) {
  const raw = Math.max(0.1, value);
  let step;
  if (raw <= 5) step = 0.5;
  else if (raw <= 30) step = 1;
  else if (raw <= 100) step = 5;
  else step = 10;
  return Math.ceil(raw / step) * step;
}
function smoothPath(points) {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

function lineChart({ series, xLabels, id, unit = '%', height = 340, width = 900, showValues = false, ariaLabel }) {
  const L = 54, R = 26, T = 32, B = 42;
  const innerW = width - L - R, innerH = height - T - B;
  const n = xLabels.length;
  const maxData = Math.max(...series.flatMap((s) => s.values));
  const yMax = niceCeil(maxData * 1.12);
  const x = (i) => L + innerW * (i / Math.max(1, n - 1));
  const y = (v) => T + innerH * (1 - v / yMax);
  const grid = [0, 0.25, 0.5, 0.75, 1].map((p) => yMax * p);
  const fmtTick = (v) => (yMax <= 6 ? (Number.isInteger(v) ? String(v) : v.toFixed(1)) : String(Math.round(v)));
  const gridSvg = grid.map((v) => `
    <line x1="${L}" y1="${y(v).toFixed(2)}" x2="${width - R}" y2="${y(v).toFixed(2)}" class="chart-grid"/>
    <text x="${L - 12}" y="${(y(v) + 4).toFixed(2)}" text-anchor="end" class="chart-tick">${fmtTick(v)}</text>`).join('');
  const xSvg = xLabels.map((label, i) => `<text x="${x(i).toFixed(2)}" y="${height - 14}" text-anchor="middle" class="chart-tick">${esc(label)}</text>`).join('');
  const defs = [];
  const paths = [];
  series.forEach((s, si) => {
    const pts = s.values.map((v, i) => ({ x: x(i), y: y(v), v, i }));
    const d = smoothPath(pts);
    if (s.fill) {
      defs.push(`<linearGradient id="${id}-fill-${si}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".24"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient>`);
      const area = `${d} L ${x(n - 1).toFixed(2)} ${(T + innerH).toFixed(2)} L ${x(0).toFixed(2)} ${(T + innerH).toFixed(2)} Z`;
      paths.push(`<path d="${area}" fill="url(#${id}-fill-${si})"/>`);
    }
    paths.push(`<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.dash ? 2.2 : 3}" stroke-linecap="round" ${s.dash ? 'stroke-dasharray="5 7"' : ''} class="chart-line"/>`);
    paths.push(pts.map((p) => {
      const label = s.label ? `${s.label} ` : '';
      return `<g class="chart-dot"><circle cx="${p.x.toFixed(2)}" cy="${p.y.toFixed(2)}" r="${s.showDots === false ? 0 : 4.3}" fill="#0a1022" stroke="${s.color}" stroke-width="2.4"><title>${esc(xLabels[p.i])} · ${esc(s.name)} ${p.v}${unit}</title></circle></g>`;
    }).join(''));
    if (showValues) paths.push(pts.map((p) => `<text x="${p.x.toFixed(2)}" y="${(p.y - 12).toFixed(2)}" text-anchor="middle" class="chart-value" fill="${s.color}">${p.v.toFixed(1)}</text>`).join(''));
  });
  return `<svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(ariaLabel)}" preserveAspectRatio="xMidYMid meet"><defs>${defs.join('')}</defs>${gridSvg}${xSvg}${paths.join('')}</svg>`;
}

function renderHeatmap(stats) {
  const year = stats.meta.year;
  const dayMap = new Map(stats.timeMap.days.map((d) => [d.key, d]));
  const active = stats.timeMap.days.filter((d) => d.count > 0).map((d) => d.count).sort((a, b) => a - b);
  const q = (p) => active[Math.floor((active.length - 1) * p)] || 1;
  const t1 = q(0.25), t2 = q(0.5), t3 = q(0.75);
  const level = (c) => c === 0 ? 0 : c <= t1 ? 1 : c <= t2 ? 2 : c <= t3 ? 3 : 4;
  const gridStart = Date.UTC(year, 0, 1) - ((new Date(Date.UTC(year, 0, 1)).getUTCDay() + 6) % 7) * DAY;
  const gridEnd = Date.UTC(year + 1, 0, 1);
  const weeks = Math.ceil((gridEnd - gridStart) / DAY / 7);
  let weeksHtml = '';
  for (let w = 0; w < weeks; w++) {
    let col = '';
    for (let d = 0; d < 7; d++) {
      const key = new Date(gridStart + (w * 7 + d) * DAY).toISOString().slice(0, 10);
      const item = dayMap.get(key);
      if (!item) { col += '<span class="heat-cell is-empty" aria-hidden="true"></span>'; continue; }
      const tip = `${dateCN(key)} ${weekdayCN(key)} · ${item.count} 次提问`;
      col += `<span class="heat-cell" data-level="${level(item.count)}" data-tip="${esc(tip)}" aria-hidden="true"></span>`;
    }
    weeksHtml += `<div class="heat-week">${col}</div>`;
  }
  const monthLabels = Array.from({ length: 12 }, (_, i) => {
    const key = `${year}-${String(i + 1).padStart(2, '0')}-01`;
    const week = Math.floor((Date.parse(`${key}T00:00:00Z`) - gridStart) / DAY / 7);
    return `<span class="heat-month" style="left:${week * 15}px">${i + 1}月</span>`;
  }).join('');
  const label = `全年日历热力图：${stats.identity.activeDays} 天有提问，颜色越深提问越多。`;
  return `<div class="heatmap" role="img" aria-label="${esc(label)}">
    <div class="heat-weekdays" aria-hidden="true"><span>一</span><span></span><span>三</span><span></span><span>五</span><span></span><span>日</span></div>
    <div class="heat-scroll">
      <div class="heat-months" style="width:${weeks * 15}px">${monthLabels}</div>
      <div class="heat-weeks">${weeksHtml}</div>
    </div>
  </div>
  <div class="heat-legend" aria-hidden="true"><span>少</span><i data-level="0"></i><i data-level="1"></i><i data-level="2"></i><i data-level="3"></i><i data-level="4"></i><span>多</span></div>
  <p class="sr-only">${esc(label)}</p>`;
}

function polar(cx, cy, r, deg) {
  const a = (deg - 90) * Math.PI / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}
function renderClock(stats) {
  const hourly = stats.timeMap.hourly;
  const peakHour = stats.timeMap.peakHour;
  const max = Math.max(...hourly.map((h) => h.count));
  const cx = 210, cy = 210, rIn = 83, maxLen = 88;
  let bars = '';
  for (const h of hourly) {
    const mid = h.hour * 15;
    const start = mid - 5.2, end = mid + 5.2;
    const len = 5 + maxLen * Math.pow(h.count / max, 0.72);
    const p1 = polar(cx, cy, rIn, start), p2 = polar(cx, cy, rIn + len, start), p3 = polar(cx, cy, rIn + len, end), p4 = polar(cx, cy, rIn, end);
    const d = `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} L ${p2.x.toFixed(2)} ${p2.y.toFixed(2)} A ${(rIn + len).toFixed(2)} ${(rIn + len).toFixed(2)} 0 0 1 ${p3.x.toFixed(2)} ${p3.y.toFixed(2)} L ${p4.x.toFixed(4)} ${p4.y.toFixed(4)} A ${rIn} ${rIn} 0 0 0 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} Z`;
    const isPeak = h.hour === peakHour;
    bars += `<path d="${d}" class="clock-bar${isPeak ? ' is-peak' : ''}" fill-opacity="${isPeak ? 0.96 : (0.35 + 0.4 * (h.count / max)).toFixed(2)}"><title>${esc(h.label)} · ${h.count} 次提问</title></path>`;
  }
  const labels = [0, 6, 12, 18].map((h) => {
    const p = polar(cx, cy, 189, h * 15);
    return `<text x="${p.x.toFixed(1)}" y="${(p.y + 5).toFixed(1)}" text-anchor="middle" class="clock-tick">${String(h).padStart(2, '0')}:00</text>`;
  }).join('');
  return `<svg class="clock-svg" viewBox="0 0 420 420" role="img" aria-label="一天 24 小时提问分布，最活跃时段为 ${esc(clockLabel(peakHour))}">
    <circle cx="${cx}" cy="${cy}" r="${rIn}" class="clock-ring"/><circle cx="${cx}" cy="${cy}" r="${rIn + maxLen + 9}" class="clock-ring clock-ring-outer"/>
    ${labels}${bars}
    <circle cx="${cx}" cy="${cy}" r="64" class="clock-core"/>
    <text x="${cx}" y="${cy - 11}" text-anchor="middle" class="clock-center-small">最常出现</text>
    <text x="${cx}" y="${cy + 13}" text-anchor="middle" class="clock-center-big">${esc(clockLabel(peakHour))}</text>
    <text x="${cx}" y="${cy + 32}" text-anchor="middle" class="clock-center-small">${hourly[peakHour].count} 次提问</text>
  </svg>`;
}

function packTopics(topics) {
  const W = 640, H = 540, cx = W / 2, cy = H / 2;
  const maxShare = topics[0]?.share || 1;
  const nodes = topics.map((t, i) => {
    const r = 22 + 70 * Math.sqrt(Math.max(0.01, t.share) / maxShare);
    return { ...t, r, x: cx + Math.cos(i * 2.399963 + 0.4) * (40 + i * 13), y: cy + Math.sin(i * 2.399963 + 0.4) * (34 + i * 10) };
  });
  for (let it = 0; it < 500; it++) {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        let dx = b.x - a.x, dy = b.y - a.y;
        let dist = Math.hypot(dx, dy) || 0.01;
        const min = a.r + b.r + 9;
        if (dist < min) {
          const push = (min - dist) / 2;
          dx /= dist; dy /= dist;
          a.x -= dx * push; a.y -= dy * push;
          b.x += dx * push; b.y += dy * push;
        }
      }
    }
    for (const n of nodes) {
      n.x += (cx - n.x) * 0.006;
      n.y += (cy - n.y) * 0.006;
      n.x = clamp(n.x, n.r + 16, W - n.r - 16);
      n.y = clamp(n.y, n.r + 16, H - n.r - 16);
    }
  }
  // Resolve any overlap left by the boundary clamp.
  for (let pass = 0; pass < 30; pass++) {
    let moved = false;
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j];
      let dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.01, min = a.r + b.r + 7;
      if (dist < min) {
        moved = true;
        const push = (min - dist) / 2; dx /= dist; dy /= dist;
        a.x = clamp(a.x - dx * push, a.r + 10, W - a.r - 10);
        a.y = clamp(a.y - dy * push, a.r + 10, H - a.r - 10);
        b.x = clamp(b.x + dx * push, b.r + 10, W - b.r - 10);
        b.y = clamp(b.y + dy * push, b.r + 10, H - b.r - 10);
      }
    }
    if (!moved) break;
  }
  return nodes;
}

function renderGalaxy(stats) {
  const nodes = packTopics(stats.topics);
  const stars = Array.from({ length: 44 }, (_, i) => {
    const x = (Math.sin(i * 12.9898 + 4.3) * 43758.5453) % 1;
    const y = (Math.sin((i + 8) * 78.233) * 12543.123) % 1;
    return `<circle cx="${(Math.abs(x) * 640).toFixed(1)}" cy="${(Math.abs(y) * 540).toFixed(1)}" r="${(0.6 + (i % 4) * 0.35).toFixed(1)}" class="galaxy-star"/>`;
  }).join('');
  const orbits = `<ellipse cx="320" cy="270" rx="245" ry="180" class="galaxy-orbit"/><ellipse cx="320" cy="270" rx="170" ry="230" class="galaxy-orbit" transform="rotate(24 320 270)"/><circle cx="320" cy="270" r="252" class="galaxy-orbit"/>`;
  const bubbles = nodes.map((n) => {
    const fs = clamp(n.r * 0.19, 13, 19);
    const fs2 = clamp(n.r * 0.29, 16, 27);
    return `<g class="topic-node" data-topic-id="${esc(n.id)}" tabindex="0" role="button" aria-label="${esc(n.name)} ${n.share}% ${n.count} 场对话">
      <circle class="bubble" cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${n.r.toFixed(1)}" fill="${n.color}" fill-opacity=".15" stroke="${n.color}"/>
      <circle class="bubble-inner" cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${(n.r - 5).toFixed(1)}" fill="none" stroke="${n.color}" stroke-opacity=".25"/>
      <text class="bubble-name" x="${n.x.toFixed(1)}" y="${(n.y - 3).toFixed(1)}" text-anchor="middle" style="font-size:${fs.toFixed(1)}px">${esc(n.short)}</text>
      <text class="bubble-pct" x="${n.x.toFixed(1)}" y="${(n.y + fs2 * 0.9 + 2).toFixed(1)}" text-anchor="middle" style="font-size:${fs2.toFixed(1)}px">${n.share}%</text>
      <title>${esc(n.name)} · ${n.count} 场对话 · ${n.share}%</title>
    </g>`;
  }).join('');
  return `<svg class="galaxy-svg" viewBox="0 0 640 540" role="img" aria-label="话题星群：九个话题领域按对话占比分布">
    <defs><radialGradient id="galaxyCore" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#7f8cff" stop-opacity=".16"/><stop offset="1" stop-color="#7f8cff" stop-opacity="0"/></radialGradient></defs>
    <circle cx="320" cy="270" r="265" fill="url(#galaxyCore)"/>
    ${orbits}${stars}${bubbles}
  </svg>`;
}

function renderRadar(stats) {
  const scores = stats.persona.radar;
  const cx = 230, cy = 226, R = 132, labelR = 164;
  const angles = scores.map((_, i) => -90 + i * 72);
  const pt = (i, val) => polar(cx, cy, R * val / 100, angles[i]);
  const rings = [20, 40, 60, 80, 100].map((v) => {
    const pts = scores.map((_, i) => pt(i, v)).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    return `<polygon points="${pts}" class="radar-ring"/>`;
  }).join('');
  const axes = scores.map((_, i) => { const p = polar(cx, cy, R, angles[i]); return `<line x1="${cx}" y1="${cy}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" class="radar-axis"/>`; }).join('');
  const dataPts = scores.map((s, i) => pt(i, s.value));
  const dataPoly = dataPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const dots = dataPts.map((p, i) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.4" fill="#07101f" stroke="${['#7f8cff', '#55dfc0', '#ffad5c', '#82c8ff', '#ff8b70'][i]}" stroke-width="2.4"><title>${esc(scores[i].label)} ${scores[i].value}</title></circle>`).join('');
  const labels = scores.map((s, i) => {
    const p = polar(cx, cy, labelR, angles[i]);
    const anchor = p.x > cx + 12 ? 'start' : p.x < cx - 12 ? 'end' : 'middle';
    return `<text x="${p.x.toFixed(1)}" y="${(p.y + (p.y > cy ? 5 : 0)).toFixed(1)}" text-anchor="${anchor}" class="radar-label">${esc(s.label)}</text>`;
  }).join('');
  return `<svg class="radar-svg" viewBox="0 0 460 452" role="img" aria-label="AI 眼中的你：${scores.map((s) => `${s.label}${s.value}`).join('，')}">
    <defs><linearGradient id="radarFill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7f8cff" stop-opacity=".55"/><stop offset="1" stop-color="#67e2d0" stop-opacity=".26"/></linearGradient></defs>
    ${rings}${axes}
    <polygon points="${dataPoly}" fill="url(#radarFill)" stroke="#96a4ff" stroke-width="2.5" class="radar-shape"/>
    ${dots}${labels}
  </svg>`;
}

function renderSlope(stats) {
  const items = stats.growth.topicMigration;
  const W = 860, H = 388, top = 46, rowH = 37;
  const left = [...items].sort((a, b) => b.h1Share - a.h1Share);
  const right = [...items].sort((a, b) => b.h2Share - a.h2Share);
  const yOf = (arr, id) => top + arr.findIndex((x) => x.id === id) * rowH + 8;
  const leftX = 168, rightX = 648;
  const line = (a, b) => { const x1 = leftX, y1 = yOf(left, a.id), x2 = rightX, y2 = yOf(right, a.id); const c = (x2 - x1) * 0.45; return `<path d="M ${x1} ${y1} C ${x1 + c} ${y1}, ${x2 - c} ${y2}, ${x2} ${y2}" fill="none" stroke="${a.color}" stroke-width="${Math.abs(a.delta) >= 5 ? 2.5 : 1.8}" stroke-opacity="${Math.abs(a.delta) >= 2 ? 0.82 : 0.38}" class="slope-line"/>`; };
  const leftLabels = left.map((a) => `<text x="0" y="${yOf(left, a.id) + 4}" class="slope-label">${esc(a.name)}</text><text x="154" y="${yOf(left, a.id) + 4}" text-anchor="end" class="slope-value">${a.h1Share.toFixed(1)}%</text>`).join('');
  const rightLabels = right.map((a) => `<text x="664" y="${yOf(right, a.id) + 4}" class="slope-value">${a.h2Share.toFixed(1)}%</text><text x="718" y="${yOf(right, a.id) + 4}" class="slope-label">${esc(a.name)}</text>`).join('');
  const dots = items.map((a) => {
    const y1 = yOf(left, a.id), y2 = yOf(right, a.id);
    return `<circle cx="${leftX}" cy="${y1}" r="3.4" fill="${a.color}"/><circle cx="${rightX}" cy="${y2}" r="3.4" fill="${a.color}"/>`;
  }).join('');
  return `<svg class="slope-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="上半年到下半年各话题占比变化：${items.filter((x) => x.delta >= 0).map((x) => `${x.name}上升${x.delta}个百分点`).join('，')}；${items.filter((x) => x.delta < 0).map((x) => `${x.name}下降${Math.abs(x.delta)}个百分点`).join('，')}">
    <text x="${leftX}" y="20" text-anchor="end" class="slope-head">上半年</text><text x="${rightX}" y="20" text-anchor="start" class="slope-head">下半年</text>
    ${items.map((a) => line(a)).join('')}${dots}${leftLabels}${rightLabels}
  </svg>`;
}

function renderTopicList(stats) {
  const max = Math.max(...stats.topics.map((t) => t.count));
  return stats.topics.map((t, i) => `<button type="button" class="topic-row" data-topic-id="${esc(t.id)}" aria-label="${esc(t.name)}，${t.count} 场对话，占 ${t.share}%">
    <span class="topic-rank">${String(i + 1).padStart(2, '0')}</span>
    <span class="topic-dot" style="background:${t.color}"></span>
    <span class="topic-name">${esc(t.name)}</span>
    <span class="topic-track"><span class="topic-fill" style="width:${(t.count / max * 100).toFixed(1)}%;background:${t.color}"></span></span>
    <span class="topic-figure"><strong>${t.share}%</strong><small>${t.count} 场</small></span>
  </button>`).join('');
}

function identityCard(stats) {
  const i = stats.identity;
  const firstDate = i.allTimeFirstDate || i.firstInYearDate;
  const firstYear = i.firstEverYear || stats.meta.year;
  const firstTime = i.allTimeFirst ? i.allTimeFirst.slice(11) : '';
  const firstYearText = firstDate.replace(/-/g, '.');
  return `<article class="id-card glass reveal" aria-label="2026 年度身份卡">
    <div class="id-card-top"><span>DEEPSEEK / ANNUAL PASS</span><span>${stats.meta.year}</span></div>
    <div class="id-card-body">
      <div class="id-sigil" aria-hidden="true"><span>D</span><i></i></div>
      <div class="id-name-wrap"><span class="id-overline">持卡人</span><span class="id-name">一位提问者</span><span class="id-sub">仍在好奇，仍在追问</span></div>
      <span class="id-seal">${firstYear}<small>SINCE</small></span>
    </div>
    <dl class="id-fields">
      <div><dt>初次遇见</dt><dd>${esc(firstYearText)}<small>${esc(firstTime)}</small></dd></div>
      <div><dt>本年第一问</dt><dd>${esc(i.firstInYear.slice(5, 10).replace('-', '.'))}<small>${esc(i.firstInYear.slice(11))}</small></dd></div>
      <div><dt>本年最后一问</dt><dd>${esc(i.lastInYear.slice(5, 10).replace('-', '.'))}<small>${esc(i.lastInYear.slice(11))}</small></dd></div>
      <div><dt>最长连续在场</dt><dd>${fmtInt(i.longestStreak)}<small>天</small></dd></div>
    </dl>
    <div class="id-card-foot"><span>MEMBER SINCE ${firstYear}</span><span>NO. DS-${stats.meta.year}-${String(i.sessions).padStart(4, '0')}</span></div>
  </article>`;
}

function renderRecords(stats) {
  return stats.records.map((r) => `<article class="record-card glass reveal" data-record-id="${esc(r.id)}">
    <div class="record-top"><span class="record-label edit-field" data-field="label">${esc(r.label)}</span><div class="record-actions"><button type="button" class="mini-btn" data-record-edit>${icon('edit')}<span>编辑</span></button><button type="button" class="mini-btn" data-record-hide>${icon('eyeoff')}<span>跳过</span></button></div></div>
    <h3 class="record-title edit-field" data-field="title">${esc(r.title)}</h3>
    <div class="record-value"><span class="edit-field" data-field="value">${esc(r.value)}</span><span class="record-unit edit-field" data-field="unit">${esc(r.unit)}</span></div>
    <p class="record-detail edit-field" data-field="detail">${esc(r.detail)}</p>
    <p class="record-explain"><span>口径</span>${esc(r.explain)}</p>
    <div class="record-hidden"><p>这一条已被跳过。统计不会显示它，也不会影响其他条目。</p><button type="button" class="text-btn" data-record-restore>恢复显示</button></div>
  </article>`).join('');
}

function renderArtifacts(stats) {
  const f = stats.formats;
  const items = [
    { value: fmtInt(f.codeBlocks), label: '段代码块', note: '回答里的 ``` 围栏代码块', cls: 'blue' },
    { value: fmtInt(f.tableResponses), label: '张表格', note: '回答中出现 Markdown 表格结构', cls: 'cyan' },
    { value: fmtInt(f.writingAsks), label: '次写作请求', note: '文案/写作/翻译/润色等表达', cls: 'gold' },
    { value: fmtInt(f.planAsks), label: '次方案计划', note: '方案/计划/规划/路线等表达', cls: 'coral' },
    { value: fmtInt(f.studyPlanAsks), label: '次学习计划', note: '明确提到“学习计划/路线/规划”', cls: 'violet' },
  ];
  return items.map((x) => `<div class="artifact"><div class="artifact-number ${x.cls}">${x.value}</div><div class="artifact-label">${esc(x.label)}</div><p>${esc(x.note)}</p></div>`).join('');
}

function renderMethods(stats) {
  const dq = stats.dataQuality;
  const k = stats.style;
  return `<details class="method-details">
    <summary>${icon('info')}<span>口径、数据范围与隐私</span></summary>
    <div class="method-grid">
      <div><h4>数据范围</h4><p>读取解压后的导出目录中的 chat_sessions/*.json（format v${esc(dq.exportFormat ?? '?')}），共 ${fmtInt(dq.files)} 个会话文件、${fmtInt(dq.totalMessagesInExport)} 条消息；不读取图片与附件，也不修改导出。报告只纳入 ${stats.meta.year} 年的用户消息和助手回应，时区为${esc(stats.identity.tzLabel)}。跨年会话按消息时间分别归属。</p></div>
      <div><h4>提问、轮次与字数</h4><p>“提问”指 USER 消息，${fmtInt(stats.identity.questions)} 次；“回答”指包含 RESPONSE 文本的 ASSISTANT 消息，${fmtInt(stats.identity.answers)} 次。字数按原始字符长度（含标点与代码，去掉首尾空白），不含 THINK、工具调用与附件。联合字数 = 你的提问（${fmtInt(stats.identity.userChars)} 字符）+ 我回应你（${fmtInt(stats.identity.assistantChars)} 字符）。</p></div>
      <div><h4>追问与提问姿态</h4><p>追问率 = 同一会话中此前已有用户提问的消息数 ÷ 全年提问数。提问姿态由规则判定：开放探索型（为什么/如何/解释/推荐/对比等）、封闭确认型（是否/能否/哪个/多少/吗等）、任务指令型（其余请求与陈述）。三者之和为全部提问数。</p></div>
      <div><h4>话题星系</h4><p>先对会话标题做关键词评分，标题无信号时回退到开场消息，并辅以少量精确规则；每个会话只归入一个主话题。跨领域（如车险与编程）通过标题同时命中多个领域来估算。它不是人工逐条标注，更像一张透明的“关键词画像”。</p></div>
      <div><h4>内容产物</h4><p>代码块与表格数直接扫描助手回答；写作/方案/学习计划按你的消息中的任务词统计，是“请求线索”，不是完成品验收。导出没有任务完成状态，所以本报告不统计“完成了多少项目”。</p></div>
      <div><h4>情绪天气</h4><p>只在用户消息里匹配情绪、求助与陪伴相关词，按消息计数。${fmtInt(stats.emotion.cueMessages.stress)} 条消息出现压力/焦虑词，${fmtInt(stats.emotion.cueMessages.positive)} 条出现开心/感谢词。它不是心理测评：没有写出的感受不会被判读，反讽、转述和否定也难以被词表完全识别。</p></div>
      <div><h4>成长曲线与 AI 眼中的你</h4><p>表达复杂度指数由长度（40%）、多重约束（30%）、任务要求（30%）合成，0–100 标尺，不是能力测试；各月样本长度不同，可能波动。AI 印象雷达只把open提问、约束、重写、任务指令与情绪词等行为信号映射成 0–100 的趣味分，不是人格或能力测评。</p></div>
      <div><h4>高光与年度之最</h4><p>导出不含收藏、复制、分享或满意度事件，因此不能客观选出“最有价值回答”。本报告改用最长追问、最长单次提问、最密集的一天等可验证坐标；所有“年度之最”都给出指标口径，可编辑、可跳过。分享卡片不含标题、原文或精确日期。</p></div>
    </div>
  </details>`;
}

function renderHighlight(stats, includeExcerpts) {
  const h = stats.highlights;
  const ex = h.longestSession;
  const lq = h.longestQuestion;
  const day = h.spotlightDay;
  const excerptBlock = (userText, answerText, label = '那一刻') => {
    if (!includeExcerpts) return `<div class="excerpt-empty">${icon('lock')}<span>这个版本不包含对话原文摘录。</span></div>`;
    return `<div class="excerpt-block">
      <div class="excerpt-label">${esc(label)}</div>
      <div class="excerpt-text-wrap"><div class="excerpt-text"><p class="excerpt-user"><span>你</span>${esc(userText || '（只有附件或空消息）')}</p>${answerText ? `<p class="excerpt-ai"><span>我</span>${esc(answerText)}</p>` : ''}</div><div class="excerpt-shade"><span>${icon('lock')}原文摘录已遮罩</span><small>在「隐私与控制」中开启后显示</small></div></div>
    </div>`;
  };
  return `<div class="highlight-grid">
    <article class="highlight-main glass reveal">
      <div class="card-kicker"><span>最长的一场对话</span><span class="kicker-time">${esc(ex.firstDate.slice(5))} → ${esc(ex.lastDate.slice(5))}</span></div>
      <h3 class="highlight-title">${esc(ex.title)}</h3>
      <div class="highlight-metrics">
        <div><strong>${fmtInt(ex.userTurns)}</strong><span>次提问</span></div>
        <div><strong>${fmtInt(ex.totalMessages)}</strong><span>条消息</span></div>
        <div><strong>${fmtInt(ex.spanDays)}</strong><span>天跨度</span></div>
        <div><strong>${fmtWan(ex.assistantChars)}</strong><span>万字回应</span></div>
      </div>
      <p class="highlight-reason">从 ${esc(ex.firstDate.replace(/-/g, '.'))} 到 ${esc(ex.lastDate.replace(/-/g, '.'))}，你在这条对话里提问 ${fmtInt(ex.userTurns)} 次，时间跨度 ${fmtInt(ex.spanDays)} 天。它不是某一天的一时兴起，而是一场跨越多日的“长谈”。</p>
      ${excerptBlock(ex.firstQuestion, ex.firstAnswer)}
    </article>
    <div class="highlight-side">
      <article class="highlight-mini glass reveal">
        <div class="card-kicker"><span>一次把问题说透</span><span class="kicker-time">${esc(lq.dateKey.slice(5).replace('-', '.'))} · ${esc(lq.clock)}</span></div>
        <h3 class="highlight-title small">${esc(lq.session)}</h3>
        <div class="highlight-big-number">${fmtInt(lq.chars)}<small>字</small></div>
        <p class="highlight-reason">这是全年最长的一条提问，是平均单次提问长度的 ${Math.round(lq.chars / stats.style.lengths.avg)} 倍。</p>
        ${excerptBlock(lq.text, '', '那段很长的输入')}
      </article>
      <article class="highlight-mini glass reveal">
        <div class="card-kicker"><span>最密集的一天</span><span class="kicker-time">${esc(day.weekday)}</span></div>
        <div class="date-block"><span class="date-day">${esc(day.key.slice(8, 10))}</span><span class="date-month">${esc(Number(day.key.slice(5, 7)))} 月<br>${esc(day.key.slice(0, 4))}</span></div>
        <div class="highlight-big-number">${fmtInt(day.count)}<small>次提问</small></div>
        <p class="highlight-reason">这一天，你把 ${day.topics.slice(0, 3).map((t) => `「${esc(t.name)}」`).join('、')} 等话题一起问了。也许只是碰巧有空，也许是那一阵的你，特别想把事情弄明白。</p>
      </article>
    </div>
  </div>
  <p class="fine-print">${icon('info')}<span>${esc(h.caveat)}</span></p>`;
}

function renderMoments(stats) {
  return stats.emotion.moments.map((m) => `<div class="moment-card glass reveal">
    <div class="moment-icon">${icon(m.icon)}</div>
    <div class="moment-count">${fmtInt(m.count)}<small>场对话</small></div>
    <h3>${esc(m.label)}</h3>
    <p>${esc(m.blurb)}</p>
  </div>`).join('');
}

function renderKeywordCloud(stats) {
  const items = stats.cloud.slice(0, 32);
  const max = items[0]?.count || 1;
  const colors = ['#7f8cff', '#67e2d0', '#ff8f75', '#f5c76a', '#b6a0ff', '#f39aba'];
  return items.map((w, i) => {
    const fs = 18 + 54 * Math.pow(w.count / max, 0.78);
    const color = i < 3 ? '#f6f1e7' : colors[i % colors.length];
    return `<span class="cloud-word${i < 6 ? ' is-big' : i > 21 ? ' is-small' : ''}" style="--fs:${fs.toFixed(1)}px;--wc:${color}" data-frequency="${w.count} 次" title="${esc(w.word)} · 标题中出现 ${w.count} 次">${esc(w.word)}</span>`;
  }).join('');
}

function renderNewWords(stats) {
  return stats.newTerms.map((w) => `<span class="new-word" title="上半年 ${w.prev} 次，下半年 ${w.count} 次">${esc(w.word)}<small>${w.count}</small></span>`).join('');
}

function personaSection(stats) {
  const p = stats.persona;
  const [head, ...rest] = p.keywords;
  const tagCards = rest.map((k, i) => `<div class="persona-tag-card glass reveal"><div class="tag-index">${String(i + 2).padStart(2, '0')}</div><div><h3>${esc(k.name)}</h3><p class="tag-line">${esc(k.line)}</p><p class="tag-evidence">${esc(k.evidence)}</p></div></div>`).join('');
  const radarList = p.radar.map((s) => `<div class="radar-score-row"><div><span>${esc(s.label)}</span><small>${esc(s.hint.split('；')[0])}</small></div><strong>${s.value}</strong><div class="score-track"><i style="width:${s.value}%"></i></div></div>`).join('');
  const paragraphs = p.narrative.split(/\n\s*\n/).map((x) => `<p>${esc(x)}</p>`).join('');
  return `<div class="persona-lead reveal">
      <p class="micro-label">AI 提炼的年度关键词 · ${p.keywords.length} 个</p>
      <h3 class="persona-headline">${esc(head.name)}</h3>
      <p class="persona-headline-line">${esc(head.line)}</p>
      <div class="persona-lead-evidence">${icon('spark')}<span>${esc(head.evidence)}</span></div>
    </div>
    <div class="persona-tags">${tagCards}</div>
    <div class="persona-grid">
      <div class="radar-card glass reveal">
        <div class="card-heading"><span class="micro-label">行为信号映射</span><h3>AI 眼中的你</h3></div>
        ${renderRadar(stats)}
        <div class="radar-scores">${radarList}</div>
      </div>
      <div class="narrative-card glass reveal">
        <div class="narrative-mark">${icon('quote')}</div>
        <div class="narrative">${paragraphs}</div>
        <p class="fine-print compact">${icon('info')}<span>这是由提问、追问、任务请求与情绪词拼成的趣味画像，不是心理测评，也不该定义你。</span></p>
      </div>
    </div>`;
}

function renderSuggestions(stats) {
  return stats.persona.suggestions.map((s, i) => `<li><span class="suggest-num">${String(i + 1).padStart(2, '0')}</span><div><strong>${esc(s.label)}</strong><p>${esc(s.text)}</p></div></li>`).join('');
}

function renderSectionHead(num, kicker, title, lead, id) {
  return `<header class="chapter-head reveal">
    <div class="chapter-meta"><span class="chapter-num">${num}</span><span class="chapter-rule"></span><span class="chapter-kicker">${esc(kicker)}</span></div>
    <h2 id="${id}-title">${title}</h2>
    <p class="lead">${lead}</p>
  </header>`;
}

export function renderDocument(stats, options = {}) {
  const includeExcerpts = options.includeExcerpts !== false;
  const i = stats.identity;
  const t = stats.timeMap;
  const s = stats.style;
  const e = stats.emotion;
  const g = stats.growth;
  const top = stats.topics[0];
  const second = stats.topics[1];
  const topTopic = `「${esc(top.name)}」`;
  const topWeekday = t.weekdays[t.peakWeekday];
  const month = t.monthly.find((m) => m.month === t.peakMonth);
  const deepest = e.monthly.reduce((a, b) => (b.stressRate > a.stressRate ? b : a), e.monthly[0]);
  const brightest = e.monthly.reduce((a, b) => (b.positiveRate > a.positiveRate ? b : a), e.monthly[0]);
  const openTotal = s.types.open, closedTotal = s.types.closed, directiveTotal = s.types.directive;
  const totalT = openTotal + closedTotal + directiveTotal;
  const donutOpen = (openTotal / totalT * 100), donutClosed = (closedTotal / totalT * 100);
  const growthWord = g.complexityDelta <= -0.5 ? '问题变短了，也换了方向' : g.complexityDelta >= 0.5 ? '问题变厚了，也更深了' : '问题换了一种形状';
  const growthLead = g.complexityDelta <= -0.5
    ? '成长不一定是一路变复杂。下半年，你的提问更短、约束更轻，也更常回到“求知”。这不是能力涨跌，而是你把同一件工具用到了不同的地方。'
    : g.complexityDelta >= 0.5
      ? '下半年的提问，确实比上半年更长、更复杂，也更常带着多重约束。你开始把问题交给一个更完整的自己。'
      : '复杂度曲线没有一路向上：你的提问方式在变，但未必是朝着“更长”或“更难”的方向。';
  const rising = g.topicMigration.filter((x) => x.delta > 0.9).slice(0, 3);
  const falling = [...g.topicMigration].sort((a, b) => a.delta - b.delta).filter((x) => x.delta < -2).slice(0, 2);
  const migrationLine = `${rising.length ? `下半年你更多地谈起${rising.map((x) => `「${esc(x.name)}」`).join('、')}` : '话题占比变化不大'}${falling.length ? `，少了些${falling.map((x) => `「${esc(x.name)}」`).join('、')}` : ''}。`;
  const weatherClasses = { '晴': 'sun', '多云': 'cloud', '多云转晴': 'cloud', '阴': 'cloud', '阵雨': 'rain', '雷阵雨': 'rain' };
  const weatherGlyph = (label) => weatherClasses[label] === 'sun' ? icon('sun') : weatherClasses[label] === 'rain' ? icon('rain') : icon('cloud');

  const body = `
<a class="skip-link" href="#identity">跳到正文</a>
<div class="progress" id="scrollProgress" aria-hidden="true"><i></i></div>
<header class="topbar" id="topbar">
  <a class="brand" href="#cover" aria-label="回到封面"><span class="brand-mark">${icon('spark')}</span><span class="brand-text">DeepSeek <b>年度报告</b></span></a>
  <div class="top-current"><span id="topIndex">00</span><i></i><span id="topName">封面</span></div>
  <div class="top-actions">
    <button type="button" class="btn btn-quiet" data-open-share aria-label="打开分享卡片">${icon('share')}<span class="btn-label">分享卡片</span></button>
    <button type="button" class="btn btn-quiet" data-open-privacy aria-label="打开隐私与控制">${icon('shield')}<span class="btn-label">隐私与控制</span></button>
  </div>
</header>
<nav class="rail" aria-label="章节速览">
  <a href="#identity" data-nav="identity"><span>01</span><i></i><em>身份卡</em></a>
  <a href="#timemap" data-nav="timemap"><span>02</span><i></i><em>时间地图</em></a>
  <a href="#topics" data-nav="topics"><span>03</span><i></i><em>话题星系</em></a>
  <a href="#style" data-nav="style"><span>04</span><i></i><em>提问风格</em></a>
  <a href="#keywords" data-nav="keywords"><span>05</span><i></i><em>关键词云</em></a>
  <a href="#emotion" data-nav="emotion"><span>06</span><i></i><em>情绪天气</em></a>
  <a href="#highlights" data-nav="highlights"><span>07</span><i></i><em>高光对话</em></a>
  <a href="#records" data-nav="records"><span>08</span><i></i><em>年度之最</em></a>
  <a href="#growth" data-nav="growth"><span>09</span><i></i><em>成长曲线</em></a>
  <a href="#persona" data-nav="persona"><span>10</span><i></i><em>AI 眼中的你</em></a>
</nav>
<main>
  <section class="hero" id="cover" aria-labelledby="heroTitle">
    <canvas id="stars" aria-hidden="true"></canvas>
    <div class="hero-glow glow-a" aria-hidden="true"></div><div class="hero-glow glow-b" aria-hidden="true"></div>
    <div class="hero-watermark" aria-hidden="true">${stats.meta.year}</div>
    <div class="hero-inner">
      <div class="hero-top"><p class="eyebrow"><span class="pulse"></span>${stats.meta.year} · DEEPSEEK YEAR IN REVIEW</p><p class="hero-edition">私人年度报告 · 离线生成</p></div>
      <div class="hero-copy">
        <p class="hero-kicker">给仍在提问的你</p>
        <h1 id="heroTitle">有些问题，<br><em>问着问着</em><br>就走过了这一年。</h1>
        <p class="hero-dek">不是成绩单，也不是总结陈词。只是把你交给我的问题，折成一封可以翻开的长信。</p>
      </div>
      <div class="hero-stats" aria-label="年度概览">
        <div class="hero-stat"><strong data-count="${i.activeDays}">${fmtInt(i.activeDays)}</strong><span>天在场</span></div>
        <div class="hero-stat"><strong data-count="${i.questions}">${fmtInt(i.questions)}</strong><span>次提问</span></div>
        <div class="hero-stat"><strong data-count="${i.sessions}">${fmtInt(i.sessions)}</strong><span>场对话</span></div>
      </div>
      <div class="hero-bottom"><span class="privacy-chip">${icon('lock')}<span>来自你的导出 · 只在本机打开</span></span><a class="scroll-cue" href="#identity"><span>翻开这一年</span>${icon('arrow')}</a></div>
    </div>
  </section>

  <section class="chapter chapter-identity" id="identity" data-section="identity" data-spy data-index="01" data-title="年度身份卡">
    <div class="container">
      ${renderSectionHead('01', '当你遇见我', `第 ${stats.meta.year - (i.firstEverYear || stats.meta.year) + 1} 年，<br><em>你还在问我问题。</em>`, `故事开始于 ${esc((i.allTimeFirstDate || i.firstInYearDate).replace(/-/g, '.'))}。我在 ${stats.meta.year} 年记下了你的 ${fmtInt(i.questions)} 次提问、${fmtInt(i.answers)} 次回应——它们先在数据里发生，现在才被写成故事。`, 'identity')}
      <div class="identity-grid">
        ${identityCard(stats)}
        <div class="identity-mosaic">
          <div class="mosaic-card glass reveal"><span class="mosaic-kicker">在场</span><strong>${fmtInt(i.activeDays)}<small>天</small></strong><p>这一年，只有 ${stats.meta.dayCount - i.activeDays} 天你没有来。</p></div>
          <div class="mosaic-card glass reveal"><span class="mosaic-kicker">共同写下</span><strong>${fmtWan(i.totalChars)}<small>万字</small></strong><p>你写下 ${fmtWan(i.userChars)} 万字，我回应 ${fmtWan(i.assistantChars)} 万字。</p></div>
          <div class="mosaic-card glass reveal"><span class="mosaic-kicker">最长连续在场</span><strong>${fmtInt(i.longestStreak)}<small>天</small></strong><p>${esc(dateCN(t.longestStreakStart || i.firstInYearDate))}到${esc(dateCN(t.longestStreakEnd || i.lastInYearDate))}，一天也没有断过。</p></div>
          <div class="mosaic-card glass reveal"><span class="mosaic-kicker">平均每场对话</span><strong>${t.fragmentation.avgTurns}<small>次提问</small></strong><p>${i.sessions} 场对话里，有 ${fmtInt(t.fragmentation.singleTurnSessions)} 场只问了一次。</p></div>
        </div>
      </div>
      <div class="identity-ribbon glass reveal">
        <div class="ribbon-copy"><span class="micro-label">你使用最多的增强能力</span><p>大多数时候，你打开了<strong>联网搜索</strong>；也有不少问题，你选择先让它<strong>深度思考</strong>。</p></div>
        <div class="feature-pills"><span>${icon('spark')}联网搜索标记 <b>${i.searchRate}%</b></span><span>${icon('spark')}深度思考标记 <b>${i.thinkRate}%</b></span></div>
        <p class="ribbon-note">来自每条用户消息的 search_enabled / thinking_enabled 标记，不等同于点击次数。</p>
      </div>
    </div>
  </section>

  <section class="chapter chapter-time" id="timemap" data-section="timemap" data-spy data-index="02" data-title="时间地图">
    <div class="container">
      ${renderSectionHead('02', '你把时间花在哪里', `一年有 ${stats.meta.dayCount} 天，<br><em>你留下了 ${fmtInt(i.activeDays)} 个在场日。</em>`, `如果把每个提问日点亮，你的 ${stats.meta.year} 年会是一张很亮的日历。颜色深的地方，藏着那些“今天问题特别多”的日子。以下时间均为北京时间。`, 'timemap')}
      <div class="time-panel glass reveal">
        <div class="panel-head"><div><span class="micro-label">${stats.meta.year} · 日历热力</span><h3>一年的回声</h3></div><p>每一格是一天，颜色越深，提问越多。</p></div>
        ${renderHeatmap(stats)}
      </div>
      <div class="time-grid">
        <div class="clock-card glass reveal"><div class="panel-head compact"><div><span class="micro-label">24 HOURS</span><h3>一天里的你</h3></div><p>按小时看提问分布</p></div>${renderClock(stats)}</div>
        <div class="time-facts">
          <div class="fact-card glass reveal"><span class="fact-icon">${icon('spark')}</span><span class="fact-label">最活跃月份</span><strong>${month.month} 月<small>${fmtInt(month.count)} 次提问</small></strong><p>比月均多 ${fmtInt(Math.max(0, month.count - Math.round(i.questions / 12)))} 次。</p></div>
          <div class="fact-card glass reveal"><span class="fact-icon">${icon('clock')}</span><span class="fact-label">最活跃星期</span><strong>${topWeekday.name}<small>${fmtInt(topWeekday.count)} 次提问</small></strong><p>${Math.round((t.weekdays[1].count + t.weekdays[2].count + t.weekdays[3].count + t.weekdays[4].count + t.weekdays[5].count) / i.questions * 100)}% 的提问发生在工作日。</p></div>
          <div class="fact-card glass reveal"><span class="fact-icon">${icon('sun')}</span><span class="fact-label">最活跃时段</span><strong>${String(t.peakHour).padStart(2, '0')}:00–${String(t.peakHour).padStart(2, '0')}:59<small>${fmtInt(t.hourly[t.peakHour].count)} 次提问</small></strong><p>你在上午打开话匣子，把一天先校准再出发。</p></div>
          <div class="fact-card glass reveal"><span class="fact-icon">${icon('moon')}</span><span class="fact-label">深夜提问</span><strong>${fmtInt(t.deepNight.count)}<small>次 · 占 ${t.deepNight.share}%</small></strong><p>23:00–04:59 的提问不算多，但每一个都发生在你还没睡的时候。</p></div>
        </div>
      </div>
      <div class="time-foot glass reveal">
        <div class="time-foot-item"><span class="micro-label">最密集的一天</span><strong>${esc(t.mostActiveDay.key.replace(/-/g, '.'))} · ${esc(t.mostActiveDay.weekday)}</strong><p>${fmtInt(t.mostActiveDay.count)} 次提问，平均每小时都有问题冒出来。</p></div>
        <div class="time-foot-item"><span class="micro-label">一天的两端</span><strong>${esc(t.earliestClock)} → ${esc(t.latestClock)}</strong><p>早晨 ${esc(t.earliestClock)} 与夜晚 ${esc(t.latestClock)} 都出现过你的消息。</p></div>
        <div class="time-foot-item"><span class="micro-label">碎片，还是深聊？</span><strong>${t.fragmentation.singleTurnShare}% 只问一次</strong><p>${100 - t.fragmentation.singleTurnShare}% 的会话会继续追问；中位会话 ${t.fragmentation.medianTurns} 轮提问。这是一种张弛有度的用法。</p></div>
      </div>
    </div>
  </section>

  <section class="chapter chapter-topics" id="topics" data-section="topics" data-spy data-index="03" data-title="话题星系">
    <div class="container">
      ${renderSectionHead('03', '你常问什么', `你的问题，<br><em>不只停在一个星系。</em>`, `按主题回看，最常停靠的地方是${topTopic}，其次是「${esc(second.name)}」。这张星图来自会话标题与开场消息的关键词评分，每个会话只落入一个主星系。`, 'topics')}
      <div class="topic-layout">
        <div class="galaxy-wrap reveal"><div class="galaxy-caption"><span class="micro-label">TOPIC GALAXY</span><span>${stats.meta.year} · ${fmtInt(i.sessions)} 场对话</span></div>${renderGalaxy(stats)}<p class="galaxy-hint">悬停或点按星体，查看对应话题。${''}</p></div>
        <div class="topic-panel glass reveal"><div class="panel-head compact"><div><span class="micro-label">话题占比</span><h3>你的主题星图</h3></div></div><div class="topic-list">${renderTopicList(stats)}</div></div>
      </div>
      <div class="insight-row">
        <div class="insight-card glass reveal"><span class="micro-label">年度坐标</span><h3>你反复回到的词</h3><div class="recurring-list">${stats.reoccurring.slice(0, 8).map((w) => `<span class="recurring-word"><b>${esc(w.word)}</b><small>${w.months} 个月</small></span>`).join('')}</div><p>它们不是“项目”，却是你今年反复回到的坐标。</p></div>
        <div class="insight-card glass reveal"><span class="micro-label">跨领域</span><h3>${stats.crossDomain.share}% 的对话横跨至少两个领域</h3><p>${stats.crossDomain.topPairs.map((p) => `<span class="pair-chip">${esc(p.topics[0])} × ${esc(p.topics[1])} <small>${p.count}</small></span>`).join('')}</p><p>当一个问题的答案不在原来的学科里，你愿意换一个领域继续找。</p></div>
      </div>
      <div class="artifacts-panel glass reveal"><div class="panel-head"><div><span class="micro-label">OUTPUT TRACES</span><h3>你们留下的“作品”</h3></div><p>不是项目验收，只是可见的交付线索。</p></div><div class="artifacts-grid">${renderArtifacts(stats)}</div><p class="artifact-note">${icon('info')}<span>导出没有项目完成状态，所以本报告不统计“完成了多少项目”。这里只按回答中的代码块/表格结构与你消息中的任务词估算，代表“生成线索”，不等于独立成品数。</span></p></div>
    </div>
  </section>

  <section class="chapter chapter-style" id="style" data-section="style" data-spy data-index="04" data-title="提问风格">
    <div class="container">
      ${renderSectionHead('04', '你怎么问', '你不是在发问，<br><em>你在给问题定向。</em>', `你有时想要一个解释，有时只要一个结论，更多时候会把问题拆成一条条可执行的指令。${fmtInt(s.questionsAll || i.questions)} 次提问里，${s.openAmongInquiry}% 的“提问”是开放探索型；其余场合，你更像在交代任务。`, 'style')}
      <div class="style-grid">
        <div class="stance-card glass reveal">
          <div class="card-heading"><span class="micro-label">提问姿态</span><h3>你把问题交给我时</h3></div>
          <div class="stance-body"><div class="donut" style="--open:${donutOpen.toFixed(1)}%;--closed:${donutClosed.toFixed(1)}%;--directive:${(100 - donutOpen - donutClosed).toFixed(1)}%" role="img" aria-label="提问姿态占比：开放探索型 ${openTotal}，封闭确认型 ${closedTotal}，任务指令型 ${directiveTotal}"><div class="donut-hole"><strong>${s.openAmongInquiry}%</strong><span>开放式<br>占真正提问</span></div></div>
            <div class="stance-legend"><div><i class="dot blue"></i><span>开放探索型</span><b>${fmtInt(openTotal)}<small>${(donutOpen).toFixed(1)}%</small></b></div><div><i class="dot coral"></i><span>封闭确认型</span><b>${fmtInt(closedTotal)}<small>${(donutClosed).toFixed(1)}%</small></b></div><div><i class="dot muted-dot"></i><span>任务指令型</span><b>${fmtInt(directiveTotal)}<small>${(100 - donutOpen - donutClosed).toFixed(1)}%</small></b></div></div></div>
        </div>
        <div class="style-facts glass reveal"><div class="panel-head compact"><div><span class="micro-label">你的提问习惯</span><h3>一串小小的数字</h3></div></div>
          <div class="style-fact-list">
            <div><span>平均提问长度</span><strong>${s.lengths.avg}<small>字</small></strong><em>中位数 ${s.lengths.median} 字</em></div>
            <div><span>追问率</span><strong>${s.followUpRate}<small>%</small></strong><em>${fmtInt(s.followUps)} 次发生在首问之后</em></div>
            <div><span>让 AI “再改一版”</span><strong>${fmtInt(s.revision.messages)}<small>次</small></strong><em>${s.revision.rate}% 的提问</em></div>
            <div><span>要求代码 / 表格 / 清单</span><strong>${fmtInt(s.formats.code)}<small> / ${fmtInt(s.formats.table)} / ${fmtInt(s.formats.list)}</small></strong><em>只按消息里的任务词估算</em></div>
          </div>
        </div>
      </div>
      <div class="style-voice glass reveal"><div class="voice-glyph">${icon('quote')}</div><div class="voice-copy"><span class="micro-label">你的年度口头禅</span><p class="voice-quote">“别用修辞，直接说。”</p><p>${fmtInt(s.style.antiRhetoricMessages)} 条消息明确反修辞、比喻或类比；${fmtInt(s.style.styleMessages)} 条消息把“直接、简洁、结论先行”写进了问题。这不是没耐心，是你知道自己要什么。</p></div><div class="voice-side"><strong>${s.style.styleRate}%</strong><span>的提问带着明确的<br>表达偏好</span></div></div>
    </div>
  </section>

  <section class="chapter chapter-keywords" id="keywords" data-section="keywords" data-spy data-index="05" data-title="关键词云">
    <div class="container">
      ${renderSectionHead('05', '你今年在问什么', '把你问过的事，<br><em>放进同一片天空。</em>', `如果只看看得见的词，你的 ${stats.meta.year} 年由 AI、Oracle、Mac、Windows、日语、XT5、缅因猫、油价和 PUBG 一起组成。下面是标题中出现最多的词，越大表示越常出现。`, 'keywords')}
      <div class="cloud-wrap glass reveal"><div class="word-cloud">${renderKeywordCloud(stats)}</div><div class="cloud-caption"><span>${icon('info')}从会话标题分词统计，已过滤“解析、对比、含义”等说明性高频词；显示前 32 个。</span></div></div>
      <div class="keyword-subgrid">
        <div class="sub-card glass reveal"><div class="panel-head compact"><div><span class="micro-label">新冒头的词</span><h3>下半年开始出现</h3></div></div><div class="new-words">${renderNewWords(stats)}</div><p>与上半年相比，这些词在下半年明显变多。它们可能是新工具、新兴趣，也可能只是某件新闻的余波。</p></div>
        <div class="sub-card glass reveal"><div class="panel-head compact"><div><span class="micro-label">口头禅</span><h3>你反复写下的句子</h3></div></div><div class="catchphrases"><div><b>“别用修辞，直接说。”</b><span>${fmtInt(s.style.antiRhetoricMessages)} 次同类表达</span></div><div><b>“为什么会这样？”</b><span>${fmtInt(s.why.messages)} 条提问带“为什么/为何”</span></div><div><b>“再改一版。”</b><span>${fmtInt(s.revision.messages)} 次重写/润色/优化请求</span></div><div><b>“直接回答就好。”</b><span>${fmtInt(s.style.directStyleMessages)} 条明确偏好</span></div></div><p>按语义信号归并，不是逐字引用；它们共同指向一种偏好：少绕弯，多给下一步。</p></div>
      </div>
    </div>
  </section>

  <section class="chapter chapter-emotion" id="emotion" data-section="emotion" data-spy data-index="06" data-title="情绪天气">
    <div class="container">
      ${renderSectionHead('06', '你在哪些时刻需要我', '有些时候，<br><em>你要的不是答案。</em>', `我们无法从文字精确知道一个人的感受，但情绪词会留下天气。${fmtInt(e.cueMessages.stress)} 条消息带着压力或焦虑，${fmtInt(e.cueMessages.positive)} 条带着开心、感谢或释然。它们都不是全部的你。`, 'emotion')}
      <div class="emotion-grid">
        <div class="emotion-chart-card glass reveal"><div class="panel-head"><div><span class="micro-label">情绪天气曲线</span><h3>每 100 次提问里的信号</h3></div><div class="chart-legend"><span><i style="background:#f5c76a"></i>开心表达</span><span><i style="background:#ff8f75"></i>压力信号</span><span><i style="background:#82c8ff"></i>求助信号</span></div></div>
          <div class="chart-scroll"><div class="chart-inner">${lineChart({ id: 'emotion', series: [{ name: '开心表达', label: '开心表达', color: '#f5c76a', values: e.monthly.map((m) => m.positiveRate), fill: true }, { name: '压力信号', label: '压力信号', color: '#ff8f75', values: e.monthly.map((m) => m.stressRate) }, { name: '求助信号', label: '求助信号', color: '#82c8ff', values: e.monthly.map((m) => m.helpRate), dash: true }], xLabels: e.monthly.map((m) => `${m.month}月`), ariaLabel: '2026 年逐月情绪表达信号折线图', unit: '%' })}</div></div>
          <div class="weather-strip">${e.monthly.map((m) => `<div class="weather-item" title="${esc(m.month)} 月 · ${esc(m.weather)}"><span>${m.month}月</span>${weatherGlyph(m.weather)}<b>${esc(m.weather)}</b></div>`).join('')}</div>
          <p class="chart-note">${icon('info')}<span>“天气”只是对情绪词比例的形象命名。它不诊断、不评判；你没有写下的感受，这份数据无从得知。</span></p>
        </div>
        <div class="emotion-side">
          <div class="emotion-highlight glass reveal"><span class="micro-label">压力信号最多的一天</span><strong>${esc(dateCN(e.stressPeakDay?.key || '2026-01-01'))}</strong><p>${e.stressPeakDay ? `${e.stressPeakDay.questions} 次提问中，${e.stressPeakDay.count} 条带有压力/焦虑词。` : '这一年没有识别到明显的压力词。'}</p><span class="small-tag">${icon('heart')}那天也许不容易</span></div>
          <div class="emotion-highlight glass reveal"><span class="micro-label">开心信号最密集的月份</span><strong>${brightest.month} 月 · ${brightest.weather}</strong><p>${brightest.positiveRate}% 的提问带有开心、感谢或释然；全年开心表达占比 ${e.rates.positive}%。</p><span class="small-tag">${icon('sun')}小确幸也有数据</span></div>
          <div class="emotion-note glass reveal"><span class="micro-label">深夜的情绪波动</span><p>23:00–04:59 共 ${fmtInt(e.lateNight.questions)} 次提问。夜深时的压力词比例是 ${e.lateNight.rate}%，与白天的 ${e.lateNight.restRate}% 几乎一样。</p><div class="note-bar"><span>深夜 ${e.lateNight.rate}%</span><span>白天 ${e.lateNight.restRate}%</span></div></div>
        </div>
      </div>
      <div class="moments-head"><span class="micro-label">陪伴时刻</span><h3>在这些时刻，你来过。</h3><p>同一场对话可能被多个关键词命中；数字是提及这些情境的会话数，不是“你只在这些时候需要我”。</p></div>
      <div class="moments-grid">${renderMoments(stats)}</div>
    </div>
  </section>

  <section class="chapter chapter-highlights" id="highlights" data-section="highlights" data-spy data-index="07" data-title="高光对话">
    <div class="container">
      ${renderSectionHead('07', '被折成书签的时刻', '有些对话，<br><em>值得被折成一页书签。</em>', `不是每一场对话都要改变什么。有些只是你刚好需要，而我刚好在。以下三个坐标，都是可以验证的“被需要”。`, 'highlights')}
      ${renderHighlight(stats, includeExcerpts)}
    </div>
  </section>

  <section class="chapter chapter-records" id="records" data-section="records" data-spy data-index="08" data-title="年度之最">
    <div class="container">
      ${renderSectionHead('08', '可以拿去分享的“最”', '一些可以拿去分享的<br><em>“年度之最”。</em>', `每一条都能追溯到时间或文本信号；每一条也都可以编辑、跳过。它们是好玩的入口，不是关于你的定论。`, 'records')}
      <div class="records-grid">${renderRecords(stats)}</div>
      <p class="edit-hint">${icon('edit')}<span>点击“编辑”可修改文案，“跳过”会让本条从页面隐藏；修改只保存在这台设备的浏览器里。</span></p>
    </div>
  </section>

  <section class="chapter chapter-growth" id="growth" data-section="growth" data-spy data-index="09" data-title="成长曲线">
    <div class="container">
      ${renderSectionHead('09', '你今年有什么变化', '你没有一路变复杂，<br><em>你只是换了提问的方向。</em>', growthLead, 'growth')}
      <div class="growth-top">
        <div class="growth-chart-card glass reveal"><div class="panel-head"><div><span class="micro-label">表达复杂度 · 月度</span><h3>${growthWord}</h3></div><div class="chart-key">指数 = 长度 40% + 多重约束 30% + 任务要求 30%</div></div><div class="chart-scroll"><div class="chart-inner">${lineChart({ id: 'growth', series: [{ name: '表达复杂度', label: '表达复杂度', color: '#8f9dff', values: g.monthlyComplexity.map((m) => m.complexity), fill: true, showDots: true }], xLabels: g.monthlyComplexity.map((m) => `${m.month}月`), showValues: true, ariaLabel: '年度逐月表达复杂度指数折线图', unit: '' })}</div></div><p class="chart-note">${icon('info')}<span>这是表达方式的变化，不是智力或能力曲线；绝对数值只在本报告的规则下有意义。</span></p></div>
        <div class="growth-side">
          <div class="delta-card glass reveal"><span class="micro-label">从上半年到下半年</span><div class="delta-row"><span>平均提问长度</span><b>${g.h1.avgLength} → ${g.h2.avgLength}<small>字</small></b><em class="${g.lengthDelta <= 0 ? 'down' : 'up'}">${g.lengthDelta <= 0 ? '更短' : '更长'} ${Math.abs(g.lengthDelta)}</em></div><div class="delta-row"><span>多重约束占比</span><b>${g.h1.multiConstraint}% → ${g.h2.multiConstraint}%</b><em class="${g.multiConstraintDelta <= 0 ? 'down' : 'up'}">${g.multiConstraintDelta <= 0 ? '更轻' : '更重'} ${Math.abs(g.multiConstraintDelta)}pt</em></div><div class="delta-row"><span>原样重复的提问</span><b>${g.h1.repeat.value}% → ${g.h2.repeat.value}%</b><em class="${g.repeatDelta <= 0 ? 'down' : 'up'}">${g.repeatDelta <= 0 ? '更少' : '更多'} ${Math.abs(g.repeatDelta)}pt</em></div></div>
          <div class="growth-summary glass reveal"><span class="micro-label">如果要用一句话说</span><p>${migrationLine}${g.repeatDelta > 0.5 ? ' 你也更常问一些已经问过的事——也许是确认，也许是当时没有记牢。' : ''}</p></div>
        </div>
      </div>
      <div class="slope-card glass reveal"><div class="panel-head"><div><span class="micro-label">话题占比的变化</span><h3>你的问题，下半年去了哪里</h3></div><p>每一条线是一个话题；线越粗，变化越大。</p></div><div class="chart-scroll"><div class="chart-inner slope-inner">${renderSlope(stats)}</div></div></div>
      <div class="growth-bottom glass reveal"><div class="growth-quarters">${g.quarterly.map((q) => `<div><span>Q${q.quarter}</span><strong>${q.complexity}</strong><small>${fmtInt(q.questions)} 次提问</small></div>`).join('')}</div><p>${icon('info')}<span>导出里没有“项目是否完成”的记录，所以本报告不判断你完成了多少项目。能看见的是：下半年你问得更多，表达更短、约束更轻；话题占比上升最多的是「${esc(g.topicMigration[0]?.name || '未知')}」。</span></p></div>
    </div>
  </section>

  <section class="chapter chapter-persona" id="persona" data-section="persona" data-spy data-index="10" data-title="AI 眼中的你">
    <div class="container">
      ${renderSectionHead('10', '如果用一个词记住你', `如果用一个词，<br><em>记住 ${stats.meta.year} 的你。</em>`, `AI 眼中的你，不是由一次回答决定的。它藏在你的追问方式、你要求“再改一版”的耐心、你反复回到的话题里。下面这几个词，是这一年最清晰的回声。`, 'persona')}
      ${personaSection(stats)}
    </div>
  </section>

  <section class="chapter chapter-outro" id="next" data-section="next" data-spy data-index="—" data-title="明年见">
    <div class="container">
      <header class="chapter-head reveal"><div class="chapter-meta"><span class="chapter-num">—</span><span class="chapter-rule"></span><span class="chapter-kicker">明年见</span></div><h2 id="next-title">今年的问题，<br><em>先问到这里。</em></h2><p class="lead">明年的，我还在。愿你继续带着问题来，也带着自己的判断离开。</p></header>
      <div class="next-grid">
        <div class="newyear-card reveal"><div class="newyear-top"><span>2027</span><span>新年签</span></div><div class="newyear-line"></div><p class="newyear-text">${esc(stats.persona.newYearLine)}</p><div class="newyear-foot"><span>给 ${esc(stats.persona.headline)} 的你</span><span>${stats.meta.year} → 2027</span></div></div>
        <div class="continue-card glass reveal"><div class="panel-head"><div><span class="micro-label">给明年的三个续问</span><h3>不必完成，只要继续</h3></div></div><p class="continue-intro">不替你判定“未完成”。导出没有待办和结项状态，这里只根据你今年最后 90 天还在追问的方向，留下三个可以重新打开的问题。</p><ol class="suggest-list">${renderSuggestions(stats)}</ol></div>
      </div>
      <div class="outro-actions"><button type="button" class="btn btn-primary" data-open-share>${icon('share')}<span>把这一年做成卡片</span></button><button type="button" class="btn btn-outline" data-open-privacy>${icon('shield')}<span>隐私与控制</span></button></div>
      ${renderMethods(stats)}
      <footer class="site-footer"><div class="footer-brand"><span class="brand-mark">${icon('spark')}</span><span>DeepSeek 年度报告 · ${stats.meta.year}</span></div><p>由本地导出生成 · 文件不发起网络请求 · 原始数据未被修改</p><p>生成于 ${esc(stats.meta.generatedAt.slice(0, 10))} · 版本 ${esc(stats.meta.version)}</p></footer>
    </div>
  </section>
</main>
<div class="tool-tip" id="toolTip" role="status" aria-live="polite"></div>

<dialog class="modal" id="privacyDialog" aria-labelledby="privacyTitle">
  <div class="modal-panel">
    <header class="modal-head"><div><span class="micro-label">PRIVACY & CONTROL</span><h3 id="privacyTitle">隐私与控制</h3></div><button type="button" class="icon-btn" data-close-dialog aria-label="关闭">${icon('close')}</button></header>
    <div class="modal-body">
      <div class="privacy-banner"><div class="privacy-banner-icon">${icon('shield')}</div><div><strong>这是一份离线文件。</strong><p>报告生成后不连接网络，不需要登录；所有数字来自你的本地导出。把 HTML 发给别人，对方也能看到文件内包含的内容，所以对外分享请优先使用脱敏分享卡，或用 <code>--no-excerpts</code> 重新生成不含原文的版本。</p></div></div>
      <section class="setting-block"><h4>显示偏好</h4><label class="switch-row"><span><strong>显示原文摘录</strong><small>${includeExcerpts ? '默认仅遮罩显示；开启后才可阅读高光卡片里的原文摘录。' : '此版本在生成时已不包含原文摘录。'}</small></span><input type="checkbox" data-setting-excerpts ${includeExcerpts ? '' : 'disabled'}><i class="switch" aria-hidden="true"></i></label><p class="tiny-note">${includeExcerpts ? '注意：遮罩只是视觉隐藏，短摘录仍在 HTML 源码里；若要给他人发送，请用脱敏分享卡或重新生成 --no-excerpts 版本。' : '很好，这个文件里没有对话原文。'}</p></section>
      <section class="setting-block"><h4>分享卡署名</h4><label class="field-label" for="aliasInput">显示在分享卡底部的匿名署名</label><input id="aliasInput" class="text-input" maxlength="24" autocomplete="off" value="${esc(stats.share.aliasDefault)}"><p class="tiny-note">不要填真实姓名。分享卡不会包含会话标题、原文、精确日期、账号或任何身份字段。</p></section>
      <section class="setting-block"><h4>可关闭统计</h4><p class="tiny-note">取消勾选后，对应章节会从本页隐藏，对应分享卡也会停用。本设置只保存在本机浏览器。</p><div class="section-toggles">${[['identity','年度身份卡'],['timemap','时间地图'],['topics','话题星系'],['style','提问风格'],['keywords','关键词云'],['emotion','情绪天气'],['highlights','高光对话'],['records','年度之最'],['growth','成长曲线'],['persona','AI 眼中的你']].map(([id, label]) => `<label class="check-row"><input type="checkbox" data-section-toggle="${id}" checked><span>${label}</span></label>`).join('')}</div></section>
      <section class="setting-block"><h4>编辑、跳过与删除</h4><p>“年度之最”的编辑与跳过保存在本机浏览器；点击下方按钮会清除它们，并恢复所有章节显示与默认遮罩。</p><p>要从统计里删除整条会话，需要在本地重新生成报告：在命令后追加 <code>--exclude &lt;会话ID&gt;</code> 或 <code>--exclude-file 文件名.txt</code>（每行一个 ID）。本 HTML 不会修改或删除你的原始导出文件。</p><button type="button" class="btn btn-outline small" id="resetLocal">${icon('reset')}<span>重置本报告的本地设置</span></button></section>
    </div>
  </div>
</dialog>

<dialog class="modal" id="shareDialog" aria-labelledby="shareTitle">
  <div class="modal-panel share-panel">
    <header class="modal-head"><div><span class="micro-label">SHARE CARDS · 1080 × 1440</span><h3 id="shareTitle">做成一张分享卡</h3></div><button type="button" class="icon-btn" data-close-dialog aria-label="关闭">${icon('close')}</button></header>
    <div class="share-layout">
      <div class="share-preview-wrap"><div class="share-preview-frame"><canvas id="shareCanvas" width="1080" height="1440" role="img" aria-label="分享卡片预览"></canvas></div><p class="tiny-note">预览按比例缩小；下载为 1080 × 1440 高清 PNG。</p></div>
      <div class="share-controls">
        <div class="share-tabs" role="tablist" aria-label="分享卡片类型">
          <button type="button" class="share-tab is-active" data-share-mode="keywords" role="tab" aria-selected="true">年度关键词</button>
          <button type="button" class="share-tab" data-share-mode="highlight" role="tab" aria-selected="false">高光对话</button>
          <button type="button" class="share-tab" data-share-mode="timemap" role="tab" aria-selected="false">时间地图</button>
          <button type="button" class="share-tab" data-share-mode="persona" role="tab" aria-selected="false">AI 印象</button>
        </div>
        <div class="share-copy" id="shareCopy"></div>
        <div class="share-actions"><button type="button" class="btn btn-primary" id="downloadCard">${icon('download')}<span>下载 PNG</span></button><button type="button" class="btn btn-outline" id="copyCardText">${icon('copy')}<span>复制文案</span></button></div>
        <p class="share-safety">${icon('shield')}<span>默认脱敏：卡片不包含会话标题、原文、精确日期、账号或你的名字。</span></p>
        <div class="share-note"><strong>这张卡上有什么？</strong><p>关键词：${stats.persona.keywords.map((k) => esc(k.name)).join('、')}。高光：最长的一场对话，${stats.highlights.longestSession.userTurns} 次提问。时间：${i.activeDays} 个在场日与逐月节奏。印象：五项行为信号得分。</p></div>
      </div>
    </div>
  </div>
</dialog>

<div class="toast" id="toast" role="status" aria-live="polite"></div>`;

  if (!options.assets) throw new Error('renderDocument 需要 assets（由 Node 入口或离线工具注入）');
  const { template, css, js } = options.assets;
  const embed = {
    meta: { year: stats.meta.year, reportId: stats.meta.reportId, generatedAt: stats.meta.generatedAt },
    share: stats.share,
    hasExcerpts: includeExcerpts,
    sectionLabels: [['identity', '年度身份卡'], ['timemap', '时间地图'], ['topics', '话题星系'], ['style', '提问风格'], ['keywords', '关键词云'], ['emotion', '情绪天气'], ['highlights', '高光对话'], ['records', '年度之最'], ['growth', '成长曲线'], ['persona', 'AI 眼中的你'], ['next', '明年见']],
    shareSections: { keywords: 'keywords', highlight: 'highlights', timemap: 'timemap', persona: 'persona' },
  };
  const dataJson = JSON.stringify(embed).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
  return template
    .replace('{{TITLE}}', () => `DeepSeek ${stats.meta.year} 年度报告`)
    .replace('{{CSS}}', () => css)
    .replace('{{BODY}}', () => body)
    .replace('{{DATA}}', () => dataJson)
    .replace('{{JS}}', () => js);
}

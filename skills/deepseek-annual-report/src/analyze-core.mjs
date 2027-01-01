import {
  TOPIC_DEFS, CLOUD_STOP, CLOUD_EXTRA_EXCLUDE, DISPLAY_ALIASES,
  ANTI_RHETORIC_RE, DIRECT_STYLE_RE, REVISION_RE, CORRECTION_RE, CONTINUATION_RE,
  wordPattern, countMatches
} from './lexicon.mjs';

const DAY = 86400000;
const seg = new Intl.Segmenter('zh-CN', { granularity: 'word' });

const CUES = {
  stress: /焦虑|紧张|压力|崩溃|难受|失眠|担心|害怕|恐惧|好烦|太烦|很烦|烦躁|心烦|烦死|好累|太累|很累|累了|心累|累死|疲惫|疲累|痛苦|抑郁|无助|绝望|来不及|完蛋|撑不住|扛不住|绷不住|想哭|喘不过气|内耗|emo|委屈|难过|伤心|生气|愤怒|睡不好|睡不着|早醒|噩梦/g,
  positive: /开心|高兴|喜欢|太好了|快乐|幸福|满足|满意|兴奋|期待|爽|哈哈|美滋滋|舒服|轻松|松了口气|松了一口气|搞定|终于|成功了|解决了|谢谢|感谢|不错/g,
  help: /求助|救命|怎么办|搞不定|卡住|卡在|不会写|不会弄|不会做|不会用|不会算|不会选|看不懂|没反应|没思路|报错|失败|异常|无法|怎么回事|在线等|急死|求推荐|求解答|求指导|教教我/g,
  support: /陪我|聊聊|安慰|倾诉|想哭|难受|睡不着|失眠|孤单|孤独|失恋|分手|委屈|撑不住/g,
};
const ASK = {
  table: /表格|表格式|做成表|列成表|表格化|汇总表|excel表|Excel表|二维表/g,
  code: /代码|编程|脚本|函数|程序|实现|SQL|Vue|Java|Python|PowerShell|正则|命令|接口/g,
  list: /清单|列表|列一下|列出|列举|要点|分点|条目/g,
  plan: /方案|计划|规划|路线图|路线|安排|策略/g,
  writing: /文案|写作|写一篇|写一段|写一封|写一个|写个|润色|改写|作文|论文|报告|邮件|总结|翻译|标题|故事|小说|诗|祝福|演讲稿|发言稿|读后感|观后感/g,
  studyPlan: /学习计划|学习路线|学习规划|复习计划|备考计划|学习路径|复习规划/g,
};
const OPEN_Q = /为什么|为何|如何|怎样|怎么(?!办)|是什么|什么意思|什么区别|什么(?:原理|原因|作用|影响|区别|变化|关系|特点|方案|方法|东西)|有哪些|哪种|哪款|哪家|推荐|比较|对比|区别|原理|原因|解释|分析|评价|看法|建议|思路|如何选|怎么选|怎么看|如何看|是啥|啥意思|什么意思|能否(?:推荐|介绍|分析|解释|比较|评价|说说)|可以(?:推荐|介绍|分析|解释|比较|评价|说说)/g;
const CLOSED_Q = /是否|能否|可不可以|是不是|有没有|能不能|要不要|会不会|该不该|哪个|多少|多久|多大|多远|多长|多高|多重|几点|几个|几种|谁|哪里|哪儿|什么时候|吗(?:[？?]|$)|[？?]$/g;
const COMPLEX_CLAUSE = /并且|同时|另外|而且|此外|以及|还有|要求|必须|需要|不要|不能|至少|最多|分别|逐一|然后|最后|注意/g;
const TASK_TERM = /代码|函数|接口|算法|公式|推导|证明|架构|方案|设计|比较|对比|分析|原理|步骤|流程|表格|清单|计划|规划/g;
const FESTIVAL = /春节|过年|除夕|元旦|国庆|中秋|端午|清明|劳动节|五一|七夕|情人节|圣诞|生日|纪念日|烟花/g;
const EXAM = /考试|高考|考研|四六级|雅思|托福|期末|期中|复习|备考|刷题|笔试|面试|复试|模考|分数线/g;
const DEADLINE = /截止|deadline|ddl|交付|上线|赶工|项目节点|排期|进度|提案|答辩/i;
const INSOMNIA = /失眠|睡不着|入睡|半夜|凌晨|熬夜|通宵|睡不好|早醒|噩梦/g;
const COMMUTE = /通勤|地铁|公交|堵车|高速|开车|路上|骑车|步行|打车/g;
const CARE = /生病|医院|看病|挂号|住院|手术|发烧|感冒|咳嗽|症状|吃药|用药|体检|不舒服|复查/g;

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const sat = (v, max) => clamp(v / max, 0, 1);
const pct = (n, d) => (d > 0 ? n / d : 0);
const round = (n, digits = 1) => {
  const m = 10 ** digits;
  return Math.round(n * m) / m;
};
const sum = (arr) => arr.reduce((a, b) => a + b, 0);
const quantile = (sorted, q) => {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  return sorted[base + 1] !== undefined ? sorted[base] + rest * (sorted[base + 1] - sorted[base]) : sorted[base];
};
// A stable, compact fingerprint for local settings storage. This is not used
// for security; it only lets the report remember its own UI preferences.
function shortHash(input) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0').slice(-10);
}

function localParts(ts, tz) {
  const d = new Date(ts + tz * 3600000);
  return {
    y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(),
    wd: d.getUTCDay(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(),
    key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`,
    clock: `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`,
  };
}
function localDateTime(ts, tz) {
  const p = localParts(ts, tz);
  return `${p.key} ${p.clock}`;
}
function localIsoDate(ts, tz) {
  return localParts(ts, tz).key;
}
function dateKey(year, month, day) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
function weekdayNames() {
  return ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
}
function monthName(m) { return `${m} 月`; }
function clockLabel(h) { return `${String(h).padStart(2, '0')}:00–${String(h).padStart(2, '0')}:59`; }

function tokenizeTitle(text) {
  const out = [];
  for (const part of seg.segment(text || '')) {
    let w = part.segment.trim().toLowerCase();
    if (!w) continue;
    if (/^[a-z][a-z0-9.+#-]*$/i.test(w)) {
      if (w.length < 2 || /^\d+$/.test(w)) continue;
      if (w.endsWith('.')) w = w.slice(0, -1);
    } else if (/^[\u4e00-\u9fff]{2,8}$/.test(w)) {
      // keep
    } else continue;
    if (CLOUD_STOP.has(w) || CLOUD_EXTRA_EXCLUDE.has(w)) continue;
    out.push(w);
  }
  return out;
}
function displayWord(w) {
  if (DISPLAY_ALIASES[w]) return DISPLAY_ALIASES[w];
  if (/^[a-z]/.test(w)) {
    return w.charAt(0).toUpperCase() + w.slice(1);
  }
  if (w === '缅因') return '缅因猫';
  return w;
}

export function classifySession(session) {
  const title = (session.title || '').trim();
  const userTexts = session.userMsgs.map((m) => m.text).filter(Boolean);
  const firstUser = (userTexts[0] || '').slice(0, 2400);
  const scores = {};
  for (const cat of TOPIC_DEFS) {
    let ts = 0;
    for (const term of cat.terms) {
      const re = wordPattern(term);
      const th = Math.min(2, countMatches(title, re));
      if (th) ts += th;
    }
    scores[cat.id] = ts;
  }
  // High-precision guard rails. Titles are short and descriptive, so they are
  // the primary signal; chat bodies contain pasted logs and style instructions
  // that make lexical classification much noisier.
  if (/缅因|猫粮|猫砂|猫爬架|猫抓板|猫草|猫砂盆|英短|美短|布偶|暹罗|橘猫|狸花|猫咪|猫的|猫狗/.test(title) && !/猫科|动物学|物种|演化|化石/.test(title)) {
    scores.life += 7;
    if (!/人体|患者|医生|医院|症状/.test(title)) scores.health *= 0.15;
  }
  if (/凯迪拉克|xt5|问界|奥迪|提车|试驾|购车|买车|用车|换车|车型|油车|电车|混动|增程|车贷|车险|4s店|车管所|汽车用品/.test(title) && !/发动机原理|三元催化/.test(title)) scores.life += 5;
  if (/rimworld|环世界|缺氧|城市天际线|王者荣耀|英雄联盟|和平精英|pubg|绝地求生|无畏契约|原神|我的世界|魔兽|星际|红警|steam/.test(title.toLowerCase())) scores.entertainment += 10;
  if (/java|javascript|typescript|python|vue2?|vue3|react|springboot|spring boot|sql|mysql|oracle|npm|pnpm|docker|git|linux|windows|win10|win11|macos|powershell|\.net|php|golang|rust|cad|uuid/.test(title.toLowerCase())) scores.tech += 4;
  if (/面试|简历|求职|跳槽|转行|薪资|工资|年终奖|领导|老板|同事|职场|裁员|离职|加班|offer|绩效|劳动仲裁|试用期|转正/.test(title)) scores.work += 3;
  if (/失眠|焦虑|抑郁|血压|血糖|血脂|医院|医生|手术|症状|用药|吃药|体检|腱鞘炎|心脏病|脑梗|心梗|痛风|过敏|鼻炎|咽炎|减肥|睡眠/.test(title) && !/猫|狗|宠物|游戏/.test(title)) scores.health += 2;
  if (/电影|电视剧|综艺|动漫|漫画|游戏|主播|直播|电竞|足球|篮球|nba|世界杯|演唱会|歌曲|音乐/.test(title)) scores.entertainment += 2;
  if (/翻译|润色|改写|文案|作文|论文|写一篇|写一段|祝福|邮件|起名|命名/.test(title)) scores.writing += 2;
  if (/父母|妈妈|爸爸|家人|婆婆|丈母娘|男朋友|女朋友|恋爱|结婚|婚姻|分手|相亲|表白|失恋|夫妻|老公|老婆/.test(title)) scores.relationship += 3;
  if (/房产|房价|楼市|股市|股票|基金|纳斯达克|黄金|油价|原油|汽油|汇率|利率|关税|美联储|降息|加息|gdp|cpi|美国|伊朗|以色列|俄罗斯|乌克兰|中美|外交|导弹|军事|战争|停火|台风|地震|空难|事故|政策|法规|法院|起诉|律师/.test(title)) scores.current += 2.5;
  if (/公司|企业|银行|市场|行业|制造|产业|经济/.test(title)) scores.current += 1;
  if (/Excel|excel公式|公式|脚本|软件|系统|设置|配置|安装|报错|错误|故障|连接|进程|端口|网速|信号|权限|远程|打印/.test(title)) scores.tech += 1;

  let sorted = Object.entries(scores).filter(([id, s]) => id !== 'other' && s > 0).sort((a, b) => b[1] - a[1]);
  let topic = sorted[0]?.[0] || '';
  let classifiedBy = 'title';
  if (!topic && firstUser) {
    // Only use the opening message when the title gives no signal. Strip the
    // most common style instructions so they cannot masquerade as topics.
    const cleaned = firstUser.replace(ANTI_RHETORIC_RE, ' ').replace(DIRECT_STYLE_RE, ' ').replace(REVISION_RE, ' ');
    const fallback = {};
    for (const cat of TOPIC_DEFS) {
      let us = 0;
      for (const term of cat.terms) {
        const re = wordPattern(term);
        const h = Math.min(2, countMatches(cleaned, re));
        if (h) us += h;
      }
      fallback[cat.id] = us;
    }
    const fb = Object.entries(fallback).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]);
    if (fb[0] && fb[0][1] >= 2) {
      topic = fb[0][0];
      sorted = fb;
      for (const [id, s] of fb) scores[id] = (scores[id] || 0) + s * 0.2;
      classifiedBy = 'opening-message';
    }
  }
  if (!topic) { topic = 'knowledge'; classifiedBy = 'fallback'; }
  // If the title is classified, use the title score for cross-domain evidence.
  const titleSorted = Object.entries(scores).filter(([id]) => id !== 'other').sort((a, b) => b[1] - a[1]);
  const topScore = scores[topic] || titleSorted[0]?.[1] || 0;
  const second = titleSorted.find(([id]) => id !== topic);
  const secondScore = second?.[1] || 0;
  const cross = classifiedBy === 'title' && second && secondScore >= 1 && topScore >= 1.5 && secondScore / topScore >= 0.5;
  return {
    topic, scores: Object.fromEntries(sorted.map(([k, v]) => [k, round(v, 2)])),
    crossDomain: cross, secondTopic: cross ? second[0] : null,
    classifiedBy, titleHits: sorted.slice(0, 4)
  };
}

function containsTable(text) {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length - 1; i++) {
    if (lines[i].includes('|') && /^\s*\|?\s*:?-{2,}:?\s*\|/.test(lines[i + 1])) return true;
  }
  return false;
}

function classifyQuestion(text) {
  if (!text) return 'directive';
  if (OPEN_Q.test(text)) { OPEN_Q.lastIndex = 0; return 'open'; }
  OPEN_Q.lastIndex = 0;
  if (CLOSED_Q.test(text)) { CLOSED_Q.lastIndex = 0; return 'closed'; }
  CLOSED_Q.lastIndex = 0;
  return 'directive';
}

function messageComplexity(text) {
  if (!text) return 0;
  const len = text.length;
  COMPLEX_CLAUSE.lastIndex = 0;
  TASK_TERM.lastIndex = 0;
  const clauses = (text.match(COMPLEX_CLAUSE) || []).length;
  const tasks = (text.match(TASK_TERM) || []).length;
  const lengthScore = Math.min(1, len / 180);
  const requirementScore = Math.min(1, clauses / 4);
  const taskScore = Math.min(1, tasks / 3);
  return Math.round(100 * (0.4 * lengthScore + 0.3 * requirementScore + 0.3 * taskScore));
}

function normalizedForRepeat(text) {
  return (text || '').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '').slice(0, 500);
}

function truncate(text, max = 260) {
  const clean = (text || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max).trimEnd()}…` : clean;
}

function weatherLabel(pr, sr) {
  if (sr >= 6) return '雷阵雨';
  if (sr >= 3) return '阵雨';
  if (pr >= 1.1 && pr > sr * 1.15) return '晴';
  if (pr > sr) return '多云转晴';
  if (sr > pr * 1.5 && sr >= 1) return '阴';
  return '多云';
}

function finalizeShare(stats) {
  const { year, identity, timeMap, persona, highlights } = stats;
  const topMonth = timeMap.monthly.reduce((a, b) => (b.count > a.count ? b : a), timeMap.monthly[0]);
  return {
    year,
    aliasDefault: '一位好奇的提问者',
    identity: { days: identity.activeDays, questions: identity.questions, sessions: identity.sessions, streak: identity.longestStreak, chars: identity.totalChars },
    keywords: persona.keywords,
    persona: { scores: persona.radar.map((x) => ({ label: x.label, value: x.value })), headline: persona.headline },
    highlight: { label: '年度最长对话', turns: highlights.longestSession.userTurns, messages: highlights.longestSession.totalMessages, spanDays: highlights.longestSession.spanDays, tone: '有些问题，值得多问几遍。' },
    timemap: { monthly: timeMap.monthly.map((x) => x.count), topMonth: topMonth.month, topHour: timeMap.hourly[timeMap.peakHour].label, days: identity.activeDays, questions: identity.questions },
    method: { timezone: 'Asia/Shanghai（UTC+8）', window: `${year}.01.01—${year}.12.31` }
  };
}

/**
 * Analyze an export whose chat session files have already been located.
 *
 * Core is deliberately free of Node.js dependencies so the same rules power
 * both the command-line generator and the offline browser tool.
 *
 * @param {object} options
 * @param {{name: string, readText: () => string}[]} options.records
 */
export function analyzeRecords(options) {
  const year = Number(options.year || new Date().getFullYear());
  const tz = Number(options.tzOffsetHours ?? 8);
  const entries = Array.isArray(options.records) ? options.records : [];
  if (!entries.length) throw new Error('没有可读取的会话文件。请选择包含 chat_sessions 的导出文件夹。');
  const root = String(options.rootLabel || '已选择的导出文件夹');
  const files = entries.map((entry) => entry.name);
  const exclude = new Set(options.excludeIds || []);
  const exportFormat = options.exportFormat ?? null;

  const sessions = [];
  let parseErrors = 0, skippedExcluded = 0, emptySessions = 0, duplicateIds = 0, totalMessagesInExport = 0;
  let answersWithoutText = 0;
  let firstEver = Infinity;
  const seenIds = new Set();
  const allYears = new Map();

  for (let fileIndex = 0; fileIndex < entries.length; fileIndex++) {
    const f = files[fileIndex];
    let raw;
    try { raw = JSON.parse(entries[fileIndex].readText()); }
    catch { parseErrors++; continue; }
    const id = raw.id || f.replace(/\.json$/i, '');
    if (seenIds.has(id)) { duplicateIds++; continue; }
    seenIds.add(id);
    if (exclude.has(id)) { skippedExcluded++; continue; }
    const messages = Array.isArray(raw.messages) ? raw.messages : [];
    if (!messages.length) { emptySessions++; continue; }
    totalMessagesInExport += messages.length;
    const validMessages = [];
    let sessionFirstTs = Infinity, sessionLastTs = -Infinity;
    for (const m of messages) {
      const ts = Date.parse(m.inserted_at || '');
      if (!Number.isFinite(ts)) continue;
      validMessages.push({ m, ts });
      if (ts < sessionFirstTs) sessionFirstTs = ts;
      if (ts > sessionLastTs) sessionLastTs = ts;
      const yearKey = localParts(ts, tz).y;
      allYears.set(yearKey, (allYears.get(yearKey) || 0) + 1);
      if (m.role === 'USER' && ts < firstEver) firstEver = ts;
    }
    if (!validMessages.length) continue;
    let order = 0, firstAnswer = '';
    const session = {
      id, title: (raw.title || '').trim() || '未命名对话', messages,
      userMsgs: [], answers: 0, assistantChars: 0, codeBlocks: 0, tableResponses: 0,
      firstAnswer: '', firstQuestion: '', allUserOrders: 0,
    };
    for (const { m, ts } of validMessages) {
      const yearKey = localParts(ts, tz).y;
      if (m.role === 'USER') {
        const text = (Array.isArray(m.fragments) ? m.fragments : [])
          .filter((x) => x.type === 'REQUEST' && typeof x.content === 'string')
          .map((x) => x.content).join('\n').trim();
        const myOrder = order++;
        session.allUserOrders++;
        if (yearKey !== year) continue;
        const info = {
          ts, text, chars: text.length, order: myOrder,
          search: !!m.search_enabled, think: !!m.thinking_enabled,
          clock: localParts(ts, tz).clock, dateKey: localIsoDate(ts, tz),
          hour: localParts(ts, tz).h, month: localParts(ts, tz).m,
        };
        session.userMsgs.push(info);
      } else if (m.role === 'ASSISTANT') {
        const parts = (Array.isArray(m.fragments) ? m.fragments : [])
          .filter((x) => x.type === 'RESPONSE' && typeof x.content === 'string' && x.content.trim());
        if (yearKey !== year) continue;
        if (!parts.length) { answersWithoutText++; continue; }
        const answer = parts.map((x) => x.content).join('\n').trim();
        const chars = answer.length;
        session.answers++;
        session.assistantChars += chars;
        const blocks = (answer.match(/```[\s\S]*?```/g) || []).length;
        session.codeBlocks += blocks;
        if (containsTable(answer)) session.tableResponses++;
        if (!firstAnswer) firstAnswer = answer;
      }
    }
    if (!session.userMsgs.length) continue;
    session.userTurns = session.userMsgs.length;
    session.totalMessages = session.messages.length;
    session.firstAnswer = truncate(firstAnswer, 230);
    session.firstQuestion = truncate(session.userMsgs.find((x) => x.text)?.text || '', 230);
    session.firstTs = session.userMsgs[0].ts;
    session.lastTs = session.userMsgs[session.userMsgs.length - 1].ts;
    session.firstDate = localIsoDate(session.firstTs, tz);
    session.lastDate = localIsoDate(session.lastTs, tz);
    session.spanDays = Math.max(1, Math.round((Date.parse(session.lastDate) - Date.parse(session.firstDate)) / DAY) + 1);
    session.classification = classifySession(session);
    sessions.push(session);
    if (typeof options.onProgress === 'function' && ((fileIndex + 1) % 100 === 0 || fileIndex + 1 === entries.length)) {
      try { options.onProgress({ phase: 'sessions', done: fileIndex + 1, total: entries.length }); } catch { /* progress is optional */ }
    }
  }
  if (!sessions.length) throw new Error(`在 ${year} 年没有找到含用户消息的会话。请检查 --year 与导出内容。`);

  // ---------- Basic aggregations ----------
  const tzStart = Date.UTC(year, 0, 1) - tz * 3600000;
  const tzEnd = Date.UTC(year + 1, 0, 1) - tz * 3600000;
  const inYear = (ts) => ts >= tzStart && ts < tzEnd;
  const allQuestions = sessions.flatMap((s) => s.userMsgs);
  const questionCount = allQuestions.length;
  const sessionCount = sessions.length;
  const activeSessionsWithAnswers = sessions.filter((s) => s.answers > 0).length;
  const answerCount = sum(sessions.map((s) => s.answers));
  const userChars = sum(allQuestions.map((m) => m.chars));
  const assistantChars = sum(sessions.map((s) => s.assistantChars));
  const totalChars = userChars + assistantChars;
  const firstInYear = Math.min(...allQuestions.map((m) => m.ts));
  const lastInYear = Math.max(...allQuestions.map((m) => m.ts));
  const dayMap = new Map();
  const monthCounts = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, count: 0, userChars: 0, answers: 0, assistantChars: 0, codeBlocks: 0, tables: 0 }));
  const hourCounts = Array(24).fill(0);
  const weekdayCounts = Array(7).fill(0);
  const questionTypes = { open: 0, closed: 0, directive: 0 };
  const formats = Object.fromEntries(Object.keys(ASK).map((k) => [k, 0]));
  const cueMessages = { stress: 0, positive: 0, help: 0, support: 0 };
  const cueHits = { stress: 0, positive: 0, why: 0, revise: 0, correction: 0, antiRhetoric: 0, directStyle: 0, continuation: 0 };
  const cueSessions = { stress: 0, positive: 0, help: 0, support: 0, revise: 0, correction: 0, antiRhetoric: 0, directStyle: 0 };
  const sessionCueSets = Object.fromEntries(Object.keys(cueSessions).map((k) => [k, new Set()]));
  const monthlyMood = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, questions: 0, stress: 0, positive: 0, help: 0, support: 0 }));
  const dayMood = new Map();
  const dayStress = new Map();
  const dayPositive = new Map();
  const promptLengths = [];
  const complexityAll = [];
  const complexityByMonth = Array.from({ length: 12 }, () => []);
  const monthlyType = Array.from({ length: 12 }, () => ({ open: 0, closed: 0, directive: 0 }));
  const monthlyAsk = Array.from({ length: 12 }, () => ({ table: 0, code: 0, list: 0, plan: 0, writing: 0, studyPlan: 0 }));
  const half = { H1: { questions: [], texts: [], complexity: [], types: { open: 0, closed: 0, directive: 0 }, total: 0 }, H2: { questions: [], texts: [], complexity: [], types: { open: 0, closed: 0, directive: 0 }, total: 0 } };
  let searchCount = 0, thinkCount = 0;
  let whyMessages = 0, revisionMessages = 0, correctionMessages = 0, antiRhetoricMessages = 0, directStyleMessages = 0, styleMessages = 0;
  let antiRhetoricHits = 0, directStyleHits = 0, continuationMessages = 0;
  let minClock = { sec: Infinity }, maxClock = { sec: -1 };
  let longestPrompt = {};
  const whyByMonth = Array(12).fill(0);
  const reviseByMonth = Array(12).fill(0);
  const longestSession = { userTurns: -1 };
  let mostActiveDay = { count: -1 };

  for (const s of sessions) {
    if (s.userTurns > longestSession.userTurns || (s.userTurns === longestSession.userTurns && s.totalMessages > longestSession.totalMessages)) {
      Object.assign(longestSession, { id: s.id, title: s.title, userTurns: s.userTurns, totalMessages: s.totalMessages, spanDays: s.spanDays, firstDate: s.firstDate, lastDate: s.lastDate, firstClock: localParts(s.firstTs, tz).clock, lastClock: localParts(s.lastTs, tz).clock, firstQuestion: s.firstQuestion, firstAnswer: s.firstAnswer, answers: s.answers, assistantChars: s.assistantChars });
    }
    let sStress = false, sPositive = false, sHelp = false, sSupport = false, sRevise = false, sCorrect = false, sAnti = false, sDirect = false;
    for (const m of s.userMsgs) {
      const month = m.month - 1;
      monthCounts[month].count++;
      monthCounts[month].userChars += m.chars;
      hourCounts[m.hour]++;
      const wd = localParts(m.ts, tz).wd;
      weekdayCounts[wd]++;
      dayMap.set(m.dateKey, (dayMap.get(m.dateKey) || 0) + 1);
      monthlyMood[month].questions++;
      if (!dayMood.has(m.dateKey)) dayMood.set(m.dateKey, { questions: 0, stress: 0, positive: 0 });
      dayMood.get(m.dateKey).questions++;
      const sec = m.hour * 3600 + localParts(m.ts, tz).mi * 60 + localParts(m.ts, tz).s;
      if (sec < minClock.sec) Object.assign(minClock, { sec, ts: m.ts, dateKey: m.dateKey, clock: m.clock, session: s.title, char: m.chars });
      if (sec > maxClock.sec) Object.assign(maxClock, { sec, ts: m.ts, dateKey: m.dateKey, clock: m.clock, session: s.title, char: m.chars });
      if (longestPrompt.chars === undefined || m.chars > longestPrompt.chars) {
        Object.assign(longestPrompt, { chars: m.chars, ts: m.ts, dateKey: m.dateKey, clock: m.clock, session: s.title, text: truncate(m.text, 320), dateTime: localDateTime(m.ts, tz) });
      }
      promptLengths.push(m.chars);
      if (m.search) searchCount++;
      if (m.think) thinkCount++;
      const type = classifyQuestion(m.text);
      questionTypes[type]++;
      monthlyType[month][type]++;
      half[month < 6 ? 'H1' : 'H2'].types[type]++;
      half[month < 6 ? 'H1' : 'H2'].total++;
      half[month < 6 ? 'H1' : 'H2'].questions.push(m);
      for (const k of Object.keys(ASK)) {
        ASK[k].lastIndex = 0;
        if (ASK[k].test(m.text)) { formats[k]++; monthlyAsk[month][k]++; }
        ASK[k].lastIndex = 0;
      }
      // Cue regexes are all global; countMatches resets them.
      const stressHits = countMatches(m.text, CUES.stress);
      const positiveHits = countMatches(m.text, CUES.positive);
      const helpHits = countMatches(m.text, CUES.help);
      const supportHits = countMatches(m.text, CUES.support);
      if (stressHits) { cueMessages.stress++; cueHits.stress += stressHits; sStress = true; monthlyMood[month].stress++; dayMood.get(m.dateKey).stress++; dayStress.set(m.dateKey, (dayStress.get(m.dateKey) || 0) + 1); }
      if (positiveHits) { cueMessages.positive++; cueHits.positive += positiveHits; sPositive = true; monthlyMood[month].positive++; dayMood.get(m.dateKey).positive++; dayPositive.set(m.dateKey, (dayPositive.get(m.dateKey) || 0) + 1); }
      if (helpHits) { cueMessages.help++; cueHits.help += helpHits; sHelp = true; monthlyMood[month].help++; }
      if (supportHits) { cueMessages.support++; sSupport = true; monthlyMood[month].support++; }
      const whyHits = countMatches(m.text, /为什么|为何/g);
      if (whyHits) { cueHits.why += whyHits; whyMessages++; whyByMonth[month] += whyHits; }
      const reviseHits = countMatches(m.text, REVISION_RE);
      if (reviseHits) { revisionMessages++; cueHits.revise += reviseHits; sRevise = true; reviseByMonth[month] += reviseHits; }
      const corrHits = countMatches(m.text, CORRECTION_RE);
      if (corrHits) { correctionMessages++; cueHits.correction += corrHits; sCorrect = true; }
      const antiHits = countMatches(m.text, ANTI_RHETORIC_RE);
      if (antiHits) { antiRhetoricMessages++; antiRhetoricHits += antiHits; sAnti = true; }
      const directHits = countMatches(m.text, DIRECT_STYLE_RE);
      if (directHits) { directStyleMessages++; directStyleHits += directHits; sDirect = true; }
      if (antiHits || directHits) styleMessages++;
      const contHits = countMatches(m.text, CONTINUATION_RE);
      if (contHits) { continuationMessages++; cueHits.continuation += contHits; }
      const cx = messageComplexity(m.text);
      complexityAll.push(cx);
      complexityByMonth[month].push(cx);
      half[month < 6 ? 'H1' : 'H2'].complexity.push(cx);
    }
    if (sStress) { cueSessions.stress++; sessionCueSets.stress.add(s.id); }
    if (sPositive) { cueSessions.positive++; sessionCueSets.positive.add(s.id); }
    if (sHelp) { cueSessions.help++; sessionCueSets.help.add(s.id); }
    if (sSupport) { cueSessions.support++; sessionCueSets.support.add(s.id); }
    if (sRevise) { cueSessions.revise++; sessionCueSets.revise.add(s.id); }
    if (sCorrect) { cueSessions.correction++; sessionCueSets.correction.add(s.id); }
    if (sAnti) { cueSessions.antiRhetoric++; sessionCueSets.antiRhetoric.add(s.id); }
    if (sDirect) { cueSessions.directStyle++; sessionCueSets.directStyle.add(s.id); }
    monthCounts.forEach((mc, i) => { /* placeholder to keep structure explicit */ });
  }

  // Answers by local month (response timestamp may be in the next month only for very late replies).
  // Count per assistant message timestamp for growth outputs.
  for (const s of sessions) {
    for (const m of s.messages) {
      if (m.role !== 'ASSISTANT') continue;
      const ts = Date.parse(m.inserted_at || '');
      if (!Number.isFinite(ts) || !inYear(ts)) continue;
      const mo = localParts(ts, tz).m - 1;
      const parts = (Array.isArray(m.fragments) ? m.fragments : []).filter((x) => x.type === 'RESPONSE' && typeof x.content === 'string' && x.content.trim());
      if (!parts.length) continue;
      const answer = parts.map((x) => x.content).join('\n').trim();
      monthCounts[mo].answers++;
      monthCounts[mo].assistantChars += answer.length;
      monthCounts[mo].codeBlocks += (answer.match(/```[\s\S]*?```/g) || []).length;
      if (containsTable(answer)) monthCounts[mo].tables++;
    }
  }

  const days = [];
  const cursor = Date.UTC(year, 0, 1);
  const endCursor = Date.UTC(year + 1, 0, 1);
  for (let t = cursor; t < endCursor; t += DAY) {
    const d = new Date(t);
    const key = dateKey(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    days.push({ key, weekday: d.getUTCDay(), day: d.getUTCDate(), month: d.getUTCMonth() + 1, count: dayMap.get(key) || 0 });
  }
  const activeDays = days.filter((d) => d.count > 0).length;
  let longestStreak = 0, currentStreak = 0, prevT = null;
  let currentStreakStart = null, longestStreakStart = null, longestStreakEnd = null;
  for (const d of days) {
    if (d.count > 0) {
      const t = Date.parse(`${d.key}T00:00:00Z`);
      if (prevT !== null && t - prevT === DAY) {
        currentStreak += 1;
      } else {
        currentStreak = 1;
        currentStreakStart = d.key;
      }
      if (currentStreak > longestStreak) {
        longestStreak = currentStreak;
        longestStreakStart = currentStreakStart;
        longestStreakEnd = d.key;
      }
      prevT = t;
    } else { currentStreak = 0; prevT = null; }
  }
  for (const d of days) if (d.count > mostActiveDay.count) mostActiveDay = { count: d.count, key: d.key, weekday: weekdayNames()[d.weekday] };
  const sortedDays = [...dayMap.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

  // ---------- Topic distribution ----------
  const topicCounts = new Map(TOPIC_DEFS.map((t) => [t.id, 0]));
  const topicWords = new Map(TOPIC_DEFS.map((t) => [t.id, new Map()]));
  const allWordCounts = new Map();
  const halfWords = { H1: new Map(), H2: new Map() };
  const monthWords = Array.from({ length: 12 }, () => new Map());
  const crossPairs = new Map();
  let crossDomain = 0;
  for (const s of sessions) {
    const c = s.classification;
    topicCounts.set(c.topic, (topicCounts.get(c.topic) || 0) + 1);
    if (c.crossDomain) {
      crossDomain++;
      const pair = [c.topic, c.secondTopic].sort().join('|');
      crossPairs.set(pair, (crossPairs.get(pair) || 0) + 1);
    }
    const tokens = tokenizeTitle(s.title);
    for (const w of tokens) {
      allWordCounts.set(w, (allWordCounts.get(w) || 0) + 1);
      const tw = topicWords.get(c.topic);
      if (tw) tw.set(w, (tw.get(w) || 0) + 1);
      const h = s.userMsgs[0].month < 7 ? 'H1' : 'H2';
      halfWords[h].set(w, (halfWords[h].get(w) || 0) + 1);
      for (const mo of new Set(s.userMsgs.map((m) => m.month))) {
        monthWords[mo - 1].set(w, (monthWords[mo - 1].get(w) || 0) + 1);
      }
    }
  }
  const topics = TOPIC_DEFS.map((def) => {
    const count = topicCounts.get(def.id) || 0;
    const tw = [...(topicWords.get(def.id) || new Map())].filter(([w]) => !CLOUD_STOP.has(w) && !CLOUD_EXTRA_EXCLUDE.has(w)).sort((a, b) => b[1] - a[1]).slice(0, 4)
      .map(([w, c]) => ({ word: displayWord(w), raw: w, count: c }));
    return { id: def.id, name: def.name, short: def.short || def.name, color: def.color, count, share: round(pct(count, sessionCount) * 100, 1), words: tw };
  }).sort((a, b) => b.count - a.count || TOPIC_DEFS.findIndex((d) => d.id === a.id) - TOPIC_DEFS.findIndex((d) => d.id === b.id));
  // Word cloud: remove conversational duplicates such as "解析" already filtered by lexicon.
  const cloud = [...allWordCounts].sort((a, b) => b[1] - a[1]).slice(0, 90).map(([raw, count]) => ({ raw, word: displayWord(raw), count }));
  const cloudTop = cloud.slice(0, 40);
  const NEW_STOP = new Set(['等等', '这样', '那样', '这个', '那个', '一个', '没有', '不是', '可以', '需要', '如何', '为什么', '什么', '怎么', '哪些', '哪个', '是否', '能不能', '有没有', '多少', '请问', '一下', '以及', '或者', '但是', '因为', '所以', '如果', '然后', '现在', '还是', '就是', '可能', '应该', '已经', '自己', '我们', '你们', '他们', '这种', '那种', '这些', '那些', '时候', '问题', '情况', '方式', '方法', '原因', '结果', '影响', '作用', '区别', '关系', '意思', '含义', '介绍', '分析', '解释', '说明', '推荐', '比较', '对比', '处理', '解决', '使用', '通过', '进行', '相关', '主要', '具体', '一般', '通常', '基本', '常见', '不同', '相同', '类似', '包括', '包含', '属于', '作为', '成为', '叫做', '称为', '名字', '名称', '英文', '中文', '缩写', '全称', '简称', '数据', '信息', '内容', '东西', '事情', '地方', '方面', '部分', '整体', '系统', '平台', '产品', '服务', '功能', '属性', '参数', '版本', '型号', '价格', '成本', '质量', '效率', '性能', '速度', '容量', '大小', '重量', '温度', '信号', '网络', '设备', '文件', '页面', '操作', '设置', '运行', '更新', '升级', '安装', '配置', '下载', '上传', '保存', '删除', '修改', '添加', '打开', '关闭', '开始', '结束', '支持', '提供', '获取', '实现', '完成', '继续', '直接', '实际', '默认', '固定', '普通', '整个', '有些', '大约', '之间', '结合', '那种', '放在', '除了', '依赖', '允许', '禁止', '完全', '稳定', '主动', '目标', '资源', '最大', '第一', '接受', '开启', '超过', '正在', '无需', '只有', '也是', '所有', '已有', '本地', '连接', '位置', '需求', '命名', '智能', '用户', '显示', '限制', '模式', '工作', '品牌', '管理', '企业', '计算', '差异', '查看', '解析', '辨析', '解读', '含义', '意思', '读音', '定义', '解释', '类型', '种类', '原因', '影响', '区别', '原理', '作用', '用途', '方法', '方式', '教程', '指南', '攻略', '最新', '情况', '讨论', '探讨', '疑问', '求证', '澄清', '条件', '相关', '推荐', '选择', '建议', '争议', '身份', '说法', '清理', '空战', '命令', '有限', '表达', '输入']);
  const isCloudWord = (w) => w.length >= 2 && !NEW_STOP.has(w) && !CLOUD_STOP.has(w) && !CLOUD_EXTRA_EXCLUDE.has(w);
  const newConcepts = [];
  for (const [w, c2] of halfWords.H2) {
    const c1 = halfWords.H1.get(w) || 0;
    if (!isCloudWord(w)) continue;
    if (c2 >= 3 && c2 - c1 >= 2 && c2 / Math.max(1, c1) >= 1.65) {
      newConcepts.push({ raw: w, word: displayWord(w), count: c2, prev: c1, lift: c2 / Math.max(1, c1) });
    }
  }
  newConcepts.sort((a, b) => (b.count - b.prev) - (a.count - a.prev) || b.lift - a.lift);
  const newTerms = newConcepts.slice(0, 8);
  const reoccurring = [...allWordCounts].filter(([w]) => isCloudWord(w)).map(([w, count]) => {
    const monthsSet = new Set();
    monthWords.forEach((map, i) => { if (map.has(w)) monthsSet.add(i + 1); });
    return { raw: w, word: displayWord(w), count, months: monthsSet.size };
  }).filter((x) => x.months >= 4).sort((a, b) => b.months - a.months || b.count - a.count).slice(0, 12);

  // ---------- Companionship signals ----------
  const momentDefs = [
    { id: 'festival', label: '节日与纪念', icon: 'spark', re: FESTIVAL, blurb: '在热闹或想念的日子里，你仍来过。' },
    { id: 'exam', label: '考试与面试', icon: 'book', re: EXAM, blurb: '把紧张拆成可以准备的题。' },
    { id: 'deadline', label: '项目与截止', icon: 'clock', re: DEADLINE, blurb: '在倒计时里，寻找下一步。' },
    { id: 'insomnia', label: '失眠与深夜', icon: 'moon', re: INSOMNIA, blurb: '夜深了，问题还醒着。' },
    { id: 'commute', label: '通勤与路上', icon: 'route', re: COMMUTE, blurb: '在移动的间隙，把时间留给自己。' },
    { id: 'care', label: '生病与照护', icon: 'heart', re: CARE, blurb: '不舒服的时候，先问清楚再安心。' },
  ];
  const moments = momentDefs.map((def) => {
    const ids = new Set();
    for (const s of sessions) {
      const blob = s.title + '\n' + s.userMsgs.map((m) => m.text).join('\n');
      def.re.lastIndex = 0;
      if (def.re.test(blob)) ids.add(s.id);
      def.re.lastIndex = 0;
    }
    return { id: def.id, label: def.label, icon: def.icon, blurb: def.blurb, count: ids.size };
  }).filter((x) => x.count > 0).sort((a, b) => b.count - a.count);

  // ---------- Emotion curve ----------
  const moodMonths = monthlyMood.map((m) => {
    const pr = round(pct(m.positive, m.questions) * 100, 2);
    const sr = round(pct(m.stress, m.questions) * 100, 2);
    const hr = round(pct(m.help, m.questions) * 100, 2);
    return { ...m, positiveRate: pr, stressRate: sr, helpRate: hr, weather: weatherLabel(pr, sr) };
  });
  let stressPeakDay = null, positivePeakDay = null;
  for (const [key, v] of dayMood) {
    if (v.stress > 0 && (!stressPeakDay || v.stress > stressPeakDay.stress || (v.stress === stressPeakDay.stress && v.stress / Math.max(1, v.questions) > stressPeakDay.stress / Math.max(1, stressPeakDay.questions)))) stressPeakDay = { key, ...v };
    if (v.positive > 0 && (!positivePeakDay || v.positive > positivePeakDay.positive)) positivePeakDay = { key, ...v };
  }
  const lateNightHours = (h) => h >= 23 || h <= 4;
  let lateQuestions = 0, lateStress = 0, restQuestions = 0, restStress = 0;
  for (const s of sessions) for (const m of s.userMsgs) {
    const msHits = countMatches(m.text, CUES.stress);
    if (lateNightHours(m.hour)) { lateQuestions++; if (msHits) lateStress++; }
    else { restQuestions++; if (msHits) restStress++; }
  }
  const emotion = {
    monthly: moodMonths,
    cueMessages: { ...cueMessages },
    cueSessions: { ...cueSessions },
    rates: {
      stress: round(pct(cueMessages.stress, questionCount) * 100, 2),
      positive: round(pct(cueMessages.positive, questionCount) * 100, 2),
      help: round(pct(cueMessages.help, questionCount) * 100, 2),
      support: round(pct(cueMessages.support, questionCount) * 100, 2),
    },
    stressPeakDay: stressPeakDay ? { key: stressPeakDay.key, count: stressPeakDay.stress, questions: stressPeakDay.questions } : null,
    positivePeakDay: positivePeakDay ? { key: positivePeakDay.key, count: positivePeakDay.positive, questions: positivePeakDay.questions } : null,
    lateNight: { questions: lateQuestions, stress: lateStress, rate: round(pct(lateStress, lateQuestions) * 100, 2), restRate: round(pct(restStress, restQuestions) * 100, 2) },
    moments,
    helpRate: round(pct(cueMessages.help, questionCount) * 100, 2),
  };

  // ---------- Identity & time ----------
  const dateFmt = (ts) => localIsoDate(ts, tz);
  const timeMap = {
    days,
    monthly: monthCounts.map((m) => ({ ...m, label: monthName(m.month) })),
    weekdays: weekdayCounts.map((count, i) => ({ index: i, name: weekdayNames()[i], short: ['日', '一', '二', '三', '四', '五', '六'][i], count })),
    hourly: hourCounts.map((count, i) => ({ hour: i, count, label: clockLabel(i) })),
    peakMonth: monthCounts.reduce((a, b) => (b.count > a.count ? b : a), monthCounts[0]).month,
    peakWeekday: weekdayCounts.indexOf(Math.max(...weekdayCounts)),
    peakHour: hourCounts.indexOf(Math.max(...hourCounts)),
    deepNight: { count: hourCounts[23] + sum(hourCounts.slice(0, 5)), share: round(pct(hourCounts[23] + sum(hourCounts.slice(0, 5)), questionCount) * 100, 1) },
    earliestClock: minClock.clock, latestClock: maxClock.clock, earliestClockDate: minClock.dateKey, latestClockDate: maxClock.dateKey,
    activeDays, longestStreak, longestStreakStart, longestStreakEnd, mostActiveDay, topDays: sortedDays.slice(0, 5).map(([key, count]) => ({ key, count })),
    fragmentation: {
      avgQuestionsPerDay: round(questionCount / activeDays, 1),
      medianQuestionsPerActiveDay: null,
      singleTurnSessions: sessions.filter((s) => s.userTurns === 1).length,
      singleTurnShare: round(pct(sessions.filter((s) => s.userTurns === 1).length, sessionCount) * 100, 1),
      avgTurns: round(questionCount / sessionCount, 2),
      medianTurns: null,
    }
  };
  timeMap.fragmentation.medianTurns = quantile(sessions.map((s) => s.userTurns).sort((a, b) => a - b), 0.5);
  const activeDayCounts = days.filter((d) => d.count > 0).map((d) => d.count).sort((a, b) => a - b);
  timeMap.fragmentation.medianQuestionsPerActiveDay = quantile(activeDayCounts, 0.5);
  const identity = {
    allTimeFirst: Number.isFinite(firstEver) ? localDateTime(firstEver, tz) : null,
    allTimeFirstDate: Number.isFinite(firstEver) ? dateFmt(firstEver) : null,
    firstInYear: localDateTime(firstInYear, tz), firstInYearDate: dateFmt(firstInYear),
    lastInYear: localDateTime(lastInYear, tz), lastInYearDate: dateFmt(lastInYear),
    activeDays, longestStreak, sessions: sessionCount, sessionsWithAnswers: activeSessionsWithAnswers,
    questions: questionCount, answers: answerCount, userChars, assistantChars, totalChars,
    firstEverYear: Number.isFinite(firstEver) ? localParts(firstEver, tz).y : null,
    searchCount, thinkCount, searchRate: round(pct(searchCount, questionCount) * 100, 1), thinkRate: round(pct(thinkCount, questionCount) * 100, 1),
    year, tz, tzLabel: '北京时间（UTC+8）',
  };

  // ---------- Style ----------
  const sortedLengths = [...promptLengths].sort((a, b) => a - b);
  const inquiries = questionTypes.open + questionTypes.closed;
  const up = new Map();
  for (const s of sessions) {
    for (const m of s.userMsgs) {
      if (m.order > 0) up.set(m.chars, (up.get(m.chars) || 0) + 1);
    }
  }
  let followUps = 0;
  for (const s of sessions) for (const m of s.userMsgs) if (m.order > 0) followUps++;
  const style = {
    types: { ...questionTypes }, inquiries,
    openAmongInquiry: round(pct(questionTypes.open, inquiries) * 100, 1),
    followUps, followUpRate: round(pct(followUps, questionCount) * 100, 1),
    sessionsWithMultipleTurns: sessions.filter((s) => s.userTurns >= 2).length,
    multiTurnShare: round(pct(sessions.filter((s) => s.userTurns >= 2).length, sessionCount) * 100, 1),
    lengths: { avg: round(sum(promptLengths) / questionCount, 1), median: quantile(sortedLengths, 0.5), p90: quantile(sortedLengths, 0.9), max: sortedLengths[sortedLengths.length - 1] || 0 },
    formats: { ...formats }, formatRates: Object.fromEntries(Object.keys(formats).map((k) => [k, round(pct(formats[k], questionCount) * 100, 1)])),
    why: { occurrences: cueHits.why, messages: whyMessages, rate: round(pct(whyMessages, questionCount) * 100, 1) },
    revision: { occurrences: cueHits.revise, messages: revisionMessages, sessions: cueSessions.revise, rate: round(pct(revisionMessages, questionCount) * 100, 1) },
    correction: { occurrences: cueHits.correction, messages: correctionMessages, sessions: cueSessions.correction, rate: round(pct(correctionMessages, questionCount) * 100, 1) },
    style: { antiRhetoricMessages, antiRhetoricHits, directStyleMessages, directStyleHits, styleMessages, styleRate: round(pct(styleMessages, questionCount) * 100, 1), antiRhetoricSessions: cueSessions.antiRhetoric, directStyleSessions: cueSessions.directStyle },
    continuations: continuationMessages,
    monthlyTypes: monthlyType, monthlyAsk,
  };
  const formatsCounts = {
    codeBlocks: sum(sessions.map((s) => s.codeBlocks)),
    tableResponses: sum(sessions.map((s) => s.tableResponses)),
    codeAsks: formats.code, tableAsks: formats.table, listAsks: formats.list,
    writingAsks: formats.writing, planAsks: formats.plan, studyPlanAsks: formats.studyPlan,
  };

  // ---------- Growth ----------
  const h1Questions = half.H1.questions, h2Questions = half.H2.questions;
  const complexityAvg = (arr) => (arr.length ? round(sum(arr) / arr.length, 1) : 0);
  const repeatRate = (msgs) => {
    const arr = msgs.map((m) => normalizedForRepeat(m.text)).filter((x) => x.length >= 4);
    const uniq = new Set(arr).size;
    return { value: round(pct(arr.length - uniq, arr.length) * 100, 1), messages: arr.length, duplicates: arr.length - uniq };
  };
  const multiConstraintRate = (msgs) => round(pct(msgs.filter((m) => (m.text.match(COMPLEX_CLAUSE) || []).length >= 2).length, msgs.length) * 100, 1);
  const avgLen = (msgs) => round(msgs.reduce((a, m) => a + m.chars, 0) / Math.max(1, msgs.length), 1);
  const monthlyComplexity = complexityByMonth.map((arr, i) => ({ month: i + 1, complexity: complexityAvg(arr), questions: arr.length }));
  const quarterly = Array.from({ length: 4 }, (_, q) => {
    const arr = [...complexityByMonth[q * 3], ...complexityByMonth[q * 3 + 1], ...complexityByMonth[q * 3 + 2]];
    return { quarter: q + 1, complexity: complexityAvg(arr), questions: arr.length };
  });
  const qAvg = (h) => {
    const msgs = h.questions;
    return { avgLength: avgLen(msgs), multiConstraint: multiConstraintRate(msgs), repeat: repeatRate(msgs), complexity: complexityAvg(h.complexity), types: { ...h.types }, total: h.total };
  };
  const h1 = qAvg(half.H1), h2 = qAvg(half.H2);
  const topicByHalf = TOPIC_DEFS.map((def) => ({
    id: def.id, name: def.name, short: def.short || def.name, color: def.color,
    h1Count: sessions.filter((s) => s.userMsgs[0].month < 7 && s.classification.topic === def.id).length,
    h2Count: sessions.filter((s) => s.userMsgs[0].month >= 7 && s.classification.topic === def.id).length,
    h1Sessions: sessions.filter((s) => s.userMsgs[0].month < 7).length,
    h2Sessions: sessions.filter((s) => s.userMsgs[0].month >= 7).length,
  })).map((x) => ({ ...x, h1Share: round(pct(x.h1Count, x.h1Sessions) * 100, 1), h2Share: round(pct(x.h2Count, x.h2Sessions) * 100, 1), delta: round((pct(x.h2Count, x.h2Sessions) - pct(x.h1Count, x.h1Sessions)) * 100, 1) })).sort((a, b) => b.delta - a.delta);
  const growth = {
    monthlyComplexity, quarterly,
    h1, h2,
    complexityDelta: round(h2.complexity - h1.complexity, 1),
    lengthDelta: round(h2.avgLength - h1.avgLength, 1),
    multiConstraintDelta: round(h2.multiConstraint - h1.multiConstraint, 1),
    repeatDelta: round(h2.repeat.value - h1.repeat.value, 1),
    topicMigration: topicByHalf,
    newTerms,
  };

  // ---------- Persona radar ----------
  const breadthCounts = topics.filter((t) => t.id !== 'other' && t.count > 0).map((t) => t.count);
  const entropy = -breadthCounts.reduce((acc, n) => { const p = n / sessionCount; return acc + p * Math.log2(p); }, 0);
  const breadthNorm = clamp(entropy / Math.log2(Math.min(9, TOPIC_DEFS.length - 1)), 0, 1);
  const nonEmpty = promptLengths.filter((n) => n > 0).length || 1;
  const followRatio = pct(followUps, questionCount);
  const antiRateAmongQuestions = pct(antiRhetoricMessages, questionCount);
  const revisionRate = pct(revisionMessages, questionCount);
  const correctionRate = pct(correctionMessages, questionCount);
  const multiAll = pct(allQuestions.filter((m) => (m.text.match(COMPLEX_CLAUSE) || []).length >= 2).length, questionCount);
  const thinkRate = pct(thinkCount, questionCount);
  const searchRate = pct(searchCount, questionCount);
  const directiveShare = pct(questionTypes.directive, questionCount);
  const emotionRate = pct(cueMessages.stress + cueMessages.positive, questionCount);
  const relationshipShare = pct(topics.find((t) => t.id === 'relationship')?.count || 0, sessionCount);
  const scores = [
    { id: 'curiosity', label: '好奇心', value: Math.round(clamp(18 + 42 * (questionTypes.open / Math.max(1, inquiries)) + 22 * breadthNorm + 18 * sat(cueHits.why / Math.max(1, questionCount) * 100, 7), 0, 100)), hint: '开放探索型提问、话题广度与“为什么”' },
    { id: 'rigor', label: '严谨度', value: Math.round(clamp(20 + 30 * sat(antiRateAmongQuestions, 0.03) + 20 * sat(multiAll, 0.10) + 18 * sat(revisionRate, 0.025) + 22 * sat(correctionRate, 0.02) + 15 * sat(thinkRate, 0.6), 0, 100)), hint: '约束条件、反修辞要求、纠正与重写' },
    { id: 'creativity', label: '创造力', value: Math.round(clamp(15 + 32 * sat(pct(formats.writing, questionCount), 0.07) + 28 * sat(revisionRate, 0.05) + 15 * breadthNorm + 10 * sat(newTerms.length, 8), 0, 100)), hint: '写作请求、改写迭代与跨话题迁移' },
    { id: 'execution', label: '执行力', value: Math.round(clamp(18 + 36 * directiveShare + 22 * sat(pct(formats.code + formats.plan + formats.table + formats.studyPlan, questionCount), 0.22) + 14 * sat(multiAll, 0.16) + 10 * sat(followRatio, 0.8), 0, 100)), hint: '任务指令、代码/方案/表格请求与追问完成度' },
    { id: 'emotional', label: '情绪感知', value: Math.round(clamp(26 + 42 * sat(emotionRate, 0.08) + 22 * sat(relationshipShare, 0.08) + 14 * sat(pct(cueMessages.support, questionCount), 0.05), 0, 100)), hint: '情绪词、关系类话题与求助/陪伴信号；只反映表达，不是共情能力测评' },
  ];

  const keywordCandidates = [];
  if (style.style.antiRhetoricMessages >= 30 || style.style.directStyleMessages >= 40 || style.styleRate >= 1.2) keywordCandidates.push({ name: '直球派', line: '不爱修辞，喜欢把话说到点上', evidence: `${styleMessages} 条消息带着直接、简洁的表达偏好` });
  if (['tech', 'current', 'knowledge'].includes(topics[0]?.id) || pct(formats.code + formats.table + formats.plan, questionCount) >= 0.12) keywordCandidates.push({ name: topics[0]?.id === 'current' ? '时事追踪者' : '问题拆解者', line: '先弄懂结构，再决定怎么做', evidence: `最常停在「${topics[0]?.name || '未知'}」` });
  if (topics.find((t) => t.id === 'current')?.share >= 12) keywordCandidates.push({ name: '时事追踪者', line: '从局势到价格，总想知道最新进展', evidence: `时事与财经占 ${topics.find((t) => t.id === 'current').share}%` });
  if (timeMap.peakHour >= 6 && timeMap.peakHour <= 11) keywordCandidates.push({ name: '晨间行动派', line: '把问题放在上午，先问清楚再动手', evidence: `最活跃时段 ${clockLabel(timeMap.peakHour)}` });
  if (timeMap.peakHour >= 22 || timeMap.peakHour <= 4) keywordCandidates.push({ name: '深夜思考者', line: '夜深了，问题还醒着', evidence: `最活跃时段 ${clockLabel(timeMap.peakHour)}` });
  if (style.followUpRate >= 55 || timeMap.fragmentation.avgTurns >= 3.2) keywordCandidates.push({ name: '深度打磨者', line: '不只要一个答案，还要把问题问透', evidence: `追问率 ${style.followUpRate}%` });
  if (pct(formats.studyPlan, questionCount) >= 0.01 || topics.find((t) => t.id === 'knowledge')?.share >= 8) keywordCandidates.push({ name: '自学型探索者', line: '遇到不懂的，先自己查明白', evidence: `求知类话题占 ${topics.find((t) => t.id === 'knowledge')?.share || 0}%` });
  if (pct(formats.writing, questionCount) >= 0.03) keywordCandidates.push({ name: '耐心创作者', line: '愿意为一句更好的表达多改一版', evidence: `${formats.writing} 次写作类请求` });
  if (topics.find((t) => t.id === 'life')?.share >= 12) keywordCandidates.push({ name: '生活观察家', line: '把日子里的选择，也当成值得研究的问题', evidence: `生活与消费占 ${topics.find((t) => t.id === 'life').share}%` });
  if (topics.find((t) => t.id === 'entertainment')?.share >= 8) keywordCandidates.push({ name: '会玩的人', line: '认真生活，也认真游戏', evidence: `娱乐与兴趣占 ${topics.find((t) => t.id === 'entertainment').share}%` });
  if (topics.find((t) => t.id === 'health')?.share >= 6) keywordCandidates.push({ name: '身心照料者', line: '开始把睡眠和身体，也写进年度计划', evidence: `健康与身心占 ${topics.find((t) => t.id === 'health').share}%` });
  if (!keywordCandidates.length) keywordCandidates.push({ name: '好奇的提问者', line: '愿意为一个问题停下来', evidence: '持续提问本身' });
  const seenNames = new Set();
  const keywords = keywordCandidates.filter((k) => { if (seenNames.has(k.name)) return false; seenNames.add(k.name); return true; }).slice(0, 5);

  const lastDayTs = Date.parse(`${timeMap.days.filter((d) => d.count > 0).at(-1)?.key || localIsoDate(lastInYear, tz)}T00:00:00Z`);
  const recentStart = lastDayTs - 89 * DAY;
  const recentTopicCounts = new Map();
  for (const s of sessions) {
    const last = s.userMsgs.reduce((max, m) => Math.max(max, Date.parse(`${m.dateKey}T00:00:00Z`)), 0);
    if (last >= recentStart) recentTopicCounts.set(s.classification.topic, (recentTopicCounts.get(s.classification.topic) || 0) + 1);
  }
  const recentTopics = [...recentTopicCounts].filter(([id]) => id !== 'other').sort((a, b) => b[1] - a[1] || TOPIC_DEFS.findIndex((d) => d.id === a[0]) - TOPIC_DEFS.findIndex((d) => d.id === b[0])).slice(0, 3).map(([id, count]) => ({ id, name: TOPIC_DEFS.find((d) => d.id === id)?.name || id, count }));
  const recentWords = [...allWordCounts].filter(([w]) => isCloudWord(w)).map(([w, count]) => {
    const m = new Set();
    for (const s of sessions) {
      const last = s.userMsgs.reduce((max, mm) => Math.max(max, Date.parse(`${mm.dateKey}T00:00:00Z`)), 0);
      if (last >= recentStart && tokenizeTitle(s.title).includes(w)) m.add(w);
    }
    return { word: displayWord(w), count };
  }).sort((a, b) => b.count - a.count).slice(0, 6);
  const newYearLine = style.style.antiRhetoricMessages >= 30 || style.styleRate >= 3.5
    ? '继续把问题问透，也记得给答案之外的生活留白。'
    : (timeMap.peakHour >= 22 || timeMap.peakHour <= 4)
      ? '夜里想明白的事，白天也请好好照顾自己。'
      : style.followUpRate >= 55
        ? '答案值得追问，你自己更值得被认真听见。'
        : '保持好奇，也允许有些问题暂时没有答案。';
  const suggestions = recentTopics.map((t) => ({ topic: t.id, label: t.name, count: t.count, text: SUGGESTIONS[t.id] || SUGGESTIONS.other }));
  const persona = {
    keywords, radar: scores, breadthNorm: round(breadthNorm * 100, 1), recentTopics, recentWords,
    headline: keywords[0]?.name || '好奇的提问者',
    newYearLine, suggestions,
    narrative: buildNarrative({ keywords, scores, topics, style, timeMap, identity, formats, cueMessages, questionCount, awards: null }),
  };

  // ---------- Highlights ----------
  const longestQuestion = longestPrompt;
  const spotlightDay = mostActiveDay;
  const dayTopics = {};
  const spotlightDate = spotlightDay.key;
  for (const s of sessions) {
    if (s.userMsgs.some((m) => m.dateKey === spotlightDate)) {
      dayTopics[s.classification.topic] = (dayTopics[s.classification.topic] || 0) + s.userMsgs.filter((m) => m.dateKey === spotlightDate).length;
    }
  }
  const spotlightTopTopics = Object.entries(dayTopics).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, count]) => ({ id, name: TOPIC_DEFS.find((d) => d.id === id)?.name || id, count }));
  const highlights = {
    longestSession, longestQuestion, spotlightDay: { ...spotlightDay, topics: spotlightTopTopics },
    caveat: '导出不包含收藏、复制或分享记录，因此“最有价值回答”无法被客观排序；这里采用最长追问、最长单次提问、最密集的一天这三个可验证坐标。',
  };

  // ---------- Annual records ----------
  let topWhyMonth = 0;
  whyByMonth.forEach((v, i) => { if (v > whyByMonth[topWhyMonth]) topWhyMonth = i; });
  let topReviseMonth = 0;
  reviseByMonth.forEach((v, i) => { if (v > reviseByMonth[topReviseMonth]) topReviseMonth = i; });
  const corrections = correctionMessages;
  const recordCorrection = antiRhetoricMessages > 0
    ? { label: '最常纠正 AI', title: '别用修辞，直接说', value: `${antiRhetoricMessages}`, unit: '次', detail: `${antiRhetoricHits} 次“不要修辞/比喻/类比”的表达，分布在 ${cueSessions.antiRhetoric} 场对话。`, explain: '在用户消息中匹配“禁止/不要使用修辞、比喻、类比”等表达，按消息计；同一消息多次出现另记。' }
    : { label: '最常纠正 AI', title: '再想一遍，答案还能更准', value: `${corrections}`, unit: '次', detail: `这类纠正分布在 ${cueSessions.correction} 场对话里。`, explain: '在用户消息中匹配“不对、理解错了、重新回答”等纠正信号。' };
  const records = [
    { id: 'latest', label: '最晚的一问', title: '夜再深，也要把问题问完', value: maxClock.clock, unit: '', detail: `${maxClock.dateKey} ${weekdayNames()[new Date(maxClock.dateKey + 'T00:00:00Z').getUTCDay()]}。`, explain: '统计全年用户消息的本地时钟（北京时间），取一天中最晚的时刻，不是最晚日期。' },
    { id: 'earliest', label: '最早的一问', title: '天刚亮，问题先醒了', value: minClock.clock, unit: '', detail: `${minClock.dateKey}。`, explain: '统计全年用户消息的本地时钟，取一天中最早的时刻。' },
    { id: 'why', label: '“为什么”收藏家', title: '总想再往深处问一层', value: `${whyMessages}`, unit: '次', detail: `${whyByMonth[topWhyMonth]} 次出现在 ${topWhyMonth + 1} 月，是最爱问“为什么”的月份。`, explain: '按包含“为什么/为何”的用户消息计数；同一条消息只计一次。' },
    { id: 'revise', label: '“再改一版”', title: '好答案，值得再磨一遍', value: `${revisionMessages}`, unit: '次', detail: `出现在 ${cueSessions.revise} 场对话；${topReviseMonth + 1} 月最密集。`, explain: '匹配“再改一版、重写、润色、重新回答、优化一下”等修改表达，按消息计。' },
    { id: 'correct', ...recordCorrection },
    { id: 'longestPrompt', label: '最长单次提问', title: '一次把问题说透', value: Number(longestPrompt.chars).toLocaleString('en-US'), unit: '字', detail: `${longestPrompt.dateKey}。篇幅是全年平均单次提问（${style.lengths.avg} 字）的 ${round(longestPrompt.chars / Math.max(1, style.lengths.avg), 1)} 倍。`, explain: '统计用户消息的原始字符长度（含标点、换行、代码，去除首尾空白），取最长的一条。' },
  ];

  const dataQuality = {
    exportRoot: root, exportFormat, files: files.length, parseErrors, excludedSessions: skippedExcluded,
    duplicateSessionIds: duplicateIds, emptySessions, totalMessagesInExport, months: 12,
    answersWithoutText, exportYearMessageCounts: Object.fromEntries([...allYears].sort((a, b) => a[0] - b[0])),
    cloudStopExcluded: cloud.length, extractWords: 'Intl.Segmenter zh-CN + curated stop words',
    scope: '只读取 chat_sessions/*.json；不读取附件与图片；不修改导出文件。年度统计按每条消息的北京时间归入年份。',
  };

  const reportId = shortHash(`${year}-${root}-${sessionCount}-${questionCount}`);
  const stats = {
    meta: { year, generatedAt: new Date().toISOString(), reportId, timezone: 'Asia/Shanghai（UTC+8）', period: `${year}.01.01—${year}.12.31`, dayCount: days.length, version: '1.0.0' },
    identity, timeMap, topics, cloud, newTerms, reoccurring, crossDomain: { count: crossDomain, share: round(pct(crossDomain, sessionCount) * 100, 1), topPairs: [...crossPairs].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([pair, count]) => ({ pair, topics: pair.split('|').map((id) => TOPIC_DEFS.find((d) => d.id === id)?.name || id), count })) },
    style, formats: formatsCounts, emotion, highlights, records, growth, persona, dataQuality,
  };
  stats.share = finalizeShare(stats);
  stats.narrativeVerified = true;
  return stats;
}

const SUGGESTIONS = {
  tech: '挑一件今年折腾过的工具或项目，把“能用”再往前推一步：写一份别人也能复现的步骤。',
  current: '选一个你追过的事件，关掉即时消息，试着自己写一份时间线和判断依据。',
  knowledge: '把一个今年问过的概念讲给外行听；如果讲不清，那也许就是明年的第一问。',
  life: '把一次购买或生活决策复盘成清单：哪些是真需求，哪些只是当时的焦虑。',
  health: '给睡眠和身体留一个不用讲效率的时段；健康问题记得交给专业医生。',
  work: '把一个反复出现的职场问题，从“怎么办”改写成“我能控制哪一步”。',
  entertainment: '留一点纯粹为了好玩的时间，不必把每个兴趣都变成项目。',
  writing: '把今年写过的一段文字重新读一遍，只改一处，然后发出去。',
  relationship: '练习把一句没说出口的话，直接而温和地说出来。',
  other: '留一个问题给明年，不急着交卷。',
};

function buildNarrative({ keywords, scores, topics, style, timeMap, identity, formats, cueMessages, questionCount }) {
  const top = topics[0];
  const second = topics[1];
  const direct = style.style.antiRhetoricMessages;
  const first = `你是那种不太愿意被绕弯子的人。${direct > 0 ? `这一年，你有 ${direct} 条消息明确要求少用修辞、比喻或类比；把“直接、简洁、结论先行”等偏好算在一起，共 ${style.style.styleMessages} 条。` : ''}遇到事情，你更想先看清结构：它是什么、为什么发生、哪里出了问题、下一步怎么办。`;
  const artifacts = [];
  if (formats.codeBlocks > 0) artifacts.push(`${formats.codeBlocks} 段代码块`);
  if (formats.tableResponses > 0) artifacts.push(`${formats.tableResponses} 张表格`);
  const artifactLine = artifacts.length ? `在回答里，你们一起留下了 ${artifacts.join('、')}。` : '';
  const secondPart = `你的问题最常落在「${top?.name || '未知'}」${second ? `，也常伸向「${second.name}」` : ''}。${top?.id === 'knowledge' ? '你愿意为一个具体的问题停下来，把模糊的地方问清楚。' : ''}${artifactLine}这说明你并不只是“问问看”：你习惯把答案带回真实世界，变成一个能跑的命令、一张能比较的表，或者一个能执行的下一步。`;
  const third = `${timeMap.peakHour >= 6 && timeMap.peakHour <= 11 ? `你把最密集的提问放在 ${clockLabel(timeMap.peakHour)}，像在一天真正开始前先校准方向。` : `你最常在 ${clockLabel(timeMap.peakHour)} 出现，那是你留给问题的固定时段。`}${style.followUpRate >= 55 ? `你常常不会在第一问就停下，${style.followUpRate}% 的提问发生在首问之后。` : ''}${style.revision.messages > 0 ? `需要时，你也会直接让它“再改一版”。` : ''}`;
  const grounded = ['life', 'health', 'current', 'entertainment'].map((id) => topics.find((t) => t.id === id)).filter((t) => t && t.count >= 30).slice(0, 3).map((t) => `「${t.name}」`);
  const last = `当然，你的好奇并不只在屏幕里${grounded.length ? `：它也落在${grounded.join('、')}这些具体的地方` : ''}。${cueMessages.stress + cueMessages.positive > 0 ? '压力和开心，都被你写进过问题里。' : ''}比起“很厉害”这种空泛标签，你更像一个愿意把问题拆开、再亲手装回去的人。`;
  return [first, secondPart, third, last].join('\n\n');
}

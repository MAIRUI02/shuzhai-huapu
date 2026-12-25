'use strict';

/* =========================================================
 * 核心：存储 / 导入 / 阅读 / 目录 / 卡册 / 排版 / 存档
 * ========================================================= */
// Windows 上避免直接落到偏细发扁的 SimSun，优先用更饱满清晰的中文字体
const FONTS = {
  song: '"Noto Serif SC", "Noto Serif CJK SC", "Source Han Serif SC", "Songti SC", "STZhongsong", "STSong", "Yu Mincho", "Microsoft YaHei", "SimSun", serif',
  kai: '"LXGW WenKai", "Kaiti SC", "STKaiti", "KaiTi", "DFKai-SB", serif',
  fangsong: '"STFangsong", "FangSong", "Noto Serif SC", serif',
  hei: '"PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", "DengXian", sans-serif',
};
/** 护眼纸色：[名称, 底色, 墨色] */
const PAPERS = [
  ['羊皮纸', '#f1e4c3', '#43362a'],
  ['竹青', '#dce6d3', '#2e3b2d'],
  ['豆沙', '#ead8d1', '#48342f'],
  ['藕荷', '#e6dde7', '#3c3343'],
  ['墨夜', '#1e1f22', '#c8c2b4'],
];

/* 正文字色：只在用户点选时改变，换皮肤、换背景都不动它 */
const INKS = [['随纸色', null], ['墨黑', '#1f1b17'], ['暖白', '#f7f0e1'], ['柔灰', '#b9b4aa']];

const SUN_PER_CHARS = 200;  // 每读这么多字得 1 阳光
const VIRTUAL_CHAPTER = 50; // 识别不到章节时，每 50 段算一章

/* =========================================================
 * 1. 状态（localStorage）
 * ========================================================= */
const STATE_KEY = 'yuedu.v2.state';
const V1_KEY = 'yuedu.v1.state';
const v1BookKey = id => `yuedu.v1.book.${id}`;

function defaultState() {
  return {
    version: 2,
    coins: 30, sunChars: 0,
    res: { dew: 5, sun: 0, love: 0, food: 0 },
    stats: { focus: 0, erudition: 0, insight: 0 },
    books: [],     // {id, title, hash, total, current, read:[[起,止]], faved:[], loved:[], doneChapters:[], plantId}
    activeBook: null,
    cards: [],     // {id, bookId, bookTitle, index, text, note, noteRewarded, createdAt, imagePath}
    seeds: Object.fromEntries(Object.keys(SPECIES).map(id => [id, 0])),
    plants: [],    // {id, species, stage, growth, care, bookId, bookTitle, plantedAt, slot: 0-7|null}
    sceneCount: 0, // 累计收过的名场面；移除卡片或书籍都不回落
    profile: {
      nickname: DEFAULT_NICKNAME, joinedAt: Date.now(), lastReadAt: null,
      activeFrame: 'none', framesGone: [], pinnedBadges: [], activeTitle: null,
      cornerDecor: { id: 'teacup', imagePath: 'assets/decor/corner.png' },
      cover: { use: 'skin', y: 50 },   // 名片背景，见 covers.js
      readDays: [],   // 'YYYY-MM-DD'，只累计不清零
    },
    skins: [],                                      // 自定义皮肤 {id, name, category, css, createdAt}
    earned: { badges: [], frames: ['plain'], titles: [] },   // 点亮过的不再熄灭
    finishedBooks: {},                              // 正文指纹 -> 阅毕时间
    today: { day: '', paras: 0, chars: 0 },         // 今日读量，只展示
    characters: [],                                 // 角色卡，见 characters.js
    refs: [],                                       // 常用参考图 {id, name, kind, strength}，图片在 IndexedDB
    settings: {
      theme: 'paper', font: 'song', localFont: '', size: 19, line: 2, width: 1040, spread: true,
      bg: null, ink: null, veil: 75, bright: 100,
      bgPick: '', bgScope: 'page', bgTile: false, pageY: 50, pageTune: {}, pagesGone: [],   // 书页背景，见 pages.js
      justify: true, indent: true, paraGap: 0.9, letter: 0,
      spotlight: false, dialog: false, card: false, sound: false, motion: true, lyric: true, customSkin: null, skinTrail: [],
    },
  };
}

function normalizeSettings(saved, d) {
  const out = { ...d, ...saved };
  // 数值与开关类型不对时回到默认值（旧存档缺字段同样走默认）
  for (const [key, value] of Object.entries(d)) {
    if (typeof value === 'number' && !Number.isFinite(out[key])) out[key] = value;
    if (typeof value === 'boolean' && typeof out[key] !== 'boolean') out[key] = value;
  }
  if (!/^#[0-9a-f]{6}$/i.test(out.bg ?? '')) out.bg = null;
  if (!/^#[0-9a-f]{6}$/i.test(out.ink ?? '')) out.ink = null;
  if (saved && saved.spread === undefined) out.width = Math.max(out.width, d.width);   // 第一次铺满整页时，正文跟着放宽
  if (out.bgPick !== 'mine' && !isMyPage(out.bgPick) && !PAGES.some(p => p.id === out.bgPick)) out.bgPick = '';
  out.pageTune = { ...(out.pageTune?.constructor === Object ? out.pageTune : {}) };
  out.pagesGone = PAGES.map(p => p.id).filter(id => id !== 'none' && Array.isArray(out.pagesGone) && out.pagesGone.includes(id));
  if (out.bgScope !== 'window') out.bgScope = 'page';
  return out;
}

/** 补齐缺失字段，读档与导入共用 */
function normalize(saved) {
  const d = defaultState();
  const num = (obj, base) => Object.fromEntries(
    Object.entries(base).map(([k, v]) => [k, Number.isFinite(obj?.[k]) ? obj[k] : v]));
  const list = v => (Array.isArray(v) ? v : []);
  const out = {
    ...d, ...saved,
    ...num(saved, { coins: d.coins, sunChars: d.sunChars }),
    res: num(saved.res, d.res),
    stats: num(saved.stats, d.stats),
    seeds: num(saved.seeds, d.seeds),
    settings: normalizeSettings(saved.settings, d.settings),
    books: list(saved.books).map(b => ({
      ...b, read: list(b.read), faved: list(b.faved), loved: list(b.loved), doneChapters: list(b.doneChapters),
      genre: GENRES[b.genre] ? b.genre : null,
      titles: Array.isArray(b.titles) && b.titles.length === BOOK_STEPS.length ? b.titles.map(String) : null,   // AI 给这本书起的称号
      lastRead: Number.isInteger(b.lastRead) ? b.lastRead : null,   // 读到哪里；current 是眼前停在哪里
      tally: b.tally ? num(b.tally, { xp: 0, coins: 0, dew: 0, sun: 0 }) : null,   // 本章攒下、还没说的收获
    })),
    cards: list(saved.cards),
    plants: list(saved.plants)
      .filter(p => SPECIES[p.species])
      .map(p => ({ ...p, care: num(p.care, { dew: 0, sun: 0, love: 0, food: 0 }) })),
  };
  out.sceneCount = Math.max(
    Number.isFinite(saved.sceneCount) ? saved.sceneCount : 0,
    out.cards.length,
    out.books.reduce((n, b) => n + b.loved.length, 0));
  out.profile = normalizeProfile(saved.profile, d.profile, out);
  out.today = { day: String(saved.today?.day ?? ''), ...num(saved.today, { paras: 0, chars: 0 }) };
  out.characters = list(saved.characters).map(cleanCharacter).filter(Boolean);
  out.refs = list(saved.refs).map(cleanRef).filter(Boolean);

  out.skins = list(saved.skins).map(cleanSkin).filter(Boolean);
  if (!SKINS.some(s => s.id === out.settings.theme)) out.settings.theme = d.settings.theme;
  if (!out.skins.some(s => s.id === out.settings.customSkin)) out.settings.customSkin = null;
  out.settings.skinTrail = list(out.settings.skinTrail).filter(t => SKINS.some(s => s.id === t?.theme)).slice(-10);
  out.finishedBooks = { ...saved.finishedBooks };
  for (const b of out.books) if (b.finishedAt) out.finishedBooks[b.hash ?? b.id] ??= b.finishedAt;
  // 旧存档里已经达成的直接记为点亮，不补弹祝贺
  const earned = (kind, all) => [...new Set([...list(saved.earned?.[kind]), ...all])];
  out.earned = {
    badges: earned('badges', [...out.profile.pinnedBadges, ...BADGES.filter(b => b.test(out)).map(b => b.name)]),
    frames: earned('frames', FRAMES.filter(f => f.unlocked(out)).map(f => f.id)),
    titles: cleanTitles(saved.earned?.titles),
  };
  grantTitles(out);
  if (!out.earned.titles.some(t => t.id === out.profile.activeTitle)) out.profile.activeTitle = null;
  return out;
}

/** 旧存档没有名片：入斋日期取现存记录里最早的一天 */
function normalizeProfile(saved, d, data) {
  const p = { ...d, ...saved };
  const earliest = [
    ...data.plants.map(x => x.plantedAt),
    ...data.cards.map(x => x.createdAt),
    ...data.books.map(x => parseInt(x.id, 36)),   // 书籍 id 即导入时间
  ].filter(t => t > 1.5e12 && t < d.joinedAt);
  return {
    ...p,
    nickname: String(p.nickname ?? '').trim().slice(0, 12) || d.nickname,
    joinedAt: Number.isFinite(saved?.joinedAt) ? saved.joinedAt : Math.min(d.joinedAt, ...earliest),
    lastReadAt: Number.isFinite(p.lastReadAt) ? p.lastReadAt : null,
    // 素笺框原是默认戴上的；没有主动选过框的旧存档改成只留头像
    activeFrame: p.activeFrame === 'phoenix' ? 'phoenix2' : FRAMES.some(f => f.id === p.activeFrame) && !(p.activeFrame === 'plain' && saved?.framesGone === undefined) ? p.activeFrame : 'none',
    framesGone: FRAMES.map(f => f.id).filter(id => Array.isArray(p.framesGone) && p.framesGone.includes(id)),
    pinnedBadges: (Array.isArray(p.pinnedBadges) ? p.pinnedBadges : [])
      .filter(name => BADGES.some(b => b.name === name)).slice(0, MAX_PINNED),
    cornerDecor: { ...d.cornerDecor, ...p.cornerDecor },
    cover: normalizeCover(p.cover),
    readDays: [...new Set([
      ...(Array.isArray(p.readDays) ? p.readDays : []),
      ...(Number.isFinite(p.lastReadAt) ? [dayKey(p.lastReadAt)] : []),
    ].filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x)))].sort(),
  };
}

/** 第一阶段存档 -> 第二阶段：所有积累原样带过来 */
function upgradeV1(old) {
  const oldNeed = { bamboo: [8, 18, 30], wisteria: [12, 28, 48], camellia: [16, 36, 64] };
  const books = (old.books ?? []).map(b => ({ ...b, loved: [...(b.faved ?? [])] }));
  const plants = (old.garden ?? []).filter(p => p && SPECIES[p.species]).map((p, i) => ({
    id: `p1-${i}`,
    species: p.species,
    stage: p.stage,
    growth: p.stage >= 3 ? 0
      : Math.floor(p.growth / oldNeed[p.species][p.stage] * SPECIES[p.species].need[p.stage]),
    bookId: books.find(b => b.title === p.bookTitle)?.id ?? null,
    bookTitle: p.bookTitle,
    plantedAt: p.plantedAt,
    slot: i < 8 ? i : null,   // 超出 8 盆的收进“我的物品”
  }));
  const cards = old.cards ?? [];
  return normalize({
    coins: old.coins, sunChars: old.sunChars,
    res: { dew: old.water, sun: old.sun, love: cards.length + cards.filter(c => c.noteRewarded).length, food: 0 },
    stats: old.stats, books, plants, cards,
    activeBook: old.activeBook, seeds: old.seeds, settings: old.settings,
  });
}

function readJSON(key) {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    // 数据损坏时先另存一份原文，不直接覆盖掉
    localStorage.setItem(`${key}.broken.${Date.now()}`, raw);
    return null;
  }
}

let state;
let paragraphs = [];   // 当前书的段落
let chapters = [];     // 当前书的章节 [{title, index}]
let openToken = 0;     // 防止快速换书时旧请求覆盖新书

const dayKey = t => new Date(t).toLocaleDateString('sv');

function downloadBlob(blob, name) {
  const link = el('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

let saveTimer = 0;
/** 连续滑动时不必每段都写盘 */
function saveSoon() {
  saveTimer ||= setTimeout(save, 800);
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  try { checkUnlocks(); } catch (e) { console.error('解锁检查出错，不影响存档', e); }
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state));
    return true;
  } catch (e) {
    toast('进度保存失败：浏览器存储空间不足，请先导出存档');
    return false;
  }
}

/** 读档；首次升级时把正文从 localStorage 搬到 IndexedDB */
async function loadState() {
  const current = readJSON(STATE_KEY);
  if (current) return normalize(current);
  const old = readJSON(V1_KEY);
  if (!old) return defaultState();

  const moved = [];
  for (const book of old.books ?? []) {
    const text = readJSON(v1BookKey(book.id));
    if (!text) continue;
    await DB.put('books', book.id, text);   // 写入成功后才删旧副本
    moved.push(book.id);
  }
  const next = upgradeV1(old);
  moved.forEach(id => localStorage.removeItem(v1BookKey(id)));
  localStorage.setItem(STATE_KEY, JSON.stringify(next));
  return next;                              // V1_KEY 保留作备份
}

/* =========================================================
 * 2. 小工具
 * ========================================================= */
const $ = sel => document.querySelector(sel);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, onClick, className = 'btn small') {
  const b = el('button', className, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

let toastTimer;
/** action：[按钮文字, 做什么]，用于撤销 */
function toast(msg, action) {
  const t = $('#toast');
  const close = () => t.classList.remove('show', 'act');
  t.textContent = msg;
  if (action) t.append(button(action[0], () => { close(); action[1](); }, 'toast-act'));
  t.classList.toggle('act', Boolean(action));
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(close, action ? 7000 : 2200);
}

const missingImages = new Set();

/** 占位 SVG 打底；imagePath 图片加载成功后替换它 */
function art(svg, imagePath) {
  const box = el('div', 'art');
  box.innerHTML = svg;   // 只接收代码内的静态 SVG
  if (imagePath && !missingImages.has(imagePath)) {
    const img = new Image();
    img.alt = '';
    img.onload = () => box.querySelector('svg')?.remove();
    img.onerror = () => { missingImages.add(imagePath); img.remove(); };
    img.src = imagePath;
    box.append(img);
  }
  return box;
}

/* =========================================================
 * 3. 导入与章节识别
 * ========================================================= */
function decodeText(buffer) {
  const b = new Uint8Array(buffer);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(buffer);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(buffer);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch (e) {
    return new TextDecoder('gb18030').decode(buffer); // 常见的 GBK 中文小说
  }
}

/** 按行切段；超长段落再按句末标点拆开 */
function splitParagraphs(text) {
  const out = [];
  for (const line of text.split(/\r\n|\r|\n/)) {
    const p = line.trim();
    if (!p) continue;
    if (p.length <= 500) { out.push(p); continue; }
    let buf = '';
    for (const s of p.match(/[^。！？!?…]+[。！？!?…”』」]*|[。！？!?…”』」]+/g)) {
      buf += s;
      if (buf.length >= 200) { out.push(buf.trim()); buf = ''; }
    }
    if (buf.trim()) out.push(buf.trim());
  }
  return out;
}

const NUM = '[0-9０-９零〇○一二两三四五六七八九十百千万]+';
const CHAPTER_PATTERNS = [
  // 第X章 / 回 / 卷，可带“正文”“【”前缀
  new RegExp(`^(?:正文\\s*)?[【\\[]?第\\s*${NUM}\\s*[章回卷](?![合头首想])`),
  // 节、部、集、篇容易出现在正文里（如“第一节课”），要求后面是分隔符或结尾
  new RegExp(`^(?:正文\\s*)?[【\\[]?第\\s*${NUM}\\s*(?:节|部分|部|集|篇)(?=$|[\\s:：、.．\\-—】\\]])`),
  /^chapter\s+(?:\d+|[ivxlc]+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i,
  /^[【\[]?(?:楔子|序章|序幕|序言|引子|前言|尾声|终章|后记|番外篇?|序)(?=$|[\s:：、.．\-—】\]（(0-9零一二三四五六七八九十])/,
];

const isHeading = line => line.length <= 40 && !/[。，；,;”]$/.test(line)
  && CHAPTER_PATTERNS.some(re => re.test(line));

function detectChapters(list) {
  const found = [];
  list.forEach((line, index) => { if (isHeading(line)) found.push({ title: line, index }); });
  // 文件开头的“目录页”会让同一标题出现两次且中间没有正文，去掉空的那份
  return found.filter((c, i) => !(found[i + 1]?.index === c.index + 1
    && found.slice(i + 1).some(o => o.title === c.title)));
}

/** 目录与章节奖励用的分段：[{title, start, end}] */
function chapterUnits() {
  const n = paragraphs.length;
  if (chapters.length >= 2) {
    const marks = chapters[0].index > 0 ? [{ title: '开篇', index: 0 }, ...chapters] : chapters;
    return marks.map((c, i) => ({ title: c.title, start: c.index, end: (marks[i + 1]?.index ?? n) - 1 }));
  }
  return Array.from({ length: Math.ceil(n / VIRTUAL_CHAPTER) }, (_, i) => {
    const start = i * VIRTUAL_CHAPTER, end = Math.min(n, start + VIRTUAL_CHAPTER) - 1;
    return { title: `第 ${i + 1} 部分（${start + 1}–${end + 1} 段）`, start, end };
  });
}

function hashText(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return `${str.length}-${(h >>> 0).toString(36)}`;
}

async function importFile(file) {
  let found;
  try {
    const [a, b] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
    found = a === 0x50 && b === 0x4b ? await readEpub(file) : { list: splitParagraphs(decodeText(await file.arrayBuffer())) };
  } catch (e) {
    return toast(`「${file.name}」打不开：${e.message}`);
  }
  if (!found.list.length) return toast('这个文件里没有读到文字');
  // 早先没认出 epub 时存下的乱码，用这次读到的正文换掉
  const broken = state.books.find(b => b.title === file.name && /\.epub$/i.test(b.title));
  const { id, isNew } = await addBook({ ...found, title: found.title || file.name.replace(/\.(txt|epub)$/i, '') }, broken?.id);
  if (!id) return toast('正文保存失败：浏览器存储空间不足或处于隐私模式');
  await openBook(id);
  toast(isNew ? `《${activeBook().title}》已入架，共 ${paragraphs.length} 段，识别到 ${chapters.length} 个章节` : '书架上已有此书，接着上次读');
}

/** 放上书架；正文相同的认作同一本。marks、map 来自 epub（章节与位置对照） */
async function addBook({ title, list, marks, map }, replace) {
  const hash = hashText(list.join('\n'));
  const existing = state.books.find(b => b.hash === hash);
  const id = existing?.id ?? replace ?? Date.now().toString(36);
  try {
    await DB.put('books', id, list);
    if (map) await DB.put('books', `${id}:toc`, { marks, map });
  } catch (e) {
    return {};
  }
  if (!existing) {
    const fresh = { id, title, hash, total: list.length, current: 0, read: [], faved: [], loved: [], doneChapters: [], lastRead: null, tally: null };
    const at = state.books.findIndex(b => b.id === id);
    if (at < 0) state.books.push(fresh);
    else state.books[at] = fresh;
  }
  return { id, isNew: !existing };
}

const activeBook = () => state.books.find(b => b.id === state.activeBook);

async function openBook(id) {
  const token = ++openToken;
  let list = [], extra = null;
  if (id) {
    try {
      list = (await DB.get('books', id)) ?? [];
      extra = await DB.get('books', `${id}:toc`);
    } catch (e) {
      toast('读取正文失败');
    }
  }
  if (token !== openToken) return;

  state.activeBook = id;
  paragraphs = list;
  chapters = extra?.marks?.length >= 2 ? extra.marks : detectChapters(list);
  selectedId = null;
  const book = activeBook();
  if (book) {
    settleChapters(book);
    if (list.length) book.genre ??= detectGenre(book.title, list);
    if (!list.length) toast('这本书的正文不在本机，重新导入同一个 txt 即可续读');
  }
  save();
  renderShelf();
  renderReader();
  renderWallet();
  if ($('#tab-garden').classList.contains('active')) renderGarden();
  scrollToCurrent();
  if (gifts.length) tellChapter(book, '之前读过的章节');
}

async function removeBook() {
  const book = activeBook();
  if (!book) return;
  if (!confirm(`把《${book.title}》移出书架？已获得的属性、植物和名场面卡都会保留。`)) return;
  state.books = state.books.filter(b => b !== book);
  await openBook(state.books[0]?.id ?? null);
  await DB.del('books', book.id);
  await DB.del('books', `${book.id}:toc`);
}

/* =========================================================
 * 4. 阅读推进与奖励（只增不减）
 * ========================================================= */
const isRead = (book, i) => book.read.some(([a, b]) => i >= a && i <= b);

function markRead(book, i) {
  const ranges = [...book.read, [i, i]].sort((x, y) => x[0] - y[0]);
  book.read = ranges.reduce((acc, r) => {
    const last = acc[acc.length - 1];
    if (last && r[0] <= last[1] + 1) last[1] = Math.max(last[1], r[1]);
    else acc.push([...r]);
    return acc;
  }, []);
}

/** 属性正向轻加成：数值只涨不跌，达标自动生效 */
const focusBonus = () => (state.stats.focus >= 3000 ? 3 : state.stats.focus >= 1500 ? 2 : state.stats.focus >= 500 ? 1 : 0);
const eruditionBonus = () => (state.stats.erudition >= 20000 ? 3 : state.stats.erudition >= 8000 ? 2 : state.stats.erudition >= 2000 ? 1 : 0);
const insightBonus = () => (state.stats.insight >= 100 ? { love: 1, coins: 2 } : state.stats.insight >= 40 ? { love: 1, coins: 1 } : state.stats.insight >= 10 ? { love: 0, coins: 1 } : { love: 0, coins: 0 });

const MILESTONES = [
  { pct: 10,  label: '初启篇章', coins: 5,  dew: 2 },
  { pct: 25,  label: '渐入佳境', coins: 8,  sun: 1 },
  { pct: 50,  label: '读过半程', coins: 12, sun: 2 },
  { pct: 75,  label: '意兴正浓', coins: 15, food: 1 },
  { pct: 100, label: '全卷通读', coins: 20, love: 1, food: 1 },
];

function checkMilestones(book) {
  if (!book || !paragraphs.length) return;
  if (!Array.isArray(book.milestones)) book.milestones = [];
  const readCount = book.read.reduce((n, [a, b]) => n + (b - a + 1), 0);
  const pct = readCount / paragraphs.length * 100;
  for (const m of MILESTONES) {
    if (pct < m.pct || book.milestones.includes(m.pct)) continue;
    book.milestones.push(m.pct);
    const parts = [];
    if (m.coins) { state.coins += m.coins; parts.push(`书币 +${m.coins}`); }
    if (m.dew)   { state.res.dew += m.dew; parts.push(`雨露 +${m.dew}`); }
    if (m.sun)   { state.res.sun += m.sun; parts.push(`阳光 +${m.sun}`); }
    if (m.love)  { state.res.love += m.love; parts.push(`爱心 +${m.love}`); }
    if (m.food)  { state.res.food += m.food; parts.push(`营养 +${m.food}`); }
    toast(`《${book.title}》${m.label}（${m.pct}%）· ${parts.join(' · ')}`);
    playSound('drop');
  }
}

/** 每段只结算一次 */
function reward(book, i) {
  if (isRead(book, i)) return;
  markRead(book, i);
  const chars = charsOf(paragraphs[i]);
  state.stats.focus += 5;
  state.stats.erudition += chars;
  state.coins += 1 + Math.floor(chars / 50) + eruditionBonus();
  state.res.dew += 1;
  state.sunChars += chars;
  state.res.sun += Math.floor(state.sunChars / SUN_PER_CHARS);
  state.sunChars %= SUN_PER_CHARS;
  // 每累计读满 500 字额外掉一滴晨露（专注高时再送阳光）
  state.dewChars = (state.dewChars || 0) + chars;
  if (state.dewChars >= 500) {
    const times = Math.floor(state.dewChars / 500);
    state.dewChars %= 500;
    state.res.dew += times;
    const fSun = focusBonus() * times;
    if (fSun) state.res.sun += fSun;
    toast(fSun ? `读满 ${times * 500} 字 · 晨露 +${times} · 专注额外阳光 +${fSun}` : `读满 ${times * 500} 字 · 晨露 +${times}`);
  }
  countToday(chars);
  meetCharacters(book, i);
  checkMilestones(book);
}

/** 章末段已读且本章读过八成 => 营养 +1、盲盒一个，每章一次 */
function settleChapters(book) {
  for (const { start, end } of chapterUnits()) {
    const len = end - start + 1;
    if (len < 3 || book.doneChapters.includes(start) || !isRead(book, end)) continue;
    const read = book.read.reduce((n, [a, b]) => n + Math.max(0, Math.min(b, end) - Math.max(a, start) + 1), 0);
    if (read < len * 0.8) continue;
    book.doneChapters.push(start);
    freshSeals.add(end);
    state.res.food += 1;
    gifts.push(openBox());
  }
}

/** 往后走 = 读完了当前这一段；用手滑动时走 reading.js 的 follow */
function goTo(index, scroll = true) {
  const book = activeBook();
  if (!book || !paragraphs.length) return;
  const from = book.current;
  if (index > from && !isRead(book, from)) collect(book, [from]);
  if (index >= paragraphs.length) toast('已读到末尾，余味悠长');
  moveTo(index, scroll);
  turnChapter(book, from);
  if (book.current !== from) playSound('page');
  checkFinish(book);
}

/** 记下停在哪里、哪天读的 */
function arrive(book, index) {
  book.current = Math.max(0, Math.min(index, paragraphs.length - 1));
  state.profile.lastReadAt = Date.now();
  const today = dayKey(Date.now());
  if (!state.profile.readDays.includes(today)) state.profile.readDays.push(today);
}

/** 只移动位置，不结算；jump 用于目录跳转，直接到位 */
function moveTo(index, scroll = true, jump = false) {
  const book = activeBook();
  arrive(book, index);
  save();
  const here = book.current >= view[0] && book.current < view[1];
  if (here) updateReader();
  else renderReader();
  renderWallet();
  if (scroll) settle({ animate: here && !jump, force: jump });
  else { placeMark(); paint(); }
}

/** 回到阅读页、换书时直接到位 */
function scrollToCurrent() {
  if (document.body.dataset.tab !== 'read') return;
  measure();
  settle({ force: true });
}

function renderShelf() {
  const select = $('#book-select');
  select.replaceChildren(...state.books.map(b => new Option(b.title, b.id)));
  if (!state.books.length) select.add(new Option('书架空空', ''));
  select.value = state.activeBook ?? '';
  $('#btn-remove-book').disabled = !activeBook();
  $('#btn-toc').disabled = !activeBook() || !paragraphs.length;
}

const DIALOG = /(“[^”]*(?:”|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]+")/;

/** 对白单独包一层，是否着色由 body.hl-dialog 决定，开关时无需重新渲染 */
function fillParagraph(p, text) {
  text.split(DIALOG).forEach((part, i) => {
    if (part) p.append(i % 2 ? el('span', 'say', part) : part);
  });
}

function makeRows(from, to) {
  const headings = new Set(chapters.map(c => c.index));
  return Array.from({ length: to - from }, (_, k) => {
    const p = el('p', headings.has(from + k) ? 'para heading' : 'para');
    fillParagraph(p, paragraphs[from + k]);
    p.dataset.index = from + k;
    return p;
  });
}

/** 长篇只渲染当前段附近的一截，滚到边上由 stretch 接着补 */
function renderReader() {
  const book = activeBook();
  const box = $('#paragraphs');
  $('#progress').hidden = !book || !paragraphs.length;
  $('#book-title').textContent = book ? book.title : '';
  $('#chapter-hint').textContent = '';
  if (!book || !paragraphs.length) {
    view = [0, 0];
    box.replaceChildren(el('p', 'empty', '点击左上角「导入」，挑一本书，慢慢读。'));
  } else {
    view = [Math.max(0, book.current - FIRST_ROWS[0]), Math.min(paragraphs.length, book.current + FIRST_ROWS[1])];
    box.replaceChildren(...makeRows(...view));
  }
  $('#book-title').hidden = view[0] > 0;   // 书名只在全书开头出现
  measure();
  updateReader();
  placeMark(true);
}

/** 「藏」印：默认在当前段，鼠标移到别段就跟过去 */
function placeFav(index) {
  const old = $('.fav-btn'), p = $(`.para[data-index="${index}"]`);
  if (old && old.parentNode === p) return;
  old?.remove();
  if (!p || activeBook().faved.includes(index)) return;
  const fav = button('藏', e => {
    e.stopPropagation();
    favorite(index);
  }, 'fav-btn');
  fav.title = '收藏名场面（F）';
  fav.setAttribute('aria-label', '收藏名场面');
  p.append(fav);
}

function updateReader() {
  const book = activeBook();
  if (!book || !paragraphs.length) return;
  const faved = new Set(book.faved);
  for (const p of $('#paragraphs').children) {
    const i = Number(p.dataset.index);
    p.classList.toggle('current', i === book.current);
    p.classList.toggle('read', i !== book.current && isRead(book, i));
    p.classList.toggle('faved', faved.has(i));
    p.title = faved.has(i) ? '已收入名场面卡册' : '';
  }
  placeFav(book.current);
  $('#chapter-hint').textContent = chapterUnits().findLast(u => u.start <= book.current)?.title ?? '';
  const readCount = book.read.reduce((n, [a, b]) => n + b - a + 1, 0);
  $('#progress-fill').style.width = `${readCount / paragraphs.length * 100}%`;
  $('#progress-text').textContent = `第 ${book.current + 1} / ${paragraphs.length} 段 · 已读 ${readCount}`;
  const { day, chars } = state.today;
  $('#progress-today').textContent = chars && day === dayKey(Date.now()) ? `今日 ${chars.toLocaleString('zh-CN')} 字` : '';
  const back = $('#btn-back'), away = book.lastRead !== null && Math.abs(book.current - book.lastRead) > 12;
  back.hidden = !away;
  if (away) back.textContent = `回到读到的第 ${book.lastRead + 1} 段 ${book.lastRead > book.current ? '↓' : '↑'}`;
  sealChapters(book);
}

function renderWallet() {
  $('#w-coins').textContent = state.coins;
  for (const key of ['dew', 'sun', 'love', 'food']) $(`#w-${key}`).textContent = state.res[key];
}

/* =========================================================
 * 5. 章节目录抽屉
 * ========================================================= */
function openToc() {
  const book = activeBook();
  if (!book || !paragraphs.length) return;
  const units = chapterUnits();
  const now = units.findLastIndex(u => u.start <= book.current);
  $('#toc-note').textContent = chapters.length >= 2
    ? `共 ${units.length} 节` : '未识别到章节标题，按每 50 段分部';
  $('#toc-list').replaceChildren(...units.map((u, i) => {
    const li = el('li');
    const b = button(u.title, () => {
      closeToc();
      jumpTo(u.start);
    }, `toc-item${i === now ? ' current' : ''}${book.doneChapters.includes(u.start) ? ' done' : ''}`);
    li.append(b);
    return li;
  }));
  document.body.classList.add('toc-open');
  $('#toc-list .current')?.scrollIntoView({ block: 'center' });
  $('#toc-list .current')?.focus({ preventScroll: true });
}

const closeToc = () => document.body.classList.remove('toc-open');

/** 跳章：不结算奖励，原来读到的地方记着，可以一键回去 */
function jumpTo(index) {
  const book = activeBook();
  book.lastRead ??= book.current;
  moveTo(index, true, true);
}

function stepChapter(delta) {
  const book = activeBook();
  if (!book || !paragraphs.length) return;
  const units = chapterUnits();
  const next = units[units.findLastIndex(u => u.start <= book.current) + delta];
  if (!next) return toast(delta > 0 ? '已是最后一章' : '已是第一章');
  jumpTo(next.start);
}

/* =========================================================
 * 6. 名场面卡册
 * ========================================================= */
function favorite(index = activeBook()?.current) {
  const book = activeBook();
  if (!book || !paragraphs.length || book.faved.includes(index)) return;
  state.cards.unshift({
    id: `${Date.now().toString(36)}-${index}`,
    bookId: book.id,
    bookTitle: book.title,
    index,
    text: paragraphs[index],
    note: '',
    noteRewarded: false,
    createdAt: Date.now(),
    imagePath: CARD_IMAGE,
  });
  book.faved.push(index);
  let msg = '已收入卡册';
  if (!book.loved.includes(index)) {   // 同一段只奖励一次
    book.loved.push(index);
    state.sceneCount += 1;
    state.stats.insight += 10;
    state.coins += 3;
    state.res.love += 1;
    msg += ' · 洞察力 +10 · 爱心 +1 · 书币 +3';
  }
  save();
  updateReader();
  renderWallet();
  playSound('stamp');
  toast(msg);
}

function editNote(card) {
  const note = prompt('写一句批注：', card.note);
  if (note === null) return;
  card.note = note.trim();
  if (card.note && !card.noteRewarded) {
    card.noteRewarded = true;
    state.stats.insight += 5;
    state.coins += 2;
    state.res.love += 1;
    toast('批注已记下 · 洞察力 +5 · 爱心 +1 · 书币 +2');
  }
  save();
  renderCards();
  renderWallet();
}

function editCardImage(card) {
  const path = prompt('配图路径（例如 assets/cards/scene-01.png）：', card.imagePath);
  if (path === null) return;
  card.imagePath = path.trim() || CARD_IMAGE;
  missingImages.delete(card.imagePath);
  save();
  renderCards();
}

function deleteCard(card) {
  if (!confirm('从卡册中移除这张卡？（已获得的属性不会减少）')) return;
  state.cards = state.cards.filter(c => c !== card);
  if (card.picId) DB.del('assets', card.picId).catch(() => {});
  const book = state.books.find(b => b.id === card.bookId);
  if (book) book.faved = book.faved.filter(i => i !== card.index);
  save();
  renderCards();
  updateReader();
}

let cardFilter = '';

function pickCard() {
  if (!state.cards.length) return toast('还没有收藏的句子，读到心动处点一下「藏」印');
  const pool = state.cards.filter(c => !cardFilter || c.bookId === cardFilter);
  const others = pool.filter(c => c.text !== $('#pick-text').textContent);
  const card = (others.length ? others : pool)[Math.random() * (others.length || pool.length) | 0];
  $('#pick-text').textContent = card.text;
  $('#pick-note').textContent = card.note ? `批注：${card.note}` : '';
  $('#pick-source').textContent = `《${card.bookTitle}》 · ${new Date(card.createdAt).toLocaleDateString('zh-CN')}`;
  if (!$('#pick').open) $('#pick').showModal();
}

function renderCards() {
  const box = $('#cards');
  const books = new Map(state.cards.map(c => [c.bookId, c.bookTitle]));
  if (!books.has(cardFilter)) cardFilter = '';
  const select = $('#card-filter');
  select.replaceChildren(new Option('全部书目', ''), ...[...books].map(([id, title]) => new Option(title, id)));
  select.value = cardFilter;
  if (!state.cards.length) {
    box.replaceChildren(el('p', 'empty', '还没有名场面。读到心动处，点一下段落旁的「藏」印。'));
    return;
  }
  const cg = svgWrap(`<rect width="300" height="130" fill="#d9cdae"/>
    <circle cx="190" cy="54" r="17" fill="#f6e8ba"/>
    <path d="M0 98 Q50 56 112 86 Q150 104 196 78 Q246 56 300 88 V130 H0Z" fill="#96a58a"/>
    <path d="M0 116 Q70 86 142 108 Q214 130 300 100 V130 H0Z" fill="#647865"/>`,
    'preserveAspectRatio="xMidYMax slice"', '0 0 300 130');
  box.replaceChildren(...state.cards.filter(c => !cardFilter || c.bookId === cardFilter).map(card => {
    const node = el('div', 'card');
    node.dataset.art = state.cards.indexOf(card) % 6 + 1;   // 皮肤可据此轮换默认配图
    const body = el('div', 'card-body');
    body.append(el('blockquote', '', card.text));
    if (card.note) body.append(el('p', 'note', card.note));
    body.append(el('small', '', `《${card.bookTitle}》 · ${new Date(card.createdAt).toLocaleString('zh-CN')}`));
    const actions = el('div', 'card-actions');
    actions.append(
      button(card.note ? '改批注' : '写批注', () => editNote(card)),
      button('配图', () => editCardImage(card)),
      button('移除', () => deleteCard(card)),
    );
    const pic = art(cg, card.imagePath);
    if (typeof paintCardPic === 'function') paintCardPic(card, pic);   // 角色墙上配的图，卡册里也用
    node.append(pic, body, actions);
    return node;
  }));
}

/* =========================================================
 * 7. 排版设置（只由用户手动改动，与等级无关）
 * ========================================================= */
let fontList = [];              // 上传过的字体 [{id, name}]；文件和名字都在 IndexedDB，键名以 font 开头
const loadedFonts = new Set();
const fontFamily = id => `yuedu-${id.replace(/\W/g, '-')}`;
const fontName = file => file.replace(/\.(ttf|otf|woff2?)$/i, '');

function inkFor(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return r * .299 + g * .587 + b * .114 > 140 ? '#3b332a' : '#d8d3c6';
}

/** 两个颜色的对比度，1 到 21 */
function contrast(a, b) {
  const lum = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [.2126, .7152, .0722][i], 0);
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + .05) / (lo + .05);
}

function fontStack(s) {
  if (s.font === 'local' && s.localFont) return `"${s.localFont.replace(/["\\]/g, '')}", ${FONTS.song}`;
  if (fontList.some(f => f.id === s.font)) return `"${fontFamily(s.font)}", ${FONTS.song}`;
  return FONTS[s.font] ?? FONTS.song;
}

const SLIDERS = {
  size: v => v, line: v => v.toFixed(1), paraGap: v => v.toFixed(1), letter: v => v.toFixed(2),
  width: v => v, veil: v => `${v}%`, bright: v => `${v}%`, pageY: v => `${v}%`,
};
const CHECKS = ['justify', 'indent', 'spotlight', 'dialog', 'card', 'sound', 'motion', 'lyric', 'spread', 'bgTile'];

function applySettings() {
  const s = state.settings;
  const root = document.documentElement;
  root.dataset.theme = s.theme;
  root.style.setProperty('--read-font', fontStack(s));
  root.style.setProperty('--read-size', `${s.size}px`);
  root.style.setProperty('--read-line', s.line);
  root.style.setProperty('--read-width', `${s.width}px`);
  root.style.setProperty('--bright', s.bright / 100);
  root.style.setProperty('--page-y', `${s.pageY}%`);
  root.style.setProperty('--para-gap', `${s.paraGap}em`);
  root.style.setProperty('--letter', `${s.letter}em`);
  root.style.setProperty('--align', s.justify ? 'justify' : 'left');
  root.style.setProperty('--indent', s.indent ? '2em' : '0');
  document.body.classList.toggle('spotlight', s.spotlight);
  document.body.classList.toggle('hl-dialog', s.dialog);
  document.body.classList.toggle('paper-card', s.card);
  document.body.classList.toggle('no-motion', !s.motion);
  document.body.classList.toggle('lyric', s.lyric);
  document.body.classList.toggle('spread', s.spread);
  if (!s.spread) document.body.classList.remove('away');
  renderPage();
  for (const key of CHECKS) $(`#set-${key}`).checked = s[key];
  document.querySelectorAll('.swatch').forEach(b => b.setAttribute('aria-pressed', b.dataset.bg === s.bg));
  if (s.bg) {
    root.style.setProperty('--read-bg', s.bg);
    root.style.setProperty('--read-ink', PAPERS.find(p => p[1] === s.bg)?.[2] ?? inkFor(s.bg));
  } else {
    root.style.removeProperty('--read-bg');
    root.style.removeProperty('--read-ink');
  }
  if (s.ink) root.style.setProperty('--read-ink', s.ink);
  const paper = s.bg ?? SKINS.find(k => k.id === s.theme).bg, picture = document.body.classList.contains('has-page') || document.body.classList.contains('has-bg');
  document.querySelectorAll('#inks .swatch').forEach(b => {
    b.setAttribute('aria-pressed', b.dataset.ink === (s.ink ?? ''));
    b.style.background = b.dataset.ink && contrast(b.dataset.ink, paper) < 3 ? (contrast(b.dataset.ink, '#26252b') >= 3 ? '#26252b' : '#f4ecdc') : paper;
    b.style.color = b.dataset.ink || (PAPERS.find(p => p[1] === s.bg)?.[2] ?? inkFor(paper));
  });
  $('#set-ink').value = s.ink ?? PAPERS.find(p => p[1] === s.bg)?.[2] ?? inkFor(paper);
  $('#ink-note').textContent = !s.ink || contrast(s.ink, paper) >= 3 ? '' : picture ? '遮罩用的是纸色，浅字配深纸色更清楚' : '和现在的纸色太接近，换个深浅相反的纸色会更清楚';

  const select = $('#set-font');
  select.querySelectorAll('[data-custom]').forEach(o => o.remove());
  const addOption = (value, label) => {
    const o = new Option(label, value);
    o.dataset.custom = '';
    select.add(o);
  };
  if (s.localFont) addOption('local', `本机：${s.localFont}`);
  fontList.forEach(f => addOption(f.id, f.name));
  $('#btn-font-del').hidden = !fontList.some(f => f.id === s.font);

  for (const key of ['theme', 'font']) $(`#set-${key}`).value = s[key];
  for (const [key, format] of Object.entries(SLIDERS)) {
    $(`#set-${key}`).value = s[key];
    $(`#out-${key}`).textContent = format(s[key]);
  }
  $('#set-localFont').value = s.localFont;
  $('#set-bg').value = s.bg ?? SKINS.find(k => k.id === s.theme).bg;
}

function changeSettings(patch) {
  Object.assign(state.settings, patch);
  keepTune(patch);
  applySettings();
  relayout();          // 调整版式时当前段停在原处，方便对比
  save();
}

/** 载入一款上传过的字体；只有用到的才解析 */
async function loadFont(id) {
  if (loadedFonts.has(id)) return;
  const record = await DB.get('assets', id);
  const face = new FontFace(fontFamily(id), await record.blob.arrayBuffer());
  document.fonts.add(await face.load());
  loadedFonts.add(id);
}

async function loadAssets() {
  try {
    const ids = (await DB.keys('assets')).filter(key => /^font(:|$)/.test(key));   // 旧版只存一款，键名就叫 font
    fontList = [];
    for (const id of ids) fontList.push({ id, name: fontName((await DB.get('assets', id)).name) });
    const s = state.settings;
    if (s.font === 'file') s.font = 'font';
    if (fontList.some(f => f.id === s.font)) await loadFont(s.font);
    else if (!FONTS[s.font] && s.font !== 'local') s.font = 'song';
    await loadPages();
    showAvatar(await DB.get('assets', 'avatar'));
    showCover(await DB.get('assets', 'cover'));
    renderCover();
  } catch (e) {
    toast('自定义字体、背景图或头像载入失败');
  }
}

async function pickFont(id) {
  try {
    if (fontList.some(f => f.id === id)) await loadFont(id);
  } catch (e) {
    applySettings();
    return toast('这款字体没能载入，可以移除后重新上传');
  }
  changeSettings({ font: id });
}

/** 传过的字体都留在列表里，同名的不重复存 */
async function uploadFonts(files) {
  let last = null;
  const failed = [];
  for (const [i, file] of files.entries()) {
    const name = fontName(file.name), known = fontList.find(f => f.name === name);
    if (known) { last = known.id; continue; }
    const id = `font:${Date.now().toString(36)}${i}`;
    try {
      document.fonts.add(await new FontFace(fontFamily(id), await file.arrayBuffer()).load());   // 先确认能解析，再保存
      loadedFonts.add(id);
      await DB.put('assets', id, { name: file.name, blob: file });
      fontList.push({ id, name });
      last = id;
    } catch (e) {
      failed.push(file.name);
    }
  }
  if (last) await pickFont(last);
  toast(failed.length ? `没能载入：${failed.join('、')}` : `已启用「${fontList.find(f => f.id === last).name}」，以后都在字体列表里`);
}

async function removeFont() {
  const font = fontList.find(f => f.id === state.settings.font);
  if (!font || !confirm(`把「${font.name}」从字体列表移除？`)) return;
  await DB.del('assets', font.id);
  fontList = fontList.filter(f => f !== font);
  changeSettings({ font: 'song' });
}

function onFile(selector, handler) {
  $(selector).addEventListener('change', e => {
    const file = e.target.files[0];
    if (file) handler(file);
    e.target.value = '';
  });
}

function bindSettings() {
  for (const key of ['theme', 'font', 'bg', ...Object.keys(SLIDERS)]) {
    $(`#set-${key}`).addEventListener('input', e => {
      if (key === 'theme') return useSkin({ theme: e.target.value, customSkin: null });
      if (key === 'font') return pickFont(e.target.value);
      changeSettings({ [key]: key in SLIDERS ? Number(e.target.value) : e.target.value });
    });
  }
  for (const key of CHECKS) {
    $(`#set-${key}`).addEventListener('change', e => {
      changeSettings({ [key]: e.target.checked });
      if (key === 'sound') playSound('drop');   // 打开时试听一下
    });
  }
  $('#swatches').replaceChildren(...PAPERS.map(([name, bg, ink]) => {
    const b = button(name, () => changeSettings({ bg }), 'swatch');
    b.dataset.bg = bg;
    b.style.background = bg;
    b.style.color = ink;
    return b;
  }));
  $('#inks').replaceChildren(...INKS.map(([name, ink]) => {
    const b = button(name, () => changeSettings({ ink }), 'swatch');
    b.dataset.ink = ink ?? '';
    return b;
  }));
  $('#set-ink').addEventListener('input', e => changeSettings({ ink: e.target.value }));
  const applyLocal = () => {
    const name = $('#set-localFont').value.trim();
    changeSettings({ localFont: name, font: name ? 'local' : 'song' });
    if (name) toast('已应用；若字形没变，说明本机没有这个名称的字体');
  };
  $('#btn-local-font').addEventListener('click', applyLocal);
  $('#set-localFont').addEventListener('keydown', e => { if (e.key === 'Enter') applyLocal(); });
  $('#font-input').addEventListener('change', async e => {
    const files = [...e.target.files];
    e.target.value = '';
    if (files.length) await uploadFonts(files);
  });
  $('#btn-font-del').addEventListener('click', removeFont);
  bindPages();
  $('#btn-bg-reset').addEventListener('click', () => changeSettings({ bg: null }));
  $('#btn-settings').addEventListener('click', () => toggleSettings());
  $('#btn-settings-close').addEventListener('click', () => toggleSettings(false));
  // 点浮层外面收起；这一下点击只用来收起，不会顺带推进段落
  document.addEventListener('click', e => {
    if ($('#settings').hidden || e.target.closest('#settings, #btn-settings')) return;
    toggleSettings(false);
    if (e.target.closest('#paragraphs')) e.stopPropagation();
  }, true);
}

/** 真正看得见的高度：几种量法取最小的（双指放大时不算） */
function measureView() {
  const v = window.visualViewport;
  const h = Math.min(innerHeight, document.documentElement.clientHeight || innerHeight, v ? v.height * v.scale : innerHeight);
  document.documentElement.style.setProperty('--view-h', `${Math.round(h)}px`);
}

function toggleSettings(open = $('#settings').hidden) {
  if (open) measureView();
  $('#settings').hidden = !open;
  $('#btn-settings').setAttribute('aria-expanded', open);
  if (!open && document.activeElement?.closest('#settings')) document.activeElement.blur();
}

/* ---------- 沉浸模式 ---------- */
function setZen(on) {
  if (on && document.body.dataset.tab !== 'read') return;
  if (on === document.body.classList.contains('zen')) return;
  toggleSettings(false);
  document.activeElement?.blur();
  document.body.classList.toggle('zen', on);
  document.body.classList.remove('peek-top', 'peek-bottom', 'away');
  scrollToCurrent();
  if (on) toast('沉浸模式 · 按 Z 或 Esc 退出');
}
const toggleZen = () => setZen(!document.body.classList.contains('zen'));

/** 沉浸时鼠标靠近上下边缘才浮出工具 */
function peek(e) {
  const body = document.body.classList;
  if (body.contains('away') && (e.clientY < 36 || e.clientY > innerHeight - 28)) { setAway(false); paint(); }
  if (!body.contains('zen')) return;
  const headBottom = $('.read-head').getBoundingClientRect().bottom;
  const busy = document.activeElement?.closest('.read-head');   // 下拉框展开中
  body.toggle('peek-top', Boolean(busy) || e.clientY < (body.contains('peek-top') ? headBottom + 16 : 48));
  body.toggle('peek-bottom', e.clientY > innerHeight - (body.contains('peek-bottom') ? 80 : 40));
}

/* =========================================================
 * 8. 存档导出 / 导入
 * ========================================================= */
/** 除字体外要随存档走的固定几张图；书页背景见 myPages，角色卡和名场面的图由 pictureKeys 给出 */
const LOCAL_IMAGES = ['avatar', 'cover'];

const toDataURL = blob => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

function fromDataURL(url) {
  const [head, body] = url.split(',');
  const bytes = Uint8Array.from(atob(body), c => c.charCodeAt(0));
  return new Blob([bytes], { type: head.slice(5).split(';')[0] });
}

async function exportSave() {
  const data = { app: 'yuedu', version: 2, exportedAt: new Date().toISOString(), state, books: {}, assets: {} };
  try {
    const wRaw = localStorage.getItem('shuzhai_world_v1');
    if (wRaw) data.worldData = JSON.parse(wRaw);
  } catch {}
  try {
    const sRaw = localStorage.getItem('shuzhai_styles_v1');
    if (sRaw) data.styleLibrary = JSON.parse(sRaw);
  } catch {}
  for (const b of state.books) {
    for (const key of [b.id, `${b.id}:toc`]) {
      const text = await DB.get('books', key);
      if (text) data.books[key] = text;
    }
  }
  const font = fontList.find(f => f.id === state.settings.font);   // 字体很大，只带正在用的这一款
  const worldAssetKeys = [];
  if (data.worldData && typeof data.worldData === 'object') {
    for (const sc of data.worldData.scenes ?? []) if (sc?.imageAssetId) worldAssetKeys.push(sc.imageAssetId);
    for (const it of data.worldData.items ?? []) if (it?.iconAssetId) worldAssetKeys.push(it.iconAssetId);
    for (const bg of Object.values(data.worldData.mapBgs ?? {})) if (typeof bg === 'string' && bg) worldAssetKeys.push(bg);
  }
  const assetKeys = [...new Set([...(font ? [font.id] : []), ...LOCAL_IMAGES, ...myPages.map(p => p.id), ...pictureKeys(state), ...worldAssetKeys])];
  for (const key of assetKeys) {
    const record = await DB.get('assets', key);
    if (record) data.assets[key] = { name: record.name, data: await toDataURL(record.blob) };
  }
  downloadBlob(new Blob([JSON.stringify(data)], { type: 'application/json' }), `书斋存档-${dayKey(Date.now())}.json`);
  toast('存档已导出（含角色卡、场景、物件与画风串）');
}

async function importSave(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch (e) { /* 下面统一提示 */ }
  if (data?.app !== 'yuedu' || data.version !== 2 || !Array.isArray(data.state?.books)) {
    return toast('这不是本阅读器导出的存档文件');
  }
  if (!confirm(`用 ${new Date(data.exportedAt).toLocaleString('zh-CN')} 的存档覆盖当前进度、花圃和卡册？\n建议先导出一份当前存档。`)) return;

  try {
    // 先写大件，全部成功后才替换进度
    for (const [id, text] of Object.entries(data.books ?? {})) await DB.put('books', id, text);
    const keys = Object.keys(data.assets ?? {});
    const pictures = keys.filter(key => key === 'bg' || /^(pic|ref|bg):[\w-]+$/.test(key));
    for (const key of [...LOCAL_IMAGES, ...pictures]) {
      const a = data.assets?.[key];   // 存档里没有的，保留这台电脑上现有的
      if (a) await DB.put('assets', key, { name: a.name, blob: fromDataURL(a.data) });
    }
    // 存档里的字体并进这台电脑的字体列表
    const key = keys.find(k => /^font(:[\w-]+)?$/.test(k)), a = data.assets?.[key];
    if (a) {
      const id = fontList.find(f => f.name === fontName(a.name))?.id ?? `font:${Date.now().toString(36)}`;
      await DB.put('assets', id, { name: a.name, blob: fromDataURL(a.data) });
      if (data.state.settings) data.state.settings.font = id;
    }
    localStorage.setItem(`${STATE_KEY}.before-import`, JSON.stringify(state));
    localStorage.setItem(STATE_KEY, JSON.stringify(normalize(data.state)));
    if (data.worldData && typeof data.worldData === 'object') {
      localStorage.setItem('shuzhai_world_v1', JSON.stringify(data.worldData));
    }
    if (Array.isArray(data.styleLibrary)) {
      localStorage.setItem('shuzhai_styles_v1', JSON.stringify(data.styleLibrary));
    }
  } catch (e) {
    return toast('导入失败，当前进度未改动');
  }
  location.reload();
}

/* =========================================================
 * 9. 事件与启动
 * ========================================================= */
function switchTab(name) {
  document.body.dataset.tab = name;
  document.body.classList.remove('away');
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === `tab-${name}`));
  closeToc();
  toggleSettings(false);
  if (name !== 'read') setZen(false);
  if (name === 'garden') renderGarden();
  if (name === 'cards') renderCards();
  if (name === 'chars') renderCharacters();
  if (name === 'scenes') renderScenes();
  if (name === 'read') return scrollToCurrent();
  window.scrollTo(0, 0);
  releaseSlips();
}

function bindEvents() {
  document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => switchTab(t.dataset.tab)));
  onFile('#file-input', importFile);
  onFile('#save-input', importSave);
  $('#btn-export').addEventListener('click', () => exportSave().catch(() => toast('导出失败')));
  $('#book-select').addEventListener('change', e => { openBook(e.target.value); e.target.blur(); });
  $('#btn-remove-book').addEventListener('click', removeBook);
  $('#btn-toc').addEventListener('click', openToc);
  $('#btn-toc-close').addEventListener('click', closeToc);
  $('#toc-mask').addEventListener('click', closeToc);
  $('#btn-prev').addEventListener('click', () => goTo(activeBook().current - 1));
  $('#btn-next').addEventListener('click', stepOn);
  $('#paragraphs').addEventListener('click', e => {
    const p = e.target.closest('.para');
    // 拖选文字时不跳段
    if (p && !String(getSelection()) && !pickerJustClosed()) goTo(Number(p.dataset.index), state.settings.lyric);
  });
  $('#card-filter').addEventListener('change', e => { cardFilter = e.target.value; renderCards(); });
  $('#btn-pick').addEventListener('click', pickCard);
  $('#btn-pick-again').addEventListener('click', pickCard);
  $('#btn-zen').addEventListener('click', toggleZen);
  $('#zen-exit').addEventListener('click', () => setZen(false));
  document.addEventListener('mousemove', peek);
  document.addEventListener('keydown', onKey);
}

function onKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  // Esc 逐层收起：目录 → 排版浮层 → 沉浸模式
  if (key === 'Escape') {
    if (document.body.classList.contains('toc-open')) closeToc();
    else if (!$('#settings').hidden) toggleSettings(false);
    else setZen(false);
    return;
  }
  if (document.body.dataset.tab !== 'read' || e.target.closest('input, select, textarea')) return;
  if (key === 't') {
    if (!e.repeat) document.body.classList.contains('toc-open') ? closeToc() : openToc();
    return;
  }
  if (document.body.classList.contains('toc-open')) return;
  if (key === 'z') {
    if (!e.repeat) toggleZen();
    return;
  }
  if (!activeBook()) return;
  if (key === ' ' && e.target.closest('button')) return;
  const step = { ArrowDown: 1, ArrowRight: 1, ' ': 1, ArrowUp: -1, ArrowLeft: -1 }[key];
  if (step) {
    e.preventDefault();
    if (step < 0) return goTo(activeBook().current - 1);
    if (scrollY > 60) setAway(true);
    stepOn();
  } else if (key === '[' || key === ']') {
    stepChapter(key === ']' ? 1 : -1);
  } else if (key === 'f') {
    favorite();
  }
}

async function boot() {
  measureView();
  addEventListener('resize', measureView);
  window.visualViewport?.addEventListener('resize', measureView);
  // 顶栏在窄屏会换行，工具条吸顶位置跟着它走
  new ResizeObserver(() => document.documentElement.style.setProperty('--top-h', `${$('.topbar').offsetHeight}px`))
    .observe($('.topbar'));
  new ResizeObserver(() => {
    const height = $('.read-head').offsetHeight;
    if (height) document.documentElement.style.setProperty('--head-h', `${height}px`);
  }).observe($('.read-head'));
  try {
    state = await loadState();
  } catch (e) {
    // 迁移失败时不写任何数据，旧存档原样保留
    $('#paragraphs').replaceChildren(el('p', 'empty',
      '无法打开本地数据库（可能处于隐私模式或磁盘已满）。原有进度未改动，请处理后刷新。'));
    return;
  }
  navigator.storage?.persist?.().catch(() => {});
  bindSettings();
  bindEvents();
  bindGarden();
  bindProfile();
  bindSkins();
  bindReport();
  bindReading();
  bindCharacters();
  bindStudio();
  bindAI();
  bindReadest();
  await loadAssets();
  applySettings();
  renderWallet();
  renderUserEntry();
  await openBook(state.activeBook);
}

boot();

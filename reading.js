'use strict';

/* =========================================================
 * 歌词式阅读：屏幕中间整片一直清楚，只有快离开顶部和刚从底部
 * 进来的字慢慢淡出淡入。滚动时不闪、不跳，久看不累。
 * 滚轮、触屏和方向键都能推进；滑过的段落按阅读速度认作读过，
 * 一扫而过的不算，也不扣什么。
 * ========================================================= */
const READ_PACE = 40;      // 每秒最多认作读过的字数，约 2400 字/分
const PACE_POOL = 1200;    // 停着读时最多攒下的字数，够一次滑过一整屏
const GLANCE_MS = 300;     // 在屏幕上停留不到这么久的段落不算读过
const MOVE_MS = 520;
const FAINT = .08;         // 屏幕边缘的浓淡
const FADE = [.15, .24];   // 顶部、底部各留多高的一段用来淡，占可见高度
const FIRST_ROWS = [60, 140], MORE_ROWS = 120;   // 只渲染当前段附近的一截，滚到边上再补

const calm = () => !state.settings.motion || matchMedia('(prefers-reduced-motion: reduce)').matches;
const onPage = () => document.body.dataset.tab === 'read' && rows.length > 0;
const charsOf = text => text.replace(/\s/g, '').length;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

let view = [0, 0];         // 已渲染的段落 [起, 止)
let rows = [];             // 它们在文档里的位置 {node, index, top, bottom, o 浓淡, seen 何时出现在屏幕上}
const flow = {
  y: -1, last: 0, turn: 0, down: true, raf: 0, tick: 0, wait: 0, rest: 0,   // 滚动
  pool: PACE_POOL, at: 0,                                          // 阅读速度
  head: 0, foot: 0, line: 0, lead: 0, tail: 0, limit: 0, height: 0, width: 0, paper: 0,
};
const rowNow = () => rows.find(r => r.index === activeBook()?.current);

/* ---------- 版面 ---------- */
/** 可见区域与阅读线；书的开头和结尾滚不到线上，让线自己迎过去 */
function frame() {
  const body = document.body.classList, bars = !body.contains('zen') && !body.contains('away');
  flow.head = bars ? $('.topbar').offsetHeight + $('.read-head').offsetHeight : 0;
  flow.foot = innerHeight - (bars ? $('#progress').offsetHeight : 0);
  flow.line = Math.max(flow.head + 56, innerHeight * .34);
  flow.limit = Math.max(0, document.documentElement.scrollHeight - innerHeight);
  flow.lead = rows.length && view[0] === 0 ? Math.max(0, flow.line - rows[0].top) : 0;
  flow.tail = rows.length && view[1] === paragraphs.length ? Math.max(0, rows.at(-1).top - flow.limit - flow.line) : 0;
}

function measure() {
  const box = $('#paragraphs'), base = box.getBoundingClientRect().top + scrollY;
  const old = new Map(rows.map(r => [r.node, r]));
  rows = [...box.querySelectorAll('.para')].map(node => {
    const top = base + node.offsetTop;
    return { ...old.get(node), node, index: Number(node.dataset.index), top, bottom: top + node.offsetHeight };
  });
  flow.height = box.offsetHeight;
  flow.width = innerWidth;
  frame();
}

const near = () => Math.min(flow.lead, flow.limit / 2);
const far = () => Math.min(flow.tail, flow.limit / 2);

/** 滚到 y 时阅读线在屏幕上的高度 */
function lineAt(y) {
  const { line, lead, tail, limit } = flow, a = near(), b = far();
  if (y < a) return line - lead * (1 - y / a);
  if (limit - y < b) return line + tail * (1 - (limit - y) / b);
  return line;
}

/** 反过来：滚到哪里，文档里高度为 t 的地方正好落在线上 */
function restFor(t) {
  const { line, lead, tail, limit } = flow, a = near(), b = far();
  const top = a ? (t - line + lead) / (1 + lead / a) : Infinity;
  if (top < a) return Math.max(0, top);
  const rest = b ? (line + tail + limit - t) / (1 + tail / b) : Infinity;
  if (rest < b) return Math.min(limit, limit - rest);
  return clamp(t - line, 0, limit);
}

/** 当前段该停在哪；返回 null 表示不用滚 */
function restOf(row, force) {
  const { head, foot, line, limit } = flow, height = row.bottom - row.top;
  if (state.settings.lyric) {
    if (row.index === 0) return 0;
    return height > foot - line ? clamp(row.top - head - 40, 0, limit) : restFor(row.top + 8);   // 很长的段落从顶上读起
  }
  const top = row.top - scrollY, tall = height > innerHeight * .4;
  if (force || tall) return clamp(row.top - (tall ? head + 40 : innerHeight * .34), 0, limit);
  if (top + height > innerHeight * .7) return clamp(row.top - innerHeight * .3, 0, limit);
  if (top < innerHeight * .3) return clamp(row.top - Math.max(innerHeight * .3, innerHeight * .7 - height), 0, limit);
  return null;
}

/* ---------- 淡入淡出 ---------- */
const picking = () => {
  const s = getSelection();
  return !s.isCollapsed && $('#paragraphs').contains(s.anchorNode);
};

function paint() {
  const y = scrollY, now = activeBook()?.current, { head, foot, limit } = flow;
  // 全书开头不淡顶部，结尾不淡底部
  const up = (foot - head) * FADE[0] * (view[0] ? 1 : clamp(y / 200, .01, 1));
  const down = (foot - head) * FADE[1] * (view[1] < paragraphs.length ? 1 : clamp((limit - y) / 200, .01, 1));
  const ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  const open = !state.settings.lyric || picking();   // 划选文字时全部亮起来
  const t = performance.now();
  for (const r of rows) {
    const top = r.top - y, bottom = r.bottom - y;
    if (top < foot && bottom > head) r.seen ??= t;
    let o = '';
    if (!open) {
      const k = Math.min(ease((bottom - head) / up), ease((foot - top) / down));
      o = `${Math.round((FAINT + (1 - FAINT) * k) * (state.settings.spotlight && r.index !== now ? 40 : 100))}%`;
    }
    if (r.o !== o) r.node.style.setProperty('--o', r.o = o);
  }
}

function placeMark(instant) {
  const row = rowNow(), mark = $('#glide');
  mark.hidden = !row;
  if (!row) return;
  mark.classList.toggle('jump', Boolean(instant));
  mark.style.height = `${row.node.offsetHeight}px`;
  mark.style.transform = `translateY(${row.node.offsetTop}px)`;
}

/* ---------- 滚动 ---------- */
const go = y => { scrollTo({ top: y, behavior: 'instant' }); flow.y = flow.last = scrollY; };

function glideTo(to) {
  cancelAnimationFrame(flow.raf);
  document.body.classList.add('by-key');     // 用按键翻段时才标出当前段
  if (calm()) { go(to); return paint(); }
  const from = scrollY, t0 = performance.now();
  const step = now => {
    const t = clamp((now - t0) / MOVE_MS, 0, 1);
    go(from + (to - from) * (1 - (1 - t) ** 3));
    paint();
    if (t < 1) flow.raf = requestAnimationFrame(step);
  };
  flow.raf = requestAnimationFrame(step);
}

/** 让当前段停到该停的位置 */
function settle({ animate = false, force = false } = {}) {
  cancelAnimationFrame(flow.raf);
  const row = rowNow();
  placeMark(!animate);
  if (!row || !onPage()) return;
  const to = restOf(row, force);
  if (to !== null && animate) return glideTo(to);
  if (to !== null) go(to);
  paint();
}

/** 字号、窗口宽度变化后重新量，当前段留在原处 */
function relayout() {
  if (!onPage()) return;
  const before = rowNow()?.top;
  measure();
  if (state.settings.lyric) return settle();
  if (before !== undefined) go(scrollY + rowNow().top - before);
  placeMark(true);
  paint();
}

/** 快滚到已渲染内容的边上时接着补 */
function stretch() {
  const [a, b] = view, room = innerHeight * 2;
  if (b < paragraphs.length && scrollY > flow.limit - room) {
    view[1] = Math.min(paragraphs.length, b + MORE_ROWS);
    $('#paragraphs').append(...makeRows(b, view[1]));
    updateReader();
    measure();
  }
  if (a > 0 && rows[0] && scrollY < rows[0].top + room) {
    const first = rows[0];
    view[0] = Math.max(0, a - MORE_ROWS);
    $('#paragraphs').prepend(...makeRows(view[0], a));
    updateReader();
    const top = first.top;
    measure();
    const grown = rows.find(r => r.node === first.node).top - top;
    $('#reader').style.setProperty('--tile-y', `${flow.paper += grown}px`);   // 上面补了多高，纸纹就跟着挪多少
    go(scrollY + grown);
    placeMark(true);
  }
}

/** 往下读时收起上下工具条，往回滑一点就出来（只在铺满整页时） */
function setAway(on) {
  const body = document.body.classList;
  const away = on && state.settings.spread && !body.contains('zen') && !body.contains('toc-open') && $('#settings').hidden;
  if (away === body.contains('away')) return;
  body.toggle('away', away);
  frame();
}

function tuckBars(y) {
  const down = y > flow.last;
  if (down !== flow.down) { flow.down = down; flow.turn = flow.last; }
  if (y < 60) setAway(false);
  else if (down && y - flow.turn > 24) setAway(true);
  else if (!down && flow.turn - y > 60) setAway(false);
}

function onScroll() {
  flow.tick ||= requestAnimationFrame(() => {
    flow.tick = 0;
    if (!onPage()) return;
    const byHand = Math.abs(scrollY - flow.y) > 1.5;   // 不是程序自己滚的
    stretch();
    if (byHand) {
      document.body.classList.remove('by-key');
      document.body.classList.add('moving');   // 滚动时收起「藏」印，停下来再浮出
      clearTimeout(flow.rest);
      flow.rest = setTimeout(() => document.body.classList.remove('moving'), 500);
      tuckBars(scrollY);
      if (state.settings.lyric) follow();
    }
    flow.last = scrollY;
    paint();
  });
}

/** 用手滑动：阅读线上是哪一段，就读到哪一段 */
function follow() {
  const book = activeBook(), end = paragraphs.length - 1, from = book.current;
  const at = scrollY + lineAt(scrollY) + 1;
  const to = (rows.findLast(r => r.top <= at) ?? rows[0]).index;
  const now = performance.now();
  flow.pool = Math.min(PACE_POOL, flow.pool + (now - flow.at) / 1000 * READ_PACE);
  flow.at = now;

  const passed = Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);
  clearTimeout(flow.wait);
  if (to === end && flow.limit - scrollY < 2 && !isRead(book, end)) {
    passed.push(end);
    flow.wait = setTimeout(() => onPage() && follow(), 2500);   // 读得太快没算上时，停一会儿再认
  }
  const fresh = passed.filter(i => !isRead(book, i));
  const read = fresh.filter(i => {
    const cost = charsOf(paragraphs[i]), seen = rows[i - view[0]].seen;
    if (!(now - seen > GLANCE_MS) || cost > flow.pool) return false;   // 一闪而过，或快得来不及读
    flow.pool -= cost;
    return true;
  });
  if (to === from && !read.length) return;

  arrive(book, to);
  if (read.length) collect(book, read);
  turnChapter(book, from);
  updateReader();
  placeMark();
  renderWallet();
  saveSoon();
  if (to === end) checkFinish(book);
}

/** 下一段；当前段比一屏还长时先往下翻一页 */
function stepOn() {
  const row = rowNow(), below = row ? row.bottom - scrollY - flow.foot : 0;
  if (state.settings.lyric && below > 8) return glideTo(scrollY + Math.min(below + 48, (flow.foot - flow.head) * .8));
  goTo(activeBook().current + 1);
}

/* ---------- 收获：平时不出声，翻进下一章时一次说完 ---------- */
let gifts = [], tellTimer = 0;   // gifts：刚读完的章节得到的营养与盲盒，见 app.js 的 settleChapters

function collect(book, list) {
  const sum = () => ({ xp: xpOf(state), coins: state.coins, dew: state.res.dew, sun: state.res.sun });
  const before = sum();
  list.forEach(i => reward(book, i));
  const after = sum();
  book.lastRead = Math.min(list.at(-1) + 1, paragraphs.length - 1);
  book.tally ??= { xp: 0, coins: 0, dew: 0, sun: 0 };
  for (const key in before) book.tally[key] += after[key] - before[key];
  settleChapters(book);
}

const chapterOf = index => chapterUnits().findLast(u => u.start <= index);

function turnChapter(book, from) {
  const was = chapterOf(from), now = chapterOf(book.current);
  const ended = gifts.length > 0 && book.current === paragraphs.length - 1;
  if ((now.start > was.start && book.tally) || ended) tellChapter(book, was.title);
}

/** 章末小签：自己淡掉，不用点 */
function tellChapter(book, title) {
  const box = $('#gain'), t = book.tally ?? { xp: 0 };
  const got = [['雨露', t.dew], ['书币', t.coins], ['阳光', t.sun], ['营养', gifts.length]].filter(([, n]) => n);
  box.replaceChildren(el('small', '', gifts.length ? `读完「${title}」` : title));
  if (t.xp) box.append(el('b', '', `+${t.xp} 经验`));
  box.append(el('span', '', got.map(([name, n]) => `${name} +${n}`).join('　')));
  if (gifts.length) box.append(el('span', '', `盲盒开出 ${gifts.join('、')}`), el('em', '', VERSES[roll(VERSES.length)]));
  if (gifts.length) playSound('chime');
  gifts = [];
  book.tally = null;
  box.classList.add('show');
  releaseSlips();
  clearTimeout(tellTimer);
  tellTimer = setTimeout(() => box.classList.remove('show'), 7000);
}

/** 今日读了多少字：只展示，不作要求 */
function countToday(chars) {
  const day = dayKey(Date.now());
  if (state.today.day !== day) state.today = { day, paras: 0, chars: 0 };
  state.today.paras += 1;
  state.today.chars += chars;
}

/** 读完的章节，在章末那段旁边盖印；刚读完的带动画 */
const freshSeals = new Set();
function sealChapters(book) {
  const done = new Set(book.doneChapters);
  const ends = new Set(chapterUnits().filter(u => done.has(u.start)).map(u => u.end));
  for (const { node, index } of rows) {
    const old = node.querySelector('.chapter-seal');
    if (!ends.has(index)) { old?.remove(); continue; }
    if (old) continue;
    const seal = el('i', `chapter-seal${freshSeals.delete(index) ? ' fresh' : ''}`, '已阅');
    seal.setAttribute('aria-hidden', 'true');
    node.append(seal);
  }
}

function bindReading() {
  addEventListener('scroll', onScroll, { passive: true });
  // 人一动手就放开自动滚动，不抢
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
    addEventListener(type, () => cancelAnimationFrame(flow.raf), { passive: true, capture: true });
  }
  new ResizeObserver(() => { if ($('#paragraphs').offsetHeight !== flow.height) relayout(); }).observe($('#paragraphs'));
  addEventListener('resize', () => {
    if (!onPage()) return;
    if (innerWidth !== flow.width) return relayout();
    frame();    // 手机地址栏收放只改高度，不动位置
    paint();
  });
  document.addEventListener('selectionchange', () => { if (onPage()) paint(); });
  addEventListener('pagehide', () => { if (saveTimer) save(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && saveTimer) save(); });
  $('#btn-back').addEventListener('click', () => jumpTo(activeBook().lastRead));
  // 鼠标真的移到哪段，「藏」印就到哪段；页面滚动带来的不算
  let at = '';
  $('#paragraphs').addEventListener('mousemove', e => {
    if (at === (at = `${e.clientX},${e.clientY}`)) return;
    const p = e.target.closest('.para');
    if (p) placeFav(Number(p.dataset.index));
  });
}

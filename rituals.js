'use strict';

/* =========================================================
 * 微仪式：照料动效、祝贺小卡、章节盲盒、完本仪式。
 * 全部是正向增益，没有空奖与扣减。
 * ========================================================= */

/* ---------- 祝贺小卡（不打断阅读，逐张翻看） ---------- */
const slipQueue = [];

let slipTimer = 0;

/** 读书时小卡只停几秒，之后收成小签等着 */
function unfoldSlips() {
  $('#slips').classList.remove('folded');
  clearTimeout(slipTimer);
  slipTimer = setTimeout(() => $('#slips').classList.toggle('folded', document.body.dataset.tab === 'read' && !$('#slips:hover')), 7000);
}

/** 正读到一章中间时先攒着，等章末小签出来或离开阅读页再一并拿出来 */
const slipWait = [];
const midChapter = () => document.body.dataset.tab === 'read' && !$('#gain').classList.contains('show');
const releaseSlips = () => slipWait.splice(0).forEach(pushSlip);

function pushSlip(slip) {
  if (midChapter()) return void slipWait.push(slip);
  slipQueue.push(slip);
  renderSlip();
  unfoldSlips();
  if (slipQueue.length === 1) playSound('chime');
}

function renderSlip() {
  const box = $('#slips');
  const slip = slipQueue[0];
  if (!slip) return box.replaceChildren();
  const node = el('div', 'slip');
  node.append(el('b', 'slip-title', slip.title), el('p', '', slip.text));
  if (slip.verse) node.append(el('p', 'slip-verse', slip.verse));
  const row = el('div', 'slip-actions');
  const next = () => { slipQueue.shift(); renderSlip(); unfoldSlips(); };
  node.addEventListener('click', e => { if ($('#slips').classList.contains('folded')) { e.stopPropagation(); unfoldSlips(); } }, true);
  if (slip.action) row.append(button(slip.action[0], () => { next(); slip.action[1](); }, 'btn small primary'));
  row.append(button('收下', next));
  if (slipQueue.length > 1) {
    row.append(button(`全部收下（${slipQueue.length}）`, () => { slipQueue.length = 0; renderSlip(); }, 'btn small ghost'));
  }
  node.append(row);
  box.replaceChildren(node);
}

function goGarden(selector) {
  switchTab('garden');
  $(selector).scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/** 新点亮的徽章与头像框：记下来（从此不熄灭）并祝贺一次 */
function checkUnlocks() {
  for (const b of BADGES) {
    if (state.earned.badges.includes(b.name) || !b.test(state)) continue;
    state.earned.badges.push(b.name);
    pushSlip({ title: '新徽章', text: `点亮了「${b.name}」`, action: ['去佩戴', () => goGarden('#badges')] });
  }
  const frames = FRAMES.filter(f => !state.earned.frames.includes(f.id) && f.unlocked(state));
  state.earned.frames.push(...frames.map(f => f.id));
  const shown = frames.filter(f => !state.profile.framesGone.includes(f.id));   // 已经从墙上移走的，不再来打扰
  if (shown.length) pushSlip({ title: '新头像框', text: `解锁了「${shown.map(f => f.name).join('」「')}」`, action: ['去看看', () => openPendants(shown[0].id)] });
  const titles = grantTitles(state);
  if (titles.length) celebrateTitles(titles);
}

const celebrateBloom = p => pushSlip({
  title: '花开了',
  text: `${SPECIES[p.species].name}进入盛开期，伴读《${p.bookTitle}》圆满`,
  action: ['去看看', () => goGarden('#tab-garden .scene')],
});

/* ---------- 章节盲盒 ---------- */
const VERSES = [
  '灯下一章毕，窗外月初明。', '书页翻过处，自有清风来。', '且将新火试新茶，再读一回不嫌迟。',
  '一卷在手，半日清闲。', '字里逢知己，行间见故人。', '墨香未散，好梦将成。',
  '读到会心处，庭花落一枝。', '慢慢读来，山长水远皆风景。', '今日所得，他日枝头见。',
];
const roll = n => Math.random() * n | 0;

const DROPS = [
  () => { const n = 5 + roll(8); state.coins += n; return `书币 +${n}`; },
  () => {
    const ids = Object.keys(SPECIES), id = ids[roll(ids.length)];
    state.seeds[id] += 1;
    return `${SPECIES[id].name}花种 ×1`;
  },
  () => { state.res.sun += 2; return '阳光 +2'; },
  () => { state.res.food += 1; return '营养 +1'; },
];

/** 每读完一章开一次，得到什么写在章末小签里 */
const openBox = () => DROPS[roll(DROPS.length)]();

/* ---------- 完本仪式 ---------- */
const FINISH_REWARD = { food: 2, coins: 20 };

const readCountOf = book => book.read.reduce((n, [a, b]) => n + b - a + 1, 0);

/** 读到末尾段且已读 ≥ 90%；同一本书（按正文指纹）只发一次 */
function checkFinish(book) {
  const key = book.hash ?? book.id;
  if (book.finishedAt || state.finishedBooks[key]) return;
  if (book.current !== paragraphs.length - 1 || readCountOf(book) < paragraphs.length * .9) return;
  book.finishedAt = state.finishedBooks[key] = Date.now();
  state.res.food += FINISH_REWARD.food;
  state.coins += FINISH_REWARD.coins;
  save();
  renderWallet();
  showFinish(book);
}

function showFinish(book) {
  const chars = paragraphs.reduce((n, p) => n + p.replace(/\s/g, '').length, 0);
  const plant = stumpPlant();
  $('#finish-book').textContent = `《${book.title}》`;
  $('#finish-facts').replaceChildren(...[
    ['全书字数', chars.toLocaleString('zh-CN')],
    ['收藏名场面', `${book.loved.length} 则`],
    ['伴读植物', plant ? `${SPECIES[plant.species].name} · ${STAGE_NAMES[plant.stage]}` : '独自读完'],
  ].map(([k, v]) => {
    const row = el('div');
    row.append(el('dt', '', k), el('dd', '', v));
    return row;
  }));
  $('#finish-reward').textContent = `完本礼：营养 +${FINISH_REWARD.food} · 书币 +${FINISH_REWARD.coins}`;
  $('#btn-finish-report').onclick = () => openReport(book);
  $('#finish').showModal();
  playSound('chime');
}

/* ---------- 照料动效 ---------- */
function careEffect(p, kind, gained) {
  const host = p === stumpPlant() ? $('.stump-plant') : $(`.slot[data-id="${p.id}"] .art`);
  if (!host) return;
  const r = host.getBoundingClientRect();
  const fx = el('div', `care-fx fx-${kind}`);
  fx.setAttribute('aria-hidden', 'true');
  fx.style.left = `${r.left + r.width / 2 + scrollX}px`;
  fx.style.top = `${r.top + r.height * .45 + scrollY}px`;
  fx.append(el('b', '', `成长 +${gained}`));
  for (let i = 0; i < 6; i++) {
    const bit = el('i');
    bit.style.setProperty('--x', `${(i - 2.5) * 14}px`);
    bit.style.animationDelay = `${(i % 3) * 60}ms`;
    fx.append(bit);
  }
  document.body.append(fx);
  setTimeout(() => fx.remove(), 900);
}

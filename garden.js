'use strict';

/* =========================================================
 * 花圃：满屏庭院：左右双层花架 + 长案主位 + 照料栏
 * 只增不减：没有枯萎，也没有时间衰减。
 * ========================================================= */
const SLOTS = 8;            // 左架 0-3，右架 4-7
let selectedId = null;      // null = 跟随长案上的当前植物
let moving = false;         // 移动换位模式
let moveFrom = null;

const GATE_TREE = [36, 42, 52, 62, 74];   // 门外经验树各阶高度（占月洞门 %）

const findPlant = id => state.plants.find(p => p.id === id);
const plantAt = slot => state.plants.find(p => p.slot === slot);
const freeSlot = () => [...Array(SLOTS).keys()].find(i => !plantAt(i)) ?? null;

/** 长案主位：当前这本书的伴读植物 */
function stumpPlant() {
  const book = activeBook();
  if (!book) return null;
  return findPlant(book.plantId) ?? state.plants.findLast(p => p.bookId === book.id) ?? null;
}
const targetPlant = () => findPlant(selectedId) ?? stumpPlant();

const plantArt = (species, stage) => art(plantSvg(species, stage), SPECIES[species].stages[stage].imagePath);

function refreshGarden() {
  save();
  renderGarden();
  if ($('#garden-dialog').open) renderDialog();
}

/* ---------- 种子与种植 ---------- */
function buySeed(id) {
  if (state.coins < SPECIES[id].price) return false;
  state.coins -= SPECIES[id].price;
  state.seeds[id] += 1;
  return true;
}

function buyFood() {
  if (state.coins < FOOD_PRICE) return;
  state.coins -= FOOD_PRICE;
  state.res.food += 1;
  toast('营养 +1');
  refreshGarden();
}

const EXCHANGES = [
  { id: 'dew-to-food', name: '晨露酿肥', tip: '10 雨露 → 1 营养', icon: 'food', cost: { dew: 10 }, gain: { food: 1 } },
  { id: 'dew-to-sun',  name: '引露聚光', tip: '8 雨露 → 1 阳光',  icon: 'sun',  cost: { dew: 8 },  gain: { sun: 1 } },
  { id: 'mix-to-love', name: '晴雨凝心', tip: '5 雨露 + 5 阳光 → 1 爱心', icon: 'love', cost: { dew: 5, sun: 5 }, gain: { love: 1 } },
];

const canAffordRes = cost => Object.entries(cost).every(([k, v]) => (state.res[k] || 0) >= v);

function runExchange(ex) {
  if (!canAffordRes(ex.cost)) return;
  for (const [k, v] of Object.entries(ex.cost)) state.res[k] -= v;
  for (const [k, v] of Object.entries(ex.gain)) state.res[k] = (state.res[k] || 0) + v;
  toast(`${ex.name} · ${ex.tip.split('→')[1].trim()}`);
  playSound('drop');
  refreshGarden();
}

/** slot 为 null 时收进“我的物品”；forStump 时设为当前书的伴读 */
function plantSeed(species, slot, forStump) {
  if (!state.seeds[species] && !buySeed(species)) return;
  state.seeds[species] -= 1;
  const book = activeBook();
  const hadCompanion = Boolean(stumpPlant());
  const p = {
    id: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    species, stage: 0, growth: 0,
    care: { dew: 0, sun: 0, love: 0, food: 0 },
    bookId: book?.id ?? null,
    bookTitle: book?.title ?? '闲时光',
    plantedAt: Date.now(),
    slot,
  };
  state.plants.push(p);
  if (book && (forStump || !hadCompanion)) book.plantId = p.id;
  selectedId = p.id;
  toast(`种下了一株${SPECIES[species].name}`);
  refreshGarden();
}

function setCompanion(p) {
  const book = activeBook();
  if (!book) return;
  p.bookId = book.id;
  p.bookTitle = book.title;
  book.plantId = p.id;
  selectedId = null;
  toast(`已设为《${book.title}》的伴读`);
  refreshGarden();
}

function stash(p) {
  p.slot = null;
  toast('已收进「我的物品」');
  refreshGarden();
}

function shelve(p) {
  const slot = freeSlot();
  if (slot === null) return toast('花架满了，先收起一盆');
  p.slot = slot;
  refreshGarden();
}

/* ---------- 工具 ---------- */
function useTool(tool) {
  const p = targetPlant();
  if (!p) return toast('先在花架或长案上种一盆吧');
  if (p.stage >= 3) return toast('这盆已经盛开，养分留给别的花吧');
  const used = Math.min(state.res[tool.key], tool.dose);
  if (!used) return toast(`还没有${tool.res}：${tool.how}`);

  state.res[tool.key] -= used;
  p.care[tool.key] += used;
  p.growth += used * tool.gain;
  const gained = used * tool.gain;
  const before = p.stage;
  while (p.stage < 3 && p.growth >= SPECIES[p.species].need[p.stage]) {
    p.growth -= SPECIES[p.species].need[p.stage];
    p.stage += 1;
  }
  if (p.stage === 3) p.growth = 0;
  toast(p.stage > before
    ? `${SPECIES[p.species].name}进入「${STAGE_NAMES[p.stage]}」`
    : `${tool.tool} · 成长 +${gained}`);
  if (before < 3 && p.stage === 3) celebrateBloom(p);
  else playSound('drop');
  refreshGarden();
  careEffect(p, tool.key, gained);
}

/* ---------- 渲染 ---------- */
function clickSlot(i) {
  const p = plantAt(i);
  if (moving) {
    if (moveFrom === null) {
      if (p) moveFrom = i;
    } else {
      const source = plantAt(moveFrom);
      if (p) p.slot = moveFrom;
      source.slot = i;
      moveFrom = null;
      save();
    }
    return renderGarden();
  }
  if (!p) return openGardenDialog('plant', { slot: i });
  selectedId = p.id;
  renderGarden();
}

function renderShelves() {
  const onStump = stumpPlant();
  const chosen = targetPlant();
  for (const [boxId, start] of [['#shelf-back', 0], ['#shelf-front', 4]]) {
    $(boxId).replaceChildren(...[0, 1, 2, 3].map(n => {
      const i = start + n, p = plantAt(i);
      const away = p && p === onStump;   // 正在长案上伴读，花架留个影子
      const cls = ['slot'];
      if (!p) cls.push('vacant');
      if (away) cls.push('away');
      if (p && !away && p === chosen) cls.push('selected');
      if (moveFrom === i) cls.push('lifting');
      const b = button('', () => clickSlot(i), cls.join(' '));
      if (p) b.dataset.id = p.id;
      if (p) {
        b.title = away ? '正在书案伴读，点此选中' : `${SPECIES[p.species].name} · ${STAGE_NAMES[p.stage]} · 《${p.bookTitle}》`;
        b.append(plantArt(p.species, p.stage), el('span', 'tag', away ? '在书案伴读' : STAGE_NAMES[p.stage]));
      } else {
        b.title = '空花位';
        b.setAttribute('aria-label', '空花位，点此种花');
        b.append(art(emptyPotSvg(), 'assets/scene/empty-pot.png'), el('span', 'tag', '＋'));
      }
      return b;
    }));
  }
}

function renderStump() {
  const book = activeBook();
  const p = stumpPlant();
  const b = button('', () => {
    if (p) { selectedId = null; return renderGarden(); }
    if (!book) return toast('先导入一本书');
    openGardenDialog('plant', { slot: freeSlot(), forStump: true });
  }, `stump${p && p === targetPlant() ? ' selected' : ''}`);
  b.setAttribute('aria-label', p ? SPECIES[p.species].name : '为在读书籍种植伴读盆栽');
  const top = el('div', 'stump-plant');
  top.append(p ? plantArt(p.species, p.stage) : art(emptyPotSvg(), 'assets/scene/tea.png'));
  const base = art(stumpSvg(), STUMP_IMAGE);
  base.classList.add('stump-base');
  b.append(top, base);
  const caption = !book ? '还没有在读的书'
    : p ? `《${book.title}》· ${SPECIES[p.species].name}` : `为《${book.title}》种一盆`;
  $('#stump-area').replaceChildren(b, el('div', 'plaque', caption));
}

function renderPlantCard() {
  const p = targetPlant();
  const box = $('#plant-card');
  if (moving) {
    box.replaceChildren(el('span', '', moveFrom === null ? '移动换位：先点要挪的花盆' : '再点目标花位'),
      button('完成', toggleMove));
    return;
  }
  if (!p) {
    box.replaceChildren(el('span', 'muted', '点花架上的空位或长案，种下第一盆。'));
    return;
  }
  const s = SPECIES[p.species];
  const head = el('div', 'plant-head');
  const hasBook = p.bookId && state.books.some(b => b.id === p.bookId);
  const bookNode = hasBook
    ? button(`伴读《${p.bookTitle}》`, () => { switchTab('read'); openBook(p.bookId); }, 'jump-book')
    : el('span', 'muted', `伴读《${p.bookTitle}》`);
  if (hasBook) bookNode.title = '点此直达这本书上次读到的段落';
  head.append(el('b', '', s.name), el('span', 'stage-chip', STAGE_NAMES[p.stage]), bookNode, el('span', 'spacer'));
  if (activeBook() && p !== stumpPlant()) head.append(button('设为伴读', () => setCompanion(p)));
  head.append(p.slot === null ? button('摆上花架', () => shelve(p)) : button('收进物品', () => stash(p)));

  const bar = el('div', 'bar');
  const fill = el('i');
  fill.style.width = p.stage >= 3 ? '100%' : `${p.growth / s.need[p.stage] * 100}%`;
  bar.append(fill);
  const note = el('small', 'muted care', p.stage >= 3 ? '已然盛开' : `成长 ${p.growth} / ${s.need[p.stage]}`);
  note.append(...TOOLS.map(t => {
    const item = el('span', '', ` ${p.care[t.key]}`);
    item.title = `用过${t.res} ${p.care[t.key]}`;
    item.prepend(icon(t.key), t.res);
    return item;
  }));
  box.replaceChildren(head, bar, note);
}

/** 晒阳：祥云托日，平涂描边，和其他图标同一种画法 */
const GARDEN_SUN = `<svg viewBox="0 0 64 64"><g fill="none" stroke="#6b3a22" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <g fill="#f0b64e">${[...Array(12)].map((_, i) => `<path transform="rotate(${i * 30} 32 29)" d="${i % 2 ? 'M32 4.500 34.600 11H29.400Z' : 'M32 1.500 35.600 11H28.400Z'}"/>`).join('')}</g>
  <circle cx="32" cy="29" r="15.500" fill="#e2703f"/><circle cx="32" cy="29" r="10.500" fill="#f6c866" stroke-width="1.600"/>
  <path d="M27 30a5.300 5.300 0 1 1 5 4.300M32 34.300a2.600 2.600 0 1 1 1-4.800" stroke="#b85a2c" stroke-width="1.700"/>
  <path d="M6 56a7 7 0 0 1 3.500-13 9.500 9.500 0 0 1 17-2.500 8 8 0 0 1 12.500 3.500 7.500 7.500 0 0 1 13 1.500 5.700 5.700 0 0 1 5.500 10.500Z" fill="#fbf3df"/>
  <path d="M15 50.500a4 4 0 1 1 4.500 1M30 50.500a4.200 4.200 0 1 1 4.800 1M46 51.500a3 3 0 1 1 3.500.5" stroke="#8fb0a4" stroke-width="1.700"/></g></svg>`;

function renderTools() {
  $('#tools').replaceChildren(...TOOLS.map(t => {
    const b = button('', () => useTool(t), `tool${state.res[t.key] ? '' : ' dry'}`);
    b.title = `${t.tool}：每次至多用 ${t.dose} 份${t.res}，每份成长 +${t.gain}。${t.how}`;
    const icon = el('span', 'tool-icon');
    const picture = { love: 'shears', dew: 'pot', food: 'pouch' }[t.key];
    if (picture) {
      const img = new Image();
      img.alt = '';
      img.src = 'assets/scene/' + picture + '.png';
      icon.append(img);
    } else icon.innerHTML = GARDEN_SUN;
    b.append(icon, el('span', 'badge-count', state.res[t.key]), el('span', 'tool-name', t.tool));
    return b;
  }));
}

function renderProfile() {
  const { focus, erudition, insight } = state.stats;
  $('#s-focus').textContent = focus;
  $('#s-erudition').textContent = erudition;
  $('#s-insight').textContent = insight;
  const perkEl = $('#stat-perk');
  if (perkEl) {
    const fB = typeof focusBonus === 'function' ? focusBonus() : 0;
    const eB = typeof eruditionBonus === 'function' ? eruditionBonus() : 0;
    const iB = typeof insightBonus === 'function' ? insightBonus() : { love: 0, coins: 0 };
    const tips = [];
    tips.push(fB ? `专注：每500字阳光 +${fB}` : '专注满 500 解锁阳光加成');
    tips.push(eB ? `博识：每段书币 +${eB}` : '博识满 2000 解锁书币加成');
    tips.push(iB.love || iB.coins ? `洞察：藏句爱心 +${iB.love} 书币 +${iB.coins}` : '洞察满 10 解锁藏句加成');
    perkEl.textContent = tips.join(' · ');
  }

  const xp = xpOf(state);
  const level = LEVELS.findLastIndex(l => xp >= l.xp);
  const next = LEVELS[level + 1];
  $('#level-name').textContent = `${LEVELS[level].name} · ${level + 1} 阶`;
  const gate = $('#gate-tree');
  gate.style.height = GATE_TREE[level] + '%';
  gate.replaceChildren(art(treeSvg(level), LEVELS[level].imagePath));
  $('#tree').replaceChildren(art(treeSvg(level), LEVELS[level].imagePath));
  $('#tree-fill').style.width = next
    ? `${(xp - LEVELS[level].xp) / (next.xp - LEVELS[level].xp) * 100}%` : '100%';
  $('#tree-text').textContent = next ? `经验 ${xp} / ${next.xp}` : `经验 ${xp}`;

  renderNameCard();
  renderBadges();
}

// Preview uses independent nodes and never buys seeds or edits the save.
function previewGarden() {
  const scene = $('#tab-garden .scene');
  if (scene.classList.contains('preview')) return renderGarden();
  if (moving) toggleMove();               // 预览只读，先收起换位模式
  scene.classList.add('preview');
  $('#garden-sample').textContent = '退出预览';
  $('#garden-sample').setAttribute('aria-pressed', 'true');
  const species = ['wisteria','camellia','bamboo','lotus','plum','lotus','camellia','crabapple'];
  for (const [i, slot] of [...scene.querySelectorAll('.slot')].entries()) {
    const sample = el('div', 'slot');
    sample.append(plantArt(species[i], 3));
    slot.replaceWith(sample);
  }
  const tree = $('#gate-tree');
  tree.style.height = GATE_TREE[4] + '%';
  tree.replaceChildren(art(treeSvg(4), LEVELS[4].imagePath));
  const table = el('div', 'stump');
  const top = el('div', 'stump-plant');
  top.append(plantArt('crabapple', 3));
  const base = art(stumpSvg(), STUMP_IMAGE);
  base.classList.add('stump-base');
  table.append(top, base);
  $('#stump-area').replaceChildren(table, el('div', 'plaque', '满园预览'));
  $('#plant-card').replaceChildren(el('span', '', '正在预览盛花效果，退出后回到自己的花圃。'));
  $('#tools').hidden = true;
}

function renderGarden() {
  $('#tab-garden .scene').classList.remove('preview');
  $('#garden-sample').textContent = '预览满园';
  $('#garden-sample').setAttribute('aria-pressed', 'false');
  $('#tools').hidden = false;
  renderWallet();
  renderShelves();
  renderStump();
  renderPlantCard();
  renderTools();
  renderProfile();
}

/* ---------- 商店 / 物品 / 图鉴 / 种植弹窗 ---------- */
let dialogView = null;

function openGardenDialog(type, extra = {}) {
  if ($('#tab-garden .scene').classList.contains('preview')) renderGarden();
  dialogView = { type, ...extra };
  renderDialog();
  $('#garden-dialog').showModal();
}

function tile(artNode, title, note, ...buttons) {
  const node = el('div', 'item');
  const small = el('small', 'muted');
  small.append(...[note].flat());
  node.append(artNode, el('div', '', title), small, ...buttons);
  return node;
}

function renderDialog() {
  const { type, slot, forStump } = dialogView;
  const items = [];
  const ids = Object.keys(SPECIES);
  let title = '', hint = '';

  if (type === 'plant') {
    title = '种下什么？';
    hint = activeBook() ? `将与《${activeBook().title}》相伴生长` : '还没有在读的书，记为「闲时光」';
    for (const id of ids) {
      const own = state.seeds[id] > 0;
      const b = button(own ? '种下' : '兑换并种下', () => {
        $('#garden-dialog').close();
        plantSeed(id, slot, forStump);
      });
      b.disabled = !own && state.coins < SPECIES[id].price;
      items.push(tile(plantArt(id, 3), SPECIES[id].name, [icon('coin'), ` ${SPECIES[id].price} · 持有 ${state.seeds[id]}`], b));
    }
  } else if (type === 'shop') {
    title = '花坊商店';
    hint = `书币 ${state.coins}`;
    for (const id of ids) {
      const b = button('兑换种子', () => {
        if (!buySeed(id)) return;
        toast(`得到一粒${SPECIES[id].name}种子`);
        refreshGarden();
      });
      b.disabled = state.coins < SPECIES[id].price;
      items.push(tile(plantArt(id, 3), SPECIES[id].name, [icon('coin'), ` ${SPECIES[id].price} · 持有 ${state.seeds[id]}`], b));
    }
    const food = button('兑换营养', buyFood);
    food.disabled = state.coins < FOOD_PRICE;
    items.push(tile(art(TOOL_ICONS.food), '花肥', [icon('coin'), ` ${FOOD_PRICE} · 持有 ${state.res.food}`], food));
    for (const ex of EXCHANGES) {
      const eb = button('兑换', () => runExchange(ex));
      eb.disabled = !canAffordRes(ex.cost);
      items.push(tile(art(TOOL_ICONS[ex.icon]), ex.name, ex.tip, eb));
    }
  } else if (type === 'bag') {
    title = '我的物品';
    hint = `种子：${ids.map(id => `${SPECIES[id].name} ${state.seeds[id]}`).join('、')}`;
    for (const p of state.plants.filter(x => x.slot === null)) {
      const buttons = [button('摆上花架', () => shelve(p))];
      if (activeBook() && p !== stumpPlant()) buttons.push(button('设为伴读', () => setCompanion(p)));
      items.push(tile(plantArt(p.species, p.stage), SPECIES[p.species].name,
        `${STAGE_NAMES[p.stage]} · 《${p.bookTitle}》`, ...buttons));
    }
    if (!items.length) items.push(el('p', 'muted', '没有收起来的盆栽。'));
  } else {
    title = '花坊图鉴';
    hint = '养到过的形态会在这里点亮';
    for (const id of ids) {
      STAGE_NAMES.forEach((name, stage) => {
        const seen = state.plants.some(p => p.species === id && p.stage >= stage);
        const node = tile(plantArt(id, stage), SPECIES[id].name, seen ? name : `${name} · 未见`);
        if (!seen) node.classList.add('unseen');
        items.push(node);
      });
    }
  }

  $('#dialog-title').textContent = title;
  $('#dialog-hint').textContent = hint;
  $('#dialog-items').className = `items${type === 'dex' ? ' dex' : ''}`;
  $('#dialog-items').replaceChildren(...items);
}

function toggleMove() {
  moving = !moving;
  moveFrom = null;
  $('#btn-move').classList.toggle('on', moving);
  $('#btn-move').setAttribute('aria-pressed', String(moving));
  $('#tab-garden .scene').classList.toggle('moving', moving);
  renderGarden();
}

function bindGarden() {
  $('#garden-sample').addEventListener('click', previewGarden);
  const menuArt = { shop: 'basket', bag: 'box', dex: 'book' };
  for (const [action, image] of Object.entries(menuArt)) {
    const img = new Image();
    img.alt = '';
    img.src = 'assets/scene/' + image + '.png';
    $('.side-menu [data-open="' + action + '"] svg').replaceWith(img);
  }
  document.querySelectorAll('[data-open]').forEach(b =>
    b.addEventListener('click', () => openGardenDialog(b.dataset.open)));
  const rack = new Image();
  rack.alt = '';
  rack.src = 'assets/scene/rack-two.png';
  $('#btn-move svg').replaceWith(rack);
  $('#btn-move').addEventListener('click', toggleMove);
}


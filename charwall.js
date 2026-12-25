'use strict';

/* =========================================================
 * 角色墙：「角色卡」页打开时的样子。一部作品一册，
 * 立绘页和名场面页用活页环扣在一起；编辑仍在原来的角色档案里。
 * 存档：character.say / sayAt / pinned，card.title / picId / charLinks
 * ========================================================= */
let wallView = true;        // false 时显示角色档案
let wallBook = null;        // 当前作品的 bookId，'' 是没绑书的角色
let wallWriting = '';       // 正在写寄语的角色 id
let albumChar = '', albumTab = 'cards';
const wallAt = new Map();   // 角色 id → 翻到第几张名场面
const wallPics = new Map(); // 图片键 → 网址，重画时不闪

/* 自带配图：句子里出现这段话、又没自己配过图时使用；names 里的角色也算在场 */
const BUILTIN_SCENES = [{ has: '两尾洇泳的小鲸', pic: 'assets/rolecards/scene-whales.webp', names: ['诺尔'] }];

const W_HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C5 15.500 2 12 2 8.200 2 5.200 4.300 3 7.100 3c2 0 3.800 1.100 4.900 3 1.100-1.900 2.900-3 4.900-3C19.700 3 22 5.200 22 8.200c0 3.800-3 7.300-10 12.800z"/></svg>';
const W_RING = '<svg viewBox="0 0 56 20" aria-hidden="true"><circle class="hole" cx="6" cy="11" r="5"/><circle class="hole" cx="50" cy="11" r="5"/><rect class="r1" x="5" y="6" width="46" height="8" rx="4"/><rect class="r2" x="8" y="7.400" width="40" height="2.600" rx="1.300"/></svg>';
const W_FRAME = '<svg viewBox="0 0 200 280" aria-hidden="true"><g fill="none" stroke="#f6e7bd" stroke-width="1.300"><path d="M22 7H178M22 273H178M7 22V258M193 22V258"/><path d="M12 30V12H30M170 12H188V30M188 250V268H170M30 268H12V250" stroke-width=".8"/><path d="M7 22C16 22 22 16 22 7M178 7C178 16 184 22 193 22M193 258C184 258 178 264 178 273M22 273C22 264 16 258 7 258"/></g><path fill="#f6e7bd" d="M100 1l3 6-3 6-3-6zM100 267l3 6-3 6-3-6zM84 7l2 1.500-2 1.500-2-1.500zM116 7l2 1.500-2 1.500-2-1.500z"/></svg>';

const wallChar = id => state.characters.find(c => c.id === id);
const wallOutfit = c => c.wardrobe.find(w => w.id === c.activeOutfitId) || c.wardrobe[0];
const charNames = c => [c.name, shortName(c), ...c.aliases].filter(Boolean);
const builtinScene = card => BUILTIN_SCENES.find(b => String(card.text).includes(b.has));
const wallDay = t => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('zh-CN'); };

/** 角色在场的名场面：手动挂上或取下的优先，其余看句子里有没有名字；有图的排前面 */
function charScenes(c) {
  const names = charNames(c);
  return state.cards.filter(card => {
    if (c.bookId && card.bookId !== c.bookId) return false;
    const link = card.charLinks?.[c.id];
    if (typeof link === 'boolean') return link;
    return names.some(n => String(card.text).includes(n)) || !!builtinScene(card)?.names.some(n => names.some(x => x.includes(n)));
  }).sort((a, b) => !!scenePicKey(b) - !!scenePicKey(a));
}

/* ---------- 图片 ---------- */
function scenePicKey(card) {
  if (card.picId) return card.picId;
  if (card.imagePath && card.imagePath !== CARD_IMAGE) return card.imagePath;
  return builtinScene(card)?.pic || '';
}
const outfitKeys = (c, o) => { const card = longCardOf(c, o); return [o.portraitAssetId, o.imagePath || builtinPortrait(o), card?.id || card?.path].filter(Boolean); };

/** 依次试这些键，返回第一个能用的网址 */
async function wallPicUrl(keys) {
  for (const k of keys) {
    const url = /^pic:/.test(k) ? await resolvePortraitUrl({ portraitAssetId: k }) : k;
    if (url) return url;
  }
  return '';
}
const wallImg = (keys, alt, empty = '') => {
  const id = keys.join('|'), url = wallPics.get(id);
  return keys.length ? `<span class="w-img" data-keys="${charEsc(id)}" data-alt="${charEsc(alt)}">${url ? `<img src="${charEsc(url)}" alt="${charEsc(alt)}">` : empty}</span>` : empty;
};
function fillWallImgs(root) {
  root.querySelectorAll('.w-img').forEach(async box => {
    const id = box.dataset.keys, url = await wallPicUrl(id.split('|'));
    wallPics.set(id, url);
    if (!url || box.querySelector('img')?.getAttribute('src') === url) return;
    const img = new Image();
    img.alt = box.dataset.alt;
    img.onload = () => box.replaceChildren(img);
    img.src = url;
  });
}

/** 卡册里的同一张卡也显示这张图 */
async function paintCardPic(card, box) {
  const key = scenePicKey(card);
  if (!key || key === card.imagePath) return;
  const url = await wallPicUrl([key]);
  if (!url) return;
  const img = new Image();
  img.alt = '';
  img.style.objectPosition = 'center';
  img.onload = () => box.replaceChildren(img);
  img.src = url;
}

/* ---------- 墙 ---------- */
function wallBooks() {
  const map = new Map();
  const cur = charCurBook();
  for (const c of state.characters) {
    if (!map.has(c.bookId)) map.set(c.bookId, { id: c.bookId, title: c.bookTitle || '未分册', chars: [] });
    map.get(c.bookId).chars.push(c);
  }
  if (cur && !map.has(cur.id)) map.set(cur.id, { id: cur.id, title: cur.title, chars: [] });
  const list = [...map.values()].sort((a, b) => (b.id === cur?.id) - (a.id === cur?.id) || !a.id - !b.id);
  for (const b of list) b.chars.sort((x, y) => (y.pinned === true) - (x.pinned === true) || y.bond - x.bond);
  return list;
}

/** 每位先翻到哪一张：一张图已经给了前面的人，后面的人就换一张，免得满墙重复 */
function dealScenes(chars) {
  const used = new Set();
  for (const c of chars) {
    const scenes = charScenes(c);
    if (!(wallAt.get(c.id) < scenes.length)) wallAt.set(c.id, Math.max(0, scenes.findIndex(s => !used.has(s))));
    used.add(scenes[wallAt.get(c.id)]);
  }
}

function wallLeaf(c, lead) {
  const scenes = charScenes(c), n = Math.min(wallAt.get(c.id) || 0, Math.max(0, scenes.length - 1)), s = scenes[n];
  const pic = s ? scenePicKey(s) : '', letter = `<i>${charEsc(shortName(c).slice(0, 1))}</i>`;
  const acts = `<button type="button" class="btn say" data-w="say">寄语</button><button type="button" class="btn" data-w="album">卡集</button><button type="button" class="btn" data-w="file">档案</button>`;
  return `<article class="leaf${lead ? ' lead-leaf' : ''}" data-wc="${charEsc(c.id)}">
    <div class="page-l">
      <div class="p-top"><button type="button" class="p-pic" data-w="album" aria-label="打开${charEsc(c.name)}的卡集">${wallImg(outfitKeys(c, wallOutfit(c)), c.name, letter)}</button>
      ${lead ? '' : `<button type="button" class="p-pin" data-w="pin" title="放到这一册的首位">置顶</button>`}</div>
      <div class="p-info"><b class="p-name">${charEsc(c.name)}</b>${c.faction ? `<span class="p-sub">${charEsc(c.faction)}</span>` : ''}
        <span class="p-bond" title="读过 TA 出场的段落数，只涨不跌">${W_HEART}<span class="sr">读过 TA 的段落数</span>${c.bond}</span>
        <div class="p-acts">${acts}</div></div>
    </div>
    <div class="rings">${W_RING.repeat(3)}</div>
    <div class="page-r">
      ${pic ? `<div class="s-pic">${wallImg([pic], s.title || '名场面配图')}</div>`
        : s ? `<div class="s-text"><p>${charEsc(s.text)}</p></div>`
        : '<div class="s-text none"><p>还没有 TA 的名场面<br>读到心动处，点一下「藏」</p></div>'}
      ${s ? `<div class="s-bar"><button type="button" class="s-title${s.title ? '' : ' blank'}" data-w="title" title="给这一幕题个名">${charEsc(s.title || '题个名')}</button>
        ${scenes.length > 1 ? `<span class="s-page"><button type="button" data-w="prev" aria-label="上一幕">‹</button>${n + 1} / ${scenes.length}<button type="button" data-w="next" aria-label="下一幕">›</button></span>` : ''}</div>
      ${pic ? `<p class="s-quote">${charEsc(s.text)}</p>` : ''}
      <div class="s-from"><span>${wallDay(s.createdAt) ? `收于 ${wallDay(s.createdAt)}` : ''}</span><button type="button" data-w="pic">${pic ? '换图' : '配一张图'}</button>${state.books.some(b => b.id === s.bookId) ? '<button type="button" data-w="goto">回到原文</button>' : ''}</div>`
      : `<div class="s-from"><span></span><button type="button" data-w="scenes">从卡册里挑</button></div>`}
    </div>
    ${wallWriting === c.id ? `<form class="note-rib">${W_HEART}<input maxlength="60" aria-label="写给${charEsc(c.name)}的寄语" placeholder="写给${charEsc(shortName(c))}的一句话" value="${charEsc(c.say)}"><button class="btn primary">系上</button></form>`
      : c.say ? `<div class="note-rib">${W_HEART}<span>${charEsc(c.say)}</span><small>${wallDay(c.sayAt)}</small></div>` : ''}
  </article>`;
}

function wallRoot() {
  let root = document.getElementById('char-wall');
  if (!root) {
    root = document.createElement('div');
    root.id = 'char-wall';
    root.className = 'wall';
    getCharsRoot().before(root);
    const back = document.createElement('div');
    back.id = 'wall-back';
    back.innerHTML = '<button type="button" class="btn small" data-w="wall">‹ 回到角色墙</button>';
    root.after(back);
  }
  return root;
}

/** 由 renderCharacters 调用；返回 true 表示现在显示的是墙，不用再画档案 */
function renderWall() {
  const root = wallRoot();
  root.hidden = !wallView;
  document.getElementById('wall-back').hidden = wallView;
  getCharsRoot().hidden = wallView;
  document.body.classList.toggle('wall-on', wallView);
  if (!wallView) return false;
  const books = wallBooks();
  if (!books.some(b => b.id === wallBook)) wallBook = books[0]?.id ?? null;
  const b = books.find(x => x.id === wallBook);
  const mine = b && state.books.find(x => x.id === b.id);
  const read = mine?.total ? Math.min(100, Math.floor(mine.read.reduce((n, [x, y]) => n + y - x + 1, 0) / mine.total * 100)) : 0;
  const scenes = b ? new Set(b.chars.flatMap(charScenes)).size : 0;
  if (b) dealScenes(b.chars);
  const tabsAt = root.querySelector('.wall-tabs')?.scrollLeft || 0;
  root.innerHTML = `
    ${books.length ? `<div class="wall-tabs" role="tablist" aria-label="作品">${books.map(x => `<button type="button" class="wall-tab" role="tab" aria-selected="${x === b}" data-wb="${charEsc(x.id)}">${charEsc(x.title)}<small>${x.chars.length} 位</small></button>`).join('')}</div>` : ''}
    <section class="wall-book">
      <header class="wall-head"><h2>${charEsc(b?.title || '角色墙')}</h2>
        ${b ? `<p>${b.chars.length} 位角色 · ${scenes} 张名场面${mine ? ` · 读到 ${read}%` : ''}</p>` : ''}
        <span class="wall-tools"><button type="button" class="btn small" data-w="files">全部档案与工具</button><button type="button" class="btn small primary" data-w="new">+ 新建角色</button></span></header>
      ${b?.chars.length ? `<div class="wall-list">${b.chars.map((c, i) => wallLeaf(c, i === 0)).join('')}</div>`
        : `<div class="wall-empty"><p>这一册还空着</p><span>在阅读页选中角色的名字，点「+ 设为角色」，TA 就会挂到这里。</span></div>`}
    </section>`;
  const tabs = root.querySelector('.wall-tabs');
  if (tabs) tabs.scrollLeft = tabsAt;
  fillWallImgs(root);
  if (document.getElementById('char-album')?.open) renderAlbum();
  return true;
}

/** 只重画一位，翻名场面时整页不闪 */
function redrawLeaf(c, focus) {
  const old = document.querySelector(`#char-wall [data-wc="${CSS.escape(c.id)}"]`);
  if (!old) return;
  const box = document.createElement('div');
  box.innerHTML = wallLeaf(c, old.classList.contains('lead-leaf'));
  const leaf = box.firstElementChild;
  old.replaceWith(leaf);
  fillWallImgs(leaf);
  if (focus) leaf.querySelector(focus)?.focus();
}

/* ---------- 卡集 ---------- */
const albumBox = document.createElement('dialog');
albumBox.id = 'char-album';
albumBox.setAttribute('aria-labelledby', 'album-title');
document.body.append(albumBox);

function renderAlbum() {
  const c = wallChar(albumChar);
  if (!c) return albumBox.close();
  const name = charEsc(shortName(c)), on = wallOutfit(c);
  const under = o => `<b>${name}［${charEsc(o.name)}］</b>${o === on ? '<small>正在墙上展示</small>' : `<button type="button" class="btn small" data-wear="${charEsc(o.id)}">挂到墙上</button>`}`;
  const slot = (kind, o) => `<button type="button" class="al-empty" data-up="${kind}" data-oid="${charEsc(o.id)}"><b>+</b>放一张进来</button>`;
  const add = '<div class="al-card"><button type="button" class="al-empty" data-newfit><b>+</b>添一套新装</button></div>';
  let body;
  if (albumTab === 'cards') {
    body = c.wardrobe.map(o => {
      const card = longCardOf(c, o);
      return `<div class="al-card">${card ? `<button type="button" class="al-pic" data-long="${charEsc(o.id)}" aria-label="展开${charEsc(o.name)}长卡">${wallImg([card.id || card.path], o.name)}</button>` : slot('long', o)}${under(o)}</div>`;
    }).join('') + add;
  } else if (albumTab === 'looks') {
    body = c.wardrobe.map(o => {
      const keys = [o.portraitAssetId, o.imagePath || builtinPortrait(o)].filter(Boolean);
      return `<div class="al-card">${keys.length ? `<button type="button" class="al-pic" data-view="${charEsc(keys.join('|'))}" data-alt="${charEsc(`${c.name} · ${o.name}`)}" aria-label="放大${charEsc(o.name)}立绘">${wallImg(keys, o.name)}${W_FRAME}</button>` : slot('look', o)}${under(o)}${keys.length ? `<button type="button" class="al-link" data-up="look" data-oid="${charEsc(o.id)}">换一张</button>` : ''}</div>`;
    }).join('') + add;
  } else {
    const mine = charScenes(c), rest = state.cards.filter(x => (!c.bookId || x.bookId === c.bookId) && !mine.includes(x));
    body = mine.map(s => {
      const pic = scenePicKey(s);
      return `<div class="al-card al-scene" data-card="${charEsc(s.id)}">${pic ? `<button type="button" class="al-pic" data-view="${charEsc(pic)}" data-alt="${charEsc(s.title || '名场面')}" aria-label="放大配图">${wallImg([pic], s.title || '名场面')}</button>` : `<button type="button" class="al-empty" data-up="scene"><b>+</b>给这一幕配图</button>`}
        <b>${charEsc(s.title || '还没题名')}</b><p>${charEsc(s.text)}</p>
        <span class="al-links"><button type="button" class="al-link" data-name>题名</button>${pic ? '<button type="button" class="al-link" data-up="scene">换图</button>' : ''}<button type="button" class="al-link" data-link="0">从 TA 这里取下</button></span></div>`;
    }).join('') || '<p class="muted al-note">还没有 TA 的名场面。句子里出现名字的会自动挂上来，没写名字的可以在下面挑。</p>';
    if (rest.length) body += `<div class="al-rest"><h4>这本书里其他的名场面</h4>${rest.map(s => `<div data-card="${charEsc(s.id)}"><p>${charEsc(s.text)}</p><button type="button" class="btn small" data-link="1">挂上</button></div>`).join('')}</div>`;
  }
  const top = albumBox.scrollTop;
  albumBox.innerHTML = `<div class="al-head"><h3 id="album-title">${name}的卡集</h3><button type="button" class="btn small" data-close>关闭</button></div>
    <div class="al-tabs" role="tablist">${[['cards', '典藏长卡'], ['looks', '立绘'], ['scenes', '名场面']].map(([k, t]) => `<button type="button" role="tab" aria-selected="${k === albumTab}" data-tab-to="${k}">${t}</button>`).join('')}</div>
    <div class="al-grid ${albumTab}">${body}</div>`;
  if (!albumBox.open) albumBox.showModal();
  albumBox.scrollTop = top;
  fillWallImgs(albumBox);
}
function openAlbum(c, tab = 'cards') { albumChar = c.id; albumTab = tab; renderAlbum(); }

/* ---------- 存取 ---------- */
const wallFile = document.createElement('input');
wallFile.type = 'file'; wallFile.accept = 'image/*'; wallFile.hidden = true; wallFile.id = 'wall-file';
document.body.append(wallFile);
let wallFileThen = null;
const askPicture = then => { wallFileThen = then; wallFile.value = ''; wallFile.click(); };
wallFile.addEventListener('change', async () => {
  const file = wallFile.files[0], then = wallFileThen;
  if (!file || !then) return;
  if (!file.type.startsWith('image/')) return charToast('请选一张图片');
  try { await then(file); } catch { charToast('没存上，可能是空间不够'); }
});
async function putPicture(key, file) {
  await DB.put('assets', key, { name: file.name, blob: file });
  if (_charImgUrls.has(key)) { URL.revokeObjectURL(_charImgUrls.get(key)); _charImgUrls.delete(key); }
  for (const id of [...wallPics.keys()]) if (id.split('|').includes(key)) wallPics.delete(id);
}
const uploadScene = card => askPicture(async file => {
  const key = `pic:scene_${String(card.id).replace(/[^\w-]/g, '')}`;
  await putPicture(key, file);
  card.picId = key;
  charSaveAll(); renderCharacters(); charToast('配图已换上');
});
const uploadLook = (c, o) => askPicture(async file => {
  const key = `pic:${c.id}_${o.id}`;
  await putPicture(key, file);
  o.portraitAssetId = key; o.status = 'done';
  o.updatedAt = c.updatedAt = charNow();
  charSaveAll(); renderCharacters(); charToast('立绘已保存到本地');
});
function nameScene(card) {
  const v = prompt('给这一幕题个名（最多 12 个字，留空则清掉）：', card.title || '');
  if (v === null) return;
  card.title = v.trim().slice(0, 12);
  charSaveAll(); renderCharacters();
}
async function gotoScene(card) {
  if (state.activeBook !== card.bookId) await openBook(card.bookId);
  switchTab('read');
  if (state.activeBook === card.bookId && paragraphs.length) jumpTo(card.index);
}
function openFile(c) {
  wallView = false;
  if (c) { selectedCharId = c.id; charBookFilter = c.bookId || 'all'; }
  charScanResults = [];
  renderCharacters();
  window.scrollTo(0, 0);
}

/* ---------- 点击 ---------- */
document.addEventListener('click', e => {   // 已经在这一页时再点「角色卡」，回到墙
  if (e.target.closest?.('.tab[data-tab="chars"]') && document.body.dataset.tab === 'chars') wallView = true;
}, true);

document.getElementById('tab-chars').addEventListener('click', e => {
  const b = e.target.closest('[data-w], [data-wb]');
  if (!b) return;
  if (b.dataset.wb !== undefined) { wallBook = b.dataset.wb; wallWriting = ''; return renderWall(); }
  const act = b.dataset.w;
  if (act === 'wall') { wallView = true; renderCharacters(); return window.scrollTo(0, 0); }
  if (act === 'files') return openFile(state.characters.find(c => c.bookId === wallBook));
  if (act === 'new') {
    const name = prompt('输入角色名：')?.trim();
    if (!name) return;
    const book = state.books.find(x => x.id === wallBook) || (wallBook === '' ? null : charCurBook());
    const c = createCharacter({ name, book });
    if (c) { wallBook = c.bookId; renderWall(); }
    return;
  }
  const c = wallChar(b.closest('[data-wc]')?.dataset.wc);
  if (!c) return;
  const scenes = charScenes(c), n = Math.min(wallAt.get(c.id) || 0, Math.max(0, scenes.length - 1)), s = scenes[n];
  if (act === 'album') openAlbum(c);
  if (act === 'scenes') openAlbum(c, 'scenes');
  if (act === 'file') openFile(c);
  if (act === 'pin') { for (const x of state.characters) if (x.bookId === c.bookId) x.pinned = x === c; charSaveAll(); renderWall(); }
  if (act === 'say') {
    const before = wallChar(wallWriting);
    wallWriting = wallWriting === c.id ? '' : c.id;
    if (before && before !== c) redrawLeaf(before);
    redrawLeaf(c, wallWriting ? '.note-rib input' : '[data-w="say"]');
  }
  if (act === 'prev' || act === 'next') { wallAt.set(c.id, (n + (act === 'next' ? 1 : scenes.length - 1)) % scenes.length); redrawLeaf(c, `[data-w="${act}"]`); }
  if (act === 'title' && s) nameScene(s);
  if (act === 'pic' && s) uploadScene(s);
  if (act === 'goto' && s) gotoScene(s);
});
document.getElementById('tab-chars').addEventListener('submit', e => {
  const c = wallChar(e.target.closest('[data-wc]')?.dataset.wc);
  if (!c || !e.target.matches('.note-rib')) return;
  e.preventDefault();
  c.say = e.target.querySelector('input').value.trim();
  c.sayAt = c.say ? charNow() : '';
  wallWriting = '';
  charSaveAll();
  redrawLeaf(c, '[data-w="say"]');
});

albumBox.addEventListener('click', async e => {
  if (e.target === albumBox) return albumBox.close();
  const b = e.target.closest('button'), c = wallChar(albumChar);
  if (!b || !c) return;
  const d = b.dataset, o = c.wardrobe.find(w => w.id === (d.oid || d.wear || d.long));
  const card = state.cards.find(x => String(x.id) === b.closest('[data-card]')?.dataset.card);
  if ('close' in d) return albumBox.close();
  if (d.tabTo) { albumTab = d.tabTo; albumBox.scrollTop = 0; return renderAlbum(); }
  if (d.long && o) return LongCard.open(c, o);
  if (d.view) return LongCard.show(await wallPicUrl(d.view.split('|')), d.alt);
  if (d.wear && o) { c.activeOutfitId = o.id; c.updatedAt = charNow(); charSaveAll(); return renderCharacters(); }
  if ('newfit' in d) {
    const name = prompt('输入新套装名（如：圣诞晚宴 / 雨夜斗篷）：')?.trim();
    if (!name) return;
    c.wardrobe.push(cleanOutfit({ id: charUid('outfit'), name, status: 'draft' }));
    c.updatedAt = charNow(); charSaveAll();
    return renderAlbum();
  }
  if (d.up === 'long' && o) return askPicture(file => LongCard.save(c, o, file));
  if (d.up === 'look' && o) return uploadLook(c, o);
  if (d.up === 'scene' && card) return uploadScene(card);
  if ('name' in d && card) return nameScene(card);
  if (d.link && card) { card.charLinks = { ...card.charLinks, [c.id]: d.link === '1' }; wallAt.delete(c.id); charSaveAll(); return renderCharacters(); }
});

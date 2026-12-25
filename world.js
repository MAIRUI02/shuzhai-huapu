'use strict';

/* =========================================================
 * 世界书 / 场景卡 / 大地图 / 物件背包 / 双引擎待生图队列 / 工坊
 * 轻量元数据存 localStorage ('shuzhai_world_v1')，图片本体走 db.js 的 assets 仓库。
 * 纯正向积累、零外链、不修改阅读正文区排版。
 * ========================================================= */

const WORLD_KEY = 'shuzhai_world_v1';
const SCENE_CATS = ['上课', '住宿', '商业', '秘境', '宴会', '决斗', '交通', '其他'];
const ITEM_STATUSES = ['随身携带', '收藏', '赠与', '遗失'];
const BOOK_TAG_PRESETS = ['已完结', '连载中', '同人', '悬疑', '二刷', '收藏'];
const WORKSHOP_ITEMS = [
  { id: 'ws_frame', name: '空白古风相框', cost: 25, desc: '解锁角色/名场面装裱标记' },
  { id: 'ws_wax', name: '火漆印章组', cost: 30, desc: '章节与场景卡专属火漆印记' },
  { id: 'ws_stand', name: '花圃道具底座', cost: 40, desc: '花圃陈列架解锁第 3 个展示位' },
  { id: 'ws_map', name: '羊皮纸地图纹', cost: 35, desc: '场景大地图默认复古纹理底纸' },
  { id: 'ws_star', name: '金星书签光', cost: 50, desc: '伴读与夜读灯金色微光标记' },
];

const wUid = p => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
const wNow = () => new Date().toISOString();
const wEsc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const wToast = msg => { if (typeof toast === 'function') toast(msg); };
const wBook = () => (typeof activeBook === 'function' ? activeBook() : null);
const wChapterAt = idx => (typeof charChapterAt === 'function' ? charChapterAt(idx) : '');

function wHash(str) {
  let h = 5381;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return (h >>> 0).toString(36);
}

function defaultWorld() {
  return {
    schemaVersion: 1,
    scenes: [],
    items: [],
    maps: {},
    queue: [],
    bookMeta: {},
    unlocked: { milestones: [], workshop: [], letterCount: 0 },
  };
}

let worldData = loadWorld();
let worldSubTab = 'map'; // 'map' | 'items' | 'queue' | 'workshop'
let worldBookFilter = 'current'; // 'current' | 'all' | bookId
let selectedSceneId = '';
let selectedItemId = '';
let forceMapPreview = false;
const _worldImgUrls = new Map();

function loadWorld() {
  try {
    const raw = JSON.parse(localStorage.getItem(WORLD_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return defaultWorld();
    return {
      schemaVersion: 1,
      scenes: Array.isArray(raw.scenes) ? raw.scenes : [],
      items: Array.isArray(raw.items) ? raw.items : [],
      maps: raw.maps && typeof raw.maps === 'object' ? raw.maps : {},
      queue: Array.isArray(raw.queue) ? raw.queue : [],
      bookMeta: raw.bookMeta && typeof raw.bookMeta === 'object' ? raw.bookMeta : {},
      unlocked: {
        milestones: Array.isArray(raw.unlocked?.milestones) ? raw.unlocked.milestones : [],
        workshop: Array.isArray(raw.unlocked?.workshop) ? raw.unlocked.workshop : [],
        letterCount: Number.isFinite(raw.unlocked?.letterCount) ? raw.unlocked.letterCount : 0,
      },
    };
  } catch {
    return defaultWorld();
  }
}

function saveWorld() {
  try {
    localStorage.setItem(WORLD_KEY, JSON.stringify(worldData));
  } catch {}
  updateExploreBadge();
  renderGardenShowcase();
}

async function resolveWorldImg(assetId, imagePath) {
  if (assetId && typeof DB !== 'undefined') {
    if (_worldImgUrls.has(assetId)) return _worldImgUrls.get(assetId);
    try {
      const rec = await DB.get('assets', assetId);
      if (rec?.blob) {
        const url = URL.createObjectURL(rec.blob);
        _worldImgUrls.set(assetId, url);
        return url;
      }
    } catch {}
  }
  return imagePath || '';
}

/* ---------- 里程碑 / 漂流瓶（纯正向鼓励） ---------- */
function checkWorldMilestones() {
  const u = worldData.unlocked;
  const charCount = (typeof state !== 'undefined' && Array.isArray(state.characters)) ? state.characters.length : 0;
  const rules = [
    { id: 'ms_char_1', ok: charCount >= 1, msg: '初遇人物 · 首次收录角色卡 +10 书币', coins: 10, love: 1 },
    { id: 'ms_scene_1', ok: worldData.scenes.length >= 1, msg: '初览风物 · 首次收录场景卡 +10 书币', coins: 10, love: 1 },
    { id: 'ms_scene_3', ok: worldData.scenes.length >= 3, msg: '绘成舆图 · 解锁大地图模式 +20 书币', coins: 20, love: 2 },
    { id: 'ms_item_3', ok: worldData.items.length >= 3, msg: '囊中珍藏 · 收录 3 件物件 +15 书币', coins: 15, love: 1 },
  ];
  let changed = false;
  for (const r of rules) {
    if (r.ok && !u.milestones.includes(r.id)) {
      u.milestones.push(r.id);
      if (typeof state !== 'undefined') {
        state.coins = (state.coins || 0) + r.coins;
        if (state.res) state.res.love = (state.res.love || 0) + r.love;
        if (typeof renderWallet === 'function') renderWallet();
        if (typeof save === 'function') save();
      }
      wToast(r.msg);
      changed = true;
    }
  }
  const total = charCount + worldData.scenes.length + worldData.items.length;
  const step = Math.floor(total / 5);
  if (step > u.letterCount) {
    u.letterCount = step;
    const notes = ['灯笼下新挂了一封信：今天也读得很认真呢。', '书页间落下一张书签：慢慢读，好风景都在后面。', '花圃递来一句问候：你收录的每一笔都在让这本书长出样子。'];
    wToast(notes[step % notes.length]);
    changed = true;
  }
  if (changed) saveWorld();
}

/* ---------- 创建场景 / 物件（供划词条与手动调用） ---------- */
function promptForScene(s) {
  return [s.sceneTags || s.name, s.category ? `${s.category}` : '', 'architectural illustration, detailed environment, atmospheric lighting, no humans'].filter(Boolean).join(', ');
}

function promptForItem(it) {
  const details = [it.name, it.material, it.core, it.kind].filter(Boolean).join(', ');
  return [details, it.itemTags, 'single object, centered, game icon, simple background, transparent background, clean silhouette'].filter(Boolean).join(', ');
}

function enqueueRender({ targetType, targetId, bookId, title, engine, prompt }) {
  const cleanPrompt = String(prompt || '').trim();
  if (!cleanPrompt) return null;
  const hash = wHash(`${engine}:${cleanPrompt}`);
  const dup = worldData.queue.find(q => q.promptHash === hash && (q.status === 'pending' || q.status === 'done'));
  if (dup) return dup;
  const rec = {
    id: wUid('rq'),
    targetType,
    targetId,
    bookId: bookId || '',
    title: title || '未命名',
    engine: engine || (targetType === 'character' || targetType === 'outfit' ? 'novelai' : 'comfyui'),
    prompt: cleanPrompt,
    promptHash: hash,
    status: 'pending',
    createdAt: wNow(),
  };
  worldData.queue.unshift(rec);
  saveWorld();
  return rec;
}

function addSceneFromSelection({ name, text, paraIndex, book }) {
  const cleanName = String(name || '').trim().slice(0, 20);
  if (!cleanName) return null;
  const b = book || wBook();
  const existed = worldData.scenes.find(s => s.name === cleanName && (!b || !s.bookId || s.bookId === b.id));
  if (existed) {
    if (text && !existed.note) existed.note = text.slice(0, 80);
    selectedSceneId = existed.id;
    saveWorld();
    wToast(`场景「${cleanName}」已存在，已选中`);
    return existed;
  }
  const idx = worldData.scenes.filter(s => !b || s.bookId === b.id).length;
  const x = 18 + ((idx * 23) % 64);
  const y = 24 + ((idx * 29) % 52);
  const s = {
    id: wUid('scene'),
    bookId: b?.id || '',
    bookTitle: b?.title || '',
    name: cleanName,
    category: '其他',
    note: String(text || '').trim().slice(0, 120),
    paraIndex: Number.isInteger(paraIndex) ? paraIndex : null,
    chapter: Number.isInteger(paraIndex) ? wChapterAt(paraIndex) : '',
    mapPos: { x, y },
    characterIds: [],
    engine: 'comfyui',
    sceneTags: '',
    imagePath: '',
    assetId: '',
    promptHash: '',
    updatedAt: wNow(),
  };
  worldData.scenes.push(s);
  selectedSceneId = s.id;
  enqueueRender({ targetType: 'scene', targetId: s.id, bookId: s.bookId, title: `场景 · ${s.name}`, engine: 'comfyui', prompt: promptForScene(s) });
  saveWorld();
  checkWorldMilestones();
  wToast(`已加入场景卡：${s.name}（默认归入 ComfyUI 队列）`);
  return s;
}

function addItemFromSelection({ name, text, paraIndex, book, ownerCharId = '' }) {
  const cleanName = String(name || '').trim().slice(0, 24);
  if (!cleanName) return null;
  const b = book || wBook();
  const existed = worldData.items.find(i => i.name === cleanName && (!b || !i.bookId || i.bookId === b.id));
  if (existed) {
    if (ownerCharId) existed.ownerCharId = ownerCharId;
    selectedItemId = existed.id;
    saveWorld();
    wToast(`物件「${cleanName}」已在背包中`);
    return existed;
  }
  const it = {
    id: wUid('item'),
    bookId: b?.id || '',
    bookTitle: b?.title || '',
    name: cleanName,
    kind: '道具',
    material: '',
    core: '',
    length: '',
    effect: '',
    note: String(text || '').trim().slice(0, 140),
    status: '随身携带',
    ownerCharId,
    paraIndex: Number.isInteger(paraIndex) ? paraIndex : null,
    chapter: Number.isInteger(paraIndex) ? wChapterAt(paraIndex) : '',
    engine: 'comfyui',
    itemTags: '',
    imagePath: '',
    assetId: '',
    promptHash: '',
    showcase: false,
    updatedAt: wNow(),
  };
  worldData.items.unshift(it);
  selectedItemId = it.id;
  enqueueRender({ targetType: 'item', targetId: it.id, bookId: it.bookId, title: `物件 · ${it.name}`, engine: 'comfyui', prompt: promptForItem(it) });
  saveWorld();
  checkWorldMilestones();
  wToast(`已收入物件/背包：${it.name}`);
  return it;
}

/* ---------- 专注时段「夜读灯」（15 分钟纯正向加成） ---------- */
let _readingActiveMs = 0;
let _lastTickAt = Date.now();
let _nightLampLit = false;

function initNightLamp() {
  setInterval(() => {
    const now = Date.now();
    const dt = now - _lastTickAt;
    _lastTickAt = now;
    if (document.body.dataset.tab === 'read' && document.visibilityState === 'visible' && dt < 60000) {
      _readingActiveMs += dt;
      if (!_nightLampLit && _readingActiveMs >= 15 * 60 * 1000) {
        _nightLampLit = true;
        if (typeof state !== 'undefined' && state.res) {
          state.res.dew = (state.res.dew || 0) + 1;
          if (typeof renderWallet === 'function') renderWallet();
          if (typeof save === 'function') save();
        }
        wToast('夜读灯已点亮 · 专注满 15 分钟，赠雨露 +1');
        updateExploreBadge();
      }
    }
  }, 30000);
}

/* ---------- 探索度徽标 & 阅读辅助提示 ---------- */
function updateExploreBadge() {
  const prog = document.getElementById('progress');
  if (!prog) return;
  let badge = document.getElementById('world-explore-badge');
  if (!badge) {
    badge = document.createElement('span');
    badge.id = 'world-explore-badge';
    badge.className = 'world-explore-badge';
    prog.insertBefore(badge, document.getElementById('btn-next'));
  }
  const b = wBook();
  const cCount = (typeof state !== 'undefined' && Array.isArray(state.characters))
    ? state.characters.filter(c => !b || !c.bookId || c.bookId === b.id).length : 0;
  const sCount = worldData.scenes.filter(s => !b || !s.bookId || s.bookId === b.id).length;
  const iCount = worldData.items.filter(i => !b || !i.bookId || i.bookId === b.id).length;
  const lamp = _nightLampLit ? ' · 夜读灯亮' : '';
  badge.textContent = `收录 ${cCount}人·${sCount}景·${iCount}物${lamp}`;
  badge.title = '点击打开场景与大地图';
  badge.onclick = () => { if (typeof switchTab === 'function') switchTab('scenes'); };
}

/* ---------- 花圃「道具陈列架」 ---------- */
function renderGardenShowcase() {
  const below = document.querySelector('#tab-garden .garden-below');
  if (!below) return;
  let box = document.getElementById('world-showcase');
  const maxSlots = worldData.unlocked.workshop.includes('ws_stand') ? 3 : 2;
  const shown = worldData.items.filter(i => i.showcase).slice(0, maxSlots);
  if (!box) {
    box = document.createElement('section');
    box.id = 'world-showcase';
    box.className = 'box world-showcase';
    below.prepend(box);
  }
  if (!shown.length) {
    box.innerHTML = `<h3>长案陈列</h3><p class="muted">在「场景 → 物件与背包」里勾上「摆上花圃」，把书里的魔杖、信物摆出来吧（最多 ${maxSlots} 件）。</p>`;
    return;
  }
  box.innerHTML = `<h3>长案陈列（${shown.length}/${maxSlots}）</h3><div class="showcase-row">${shown.map(it => `
    <button type="button" class="showcase-chip" data-showcase-item="${wEsc(it.id)}">
      <span class="sc-icon" data-w-img="${wEsc(it.assetId)}" data-w-path="${wEsc(it.imagePath)}">${wEsc(it.name.slice(0, 1))}</span>
      <span class="sc-name">${wEsc(it.name)}</span>
    </button>
  `).join('')}</div>`;
  box.querySelectorAll('[data-showcase-item]').forEach(btn => {
    btn.addEventListener('click', () => {
      const it = worldData.items.find(x => x.id === btn.dataset.showcaseItem);
      if (!it) return;
      if (Number.isInteger(it.paraIndex) && typeof switchTab === 'function' && typeof goTo === 'function') {
        switchTab('read');
        goTo(it.paraIndex, true);
      } else {
        worldSubTab = 'items';
        selectedItemId = it.id;
        if (typeof switchTab === 'function') switchTab('scenes');
      }
    });
  });
  hydrateWorldImgs(box);
}

/* ---------- 随机拾一笺增强（跳回原文） ---------- */
function enhancePickDialog() {
  const btn = document.getElementById('btn-pick-jump');
  if (!btn || btn.dataset.bound) return;
  btn.dataset.bound = '1';
  btn.addEventListener('click', () => {
    const text = document.getElementById('pick-text')?.textContent?.trim();
    const dlg = document.getElementById('pick');
    if (dlg?.open) dlg.close();
    if (!text || typeof paragraphs === 'undefined' || !Array.isArray(paragraphs)) return;
    const key = text.slice(0, 18);
    const idx = paragraphs.findIndex(p => String(p).includes(key));
    if (idx >= 0 && typeof switchTab === 'function' && typeof goTo === 'function') {
      switchTab('read');
      goTo(idx, true);
    } else {
      wToast('当前打开的书里没找到这句，可能属于另一本书');
    }
  });
}

async function hydrateWorldImgs(scope) {
  const nodes = scope.querySelectorAll('[data-w-img], [data-w-path]');
  for (const el of nodes) {
    const url = await resolveWorldImg(el.dataset.wImg, el.dataset.wPath);
    if (url) el.innerHTML = `<img src="${url}" alt="">`;
  }
}

/* ---------- 渲染「场景 / 地图 / 背包 / 队列 / 工坊」面板 ---------- */
function getScenesRoot() {
  let root = document.getElementById('scenes-root');
  if (!root) {
    let tab = document.getElementById('tab-scenes');
    if (!tab) {
      tab = document.createElement('main');
      tab.id = 'tab-scenes';
      tab.className = 'panel';
      document.getElementById('tab-chars')?.after(tab);
    }
    root = document.createElement('div');
    root.id = 'scenes-root';
    tab.appendChild(root);
  }
  return root;
}

function getFilteredBookId() {
  const b = wBook();
  if (worldBookFilter === 'all') return null;
  if (worldBookFilter === 'current') return b?.id || '';
  return worldBookFilter;
}

function renderScenes() {
  const root = getScenesRoot();
  const b = wBook();
  const filterId = getFilteredBookId();
  const scenes = worldData.scenes.filter(s => filterId === null || !s.bookId || s.bookId === filterId);
  const items = worldData.items.filter(i => filterId === null || !i.bookId || i.bookId === filterId);
  const pendingCount = worldData.queue.filter(q => q.status === 'pending').length;

  root.innerHTML = `
    <div class="world-bar">
      <div class="chips" role="tablist">
        <button type="button" class="btn small${worldSubTab === 'map' ? ' primary' : ' ghost'}" data-wtab="map">大地图与场景 (${scenes.length})</button>
        <button type="button" class="btn small${worldSubTab === 'items' ? ' primary' : ' ghost'}" data-wtab="items">物件与背包 (${items.length})</button>
        <button type="button" class="btn small${worldSubTab === 'queue' ? ' primary' : ' ghost'}" data-wtab="queue">待生图队列 (${pendingCount})</button>
        <button type="button" class="btn small${worldSubTab === 'workshop' ? ' primary' : ' ghost'}" data-wtab="workshop">工坊与书签</button>
      </div>
      <span class="spacer"></span>
      <select id="world-book-filter" aria-label="按书筛选">
        <option value="current"${worldBookFilter === 'current' ? ' selected' : ''}>当前书${b ? ` · ${wEsc(b.title.slice(0, 12))}` : ''}</option>
        <option value="all"${worldBookFilter === 'all' ? ' selected' : ''}>全部书目</option>
      </select>
    </div>
    <div id="world-body"></div>
  `;

  const body = root.querySelector('#world-body');
  if (worldSubTab === 'map') renderWorldMap(body, scenes, b);
  else if (worldSubTab === 'items') renderWorldItems(body, items, b);
  else if (worldSubTab === 'queue') renderWorldQueue(body);
  else renderWorldWorkshop(body, b);

  hydrateWorldImgs(body);
}

function renderWorldMap(body, scenes, book) {
  if (!scenes.some(s => s.id === selectedSceneId)) selectedSceneId = scenes[0]?.id || '';
  const cur = scenes.find(s => s.id === selectedSceneId) || null;
  const unlockedMap = scenes.length >= 3 || forceMapPreview;
  const mapKey = book?.id || 'global';
  const mapMeta = worldData.maps[mapKey] || {};
  const mapBgStyle = worldData.unlocked.workshop.includes('ws_map') ? ' world-map-parchment' : '';

  const sortedForRoute = [...scenes].filter(s => Number.isInteger(s.paraIndex)).sort((a, b) => a.paraIndex - b.paraIndex);
  const routePoints = sortedForRoute.map(s => `${s.mapPos.x},${s.mapPos.y}`).join(' ');

  body.innerHTML = `
    <div class="world-actions">
      <button type="button" class="btn small primary" id="btn-scene-new">+ 新建场景</button>
      ${scenes.length < 3 ? `<button type="button" class="btn small" id="btn-map-toggle">${forceMapPreview ? '切回卡片列表' : '提前预览大地图'}</button>` : ''}
      <label class="btn small ghost">上传无字大地图底图<input type="file" id="world-map-input" accept="image/*" hidden></label>
      <button type="button" class="btn small ghost" id="btn-map-prompt">复制地图 ComfyUI Prompt</button>
    </div>
    ${unlockedMap ? `
      <div class="world-map-layout">
        <div class="world-map-stage${mapBgStyle}" id="world-map-stage" data-map-img="${wEsc(mapMeta.assetId || '')}" data-map-path="${wEsc(mapMeta.imagePath || '')}">
          <div class="world-map-bg" id="world-map-bg"></div>
          <svg class="world-map-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            ${sortedForRoute.length >= 2 ? `<polyline points="${routePoints}" fill="none" stroke="currentColor" stroke-width="0.6" stroke-dasharray="2 1.6" />` : ''}
          </svg>
          ${scenes.map(s => `
            <button type="button" class="map-pin${s.id === selectedSceneId ? ' active' : ''}" data-pin-id="${wEsc(s.id)}" style="left:${s.mapPos.x}%;top:${s.mapPos.y}%" title="${wEsc(s.name)}（可拖动换位）">
              <span class="pin-dot"></span>
              <span class="pin-label">${wEsc(s.name)}</span>
            </button>
          `).join('')}
          ${!scenes.length ? '<p class="muted map-empty">还没收录场景，在阅读页选中地点后点「+ 场景」，或点上方「+ 新建场景」。</p>' : ''}
        </div>
        <aside class="world-scene-panel">${cur ? renderSceneDetail(cur) : '<p class="muted">点击地图上的地点图钉查看或编辑标注。</p>'}</aside>
      </div>
    ` : `
      <div class="world-card-grid">
        ${scenes.length ? scenes.map(s => `
          <div class="world-card${s.id === selectedSceneId ? ' active' : ''}" data-scene-pick="${wEsc(s.id)}">
            <div class="world-card-thumb" data-w-img="${wEsc(s.assetId)}" data-w-path="${wEsc(s.imagePath)}">${wEsc(s.name.slice(0, 1))}</div>
            <b>${wEsc(s.name)}</b>
            <small class="muted">${wEsc(s.category)}${s.chapter ? ` · ${wEsc(s.chapter)}` : ''}</small>
            <p>${wEsc(s.note || '暂无标注')}</p>
          </div>
        `).join('') : '<p class="muted">本书还差 3 个场景就能自动点亮大地图。阅读时选中地点点「+ 场景」即可收录。</p>'}
      </div>
      ${cur ? `<div class="world-scene-panel standalone">${renderSceneDetail(cur)}</div>` : ''}
    `}
  `;

  if (unlockedMap) {
    resolveWorldImg(mapMeta.assetId, mapMeta.imagePath).then(url => {
      const bg = body.querySelector('#world-map-bg');
      if (bg && url) bg.style.backgroundImage = `url("${url}")`;
    });
    bindPinDragging(body.querySelector('#world-map-stage'), scenes);
  }
}

function renderSceneDetail(s) {
  const allChars = (typeof state !== 'undefined' && Array.isArray(state.characters)) ? state.characters : [];
  return `
    <div class="scene-detail-head">
      <div class="scene-thumb" data-w-img="${wEsc(s.assetId)}" data-w-path="${wEsc(s.imagePath)}">${wEsc(s.name.slice(0, 1))}</div>
      <div class="scene-head-info">
        <input type="text" id="sf-name" value="${wEsc(s.name)}" placeholder="地点名称">
        <select id="sf-cat">${SCENE_CATS.map(c => `<option value="${c}"${s.category === c ? ' selected' : ''}>${c}</option>`).join('')}</select>
      </div>
    </div>
    <label class="field-block">地点标注（如：他们上魔药课的地方）
      <textarea id="sf-note" rows="2" placeholder="写一句提醒：这是谁常来的地方、发生了什么…">${wEsc(s.note)}</textarea>
    </label>
    <div class="scene-row">
      <label class="btn small">上传场景图<input type="file" id="sf-img-input" accept="image/*" hidden></label>
      ${Number.isInteger(s.paraIndex) ? `<button type="button" class="btn small ghost" data-w-jump="${s.paraIndex}">跳回原文</button>` : ''}
      <button type="button" class="btn small ghost danger" id="btn-scene-del">删除</button>
    </div>
    <div class="scene-chars">
      <small class="muted">常驻 / 相关角色</small>
      <div class="chips">
        ${allChars.length ? allChars.map(c => {
          const on = Array.isArray(s.characterIds) && s.characterIds.includes(c.id);
          return `<button type="button" class="btn small${on ? ' primary' : ' ghost'}" data-scene-char="${wEsc(c.id)}">${wEsc(typeof shortName === 'function' ? shortName(c) : c.name)}</button>`;
        }).join('') : '<span class="muted">暂无角色卡</span>'}
      </div>
    </div>
    <label class="field-block">ComfyUI 场景 Prompt（默认走本地省 NovelAI 额度）
      <textarea id="sf-tags" rows="2" placeholder="英文场景词：dark stone dungeon, potion bottles, candlelight...">${wEsc(s.sceneTags)}</textarea>
    </label>
    <div class="scene-row">
      <button type="button" class="btn small" id="btn-scene-queue">加入 ComfyUI 队列</button>
      <button type="button" class="btn small primary" id="btn-scene-copy">复制 Prompt</button>
    </div>
  `;
}

function bindPinDragging(stage, scenes) {
  if (!stage) return;
  let dragging = null;
  stage.querySelectorAll('.map-pin').forEach(pin => {
    pin.addEventListener('pointerdown', e => {
      dragging = { id: pin.dataset.pinId, el: pin, moved: false, startX: e.clientX, startY: e.clientY };
      pin.setPointerCapture?.(e.pointerId);
      e.stopPropagation();
    });
    pin.addEventListener('pointermove', e => {
      if (!dragging || dragging.el !== pin) return;
      if (Math.hypot(e.clientX - dragging.startX, e.clientY - dragging.startY) > 4) dragging.moved = true;
      if (!dragging.moved) return;
      const rect = stage.getBoundingClientRect();
      const x = Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100));
      const y = Math.max(6, Math.min(94, ((e.clientY - rect.top) / rect.height) * 100));
      pin.style.left = `${x}%`;
      pin.style.top = `${y}%`;
      dragging.x = x;
      dragging.y = y;
    });
    pin.addEventListener('pointerup', () => {
      if (!dragging || dragging.el !== pin) return;
      const s = scenes.find(x => x.id === dragging.id);
      if (s && dragging.moved && dragging.x !== undefined) {
        s.mapPos = { x: Number(dragging.x.toFixed(1)), y: Number(dragging.y.toFixed(1)) };
        s.updatedAt = wNow();
        saveWorld();
      }
      selectedSceneId = dragging.id;
      dragging = null;
      renderScenes();
    });
  });
}

function renderWorldItems(body, items) {
  if (!items.some(i => i.id === selectedItemId)) selectedItemId = items[0]?.id || '';
  const cur = items.find(i => i.id === selectedItemId) || null;
  const allChars = (typeof state !== 'undefined' && Array.isArray(state.characters)) ? state.characters : [];
  body.innerHTML = `
    <div class="world-actions">
      <button type="button" class="btn small primary" id="btn-item-new">+ 新建物件</button>
    </div>
    <div class="world-items-layout">
      <div class="world-item-list">
        ${items.length ? items.map(it => `
          <button type="button" class="world-item-row${it.id === selectedItemId ? ' active' : ''}" data-item-pick="${wEsc(it.id)}">
            <span class="item-thumb" data-w-img="${wEsc(it.assetId)}" data-w-path="${wEsc(it.imagePath)}">${wEsc(it.name.slice(0, 1))}</span>
            <span class="item-info">
              <b>${wEsc(it.name)}${it.showcase ? ' ★' : ''}</b>
              <small class="muted">${wEsc(it.status)}${it.material ? ` · ${wEsc(it.material)}` : ''}</small>
            </span>
          </button>
        `).join('') : '<p class="muted">还没有物件。阅读时选中魔杖、信物、药水等后点「+ 物件」就能收入背包。</p>'}
      </div>
      <div class="world-item-detail">
        ${cur ? `
          <div class="scene-detail-head">
            <div class="scene-thumb" data-w-img="${wEsc(cur.assetId)}" data-w-path="${wEsc(cur.imagePath)}">${wEsc(cur.name.slice(0, 1))}</div>
            <div class="scene-head-info">
              <input type="text" id="if-name" value="${wEsc(cur.name)}" placeholder="物件名称">
              <select id="if-status">${ITEM_STATUSES.map(st => `<option value="${st}"${cur.status === st ? ' selected' : ''}>${st}</option>`).join('')}</select>
            </div>
          </div>
          <div class="item-grid-fields">
            <label>类型 <input type="text" id="if-kind" value="${wEsc(cur.kind)}" placeholder="魔杖 / 药水 / 信物"></label>
            <label>材质 <input type="text" id="if-material" value="${wEsc(cur.material)}" placeholder="冬青木 / 银"></label>
            <label>杖芯/核心 <input type="text" id="if-core" value="${wEsc(cur.core)}" placeholder="凤凰羽毛"></label>
            <label>长度/规格 <input type="text" id="if-length" value="${wEsc(cur.length)}" placeholder="11英寸"></label>
          </div>
          <label class="field-block">效果/用途备注
            <textarea id="if-note" rows="2">${wEsc(cur.note)}</textarea>
          </label>
          <div class="scene-row">
            <label class="muted">归属角色
              <select id="if-owner">
                <option value="">公共 / 未指定</option>
                ${allChars.map(c => `<option value="${wEsc(c.id)}"${cur.ownerCharId === c.id ? ' selected' : ''}>${wEsc(c.name)}</option>`).join('')}
              </select>
            </label>
            <label class="inline-check"><input type="checkbox" id="if-showcase"${cur.showcase ? ' checked' : ''}> 摆上花圃长案</label>
          </div>
          <label class="field-block">ComfyUI 图标 Prompt（默认透明底抠图模板）
            <textarea id="if-tags" rows="2" placeholder="补充英文细节词...">${wEsc(cur.itemTags)}</textarea>
          </label>
          <div class="scene-row">
            <label class="btn small">上传图标<input type="file" id="if-img-input" accept="image/*" hidden></label>
            <button type="button" class="btn small" id="btn-item-queue">加入 ComfyUI 队列</button>
            <button type="button" class="btn small primary" id="btn-item-copy">复制 Prompt</button>
            ${Number.isInteger(cur.paraIndex) ? `<button type="button" class="btn small ghost" data-w-jump="${cur.paraIndex}">原文</button>` : ''}
            <button type="button" class="btn small ghost danger" id="btn-item-del">删除</button>
          </div>
        ` : '<p class="muted">选择或新建一件物件查看设定。</p>'}
      </div>
    </div>
  `;
}

function renderWorldQueue(body) {
  const q = worldData.queue;
  const pending = q.filter(x => x.status === 'pending').length;
  body.innerHTML = `
    <div class="world-actions">
      <span class="muted">待跑 ${pending} 条 · 自动分流：角色/换装走 NovelAI，场景/大地图/物件走 ComfyUI（带 promptHash 去重）</span>
      <span class="spacer"></span>
      <button type="button" class="btn small primary" id="btn-queue-export">导出草稿包 JSON</button>
      <label class="btn small">导入手机草稿包<input type="file" id="queue-import-input" accept=".json,application/json" hidden></label>
    </div>
    <div class="world-queue-list">
      ${q.length ? q.map(r => `
        <div class="queue-row${r.status === 'done' ? ' done' : ''}">
          <span class="q-engine ${r.engine}">${r.engine === 'novelai' ? 'NovelAI' : 'ComfyUI'}</span>
          <div class="q-info">
            <b>${wEsc(r.title)}</b>
            <small class="muted">${wEsc(r.prompt)}</small>
          </div>
          <button type="button" class="btn small ghost" data-q-swap="${wEsc(r.id)}">切引擎</button>
          <button type="button" class="btn small" data-q-copy="${wEsc(r.id)}">复制</button>
          <button type="button" class="btn small${r.status === 'done' ? ' ghost' : ' primary'}" data-q-toggle="${wEsc(r.id)}">${r.status === 'done' ? '已出图' : '标完成'}</button>
          <button type="button" class="btn small ghost" data-q-del="${wEsc(r.id)}" aria-label="删除">×</button>
        </div>
      `).join('') : '<p class="muted">队列是空的。在角色卡、场景或物件里点「加入队列」即可囤着批量跑图。</p>'}
    </div>
  `;
}

function renderWorldWorkshop(body, book) {
  const bId = book?.id || '';
  const meta = bId ? (worldData.bookMeta[bId] ||= { tags: [], rereadCount: 0 }) : null;
  const coins = (typeof state !== 'undefined' && Number.isFinite(state.coins)) ? state.coins : 0;
  body.innerHTML = `
    <section class="ws-sec">
      <h4>花坊装裱工坊（当前书币：${coins}）</h4>
      <div class="ws-grid">
        ${WORKSHOP_ITEMS.map(w => {
          const owned = worldData.unlocked.workshop.includes(w.id);
          return `
            <div class="ws-card${owned ? ' owned' : ''}">
              <b>${wEsc(w.name)}</b>
              <small class="muted">${wEsc(w.desc)}</small>
              <button type="button" class="btn small${owned ? ' ghost' : ' primary'}" data-ws-buy="${w.id}"${owned ? ' disabled' : ''}>${owned ? '已解锁' : `${w.cost} 书币兑换`}</button>
            </div>
          `;
        }).join('')}
      </div>
    </section>
    ${book ? `
      <section class="ws-sec">
        <h4>当前书藏书签与重读纪念 · 《${wEsc(book.title)}》</h4>
        <div class="chips">
          ${BOOK_TAG_PRESETS.map(tag => {
            const on = meta.tags.includes(tag);
            return `<button type="button" class="btn small${on ? ' primary' : ' ghost'}" data-book-tag="${tag}">${tag}</button>`;
          }).join('')}
        </div>
        <div class="scene-row" style="margin-top:10px">
          <span class="muted">已重读次数：<b>${meta.rereadCount || 0}</b> 次</span>
          <button type="button" class="btn small" id="btn-reread-plus">记一次「故地重游」</button>
        </div>
      </section>
    ` : ''}
  `;
}

/* ---------- 事件绑定 ---------- */
function bindWorld() {
  initNightLamp();
  enhancePickDialog();
  renderGardenShowcase();
  updateExploreBadge();

  const root = getScenesRoot();
  root.addEventListener('change', async e => {
    const t = e.target;
    if (t.id === 'world-book-filter') { worldBookFilter = t.value; return renderScenes(); }
    if (t.id === 'world-map-input' && t.files?.[0] && typeof DB !== 'undefined') {
      const key = `pic:map_${wBook()?.id || 'global'}`;
      await DB.put('assets', key, { name: t.files[0].name, blob: t.files[0] });
      worldData.maps[wBook()?.id || 'global'] = { ...(worldData.maps[wBook()?.id || 'global'] || {}), assetId: key, updatedAt: wNow() };
      _worldImgUrls.delete(key);
      saveWorld();
      wToast('大地图底图已保存');
      return renderScenes();
    }
    if (t.id === 'queue-import-input' && t.files?.[0]) {
      try {
        const parsed = JSON.parse(await t.files[0].text());
        const mergeById = (arr, incoming) => {
          if (!Array.isArray(incoming)) return;
          for (const item of incoming) {
            if (item?.id && !arr.some(x => x.id === item.id)) arr.push(item);
          }
        };
        mergeById(worldData.scenes, parsed.scenes);
        mergeById(worldData.items, parsed.items);
        mergeById(worldData.queue, parsed.queue);
        saveWorld();
        wToast('已合并导入离线草稿包');
        renderScenes();
      } catch {
        wToast('草稿包 JSON 解析失败');
      }
      return;
    }

    const s = worldData.scenes.find(x => x.id === selectedSceneId);
    if (s && t.id === 'sf-img-input' && t.files?.[0] && typeof DB !== 'undefined') {
      const key = `pic:scene_${s.id}`;
      await DB.put('assets', key, { name: t.files[0].name, blob: t.files[0] });
      s.assetId = key;
      s.updatedAt = wNow();
      _worldImgUrls.delete(key);
      saveWorld();
      wToast('场景图已保存');
      return renderScenes();
    }
    if (s) {
      if (t.id === 'sf-name') s.name = t.value.trim() || s.name;
      if (t.id === 'sf-cat') s.category = t.value;
      if (t.id === 'sf-note') s.note = t.value;
      if (t.id === 'sf-tags') s.sceneTags = t.value;
      s.updatedAt = wNow();
    }

    const it = worldData.items.find(x => x.id === selectedItemId);
    if (it && t.id === 'if-img-input' && t.files?.[0] && typeof DB !== 'undefined') {
      const key = `pic:item_${it.id}`;
      await DB.put('assets', key, { name: t.files[0].name, blob: t.files[0] });
      it.assetId = key;
      it.updatedAt = wNow();
      _worldImgUrls.delete(key);
      saveWorld();
      wToast('物件图标已保存');
      return renderScenes();
    }
    if (it) {
      if (t.id === 'if-name') it.name = t.value.trim() || it.name;
      if (t.id === 'if-status') it.status = t.value;
      if (t.id === 'if-kind') it.kind = t.value;
      if (t.id === 'if-material') it.material = t.value;
      if (t.id === 'if-core') it.core = t.value;
      if (t.id === 'if-length') it.length = t.value;
      if (t.id === 'if-note') it.note = t.value;
      if (t.id === 'if-owner') it.ownerCharId = t.value;
      if (t.id === 'if-tags') it.itemTags = t.value;
      if (t.id === 'if-showcase') it.showcase = t.checked;
      it.updatedAt = wNow();
    }
    saveWorld();
  });

  root.addEventListener('click', async e => {
    const t = e.target.closest('button, [data-scene-pick]');
    if (!t) return;
    if (t.dataset.wtab) { worldSubTab = t.dataset.wtab; return renderScenes(); }
    if (t.dataset.scenePick) { selectedSceneId = t.dataset.scenePick; return renderScenes(); }
    if (t.dataset.itemPick) { selectedItemId = t.dataset.itemPick; return renderScenes(); }
    if (t.dataset.wJump !== undefined) {
      const idx = Number(t.dataset.wJump);
      if (Number.isInteger(idx) && typeof switchTab === 'function' && typeof goTo === 'function') { switchTab('read'); goTo(idx, true); }
      return;
    }
    if (t.id === 'btn-map-toggle') { forceMapPreview = !forceMapPreview; return renderScenes(); }
    if (t.id === 'btn-scene-new') {
      const name = prompt('输入地点/场景名：');
      if (name?.trim()) { addSceneFromSelection({ name: name.trim(), text: '', paraIndex: null, book: wBook() }); renderScenes(); }
      return;
    }
    if (t.id === 'btn-item-new') {
      const name = prompt('输入物件名（如：冬青木魔杖 / 福灵剂）：');
      if (name?.trim()) { addItemFromSelection({ name: name.trim(), text: '', paraIndex: null, book: wBook() }); renderScenes(); }
      return;
    }
    if (t.id === 'btn-map-prompt') {
      const text = 'top-down vintage parchment fantasy map, hand-drawn cartography, delicate ink lineart, castles forests rivers roads, no text, no labels, blank scroll';
      try { await navigator.clipboard.writeText(text); wToast('已复制无字大地图 ComfyUI Prompt'); } catch { wToast(text); }
      return;
    }
    if (t.id === 'btn-queue-export') {
      const blob = new Blob([JSON.stringify({ schemaVersion: 1, exportedAt: wNow(), ...worldData }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `shuzhai-world-queue-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      return wToast('已导出世界书与待生图队列');
    }
    if (t.dataset.qSwap) {
      const r = worldData.queue.find(x => x.id === t.dataset.qSwap);
      if (r) { r.engine = r.engine === 'novelai' ? 'comfyui' : 'novelai'; saveWorld(); renderScenes(); }
      return;
    }
    if (t.dataset.qCopy) {
      const r = worldData.queue.find(x => x.id === t.dataset.qCopy);
      if (r) { try { await navigator.clipboard.writeText(r.prompt); wToast('已复制 Prompt'); } catch {} }
      return;
    }
    if (t.dataset.qToggle) {
      const r = worldData.queue.find(x => x.id === t.dataset.qToggle);
      if (r) { r.status = r.status === 'done' ? 'pending' : 'done'; saveWorld(); renderScenes(); }
      return;
    }
    if (t.dataset.qDel) {
      worldData.queue = worldData.queue.filter(x => x.id !== t.dataset.qDel);
      saveWorld();
      return renderScenes();
    }
    if (t.dataset.wsBuy) {
      const w = WORKSHOP_ITEMS.find(x => x.id === t.dataset.wsBuy);
      if (!w || worldData.unlocked.workshop.includes(w.id)) return;
      if (typeof state === 'undefined' || (state.coins || 0) < w.cost) return wToast('书币还差一点点，多读几段就够啦');
      state.coins -= w.cost;
      worldData.unlocked.workshop.push(w.id);
      if (typeof renderWallet === 'function') renderWallet();
      if (typeof save === 'function') save();
      saveWorld();
      wToast(`已兑换：${w.name}`);
      return renderScenes();
    }
    if (t.dataset.bookTag) {
      const bId = wBook()?.id;
      if (!bId) return;
      const meta = (worldData.bookMeta[bId] ||= { tags: [], rereadCount: 0 });
      meta.tags = meta.tags.includes(t.dataset.bookTag) ? meta.tags.filter(x => x !== t.dataset.bookTag) : [...meta.tags, t.dataset.bookTag];
      saveWorld();
      return renderScenes();
    }
    if (t.id === 'btn-reread-plus') {
      const bId = wBook()?.id;
      if (!bId) return;
      const meta = (worldData.bookMeta[bId] ||= { tags: [], rereadCount: 0 });
      meta.rereadCount = (meta.rereadCount || 0) + 1;
      saveWorld();
      wToast(`故地重游 · 已记录第 ${meta.rereadCount} 次重读`);
      return renderScenes();
    }

    const s = worldData.scenes.find(x => x.id === selectedSceneId);
    if (s) {
      if (t.dataset.sceneChar) {
        s.characterIds = Array.isArray(s.characterIds) ? s.characterIds : [];
        s.characterIds = s.characterIds.includes(t.dataset.sceneChar) ? s.characterIds.filter(id => id !== t.dataset.sceneChar) : [...s.characterIds, t.dataset.sceneChar];
        saveWorld();
        return renderScenes();
      }
      if (t.id === 'btn-scene-del') { worldData.scenes = worldData.scenes.filter(x => x.id !== s.id); selectedSceneId = ''; saveWorld(); return renderScenes(); }
      if (t.id === 'btn-scene-queue') { enqueueRender({ targetType: 'scene', targetId: s.id, bookId: s.bookId, title: `场景 · ${s.name}`, engine: 'comfyui', prompt: promptForScene(s) }); wToast('已加入 ComfyUI 队列'); return; }
      if (t.id === 'btn-scene-copy') { try { await navigator.clipboard.writeText(promptForScene(s)); wToast('已复制场景 Prompt'); } catch {} return; }
    }

    const it = worldData.items.find(x => x.id === selectedItemId);
    if (it) {
      if (t.id === 'btn-item-del') { worldData.items = worldData.items.filter(x => x.id !== it.id); selectedItemId = ''; saveWorld(); return renderScenes(); }
      if (t.id === 'btn-item-queue') { enqueueRender({ targetType: 'item', targetId: it.id, bookId: it.bookId, title: `物件 · ${it.name}`, engine: 'comfyui', prompt: promptForItem(it) }); wToast('已加入 ComfyUI 队列'); return; }
      if (t.id === 'btn-item-copy') { try { await navigator.clipboard.writeText(promptForItem(it)); wToast('已复制物件 Prompt'); } catch {} return; }
    }
  });
}

// 绑定导航切换（不侵入修改 app.js 的 switchTab）
document.addEventListener('click', e => {
  const tab = e.target.closest?.('.tab[data-tab="scenes"]');
  if (tab) {
    document.body.dataset.tab = 'scenes';
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === 'scenes'));
    document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === 'tab-scenes'));
    if (typeof closeToc === 'function') closeToc();
    if (typeof toggleSettings === 'function') toggleSettings(false);
    if (typeof setZen === 'function') setZen(false);
    renderScenes();
    window.scrollTo(0, 0);
  } else if (e.target.closest?.('.tab[data-tab="garden"]')) {
    setTimeout(renderGardenShowcase, 30);
  }
});

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindWorld);
else bindWorld();

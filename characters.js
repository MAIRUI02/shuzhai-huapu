'use strict';

/* =========================================================
 * 角色卡（Schema v1）：存取层 + 第一期划词浮条 + 本书 TXT 检索 + 衣柜
 * 轻量元数据随 state.characters 存 localStorage，图片本体走 db.js 的 assets 仓库。
 * ========================================================= */

const CHAR_STYLE_KEY = 'shuzhai_styles_v1';

const CHAR_APPEARANCE_RE = /发|头发|长发|短发|黑发|金发|白发|银发|棕发|红发|紫发|卷发|直发|鬓|刘海|马尾|眼|眸|瞳|眉|睫|鼻|唇|嘴|脸|面容|肤|皮肤|苍白|白皙|小麦色|身高|高大|瘦削|纤细|修长|肩膀|手腕|手指|骨节|疤|痣|雀斑|眼镜|镜框|耳钉|轮廓|下颌|神情|眼神|气质|冷峻|清冷|温和|温柔|狡黠|阴沉|英俊|俊美|秀美|明艳|苍老|少年|少女|中年/;
const CHAR_OUTFIT_RE = /袍|长袍|黑袍|巫师袍|校服|制服|西装|衬衫|领带|领结|马甲|风衣|大衣|斗篷|披风|外套|礼服|长裙|裙|裤|鞋|靴|手套|围巾|帽子|发带|发簪|项链|戒指|胸针|怀表|睡衣|居家|便服|晚宴|舞会|课堂|教室|地窖|大厅|雨夜|决斗|战损|血迹|淋湿|换上|穿着|一身|裹着|身着|打扮|衣袖|衣领|衣摆/;

const charUid = (prefix) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
const charNow = () => new Date().toISOString();
const charEsc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const shortName = c => (c?.name || '').split('·')[0] || '未命名';

function charChapterAt(paraIndex) {
  if (typeof chapters !== 'undefined' && Array.isArray(chapters) && chapters.length) {
    let cur = '';
    for (const ch of chapters) {
      if (ch.index <= paraIndex) cur = ch.title;
      else break;
    }
    return cur;
  }
  return '';
}

function charCurBook() {
  return typeof activeBook === 'function' ? activeBook() : null;
}

function charSaveAll() {
  if (typeof save === 'function') save();
}

function charToast(msg) {
  if (typeof toast === 'function') toast(msg);
}

/* ---------- 画风参考库（独立 localStorage，图片走 DB assets） ---------- */
function getStyleLib() {
  try {
    const raw = JSON.parse(localStorage.getItem(CHAR_STYLE_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveStyleLib(list) {
  try {
    localStorage.setItem(CHAR_STYLE_KEY, JSON.stringify(list));
  } catch {}
}

/* ---------- 数据结构清洗与兼容 ---------- */
function cleanEvidence(ev) {
  if (!ev || typeof ev !== 'object') return null;
  const text = String(ev.text ?? '').trim();
  if (!text) return null;
  return {
    id: String(ev.id || charUid('ev')),
    kind: ev.kind === 'outfit' ? 'outfit' : 'appearance',
    selected: ev.selected !== false,
    source: ev.source === 'txt_search' ? 'txt_search' : 'selection',
    paraIndex: Number.isInteger(ev.paraIndex) ? ev.paraIndex : null,
    chapter: String(ev.chapter ?? ''),
    text,
    extractedTags: String(ev.extractedTags ?? ''),
    createdAt: String(ev.createdAt || charNow()),
  };
}

function cleanOutfit(o) {
  if (!o || typeof o !== 'object') return null;
  return {
    id: String(o.id || charUid('outfit')),
    name: String(o.name || '默认常服'),
    occasion: String(o.occasion ?? ''),
    triggerLogic: String(o.triggerLogic ?? ''),
    sourceChapter: String(o.sourceChapter ?? ''),
    sourceEvidenceIds: Array.isArray(o.sourceEvidenceIds) ? o.sourceEvidenceIds.map(String) : [],
    outfitTags: String(o.outfitTags ?? ''),
    poseTags: String(o.poseTags ?? ''),
    promptFinal: String(o.promptFinal ?? ''),
    promptOptimizedBy: o.promptOptimizedBy === 'ai' ? 'ai' : 'local',
    imagePath: String(o.imagePath ?? ''),
    portraitAssetId: String(o.portraitAssetId ?? ''),
    status: ['draft', 'prompt_ready', 'done'].includes(o.status) ? o.status : 'draft',
    updatedAt: String(o.updatedAt || charNow()),
  };
}

function defaultOutfit() {
  return cleanOutfit({
    id: charUid('outfit'),
    name: '默认常服',
    occasion: '日常',
    triggerLogic: '初始默认套装',
    status: 'draft',
  });
}

function cleanCharacter(c) {
  if (!c || typeof c !== 'object') return null;
  const name = String(c.name ?? '').trim();
  if (!name) return null;
  const aliases = Array.isArray(c.aliases)
    ? [...new Set(c.aliases.map(x => String(x ?? '').trim()).filter(Boolean))]
    : String(c.aliases ?? '').split(/[,，、;；]/).map(x => x.trim()).filter(Boolean);
  const evidence = Array.isArray(c.evidence) ? c.evidence.map(cleanEvidence).filter(Boolean) : [];
  let wardrobe = Array.isArray(c.wardrobe) ? c.wardrobe.map(cleanOutfit).filter(Boolean) : [];
  if (!wardrobe.length) wardrobe = [defaultOutfit()];
  const activeOutfitId = wardrobe.some(w => w.id === c.activeOutfitId) ? c.activeOutfitId : wardrobe[0].id;
  const core = c.appearanceCore && typeof c.appearanceCore === 'object' ? c.appearanceCore : {};
  const first = c.firstSeen && typeof c.firstSeen === 'object' ? c.firstSeen : {};
  return {
    id: String(c.id || charUid('char')),
    bookId: String(c.bookId ?? ''),
    bookTitle: String(c.bookTitle ?? ''),
    name,
    aliases,
    firstSeen: {
      paraIndex: Number.isInteger(first.paraIndex) ? first.paraIndex : null,
      chapter: String(first.chapter ?? ''),
      snippet: String(first.snippet ?? ''),
    },
    appearanceCore: {
      summary: String(core.summary ?? ''),
      lockedTags: String(core.lockedTags ?? ''),
      negativeTags: String(core.negativeTags ?? ''),
      manualLocked: core.manualLocked !== false,
    },
    evidence,
    styleRefId: String(c.styleRefId ?? ''),
    activeOutfitId,
    wardrobe,
    notes: String(c.notes ?? ''),
    createdAt: String(c.createdAt || charNow()),
    updatedAt: String(c.updatedAt || charNow()),
  };
}

function createCharacter({ name, book = null, paraIndex = null, snippet = '' }) {
  const ch = cleanCharacter({
    id: charUid('char'),
    bookId: book?.id || '',
    bookTitle: book?.title || '',
    name,
    aliases: [],
    firstSeen: {
      paraIndex,
      chapter: Number.isInteger(paraIndex) ? charChapterAt(paraIndex) : '',
      snippet: snippet.slice(0, 120),
    },
    wardrobe: [defaultOutfit()],
  });
  if (!ch) return null;
  state.characters.unshift(ch);
  charSaveAll();
  return ch;
}

function addEvidenceToChar(charId, { kind = 'appearance', text, paraIndex = null, source = 'selection' }) {
  const ch = state.characters.find(c => c.id === charId);
  if (!ch) return null;
  const cleanText = String(text ?? '').trim();
  if (!cleanText) return null;
  if (ch.evidence.some(e => e.text === cleanText && e.kind === kind)) return ch.evidence.find(e => e.text === cleanText && e.kind === kind);
  const ev = cleanEvidence({
    id: charUid('ev'),
    kind,
    selected: true,
    source,
    paraIndex,
    chapter: Number.isInteger(paraIndex) ? charChapterAt(paraIndex) : '',
    text: cleanText,
  });
  ch.evidence.unshift(ev);
  ch.updatedAt = charNow();
  charSaveAll();
  return ev;
}

function buildNovelAIPrompt(ch, outfit) {
  const styles = getStyleLib();
  const st = styles.find(s => s.id === ch.styleRefId);
  const parts = [
    st?.promptTags,
    ch.appearanceCore?.lockedTags,
    outfit?.outfitTags,
    outfit?.poseTags,
  ].map(s => String(s || '').trim()).filter(Boolean);
  return parts.join(', ');
}

/* ---------- 图片缓存（从 IndexedDB 读取立绘） ---------- */
const _charImgUrls = new Map();
async function resolvePortraitUrl(outfit) {
  if (!outfit) return '';
  if (outfit.portraitAssetId && typeof DB !== 'undefined') {
    if (_charImgUrls.has(outfit.portraitAssetId)) return _charImgUrls.get(outfit.portraitAssetId);
    try {
      const rec = await DB.get('assets', outfit.portraitAssetId);
      if (rec?.blob) {
        const url = URL.createObjectURL(rec.blob);
        _charImgUrls.set(outfit.portraitAssetId, url);
        return url;
      }
    } catch {}
  }
  return outfit.imagePath || '';
}

/* ---------- 划词浮动工具条（底部停靠，不与 iOS 系统菜单打架） ---------- */
let _selText = '';
let _selParaIndex = null;
let _selTimer = null;
let _pickerClosedAt = 0;
let _selBarEl = null;
let _selPickEl = null;

const pickerJustClosed = () => (Date.now() - _pickerClosedAt) < 350;

function ensureSelBar() {
  if (_selBarEl) return _selBarEl;
  const bar = document.createElement('div');
  bar.id = 'char-sel-bar';
  bar.hidden = true;
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', '划词角色工具条');
  bar.innerHTML = `
    <span class="csel-preview" id="csel-preview"></span>
    <div class="csel-actions">
      <button type="button" class="btn small primary" data-csel="new">+ 设为角色</button>
      <button type="button" class="btn small" data-csel="appearance">+ 外貌</button>
      <button type="button" class="btn small" data-csel="outfit">+ 着装</button>
      <button type="button" class="btn small ghost" data-csel="close" aria-label="收起">×</button>
    </div>
    <div class="csel-pick" id="csel-pick" hidden></div>
  `;
  document.body.appendChild(bar);
  _selBarEl = bar;
  _selPickEl = bar.querySelector('#csel-pick');

  bar.addEventListener('pointerdown', (e) => e.stopPropagation());
  bar.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-csel]');
    if (!btn) {
      const target = e.target.closest('[data-pick-char]');
      if (target) handlePickChar(target.dataset.pickChar, target.dataset.pickKind);
      return;
    }
    const act = btn.dataset.csel;
    if (act === 'close') return hideSelBar(true);
    if (act === 'new') return handleAddNewCharFromSel();
    if (act === 'appearance' || act === 'outfit') return openCharPicker(act);
  });
  return bar;
}

function hideSelBar(markClosed = false) {
  if (_selBarEl) {
    _selBarEl.hidden = true;
    if (_selPickEl) _selPickEl.hidden = true;
  }
  if (markClosed) _pickerClosedAt = Date.now();
}

function getParagraphIndexFromNode(node) {
  let el = node?.nodeType === 1 ? node : node?.parentElement;
  while (el && el.id !== 'paragraphs') {
    if (el.dataset?.index !== undefined) return Number(el.dataset.index);
    el = el.parentElement;
  }
  return null;
}

function checkSelectionNow() {
  if (document.body.dataset.tab !== 'read') return hideSelBar(false);
  const sel = window.getSelection?.();
  const text = String(sel || '').trim().replace(/\s+/g, ' ');
  if (!text || text.length > 220 || !sel.rangeCount) return hideSelBar(false);
  const range = sel.getRangeAt(0);
  const wrap = document.getElementById('paragraphs');
  if (!wrap || !wrap.contains(range.commonAncestorContainer)) return hideSelBar(false);
  _selText = text;
  _selParaIndex = getParagraphIndexFromNode(range.startContainer);
  const bar = ensureSelBar();
  bar.querySelector('#csel-preview').textContent = text.length > 24 ? `${text.slice(0, 24)}…` : text;
  if (_selPickEl) _selPickEl.hidden = true;
  bar.hidden = false;
}

function handleSelectionChange() {
  clearTimeout(_selTimer);
  _selTimer = setTimeout(checkSelectionNow, 180);
}

function handleAddNewCharFromSel() {
  const rawName = _selText.slice(0, 20).trim();
  if (!rawName) return;
  const book = charCurBook();
  const existed = state.characters.find(c => c.name === rawName && (!book || !c.bookId || c.bookId === book.id));
  if (existed) {
    charToast(`角色「${rawName}」已存在`);
    selectedCharId = existed.id;
    hideSelBar(true);
    return;
  }
  const ch = createCharacter({
    name: rawName,
    book,
    paraIndex: _selParaIndex,
    snippet: Number.isInteger(_selParaIndex) && Array.isArray(paragraphs) ? (paragraphs[_selParaIndex] || '') : _selText,
  });
  if (ch) {
    selectedCharId = ch.id;
    charToast(`已加入角色卡：${ch.name}`);
  }
  try { window.getSelection()?.removeAllRanges(); } catch {}
  hideSelBar(true);
}

function openCharPicker(kind) {
  const book = charCurBook();
  const list = state.characters.filter(c => !book || !c.bookId || c.bookId === book.id);
  if (!list.length) {
    charToast('当前书还没有角色，先点「+ 设为角色」');
    return;
  }
  const label = kind === 'outfit' ? '着装' : '外貌';
  _selPickEl.innerHTML = `<span class="csel-pick-tip">记为谁的${label}？</span>` +
    list.map(c => `<button type="button" class="btn small" data-pick-char="${charEsc(c.id)}" data-pick-kind="${kind}">${charEsc(shortName(c))}</button>`).join('');
  _selPickEl.hidden = false;
}

function handlePickChar(charId, kind) {
  const ev = addEvidenceToChar(charId, {
    kind,
    text: _selText,
    paraIndex: _selParaIndex,
    source: 'selection',
  });
  const ch = state.characters.find(c => c.id === charId);
  if (ev && ch) charToast(`已记入「${shortName(ch)}」的${kind === 'outfit' ? '着装' : '外貌'}证据`);
  try { window.getSelection()?.removeAllRanges(); } catch {}
  hideSelBar(true);
}

/* ---------- 本书 TXT 检索（离线外貌 / 着装提取） ---------- */
function searchBookEvidence(ch) {
  if (typeof paragraphs === 'undefined' || !Array.isArray(paragraphs) || !paragraphs.length) return [];
  const terms = [ch.name, ...ch.aliases].map(s => s.trim()).filter(s => s.length >= 1);
  if (!terms.length) return [];
  const hits = [];
  const seen = new Set();
  for (let i = 0; i < paragraphs.length; i++) {
    const p = String(paragraphs[i] || '').trim();
    if (!p || !terms.some(t => p.includes(t))) continue;
    const isApp = CHAR_APPEARANCE_RE.test(p);
    const isOut = CHAR_OUTFIT_RE.test(p);
    if (!isApp && !isOut) continue;
    const key = `${i}:${p.slice(0, 30)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push({
      paraIndex: i,
      chapter: charChapterAt(i),
      text: p.length > 180 ? `${p.slice(0, 180)}…` : p,
      kind: isOut && !isApp ? 'outfit' : (isApp && !isOut ? 'appearance' : 'appearance'),
      both: isApp && isOut,
    });
    if (hits.length >= 40) break;
  }
  return hits;
}

/* ---------- 角色卡界面渲染 ---------- */
let selectedCharId = '';
let charBookFilter = 'all';
let charScanResults = [];
let charEvFilter = 'all';

function meetCharacters() {}

function getCharsRoot() {
  let root = document.getElementById('chars-root');
  if (!root) {
    let tab = document.getElementById('tab-chars');
    if (!tab) {
      tab = document.createElement('main');
      tab.id = 'tab-chars';
      tab.className = 'panel';
      document.getElementById('tab-cards')?.after(tab);
    }
    root = document.createElement('div');
    root.id = 'chars-root';
    tab.appendChild(root);
  }
  return root;
}

function renderCharacters() {
  const root = getCharsRoot();
  const book = charCurBook();
  const books = [...new Map(state.characters.filter(c => c.bookId).map(c => [c.bookId, c.bookTitle || c.bookId])).entries()];
  const list = state.characters.filter(c => charBookFilter === 'all' || c.bookId === charBookFilter);
  if (!list.some(c => c.id === selectedCharId)) selectedCharId = list[0]?.id || '';
  const cur = state.characters.find(c => c.id === selectedCharId) || null;

  const listHtml = list.length
    ? list.map(c => `
      <button type="button" class="char-item${c.id === selectedCharId ? ' active' : ''}" data-char-select="${charEsc(c.id)}">
        <div class="char-item-thumb" data-portrait-slot="${charEsc(c.id)}">${charEsc(shortName(c).slice(0, 1))}</div>
        <div class="char-item-meta">
          <b>${charEsc(c.name)}</b>
          <small>${c.aliases.length ? charEsc(c.aliases.join(' / ')) : charEsc(c.bookTitle || '未绑定书目')}</small>
          <small class="muted">证据 ${c.evidence.length} · 套装 ${c.wardrobe.length}</small>
        </div>
      </button>
    `).join('')
    : `<p class="muted char-empty">还没有角色卡。在阅读页选中文字后点「+ 设为角色」，或点上方「新建角色」。</p>`;

  const detailHtml = cur ? renderCharDetail(cur, book) : `<div class="char-detail muted">选择或新建一张角色卡开始整理外貌与衣柜。</div>`;

  root.innerHTML = `
    <div class="chars-bar">
      <button type="button" class="btn primary small" id="btn-char-new">新建角色</button>
      <label class="muted">书目
        <select id="char-book-filter">
          <option value="all">全部 (${state.characters.length})</option>
          ${books.map(([id, title]) => `<option value="${charEsc(id)}"${charBookFilter === id ? ' selected' : ''}>${charEsc(title)}</option>`).join('')}
        </select>
      </label>
      <span class="spacer"></span>
      <button type="button" class="btn ghost small" id="btn-char-export">导出角色 JSON</button>
    </div>
    <div class="chars-layout">
      <aside class="chars-list">${listHtml}</aside>
      <section class="chars-main">${detailHtml}</section>
    </div>
  `;

  // 异步填充列表缩略图和当前立绘
  list.forEach(c => {
    const activeO = c.wardrobe.find(w => w.id === c.activeOutfitId) || c.wardrobe[0];
    resolvePortraitUrl(activeO).then(url => {
      if (!url) return;
      const slot = root.querySelector(`[data-portrait-slot="${CSS.escape(c.id)}"]`);
      if (slot) slot.innerHTML = `<img src="${url}" alt="${charEsc(c.name)}">`;
    });
  });
  if (cur) {
    const activeO = cur.wardrobe.find(w => w.id === cur.activeOutfitId) || cur.wardrobe[0];
    resolvePortraitUrl(activeO).then(url => {
      const box = root.querySelector('#char-active-portrait');
      if (box && url) box.innerHTML = `<img src="${url}" alt="${charEsc(activeO.name)}">`;
    });
  }
}

function renderCharDetail(ch, book) {
  const activeO = ch.wardrobe.find(w => w.id === ch.activeOutfitId) || ch.wardrobe[0];
  const promptPreview = activeO.promptFinal || buildNovelAIPrompt(ch, activeO);
  const evList = ch.evidence.filter(e => charEvFilter === 'all' || e.kind === charEvFilter);

  return `
    <div class="char-detail">
      <div class="char-head">
        <div class="char-portrait" id="char-active-portrait">${charEsc(shortName(ch).slice(0, 1))}</div>
        <div class="char-head-fields">
          <div class="char-row">
            <label>角色名 <input type="text" id="cf-name" value="${charEsc(ch.name)}" maxlength="32"></label>
            <label>别名（逗号分隔）<input type="text" id="cf-aliases" value="${charEsc(ch.aliases.join(', '))}" placeholder="如：斯内普, 教授"></label>
          </div>
          <p class="muted char-origin">
            ${ch.bookTitle ? `出处：《${charEsc(ch.bookTitle)}》` : '未绑定书目'}
            ${ch.firstSeen.chapter ? ` · ${charEsc(ch.firstSeen.chapter)}` : ''}
            ${Number.isInteger(ch.firstSeen.paraIndex) ? `<button type="button" class="btn ghost small" data-jump-para="${ch.firstSeen.paraIndex}">跳回首见</button>` : ''}
          </p>
          <div class="char-row actions">
            <label class="btn small">上传当前立绘<input type="file" id="cf-portrait-input" accept="image/*" hidden></label>
            <button type="button" class="btn small" id="btn-char-scan"${book && Array.isArray(paragraphs) && paragraphs.length ? '' : ' disabled'}>从本书提取描写</button>
            <button type="button" class="btn small ghost danger" id="btn-char-del">删除角色</button>
          </div>
        </div>
      </div>

      <section class="char-sec">
        <h4>核心外貌锚点（换装时锁定不变）</h4>
        <textarea id="cf-core-summary" rows="2" placeholder="中文简述：黑发及肩、苍白、深色眼眸…">${charEsc(ch.appearanceCore.summary)}</textarea>
        <textarea id="cf-core-tags" rows="2" placeholder="NovelAI 固定英文 Tag：1boy, solo, pale skin, black hair...">${charEsc(ch.appearanceCore.lockedTags)}</textarea>
        <input type="text" id="cf-core-neg" value="${charEsc(ch.appearanceCore.negativeTags)}" placeholder="负面词（Negative Prompt）">
      </section>

      ${charScanResults.length ? `
        <section class="char-sec char-scan-box">
          <div class="char-sec-head">
            <h4>本书匹配片段（${charScanResults.length} 条）</h4>
            <button type="button" class="btn small primary" id="btn-scan-add">勾选加入证据池</button>
            <button type="button" class="btn small ghost" id="btn-scan-close">收起</button>
          </div>
          <div class="char-scan-list">
            ${charScanResults.map((h, idx) => `
              <label class="char-scan-item">
                <input type="checkbox" data-scan-idx="${idx}" checked>
                <span class="tag">${h.both ? '外貌+着装' : (h.kind === 'outfit' ? '着装' : '外貌')}</span>
                <span class="txt">${charEsc(h.text)}</span>
                <button type="button" class="btn ghost small" data-jump-para="${h.paraIndex}">原文</button>
              </label>
            `).join('')}
          </div>
        </section>
      ` : ''}

      <section class="char-sec">
        <div class="char-sec-head">
          <h4>证据池（${ch.evidence.length}）</h4>
          <div class="chips">
            <button type="button" class="btn small${charEvFilter === 'all' ? ' primary' : ' ghost'}" data-ev-filter="all">全部</button>
            <button type="button" class="btn small${charEvFilter === 'appearance' ? ' primary' : ' ghost'}" data-ev-filter="appearance">外貌</button>
            <button type="button" class="btn small${charEvFilter === 'outfit' ? ' primary' : ' ghost'}" data-ev-filter="outfit">着装</button>
          </div>
        </div>
        <div class="char-ev-list">
          ${evList.length ? evList.map(ev => `
            <div class="char-ev-item${ev.selected ? '' : ' muted'}">
              <input type="checkbox" data-ev-toggle="${charEsc(ev.id)}"${ev.selected ? ' checked' : ''} title="是否用于提示词整理">
              <span class="tag">${ev.kind === 'outfit' ? '着装' : '外貌'}</span>
              <span class="txt">${charEsc(ev.text)}${ev.chapter ? `<small class="muted"> · ${charEsc(ev.chapter)}</small>` : ''}</span>
              ${Number.isInteger(ev.paraIndex) ? `<button type="button" class="btn ghost small" data-jump-para="${ev.paraIndex}">原文</button>` : ''}
              <button type="button" class="btn ghost small" data-ev-del="${charEsc(ev.id)}" aria-label="删除">×</button>
            </div>
          `).join('') : '<p class="muted">暂无证据片段。可以在阅读时划词「+ 外貌 / + 着装」，或点「从本书提取描写」。</p>'}
        </div>
      </section>

      <section class="char-sec">
        <div class="char-sec-head">
          <h4>衣柜与场合套装（${ch.wardrobe.length}）</h4>
          <button type="button" class="btn small" id="btn-outfit-add">+ 新增套装</button>
        </div>
        <div class="char-outfits">
          ${ch.wardrobe.map(o => `
            <button type="button" class="btn small${o.id === activeO.id ? ' primary' : ' ghost'}" data-outfit-pick="${charEsc(o.id)}">
              ${charEsc(o.name)}${o.status === 'done' ? ' ✓' : ''}
            </button>
          `).join('')}
        </div>
        <div class="char-outfit-edit">
          <div class="char-row">
            <label>套装名 <input type="text" id="of-name" value="${charEsc(activeO.name)}"></label>
            <label>场合 <input type="text" id="of-occasion" value="${charEsc(activeO.occasion)}" placeholder="课堂 / 晚宴 / 雨夜"></label>
            <label>来源章节 <input type="text" id="of-chapter" value="${charEsc(activeO.sourceChapter)}" placeholder="第X章"></label>
          </div>
          <textarea id="of-tags" rows="2" placeholder="服装与场景英文 Tag：black wizard robe, candlelight...">${charEsc(activeO.outfitTags)}</textarea>
          <input type="text" id="of-pose" value="${charEsc(activeO.poseTags)}" placeholder="姿势/表情 Tag：standing, serious, looking at viewer">
          <div class="char-prompt-box">
            <div class="char-sec-head">
              <b>NovelAI Prompt 拼装预览</b>
              <button type="button" class="btn small" id="btn-prompt-rebuild">按锚点+套装重拼</button>
              <button type="button" class="btn small primary" id="btn-prompt-copy">一键复制</button>
            </div>
            <textarea id="of-prompt-final" rows="3" placeholder="点「按锚点+套装重拼」自动组合核心外貌 + 当前穿搭">${charEsc(promptPreview)}</textarea>
          </div>
          ${ch.wardrobe.length > 1 ? `<button type="button" class="btn ghost small danger" id="btn-outfit-del">删除当前套装</button>` : ''}
        </div>
      </section>
    </div>
  `;
}

function bindCharacters() {
  document.addEventListener('selectionchange', handleSelectionChange);
  document.addEventListener('mouseup', () => setTimeout(checkSelectionNow, 30));
  document.addEventListener('touchend', () => setTimeout(checkSelectionNow, 120), { passive: true });
  const root = getCharsRoot();

  root.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.id === 'char-book-filter') { charBookFilter = t.value; charScanResults = []; return renderCharacters(); }
    const cur = state.characters.find(c => c.id === selectedCharId);
    if (!cur) return;
    const activeO = cur.wardrobe.find(w => w.id === cur.activeOutfitId) || cur.wardrobe[0];

    if (t.id === 'cf-portrait-input' && t.files?.[0] && typeof DB !== 'undefined') {
      const file = t.files[0];
      const key = `pic:${cur.id}_${activeO.id}`;
      await DB.put('assets', key, { name: file.name, blob: file });
      activeO.portraitAssetId = key;
      activeO.status = 'done';
      activeO.updatedAt = charNow();
      cur.updatedAt = charNow();
      _charImgUrls.delete(key);
      charSaveAll();
      charToast('立绘已保存到本地');
      return renderCharacters();
    }
    if (t.dataset.evToggle) {
      const ev = cur.evidence.find(x => x.id === t.dataset.evToggle);
      if (ev) { ev.selected = t.checked; cur.updatedAt = charNow(); charSaveAll(); }
      return;
    }
    if (t.id === 'cf-name') { const v = t.value.trim(); if (v) cur.name = v; }
    if (t.id === 'cf-aliases') cur.aliases = t.value.split(/[,，、;；]/).map(x => x.trim()).filter(Boolean);
    if (t.id === 'cf-core-summary') cur.appearanceCore.summary = t.value;
    if (t.id === 'cf-core-tags') cur.appearanceCore.lockedTags = t.value;
    if (t.id === 'cf-core-neg') cur.appearanceCore.negativeTags = t.value;
    if (t.id === 'of-name') activeO.name = t.value.trim() || '未命名套装';
    if (t.id === 'of-occasion') activeO.occasion = t.value;
    if (t.id === 'of-chapter') activeO.sourceChapter = t.value;
    if (t.id === 'of-tags') activeO.outfitTags = t.value;
    if (t.id === 'of-pose') activeO.poseTags = t.value;
    if (t.id === 'of-prompt-final') { activeO.promptFinal = t.value; activeO.promptOptimizedBy = 'local'; }
    cur.updatedAt = charNow();
    activeO.updatedAt = charNow();
    charSaveAll();
  });

  root.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t) return;

    if (t.id === 'btn-char-new') {
      const name = prompt('输入角色名：');
      if (!name?.trim()) return;
      const ch = createCharacter({ name: name.trim(), book: charCurBook() });
      if (ch) { selectedCharId = ch.id; charScanResults = []; renderCharacters(); }
      return;
    }
    if (t.id === 'btn-char-export') {
      const payload = { schemaVersion: 1, exportedAt: charNow(), styleLibrary: getStyleLib(), characters: state.characters };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `shuzhai-characters-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      return charToast('已导出角色卡 JSON');
    }
    if (t.dataset.charSelect) {
      selectedCharId = t.dataset.charSelect;
      charScanResults = [];
      return renderCharacters();
    }
    if (t.dataset.jumpPara !== undefined) {
      const idx = Number(t.dataset.jumpPara);
      if (Number.isInteger(idx) && typeof switchTab === 'function' && typeof goTo === 'function') {
        switchTab('read');
        goTo(idx, true);
      }
      return;
    }

    const cur = state.characters.find(c => c.id === selectedCharId);
    if (!cur) return;
    const activeO = cur.wardrobe.find(w => w.id === cur.activeOutfitId) || cur.wardrobe[0];

    if (t.id === 'btn-char-del') {
      if (!confirm(`确定删除角色「${cur.name}」吗？`)) return;
      state.characters = state.characters.filter(c => c.id !== cur.id);
      selectedCharId = '';
      charScanResults = [];
      charSaveAll();
      return renderCharacters();
    }
    if (t.id === 'btn-char-scan') {
      charScanResults = searchBookEvidence(cur);
      if (!charScanResults.length) charToast('没搜到带外貌/着装关键词的段落，可补充别名再试');
      return renderCharacters();
    }
    if (t.id === 'btn-scan-close') { charScanResults = []; return renderCharacters(); }
    if (t.id === 'btn-scan-add') {
      let added = 0;
      root.querySelectorAll('[data-scan-idx]:checked').forEach(cb => {
        const hit = charScanResults[Number(cb.dataset.scanIdx)];
        if (hit) {
          addEvidenceToChar(cur.id, { kind: hit.kind, text: hit.text, paraIndex: hit.paraIndex, source: 'txt_search' });
          added++;
        }
      });
      charScanResults = [];
      charToast(`已加入 ${added} 条描写证据`);
      return renderCharacters();
    }
    if (t.dataset.evFilter) { charEvFilter = t.dataset.evFilter; return renderCharacters(); }
    if (t.dataset.evDel) {
      cur.evidence = cur.evidence.filter(x => x.id !== t.dataset.evDel);
      cur.updatedAt = charNow();
      charSaveAll();
      return renderCharacters();
    }
    if (t.id === 'btn-outfit-add') {
      const name = prompt('输入新套装名（如：圣诞晚宴 / 雨夜斗篷）：');
      if (!name?.trim()) return;
      const o = cleanOutfit({ id: charUid('outfit'), name: name.trim(), status: 'draft' });
      cur.wardrobe.push(o);
      cur.activeOutfitId = o.id;
      cur.updatedAt = charNow();
      charSaveAll();
      return renderCharacters();
    }
    if (t.dataset.outfitPick) {
      cur.activeOutfitId = t.dataset.outfitPick;
      cur.updatedAt = charNow();
      charSaveAll();
      return renderCharacters();
    }
    if (t.id === 'btn-outfit-del' && cur.wardrobe.length > 1) {
      cur.wardrobe = cur.wardrobe.filter(w => w.id !== activeO.id);
      cur.activeOutfitId = cur.wardrobe[0].id;
      cur.updatedAt = charNow();
      charSaveAll();
      return renderCharacters();
    }
    if (t.id === 'btn-prompt-rebuild') {
      activeO.promptFinal = buildNovelAIPrompt(cur, activeO);
      activeO.promptOptimizedBy = 'local';
      cur.updatedAt = charNow();
      charSaveAll();
      const box = root.querySelector('#of-prompt-final');
      if (box) box.value = activeO.promptFinal;
      return charToast('已按固定外貌 + 当前套装重新拼装');
    }
    if (t.id === 'btn-prompt-copy') {
      const text = root.querySelector('#of-prompt-final')?.value || activeO.promptFinal || buildNovelAIPrompt(cur, activeO);
      try {
        await navigator.clipboard.writeText(text);
        charToast('已复制 Prompt');
      } catch {
        charToast('请手动全选复制');
      }
    }
  });
}

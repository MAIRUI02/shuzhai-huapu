'use strict';

/* =========================================================
 * 角色卡（Schema v1）：存取层 + 第一期划词浮条 + 本书 TXT 检索 + 衣柜
 * 轻量元数据随 state.characters 存 localStorage，图片本体走 db.js 的 assets 仓库。
 * ========================================================= */

const CHAR_STYLE_KEY = 'shuzhai_styles_v1';

const CHAR_APPEARANCE_RE = /头发|长发|短发|碎发|卷发|直发|鬓发|刘海|马尾|发色|发梢|发丝|发尾|黑发|金发|白发|银发|棕发|红发|紫发|栗发|浅棕|深棕|深褐|棕褐|巧克力色|栗色|琥珀色|灰蓝|蓝灰|墨绿|碧绿|绯红|浅蓝|湛蓝|漆黑|乌黑|眼眸|眼睛|眼瞳|瞳孔|瞳色|眸色|眼尾|眼角|眉眼|眉毛|睫毛|鼻梁|鼻翼|鼻尖|雀斑|嘴唇|唇色|唇形|脸颊|面颊|脸庞|面容|相貌|容貌|样貌|外貌|轮廓|下颌|肤色|皮肤|苍白|白皙|小麦色|黝黑|身高|高大|矮小|瘦削|细瘦|纤细|修长|肩膀|手腕|手指|骨节|指节|疤痕|伤疤|泪痣|小痣|眼镜|镜框|耳钉|耳坠|乱糟糟|乱蓬蓬|翘着|蓬松|泛出|眼神|气质|冷峻|清冷|阴沉|狡黠|俊美|秀美|明艳|苍老|酒窝|虎牙/;
const CHAR_APPEARANCE_STRIP_RE = /发现|发生|发出|发誓|发怒|发抖|发愣|发呆|发烧|发觉|发展|发布|出发|打发|散发|蒸发|触发|批发|激发|启发|散发|皱眉|眉头一皱|眉头紧锁|眉心微蹙|睁开双眼|睁开眼|闭上眼|闭上双眼|看了一眼|瞥了一眼|扫了一眼|瞪大眼|翻白眼|脸色|笑脸|露出一脸|一脸/g;
const CHAR_OUTFIT_RE = /袍子|长袍|黑袍|巫师袍|校袍|校服|制服|西装|衬衫|领带|领结|领口|袖口|衣袖|衣领|衣摆|衣着|旧衣服|新衣服|衣服|不太合身|合身|松松垮垮|洗得发白|发白|破旧|补丁|马甲|风衣|大衣|斗篷|披风|外套|披肩|礼服|长裙|裙子|长裤|皮靴|长靴|布鞋|手套|围巾|帽子|发带|发簪|发夹|发卡|项链|戒指|胸针|怀表|睡衣|居家服|便服|晚宴|舞会|纽扣|系带|战损|血迹|淋湿|换上|穿着|一身|裹着|身着|打扮/;
const CHAR_PRONOUN_RE = /女孩|少女|她|男孩|少年|他|青年|男人|女人|老人|孩子/;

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

/* ---------- 画风参考库（独立 localStorage，图片走 DB assets，绝不硬编码第三方画师串） ---------- */
const STYLE_MODELS = ['NAI V4.5', 'NAI V5', 'ComfyUI'];
const STYLE_USAGES = ['通用', '大头立绘', '双人互动', '挂件拆件', '场景物件'];
const INTERACTION_PRESETS = [
  { key: '', label: '无指定互动' },
  { key: 'looking at another', label: '注视对方' },
  { key: 'holding hands', label: '牵手' },
  { key: 'hugging', label: '拥抱' },
  { key: 'holding', label: '抱起/拉住' },
  { key: 'tying', label: '束缚/系红绳' },
  { key: 'touching cheek', label: '抚脸' },
  { key: 'leaning on', label: '依偎/靠着' },
  { key: 'whispering', label: '耳语' },
];

const DEFAULT_STYLE_PRESETS = [
  {
    id: 'tpl_clear_painterly',
    name: '通用·清透厚涂',
    model: 'NAI V4.5',
    usage: '通用',
    prefix: 'year_2025, year_2026, masterpiece, best quality, amazing quality, very aesthetic, absurdres, 2.0::no text::',
    promptTags: 'clean lineart, painterly shading, soft lighting, translucent skin, subtle rim light',
    negativeTags: 'lowres, artistic error, film grain, scan artifacts, worst quality, bad quality, jpeg artifacts, very displeasing, chromatic aberration, halftone, multiple views, logo, watermark, signature, text, username, bad anatomy, bad hands, extra digits',
    note: '无画师通用骨架。你可以把自己的画师串贴进「画师/质感串」栏，仅存本机。',
  },
  {
    id: 'tpl_headshot_clean',
    name: '通用·头像/半身干净背景',
    model: 'NAI V4.5',
    usage: '大头立绘',
    prefix: 'year_2025, year_2026, 2.0::no text::, 1.5::no watermark::',
    promptTags: 'portrait, close-up, simple background, crisp lineart, cel shading, expressive eyes, soft gradient background',
    negativeTags: 'lowres, worst quality, bad quality, messy background, complex background, text, logo, signature, watermark, bad hands, extra digits, cropped head',
    note: '适合做角色卡头像与大头立绘，背景简单不容易跑偏。',
  },
  {
    id: 'tpl_duo_scene',
    name: '通用·双人互动光影',
    model: 'NAI V4.5',
    usage: '双人互动',
    prefix: 'year_2024, year_2025, masterpiece, best quality, very aesthetic, absurdres, no text',
    promptTags: 'cinematic lighting, sunlit window, depth of field, soft shadows, rich atmosphere, cohesive color palette',
    negativeTags: 'lowres, worst quality, bad quality, duplicate face, fused limbs, bad anatomy, bad hands, extra digits, text, logo, watermark, signature',
    note: '搭配「双人 | 拼装」使用，把角色A/B站位和互动放进各自的分栏。',
  },
  {
    id: 'tpl_frame_parts',
    name: '通用·白底挂件拆件',
    model: 'NAI V4.5',
    usage: '挂件拆件',
    prefix: '2.0::no text::, no watermark, isolated on pure white background',
    promptTags: 'sprite sheet, decorative ornament set, delicate ribbon bow, pearl beads, small flowers, lace trim, clean cutout, flat studio lighting',
    negativeTags: 'character, person, face, portrait, text, watermark, logo, messy background, harsh drop shadow, blurry, cropped edges',
    note: '用来批量生成可复用的装饰物件，交给 Claude 拼装头像框很省额度。',
  },
];

function cleanStylePreset(s) {
  if (!s || typeof s !== 'object') return null;
  const name = String(s.name ?? '').trim();
  if (!name) return null;
  return {
    id: String(s.id || charUid('style')),
    name,
    model: STYLE_MODELS.includes(s.model) ? s.model : 'NAI V4.5',
    usage: STYLE_USAGES.includes(s.usage) ? s.usage : '通用',
    prefix: String(s.prefix ?? '').trim(),
    promptTags: String(s.promptTags ?? '').trim(),
    negativeTags: String(s.negativeTags ?? '').trim(),
    note: String(s.note ?? '').trim(),
  };
}

function getStyleLib() {
  try {
    const raw = JSON.parse(localStorage.getItem(CHAR_STYLE_KEY) || '[]');
    return Array.isArray(raw) ? raw.map(cleanStylePreset).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function saveStyleLib(list) {
  try {
    localStorage.setItem(CHAR_STYLE_KEY, JSON.stringify((list || []).map(cleanStylePreset).filter(Boolean)));
  } catch {}
}

function loadDefaultStylePresets() {
  const cur = getStyleLib();
  const seen = new Set(cur.map(x => x.id));
  let added = 0;
  for (const tpl of DEFAULT_STYLE_PRESETS) {
    if (!seen.has(tpl.id)) {
      cur.push(cleanStylePreset({ ...tpl }));
      added++;
    }
  }
  saveStyleLib(cur);
  return added;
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
    longCard: String(o.longCard ?? ''),             // 角色长卡，见 longcard.js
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
    faction: String(c.faction ?? ''),
    relations: String(c.relations ?? ''),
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
    say: String(c.say ?? '').slice(0, 60),           // 寄语，显示在角色墙上
    sayAt: String(c.sayAt ?? ''),
    pinned: c.pinned === true,                       // 排在这一册的首位
    bond: Math.max(0, Math.floor(Number(c.bond)) || 0),   // 熟悉度：读过的、有 TA 出场的段落数，只涨不跌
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
  if (book && book.id === charCurBook()?.id) ch.bond = paragraphs.reduce((n, p, i) => n + (p.includes(ch.name) && isRead(book, i) ? 1 : 0), 0);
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

function joinTagParts(parts) {
  return parts.map(s => String(s || '').trim().replace(/^,+|,+$/g, '')).filter(Boolean).join(', ');
}

function buildNovelAIPrompt(ch, outfit) {
  const styles = getStyleLib();
  const st = styles.find(s => s.id === ch?.styleRefId);
  return joinTagParts([
    st?.prefix,
    st?.promptTags,
    ch?.appearanceCore?.lockedTags,
    outfit?.outfitTags,
    outfit?.poseTags,
  ]);
}

function buildNovelAINegative(ch) {
  const styles = getStyleLib();
  const st = styles.find(s => s.id === ch?.styleRefId);
  return joinTagParts([
    st?.negativeTags,
    ch?.appearanceCore?.negativeTags,
  ]);
}

function buildDuoPrompt() {
  const styles = getStyleLib();
  const st = styles.find(s => s.id === duoState.styleId);
  const chars = state.characters || [];
  const chA = chars.find(c => c.id === duoState.charAId);
  const chB = chars.find(c => c.id === duoState.charBId);
  const outA = chA?.wardrobe.find(o => o.id === duoState.outfitAId) || chA?.wardrobe[0];
  const outB = chB?.wardrobe.find(o => o.id === duoState.outfitBId) || chB?.wardrobe[0];

  const header = joinTagParts([
    st?.prefix,
    st?.promptTags,
    duoState.sceneTags,
  ]);
  const act = String(duoState.interaction || '').trim();
  const lineA = joinTagParts([
    chA?.appearanceCore?.lockedTags,
    outA?.outfitTags,
    duoState.poseA,
    act ? `source#${act}` : '',
  ]);
  const lineB = joinTagParts([
    chB?.appearanceCore?.lockedTags,
    outB?.outfitTags,
    duoState.poseB,
    act ? `target#${act}` : '',
  ]);

  const lines = [];
  if (header) lines.push(header);
  if (lineA) lines.push(`| ${lineA}`);
  if (lineB) lines.push(`| ${lineB}`);
  return lines.join('\n');
}

function buildDuoNegative() {
  const styles = getStyleLib();
  const st = styles.find(s => s.id === duoState.styleId);
  const chars = state.characters || [];
  const chA = chars.find(c => c.id === duoState.charAId);
  const chB = chars.find(c => c.id === duoState.charBId);
  const raw = joinTagParts([
    st?.negativeTags,
    chA?.appearanceCore?.negativeTags,
    chB?.appearanceCore?.negativeTags,
  ]);
  return [...new Set(raw.split(',').map(x => x.trim()).filter(Boolean))].join(', ');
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
  return outfit.imagePath || (typeof builtinPortrait === 'function' ? builtinPortrait(outfit) : '');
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
      <button type="button" class="btn small" data-csel="scene">+ 场景</button>
      <button type="button" class="btn small" data-csel="item">+ 物件</button>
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
    if (act === 'scene' && typeof addSceneFromSelection === 'function') {
      addSceneFromSelection({ name: _selText, text: _selText, paraIndex: _selParaIndex, book: charCurBook() });
      try { window.getSelection()?.removeAllRanges(); } catch {}
      return hideSelBar(true);
    }
    if (act === 'item' && typeof addItemFromSelection === 'function') {
      addItemFromSelection({ name: _selText, text: _selText, paraIndex: _selParaIndex, book: charCurBook() });
      try { window.getSelection()?.removeAllRanges(); } catch {}
      return hideSelBar(true);
    }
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

/* ---------- 本书 TXT + 名场面卡册 检索（离线外貌 / 着装提取，按信息密度排序） ---------- */
function countUniqueMatches(text, re) {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  const set = new Set();
  let m;
  while ((m = g.exec(text)) !== null) {
    if (m[0]) set.add(m[0]);
  }
  return set.size;
}

function analyzeEvidenceText(rawText) {
  const stripped = String(rawText || '').replace(CHAR_APPEARANCE_STRIP_RE, '');
  const appCount = countUniqueMatches(stripped, CHAR_APPEARANCE_RE);
  const outCount = countUniqueMatches(stripped, CHAR_OUTFIT_RE);
  return {
    appCount,
    outCount,
    totalCount: appCount + outCount,
    isApp: appCount > 0,
    isOut: outCount > 0,
  };
}

function searchBookEvidence(ch) {
  const terms = [ch.name, ...ch.aliases].map(s => s.trim()).filter(s => s.length >= 1);
  if (!terms.length) return [];
  const hasName = (txt) => terms.some(t => txt.includes(t));
  const candidates = [];
  const seen = new Set();

  const pushHit = (hit) => {
    const norm = hit.text.slice(0, 36);
    if (seen.has(norm)) return;
    seen.add(norm);
    candidates.push(hit);
  };

  // 1) 优先扫描名场面卡册（同书或未绑书目）：即使卡片里没重复角色名，只要含明确外貌/着装描写就优先置顶
  if (typeof state !== 'undefined' && Array.isArray(state.cards)) {
    for (const card of state.cards) {
      if (ch.bookId && card.bookId && card.bookId !== ch.bookId) continue;
      const p = String(card.text || '').trim();
      if (!p) continue;
      const info = analyzeEvidenceText(p);
      if (info.totalCount === 0) continue;
      const direct = hasName(p);
      pushHit({
        paraIndex: Number.isInteger(card.index) ? card.index : null,
        chapter: Number.isInteger(card.index) ? charChapterAt(card.index) : (card.bookTitle || ''),
        text: p.length > 180 ? `${p.slice(0, 180)}…` : p,
        kind: info.isOut && !info.isApp ? 'outfit' : 'appearance',
        both: info.isApp && info.isOut,
        sourceTag: 'card',
        score: (direct ? 12 : 8) + info.appCount * 3 + info.outCount * 2,
      });
    }
  }

  // 2) 扫描本书 TXT 正文：支持直接出现角色名，也支持前 1~3 段出现角色名 + 本段用“女孩/她/少年/他”指代
  if (typeof paragraphs !== 'undefined' && Array.isArray(paragraphs) && paragraphs.length) {
    let lastNamedIdx = -999;
    for (let i = 0; i < paragraphs.length; i++) {
      const p = String(paragraphs[i] || '').trim();
      if (!p) continue;
      const direct = hasName(p);
      if (direct) lastNamedIdx = i;
      const nearContext = !direct && (i - lastNamedIdx) <= 3 && CHAR_PRONOUN_RE.test(p);
      if (!direct && !nearContext) {
        // 没有角色名且不在上下文里时，仅当高密度外貌/着装描写（>=3个特征词）才收为备选
        const infoLoose = analyzeEvidenceText(p);
        if (infoLoose.totalCount < 3) continue;
        pushHit({
          paraIndex: i,
          chapter: charChapterAt(i),
          text: p.length > 180 ? `${p.slice(0, 180)}…` : p,
          kind: infoLoose.isOut && !infoLoose.isApp ? 'outfit' : 'appearance',
          both: infoLoose.isApp && infoLoose.isOut,
          sourceTag: 'context',
          score: infoLoose.appCount * 3 + infoLoose.outCount * 2,
        });
        continue;
      }
      const info = analyzeEvidenceText(p);
      if (info.totalCount === 0) continue;
      // 如果只命中 1 个弱词且字数很短（通常是纯动作/对话），直接略过减少噪音
      if (info.totalCount === 1 && p.length < 22 && !direct) continue;
      pushHit({
        paraIndex: i,
        chapter: charChapterAt(i),
        text: p.length > 180 ? `${p.slice(0, 180)}…` : p,
        kind: info.isOut && !info.isApp ? 'outfit' : 'appearance',
        both: info.isApp && info.isOut,
        sourceTag: direct ? 'direct' : 'context',
        score: (direct ? 3 : 2) + info.appCount * 3 + info.outCount * 2 + (info.both ? 2 : 0),
      });
    }
  }

  // 3) 按信息密度与来源得分从高到低排序，再取前 40 条（不会再被前面的噪音挤掉真正的描写）
  candidates.sort((a, b) => b.score - a.score || (a.paraIndex ?? 999999) - (b.paraIndex ?? 999999));
  return candidates.slice(0, 40);
}

/* ---------- 角色卡界面渲染 ---------- */
let selectedCharId = '';
let charBookFilter = 'all';
let charScanResults = [];
let charEvFilter = 'all';
let charToolPanel = ''; // '' | 'styles' | 'duo'
let selectedStyleId = '';
let duoState = {
  styleId: '',
  sceneTags: 'sunlight, depth of field, side-by-side, cowboy shot',
  interaction: 'looking at another',
  charAId: '',
  outfitAId: '',
  poseA: 'standing on left',
  charBId: '',
  outfitBId: '',
  poseB: 'standing on right',
};

function renderStylePanel() {
  const styles = getStyleLib();
  if (!styles.some(x => x.id === selectedStyleId)) selectedStyleId = styles[0]?.id || '';
  const cur = styles.find(x => x.id === selectedStyleId) || null;
  return `
    <section class="char-tool-panel">
      <div class="char-sec-head">
        <h4>画风串预设库（${styles.length} · 仅存本机，不写入公开仓库）</h4>
        <div class="chips">
          <button type="button" class="btn small primary" id="btn-style-new">+ 新建画风串</button>
          <button type="button" class="btn small" id="btn-style-load-defaults">填入 4 套无画师通用骨架</button>
          <button type="button" class="btn small ghost" id="btn-tool-close">收起</button>
        </div>
      </div>
      ${styles.length ? `
        <div class="char-row">
          <label>当前预设
            <select id="style-pick-sel">
              ${styles.map(s => `<option value="${charEsc(s.id)}"${s.id === selectedStyleId ? ' selected' : ''}>${charEsc(s.name)}（${charEsc(s.model)} · ${charEsc(s.usage)}）</option>`).join('')}
            </select>
          </label>
          <label>名称 <input type="text" id="st-name" value="${charEsc(cur?.name || '')}"></label>
          <label>模型
            <select id="st-model">${STYLE_MODELS.map(m => `<option value="${m}"${cur?.model === m ? ' selected' : ''}>${m}</option>`).join('')}</select>
          </label>
          <label>用途
            <select id="st-usage">${STYLE_USAGES.map(u => `<option value="${u}"${cur?.usage === u ? ' selected' : ''}>${u}</option>`).join('')}</select>
          </label>
        </div>
        <label class="field-block">年份 / 防文字前缀（例：year_2025, year_2026, 2.0::no text::）
          <input type="text" id="st-prefix" value="${charEsc(cur?.prefix || '')}">
        </label>
        <label class="field-block">画师 / 质感串（可贴入你自己存的 artist 串，仅存本地浏览器）
          <textarea id="st-tags" rows="2" placeholder="如：clean lineart, painterly shading, soft lighting... 或你自己的画师串">${charEsc(cur?.promptTags || '')}</textarea>
        </label>
        <label class="field-block">配套负面词（Undesired Content）
          <textarea id="st-neg" rows="2" placeholder="lowres, worst quality, text, watermark...">${charEsc(cur?.negativeTags || '')}</textarea>
        </label>
        <div class="char-row actions">
          <input type="text" id="st-note" value="${charEsc(cur?.note || '')}" placeholder="备注（如：不画复杂背景，适合大头）" style="flex:1;min-width:200px">
          <button type="button" class="btn small ghost danger" id="btn-style-del">删除该预设</button>
        </div>
      ` : `<p class="muted">还没有画风预设。点右上「填入 4 套无画师通用骨架」先拿到开箱即用的结构模板，或者「+ 新建画风串」贴入你自己的画师串。</p>`}
    </section>
  `;
}

function renderDuoPanel() {
  const styles = getStyleLib();
  const chars = state.characters;
  if (!chars.some(c => c.id === duoState.charAId)) duoState.charAId = chars[0]?.id || '';
  if (!chars.some(c => c.id === duoState.charBId)) duoState.charBId = chars[1]?.id || chars[0]?.id || '';
  const chA = chars.find(c => c.id === duoState.charAId) || null;
  const chB = chars.find(c => c.id === duoState.charBId) || null;
  if (chA && !chA.wardrobe.some(o => o.id === duoState.outfitAId)) duoState.outfitAId = chA.activeOutfitId || chA.wardrobe[0]?.id || '';
  if (chB && !chB.wardrobe.some(o => o.id === duoState.outfitBId)) duoState.outfitBId = chB.activeOutfitId || chB.wardrobe[0]?.id || '';

  return `
    <section class="char-tool-panel">
      <div class="char-sec-head">
        <h4>双人 | 分栏自动拼装（NAI V4.5 / V5 语法）</h4>
        <div class="chips">
          <button type="button" class="btn small" id="btn-duo-rebuild">重拼</button>
          <button type="button" class="btn small primary" id="btn-duo-copy-pos">复制正面（含 |）</button>
          <button type="button" class="btn small" id="btn-duo-copy-neg">复制负面</button>
          <button type="button" class="btn small ghost" id="btn-tool-close">收起</button>
        </div>
      </div>
      <div class="char-row">
        <label>画风预设
          <select id="duo-style">
            <option value="">不用画风预设</option>
            ${styles.map(s => `<option value="${charEsc(s.id)}"${duoState.styleId === s.id ? ' selected' : ''}>${charEsc(s.name)}</option>`).join('')}
          </select>
        </label>
        <label>共同互动（自动加 source# / target#）
          <select id="duo-action">
            ${INTERACTION_PRESETS.map(p => `<option value="${charEsc(p.key)}"${duoState.interaction === p.key ? ' selected' : ''}>${charEsc(p.label)}${p.key ? ` (${p.key})` : ''}</option>`).join('')}
          </select>
        </label>
      </div>
      <label class="field-block">共同场景 / 镜头 / 光影词
        <input type="text" id="duo-scene" value="${charEsc(duoState.sceneTags)}" placeholder="如：indoors, sunlit window, depth of field, side-by-side, cowboy shot">
      </label>
      <div class="duo-grid">
        <div class="duo-col">
          <b>角色 A（左侧 · 主动 source#）</b>
          <select id="duo-a-char">${chars.map(c => `<option value="${charEsc(c.id)}"${c.id === duoState.charAId ? ' selected' : ''}>${charEsc(c.name)}</option>`).join('')}</select>
          <select id="duo-a-outfit">${(chA?.wardrobe || []).map(o => `<option value="${charEsc(o.id)}"${o.id === duoState.outfitAId ? ' selected' : ''}>${charEsc(o.name)}</option>`).join('')}</select>
          <input type="text" id="duo-a-pose" value="${charEsc(duoState.poseA)}" placeholder="站位/表情，如：standing on left, gentle smile">
        </div>
        <div class="duo-col">
          <b>角色 B（右侧 · 被动 target#）</b>
          <select id="duo-b-char">${chars.map(c => `<option value="${charEsc(c.id)}"${c.id === duoState.charBId ? ' selected' : ''}>${charEsc(c.name)}</option>`).join('')}</select>
          <select id="duo-b-outfit">${(chB?.wardrobe || []).map(o => `<option value="${charEsc(o.id)}"${o.id === duoState.outfitBId ? ' selected' : ''}>${charEsc(o.name)}</option>`).join('')}</select>
          <input type="text" id="duo-b-pose" value="${charEsc(duoState.poseB)}" placeholder="站位/表情，如：standing on right, shy, looking at viewer">
        </div>
      </div>
      <label class="field-block">正面输出（直接粘贴到 NovelAI 主 Prompt）
        <textarea id="duo-out-pos" rows="5" readonly>${charEsc(buildDuoPrompt())}</textarea>
      </label>
      <label class="field-block">配套负面输出
        <input type="text" id="duo-out-neg" value="${charEsc(buildDuoNegative())}" readonly>
      </label>
    </section>
  `;
}

/** 每读完一段，段里出现的角色熟悉度 +1 */
function meetCharacters(book, index) {
  const text = paragraphs[index] ?? '';
  for (const c of state.characters) {
    if (c.bookId === book.id && [c.name, shortName(c), ...c.aliases].some(n => n && text.includes(n))) c.bond += 1;
  }
}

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
  if (typeof renderWall === 'function' && renderWall()) return;   // 角色墙，见 charwall.js
  const root = getCharsRoot();
  const book = charCurBook();
  const books = [...new Map(state.characters.filter(c => c.bookId).map(c => [c.bookId, c.bookTitle || c.bookId])).entries()];
  const list = state.characters.filter(c => charBookFilter === 'all' || c.bookId === charBookFilter);
  if (!list.some(c => c.id === selectedCharId)) selectedCharId = list[0]?.id || '';
  const cur = state.characters.find(c => c.id === selectedCharId) || null;
  const styleCount = getStyleLib().length;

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
  const toolPanelHtml = charToolPanel === 'styles' ? renderStylePanel() : (charToolPanel === 'duo' ? renderDuoPanel() : '');

  root.innerHTML = `
    <div class="chars-bar">
      <button type="button" class="btn primary small" id="btn-char-new">新建角色</button>
      <button type="button" class="btn small${charToolPanel === 'styles' ? ' primary' : ''}" id="btn-toggle-styles">画风串库 (${styleCount})</button>
      <button type="button" class="btn small${charToolPanel === 'duo' ? ' primary' : ''}" id="btn-toggle-duo">双人 | 拼装</button>
      <label class="muted">书目
        <select id="char-book-filter">
          <option value="all">全部 (${state.characters.length})</option>
          ${books.map(([id, title]) => `<option value="${charEsc(id)}"${charBookFilter === id ? ' selected' : ''}>${charEsc(title)}</option>`).join('')}
        </select>
      </label>
      <span class="spacer"></span>
      <button type="button" class="btn ghost small" id="btn-char-export">导出角色 JSON</button>
    </div>
    ${toolPanelHtml}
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
      if (slot) slot.innerHTML = `<img src="${charEsc(url)}" alt="${charEsc(c.name)}">`;
    });
  });
  if (cur) {
    const activeO = cur.wardrobe.find(w => w.id === cur.activeOutfitId) || cur.wardrobe[0];
    resolvePortraitUrl(activeO).then(url => {
      const box = root.querySelector('#char-active-portrait');
      if (box && url) box.innerHTML = `<img src="${charEsc(url)}" alt="${charEsc(activeO.name)}">`;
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
        <div class="char-portrait" id="char-active-portrait" role="button" tabindex="0" aria-label="展开看大图" title="点开看大图">${charEsc(shortName(ch).slice(0, 1))}</div>
        <div class="char-head-fields">
          <div class="char-row">
            <label>角色名 <input type="text" id="cf-name" value="${charEsc(ch.name)}" maxlength="32"></label>
            <label>别名（逗号分隔）<input type="text" id="cf-aliases" value="${charEsc(ch.aliases.join(', '))}" placeholder="如：斯内普, 教授"></label>
          </div>
          <div class="char-row">
            <label>阵营 / 学院 <input type="text" id="cf-faction" value="${charEsc(ch.faction || '')}" placeholder="如：斯莱特林 / 凤凰社"></label>
            <label>人物关系 <input type="text" id="cf-relations" value="${charEsc(ch.relations || '')}" placeholder="如：哈利:师生, 邓布利多:信任"></label>
          </div>
          <p class="muted char-origin">
            ${ch.bookTitle ? `出处：《${charEsc(ch.bookTitle)}》` : '未绑定书目'}
            ${ch.firstSeen.chapter ? ` · ${charEsc(ch.firstSeen.chapter)}` : ''}
            ${Number.isInteger(ch.firstSeen.paraIndex) ? `<button type="button" class="btn ghost small" data-jump-para="${ch.firstSeen.paraIndex}">跳回首见</button>` : ''}
            ${ch.bond ? `<span class="char-bond">读过 TA 的 ${ch.bond} 段</span>` : ''}
          </p>
          <div class="char-row actions">
            <label class="btn small">上传当前立绘<input type="file" id="cf-portrait-input" accept="image/*" hidden></label>
            ${typeof longCardOf !== 'function' ? '' : longCardOf(ch, activeO)
              ? '<button type="button" class="btn small" data-lc="open">展开长卡</button>'
              : '<label class="btn small">上传长卡<input type="file" accept="image/*" data-lc="file" hidden></label>'}
            <button type="button" class="btn small" id="btn-char-scan"${book && Array.isArray(paragraphs) && paragraphs.length ? '' : ' disabled'}>从本书提取描写</button>
            <button type="button" class="btn small ghost danger" id="btn-char-del">删除角色</button>
          </div>
        </div>
      </div>

      ${(() => {
        const bag = (typeof worldData !== 'undefined' && Array.isArray(worldData.items))
          ? worldData.items.filter(i => i.ownerCharId === ch.id) : [];
        return `
        <section class="char-sec">
          <div class="char-sec-head">
            <h4>随身背包（${bag.length}）</h4>
            <button type="button" class="btn small" id="btn-char-add-item">+ 添一件物件</button>
          </div>
          <div class="chips">
            ${bag.length ? bag.map(it => `<button type="button" class="btn small ghost" data-char-item="${charEsc(it.id)}" title="${charEsc(it.note || it.status)}">${charEsc(it.name)}${it.status ? ` · ${charEsc(it.status)}` : ''}</button>`).join('') : '<span class="muted">暂无专属物件。可在这里新增，或在阅读页划词点「+ 物件」后归属给 TA。</span>'}
          </div>
        </section>`;
      })()}

      <section class="char-sec">
        <div class="char-sec-head">
          <h4>核心外貌锚点（换装时锁定不变）</h4>
          <button type="button" class="btn small" data-an="open">从证据整理外貌</button>
        </div>
        <div id="anchor-box" class="anchor-box" hidden></div>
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
                <input type="checkbox" data-scan-idx="${idx}"${h.sourceTag === 'context' ? '' : ' checked'}>
                ${h.sourceTag === 'card' ? `<span class="char-tag" data-kind="card">名场面</span>` : (h.sourceTag === 'context' ? `<span class="char-tag" data-kind="context">上下文</span>` : '')}
                <span class="char-tag" data-kind="${h.both ? 'both' : h.kind}">${h.both ? '外貌+着装' : (h.kind === 'outfit' ? '着装' : '外貌')}</span>
                <span class="txt">${charEsc(h.text)}</span>
                ${Number.isInteger(h.paraIndex) ? `<button type="button" class="btn ghost small" data-jump-para="${h.paraIndex}">原文</button>` : ''}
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
              <span class="char-tag" data-kind="${ev.kind}">${ev.kind === 'outfit' ? '着装' : '外貌'}</span>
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
              <select id="cf-style-ref" class="char-style-sel" title="选择画风串预设">
                <option value="">不用画风预设</option>
                ${getStyleLib().map(s => `<option value="${charEsc(s.id)}"${ch.styleRefId === s.id ? ' selected' : ''}>${charEsc(s.name)}（${charEsc(s.model)}）</option>`).join('')}
              </select>
              <button type="button" class="btn small" id="btn-prompt-rebuild">按锚点+套装重拼</button>
              <button type="button" class="btn small primary" id="btn-prompt-copy">复制正面</button>
              <button type="button" class="btn small" id="btn-neg-copy">复制负面</button>
            </div>
            <textarea id="of-prompt-final" rows="3" placeholder="点「按锚点+套装重拼」自动组合画风预设 + 核心外貌 + 当前穿搭">${charEsc(promptPreview)}</textarea>
            <input type="text" id="of-neg-final" value="${charEsc(buildNovelAINegative(ch))}" readonly title="配套负面词（来自画风预设 + 角色锚点）" placeholder="配套负面词会自动从所选画风预设汇总">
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

  const updateDuoPreview = () => {
    const posEl = root.querySelector('#duo-out-pos');
    const negEl = root.querySelector('#duo-out-neg');
    if (posEl) posEl.value = buildDuoPrompt();
    if (negEl) negEl.value = buildDuoNegative();
  };

  root.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.id === 'char-book-filter') { charBookFilter = t.value; charScanResults = []; return renderCharacters(); }

    // 画风串预设表单
    if (t.id === 'style-pick-sel') { selectedStyleId = t.value; return renderCharacters(); }
    if (['st-name', 'st-model', 'st-usage', 'st-prefix', 'st-tags', 'st-neg', 'st-note'].includes(t.id)) {
      const list = getStyleLib();
      const st = list.find(x => x.id === selectedStyleId);
      if (st) {
        if (t.id === 'st-name') st.name = t.value.trim() || st.name;
        if (t.id === 'st-model') st.model = t.value;
        if (t.id === 'st-usage') st.usage = t.value;
        if (t.id === 'st-prefix') st.prefix = t.value;
        if (t.id === 'st-tags') st.promptTags = t.value;
        if (t.id === 'st-neg') st.negativeTags = t.value;
        if (t.id === 'st-note') st.note = t.value;
        saveStyleLib(list);
        if (t.id === 'st-name' || t.id === 'st-model' || t.id === 'st-usage') renderCharacters();
      }
      return;
    }

    // 双人 | 分栏拼装表单
    if (t.id?.startsWith('duo-')) {
      if (t.id === 'duo-style') duoState.styleId = t.value;
      if (t.id === 'duo-scene') duoState.sceneTags = t.value;
      if (t.id === 'duo-action') duoState.interaction = t.value;
      if (t.id === 'duo-a-char') { duoState.charAId = t.value; duoState.outfitAId = ''; return renderCharacters(); }
      if (t.id === 'duo-a-outfit') duoState.outfitAId = t.value;
      if (t.id === 'duo-a-pose') duoState.poseA = t.value;
      if (t.id === 'duo-b-char') { duoState.charBId = t.value; duoState.outfitBId = ''; return renderCharacters(); }
      if (t.id === 'duo-b-outfit') duoState.outfitBId = t.value;
      if (t.id === 'duo-b-pose') duoState.poseB = t.value;
      return updateDuoPreview();
    }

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
    if (t.id === 'cf-style-ref') {
      cur.styleRefId = t.value;
      cur.updatedAt = charNow();
      charSaveAll();
      const negEl = root.querySelector('#of-neg-final');
      if (negEl) negEl.value = buildNovelAINegative(cur);
      return;
    }
    if (t.id === 'cf-name') { const v = t.value.trim(); if (v) cur.name = v; }
    if (t.id === 'cf-aliases') cur.aliases = t.value.split(/[,，、;；]/).map(x => x.trim()).filter(Boolean);
    if (t.id === 'cf-faction') cur.faction = t.value.trim();
    if (t.id === 'cf-relations') cur.relations = t.value.trim();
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
    if (t.id === 'btn-toggle-styles') {
      charToolPanel = charToolPanel === 'styles' ? '' : 'styles';
      return renderCharacters();
    }
    if (t.id === 'btn-toggle-duo') {
      charToolPanel = charToolPanel === 'duo' ? '' : 'duo';
      return renderCharacters();
    }
    if (t.id === 'btn-tool-close') {
      charToolPanel = '';
      return renderCharacters();
    }
    if (t.id === 'btn-style-load-defaults') {
      const added = loadDefaultStylePresets();
      const list = getStyleLib();
      if (!selectedStyleId || !list.some(x => x.id === selectedStyleId)) selectedStyleId = list[0]?.id || '';
      charToast(added ? `已填入 ${added} 套无画师通用骨架` : '通用骨架都在列表里了');
      return renderCharacters();
    }
    if (t.id === 'btn-style-new') {
      const name = prompt('新画风串名称（如：清冷厚涂 / 水彩大头）：');
      if (!name?.trim()) return;
      const list = getStyleLib();
      const st = cleanStylePreset({
        id: charUid('style'),
        name: name.trim(),
        model: 'NAI V4.5',
        usage: '通用',
        prefix: 'year_2025, year_2026, masterpiece, best quality, 2.0::no text::',
        promptTags: '',
        negativeTags: DEFAULT_STYLE_PRESETS[0].negativeTags,
      });
      list.unshift(st);
      saveStyleLib(list);
      selectedStyleId = st.id;
      charToast('已新建画风串预设（仅存本机）');
      return renderCharacters();
    }
    if (t.id === 'btn-style-del') {
      const list = getStyleLib();
      const st = list.find(x => x.id === selectedStyleId);
      if (!st || !confirm(`确定删除画风预设「${st.name}」吗？`)) return;
      const next = list.filter(x => x.id !== st.id);
      saveStyleLib(next);
      selectedStyleId = next[0]?.id || '';
      return renderCharacters();
    }
    if (t.id === 'btn-duo-copy-pos' || t.id === 'btn-duo-copy-neg') {
      const text = t.id === 'btn-duo-copy-pos'
        ? (root.querySelector('#duo-out-pos')?.value || buildDuoPrompt())
        : (root.querySelector('#duo-out-neg')?.value || buildDuoNegative());
      try {
        await navigator.clipboard.writeText(text);
        charToast(t.id === 'btn-duo-copy-pos' ? '已复制双人正面（含 | 分栏）' : '已复制双人负面词');
      } catch {
        charToast('请手动全选复制');
      }
      return;
    }
    if (t.id === 'btn-duo-rebuild') {
      updateDuoPreview();
      return charToast('已重新拼装双人分栏 Prompt');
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

    if (t.id === 'btn-char-add-item') {
      if (typeof addItemFromSelection !== 'function') return charToast('世界书模块未加载');
      const name = prompt(`给「${shortName(cur)}」添一件物件（如：魔杖 / 怀表 / 信物）：`);
      if (!name?.trim()) return;
      addItemFromSelection({ name: name.trim(), text: '', paraIndex: null, book: charCurBook(), ownerCharId: cur.id });
      return renderCharacters();
    }
    if (t.dataset.charItem) {
      if (typeof worldSubTab !== 'undefined') worldSubTab = 'items';
      if (typeof selectedItemId !== 'undefined') selectedItemId = t.dataset.charItem;
      if (typeof switchTab === 'function') switchTab('scenes');
      if (typeof renderScenes === 'function') renderScenes();
      return;
    }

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
      const negEl = root.querySelector('#of-neg-final');
      if (negEl) negEl.value = buildNovelAINegative(cur);
      return charToast('已按画风预设 + 固定外貌 + 当前套装重新拼装');
    }
    if (t.id === 'btn-prompt-copy') {
      const text = root.querySelector('#of-prompt-final')?.value || activeO.promptFinal || buildNovelAIPrompt(cur, activeO);
      try {
        await navigator.clipboard.writeText(text);
        charToast('已复制正面 Prompt');
      } catch {
        charToast('请手动全选复制');
      }
      return;
    }
    if (t.id === 'btn-neg-copy') {
      const text = root.querySelector('#of-neg-final')?.value || buildNovelAINegative(cur);
      try {
        await navigator.clipboard.writeText(text);
        charToast('已复制配套负面词');
      } catch {
        charToast('请手动全选复制');
      }
    }
  });
}

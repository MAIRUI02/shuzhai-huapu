'use strict';

/* =========================================================
 * 美化管理 · 空间皮肤中心
 * 预设皮肤的样式在 skins.css；自定义 CSS 经 <style id="custom-skin"> 注入。
 * 急救途径：页面顶部停用按钮、弹窗内按钮、Alt+Shift+R、地址后加 ?safe
 * ========================================================= */
const SKINS = [
  { id: 'paper',      name: '素雅宣纸', tag: '古风', cats: ['古风'],         bg: '#f4ecdc' },
  { id: 'moss',       name: '墨绿竹窗', tag: '古风', cats: ['古风'],         bg: '#20302e', cover: 'moon-geese' },
  { id: 'jinluan',    name: '金銮客', tag: '古风', cats: ['古风'],           bg: '#f3ebd9', cover: 'golden-hall' },
  { id: 'lace-cream', name: '蕾丝与奶油', tag: '梦核', cats: ['梦核', '复古'], bg: '#fffaf8', cover: 'rose-tea' },
  { id: 'night',      name: '深夜书灯', tag: '暗夜', cats: ['暗夜'],         bg: '#1f1d1a' },
  { id: 'fogcity',    name: '雾都旧梦', tag: '复古', cats: ['复古', '暗夜'], bg: '#1a1a1d' },
  { id: 'grimoire',   name: '星塔魔典', tag: '复古', cats: ['复古'],         bg: '#1b1f45', cover: 'moon-phases' },
  { id: 'laceblue',   name: '雾蓝信笺', tag: '复古', cats: ['复古'],         bg: '#f8f6f0', cover: 'red-thread' },
  { id: 'fadedverse', name: '褪色旧诗', tag: '复古', cats: ['复古'],         bg: '#f5f0df', cover: 'bare-boughs' },
  { id: 'afterglow',  name: '蓝夜余辉', tag: '暗夜', cats: ['暗夜'],         bg: '#121a3c' },
  { id: 'y2kpink',    name: '千禧甜窗', tag: 'Y2K',  cats: ['Y2K'],          bg: '#fff8fa', cover: 'y2k-desk' },
  { id: 'goldfish',   name: '金鳞旧梦', tag: '梦核', cats: ['梦核'],         bg: '#f2faf5', cover: 'goldfish-pond' },
  { id: 'taisho',     name: '大正风', tag: '复古', cats: ['复古'],         bg: '#e6dcc0', cover: 'taisho-window' },
  { id: 'sakuraink',  name: '墨樱',   tag: '暗夜', cats: ['暗夜', '古风'], bg: '#151112', cover: 'ink-sakura' },
  { id: 'sonnet-rose', name: '十四行诗 · 玫瑰', tag: '复古', cats: ['复古'], bg: '#fffcfb' },
];
const SKIN_CATS = ['全部', '古风', '复古', '梦核', 'Y2K', '暗夜', '自用'];
const CSS_LIMIT = 100000;

const SKIN_TEMPLATE = `/* 只需改想改的变量，删掉的行沿用当前预设皮肤 */
:root {
  --bg: #eef0e6;           /* 页面与纸张底色 */
  --surface: #fafbf5;      /* 顶栏、卡片底色 */
  --ink: #2f352c;          /* 正文与标题墨色 */
  --muted: #5d6656;        /* 次要小字 */
  --line: #c6ccb8;         /* 边框与分隔线 */
  --accent: #4f6b47;       /* 强调色：按钮、进度条 */
  --accent-ink: #ffffff;   /* 强调色上的文字 */
  --seal: #a2483b;         /* 朱砂：藏印、当前段标记 */
  --glow: rgba(120, 150, 90, .25);  /* 悬停与选中光晕 */
  --radius: 12px;          /* 圆角 */
  --border-width: 1px;     /* 边框粗细 */
  --border-style: solid;   /* solid / dashed / double */
  --card-shadow: 0 2px 12px rgba(40, 50, 30, .1);
  --page-bg: none;         /* 页面底纹，可写 linear-gradient(...) */
}
`;

/** 新增字段兜底：名称、分类、内容 */
function cleanSkin(s, i = 0) {
  if (!s || typeof s.css !== 'string') return null;
  const category = SKIN_CATS.slice(1).includes(s.category) ? s.category : '自用';
  return {
    id: typeof s.id === 'string' && /^s[\w-]+$/.test(s.id) ? s.id : `s${Date.now().toString(36)}-${i}`,
    name: String(s.name ?? '').trim().slice(0, 16) || '未命名皮肤',
    category,
    css: s.css.slice(0, CSS_LIMIT),
    createdAt: Number.isFinite(s.createdAt) ? s.createdAt : Date.now(),
  };
}

/** 保持离线：去掉 @import 与远程地址 */
const sanitizeCss = css => css
  .replace(/@import[^;]*;?/gi, '')
  .replace(/url\(\s*(['"]?)\s*(?:https?:)?\/\/[^)]*\)/gi, 'none');

let skinFilter = '全部';
let previewing = false;   // 编辑器里“预览应用”中

function injectCss(css) {
  let node = document.getElementById('custom-skin');
  if (!node) {
    node = document.createElement('style');
    node.id = 'custom-skin';
    document.head.append(node);
  }
  node.textContent = sanitizeCss(css);
  showRescue(Boolean(css));
}

const activeCustom = () => state.skins.find(s => s.id === state.settings.customSkin);
const applyCustomSkin = () => injectCss(activeCustom()?.css ?? '');

/** 停用按钮挂在 <html> 下并用行内 !important，自定义 CSS 盖不住 */
function showRescue(on) {
  // <html> 本身也用行内 !important 钉住，避免整页被藏掉时按钮跟着消失
  for (const [k, v] of [['display', 'block'], ['visibility', 'visible'], ['opacity', '1']]) {
    if (on) document.documentElement.style.setProperty(k, v, 'important');
    else document.documentElement.style.removeProperty(k);
  }
  let b = document.getElementById('skin-rescue');
  if (!on) return b?.remove();
  if (b) return;
  b = document.createElement('button');
  b.id = 'skin-rescue';
  b.type = 'button';
  b.textContent = '停用自定义 CSS';
  b.title = '快捷键 Alt+Shift+R';
  // 颜色写死、不取皮肤变量：自定义 CSS 把变量改坏时它仍然看得清
  b.style.cssText = Object.entries({
    display: 'block', visibility: 'visible', opacity: '1', position: 'fixed', top: '4px', left: '50%',
    transform: 'translateX(-50%)', 'z-index': '2147483647', 'pointer-events': 'auto', width: 'auto', height: 'auto',
    margin: '0', padding: '1px 12px', font: '11px/1.7 sans-serif', 'letter-spacing': '1px', 'text-indent': '0',
    'white-space': 'nowrap', color: '#f3ead8', background: 'rgba(52, 42, 32, .82)',
    border: '1px solid rgba(243, 234, 216, .45)', 'border-radius': '999px', 'box-shadow': '0 1px 4px rgba(0, 0, 0, .2)',
    cursor: 'pointer', filter: 'none', clip: 'auto', 'clip-path': 'none',
  }).map(([k, v]) => `${k}:${v} !important`).join(';');
  b.addEventListener('click', disableCustom);
  document.documentElement.append(b);
}

/** 换肤前记一笔快照，最多留 10 步，供回滚 */
const TRAIL_LIMIT = 10;
function snapshotSkin(patch) {
  const { theme, customSkin, skinTrail } = state.settings;
  const next = { theme, customSkin, ...patch };
  if (next.theme === theme && next.customSkin === customSkin) return;
  state.settings.skinTrail = [...skinTrail, { theme, customSkin }].slice(-TRAIL_LIMIT);
}

function rollbackSkin() {
  const trail = [...state.settings.skinTrail];
  const last = trail.pop();
  if (!last) return;
  previewing = false;
  const customSkin = state.skins.some(s => s.id === last.customSkin) ? last.customSkin : null;
  changeSettings({ theme: last.theme, customSkin, skinTrail: trail });
  applyCustomSkin();
  renderSkins();
  toast('已回到上一套皮肤');
}

function disableCustom() {
  previewing = false;
  snapshotSkin({ customSkin: null });
  changeSettings({ customSkin: null });
  injectCss('');
  if ($('#skins').open) renderSkins();
  toast('已停用自定义皮肤');
}

function useSkin(patch) {
  previewing = false;
  snapshotSkin(patch);
  changeSettings(patch);
  applyCustomSkin();
  renderSkins();
  renderCover();   // 背景可能随皮肤走
}

const restoreDefaultSkin = () => { useSkin({ theme: 'paper', customSkin: null }); toast('已恢复素雅宣纸'); };

/* ---------- 弹窗 ---------- */
function miniPreview(theme, css) {
  const box = el('span', 'skin-preview');
  box.dataset.theme = theme;
  box.setAttribute('aria-hidden', 'true');
  // 自定义皮肤：把它声明的变量套到缩略图上
  for (const [, name, value] of (css ? sanitizeCss(css) : '').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:\s*([^;{}]+)/g)) {
    box.style.setProperty(name, value.trim());
  }
  box.innerHTML = '<i class="m-bar"><b></b></i><i class="m-card"><i class="m-body"><b class="m-face"></b>'
    + '<i class="m-text"><b class="m-line"></b><b class="m-line short"></b></i><b class="m-btn"></b></i></i>';
  return box;
}

function skinCard(title, preview, on, onUse, actions = []) {
  const node = el('div', 'skin');
  const pick = button('', onUse, 'skin-pick');
  pick.setAttribute('aria-pressed', on);
  pick.append(preview, el('span', 'skin-name', title));
  node.append(pick);
  if (actions.length) {
    const row = el('div', 'skin-actions');
    row.append(...actions.map(([label, fn]) => button(label, fn, 'btn ghost small')));
    node.append(row);
  }
  return node;
}

function renderSkins() {
  const q = $('#skin-search').value.trim().toLowerCase();
  const match = (name, cats) => (skinFilter === '全部' || cats.includes(skinFilter)) && name.toLowerCase().includes(q);
  const { theme, customSkin } = state.settings;

  $('#skin-cats').replaceChildren(...SKIN_CATS.map(c => {
    const b = button(c, () => { skinFilter = c; renderSkins(); $('#skin-cats [aria-pressed="true"]').focus(); }, 'chip');
    b.setAttribute('aria-pressed', c === skinFilter);
    return b;
  }));

  const cards = SKINS.filter(s => match(s.name, s.cats)).map(s =>
    skinCard(`【${s.tag}】${s.name}`, miniPreview(s.id), !customSkin && theme === s.id,
      () => useSkin({ theme: s.id, customSkin: null })));
  for (const s of state.skins.filter(x => match(x.name, [x.category, '自用']))) {
    cards.push(skinCard(`【${s.category}】${s.name}`, miniPreview(theme, s.css), customSkin === s.id,
      () => useSkin({ customSkin: s.id }), [
        ['编辑', () => openSkinEditor(s)],
        ['复制', () => copySkin(s)],
        ['导出', () => exportSkin(s)],
        ['删除', () => deleteSkin(s)],
      ]));
  }
  if (!cards.length) cards.push(el('p', 'muted', skinFilter === '自用' && !q ? '还没有自用皮肤，点下方「新建自定义 CSS」。' : '没有找到这个名字的皮肤。'));
  $('#skin-grid').replaceChildren(...cards);
  $('#btn-skin-off').disabled = !customSkin;
  $('#btn-skin-undo').disabled = !state.settings.skinTrail.length;
}

function openSkins() {
  toggleSettings(false);
  renderSkins();
  $('#skins').showModal();
}

/* ---------- 自定义皮肤 ---------- */
let editingId = null;

function openSkinEditor(skin) {
  editingId = skin?.id ?? null;
  $('#editor-title').textContent = skin ? '编辑皮肤' : '新建自定义 CSS';
  $('#skin-name').value = skin?.name ?? '';
  $('#skin-cat').value = skin?.category ?? '自用';
  $('#skin-css').value = skin?.css ?? '';
  $('#skin-editor').showModal();
}

function saveSkin() {
  const css = $('#skin-css').value;
  if (!css.trim()) return toast('CSS 还是空的，可以先填入变量模板');
  if (css.length > CSS_LIMIT) return toast('CSS 太长了（上限 10 万字符）');
  const old = state.skins.find(s => s.id === editingId);
  const skin = cleanSkin({ ...old, name: $('#skin-name').value, category: $('#skin-cat').value, css });
  const skins = old ? state.skins.map(s => (s === old ? skin : s)) : [...state.skins, skin];
  const before = state.skins;
  state.skins = skins;
  if (!save()) { state.skins = before; return; }
  $('#skin-editor').close();
  useSkin({ customSkin: skin.id });
  toast(`已启用「${skin.name}」`);
}

function copySkin(s) {
  state.skins.push(cleanSkin({ ...s, id: null, name: `${s.name.slice(0, 13)} 副本` }, state.skins.length));
  save();
  renderSkins();
}

function deleteSkin(s) {
  if (!confirm(`删除皮肤「${s.name}」？`)) return;
  state.skins = state.skins.filter(x => x !== s);
  if (state.settings.customSkin === s.id) return useSkin({ customSkin: null });
  save();
  renderSkins();
}

function exportSkin(s) {
  const data = { app: 'yuedu-skin', name: s.name, category: s.category, css: s.css };
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `皮肤-${s.name}.json`);
}

async function importSkin(file) {
  let list = [];
  try {
    const text = await file.text();
    if (/\.json$/i.test(file.name)) {
      const data = JSON.parse(text);
      list = [data.skins ?? data].flat();
    } else {
      list = [{ name: file.name.replace(/\.css$/i, ''), css: text }];
    }
  } catch (e) { /* 下面统一提示 */ }
  const added = list.map((s, i) => cleanSkin({ ...s, id: null }, state.skins.length + i)).filter(s => s?.css.trim());
  if (!added.length) return toast('这个文件里没有可用的皮肤');
  state.skins.push(...added);
  skinFilter = '全部';
  save();
  renderSkins();
  toast(`导入 ${added.length} 套皮肤，点卡片启用`);
}

function bindSkins() {
  // 千禧甜窗的弹窗：标题栏右边的 × 画在边框里，点它就关
  document.addEventListener('click', e => {
    const box = e.target;
    if (state.settings.theme !== 'y2kpink' || box.nodeName !== 'DIALOG') return;
    const r = box.getBoundingClientRect(), x = r.right - e.clientX, y = e.clientY - r.top;
    if (x > 4 && x < 32 && y > 4 && y < 32) box.close();
  });
  $('#set-theme').replaceChildren(...SKINS.map(s => new Option(s.name, s.id)));
  $('#skin-cat').replaceChildren(...SKIN_CATS.slice(1).map(c => new Option(c, c)));
  document.querySelectorAll('[data-skins]').forEach(b => b.addEventListener('click', openSkins));
  $('#skin-search').addEventListener('input', renderSkins);
  $('#btn-skin-default').addEventListener('click', restoreDefaultSkin);
  $('#btn-skin-off').addEventListener('click', disableCustom);
  $('#btn-skin-undo').addEventListener('click', rollbackSkin);
  $('#btn-skin-random').addEventListener('click', () => {
    const others = SKINS.filter(s => state.settings.customSkin || s.id !== state.settings.theme);
    useSkin({ theme: others[Math.random() * others.length | 0].id, customSkin: null });
  });
  $('#btn-skin-new').addEventListener('click', () => openSkinEditor());
  onFile('#skin-input', importSkin);
  $('#btn-skin-template').addEventListener('click', () => {
    const box = $('#skin-css');
    if (box.value.trim() && !confirm('用变量模板替换当前内容？')) return;
    box.value = SKIN_TEMPLATE;
  });
  $('#btn-skin-preview').addEventListener('click', () => { previewing = true; injectCss($('#skin-css').value); });
  $('#btn-skin-save').addEventListener('click', saveSkin);
  $('#btn-editor-default').addEventListener('click', () => { $('#skin-editor').close(); restoreDefaultSkin(); });
  // 没保存就关掉编辑器：撤回预览
  $('#skin-editor').addEventListener('close', () => {
    if (previewing) applyCustomSkin();
    previewing = false;
  });
  document.addEventListener('keydown', e => {
    if (e.altKey && e.shiftKey && e.code === 'KeyR') { e.preventDefault(); disableCustom(); }
  });
  if (new URLSearchParams(location.search).has('safe')) state.settings.customSkin = null;
  applyCustomSkin();
}

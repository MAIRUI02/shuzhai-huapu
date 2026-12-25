'use strict';

/* =========================================================
 * 角色长卡：每个套装可放一张完整的竖版角色卡，点立绘展开看
 * outfit.longCard：'' 未设置 / 'none' 主动移除 / 'pic:…' IndexedDB 里的图
 * ========================================================= */
// 自带的卡：认角色名（含别名）和套装名；outfit 留空的那条只配给第一个套装
const BUILTIN_LONG_CARDS = [
  { name: '诺尔', outfit: '霍格莫德', card: 'assets/rolecards/noel-hogsmeade.webp', portrait: 'assets/rolecards/noel-hogsmeade-portrait.webp' },
  { name: '诺尔', outfit: '', card: 'assets/rolecards/noel.webp', portrait: 'assets/rolecards/noel-portrait.webp' },
];
const builtinCard = (ch, outfit) => BUILTIN_LONG_CARDS.find(b => [ch.name, ...ch.aliases].some(x => x.includes(b.name))
  && (b.outfit ? outfit.name.includes(b.outfit) : outfit === ch.wardrobe[0]));

/** 没上传过立绘时，用自带的那张 */
function builtinPortrait(outfit) {
  const ch = state.characters.find(c => c.wardrobe.includes(outfit));
  return ch && builtinCard(ch, outfit)?.portrait || '';
}

/** 返回 { id } 或 { path }，没有则为 null */
function longCardOf(ch, outfit) {
  if (!ch || !outfit || outfit.longCard === 'none') return null;
  if (outfit.longCard) return { id: outfit.longCard };
  const hit = builtinCard(ch, outfit);
  return hit ? { path: hit.card } : null;
}

const LongCard = (() => {
  let target = null;   // 从卡集里点开时指定的套装；为空就用档案里正在看的
  const current = () => {
    if (target) return target;
    const ch = state.characters.find(c => c.id === selectedCharId);
    return ch ? { ch, outfit: ch.wardrobe.find(w => w.id === ch.activeOutfitId) || ch.wardrobe[0] } : null;
  };

  const box = document.createElement('dialog');
  box.id = 'long-card';
  box.setAttribute('aria-label', '角色长卡');
  box.innerHTML = `
    <div class="lc-view"><img alt=""></div>
    <div class="lc-bar">
      <label class="btn small"><span data-lc="label">更换长卡</span><input type="file" accept="image/*" data-lc="file" hidden></label>
      <button type="button" class="btn small ghost" data-lc="remove">移除</button>
      <button type="button" class="btn small primary" data-lc="close">关闭</button>
    </div>`;
  document.body.append(box);
  const view = box.querySelector('.lc-view'), img = box.querySelector('img');

  function display(url, alt, mode) {   // mode: card 长卡 / portrait 还没有长卡 / view 只看图
    img.src = url;
    img.alt = alt;
    box.querySelector('[data-lc="label"]').textContent = mode === 'card' ? '更换长卡' : '上传长卡';
    box.querySelector('[data-lc="label"]').parentElement.hidden = mode === 'view';
    box.querySelector('[data-lc="remove"]').hidden = mode !== 'card';
    view.classList.remove('zoom');
    if (!box.open) box.showModal();
    box.querySelector('[data-lc="close"]').focus();
  }

  async function openLongCard() {
    const cur = current();
    if (!cur) return;
    const card = longCardOf(cur.ch, cur.outfit);
    let url = card ? card.path || await resolvePortraitUrl({ portraitAssetId: card.id }) : '';
    const isCard = !!url;
    if (!url) url = await resolvePortraitUrl(cur.outfit);   // 还没有长卡，就把立绘放大看
    if (!url) return charToast('这个套装还没有图，点「上传长卡」放一张');
    display(url, `${cur.ch.name} · ${cur.outfit.name}`, isCard ? 'card' : 'portrait');
  }

  async function saveLongCard(file) {
    const cur = current();
    if (!cur || !file) return;
    if (!file.type.startsWith('image/')) return charToast('请选一张图片');
    const key = `pic:full_${cur.ch.id}_${cur.outfit.id}`;
    try { await DB.put('assets', key, { name: file.name, blob: file }); } catch { return charToast('没存上，可能是空间不够'); }
    if (_charImgUrls.has(key)) { URL.revokeObjectURL(_charImgUrls.get(key)); _charImgUrls.delete(key); }
    cur.outfit.longCard = key;
    cur.outfit.updatedAt = cur.ch.updatedAt = charNow();
    charSaveAll();
    renderCharacters();
    charToast('长卡已保存，点立绘就能展开');
    openLongCard();
  }

  async function removeLongCard() {
    const cur = current();
    if (!cur || !confirm(`移除「${cur.outfit.name}」的长卡吗？立绘不受影响。`)) return;
    const key = cur.outfit.longCard;
    cur.outfit.longCard = 'none';
    cur.outfit.updatedAt = cur.ch.updatedAt = charNow();
    charSaveAll();
    if (key.startsWith('pic:')) {
      if (_charImgUrls.has(key)) { URL.revokeObjectURL(_charImgUrls.get(key)); _charImgUrls.delete(key); }
      await DB.del('assets', key).catch(() => {});
    }
    box.close();
    renderCharacters();
    charToast('已移除长卡');
  }

  box.addEventListener('close', () => { target = null; });
  document.addEventListener('click', e => {
    if (e.target.closest('#char-active-portrait, [data-lc="open"]')) openLongCard();
  });
  document.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.id === 'char-active-portrait') { e.preventDefault(); openLongCard(); }
  });
  document.addEventListener('change', e => {
    if (e.target.dataset?.lc !== 'file') return;
    const file = e.target.files[0];
    e.target.value = '';   // 同一张图可以再选一次
    saveLongCard(file);
  });
  box.addEventListener('click', e => {
    const act = e.target.closest('[data-lc]')?.dataset.lc;
    if (act === 'remove') return removeLongCard();
    if (act === 'close' || e.target === box || e.target === view) return box.close();
    if (e.target === img) {   // 点图放大到原尺寸，点哪儿看哪儿
      const r = img.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
      if (view.classList.toggle('zoom')) {
        view.scrollLeft = fx * img.offsetWidth - view.clientWidth / 2;
        view.scrollTop = fy * img.offsetHeight - view.clientHeight / 2;
      }
    }
  });
  img.addEventListener('error', () => { if (box.open) { box.close(); charToast('长卡图片打不开，可以重新上传一张'); } });
  return {
    open: (ch, outfit) => { target = { ch, outfit }; return openLongCard(); },
    save: (ch, outfit, file) => { target = { ch, outfit }; return saveLongCard(file); },
    show: (url, alt) => url && display(url, alt, 'view'),
  };
})();

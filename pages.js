'use strict';

/* =========================================================
 * 书页背景：随皮肤、自带的（assets/pages/）、自己上传的（本机 IndexedDB，键名 bg:xxx）。
 * 传过的都留在列表里；哪张不想看到都能移除，自带的可以一键恢复。
 * 每张图各记各的浓淡、亮度、位置和是否平铺（settings.pageTune）。
 * veil 是遮罩浓度：纹理本来就淡，用小值；庭院这类画面要压得深些。
 * ========================================================= */
const PAGES = [
  { id: 'none', name: '素纸' },      // 等于不要背景，始终保留
  { id: 'skin', name: '随皮肤' },
  { id: 'fiber', name: '棉纸', src: 'assets/pages/fiber.webp', tile: true, veil: 30 },
  { id: 'gold', name: '洒金', src: 'assets/pages/gold.webp', veil: 10 },
  { id: 'wave', name: '青海波', src: 'assets/pages/wave.webp', tile: true, veil: 78 },
  { id: 'bamboo', name: '竹影', src: 'assets/pages/bamboo.webp', x: 'right', veil: 20 },
  { id: 'shade', name: '藤影', src: 'assets/pages/shade.webp', veil: 30 },
  { id: 'moongate', name: '月洞门', src: 'assets/pages/moongate.webp', veil: 75 },
  { id: 'spring', name: '春庭', src: 'assets/pages/spring.webp', veil: 70 },
];
/** 皮肤自己的书页；没列出的用棉纸 */
const SKIN_PAGES = {
  moss: 'bamboo', jinluan: 'gold', night: 'fiber',
  y2kpink: { src: 'assets/skins/y2kpink/ui/gingham.png', tile: true, veil: 78 },
  'lace-cream': { src: 'assets/skins/lace-cream/ui/damask.webp', tile: true, veil: 80 },
};
const PAGE_TUNE = { veil: 70, bright: 100, pageY: 50, bgTile: false };   // 上传的图默认这样铺
const isMyPage = id => /^bg:[\w-]+$/.test(id ?? '');

let myPages = [];   // 上传过的 [{id, name, url, thumb}]，后两项是 object URL

const shownPages = () => PAGES.filter(p => !state.settings.pagesGone.includes(p.id));

/** 当前该铺哪张；选过的已不在，就随皮肤，皮肤那张也移除了就用素纸 */
function currentPage() {
  const s = state.settings, mine = myPages.find(p => p.id === s.bgPick);
  if (mine) return { id: mine.id, src: mine.url, tile: s.bgTile, veil: s.veil };
  const page = shownPages().find(p => p.id === (s.bgPick || 'skin')) ?? shownPages().find(p => p.id === 'skin') ?? PAGES[0];
  if (page.id === 'skin') {
    const own = SKIN_PAGES[s.theme] ?? 'fiber';
    return { ...(own.src ? own : PAGES.find(p => p.id === own)), id: 'skin' };
  }
  return page.src ? { ...page, tile: s.bgTile, veil: s.veil } : page;
}

function renderPage() {
  const s = state.settings, page = currentPage(), inside = s.spread || s.bgScope === 'page';
  const image = page.src ? `url("${page.src}")` : '';
  const root = document.documentElement.style;
  $('#page-img').style.backgroundImage = inside ? image : '';
  root.setProperty('--page-image', inside && image ? image : 'none');
  root.setProperty('--tone', s.bright < 100 ? `rgb(0 0 0 / ${1 - s.bright / 100})` : `rgb(255 255 255 / ${(s.bright - 100) / 140})`);
  $('#bg-img').style.backgroundImage = inside ? '' : image;
  root.setProperty('--veil', (page.veil ?? 0) / 100);
  root.setProperty('--page-x', page.x ?? 'center');
  document.body.classList.toggle('has-page', Boolean(image) && inside);
  document.body.classList.toggle('has-bg', Boolean(image) && !inside);
  document.body.classList.toggle('page-tile', Boolean(image) && Boolean(page.tile));

  // 用不上的滑杆先收起来
  const tunable = Boolean(image) && page.id !== 'skin';
  const show = (id, on) => { $(id).closest('label').hidden = !on; };
  for (const id of ['#set-veil', '#set-bright', '#set-bgTile']) show(id, tunable);
  show('#set-pageY', tunable && !page.tile);
  show('#set-bgScope', Boolean(image) && !s.spread);
  show('#set-card', Boolean(image) && !inside);
  $('#btn-pages-back').hidden = !s.pagesGone.length;
  $('#btn-pages-back').textContent = `找回移除的 ${s.pagesGone.length} 张`;
  document.querySelectorAll('.page-pick[data-page]').forEach(b => b.setAttribute('aria-pressed', b.dataset.page === page.id));
}

function renderPicks() {
  const cell = (p, look) => {
    const box = el('div', 'page-cell'), b = button(look.name ?? '', () => pickPage(p.id), 'page-pick');
    b.dataset.page = p.id;
    b.title = p.name;
    b.setAttribute('aria-label', p.name);
    if (look.src) b.style.backgroundImage = `url("${look.src}")`;
    if (look.tile) b.style.backgroundSize = '90px';
    box.append(b);
    if (p.id !== 'none') {
      const x = button('×', () => removePage(p), 'page-x');
      x.title = `移除「${p.name}」`;
      x.setAttribute('aria-label', x.title);
      box.append(x);
    }
    return box;
  };
  const add = button('＋ 上传', () => $('#bg-input').click(), 'page-pick add');
  add.title = '可以一次选几张，传过的都会留在这里';
  $('#page-picks').replaceChildren(
    ...shownPages().map(p => cell(p, p)), ...myPages.map(p => cell(p, { src: p.thumb })), add);
  renderPage();
}

/** 换图时把这张图上次调好的浓淡、位置一并带上 */
function pickPage(id) {
  const page = PAGES.find(p => p.id === id), s = state.settings;
  const base = page?.src ? { ...PAGE_TUNE, veil: page.veil, bgTile: Boolean(page.tile) } : isMyPage(id) ? PAGE_TUNE : {};
  changeSettings({ bgPick: id, ...base, ...s.pageTune[id] });
}

/** 拖动滑杆后，记在这张图名下 */
function keepTune(patch) {
  const s = state.settings;
  if ('bgPick' in patch || !Object.keys(PAGE_TUNE).some(k => k in patch)) return;
  s.pageTune[currentPage().id] = Object.fromEntries(Object.keys(PAGE_TUNE).map(k => [k, s[k]]));
}

async function removePage(page) {
  const s = state.settings, used = currentPage().id === page.id, before = s.bgPick;
  if (isMyPage(page.id)) {
    const record = await DB.get('assets', page.id), at = myPages.findIndex(p => p.id === page.id);
    await DB.del('assets', page.id);
    const [gone] = myPages.splice(at, 1);
    toast(`已移除「${page.name}」`, ['撤销', async () => {
      await DB.put('assets', page.id, record);
      myPages.splice(at, 0, gone);
      renderPicks();
      if (used) pickPage(before);
    }]);
  } else {
    s.pagesGone.push(page.id);
    toast(`已移除「${page.name}」`, ['撤销', () => {
      s.pagesGone = s.pagesGone.filter(id => id !== page.id);
      renderPicks();
      if (used) pickPage(before || page.id);
      else save();
    }]);
  }
  renderPicks();
  if (used) pickPage(shownPages().some(p => p.id === 'skin') ? 'skin' : 'none');
  else save();
}

const toWebp = (canvas, quality) => new Promise((resolve, reject) =>
  canvas.toBlob(b => (b ? resolve(b) : reject(new Error('encode'))), 'image/webp', quality));

/** 画到指定大小的画布上；crop 为真时居中裁满 */
function drawTo(image, width, height, crop) {
  const canvas = el('canvas'), g = canvas.getContext('2d');
  Object.assign(canvas, { width, height });
  g.imageSmoothingQuality = 'high';
  const k = crop ? Math.max(width / image.width, height / image.height) : width / image.width;
  g.drawImage(image, (width - image.width * k) / 2, (height - image.height * k) / 2, image.width * k, image.height * k);
  return canvas;
}

/** 特别大的图缩到最长边 2880；小样另存一张，列表里不必解码原图 */
async function pageRecord(file) {
  const image = await createImageBitmap(file);   // 顺便确认是浏览器能解码的图片
  const k = Math.min(1, 2880 / Math.max(image.width, image.height));
  const blob = k < 1 || file.size > 4e6 ? await toWebp(drawTo(image, Math.round(image.width * k), Math.round(image.height * k)), .92) : file;
  return { name: file.name, blob, thumb: await toWebp(drawTo(image, 180, 130, true), .85) };
}

const holdPage = (id, r) => ({
  id, name: String(r.name ?? '').replace(/\.\w+$/, '') || '我的图片', url: URL.createObjectURL(r.blob), thumb: URL.createObjectURL(r.thumb ?? r.blob),
});

async function loadPages() {
  const s = state.settings;
  myPages = [];
  for (let id of (await DB.keys('assets')).filter(key => /^bg(:|$)/.test(key))) {
    let record = await DB.get('assets', id);
    if (id === 'bg' || !record.thumb) {   // 旧版只存一张，键名就叫 bg；存档里导入的没有小样
      try {
        record = { ...await pageRecord(new File([record.blob], record.name ?? '', { type: record.blob.type })), name: record.name };
      } catch (e) { continue; }
      if (id === 'bg') {
        id = `bg:${Date.now().toString(36)}`;
        if (!s.bgPick || s.bgPick === 'mine') s.bgPick = id;
        s.pageTune[id] = Object.fromEntries(Object.keys(PAGE_TUNE).map(k => [k, s[k]]));
      }
      await DB.put('assets', id, record);
      await DB.del('assets', 'bg');
    }
    myPages.push(holdPage(id, record));
  }
  renderPicks();
}

async function uploadPages(files) {
  const failed = [];
  let last = null;
  for (const [i, file] of files.entries()) {
    const id = `bg:${Date.now().toString(36)}${i}`;
    try {
      const record = await pageRecord(file);
      await DB.put('assets', id, record);
      myPages.push(holdPage(id, record));
      last = id;
    } catch (e) {
      failed.push(file.name);
    }
  }
  renderPicks();
  if (last) pickPage(last);
  toast(failed.length ? `没能载入：${failed.join('、')}` : '已铺在书页里，浓淡用下面的滑杆调，每张图各记各的');
}

function bindPages() {
  $('#bg-input').addEventListener('change', async e => {
    const files = [...e.target.files];
    e.target.value = '';
    if (files.length) await uploadPages(files);
  });
  $('#btn-pages-back').addEventListener('click', () => {
    state.settings.pagesGone = [];
    renderPicks();
    save();
  });
  $('#set-bgScope').addEventListener('input', e => changeSettings({ bgScope: e.target.value }));
}

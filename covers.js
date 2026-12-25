'use strict';

/* =========================================================
 * 名片背景：随皮肤 / 预设 / 本地上传。
 * 上传的图存 IndexedDB assets.cover；选择与位置存 profile.cover。
 * 预设图在 assets/covers/<id>.webp（1840 × 500）。
 * ========================================================= */
const COVERS = [
  { id: 'moon-geese', name: '月夜飞鸿' }, { id: 'crane-peaks', name: '青峰白鹤' },
  { id: 'lotus-koi', name: '荷塘金鲤' }, { id: 'spring-gate', name: '春山花影' },
  { id: 'plum-snow', name: '寒梅雪鸟' }, { id: 'ink-bamboo', name: '水墨竹舟' },
  { id: 'golden-hall', name: '金銮月夜' }, { id: 'hibiscus', name: '芙蓉旧绢' },
  { id: 'rose-tea', name: '玫瑰茶会' }, { id: 'rose-court', name: '蔷薇庭院' },
  { id: 'y2k-desk', name: '少女桌面' },
  { id: 'taisho-window', name: '竹窗剪影' }, { id: 'ink-sakura', name: '墨夜樱枝' },
  { id: 'goldfish-pond', name: '一池金鱼' }, { id: 'moon-phases', name: '月相古图' },
  // paper：透明底的图，换到别的皮肤时垫的纸色
  { id: 'red-thread', name: '飞鸟衔红线', paper: '#fafaf8' }, { id: 'bare-boughs', name: '枯枝诗稿', paper: '#f8f7f4' },
];
const COVER_MAX = 2400;      // 上传图的最长边
const COVER_SHARP = 1200;    // 低于这个宽度会提醒可能不清晰
let coverUrl = null;         // 用户上传图的 object URL

const normalizeCover = c => ({
  use: ['skin', 'none', 'own', ...COVERS.map(x => x.id)].includes(c?.use) ? c.use : 'skin',
  y: Number.isFinite(c?.y) ? Math.min(100, Math.max(0, c.y)) : 50,
});

/** 某个选项对应的图片地址；没有图时为 null */
function coverSrc(use) {
  if (use === 'own') return coverUrl;
  const id = use === 'skin' ? SKINS.find(s => s.id === state.settings.theme)?.cover : use;
  return COVERS.some(c => c.id === id) ? `assets/covers/${id}.webp` : null;
}

/** 透明底的预设图：自家皮肤里露出名片原来的纸，别处垫一张同色纸 */
function coverPaper(src) {
  const c = COVERS.find(c => src === `assets/covers/${c.id}.webp`);
  return c?.paper && SKINS.find(s => s.id === state.settings.theme)?.cover !== c.id ? c.paper : '';
}

function paintCover(node, src) {
  node.style.backgroundImage = src ? `url("${src}")` : '';
  node.style.backgroundPosition = `50% ${state.profile.cover.y}%`;
  node.style.backgroundColor = coverPaper(src);
}

function renderCover() {
  const src = coverSrc(state.profile.cover.use);
  $('#namecard').classList.toggle('has-cover', Boolean(src));
  $('#card-cover').hidden = !src;
  paintCover($('#card-cover'), src);
}

function showCover(record) {
  if (coverUrl) URL.revokeObjectURL(coverUrl);
  coverUrl = record ? URL.createObjectURL(record.blob) : null;
}

function useCover(patch) {
  Object.assign(state.profile.cover, patch);
  save();
  renderCover();
}

function renderCovers() {
  const { use, y } = state.profile.cover;
  const options = [{ id: 'skin', name: '随皮肤' }, ...COVERS, ...(coverUrl ? [{ id: 'own', name: '我的图片' }] : []), { id: 'none', name: '不用背景' }];
  $('#cover-list').replaceChildren(...options.map(o => {
    const b = button('', () => {
      useCover({ use: o.id, y: 50 });
      renderCovers();
      $(`#cover-list [data-cover="${o.id}"]`).focus();
    }, 'cover-pick');
    b.dataset.cover = o.id;
    b.setAttribute('aria-pressed', o.id === use);
    const thumb = el('i');
    const src = coverSrc(o.id);
    if (src) thumb.style.backgroundImage = `url("${src}")`;
    if (o.paper) thumb.style.backgroundColor = o.paper;
    b.append(thumb, el('span', '', o.name));
    return b;
  }));
  const src = coverSrc(use);
  $('#cover-view').hidden = $('#cover-y-row').hidden = !src;
  paintCover($('#cover-view'), src);
  $('#cover-y').value = y;
  $('#btn-cover-del').hidden = !coverUrl;
}

/** 等比缩到最长边 2400 以内，不放大 */
async function fitCover(file) {
  const image = await createImageBitmap(file);
  const k = Math.min(1, COVER_MAX / Math.max(image.width, image.height));
  const canvas = el('canvas');
  canvas.width = Math.round(image.width * k);
  canvas.height = Math.round(image.height * k);
  const g = canvas.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('encode'))), 'image/webp', .92));
  return { blob, width: image.width };
}

async function uploadCover(file) {
  let fit;
  try {
    fit = await fitCover(file);
    const record = { name: file.name, blob: fit.blob };
    await DB.put('assets', 'cover', record);
    showCover(record);
  } catch (e) {
    return toast('这张图片无法载入或保存');
  }
  useCover({ use: 'own', y: 50 });
  renderCovers();
  toast(fit.width < COVER_SHARP ? `已更换。原图宽 ${fit.width} 像素，换 ${COVER_SHARP} 以上会更清晰` : '名片背景已更换');
}

async function deleteCover() {
  try {
    await DB.del('assets', 'cover');
  } catch (e) {
    return toast('删除失败');
  }
  showCover(null);
  if (state.profile.cover.use === 'own') useCover({ use: 'skin', y: 50 });
  renderCovers();
  toast('已删除上传的背景');
}

function openCovers() {
  renderCovers();
  $('#covers').showModal();
}

function bindCovers() {
  $('#card-cover').addEventListener('click', openCovers);
  $('#btn-covers').addEventListener('click', openCovers);
  onFile('#cover-input', uploadCover);
  $('#btn-cover-del').addEventListener('click', deleteCover);
  $('#cover-y').addEventListener('input', e => {
    useCover({ y: Number(e.target.value) });
    paintCover($('#cover-view'), coverSrc(state.profile.cover.use));
  });
}

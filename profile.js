'use strict';

/* =========================================================
 * 书斋名片：头像 / 头像框 / 昵称 / 佩戴徽章 / 积累统计
 * 统计数值只涨不跌。
 * ========================================================= */
let avatarUrl = null;   // 用户上传头像的 object URL

function renderUserEntry() {
  const { nickname } = state.profile;
  $('#user-name').textContent = nickname;
  $('#user-entry').setAttribute('aria-label', `${nickname}的书斋名片`);
  paintPortrait($('#user-avatar'), wornFrame(), false);
}

const dayText = t => (t ? new Date(t).toLocaleDateString('zh-CN')
  : state.stats.focus ? '尚未记录' : '尚未开卷');   // 旧存档读过书但没记过日期

/** 过万用“万”，向下取整保证显示值不回落 */
const bigNumber = n => (n < 10000 ? String(n) : `${(Math.floor(n / 1000) / 10).toFixed(1)}万`);

function renderNameCard() {
  const { nickname, joinedAt, lastReadAt, pinnedBadges, cornerDecor } = state.profile;
  renderUserEntry();
  renderCover();
  paintPortrait($('#card-avatar'), wornFrame(), true);

  const input = $('#nickname');
  if (document.activeElement !== input) input.value = nickname;
  input.style.setProperty('--n', [...input.value].length || 4);

  $('#pinned-badges').replaceChildren(...BADGES.filter(b => pinnedBadges.includes(b.name)).map(b => {
    const node = art(badgeSvg(b.char ?? b.name[0]), b.imagePath);
    node.title = b.name;
    node.setAttribute('role', 'img');
    node.setAttribute('aria-label', `佩戴徽章：${b.name}`);
    return node;
  }));

  renderActiveTitle();

  $('#joined-at').textContent = dayText(joinedAt);
  $('#last-read').textContent = dayText(lastReadAt);
  $('#read-days').textContent = state.profile.readDays.length;
  $('#btn-avatar-reset').hidden = !avatarUrl;

  $('#t-chars').textContent = bigNumber(state.stats.erudition);
  $('#t-chars').title = `${state.stats.erudition} 字`;
  $('#t-scenes').textContent = state.sceneCount;
  $('#t-bloom').textContent = state.plants.filter(p => p.stage >= 3).length;
  $('#t-paras').textContent = state.stats.focus / 5 | 0;   // 每个新读段落专注 +5，移出书籍也不减

  $('#worn-frame').textContent = wornFrame().name;

  const decor = art(teacupSvg(), cornerDecor.imagePath);
  $('#corner-decor').replaceChildren(decor);
}

function togglePin(name) {
  const pinned = state.profile.pinnedBadges;
  const at = pinned.indexOf(name);
  if (at >= 0) pinned.splice(at, 1);
  else if (pinned.length >= MAX_PINNED) return toast('名片上最多佩戴四枚，先取下一枚');
  else pinned.push(name);
  save();
  renderNameCard();
  renderBadges();
  $(`#badges [data-badge="${name}"]`).focus();
}

function renderBadges() {
  $('#badges').replaceChildren(...BADGES.map(b => {
    const pinned = state.profile.pinnedBadges.includes(b.name);
    const open = state.earned.badges.includes(b.name);
    const [cur, max, unit] = b.prog ? b.prog(state) : [open ? 1 : 0, 1, ''];
    const shown = Math.min(cur, max);
    const pct = max > 0 ? Math.min(100, Math.round(shown / max * 100)) : 0;
    const node = button('', () => togglePin(b.name), `badge${open ? '' : ' locked'}`);
    node.dataset.badge = b.name;
    node.disabled = !open;
    node.title = !open
      ? `${b.desc || '尚未点亮'}（${shown} / ${max} ${unit}）`
      : pinned ? `${b.desc || b.name} · 点击从名片取下` : `${b.desc || b.name} · 点击佩戴到名片`;
    node.setAttribute('aria-pressed', pinned);
    node.append(art(badgeSvg(b.char ?? b.name[0]), b.imagePath), el('span', '', b.name));
    if (!open && b.prog) {
      const bar = el('span', 'badge-bar');
      const fill = el('i');
      fill.style.width = `${pct}%`;
      bar.append(fill);
      node.append(bar, el('small', 'badge-prog', `${shown}/${max}${unit}`));
    }
    return node;
  }));
}

/* ---------- 头像上传 ---------- */
function showAvatar(record) {
  if (avatarUrl) URL.revokeObjectURL(avatarUrl);
  avatarUrl = record ? URL.createObjectURL(record.blob) : null;
}

/** 居中裁成 512 见方再存，存档导出不至于过大 */
async function squareAvatar(file) {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = el('canvas');
  canvas.width = canvas.height = Math.min(side, 512);
  canvas.getContext('2d').drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side,
    0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('encode'))), 'image/webp', .92));
}

async function uploadAvatar(file) {
  let record;
  try {
    record = { name: file.name, blob: await squareAvatar(file) };
    await DB.put('assets', 'avatar', record);
  } catch (e) {
    return toast('这张图片无法载入或保存');
  }
  showAvatar(record);
  renderNameCard();
  toast('头像已更换');
}

async function resetAvatar() {
  try {
    await DB.del('assets', 'avatar');
  } catch (e) {
    return toast('恢复失败');
  }
  showAvatar(null);
  renderNameCard();
  toast('已恢复默认头像');
}

function bindProfile() {
  bindPendants();
  bindCovers();
  $('#active-title').addEventListener('click', openTitles);
  onFile('#avatar-input', uploadAvatar);
  $('#btn-avatar-reset').addEventListener('click', resetAvatar);
  const input = $('#nickname');
  input.addEventListener('input', () => {
    state.profile.nickname = input.value.trim() || DEFAULT_NICKNAME;
    input.style.setProperty('--n', [...input.value].length || 4);
    save();
    renderUserEntry();
  });
  input.addEventListener('blur', () => { input.value = state.profile.nickname; renderNameCard(); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) input.blur(); });
  $('#user-entry').addEventListener('click', () => {
    switchTab('garden');
    $('#namecard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

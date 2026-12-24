'use strict';

/* =========================================================
 * 挂件墙：头像框的展示、试看、佩戴与动效。
 * 图在 assets/frames/<id>.webp：方形透明底，头像圆心居中，
 * 画布边长 = 头像直径 × 2.32；<id>-anim.webp 是原画摆动的动图，
 * <id>-glow.webp 是会明灭的光。
 * ========================================================= */
const stillMotion = matchMedia('(prefers-reduced-motion: reduce)');
/** 摘下头像框后只剩头像 */
const NO_FRAME = { id: 'none', name: '只留头像', verse: '不戴挂件，清清爽爽', how: '', unlocked: () => true, svg: () => '' };

/** 把头像与框放进 slot；animated 只在名片大图和试看时打开 */
function paintPortrait(slot, frame, animated) {
  const face = art(avatarSvg(), avatarUrl ?? AVATAR.imagePath);
  face.classList.add('face');
  slot.closest('.portrait').classList.toggle('bare', frame === NO_FRAME);
  if (frame === NO_FRAME) {
    slot.closest('.portrait').classList.remove('rich');
    return slot.replaceChildren(face);
  }
  const moving = animated && state.settings.motion && !stillMotion.matches;
  const ring = art(frame.svg(), moving && frame.anim ? frame.anim : frame.imagePath);
  ring.classList.add('frame');
  const layers = [face, ring];
  if (moving && frame.glow) {
    const glow = new Image();
    glow.alt = '';
    glow.className = 'frame glow';
    glow.onerror = () => glow.remove();
    glow.src = frame.glow;
    layers.push(glow);
  }
  slot.closest('.portrait').classList.toggle('rich', Boolean(frame.rich));
  slot.replaceChildren(...layers);
}

const wornFrame = () => FRAMES.find(f => f.id === state.profile.activeFrame && state.earned.frames.includes(f.id)) ?? NO_FRAME;
const wallFrames = () => [NO_FRAME, ...FRAMES.filter(f => !state.profile.framesGone.includes(f.id))];

let viewedFrame = null;

function renderPendants() {
  const worn = wornFrame();
  const all = wallFrames(), view = all.find(f => f.id === viewedFrame) ?? worn;
  const open = view === NO_FRAME || state.earned.frames.includes(view.id);
  $('#pendant-name').textContent = view.name;
  $('#pendant-verse').textContent = view.verse ?? '';
  $('#pendant-how').textContent = view === NO_FRAME ? '' : open ? (view.how ? `已解锁 · ${view.how}` : '初始挂件') : `尚未解锁 · ${view.how}`;
  paintPortrait($('#pendant-view'), view, true);
  const wear = $('#btn-wear');
  wear.disabled = !open || view === worn;
  wear.textContent = view === NO_FRAME ? (view === worn ? '现在就是这样' : '摘下头像框') : view === worn ? '佩戴中' : open ? '佩戴' : '仅可试看';
  $('#btn-takeoff').hidden = worn === NO_FRAME || view === NO_FRAME;
  const gone = state.profile.framesGone.length;
  $('#btn-frames-back').hidden = !gone;
  $('#btn-frames-back').textContent = `找回移除的 ${gone} 个`;

  $('#pendant-list').replaceChildren(...all.map(f => {
    const has = f === NO_FRAME || state.earned.frames.includes(f.id);
    const b = button('', () => {
      viewedFrame = f.id;
      renderPendants();
      $(`#pendant-list [data-frame="${f.id}"]`).focus();
      $('#pendants').scrollTo({ top: 0, behavior: 'smooth' });
    }, `pendant${has ? '' : ' locked'}${f.rich ? ' big' : ''}`);
    b.dataset.frame = f.id;
    b.setAttribute('aria-pressed', f === view);
    b.setAttribute('aria-label', `${f.name}${f === worn ? '，佩戴中' : has ? '' : '，未解锁'}`);
    const thumb = f === NO_FRAME ? art(avatarSvg(), avatarUrl ?? AVATAR.imagePath) : art(f.svg(), f.imagePath);
    if (f === NO_FRAME) thumb.classList.add('bare-face');
    b.append(thumb, el('span', '', f.name), el('small', '', f === worn ? '佩戴中' : has ? '' : f.how));
    const cell = el('div', 'pendant-cell');
    cell.append(b);
    if (f !== NO_FRAME) {
      const x = button('×', () => dropFrame(f), 'page-x');
      x.title = `从挂件墙移除「${f.name}」`;
      x.setAttribute('aria-label', x.title);
      cell.append(x);
    }
    return cell;
  }));
}

function wearFrame(id) {
  state.profile.activeFrame = id;
  save();
  renderNameCard();
  renderPendants();
}

/** 不喜欢的从墙上移走；正戴着就一并摘下。解锁记录不动，随时能找回 */
function dropFrame(frame) {
  const p = state.profile, before = p.activeFrame;
  p.framesGone.push(frame.id);
  if (viewedFrame === frame.id) viewedFrame = null;
  wearFrame(before === frame.id ? 'none' : before);
  toast(`已移除「${frame.name}」`, ['撤销', () => {
    p.framesGone = p.framesGone.filter(id => id !== frame.id);
    wearFrame(before);
  }]);
}

function openPendants(id) {
  viewedFrame = typeof id === 'string' ? id : null;
  renderPendants();
  if (!$('#pendants').open) $('#pendants').showModal();
}

function bindPendants() {
  $('#btn-pendants').addEventListener('click', openPendants);
  // 等设置写入后再换动图或静图
  $('#set-motion').addEventListener('change', () => setTimeout(() => {
    renderNameCard();
    if ($('#pendants').open) renderPendants();
  }));
  $('#btn-wear').addEventListener('click', () => {
    wearFrame(viewedFrame ?? state.profile.activeFrame);
    toast(wornFrame() === NO_FRAME ? '已摘下，只留头像' : `已佩戴「${wornFrame().name}」`);
  });
  $('#btn-takeoff').addEventListener('click', () => {
    wearFrame('none');
    toast('已摘下，只留头像');
  });
  $('#btn-frames-back').addEventListener('click', () => {
    state.profile.framesGone = [];
    save();
    renderPendants();
  });
}

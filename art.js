'use strict';

/* =========================================================
 * 静态配置与占位图。
 * 把图片按 imagePath 放进 assets/ 即自动替换占位图；
 * 文件不存在时继续显示 SVG。
 * ========================================================= */
const stagePaths = id => [1, 2, 3, 4].map(n => ({ imagePath: `assets/plants/${id}/stage-${n}.png` }));

const SPECIES = {
  bamboo:   { name: '清心墨竹', price: 20, color: '#5f7a5a', pot: ['#7f98a3', '#5d7681'], need: [20, 40, 70],  stages: stagePaths('bamboo') },
  wisteria: { name: '长歌藤萝', price: 45, color: '#8a6fa8', pot: ['#d9cdb4', '#b7a88a'], need: [30, 60, 110], stages: stagePaths('wisteria') },
  camellia: { name: '暮色山茶', price: 70, color: '#b4544a', pot: ['#c07a55', '#9a5a3c'], need: [40, 90, 160], stages: stagePaths('camellia') },
  crabapple: { name: '一枕海棠', price: 45, color: '#dc7491', pot: ['#bdd2b6', '#719376'], need: [30, 60, 110], stages: stagePaths('crabapple') },
  lotus: { name: '映月碗莲', price: 70, color: '#ed97ac', pot: ['#617fa4', '#325881'], need: [40, 90, 160], stages: stagePaths('lotus') },
  plum: { name: '疏影白梅', price: 20, color: '#fff4db', pot: ['#9c7057', '#694731'], need: [20, 40, 70], stages: stagePaths('plum') },
};
const STAGE_NAMES = ['萌芽期', '生长期', '花苞期', '盛开期'];

/** 底部工具栏：每点一次最多消耗 dose 份资源，每份增加 gain 点成长 */
const TOOLS = [
  { key: 'love', tool: '修剪', res: '爱心', dose: 1, gain: 6,  how: '收藏名场面或写批注可得' },
  { key: 'sun',  tool: '晒阳', res: '阳光', dose: 1, gain: 4,  how: '每读满 200 字可得' },
  { key: 'dew',  tool: '喷壶', res: '雨露', dose: 5, gain: 1,  how: '每读完一段可得' },
  { key: 'food', tool: '化肥', res: '营养', dose: 1, gain: 10, how: '读完一章或在商店兑换可得' },
];
const FOOD_PRICE = 12;

/** 小图标：coin dew sun love food brush；画法随皮肤，见 skins.css 的 --icons */
function icon(key) {
  const i = el('i', `ic ${key}`);
  i.setAttribute('aria-hidden', 'true');
  return i;
}

const LEVELS = [
  { xp: 0,    name: '初入书斋', imagePath: 'assets/tree/level-1.png' },
  { xp: 100,  name: '窗下书生', imagePath: 'assets/tree/level-2.png' },
  { xp: 400,  name: '灯前雅士', imagePath: 'assets/tree/level-3.png' },
  { xp: 1200, name: '藏书主人', imagePath: 'assets/tree/level-4.png' },
  { xp: 3000, name: '林下先生', imagePath: 'assets/tree/level-5.png' },
];

const BADGES = [
  { name: '开卷', imagePath: 'assets/badges/first-page.png', test: s => s.stats.focus > 0, desc: '读完第一段', prog: s => [s.stats.focus / 5 | 0, 1, '段'] },
  { name: '万字', imagePath: 'assets/badges/ten-k.png',      test: s => s.stats.erudition >= 10000, desc: '累计阅读 10,000 字', prog: s => [s.stats.erudition, 10000, '字'] },
  { name: '拾珠', imagePath: 'assets/badges/collector.png',  test: s => s.sceneCount >= 1, desc: '收藏第一句名场面', prog: s => [s.sceneCount, 1, '句'] },
  { name: '初植', imagePath: 'assets/badges/gardener.png',   test: s => s.plants.length > 0, desc: '种下第一盆伴读植物', prog: s => [s.plants.length, 1, '盆'] },
  { name: '花开', imagePath: 'assets/badges/bloom.png',      test: s => s.plants.some(p => p.stage === 3), desc: '养开第一盆花', prog: s => [s.plants.filter(p => p.stage === 3).length, 1, '朵'] },
  { name: '满园', imagePath: 'assets/badges/full.png',       test: s => s.plants.filter(p => p.slot !== null).length >= 8, desc: '花架摆满 8 盆', prog: s => [s.plants.filter(p => p.slot !== null).length, 8, '盆'] },
  { name: '日拱一卒', char: '恒', imagePath: 'assets/badges/three-days.png',   test: s => s.profile.readDays.length >= 3, desc: '累计阅读 3 天', prog: s => [s.profile.readDays.length, 3, '天'] },
  { name: '拾珠成串', char: '串', imagePath: 'assets/badges/pearl-string.png', test: s => s.sceneCount >= 5, desc: '收藏 5 句名场面', prog: s => [s.sceneCount, 5, '句'] },
  { name: '开卷有终', char: '终', imagePath: 'assets/badges/finished.png',     test: s => Object.keys(s.finishedBooks).length >= 1, desc: '读完 1 本书', prog: s => [Object.keys(s.finishedBooks).length, 1, '本'] },
];

const AVATAR = { imagePath: 'assets/avatar/avatar.png', framePath: 'assets/avatar/frame.png' };
const MAX_PINNED = 4;
const DEFAULT_NICKNAME = '书斋主人';

/* ---------- 名片：头像、头像框、角落贴纸 ---------- */
const avatarSvg = () => svgWrap(`<rect width="100" height="100" fill="#eadfc4"/>
  <circle cx="73" cy="27" r="11" fill="#f8ecc4"/>
  <path d="M0 74 Q26 52 52 70 T100 62 V100 H0Z" fill="#a9b494"/>
  <circle cx="50" cy="43" r="17" fill="#6d5a47"/>
  <path d="M16 100 Q20 63 50 63 Q80 63 84 100Z" fill="#6d5a47"/>
  <path d="M42 66 L50 80 L58 66" fill="none" stroke="#eadfc4" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M42 27 Q50 17 58 27" fill="none" stroke="#a8483a" stroke-width="3" stroke-linecap="round"/>`);

/* 框画在 136×136 上，头像直径 100 居中（对应 inset: -18%） */
const frameRings = (outer, inner) => `<circle cx="68" cy="68" r="56" fill="none" stroke="${outer}" stroke-width="2.6"/>
  <circle cx="68" cy="68" r="51.5" fill="none" stroke="${inner}" stroke-width="1"/>`;
const corners = shape => [0, 90, 180, 270].map(a => `<g transform="rotate(${a} 68 68)">${shape}</g>`).join('');
const sprig = [[22, 92, 40], [17, 78, 80], [32, 106, 10], [46, 117, -15]].map(([x, y, r]) =>
  `<ellipse cx="${x}" cy="${y}" rx="8" ry="3.4" fill="#739266" transform="rotate(${r} ${x} ${y})"/>`).join('');
const blossom = (x, y, r) => [0, 72, 144, 216, 288].map(a =>
  `<circle cx="${x}" cy="${y - r}" r="${r}" fill="#c4665a" transform="rotate(${a} ${x} ${y})"/>`).join('')
  + `<circle cx="${x}" cy="${y}" r="${r * .7}" fill="#f1d58a"/>`;

const FRAMES = [
  { id: 'birdcage', name: '笼中蔷薇', verse: '满架蔷薇一院香', how: '', rich: true,
    imagePath: 'assets/frames/birdcage.svg', anim: 'assets/frames/birdcage-anim.svg',
    unlocked: () => true, svg: () => svgWrap(frameRings('#b9657a', '#e9c58c'), '', '0 0 136 136') },
  { id: 'bamboo', name: '竹影月窗', verse: '独坐幽篁里', how: '', rich: true,
    imagePath: 'assets/frames/bamboo.svg', anim: 'assets/frames/bamboo-anim.svg',
    unlocked: () => true, svg: () => svgWrap(frameRings('#5f9168', '#d9b25f'), '', '0 0 136 136') },
  { id: 'butterfly', name: '山茶引蝶', verse: '穿花蛱蝶深深见', how: '养开第一盆花', rich: true,
    imagePath: 'assets/frames/butterfly.svg', anim: 'assets/frames/butterfly-anim.svg',
    unlocked: s => s.plants.some(p => p.stage === 3), svg: () => svgWrap(frameRings('#c14f4a', '#7d9a62'), '', '0 0 136 136') },
  { id: 'hairpin', name: '金钗牡丹', verse: '云想衣裳花想容', how: '经验树升到三阶', rich: true,
    imagePath: 'assets/frames/hairpin.svg', anim: 'assets/frames/hairpin-anim.svg',
    unlocked: s => xpOf(s) >= LEVELS[2].xp, svg: () => svgWrap(frameRings('#b3382b', '#e2ae4a'), '', '0 0 136 136') },
  { id: 'phoenix2', name: '凤羽梧桐', verse: '凤凰鸣矣，于彼高冈', how: '读完 3 本书', rich: true,
    imagePath: 'assets/frames/phoenix2.svg', anim: 'assets/frames/phoenix2-anim.svg',
    unlocked: s => Object.keys(s.finishedBooks).length >= 3, svg: () => svgWrap(frameRings('#e8b04a', '#c0432e'), '', '0 0 136 136') },
  {
    id: 'plain', name: '素笺', how: '', imagePath: AVATAR.framePath, unlocked: () => true,
    svg: () => svgWrap(frameRings('#a98a58', '#a98a58')
      + corners('<path d="M68 6 L72 12 L68 18 L64 12Z" fill="#a8483a"/>'), '', '0 0 136 136'),
  },
  { id: 'window', name: '海棠花窗', how: '', imagePath: 'assets/scene/frame.png',
    unlocked: () => true, svg: () => svgWrap(frameRings('#755339', '#967556'), '', '0 0 136 136') },
  {
    id: 'bloom', name: '花枝', how: '养开第一盆花', imagePath: 'assets/avatar/frame-bloom.png',
    unlocked: s => s.plants.some(p => p.stage === 3),
    svg: () => svgWrap(frameRings('#8a6b4a', '#b99a66') + sprig
      + blossom(27, 102, 6) + blossom(18, 86, 3.6) + blossom(111, 33, 5), '', '0 0 136 136'),
  },
  {
    id: 'gilt', name: '金环', how: '经验树升到三阶', imagePath: 'assets/avatar/frame-gilt.png',
    unlocked: s => xpOf(s) >= LEVELS[2].xp,
    svg: () => svgWrap(frameRings('#b08a45', '#d9bd7c')
      + `<circle cx="68" cy="68" r="62" fill="none" stroke="#b08a45" stroke-width="3" stroke-linecap="round" stroke-dasharray=".1 9.74"/>`
      + corners('<path d="M68 1 Q71 9 79 12 Q71 15 68 23 Q65 15 57 12 Q65 9 68 1Z" fill="#c9a866" stroke="#7d5c2c" stroke-width="1"/>'),
    '', '0 0 136 136'),
  },
  { id: 'morning', name: '檐下朝颜', verse: '小檐日日燕飞来', how: '累计读 1 万字', rich: true,
    imagePath: 'assets/frames/morning.webp', anim: 'assets/frames/morning-anim.webp',
    unlocked: s => s.stats.erudition >= 1e4, svg: () => svgWrap(frameRings('#a99a88', '#b9aede'), '', '0 0 136 136') },
  { id: 'plum', name: '踏雪寻梅', verse: '一枝先破玉溪春', how: '累计阅读 3 天', rich: true,
    imagePath: 'assets/frames/plum.webp', anim: 'assets/frames/plum-anim.webp',
    unlocked: s => s.profile.readDays.length >= 3, svg: () => svgWrap(frameRings('#b8433b', '#8fb3b5'), '', '0 0 136 136') },
  { id: 'lantern', name: '灯火阑珊', verse: '那人却在灯火阑珊处', how: '累计读 3 万字', rich: true,
    imagePath: 'assets/frames/lantern.webp', anim: 'assets/frames/lantern-anim.webp',
    unlocked: s => s.stats.erudition >= 3e4, svg: () => svgWrap(frameRings('#a8322a', '#d9a441'), '', '0 0 136 136') },
  { id: 'moon', name: '月满西楼', verse: '云中谁寄锦书来', how: '累计收藏 10 张名场面', rich: true,
    imagePath: 'assets/frames/moon.webp', anim: 'assets/frames/moon-anim.webp',
    unlocked: s => s.sceneCount >= 10, svg: () => svgWrap(frameRings('#b08a45', '#4a4a92'), '', '0 0 136 136') },
  { id: 'lotus', name: '莲动渔舟', verse: '误入藕花深处', how: '三盆花同时盛开', rich: true,
    imagePath: 'assets/frames/lotus.webp', anim: 'assets/frames/lotus-anim.webp',
    unlocked: s => s.plants.filter(p => p.stage === 3).length >= 3, svg: () => svgWrap(frameRings('#d97f93', '#6fa58c'), '', '0 0 136 136') },
  { id: 'crane', name: '孤鸿照影', verse: '拣尽寒枝不肯栖', how: '读完 1 本书', rich: true,
    imagePath: 'assets/frames/crane.webp', anim: 'assets/frames/crane-anim.webp',
    unlocked: s => Object.keys(s.finishedBooks).length >= 1, svg: () => svgWrap(frameRings('#8b97a3', '#3f4fa0'), '', '0 0 136 136') },
  { id: 'raven', name: '夜鸦来信', verse: '寄往不存在的地址', how: '累计收藏 3 张名场面', rich: true,
    imagePath: 'assets/frames/raven.webp', anim: 'assets/frames/raven-anim.webp',
    unlocked: s => s.sceneCount >= 3, svg: () => svgWrap(frameRings('#1a1a20', '#1a54b8'), '', '0 0 136 136') },
  { id: 'specimen', name: '蝶骨标本', verse: '美丽的事物都被钉住', how: '累计读 10 万字', rich: true,
    imagePath: 'assets/frames/specimen.webp', anim: 'assets/frames/specimen-anim.webp',
    unlocked: s => s.stats.erudition >= 1e5, svg: () => svgWrap(frameRings('#1a1a20', '#1a54b8'), '', '0 0 136 136') },
  { id: 'phoenix', name: '凤栖梧桐', verse: '非梧桐不止', how: '读完 3 本书', rich: true,
    imagePath: 'assets/frames/phoenix.webp', glow: 'assets/frames/phoenix-glow.webp',
    unlocked: s => Object.keys(s.finishedBooks).length >= 3, svg: () => svgWrap(frameRings('#c0912f', '#a8322a'), '', '0 0 136 136') },
];

/** 经验 = 专注 + 洞察 + 每百字 1 点 */
const xpOf = s => s.stats.focus + s.stats.insight + Math.floor(s.stats.erudition / 100);

const teacupSvg = () => svgWrap(`<ellipse cx="46" cy="84" rx="34" ry="7" fill="#d8c49a" stroke="#8a6340" stroke-width="2.5"/>
  <path d="M68 50 Q86 48 83 62 Q80 72 64 70" fill="none" stroke="#8a6340" stroke-width="5" stroke-linecap="round"/>
  <path d="M20 45 H72 Q71 79 46 80 Q21 79 20 45Z" fill="#dfe8df" stroke="#5d7681" stroke-width="2.5" stroke-linejoin="round"/>
  <ellipse cx="46" cy="45" rx="26" ry="6" fill="#a9b86f" stroke="#5d7681" stroke-width="2.5"/>
  <path d="M38 32 q-6 -7 0 -13 q6 -6 1 -12 M55 33 q-5 -6 0 -11 q4 -5 1 -9" fill="none" stroke="#b59a6a" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M34 60 q12 9 24 0" fill="none" stroke="#7f98a3" stroke-width="2" stroke-linecap="round"/>`);

const CARD_IMAGE = 'assets/cards/default.png';
const STUMP_IMAGE = 'assets/scene/table.png';

const svgWrap = (inner, attrs = '', box = '0 0 100 100') => `<svg viewBox="${box}" ${attrs}>${inner}</svg>`;

/* ---------- 盆栽 ---------- */
function potSvg([light, dark]) {
  return `<ellipse cx="50" cy="117" rx="27" ry="3.5" fill="#000" opacity=".22"/>
    <path d="M27 88 H73 L66 114 Q65 117 61 117 H39 Q35 117 34 114Z" fill="${light}"/>
    <path d="M58 88 H73 L66 114 Q65 117 61 117 H56Z" fill="${dark}" opacity=".7"/>
    <rect x="23" y="82" width="54" height="9" rx="3" fill="${light}"/>
    <rect x="23" y="88" width="54" height="3" rx="1.5" fill="${dark}"/>
    <ellipse cx="50" cy="83" rx="23" ry="3" fill="#5b4432"/>`;
}

function foliageSvg(id, stage) {
  const c = SPECIES[id].color;
  const stem = (d, w = 2.5, color = '#6d8560') =>
    `<path d="${d}" stroke="${color}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
  const leaf = (x, y, r, rx = 9, fill = '#7d9a6c') =>
    `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${rx * .38}" fill="${fill}" transform="rotate(${r} ${x} ${y})"/>`;

  if (stage === 0) return stem('M50 83 Q49 76 50 70') + leaf(44, 69, 25, 7) + leaf(56, 67, -30, 7);

  if (id === 'bamboo') {
    const cane = (x, top) => stem(`M${x} 83 V${top}`, 3.5, c)
      + Array.from({ length: Math.floor((80 - top) / 14) }, (_, i) =>
        stem(`M${x - 3} ${70 - i * 14} h6`, 1.2, '#2f4a33')).join('');
    const tuft = (x, y) => leaf(x - 8, y, 30, 10) + leaf(x + 8, y - 1, -30, 10) + leaf(x + 1, y - 8, -75, 10, '#93ad7c');
    if (stage === 1) return cane(46, 46) + cane(56, 58) + tuft(46, 48) + tuft(56, 60);
    const body = cane(40, 36) + cane(51, 16) + cane(61, 44) + tuft(40, 40) + tuft(51, 22) + tuft(61, 48) + tuft(51, 46);
    if (stage === 2) return body + `<path d="M28 83 q4 -16 8 0Z" fill="#a98d5f"/>`;
    return body + tuft(40, 60) + tuft(62, 30) + tuft(30, 30)
      + `<path d="M27 83 q5 -24 10 0Z M65 83 q4 -17 8 0Z" fill="#a98d5f"/>`;
  }

  if (stage === 1) return stem('M50 83 Q44 66 52 52') + leaf(40, 70, 20) + leaf(58, 64, -30) + leaf(46, 54, 45) + leaf(57, 50, -40);

  const branches = id === 'wisteria'
    ? stem('M50 83 Q40 60 52 44 Q60 30 48 22', 3.5, '#8a6b4a') + stem('M50 40 Q30 26 20 40') + stem('M52 36 Q70 18 82 36')
    : stem('M50 83 Q46 62 52 32', 3.5, '#8a6b4a') + stem('M49 66 Q34 60 28 46') + stem('M50 56 Q66 50 72 36');
  const leaves = id === 'wisteria'
    ? [[30, 30, 20], [42, 24, -20], [56, 22, 30], [68, 25, -25], [50, 50, 40], [44, 66, 15]]
    : [[34, 58, 30], [27, 44, -40], [64, 58, -30], [72, 34, 45], [44, 40, 40], [61, 30, -40], [52, 26, -80], [46, 68, 15]];
  const foliage = branches + leaves.map(([x, y, r]) => leaf(x, y, r, 9, '#6f8f5f')).join('');

  if (id === 'wisteria') {
    const hang = (x, y, n, size) => Array.from({ length: n }, (_, i) =>
      `<circle cx="${x + (i % 2 ? 2 : -2) * (1 - i / n)}" cy="${y + i * size * 1.3}" r="${size * (1 - i / (n * 1.6))}" fill="${i % 2 ? '#a98fc4' : c}"/>`).join('');
    return stage === 2
      ? foliage + hang(22, 42, 3, 2.6) + hang(80, 38, 3, 2.6) + hang(63, 30, 3, 2.6)
      : foliage + hang(21, 40, 8, 4) + hang(34, 33, 6, 3.6) + hang(81, 36, 8, 4) + hang(66, 30, 7, 3.6) + hang(50, 27, 5, 3.4);
  }
  const spots = [[52, 28], [28, 45], [73, 35], [45, 52]];
  if (stage === 2) {
    return foliage + spots.map(([x, y]) =>
      `<ellipse cx="${x}" cy="${y}" rx="4" ry="5.5" fill="${c}"/><path d="M${x - 4} ${y + 2} q4 7 8 0Z" fill="#5c7d4d"/>`).join('');
  }
  return foliage + [...spots, [62, 60]].map(([x, y]) =>
    [0, 72, 144, 216, 288].map(a =>
      `<circle cx="${x}" cy="${y - 5}" r="5" fill="${c}" transform="rotate(${a} ${x} ${y})"/>`).join('')
    + `<circle cx="${x}" cy="${y}" r="3.5" fill="#f1d58a"/>`).join('');
}

const plantSvg = (id, stage) =>
  svgWrap(potSvg(SPECIES[id].pot) + foliageSvg(id, stage), 'preserveAspectRatio="xMidYMax meet"', '0 0 100 120');

const emptyPotSvg = () =>
  svgWrap(potSvg(['#b9a78a', '#998667']), 'preserveAspectRatio="xMidYMax meet"', '0 0 100 120');

/* ---------- 场景 ---------- */
function stumpSvg() {
  return svgWrap(`<ellipse cx="100" cy="82" rx="92" ry="9" fill="#000" opacity=".2"/>
    <path d="M28 24 Q30 60 12 82 Q34 74 44 84 Q62 76 82 86 Q104 76 124 85 Q146 76 160 84 Q170 74 190 82 Q170 60 172 24Z" fill="#7a5536"/>
    <path d="M48 36 q4 22 -6 40 M78 40 q-2 24 3 40 M122 40 q3 22 -2 40 M150 36 q-3 20 8 40" stroke="#5c3e27" stroke-width="3" fill="none" stroke-linecap="round"/>
    <ellipse cx="100" cy="24" rx="72" ry="18" fill="#d9b88a" stroke="#8a6340" stroke-width="4"/>
    <ellipse cx="96" cy="24" rx="50" ry="12" fill="none" stroke="#b58e62" stroke-width="2"/>
    <ellipse cx="94" cy="24" rx="30" ry="7" fill="none" stroke="#b58e62" stroke-width="2"/>
    <ellipse cx="92" cy="24" rx="11" ry="3" fill="#b58e62"/>`, '', '0 0 200 94');
}

function vineSvg() {
  const spots = Array.from({ length: 26 }, (_, i) => {
    const x = i * 32 + 10, y = 20 + Math.sin(i * 1.3) * 12;
    const leaf = `<ellipse cx="${x}" cy="${y + 8}" rx="11" ry="5" fill="${i % 3 ? '#7f9d63' : '#9cb377'}" transform="rotate(${i % 2 ? 35 : -35} ${x} ${y + 8})"/>`;
    const flower = i % 4 === 1
      ? `<circle cx="${x + 8}" cy="${y + 2}" r="5" fill="#e8b4ae"/><circle cx="${x + 8}" cy="${y + 2}" r="1.8" fill="#f6e3a1"/>` : '';
    return leaf + flower;
  }).join('');
  return svgWrap(`<path d="M0 22 Q100 -4 200 22 T400 22 T600 22 T820 16" stroke="#8a6b4a" stroke-width="4" fill="none"/>${spots}`,
    'preserveAspectRatio="xMidYMin slice"', '0 0 820 56');
}

const TOOL_ICONS = {
  love: svgWrap(`<g stroke="#8f4a42" stroke-width="7" fill="none" stroke-linecap="round">
    <path d="M30 18 L62 64 M70 18 L38 64"/><circle cx="30" cy="76" r="12"/><circle cx="70" cy="76" r="12"/></g>
    <circle cx="50" cy="47" r="4" fill="#f6e3a1"/>`),
  sun: svgWrap(`<circle cx="50" cy="50" r="20" fill="#e9a93a"/>
    <path d="M50 8v12M50 80v12M8 50h12M80 50h12M20 20l9 9M71 71l9 9M80 20l-9 9M29 71l-9 9" stroke="#e9a93a" stroke-width="7" stroke-linecap="round"/>`),
  dew: svgWrap(`<path d="M28 40 H66 V78 Q66 84 60 84 H34 Q28 84 28 78Z" fill="#5f8ba0"/>
    <path d="M34 40 Q47 14 60 40" stroke="#41687b" stroke-width="6" fill="none"/>
    <path d="M64 60 L84 40" stroke="#5f8ba0" stroke-width="8"/><path d="M76 32 L94 46" stroke="#41687b" stroke-width="7" stroke-linecap="round"/>
    <circle cx="90" cy="60" r="3.5" fill="#7fb6d0"/><circle cx="84" cy="72" r="3.5" fill="#7fb6d0"/>`),
  food: svgWrap(`<path d="M30 30 Q50 40 70 30 L80 82 Q50 94 20 82Z" fill="#b08b5c"/>
    <path d="M30 30 Q34 18 40 22 Q50 14 60 22 Q68 18 70 30 Q50 40 30 30Z" fill="#8e6d43"/>
    <path d="M50 74 V56" stroke="#3f6b3a" stroke-width="5" stroke-linecap="round"/>
    <ellipse cx="41" cy="54" rx="11" ry="6" fill="#6f9a55" transform="rotate(28 41 54)"/>
    <ellipse cx="59" cy="52" rx="11" ry="6" fill="#6f9a55" transform="rotate(-28 59 52)"/>`),
};

/** 六边形徽章：双线描边 + 浮雕字 */
function badgeSvg(char) {
  const text = (dy, fill) =>
    `<text x="50" y="${62 + dy}" text-anchor="middle" font-size="34" font-weight="bold" fill="${fill}">${char}</text>`;
  return svgWrap(`<path d="M50 4 90 27v46L50 96 10 73V27Z" fill="url(#g-badge)" stroke="#7d5c2c" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M50 13 82 31.5v37L50 87 18 68.5v-37Z" fill="none" stroke="#fff1c8" stroke-width="1.4" opacity=".85"/>
    <path d="M50 16 79.5 33v34L50 84 20.5 67V33Z" fill="none" stroke="#7d5c2c" stroke-width=".9" opacity=".7"/>
    <path d="M13 72V29L50 7.5" fill="none" stroke="#fff8e0" stroke-width="2" stroke-linecap="round" opacity=".75"/>
    <path d="M87 29v43L50 92.5" fill="none" stroke="#5e431d" stroke-width="2" stroke-linecap="round" opacity=".5"/>
    ${text(1.5, '#fff1c8')}${text(0, '#4a3316')}`);
}

function treeSvg(level) {
  const [cx, cy, r] = [[50, 62, 9], [50, 54, 16], [50, 48, 22], [50, 44, 27], [50, 42, 31]][level];
  const clump = (x, y, size) =>
    `<circle cx="${x}" cy="${y}" r="${size}" fill="url(#g-leaf)" stroke="#3f5a3d" stroke-width=".7" stroke-opacity=".55"/>`;
  const branches = level
    ? `<path d="M50 ${cy + 14} L${50 - r * .55} ${cy + 2} M50 ${cy + 8} L${50 + r * .55} ${cy - 3}" stroke="#7a5a3c" stroke-width="2.5" stroke-linecap="round"/>` : '';
  const dots = [[-.45, -.35], [.2, -.55], [.55, .05], [-.15, .1]].slice(0, level)
    .map(([x, y]) => `<circle cx="${cx + x * r}" cy="${cy + y * r}" r="1.6" fill="#f0d9a0"/>`).join('');
  const grow = [1.7, 1.45, 1.25, 1.12, 1.02][level];   // 小树放大些，圆框里不空
  return svgWrap(`<circle cx="50" cy="50" r="48" fill="#cbb47e" fill-opacity=".14" stroke="#b99a66" stroke-width="1.2" stroke-opacity=".7"/>
    <circle cx="50" cy="50" r="44.5" fill="none" stroke="#b99a66" stroke-width=".6" opacity=".7"/>
    <path d="M13 81 Q50 70 87 81 Q73 97 50 97 Q27 97 13 81Z" fill="#a58a66" opacity=".35"/>
    <ellipse cx="50" cy="88" rx="27" ry="4.5" fill="#000" opacity=".14"/>
    <path d="M28 88 Q50 79 72 88Z" fill="#a58a66"/>
    <g transform="translate(50 86) scale(${grow}) translate(-50 -86)">
    <path d="M47 ${cy} H53 L54.5 80 Q57 85 62 86 H38 Q43 85 45.5 80Z" fill="url(#g-trunk)"/>
    ${clump(cx - r * .55, cy + r * .22, r * .6)}${clump(cx + r * .55, cy + r * .16, r * .57)}
    ${clump(cx, cy - r * .22, r * .8)}${clump(cx - r * .1, cy + r * .2, r * .55)}
    ${branches}${dots}</g>`);
}



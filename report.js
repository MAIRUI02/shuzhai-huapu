'use strict';

/* =========================================================
 * 阅读战报：本地 canvas 绘制竖版长图。
 * 只画文字、形状和用户上传的头像 blob（file:// 下画 assets 图片会污染画布）。
 * ========================================================= */
const REPORT_FONT = '"Noto Serif SC", "Noto Serif CJK SC", "Songti SC", "STZhongsong", "SimSun", serif';
let reportCanvas = null;

/** 逐字折行；超出行数以省略号收尾 */
function wrapText(g, text, width, maxLines) {
  const lines = [''];
  for (const ch of text.replace(/\s+/g, ' ').trim()) {
    const i = lines.length - 1;
    if (g.measureText(lines[i] + ch).width <= width) lines[i] += ch;
    else if (lines.length < maxLines) lines.push(ch);
    else { lines[i] = `${lines[i].slice(0, -1)}…`; break; }
  }
  return lines;
}

async function drawReport(book) {
  const W = 750, H = 1334;
  const canvas = el('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  const text = (str, y, size, color = '#3b332a', x = W / 2, weight = '') => {
    g.font = `${weight} ${size}px ${REPORT_FONT}`;
    g.fillStyle = color;
    g.fillText(str, x, y);
  };
  const rule = y => {
    g.strokeStyle = '#b99a66';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(90, y); g.lineTo(W / 2 - 22, y);
    g.moveTo(W / 2 + 22, y); g.lineTo(W - 90, y);
    g.stroke();
    g.save();
    g.translate(W / 2, y);
    g.rotate(Math.PI / 4);
    g.strokeStyle = '#a8483a';
    g.strokeRect(-6, -6, 12, 12);
    g.restore();
  };

  g.fillStyle = '#f4ecdc';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#a98a58';
  g.lineWidth = 3;
  g.strokeRect(30, 30, W - 60, H - 60);
  g.lineWidth = 1;
  g.strokeRect(42, 42, W - 84, H - 84);
  g.textAlign = 'center';

  text('阅 读 战 报', 130, 52);
  text(new Date().toLocaleDateString('zh-CN'), 176, 24, '#6f6251');
  rule(214);

  const cy = 320, r = 68;
  const record = await DB.get('assets', 'avatar').catch(() => null);
  g.save();
  g.beginPath();
  g.arc(W / 2, cy, r, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = '#eadfc4';
  g.fillRect(W / 2 - r, cy - r, r * 2, r * 2);
  if (record) g.drawImage(await createImageBitmap(record.blob), W / 2 - r, cy - r, r * 2, r * 2);
  else {
    g.textBaseline = 'middle';
    text([...state.profile.nickname][0], cy + 4, 62, '#6d5a47');
  }
  g.restore();
  g.beginPath();
  g.arc(W / 2, cy, r + 9, 0, Math.PI * 2);
  g.strokeStyle = '#a98a58';
  g.lineWidth = 3;
  g.stroke();
  text(state.profile.nickname, 452, 38);

  const stats = [
    ['累计阅读天数', state.profile.readDays.length],
    ['累计阅读字数', state.stats.erudition.toLocaleString('zh-CN')],
    ['收藏名场面', state.sceneCount],
    ['盛开盆栽', state.plants.filter(p => p.stage >= 3).length],
  ];
  stats.forEach(([label, value], i) => {
    const x = i % 2 ? 525 : 225, y = 500 + (i >> 1) * 140;
    g.fillStyle = '#fbf6ea';
    g.fillRect(x - 135, y, 270, 118);
    g.strokeStyle = '#ddd0b8';
    g.lineWidth = 2;
    g.strokeRect(x - 135, y, 270, 118);
    text(String(value), y + 62, 46, '#3b332a', x);
    text(label, y + 98, 22, '#6f6251', x);
  });

  const current = book ?? activeBook();
  const plant = current && (findPlant(current.plantId) ?? stumpPlant());
  g.font = `28px ${REPORT_FONT}`;
  const title = current ? wrapText(g, `${current.finishedAt ? '已阅毕' : '正在读'}《${current.title}》`, 580, 1)[0] : '书架静候新卷';
  text(title, 828, 28);
  if (plant) text(`${SPECIES[plant.species].name} · ${STAGE_NAMES[plant.stage]} 相伴`, 870, 23, '#58734f');
  rule(912);

  const pool = state.cards.filter(c => c.bookId === current?.id);
  const source = pool.length ? pool : state.cards;
  const card = source[Math.random() * source.length | 0];
  text('摘 句', 962, 24, '#a8483a');
  g.font = `27px ${REPORT_FONT}`;
  const lines = wrapText(g, card ? card.text : '读到心动处，便收下一则。', 560, 5);
  lines.forEach((line, i) => text(line, 1016 + i * 46, 27));
  if (card) {
    g.font = `22px ${REPORT_FONT}`;
    text(wrapText(g, `——《${card.bookTitle}》`, 560, 1)[0], 1026 + lines.length * 46, 22, '#6f6251');
  }

  g.save();
  g.translate(630, 1236);
  g.rotate(-.12);
  g.strokeStyle = '#a8483a';
  g.lineWidth = 4;
  g.strokeRect(-46, -46, 92, 92);
  g.textBaseline = 'middle';
  text('书斋', -18, 30, '#a8483a', 0, 'bold');
  text('花圃', 20, 30, '#a8483a', 0, 'bold');
  g.restore();
  return canvas;
}

async function openReport(book) {
  try {
    reportCanvas = await drawReport(book);
    $('#report-image').src = reportCanvas.toDataURL('image/png');
  } catch (e) {
    return toast('战报绘制失败');
  }
  if (!$('#report').open) $('#report').showModal();
}

function bindReport() {
  $('#btn-report').addEventListener('click', () => openReport());
  $('#btn-report-save').addEventListener('click', () => reportCanvas.toBlob(blob =>
    downloadBlob(blob, `阅读战报-${new Date().toLocaleDateString('sv')}.png`), 'image/png'));
}

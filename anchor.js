'use strict';

/* =========================================================
 * 从证据池整理核心外貌锚点（本地识别，不联网）
 * 证据里常混着别人的外貌，所以先列出来让人勾选，再填入。
 * ========================================================= */
const AN_COLORS = [
  [/蓝灰|灰蓝/, '蓝灰', 'grey-blue'], [/翠绿|碧绿|墨绿|祖母绿|绿/, '绿', 'green'], [/琥珀/, '琥珀', 'amber'],
  [/深棕|深褐|棕褐|深栗|巧克力/, '深棕', 'dark brown'], [/浅棕|浅褐/, '浅棕', 'light brown'], [/棕红|红棕|赤褐|姜红|姜黄/, '红棕', 'auburn'],
  [/棕|褐|栗/, '棕', 'brown'], [/漆黑|乌黑|墨黑|黑/, '黑', 'black'], [/铂金|淡金|浅金/, '淡金', 'platinum blonde'], [/金/, '金', 'golden'],
  [/银/, '银', 'silver'], [/雪白|纯白|白/, '白', 'white'], [/猩红|绯红|赤|红/, '红', 'red'], [/湛蓝|浅蓝|蔚蓝|蓝/, '蓝', 'blue'], [/紫/, '紫', 'purple'], [/灰/, '灰', 'grey'],
];
const AN_HAIR = '头发|发丝|发梢|发尾|长发|短发|卷发|直发|碎发|秀发|马尾|刘海|鬓发|发(?![现生出誓怒抖愣呆烧觉展布])';
const AN_EYE = '眼睛|眼眸|眼瞳|瞳孔|瞳仁|眸子|眼珠|瞳|眸|眼(?![光神镜前下里中圈帘泪看睑])';
// [类别, 是否只取一个, 匹配, 中文, 标签]
const AN_TRAITS = [
  ['发长', 1, /(及|过|齐)腰(的)?(长)?发|长发及腰/, '及腰长发', 'very long hair'], ['发长', 1, /及肩|齐肩/, '及肩发', 'shoulder-length hair'],
  ['发长', 1, /长发|长长的(头)?发/, '长发', 'long hair'], ['发长', 1, /短发|短短的(头)?发/, '短发', 'short hair'],
  ['发型', 0, /微卷|大波浪/, '微卷发', 'wavy hair'], ['发型', 0, /卷发|卷曲|鬈/, '卷发', 'curly hair'], ['发型', 0, /直发/, '直发', 'straight hair'],
  ['发型', 0, /(头发|发丝|短发|长发)[^，。]{0,6}(凌乱|蓬乱|乱)|乱糟糟|蓬乱/, '头发凌乱', 'messy hair'], ['发型', 0, /马尾/, '马尾', 'ponytail'],
  ['发型', 0, /麻花辫|辫子/, '辫子', 'braid'], ['发型', 0, /刘海/, '刘海', 'bangs'],
  ['眼形', 0, /眼(梢|尾|角)[^，。]{0,4}(翘|挑|扬)/, '眼梢微翘', 'upturned eyes'], ['眼形', 0, /圆(圆的|溜溜的)?(杏)?眼/, '圆眼睛', 'round eyes'],
  ['眼形', 0, /睫毛[^，。]{0,3}(长|浓密)|长(长的)?睫毛/, '长睫毛', 'long eyelashes'],
  ['肤色', 1, /苍白|没有血色|毫无血色/, '皮肤苍白', 'pale skin'], ['肤色', 1, /白皙|雪白的(皮肤|肌肤)/, '皮肤白皙', 'fair skin'],
  ['肤色', 1, /小麦色/, '小麦肤色', 'tan'], ['肤色', 1, /黝黑|深色皮肤/, '深肤色', 'dark skin'],
  ['身形', 1, /娇小|矮小|小个子|个子(很)?小/, '娇小', 'petite'], ['身形', 1, /高挑|高大|个子(很)?高/, '高挑', 'tall'],
  ['体态', 1, /瘦削|瘦弱|细瘦|纤瘦|纤细|单薄/, '清瘦', 'slender'],
  ['特征', 0, /雀斑/, '雀斑', 'freckles'], ['特征', 0, /酒窝|梨涡/, '酒窝', 'dimples'], ['特征', 0, /泪痣/, '泪痣', 'mole under eye'],
  ['特征', 0, /虎牙/, '虎牙', 'fang'], ['特征', 0, /(戴|扶|推)[^，。]{0,4}眼镜|眼镜(后|片)/, '戴眼镜', 'glasses'], ['特征', 0, /伤疤|疤痕/, '伤疤', 'scar'],
];
// 常见人名：用来分辨这句写的是不是别人
const AN_NAMES = ['斯内普', '哈利', '赫敏', '罗恩', '马尔福', '德拉科', '邓布利多', '麦格', '波特', '里德尔', '海格', '纳威', '卢平', '小天狼星', '金妮', '卢娜', '塞德里克'];

/** 在一个分句里，给每个“头发/眼睛”找离得最近的颜色 */
function anColors(clause, part) {
  const out = [], re = new RegExp(part, 'g'), other = new RegExp(part === AN_HAIR ? AN_EYE : AN_HAIR);
  let m;
  while ((m = re.exec(clause))) {
    const before = clause.slice(Math.max(0, m.index - 8), m.index + (m[0].length > 1 ? 1 : 0));
    const after = clause.slice(m.index + m[0].length, m.index + m[0].length + 8);
    const pick = (text, last) => {
      let best = null;
      for (const c of AN_COLORS) {
        const g = new RegExp(c[0].source, 'g'); let h;
        while ((h = g.exec(text))) {
          const gap = last ? text.length - h.index - h[0].length : h.index;
          const between = last ? text.slice(h.index + h[0].length) : text.slice(0, h.index);
          if (other.test(between) || /和|与|、/.test(between)) continue;
          if (!best || gap < best.gap || (gap === best.gap && h[0].length > best.len)) best = { c, gap, len: h[0].length };
        }
      }
      return best;
    };
    // “黑发”“金发”这种写法颜色就贴在前面
    const hit = pick(before, true) || pick(after, false);
    if (hit) out.push(hit.c);
  }
  return out;
}

function anOwner(clause, ch, others, female, prev) {
  const mine = [ch.name, shortName(ch), ...ch.aliases].filter(s => s && s.length >= 2);
  if (mine.some(n => clause.includes(n))) return 'self';
  if (others.some(n => clause.includes(n)) || /名叫|[一-龥]{1,4}·[一-龥]{1,4}/.test(clause)) return 'other';
  if (female ? /她/.test(clause) : /(?<!其)他(?!们)/.test(clause)) return 'self';
  if (female ? /(?<!其)他(?!们)/.test(clause) : /她/.test(clause)) return 'other';
  return prev;
}

function anGuessFemale(ch) {
  const t = ch.evidence.map(e => e.text).join('');
  return (t.match(/她/g) || []).length >= (t.match(/他/g) || []).length;
}

function anExtract(ch, female) {
  const mine = [ch.name, shortName(ch), ...ch.aliases];
  const others = [...new Set([...state.characters.filter(c => c.id !== ch.id).flatMap(c => [shortName(c), ...c.aliases]), ...AN_NAMES])]
    .filter(n => n && n.length >= 2 && !mine.some(m => m.includes(n) || n.includes(m)));
  const found = new Map();
  const add = (group, single, zh, tag, mineHit, src) => {
    const f = found.get(tag) || { group, single, zh, tag, self: 0, all: 0, src };
    f.all++; if (mineHit) { if (!f.self) f.src = src; f.self++; }
    found.set(tag, f);
  };
  for (const ev of ch.evidence.filter(e => e.selected && e.kind === 'appearance')) {
    for (const sentence of ev.text.split(/[。！？!?…\n]+/)) {
      let owner = '';
      for (const clause of sentence.split(/[，,；;：:]+/)) {
        if (!clause.trim()) continue;
        owner = anOwner(clause, ch, others, female, owner);
        const self = owner === 'self';
        for (const c of anColors(clause, AN_HAIR)) add('发色', 1, c[1] + '发', (c[2] === 'golden' ? 'blonde' : c[2]) + ' hair', self, sentence);
        for (const c of anColors(clause, AN_EYE)) add('瞳色', 1, c[1] + '色眼睛', c[2] + ' eyes', self, sentence);
        for (const [group, single, re, zh, tag] of AN_TRAITS) if (re.test(clause)) add(group, single, zh, tag, self, sentence);
      }
    }
  }
  // 能确定是 TA 的才默认勾上；单选的类别只勾出现最多的那个
  const list = [...found.values()], top = {};
  for (const f of list) if (f.single && f.self && (!top[f.group] || f.self > top[f.group].self)) top[f.group] = f;
  for (const f of list) f.on = f.self > 0 && (!f.single || top[f.group] === f);
  const order = ['发色', '发长', '发型', '瞳色', '眼形', '肤色', '身形', '体态', '特征'];
  return list.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || b.self - a.self);
}

let anFemale = null;
const anCur = () => state.characters.find(c => c.id === selectedCharId);

function anRender(box) {
  const ch = anCur(); if (!ch) return;
  const female = anFemale ?? anGuessFemale(ch);
  const list = anExtract(ch, female);
  const groups = [...new Set(list.map(f => f.group))];
  box.innerHTML = `
    <div class="anchor-bar">
      <label>性别 <select data-an="sex"><option value="f"${female ? ' selected' : ''}>女</option><option value="m"${female ? '' : ' selected'}>男</option></select></label>
      <span class="muted">默认只勾能确定是「${charEsc(shortName(ch))}」的；鼠标停在词上可看原句。</span>
    </div>
    ${groups.map(g => `<div class="anchor-row"><b>${g}</b><div>${list.filter(f => f.group === g).map(f => `
      <label class="anchor-chip${f.self ? '' : ' unsure'}" title="${charEsc(f.src.trim())}">
        <input type="checkbox" data-an-tag="${f.tag}" data-an-zh="${f.zh}"${f.on ? ' checked' : ''}>${f.zh}<small>${f.self ? `×${f.self}` : '可能是别人'}</small>
      </label>`).join('')}</div></div>`).join('') || '<p class="muted">勾选的外貌证据里没认出可整理的词，可以先多加几条外貌描写。</p>'}
    <div class="anchor-bar">
      ${list.length ? '<button type="button" class="btn small primary" data-an="fill">填入锚点</button>' : ''}
      <button type="button" class="btn small ghost" data-an="close">收起</button>
    </div>`;
}

function anFill(box) {
  const ch = anCur(); if (!ch) return;
  const picked = [...box.querySelectorAll('[data-an-tag]:checked')];
  if (!picked.length) return charToast('还没有勾选任何一项');
  const core = ch.appearanceCore;
  if ((core.summary.trim() || core.lockedTags.trim()) && !confirm('锚点里已经有内容，要用这次勾选的结果替换吗？')) return;
  const outfit = ch.wardrobe.find(w => w.id === ch.activeOutfitId) || ch.wardrobe[0];
  const wasAuto = outfit.promptFinal === buildNovelAIPrompt(ch, outfit);
  const female = anFemale ?? anGuessFemale(ch);
  core.summary = picked.map(x => x.dataset.anZh).join('、');
  core.lockedTags = [female ? '1girl' : '1boy', ...picked.map(x => x.dataset.anTag)].join(', ');
  if (wasAuto) outfit.promptFinal = '';   // 自动拼的提示词跟着更新；手改过的不动
  ch.updatedAt = charNow();
  charSaveAll();
  renderCharacters();
  charToast('已填入核心外貌锚点');
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-an]'); if (!t || t.tagName === 'SELECT') return;
  const box = document.getElementById('anchor-box'); if (!box) return;
  if (t.dataset.an === 'open') { anFemale = null; anRender(box); box.hidden = false; }
  if (t.dataset.an === 'close') box.hidden = true;
  if (t.dataset.an === 'fill') anFill(box);
});
document.addEventListener('change', e => {
  if (e.target.dataset?.an !== 'sex') return;
  anFemale = e.target.value === 'f';
  anRender(document.getElementById('anchor-box'));
});

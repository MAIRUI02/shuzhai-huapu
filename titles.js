'use strict';

/* =========================================================
 * 称号：读书、收藏、养花的通用称号；每本书按题材与进度给五个；
 * 角色卡相处久了也有称号。得到的不会收回。
 * 题材只在本机统计关键词，不联网，猜错可手动改；连上 AI 后可以让它照这本书另起一组。
 * 底图在 assets/titles/：tier-1…4.webp（青蓝紫金），带 b 的给书籍称号。
 * ========================================================= */
const TIERS = ['青', '蓝', '紫', '金'];

const chaptersDone = s => s.books.reduce((n, b) => n + b.doneChapters.length, 0);
const inBloom = s => s.plants.filter(p => p.stage === 3);

/** group：read 读书 / keep 收藏与花；now 取当前累计，满 goal 即得 */
const GENERAL_TITLES = [
  { id: 'g-sea',      group: 'read', name: '初临书海',       tier: 0, goal: 1,    unit: '章', how: '读完第一章',         now: chaptersDone },
  { id: 'g-daily',    group: 'read', name: '今日份沉迷',     tier: 0, goal: 5000, unit: '字', how: '一天读满 5000 字',   now: s => s.today.chars },
  { id: 'g-lamp',     group: 'read', name: '灯下不眠人',     tier: 0, goal: 3e4,  unit: '字', how: '累计读 3 万字',      now: s => s.stats.erudition },
  { id: 'g-week',     group: 'read', name: '七日谈',         tier: 0, goal: 7,    unit: '天', how: '累计阅读 7 天',      now: s => s.profile.readDays.length },
  { id: 'g-lines',    group: 'read', name: '一目十行',       tier: 1, goal: 1e5,  unit: '字', how: '累计读 10 万字',     now: s => s.stats.erudition },
  { id: 'g-chapters', group: 'read', name: '章章不落',       tier: 1, goal: 30,   unit: '章', how: '累计读完 30 章',     now: chaptersDone },
  { id: 'g-days',     group: 'read', name: '岁月不敢催我',   tier: 1, goal: 30,   unit: '天', how: '累计阅读 30 天',     now: s => s.profile.readDays.length },
  { id: 'g-half',     group: 'read', name: '书山是我开',     tier: 1, goal: 3e5,  unit: '字', how: '累计读 30 万字',     now: s => s.stats.erudition },
  { id: 'g-finish',   group: 'read', name: '结局由我见证',   tier: 1, goal: 1,    unit: '本', how: '读完 1 本书',        now: s => Object.keys(s.finishedBooks).length },
  { id: 'g-binge',    group: 'read', name: '手不释卷',       tier: 2, goal: 3e4,  unit: '字', how: '一天读满 3 万字',    now: s => s.today.chars },
  { id: 'g-million',  group: 'read', name: '万卷敌国',       tier: 2, goal: 1e6,  unit: '字', how: '累计读 100 万字',    now: s => s.stats.erudition },
  { id: 'g-hundred',  group: 'read', name: '百日筑基',       tier: 2, goal: 100,  unit: '天', how: '累计阅读 100 天',    now: s => s.profile.readDays.length },
  { id: 'g-rivers',   group: 'read', name: '笔下山河尽归我', tier: 3, goal: 5,    unit: '本', how: '读完 5 本书',        now: s => Object.keys(s.finishedBooks).length },
  { id: 'g-gods',     group: 'read', name: '诸天神佛皆避我', tier: 3, goal: 3e6,  unit: '字', how: '累计读 300 万字',    now: s => s.stats.erudition },

  { id: 'g-first',    group: 'keep', name: '一见倾心',       tier: 0, goal: 1,    unit: '张', how: '收藏第一张名场面',   now: s => s.sceneCount },
  { id: 'g-seed',     group: 'keep', name: '拈花一笑',       tier: 0, goal: 1,    unit: '盆', how: '第一盆花盛开',       now: s => inBloom(s).length },
  { id: 'g-stars',    group: 'keep', name: '摘星拾句',       tier: 1, goal: 20,   unit: '张', how: '累计收藏 20 张名场面', now: s => s.sceneCount },
  { id: 'g-notes',    group: 'keep', name: '朱批御笔',       tier: 1, goal: 10,   unit: '条', how: '写过 10 条批注',     now: s => s.cards.filter(c => c.noteRewarded).length },
  { id: 'g-cast',     group: 'keep', name: '识人无数',       tier: 1, goal: 5,    unit: '张', how: '收下 5 张角色卡',    now: s => s.characters.length },
  { id: 'g-portrait', group: 'keep', name: '画中有人',       tier: 1, goal: 1,    unit: '张', how: '给角色换上第一张立绘', now: s => s.characters.reduce((n, c) => n + c.pics.length, 0) },
  { id: 'g-museum',   group: 'keep', name: '心动博物馆馆长', tier: 2, goal: 60,   unit: '张', how: '累计收藏 60 张名场面', now: s => s.sceneCount },
  { id: 'g-flowers',  group: 'keep', name: '百花俯首',       tier: 2, goal: 8,    unit: '盆', how: '八个花位全部盛开',   now: s => inBloom(s).filter(p => p.slot !== null).length },
  { id: 'g-species',  group: 'keep', name: '花神本神',       tier: 3, goal: Object.keys(SPECIES).length, unit: '种', how: '每种花都养到盛开', now: s => new Set(inBloom(s).map(p => p.species)).size },
  { id: 'g-history',  group: 'keep', name: '青史留名',       tier: 3, goal: 23,   unit: '个', how: '集齐其余通用称号',   now: s => s.earned.titles.filter(t => t.id !== 'g-history' && GENERAL_TITLES.some(g => g.id === t.id)).length },
];

/** 每本书五步；id 沿用旧存档里的编号，新增的往后排 */
const BOOK_STEPS = [
  { id: 3, at: 0,  how: '读完第一章', tier: 0 },
  { id: 0, at: .1, how: '读到 10%',   tier: 0 },
  { id: 4, at: .3, how: '读到 30%',   tier: 1 },
  { id: 1, at: .5, how: '读到 50%',   tier: 2 },
  { id: 2, at: 1,  how: '读完全书',   tier: 3 },
];

/** 与角色相处（读到有 TA 的段落）久了得到的 */
const BOND_TITLES = [
  { id: 'b1', at: 40,  tier: 1, name: n => `${n}的同路人` },
  { id: 'b2', at: 120, tier: 2, name: n => `${n}头号知己` },
  { id: 'b3', at: 300, tier: 3, name: n => `独得${n}偏爱` },
];

/** sets：同题材的第二本书换一组名字，避免重复 */
const GENRES = {
  hp:      { name: 'HP 同人', title: /(^|[^a-z])hp([^a-z]|$)|哈利|霍格沃/i,
             keys: ['霍格沃', '魔杖', '斯莱特林', '格兰芬多', '拉文克劳', '邓布利多', '伏地魔', '魁地奇', '麻瓜', '巫师'],
             sets: [['猫头鹰送错的人', '分院帽的难题', '魔药课幸存者', '禁林夜行者', '最强黑巫师'],
                    ['对角巷新面孔', '九又四分之三号来客', '夜游从未被抓', '有求必应屋之主', '死神也要退让']] },
  palace:  { name: '宫斗', keys: ['娘娘', '嫔妃', '贵妃', '皇后', '宫女', '本宫', '臣妾', '侍寝', '冷宫', '贵人'],
             sets: [['秀女名册第一行', '初入宫闱', '御花园偶遇专家', '六宫侧目', '凤临天下'],
                    ['提灯过宫墙', '深宫执灯人', '冷宫也能开花', '宠冠六宫', '这后位我坐定了']] },
  power:   { name: '权谋', keys: ['朝堂', '太子', '王爷', '奏折', '丞相', '尚书', '藩王', '谋士', '兵权', '世子', '朝臣'],
             sets: [['寒门递帖人', '局外执棋', '座上第一谋士', '翻云覆雨', '一言定江山'],
                    ['茶楼听风者', '袖里藏锋', '奏折都要经我手', '满朝皆我棋子', '天子亦须问我']] },
  xianxia: { name: '仙侠', keys: ['修士', '灵气', '筑基', '金丹', '元婴', '飞升', '灵石', '宗门', '剑修', '渡劫', '仙尊'],
             sets: [['山门扫雪人', '问道青云', '筑基如喝水', '一剑霜寒', '万仙来朝'],
                    ['灵根测不出来', '天道漏网之鱼', '秘境常客', '雷劫见我绕行', '我即天道']] },
  wuxia:   { name: '武侠', keys: ['江湖', '武林', '掌门', '内力', '轻功', '少侠', '镖局', '剑法', '帮主', '侠客'],
             sets: [['客栈靠窗的位子', '初出茅庐', '踏雪无痕', '名动江湖', '天下第一'],
                    ['一壶酒一匹马', '提刀入江湖', '夜行八百里', '百家兵器让三分', '此后江湖随我姓']] },
  western: { name: '西幻', keys: ['魔法', '骑士', '巨龙', '精灵', '法师', '圣殿', '公爵', '教廷', '魔王', '矮人'],
             sets: [['酒馆里接下委托', '边境见习者', '与龙讨价还价', '屠龙候选人', '诸神黄昏之主'],
                    ['推开橡木门的人', '吟游诗人的主角', '圣剑自己跟来了', '王冠觊觎者', '魔王见我称臣']] },
  doom:    { name: '末世', keys: ['丧尸', '末世', '异能', '变异', '晶核', '幸存者', '尸潮', '感染者', '物资'],
             sets: [['囤货先行者', '废土拾荒者', '安全区话事人', '尸潮逆行者', '末日君王'],
                    ['背包里有罐头', '最后的守夜人', '异能觉醒中', '丧尸见我掉头', '末日因我而止']] },
  loop:    { name: '无限流', keys: ['副本', '玩家', '通关', '主神', 'NPC', '积分', '新手关', '系统提示', '队友'],
             sets: [['签到成功', '新人玩家', '隐藏线索收集者', '通关狂徒', '副本终结者'],
                    ['误触开始键', '规则阅读者', '队友都叫我大佬', 'Boss 的噩梦', '主神请我喝茶']] },
  crime:   { name: '悬疑', keys: ['凶手', '尸体', '案发', '嫌疑人', '法医', '警方', '死者', '刑警', '凶器', '作案'],
             sets: [['推门看见第一现场', '疑心初起', '线索墙的主人', '识破谎言者', '真相猎手'],
                    ['雨夜接到电话', '第一目击者', '不在场证明粉碎机', '凶手已经慌了', '世间再无悬案']] },
  space:   { name: '星际', keys: ['机甲', '星舰', '虫族', '联邦', '星系', '精神力', '光脑', '舰队', '星际', '跃迁'],
             sets: [['舱门外的第一步', '星海偷渡客', '机甲认我为主', '舰队之刃', '银河主宰'],
                    ['校准星图的人', '边缘星来客', '跃迁从不晕船', '虫族闻风丧胆', '群星为我让路']] },
  love:    { name: '现代言情', weight: .5, keys: ['总裁', '微信', '助理', '恋爱', '前男友', '热搜', '分手', '约会', '告白', '男朋友'],
             sets: [['初见记得很清楚', '心动预警', '糖分严重超标', '人间清醒', '偏爱本爱'],
                    ['拿错了剧本', '嘴硬第一名', '民政局门口等你们', '全场最佳嗑学家', '月老亲传弟子']] },
  other:   { name: '其他', keys: [],
             sets: [['翻开第一页的人', '误入此间', '沉浸无法自拔', '执卷问天', '此书已被我封神'],
                    ['随手一翻', '翻书如翻命', '再看最后一章', '众生皆在我页间', '写书人也要敬我三分']] },
};

const bookKey = b => b.hash ?? b.id;

/** 均匀抽样约 30 万字，按每万字出现次数打分；至少命中 3 个不同的词才认 */
function detectGenre(title, list) {
  const total = list.reduce((n, p) => n + p.length, 0);
  const step = Math.max(1, Math.ceil(total / 3e5));
  const text = list.filter((_, i) => i % step === 0).join('\n');
  const unit = Math.max(1, text.length / 1e4);
  let best = 'other', top = 0;
  for (const [id, g] of Object.entries(GENRES)) {
    if (g.title?.test(title)) return id;
    const hits = g.keys.map(k => (text.split(k).length - 1) / unit).filter(Boolean);
    const score = hits.reduce((n, h) => n + Math.min(h, 6), 0) * hits.length * (g.weight ?? 1);
    if (hits.length >= 3 && score > top) { best = id; top = score; }
  }
  return best;
}

/** 这本书用哪一组名字：得过的沿用；没得过的按书架次序，避开同题材别的书用掉的 */
function bookSet(state, book) {
  const all = GENRES[book.genre].sets.map((_, i) => i), key = bookKey(book);
  const earned = b => state.earned.titles.find(t => t.book === bookKey(b) && t.genre === b.genre);
  if (earned(book)) return earned(book).set;
  const used = state.earned.titles.filter(t => t.genre === book.genre && t.book !== key).map(t => t.set);
  const free = all.filter(i => !used.includes(i)), order = free.length ? free : all;
  const waiting = state.books.filter(b => b.genre === book.genre && !earned(b));
  return order[Math.max(0, waiting.indexOf(book)) % order.length];
}

/** k 是第几步（0–4） */
function bookTitleName(state, book, k) {
  const set = bookSet(state, book);
  return { set, name: book.titles?.[k] ?? GENRES[book.genre].sets[set][k] };
}

function bookRatio(state, b) {
  if (b.finishedAt || state.finishedBooks[bookKey(b)]) return 1;
  return Math.min(.999, b.read.reduce((n, [x, y]) => n + y - x + 1, 0) / Math.max(1, b.total));
}

/** 达成而未得的称号，写入存档并返回 */
function grantTitles(state) {
  const got = [], has = new Set(state.earned.titles.map(t => t.id));
  const add = t => { state.earned.titles.push(t); has.add(t.id); got.push(t); };
  for (const b of state.books) {
    if (!b.genre || !b.total) continue;
    const key = bookKey(b), ratio = bookRatio(state, b);
    BOOK_STEPS.forEach((step, k) => {
      const id = `${key}:${step.id}`;
      if (has.has(id) || (step.at ? ratio < step.at : !b.doneChapters.length)) return;
      add({ id, tier: step.tier, step: step.id, book: key, genre: b.genre, from: b.title, ...bookTitleName(state, b, k) });
    });
  }
  for (const c of state.characters) {
    for (const t of BOND_TITLES) {
      const id = `${c.id}:${t.id}`;
      if (!has.has(id) && c.bond >= t.at) add({ id, tier: t.tier, name: t.name(shortName(c)), char: c.id, from: c.bookTitle });
    }
  }
  for (const t of GENERAL_TITLES) {
    if (!has.has(t.id) && t.now(state) >= t.goal) add({ id: t.id, name: t.name, tier: t.tier });
  }
  return got;
}

function cleanTitles(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).filter(t => {
    const ok = t && typeof t.id === 'string' && typeof t.name === 'string' && TIERS[t.tier] && !seen.has(t.id);
    if (ok) seen.add(t.id);
    return ok;
  });
}

/* ---------- 界面 ---------- */
function titleTag(t) {
  const node = el('span', `title-tag tier-${t.tier + 1}`);
  node.style.setProperty('--n', [...t.name].length);
  node.append(el('b', '', t.name));
  return node;
}

function renderActiveTitle() {
  const t = state.earned.titles.find(x => x.id === state.profile.activeTitle);
  const b = $('#active-title');
  b.replaceChildren(t ? titleTag(t) : `佩戴称号（已得 ${state.earned.titles.length}）`);
  b.classList.toggle('empty', !t);
  b.setAttribute('aria-label', t ? `当前称号：${t.name}，点击更换` : '佩戴称号');
}

function wearTitle(id) {
  state.profile.activeTitle = state.profile.activeTitle === id ? null : id;
  save();
  renderActiveTitle();
  if ($('#titles').open) {
    renderTitles();
    $(`#title-list [data-title="${CSS.escape(id)}"]`)?.focus();
  }
}

/** 全部称号，得到与未得的一视同仁：{id, group, tier, name, how, ratio, left} */
function allTitles() {
  const have = new Map(state.earned.titles.map(t => [t.id, t]));
  const short = (n, unit) => (unit === '字' ? bigNumber(n) : String(n));
  const out = [];
  for (const b of state.books) {
    if (!b.genre) continue;
    const ratio = bookRatio(state, b);
    BOOK_STEPS.forEach((step, k) => {
      const id = `${bookKey(b)}:${step.id}`, done = have.get(id);
      out.push({ id, group: 'book', key: bookKey(b), book: true, tier: step.tier, name: done?.name ?? bookTitleName(state, b, k).name, how: step.how, got: done,
        ratio: step.at ? ratio / step.at : 0, left: step.at ? `已读 ${Math.floor(ratio * 1000) / 10}%` : '' });
    });
  }
  for (const c of state.characters) {
    for (const t of BOND_TITLES) {
      const id = `${c.id}:${t.id}`;
      out.push({ id, group: 'char', key: c.id, char: c.id, tier: t.tier, name: have.get(id)?.name ?? t.name(shortName(c)), how: `读到有 TA 的 ${t.at} 段`, got: have.get(id),
        ratio: c.bond / t.at, left: `${c.bond} / ${t.at} 段` });
    }
  }
  for (const t of GENERAL_TITLES) {
    const now = Math.min(t.now(state), t.goal);
    out.push({ ...t, how: t.how, got: have.get(t.id), ratio: now / t.goal, left: `${short(now, t.unit)} / ${short(t.goal, t.unit)} ${t.unit}` });
  }
  const known = new Set(out.map(t => t.id));
  return [...out, ...state.earned.titles.filter(t => !known.has(t.id)).map(t => ({ ...t, group: 'old', how: t.from ? `《${t.from}》` : '', got: t, ratio: 1, left: '' }))];
}

function meter(ratio) {
  const bar = el('span', 'bar'), fill = el('i');
  fill.style.width = `${Math.min(1, ratio) * 100}%`;
  bar.append(fill);
  return bar;
}

function titleItem(t) {
  const worn = state.profile.activeTitle === t.id;
  const b = button('', () => wearTitle(t.id), `title-item${t.got ? '' : ' locked'}`);
  b.dataset.title = t.id;
  b.disabled = !t.got;
  b.setAttribute('aria-pressed', worn);
  b.append(titleTag(t), el('small', '', t.how));
  if (t.got) b.append(el('span', 'title-state', worn ? '佩戴中 · 点击取下' : '点击佩戴'));
  else b.append(meter(t.ratio), el('small', 'title-left', t.left));
  return b;
}

/** 换题材或换一组名字：得过的也一并改名 */
function renameTitles(book, patch) {
  Object.assign(book, patch);
  const own = state.earned.titles.filter(t => t.book === bookKey(book));
  for (const t of own) t.genre = book.genre;
  const set = bookSet(state, book);
  for (const t of own) Object.assign(t, { set, name: bookTitleName(state, book, BOOK_STEPS.findIndex(s => s.id === t.step)).name });
  save();
  renderTitles();
  renderActiveTitle();
}

const TITLE_TABS = [['book', '书籍'], ['read', '读书'], ['keep', '收藏与花'], ['char', '人物'], ['got', '已得']];
let titleTab = 'book';

function renderTitles() {
  const all = allTitles(), got = all.filter(t => t.got);
  const group = (name, items, ...tools) => {
    const s = el('section', 'title-group'), head = el('h4'), grid = el('div', 'title-grid');
    head.append(el('span', '', name), ...tools);
    grid.append(...items);
    if (name) s.append(head);
    s.append(grid);
    return s;
  };

  // 上半：正佩戴的这一幅，旁边写离得最近的一个
  const worn = got.find(t => t.id === state.profile.activeTitle);
  const next = all.filter(t => !t.got && t.left).sort((a, b) => b.ratio - a.ratio)[0];
  const show = el('div', 'hero-plate'), side = el('div', 'hero-side');
  show.append(worn ? titleTag(worn) : el('p', 'muted', got.length ? '还没有佩戴称号，点一幅试试' : '读完第一章，就有第一幅称号'));
  side.append(el('b', 'hero-count', `${got.length} / ${all.length}`), el('small', 'muted', '得到后不会收回'));
  if (next) {
    const goal = el('div', 'hero-next');
    goal.append(el('small', '', `离得最近：「${next.name}」`), meter(next.ratio), el('small', 'muted', `${next.how} · ${next.left}`));
    side.append(goal);
  }
  $('#title-hero').replaceChildren(show, side);

  $('#title-tabs').replaceChildren(...TITLE_TABS.map(([id, name]) => {
    const of = id === 'got' ? got : all.filter(t => t.group === id);
    const b = button(`${name} ${id === 'got' ? got.length : `${of.filter(t => t.got).length}/${of.length}`}`, () => { titleTab = id; renderTitles(); $(`#title-tabs [aria-pressed="true"]`).focus(); }, 'chip');
    b.setAttribute('aria-pressed', id === titleTab);
    return b;
  }));

  let sections = [];
  if (titleTab === 'book') {
    sections = state.books.map(b => {
      if (!b.genre) return group(`《${b.title}》`, [el('p', 'muted', '打开这本书后会自动识别题材。')]);
      const pick = el('select');
      pick.setAttribute('aria-label', `《${b.title}》的题材`);
      pick.append(...Object.entries(GENRES).map(([id, g]) => new Option(g.name, id)));
      pick.value = b.genre;
      pick.addEventListener('change', () => renameTitles(b, { genre: pick.value, titles: null }));
      const tools = [pick];
      if (b.titles) tools.unshift(button('用回题材称号', () => renameTitles(b, { titles: null }), 'btn small ghost'));
      else tools.unshift(button('让 AI 按这本书起名', e => nameTitlesByAi(b, e.currentTarget), 'btn small ghost'));
      return group(`《${b.title}》`, all.filter(t => t.key === bookKey(b) && t.group === 'book').map(titleItem), ...tools);
    });
  } else if (titleTab === 'char') {
    sections = state.characters.map(c => group(`${c.name} · 《${c.bookTitle}》`, all.filter(t => t.key === c.id && t.group === 'char').map(titleItem)));
    if (!sections.length) sections = [el('p', 'empty', '还没有角色卡。读书时划选一个名字，点「加角色卡」，相处久了就有 TA 的称号。')];
  } else {
    sections = [group('', (titleTab === 'got' ? got : all.filter(t => t.group === titleTab)).map(titleItem))];
    if (titleTab === 'got' && !got.length) sections = [el('p', 'empty', '还没有得到称号。读完第一章，就有第一幅。')];
  }
  $('#title-list').replaceChildren(...sections);
}

function openTitles() {
  titleTab = 'book';
  renderTitles();
  if (!$('#titles').open) $('#titles').showModal();
}

function celebrateTitles(got) {
  const best = got.reduce((a, b) => (b.tier > a.tier ? b : a));
  pushSlip({
    title: '新称号',
    text: got.length > 1 ? `得到「${best.name}」等 ${got.length} 个称号`
      : `得到「${best.name}」${best.from ? `，出自《${best.from}》` : ''}`,
    action: ['佩戴', () => { state.profile.activeTitle = best.id; save(); renderActiveTitle(); toast(`已佩戴「${best.name}」`); }],
  });
}

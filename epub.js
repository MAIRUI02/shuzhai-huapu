'use strict';

/* =========================================================
 * 读写 zip、解析 epub，不依赖第三方库。
 * 每段都记下它在 epub 里的位置（第几个文件、元素路径），
 * 用来和 Readest 的进度互相换算。
 * ========================================================= */

/** 打开 zip：只按需读取用到的文件 */
async function openZip(blob) {
  const tail = new DataView(await blob.slice(Math.max(0, blob.size - 65557)).arrayBuffer());
  let p = tail.byteLength - 22;
  while (p >= 0 && tail.getUint32(p, true) !== 0x06054b50) p--;
  if (p < 0) throw new Error('文件不完整');
  const count = tail.getUint16(p + 10, true), size = tail.getUint32(p + 12, true), start = tail.getUint32(p + 16, true);
  const dir = new DataView(await blob.slice(start, start + size).arrayBuffer());
  const files = new Map();
  for (let i = 0, at = 0; i < count; i++) {
    const n = dir.getUint16(at + 28, true);
    files.set(new TextDecoder().decode(new Uint8Array(dir.buffer, at + 46, n)), {
      method: dir.getUint16(at + 10, true), size: dir.getUint32(at + 20, true), full: dir.getUint32(at + 24, true), at: dir.getUint32(at + 42, true),
    });
    at += 46 + n + dir.getUint16(at + 30, true) + dir.getUint16(at + 32, true);
  }
  async function get(name) {
    const f = files.get(name);
    if (!f) return null;
    if (f.full > 5e8) throw new Error('里面的文件太大');
    const head = new DataView(await blob.slice(f.at, f.at + 30).arrayBuffer());
    const from = f.at + 30 + head.getUint16(26, true) + head.getUint16(28, true);
    const raw = blob.slice(from, from + f.size);
    if (f.method === 0) return raw;
    if (f.method !== 8) throw new Error('压缩方式不支持');
    return new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
  }
  return { names: [...files.keys()], blob: get, text: async name => (await get(name))?.text() ?? null };
}

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = bytes => { let c = ~0; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };

/** 打包 zip（只存储不压缩）；files: {文件名: 文字或 Uint8Array} */
function makeZip(files) {
  const parts = [], dir = [];
  let at = 0;
  for (const [name, body] of Object.entries(files)) {
    const title = new TextEncoder().encode(name), data = typeof body === 'string' ? new TextEncoder().encode(body) : body;
    const head = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [12, 0x21, 2], [14, crc32(data), 4], [18, data.length, 4], [22, data.length, 4], [26, title.length, 2]]
      .forEach(([o, v, n]) => (n === 4 ? head.setUint32(o, v, true) : head.setUint16(o, v, true)));
    const row = new DataView(new ArrayBuffer(46));
    row.setUint32(0, 0x02014b50, true);
    row.setUint16(4, 20, true);
    new Uint8Array(row.buffer, 6, 26).set(new Uint8Array(head.buffer, 4, 26));
    row.setUint32(42, at, true);
    parts.push(head, title, data);
    dir.push(row, title);
    at += 30 + title.length + data.length;
  }
  const size = dir.reduce((n, x) => n + x.byteLength, 0), n = dir.length / 2, end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, n, true);
  end.setUint16(10, n, true);
  end.setUint32(12, size, true);
  end.setUint32(16, at, true);
  return new Blob([...parts, ...dir, end], { type: 'application/zip' });
}

/* ---------- epub ---------- */
const BLOCK = new Set('p h1 h2 h3 h4 h5 h6 li ul ol dl dt dd blockquote pre div section article main header footer table tbody tr td th figure figcaption center hr'.split(' '));
const SKIP = new Set('script style rt rp template svg math noscript'.split(' '));
const tagOf = node => node.localName?.toLowerCase();

function inlineText(node) {
  if (node.nodeType === 3 || node.nodeType === 4) return node.data.replace(/[\r\n\t ]+/g, ' ');
  if (node.nodeType !== 1 || SKIP.has(tagOf(node))) return '';
  return tagOf(node) === 'br' ? '\n' : [...node.childNodes].map(inlineText).join('');
}

/** 按阅读顺序取出一个页面里的段落：[{text, path, head}]；path 是 CFI 里的元素步数 */
function blocksOf(body) {
  const out = [], holds = node => [...node.children].some(c => !SKIP.has(tagOf(c)) && (BLOCK.has(tagOf(c)) || holds(c)));
  const push = (text, path, head) => { for (const line of splitParagraphs(text)) out.push({ text: line, path, head }); };
  (function walk(node, path) {
    if (!holds(node)) return push(inlineText(node), path, /^h[1-6]$/.test(tagOf(node)));
    let loose = '', step = 0;       // 夹在块之间的散字单独成段
    for (const child of node.childNodes) {
      if (child.nodeType === 1) step += 2;
      if (child.nodeType === 1 && !SKIP.has(tagOf(child)) && (BLOCK.has(tagOf(child)) || holds(child))) {
        push(loose, path);
        loose = '';
        walk(child, [...path, step]);
      } else loose += inlineText(child);
    }
    push(loose, path);
  })(body, [4]);
  return out;
}

function stepsTo(node, body) {
  const path = [];
  for (; node && node !== body; node = node.parentElement) path.unshift(([...node.parentElement.children].indexOf(node) + 1) * 2);
  return [4, ...path];
}

/** 比较两个位置在书里的先后 */
function comparePath(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}

/** 返回 {title, author, list 段落, marks 章节, map 每段在 epub 里的位置} */
async function readEpub(blob) {
  const zip = await openZip(blob), parse = (text, type) => new DOMParser().parseFromString(text, type);
  const all = (node, name) => [...node.getElementsByTagNameNS('*', name)];
  const container = await zip.text('META-INF/container.xml');
  if (!container) throw new Error('不是 epub');
  const root = all(parse(container, 'application/xml'), 'rootfile')[0]?.getAttribute('full-path');
  const near = base => href => decodeURIComponent(new URL(href, `http://x/${base.split('/').map(encodeURIComponent).join('/')}`).pathname.slice(1));
  const opf = parse(await zip.text(root) ?? '', 'application/xml'), at = near(root);
  const items = new Map(all(opf, 'item').map(x => [x.getAttribute('id'), { path: at(x.getAttribute('href') ?? ''), kind: x.getAttribute('properties') ?? '', type: x.getAttribute('media-type') }]));
  const spine = all(opf, 'itemref').map(x => items.get(x.getAttribute('idref')));

  // 目录：epub3 的 nav 或 epub2 的 ncx
  const toc = [];
  const nav = [...items.values()].find(x => /\bnav\b/.test(x.kind)), ncx = [...items.values()].find(x => x.type === 'application/x-dtbncx+xml');
  const listed = (title, href, from) => {
    if (!href || !title.trim()) return;
    const [file, id] = href.split('#');
    toc.push({ title: title.replace(/\s+/g, ' ').trim(), path: file ? near(from)(file) : from, id });
  };
  if (nav) {
    const doc = parse(await zip.text(nav.path) ?? '', 'text/html');
    const box = [...doc.querySelectorAll('nav')].find(n => (n.getAttribute('epub:type') ?? 'toc').includes('toc'));
    box?.querySelectorAll('a[href]').forEach(a => listed(a.textContent, a.getAttribute('href'), nav.path));
  }
  if (!toc.length && ncx) {
    for (const p of all(parse(await zip.text(ncx.path) ?? '', 'application/xml'), 'navPoint')) {
      listed(all(p, 'text')[0]?.textContent ?? '', all(p, 'content')[0]?.getAttribute('src'), ncx.path);
    }
  }

  const list = [], map = [], marks = [];
  for (const [i, item] of spine.entries()) {
    const source = item && /html/.test(item.type ?? 'html') && !/\bnav\b/.test(item.kind) ? await zip.text(item.path) : null;
    if (!source) continue;
    let doc = parse(source, 'application/xhtml+xml');
    if (all(doc, 'parsererror').length) doc = parse(source, 'text/html');
    const body = all(doc, 'body')[0];
    if (!body) continue;
    const blocks = blocksOf(body);
    if (!blocks.length) continue;
    const here = toc.filter(t => t.path === item.path).map(t => {
      const node = t.id && doc.getElementById(t.id), path = node ? stepsTo(node, body) : [4];
      return { title: t.title, k: Math.max(0, blocks.findIndex(b => comparePath(b.path, path) >= 0)) };
    });
    if (!toc.length && blocks[0].head) here.push({ title: blocks[0].text, k: 0 });
    blocks.forEach((b, k) => {
      const mark = here.find(m => m.k === k);
      if (mark) {
        // 正文里没有写出标题时补上一行，章与章才分得开
        const same = [b, blocks[k + 1]].some(x => x && (x.text === mark.title || (x.head && mark.title.includes(x.text))));
        marks.push({ title: mark.title, index: list.length });
        if (!same) { list.push(mark.title); map.push([i, b.path]); }
      }
      list.push(b.text);
      map.push([i, b.path]);
    });
  }
  return { title: all(opf, 'title')[0]?.textContent.trim() ?? '', author: all(opf, 'creator')[0]?.textContent.trim() ?? '', list, marks, map };
}

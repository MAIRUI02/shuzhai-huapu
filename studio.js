'use strict';
const cleanRef = r => r;
/** 存在 IndexedDB 里、要随存档带走的角色立绘 */
const pictureKeys = s => [...new Set([...s.characters.flatMap(c => c.wardrobe.flatMap(o => [o.portraitAssetId, o.longCard])), ...s.cards.map(c => c.picId)].filter(k => /^pic:[\w-]+$/.test(k)))];
function bindStudio() {}

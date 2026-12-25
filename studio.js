'use strict';
const cleanRef = r => r;
/** 存在 IndexedDB 里、要随存档带走的角色立绘 */
const pictureKeys = s => [...new Set(s.characters.flatMap(c => c.wardrobe.map(o => o.portraitAssetId)).filter(k => /^pic:[\w-]+$/.test(k)))];
function bindStudio() {}

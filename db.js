'use strict';

/* IndexedDB 只放“大件”：
 *   books  : 书籍 id -> 段落数组
 *   assets : 字体 font / font:xxx、背景 bg、头像 avatar、名片 cover、
 *            生成图 pic:xxx、参考图 ref:xxx -> {name, blob}
 * 进度、设置等轻量数据仍在 localStorage。 */
const DB = (() => {
  let opening;

  function open() {
    opening ??= new Promise((resolve, reject) => {
      const req = indexedDB.open('yuedu', 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore('books');
        req.result.createObjectStore('assets');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return opening;
  }

  /** 事务真正提交后才 resolve */
  async function run(store, mode, action) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = action(tx.objectStore(store));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }

  return {
    get: (store, key) => run(store, 'readonly', s => s.get(key)),
    put: (store, key, value) => run(store, 'readwrite', s => s.put(value, key)),
    del: (store, key) => run(store, 'readwrite', s => s.delete(key)),
    keys: store => run(store, 'readonly', s => s.getAllKeys()),
  };
})();

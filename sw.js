'use strict';

const CACHE_NAME = 'shuzhai-huapu-v10';
const CORE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './features.css',
  './skins.css',
  './courtyard.css',
  './charwall.css',
  './db.js',
  './epub.js',
  './art.js',
  './skins.js',
  './sound.js',
  './garden.js',
  './titles.js',
  './pendants.js',
  './covers.js',
  './profile.js',
  './rituals.js',
  './report.js',
  './reading.js',
  './pages.js',
  './characters.js',
  './anchor.js',
  './longcard.js',
  './charwall.js',
  './world.js',
  './app.js',
  './manifest.json',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CORE_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.location.origin)) return;
  event.respondWith(
    fetch(req)
      .then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});

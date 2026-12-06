/* Offline-cache för Rulla tunnband — bumpa CACHE när något i listan ändras. */
var CACHE = 'kotten-tunnband-v1';
var ASSETS = [
  './',
  'index.html',
  'larare.html',
  'app.js',
  'kotten.js',
  'sma-ljud.js',
  'manifest.webmanifest',
  'icon-180.png',
  'icon-512.png',
  'delningsbild.png',
  'ljud/lines.js',
  'ljud/rosten.js',
  'ljud/tunnband-01.mp3',
  'ljud/tunnband-02.mp3',
  'ljud/tunnband-03.mp3',
  'ljud/tunnband-04.mp3',
  'ljud/tunnband-05.mp3',
  'ljud/tunnband-06.mp3',
  'ljud/tunnband-07.mp3',
  'ljud/tunnband-08.mp3',
  'ljud/tunnband-09.mp3',
  'ljud/tunnband-10.mp3',
  'ljud/tunnband-11.mp3'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (nycklar) {
    return Promise.all(nycklar.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(function (svar) {
      return svar || fetch(e.request).then(function (r) {
        if (r && r.ok && r.type === 'basic') {
          var kopia = r.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, kopia); });
        }
        return r;
      }).catch(function () { return caches.match('index.html'); });
    })
  );
});

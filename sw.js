// 서비스 워커 — 인터넷이 될 때는 항상 새 파일을 받고, 끊기면 저장해 둔 파일로 연다.
// 앱 파일을 고쳤을 때는 CACHE 이름의 숫자를 올린다(옛 저장분을 지운다).
const CACHE = 'health-note-v2';
const ASSETS = [
  './',
  'index.html',
  'manifest.json',
  'css/app.css',
  'js/alarm.js',
  'js/app.js',
  'js/backup.js',
  'js/chart.js',
  'js/classify.js',
  'js/db.js',
  'js/forms.js',
  'js/nav.js',
  'js/pedometer.js',
  'js/ranges.js',
  'js/shot.js',
  'js/ui.js',
  'js/util.js',
  'js/wheel.js',
  'js/views/alarms.js',
  'js/views/care.js',
  'js/views/common.js',
  'js/views/input.js',
  'js/views/items.js',
  'js/views/records.js',
  'js/views/reference.js',
  'js/views/settings.js',
  'js/views/shot.js',
  'js/views/stats.js',
  'js/views/today.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// 알람 알림 창을 누르면 열려 있는 앱 창을 앞으로 가져온다(없으면 새로 연다)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const client of list) {
      if ('focus' in client) return client.focus();
    }
    return self.clients.openWindow('./');
  }));
});

function fromCache(request) {
  return caches.match(request, { ignoreSearch: true }).then((hit) => {
    if (hit) return hit;
    if (request.mode === 'navigate') return caches.match('index.html');
    return Response.error();
  });
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(new Promise((resolve) => {
    let settled = false;
    const finish = (response) => { if (!settled) { settled = true; resolve(response); } };
    // 연결이 느리면 3초 뒤 저장분으로 먼저 연다
    const timer = setTimeout(() => fromCache(request).then((hit) => { if (hit && hit.type !== 'error') finish(hit); }), 3000);
    fetch(request).then((response) => {
      clearTimeout(timer);
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy));
      }
      finish(response);
    }).catch(() => {
      clearTimeout(timer);
      fromCache(request).then(finish);
    });
  }));
});

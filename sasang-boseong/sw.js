/* 사상권 보성회 · 서비스워커 (Web Push + 홈 화면 추가 전용) — 2027-01-02
 * ------------------------------------------------------------------
 * · 캐시를 만들지도, 지우지도 않습니다. (오프라인 캐시 아님 → 새 버전이 항상 바로 보여요)
 * · fetch 는 아무것도 가로채지 않는 빈 패스스루 핸들러입니다.
 * · push  : 서버가 보낸 { title, body, url, tag } 를 알림으로 띄웁니다.
 * · click : 이미 열린 앱 탭이 있으면 그 탭을 앞으로 가져오고, 없으면 새 창으로 엽니다.
 * ------------------------------------------------------------------ */
'use strict';

var APP_VERSION = 'sasang-boseong-sw-0102a';

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (event) { event.waitUntil(self.clients.claim()); });

/* no-op: no cache, no intercept */
self.addEventListener('fetch', function (event) { /* pass-through */ });

function readPushPayload(event) {
  var out = { title: '사상권 보성회', body: '', url: './index.html', tag: 'boseong' };
  try {
    if (!event.data) return out;
    var text = '';
    try { text = event.data.text(); } catch (e) { text = ''; }
    var json = null;
    try { json = JSON.parse(text); } catch (e) { json = null; }
    if (json && typeof json === 'object') {
      if (json.title) out.title = String(json.title).slice(0, 80);
      if (json.body || json.message) out.body = String(json.body || json.message).slice(0, 300);
      if (json.url) out.url = String(json.url);
      if (json.tag) out.tag = String(json.tag);
    } else if (text) {
      out.body = String(text).slice(0, 300);
    }
  } catch (e) { /* 무슨 일이 있어도 알림은 띄운다 */ }
  return out;
}

self.addEventListener('push', function (event) {
  var p = readPushPayload(event);
  var opts = {
    body: p.body || '근무표에 새 소식이 있습니다.',
    icon: './icon-192.png',
    badge: './badge-72.png',
    tag: p.tag || 'boseong',
    renotify: true,
    requireInteraction: false,
    data: { url: p.url || './index.html', at: Date.now() },
    vibrate: [90, 50, 90],
    silent: false
  };
  event.waitUntil(self.registration.showNotification(p.title || '사상권 보성회', opts));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var target = './index.html';
  try { target = (event.notification.data && event.notification.data.url) || './index.html'; } catch (e) {}
  var abs = null;
  try { abs = new URL(target, self.registration.scope).href; } catch (e) { abs = self.registration.scope; }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (c.url && c.url.indexOf(self.registration.scope) === 0) {
          if (typeof c.focus === 'function') {
            return c.focus().then(function (cl) {
              if (cl && typeof cl.navigate === 'function' && abs && cl.url !== abs) {
                try { return cl.navigate(abs).catch(function () {}); } catch (e) {}
              }
              return cl;
            });
          }
          return c;
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(abs);
    })
  );
});

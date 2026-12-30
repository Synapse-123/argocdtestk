/* 사상권 2027 · 서비스워커 (Web Push 전용) — 2026-12-31
 * ------------------------------------------------------------------
 * · 캐시를 만들지도, 지우지도 않습니다. (오프라인 캐시 아님 → 새 버전이 항상 바로 보여요)
 * · fetch 는 아무것도 가로채지 않는 빈 패스스루 핸들러입니다.
 *     → 설치형 앱(PWA) 조건 “fetch 핸들러를 가진 서비스워커”를 만족시키되,
 *       응답을 수정·저장하지 않아 캐시 파괴/구버전 고착 위험이 없습니다.
 * · push  : 서버(Edge Function)가 보낸 { title, body, url, tag } 를 알림으로 띄웁니다.
 * · click : 이미 열린 앱 탭이 있으면 그 탭을 앞으로 가져오고, 없으면 새 창으로 엽니다.
 * ------------------------------------------------------------------ */
'use strict';

var APP_VERSION = 'sasang27-sw-1231a';

self.addEventListener('install', function (event) {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

/* 아무것도 하지 않는 패스스루 — respondWith 를 쓰지 않으므로 브라우저가 네트워크로 그대로 진행 */
self.addEventListener('fetch', function (event) {
  /* no-op: no cache, no intercept */
});

function pushDefaultIcon() { return './assets/icon-192.png'; }

function readPushPayload(event) {
  var out = { title: '사상권 2027', body: '', url: './', tag: 'sasang27', badgeCount: 0, kind: '' };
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
      if (json.kind) out.kind = String(json.kind);
    } else if (text) {
      out.body = String(text).slice(0, 300);
    }
  } catch (e) { /* 무슨 일이 있어도 알림은 띄운다 */ }
  return out;
}

self.addEventListener('push', function (event) {
  var p = readPushPayload(event);
  var opts = {
    body: p.body || '오늘의 창제, 지금 한 번 불러 볼까요?',
    icon: pushDefaultIcon(),
    badge: './assets/badge-72.png',
    tag: p.tag || 'sasang27',
    renotify: true,
    requireInteraction: false,
    data: { url: p.url || './', kind: p.kind || '', at: Date.now() },
    vibrate: [90, 50, 90],
    silent: false
  };
  event.waitUntil(self.registration.showNotification(p.title || '사상권 2027', opts));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var target = './';
  try { target = (event.notification.data && event.notification.data.url) || './'; } catch (e) {}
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
            }).catch(function () { return c; });
          }
          return c;
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(abs || self.registration.scope);
    })
  );
});

/* 브라우저가 구독을 갱신/폐기했을 때 (iOS·Chrome 이따금 발생) — 조용히 넘어감 */
self.addEventListener('pushsubscriptionchange', function (event) {
  /* 새 구독 정보는 앱을 열었을 때 다시 저장하도록 둡니다. */
});

/* CARD MARKET Service Worker — プッシュ通知専用
   ・fetch ハンドラは置かない（約50MBのデータJSをキャッシュしない／価格の鮮度を落とさない）
   ・push / notificationclick / activate(clients.claim()) のみ担当 */
'use strict';

var FALLBACK_URL = './market.html?cm=1';

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    try { await self.clients.claim(); } catch (_) {}
  })());
});

self.addEventListener('push', function (event) {
  var msg = {};
  try { msg = event.data ? event.data.json() : {}; } catch (_) {}
  if (!msg || typeof msg !== 'object') msg = {};
  // Declarative Web Push (iOS 18.4+): {"web_push":8030,"notification":{title,body,navigate,app_badge}}
  // 通常JSON: {"title","body","navigate"|"url","app_badge"}
  var n = (msg.notification && typeof msg.notification === 'object') ? msg.notification : msg;
  var title = String(n.title || 'CARD MARKET').slice(0, 80);
  var body = String(n.body || '').slice(0, 300);
  var navigate = String(n.navigate || n.url || FALLBACK_URL);
  var badgeRaw = (n.app_badge != null) ? n.app_badge : msg.app_badge;
  var badge = Number(badgeRaw);

  event.waitUntil((async function () {
    try {
      if (badge > 0 && self.registration.setAppBadge) await self.registration.setAppBadge(badge);
    } catch (_) {}
    // iOS は showNotification を呼ばないと購読が削除される。必ず表示する
    try {
      await self.registration.showNotification(title, {
        body: body,
        lang: 'ja',
        dir: 'ltr',
        data: { navigate: navigate, url: navigate, receivedAt: Date.now() }
      });
    } catch (_) {
      try {
        await self.registration.showNotification(title, { body: body, data: { navigate: navigate, url: navigate } });
      } catch (_) {}
    }
  })());
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var data = event.notification.data || {};
  var url = String(data.navigate || data.url || FALLBACK_URL);
  event.waitUntil((async function () {
    try {
      var list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (c && c.url && c.url.indexOf('/card-market/') >= 0) {
          try { await c.focus(); } catch (_) {}
          try { c.postMessage({ type: 'cm-navigate', url: url }); return; } catch (_) {}
        }
      }
      await self.clients.openWindow(url);
    } catch (_) {
      try { await self.clients.openWindow(url); } catch (_) {}
    }
  })());
});

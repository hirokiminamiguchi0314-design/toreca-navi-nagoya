/* CARD MARKET — 抽選締切プッシュ通知（PWA / Web Push クライアント）
   ・Service Worker 登録（sw.js / scope: ./）
   ・環境判定（アプリ内ブラウザ / Safariタブ / ホーム画面アプリ / 権限denied）
   ・通知の購読・解除・起動時再同期（POST /api/subscribe・/api/unsubscribe）
   ・「🔔 抽選締切プッシュ通知」カードを MARKET ALERT（cm=49）と
     抽選・予約一覧（cm=32）の上部に表示
   保存するのは公開IDと通知設定のみ（氏名・メール・電話などは持たない） */
(function () {
  'use strict';

  var VAPID_PUBLIC_KEY = 'BECqxeY03DjDWyn3F5iNwwDkmze9G5NshD7Ztc2p9XVUnwca6ECDyXBPfp9HbRjXBhpVVSMQtlW5sEeTGGPZQBk';
  var API_BASE = 'https://cm-push.hanatore-push.workers.dev';
  var ALLOWED_ORIGIN = 'https://hanatore.github.io';
  var PREFS_KEY = 'cm-push-prefs-v1';
  var DISMISS_KEY = 'cm-lt-dismissed-v1';
  var LEDGER_KEY = 'cm-inv-v1';
  var TITLES = ['pokemon', 'one_piece', 'yu_gi_oh', 'union_arena', 'dragon_ball'];
  var CARD_ID = 'cmPushCard';
  var STYLE_ID = 'cmPushStyle';

  var swReg = null;
  var subState = null;
  var busy = false;
  var errMsg = '';
  var observer = null;
  var scheduled = false;

  /* ---------------- helpers ---------------- */

  function urlBase64ToUint8Array(base64String) {
    var padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    var raw = atob(base64);
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function isIOS() {
    var ua = navigator.userAgent || '';
    return /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  }

  function inAppBrowser() {
    return /Line\/|FBAN|FBAV|FB_IAB|Instagram|Twitter|Threads|MicroMessenger/i.test(navigator.userAgent || '');
  }

  function isStandalone() {
    try {
      if (navigator.standalone === true) return true;
      if (window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches)) return true;
    } catch (_) {}
    return false;
  }

  function pushSupported() {
    return ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window);
  }

  function originAllowed() {
    return location.origin === ALLOWED_ORIGIN;
  }

  /* ---------------- prefs ---------------- */

  function loadPrefs() {
    var d = { v: 1, lead2h: true, lead30: true, newHot: true };
    try {
      var s = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
      if (s && typeof s === 'object') {
        if (typeof s.lead2h === 'boolean') d.lead2h = s.lead2h;
        if (typeof s.lead30 === 'boolean') d.lead30 = s.lead30;
        if (typeof s.newHot === 'boolean') d.newHot = s.newHot;
      }
    } catch (_) {}
    return d;
  }

  function savePrefs(p) {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ v: 1, lead2h: !!p.lead2h, lead30: !!p.lead30, newHot: !!p.newHot })); } catch (_) {}
  }

  function collectPrefs() {
    var p = loadPrefs();
    var leads = [];
    if (p.lead2h) leads.push(120);
    if (p.lead30) leads.push(30);
    var muted = [];
    try {
      var dis = JSON.parse(localStorage.getItem(DISMISS_KEY) || '[]');
      if (Array.isArray(dis)) for (var i = 0; i < dis.length; i++) if (typeof dis[i] === 'string') muted.push(dis[i]);
    } catch (_) {}
    try {
      var led = JSON.parse(localStorage.getItem(LEDGER_KEY) || '{}');
      var rs = (led && Array.isArray(led.reservations)) ? led.reservations : [];
      for (var j = 0; j < rs.length; j++) {
        var id = rs[j] && rs[j].eventId;
        if (typeof id === 'string' && id) muted.push(id);
      }
    } catch (_) {}
    var seen = {}, muteEvents = [];
    for (var k = 0; k < muted.length; k++) {
      var m = muted[k];
      if (/^[A-Za-z0-9_.:-]{1,48}$/.test(m) && !seen[m]) { seen[m] = 1; muteEvents.push(m); }
    }
    return {
      lottery: { titles: TITLES.slice(), leadMinutes: leads, newHot: !!p.newHot },
      priceAlerts: [],
      muteEvents: muteEvents.slice(-300),
      quietHours: { from: '00:30', to: '07:00', tz: 'Asia/Tokyo' }
    };
  }

  /* ---------------- service worker / push ---------------- */

  function initSw() {
    if (!('serviceWorker' in navigator)) return Promise.resolve(null);
    if (!/^https?:$/.test(location.protocol)) return Promise.resolve(null);
    return navigator.serviceWorker.register('sw.js', { scope: './' }).then(function () {
      return navigator.serviceWorker.ready;
    }).catch(function () { return null; });
  }

  function refreshSub() {
    if (!pushSupported()) return Promise.resolve(null);
    return navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription();
    }).then(function (sub) {
      subState = sub || null;
      return subState;
    }).catch(function () { return null; });
  }

  function postSubscribe(sub) {
    return fetch(API_BASE + '/api/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: sub.toJSON(), prefs: collectPrefs() })
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (j) {
        if (!res.ok || !j || j.ok === false) throw new Error('subscribe_' + ((j && j.error) || res.status));
        return j;
      });
    });
  }

  function ensureSubscribed() {
    return navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription().then(function (sub) {
        if (sub) return sub;
        return reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
        });
      });
    });
  }

  /* ボタンのタップ直後（ユーザージェスチャ内）に呼ぶこと */
  function requestPermissionNow() {
    try {
      if (Notification.permission === 'granted') return Promise.resolve('granted');
      return Promise.resolve(Notification.requestPermission());
    } catch (e) {
      return Promise.reject(e);
    }
  }

  function subscribeFlow() {
    if (!pushSupported() || !originAllowed() || !isStandalone()) return Promise.reject(new Error('unsupported'));
    return requestPermissionNow().then(function (perm) {
      if (perm === 'denied') throw new Error('denied');
      if (perm !== 'granted') throw new Error('not_granted');
      return ensureSubscribed();
    }).then(function (sub) {
      return postSubscribe(sub).then(function () { subState = sub; return sub; });
    });
  }

  function unsubscribeFlow() {
    return navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription();
    }).then(function (sub) {
      subState = null;
      if (!sub) return null;
      var ep = sub.endpoint;
      return sub.unsubscribe().then(function () {
        return fetch(API_BASE + '/api/unsubscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: ep })
        }).catch(function () {});
      });
    });
  }

  /* 起動時: 権限 granted なら購読を確認し、無ければ再購読して /api/subscribe（upsert） */
  function silentSync() {
    if (!pushSupported() || !originAllowed()) return Promise.resolve(null);
    if (Notification.permission !== 'granted') return Promise.resolve(null);
    return ensureSubscribed().then(function (sub) {
      subState = sub;
      return postSubscribe(sub);
    }).catch(function () { return null; });
  }

  /* ---------------- card state ---------------- */

  function detectState() {
    if (inAppBrowser()) return 'inapp';
    if (!isStandalone()) return 'a2hs';
    if (!pushSupported()) return 'unsupported';
    if (!originAllowed()) return 'origin';
    if (Notification.permission === 'denied') return 'denied';
    if (Notification.permission === 'granted') return subState ? 'on' : 'off';
    return 'ready';
  }

  function togglesHtml() {
    var p = loadPrefs();
    var items = [['lead2h', '2時間前'], ['lead30', '30分前'], ['newHot', '激アツ新着']];
    return '<div class="cmpushTogs" role="group" aria-label="通知する内容">' + items.map(function (it) {
      var on = !!p[it[0]];
      return '<button type="button" class="cmpushTog' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-cmp-tog="' + it[0] + '">' + it[1] + '</button>';
    }).join('') + '</div>';
  }

  function bodyHtml(state) {
    if (state === 'on') {
      return '<p class="cmpushMsg">通知の状態：<b class="is-on">ON</b>　抽選の締切前にお知らせします。</p>' +
        togglesHtml() +
        '<small class="cmpushNote">応募済み・「受けない」にした抽選は通知しません。</small>' +
        '<div class="cmpushOps"><button type="button" class="cmpushOff" data-cmp-off="1">OFFにする</button></div>';
    }
    if (state === 'ready') {
      return '<p class="cmpushMsg">下のボタンを押して、iPhoneの確認で「許可」を選んでください。</p>' +
        '<button type="button" class="cmpushOnBtn" data-cmp-on="1">通知をオンにする</button>' +
        '<small class="cmpushNote">締切2時間前・30分前に通知します（応募済み・「受けない」は除外）。</small>';
    }
    if (state === 'off') {
      return '<p class="cmpushMsg">通知の状態：<b>OFF</b>　「通知をオンにする」で再開できます。</p>' +
        '<button type="button" class="cmpushOnBtn" data-cmp-on="1">通知をオンにする</button>';
    }
    if (state === 'denied') {
      return '<p class="cmpushMsg">通知が許可されていません。iPhoneの設定 → 通知 → CARD MARKET で許可できます。</p>';
    }
    if (state === 'a2hs') {
      var msg = isIOS()
        ? '下の共有ボタン（□↑）→「ホーム画面に追加」→追加したアイコンから開くと通知をオンにできます。'
        : 'ホーム画面に追加したアイコンから開くと通知をオンにできます。';
      return '<p class="cmpushMsg">' + msg + '</p>';
    }
    if (state === 'inapp') {
      return '<p class="cmpushMsg">このページはアプリ内ブラウザです。右下のコンパスマーク／メニュー →「Safariで開く」でSafariから開いてください。</p>';
    }
    if (state === 'origin') {
      return '<p class="cmpushMsg">通知の登録は公開版（hanatore.github.io/card-market/）から利用できます。</p>';
    }
    return '<p class="cmpushMsg">この端末ではプッシュ通知を利用できません（iPhoneはiOS 16.4以降、ホーム画面に追加したアプリで利用できます）。</p>';
  }

  function stateChip(state) {
    if (state === 'on') return '<span class="cmpushState is-on">ON</span>';
    if (state === 'off') return '<span class="cmpushState">OFF</span>';
    if (state === 'denied') return '<span class="cmpushState is-warn">未許可</span>';
    return '';
  }

  function buildCard() {
    var state = detectState();
    var el = document.createElement('section');
    el.className = 'cmpush';
    el.id = CARD_ID;
    el.setAttribute('aria-label', '抽選締切プッシュ通知');
    el.innerHTML =
      '<div class="cmpushTop">' +
        '<div class="cmpushTitle"><b>🔔 抽選締切プッシュ通知</b><small>抽選・予約の締切前にスマホへお知らせ</small></div>' +
        stateChip(state) +
      '</div>' +
      '<div class="cmpushBody">' + bodyHtml(state) +
        (errMsg ? '<p class="cmpushErr">' + errMsg + '</p>' : '') +
      '</div>';
    el.addEventListener('click', onCardClick);
    return el;
  }

  function onCardClick(e) {
    var t = e.target;
    var onBtn = t && t.closest ? t.closest('[data-cmp-on]') : null;
    var offBtn = t && t.closest ? t.closest('[data-cmp-off]') : null;
    var tog = t && t.closest ? t.closest('[data-cmp-tog]') : null;
    if (onBtn) {
      e.preventDefault(); e.stopPropagation();
      if (busy) return;
      busy = true; errMsg = '';
      onBtn.disabled = true;
      // Notification.requestPermission() はこのタップ直後（同期）に呼ばれる
      subscribeFlow().then(function () {
        errMsg = '';
      }).catch(function (err) {
        var m = String((err && err.message) || err || '');
        if (m === 'denied') errMsg = '通知が許可されませんでした。iPhoneの設定 → 通知 → CARD MARKET で許可できます。';
        else if (m === 'not_granted') errMsg = '通知の許可が必要です。もう一度「通知をオンにする」をタップしてください。';
        else errMsg = '通知の登録に失敗しました。通信環境を確認してもう一度お試しください。';
      }).then(function () { busy = false; refreshCard(); });
      return;
    }
    if (offBtn) {
      e.preventDefault(); e.stopPropagation();
      if (busy) return;
      busy = true; errMsg = '';
      offBtn.disabled = true;
      unsubscribeFlow().then(function () {
        errMsg = '';
      }).catch(function () {
        errMsg = '通知の解除に失敗しました。通信環境を確認してもう一度お試しください。';
      }).then(function () { busy = false; refreshCard(); });
      return;
    }
    if (tog) {
      e.preventDefault(); e.stopPropagation();
      var key = tog.getAttribute('data-cmp-tog');
      if (key === 'lead2h' || key === 'lead30' || key === 'newHot') {
        var p = loadPrefs();
        p[key] = !p[key];
        savePrefs(p);
        refreshCard();
        if (subState && pushSupported()) postSubscribe(subState).catch(function () {});
      }
      return;
    }
    e.stopPropagation();
  }

  /* ---------------- card placement（shadow root 内） ---------------- */

  var CARD_CSS =
    '.cmpush{background:#fffdf8;border:1px solid #e6d9be;border-radius:16px;box-shadow:0 4px 12px #57400009;padding:10px 12px;margin:0 0 10px;color:#14111b}' +
    '.cmpush .cmpushTop{display:flex;align-items:center;gap:8px;min-width:0}' +
    '.cmpush .cmpushTitle{flex:1;min-width:0;display:flex;flex-direction:column}' +
    '.cmpush .cmpushTitle b{font-size:13px;font-weight:800;letter-spacing:.01em;line-height:1.4}' +
    '.cmpush .cmpushTitle small{font-size:10px;line-height:1.4;color:#77694f;margin:0}' +
    '.cmpush .cmpushState{flex:none;font-size:10px;font-weight:800;border-radius:999px;padding:2px 8px;background:#eee9df;color:#6d6455;line-height:1.4}' +
    '.cmpush .cmpushState.is-on{background:#d9f2e6;color:#0b6b4f}' +
    '.cmpush .cmpushState.is-warn{background:#fde8c8;color:#8a4b00}' +
    '.cmpush .cmpushBody{margin-top:8px}' +
    '.cmpush .cmpushMsg{margin:0 0 8px;font-size:11.5px;line-height:1.55;color:#3a3345;font-weight:600}' +
    '.cmpush .cmpushMsg b.is-on{color:#0b6b4f}' +
    '.cmpush .cmpushNote{font-size:9.5px;line-height:1.5;color:#6d6455;font-weight:600;margin-top:6px}' +
    '.cmpush .cmpushOnBtn{display:block;width:100%;border:none;border-radius:999px;padding:10px 14px;font-size:13px;font-weight:800;color:#fff;background:linear-gradient(125deg,#8b5cf6,#5b21b6);box-shadow:0 5px 12px #6627de33;min-height:0;line-height:1.3}' +
    '.cmpush .cmpushOps{display:flex;justify-content:flex-end;margin-top:8px}' +
    '.cmpush .cmpushOff{flex:none;border-radius:999px;padding:6px 12px;font-size:11px;font-weight:800;border:1px solid #d9cbb0;background:#fffaf0;color:#2b2733;min-height:0;line-height:1.2}' +
    '.cmpush .cmpushTogs{display:flex;gap:6px;flex-wrap:wrap}' +
    '.cmpush .cmpushTog{flex:none;white-space:nowrap;border-radius:999px;padding:6px 11px;font-size:11px;font-weight:800;border:1px solid #d9cbb0;background:#fffaf0;color:#2b2733;min-height:0;line-height:1.2}' +
    '.cmpush .cmpushTog.on{background:linear-gradient(125deg,#8b5cf6,#5b21b6);border-color:transparent;color:#fff}' +
    '.cmpush .cmpushErr{margin:6px 0 0;font-size:10.5px;line-height:1.5;color:#b42318;font-weight:700}';

  function findRoot() {
    var kids = document.body ? document.body.children : [];
    for (var i = 0; i < kids.length; i++) {
      if (kids[i].shadowRoot) return kids[i].shadowRoot;
    }
    return null;
  }

  function targetPage() {
    try {
      var u = new URLSearchParams(location.search);
      var cm = Number(u.get('cm'));
      if (cm === 32) return 32;
      if (cm === 49 && !u.get('id') && u.get('archive') !== '1' && u.get('sources') !== '1') return 49;
    } catch (_) {}
    return 0;
  }

  function ensureStyle(root) {
    if (root.querySelector('#' + STYLE_ID)) return;
    var st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = CARD_CSS;
    root.appendChild(st);
  }

  function refreshCard() {
    if (!targetPage()) return;
    var root = findRoot();
    if (!root) return;
    ensureStyle(root);
    var app = root.querySelector('#app');
    if (!app) return;
    var main = app.querySelector('main');
    if (!main) return;
    var old = root.querySelector('#' + CARD_ID);
    var card = buildCard();
    if (old && old.parentNode) { old.parentNode.replaceChild(card, old); return; }
    var header = main.querySelector(':scope > header') || main.querySelector('header');
    if (header && header.parentNode === main) header.insertAdjacentElement('afterend', card);
    else main.insertBefore(card, main.firstChild);
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    var raf = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
    raf(function () { scheduled = false; refreshCard(); });
  }

  function observeApp(app) {
    if (observer) return;
    observer = new MutationObserver(function () {
      if (!app.querySelector('#' + CARD_ID)) schedule();
    });
    observer.observe(app, { childList: true });
  }

  function setupRoot(root) {
    ensureStyle(root);
    var app = root.querySelector('#app');
    if (!app) return;
    observeApp(app);
    refreshCard();
  }

  function waitForRoot(cb) {
    var done = false;
    function check() {
      if (done) return true;
      var root = findRoot();
      if (root && root.querySelector('#app')) {
        done = true;
        cb(root);
        return true;
      }
      return false;
    }
    if (check()) return;
    var mo = new MutationObserver(function () { if (check()) mo.disconnect(); });
    try { mo.observe(document.documentElement, { childList: true, subtree: true }); } catch (_) {}
    var n = 0;
    var iv = setInterval(function () {
      if (check() || ++n > 240) { clearInterval(iv); try { mo.disconnect(); } catch (_) {} }
    }, 250);
  }

  /* ---------------- startup ---------------- */

  // 通知タップ → 既存タブをフォーカスしたとき、SW からの cm-navigate で該当画面へ移動
  try {
    if ('serviceWorker' in navigator && navigator.serviceWorker.addEventListener) {
      navigator.serviceWorker.addEventListener('message', function (e) {
        var d = e && e.data;
        if (!d || d.type !== 'cm-navigate' || !d.url) return;
        try {
          var u = new URL(d.url, location.href);
          if (u.origin === location.origin && u.href !== location.href) location.href = u.href;
        } catch (_) {}
      });
    }
  } catch (_) {}

  // アプリを開いたらバッジを消す（対応端末のみ）
  try { if (navigator.clearAppBadge) navigator.clearAppBadge().catch(function () {}); } catch (_) {}

  waitForRoot(setupRoot);

  initSw().then(function (reg) {
    swReg = reg || swReg;
    if (!pushSupported()) return null;
    return refreshSub().then(function () {
      refreshCard();
      return silentSync();
    }).then(function () {
      refreshCard();
    });
  }).catch(function () {});

})();

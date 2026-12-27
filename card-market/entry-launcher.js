/* CARD MARKET — ⚡ 1タップ応募ランチャー（cm=32 抽選・予約）
   ・「⚡ 応募用マイプロフ」折りたたみカード
     入力内容はこの端末の localStorage（cm_entry_profile_v1）だけに保存。外部・サーバーへは一切送信しない。
     登録済みの項目は「1タップで1項目だけコピー」チップ（姓名・姓・名・セイメイ・セイ・メイ・〒・住所・電話・メール・X・会員番号・プレイヤーID・定型文）から個別にコピーできる。
     会員番号（ふるいち会員番号・任意）とプレイヤーID（任意）も保存でき、値が入っている時だけチップに出る（LivePocket等の入力欄に1タップで貼れる）。
   ・各抽選カードに応募種別ごとのワンタップボタンを追加
     - X抽選         : 📋 定型文コピーして開く（コピー→トースト→新タブで開く。自動フォロー・自動RP・自動リプは一切しない）＋ 📋 項目コピー（個別チップ展開）
     - Googleフォーム / LivePocket / BASE・Shopify / Web抽選 : 📋 項目コピー（姓・名・セイ・メイ・〒・住所・電話・メール・X・会員番号・プレイヤーID を1個ずつコピー）＋ ⚡ 開く
       展開パネル内の「全部まとめてコピー」で従来の一括コピーも可能
   ・各抽選カードに「× 店ごと受けない」を追加（店舗単位の永続除外）
     除外した店名はこの端末の localStorage（cm_lt_dismissed_stores_v1）だけに保存し、同じ店のカードはIDが変わっても非表示。
     上部の「除外店：N件 [管理・解除]」バーから1タップで個別解除できる。
   ・☁️ 端末間の同期（除外・応募済み）
     ランダムな同期コード（cm_lt_sync_key_v1）を保存した自分の端末だけが、
     「× 受けない」（cm-lt-dismissed-v1）・「× 店ごと受けない」（cm_lt_dismissed_stores_v1）・
     「応募済み」（reservation ledger の eventId）の3種類だけを Cloudflare Worker（/api/sync）で自動同期する。
     氏名・住所・電話・メール・会員番号・プレイヤーID・メモ（cm_entry_profile_v1）は一切送信しない。
     同期コード未設定の端末は通信も同期も一切しない。各項目は {on, ts} の LWW（新しい ts 勝ち）。
     共有URLは ハッシュ #sync=<key>（サーバーログ・リファラに載らない）→ 受け取った端末で保存後にハッシュを消去。
   ・自動送信・自動応募・自動購入は一切しない（コピーとページを開くだけ）。 */
(function () {
  'use strict';

  var PROFILE_KEY = 'cm_entry_profile_v1';
  var STORE_DISMISS_KEY = 'cm_lt_dismissed_stores_v1';
  var DISMISS_KEY = 'cm-lt-dismissed-v1';
  var LEDGER_PREVIEW_KEY = 'cm44-preview-inv-v1';
  var LEDGER_LIVE_KEY = 'cm-inv-v1';
  var SYNC_KEY_STORE = 'cm_lt_sync_key_v1';
  var SYNC_STATE_STORE = 'cm_lt_sync_state_v1';
  var SYNC_API = 'https://cm-push.hanatore-push.workers.dev/api/sync';
  var SYNC_LINK_BASE = 'https://hanatore.github.io/card-market/market.html?cm=32#sync=';
  var SYNC_KEY_RE = /^[A-Za-z0-9_-]{16,80}$/;
  var SYNC_COLS = ['dismissedIds', 'dismissedStores', 'appliedIds'];
  var SYNC_CARD_ID = 'cmelSyncCard';
  var CARD_ID = 'cmEntryProf';
  var HIST_BAR_ID = 'cmelHistBar';
  var STORE_BAR_ID = 'cmelStoreBar';
  var STYLE_ID = 'cmEntryStyle';
  var TOAST_ID = 'cmEntryToast';

  var FIELDS = ['last', 'first', 'kanaLast', 'kanaFirst', 'postal', 'address', 'tel', 'email', 'x', 'memberNo', 'playerId', 'memo'];
  var TITLE_NAMES = { pokemon: 'ポケモンカード', one_piece: 'ONE PIECEカード', yu_gi_oh: '遊戯王', union_arena: 'UNION ARENA', dragon_ball: 'ドラゴンボール' };
  var KIND_LABEL = { x: 'X抽選', google_form: 'Googleフォーム', livepocket: 'LivePocket', base_shopify: 'BASE/Shopify', web: 'Web抽選' };
  /* 1タップ個別コピーの項目定義（label=チップ表示・name=トースト表示） */
  var PROF_CHIP_ITEMS = [
    { key: 'fullName', label: '姓名', name: '姓名' },
    { key: 'last', label: '姓', name: '姓' },
    { key: 'first', label: '名', name: '名' },
    { key: 'fullKana', label: 'セイメイ', name: 'セイメイ' },
    { key: 'kanaLast', label: 'セイ', name: 'セイ' },
    { key: 'kanaFirst', label: 'メイ', name: 'メイ' },
    { key: 'postal', label: '〒', name: '郵便番号' },
    { key: 'address', label: '住所', name: '住所' },
    { key: 'tel', label: '電話', name: '電話番号' },
    { key: 'email', label: 'メール', name: 'メールアドレス' },
    { key: 'x', label: 'X', name: 'Xハンドル' },
    { key: 'memberNo', label: '会員番号', name: '会員番号' },
    { key: 'playerId', label: 'プレイヤーID', name: 'プレイヤーID' },
    { key: 'memo', label: '定型文', name: '定型文' }
  ];
  var CARD_CHIP_ITEMS = [
    { key: 'last', label: '姓', name: '姓' },
    { key: 'first', label: '名', name: '名' },
    { key: 'kanaLast', label: 'セイ', name: 'セイ' },
    { key: 'kanaFirst', label: 'メイ', name: 'メイ' },
    { key: 'postal', label: '〒', name: '郵便番号' },
    { key: 'address', label: '住所', name: '住所' },
    { key: 'tel', label: '電話', name: '電話番号' },
    { key: 'email', label: 'メール', name: 'メールアドレス' },
    { key: 'x', label: 'X', name: 'Xハンドル' },
    { key: 'memberNo', label: '会員番号', name: '会員番号' },
    { key: 'playerId', label: 'プレイヤーID', name: 'プレイヤーID' }
  ];
  var CARD_X_EXTRA = [{ key: 'memo', label: '定型文', name: '定型文' }];

  var saved = null;       // 保存済みプロフィール（localStorage 由来）
  var draft = null;       // 入力中（未保存）の値
  var profOpen = false;   // 折りたたみの開閉状態（再描画でも維持）
  var clearArmed = false;
  var clearTimer = 0;
  var toastTimer = 0;
  var observer = null;
  var scheduled = false;
  var observerApp = null;
  var histHidden = false; // 「購入履歴必要」を隠すトグル（既定OFF・保存しない）
  var openPanels = {};    // カード内の個別コピー展開状態（保存しない）
  var excludedStores = null; // 店ごと除外した店名（正規化済み）の配列キャッシュ
  var storeMgrOpen = false;  // 除外店の管理・解除リストを開いているか（保存しない）
  var syncOpen = false;      // ☁️ 同期カードの開閉状態（保存しない）
  var syncArmed = false;     // 「同期を切る」2度押し確認
  var syncArmTimer = 0;
  var syncDebounce = 0;
  var syncing = false;
  var syncAgain = false;
  var syncWatchersOn = false;
  var syncUiTimer = 0;
  var syncReloadTimer = 0;

  /* ---------------- helpers ---------------- */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function trim(v) { return String(v == null ? '' : v).replace(/^\s+|\s+$/g, ''); }

  function loadSaved() {
    var out = {};
    try {
      var j = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
      if (j && typeof j === 'object') {
        for (var i = 0; i < FIELDS.length; i++) {
          var k = FIELDS[i];
          if (typeof j[k] === 'string') out[k] = j[k];
        }
      }
    } catch (_) {}
    return out;
  }
  function getSaved() { if (!saved) saved = loadSaved(); return saved; }
  function currentProfile() { return draft || getSaved(); }
  function hasAny(p) {
    if (!p) return false;
    for (var i = 0; i < FIELDS.length; i++) if (trim(p[FIELDS[i]]) !== '') return true;
    return false;
  }

  function feedList() { return Array.isArray(window.cmReservationFeed) ? window.cmReservationFeed : []; }
  function feedById() {
    var m = {}, list = feedList();
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id) m[list[i].id] = list[i];
    return m;
  }
  function hostOf(u) {
    try { return new URL(u, location.href).hostname.toLowerCase(); } catch (_) { return ''; }
  }

  /* ---------------- 購入履歴必要 自動検出 ---------------- */
  /* 抽選カードの名前・店名・条件・備考などの本文から「購入履歴が必要」な案件を自動検出する。
     - 「購入履歴不要」「誰でも応募」「どなたでも」などの明確な不要表現を最優先で除外（誤爆防止）
     - 購入履歴キーワード → 条件文脈の「レシート」 → 既知の購入履歴系ショップ（URL・店名）の順で判定 */
  var HIST_NEED_RE = /購入履歴|購入実績|ご?購入いただいた|ご?購入頂いた|ご利用いただいたお客様|過去に(ご)?購入|過去\s*[0-9]+\s*日|購入者限定|以上(の|のご)?購入|購入のある方|購入のあるお客様|購入された方|購入済み|お買い上げ|お買い求め/;
  var HIST_NONE_RE = /購入履歴(は|が|も)?\s*(不要|なし|無し|ありません|ない|不問|条件なし)|購入実績(は|が|も)?\s*(不要|なし|無し|ありません|ない|不問|条件なし)|購入履歴の条件(は|が)?(なし|ありません|不要)|購入(は|の)?(不要|不問)|購入条件なし|誰でも(応募|参加|購入)|どなたでも|誰でもOK|レシート(は|が|も)?\s*(不要|なし|無し|いりません|必要ありません)|レシート不要/;
  var HIST_RECEIPT_RE = /レシート|領収書/;
  var HIST_RECEIPT_COND_RE = /(レシート|領収書)[^。\n]{0,12}(必要|必須|提示|持参|確認|条件)|(必要|要|提示|持参|条件)[^。\n]{0,6}(レシート|領収書)/;
  var HIST_KNOWN_HOSTS = ['gamesearch.base.ec', 'card.luruna.jp', 'pokemon.fukufukutoreka.com'];
  var HIST_KNOWN_STORE_RE = /dandan|ダンダン|eightman|エイトマン|hobby\s*base|ホビーベース|ゲームサーチ|luruna|ルルナ/i;
  var HIST_SKIP_FIELDS = { id: 1, url: 1, start: 1, end: 1, observed: 1, title: 1, kind: 1, verified: 1 };

  function histNorm(s) {
    var t = String(s == null ? '' : s);
    try { t = t.normalize('NFKC'); } catch (_) {}
    return t.replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
  }

  /* カードの全テキスト（名前・店名・条件・備考・本文など）を 1 本にまとめる */
  function histText(f) {
    if (!f || typeof f !== 'object') return '';
    var parts = [];
    for (var k in f) {
      if (!Object.prototype.hasOwnProperty.call(f, k) || HIST_SKIP_FIELDS[k]) continue;
      var v = f[k];
      if (typeof v === 'string' && v) parts.push(v);
    }
    return histNorm(parts.join(' '));
  }

  function isHistKnownHost(url) {
    var host = hostOf(url);
    if (!host) return false;
    for (var i = 0; i < HIST_KNOWN_HOSTS.length; i++) {
      var h = HIST_KNOWN_HOSTS[i];
      if (host === h || host.slice(-(h.length + 1)) === '.' + h) return true;
    }
    return false;
  }

  /* 戻り値: { need: boolean, reason: 'text' | 'receipt' | 'shop_url' | 'shop_name' | 'excluded' | '' } */
  function needPurchaseHistory(f) {
    if (!f || typeof f !== 'object') return { need: false, reason: '' };
    var text = histText(f);
    if (text) {
      if (HIST_NONE_RE.test(text)) return { need: false, reason: 'excluded' };
      if (HIST_NEED_RE.test(text)) return { need: true, reason: 'text' };
      if (HIST_RECEIPT_RE.test(text)) {
        var conds = histNorm(f.conditions || '');
        if (HIST_RECEIPT_RE.test(conds) || HIST_RECEIPT_COND_RE.test(text)) return { need: true, reason: 'receipt' };
      }
    }
    if (isHistKnownHost(f.url)) return { need: true, reason: 'shop_url' };
    if (HIST_KNOWN_STORE_RE.test(histNorm(f.store || ''))) return { need: true, reason: 'shop_name' };
    return { need: false, reason: '' };
  }

  /* 応募種別を URL と本文（methodLabel / conditions / name 等）から自動判定 */
  function detectKind(f) {
    var url = String((f && f.url) || '');
    var host = hostOf(url);
    var txt = [f && f.methodLabel, f && f.conditions, f && f.name, f && f.store, f && f.category].filter(Boolean).join(' ');
    if (/(^|\.)x\.com$/.test(host) || /(^|\.)twitter\.com$/.test(host) || /(^|\.)mobile\.twitter\.com$/.test(host)) return 'x';
    if (/X抽選|リポスト|リツイート|リプライ|RP応募|\bRP\b|フォロー(＆|&|・|と).*リポスト/.test(txt)) return 'x';
    if (host === 'docs.google.com' && /\/forms\//.test(url)) return 'google_form';
    if (/(^|\.)livepocket\.jp$/.test(host)) return 'livepocket';
    if (/(^|\.)thebase\.(in|com)$/.test(host) || /(^|\.)base\.shop$/.test(host) || /(^|\.)base\.ec$/.test(host) || /(^|\.)myshopify\.com$/.test(host)) return 'base_shopify';
    return 'web';
  }

  /* ---------------- 1項目だけコピー（個別チップ） ---------------- */

  function joinParts() {
    var a = [];
    for (var i = 0; i < arguments.length; i++) {
      var t = trim(arguments[i]);
      if (t) a.push(t);
    }
    return a.join(' ');
  }
  /* キーに対応する「その項目だけ」の値。memo は抽選カード文脈(f)があれば商品名を差し込んだ定型文 */
  function copyValue(key, p, f) {
    p = p || {};
    if (key === 'fullName') return joinParts(p.last, p.first);
    if (key === 'fullKana') return joinParts(p.kanaLast, p.kanaFirst);
    if (key === 'memo' && f) return trim(xText(f, p));
    return trim(p[key]);
  }
  function copyNameOf(key, f) {
    var list = PROF_CHIP_ITEMS;
    for (var i = 0; i < list.length; i++) if (list[i].key === key) return key === 'memo' && f ? '定型文' : list[i].name;
    return key;
  }
  function chipBtn(it, id) {
    return '<button type="button" class="cmelChip" data-cmel-copy="' + esc(it.key) + '"' +
      (id ? ' data-cmel-id="' + esc(id) + '"' : '') +
      ' aria-label="' + esc(it.name) + 'だけコピー"><span class="cmelChipTx">' + esc(it.label) + '</span></button>';
  }
  function flashChip(btn) {
    var tx = btn.querySelector('.cmelChipTx');
    if (!tx) return;
    if (!btn.getAttribute('data-cmel-orig')) btn.setAttribute('data-cmel-orig', tx.textContent);
    tx.textContent = '✓ ' + btn.getAttribute('data-cmel-orig');
    btn.classList.add('copied');
    clearTimeout(btn._cmelT || 0);
    btn._cmelT = setTimeout(function () {
      btn.classList.remove('copied');
      tx.textContent = btn.getAttribute('data-cmel-orig');
    }, 1400);
  }
  function onCopyChip(btn) {
    var key = btn.getAttribute('data-cmel-copy');
    var id = btn.getAttribute('data-cmel-id');
    var f = id ? feedById()[id] : null;
    var p = currentProfile();
    var val = copyValue(key, p, f);
    if (!val) {
      toast('マイプロフに未登録の項目です');
      return;
    }
    var nm = copyNameOf(key, f);
    copyText(val).then(function (ok) {
      if (!ok) { toast('コピーできませんでした。マイプロフを開いて手動でコピーしてね'); return; }
      toast('✅ ' + nm + 'をコピーしました');
      flashChip(btn);
    });
  }

  /* ---------------- 店ごと受けない（店舗単位の永続除外） ---------------- */

  /* 店名のブレを吸収：NFKC（全角英数・記号の統一）→ 小文字化 → 空白（前後・連続・全角）を除去して比較する。
     例: 「ティアワン　渋谷・浜松」と「ティアワン 渋谷・浜松」は同じ店として扱う */
  function normStore(s) {
    var t = String(s == null ? '' : s);
    try { t = t.normalize('NFKC'); } catch (_) {}
    return t.toLowerCase().replace(/\s+/g, '');
  }
  function loadExcludedStores() {
    if (excludedStores) return excludedStores;
    var out = [];
    try {
      var a = JSON.parse(localStorage.getItem(STORE_DISMISS_KEY) || '[]');
      if (Array.isArray(a)) {
        for (var i = 0; i < a.length; i++) {
          if (typeof a[i] !== 'string') continue;
          var k = normStore(a[i]);
          if (k && out.indexOf(k) < 0) out.push(k);
        }
      }
    } catch (_) {}
    excludedStores = out;
    return out;
  }
  function saveExcludedStores(list) {
    excludedStores = list;
    try { localStorage.setItem(STORE_DISMISS_KEY, JSON.stringify(list)); } catch (_) {}
  }
  function isStoreExcluded(store) {
    var k = normStore(store);
    if (!k) return false;
    var list = loadExcludedStores();
    for (var i = 0; i < list.length; i++) if (list[i] === k) return true;
    return false;
  }
  /* 正規化キーに一致する現行フィードの店名（表示用。見つからなければキーそのまま） */
  function storeDisplayName(key) {
    var list = feedList();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && normStore(list[i].store) === key) return trim(list[i].store);
    }
    return key;
  }
  function applyStoreFilter() {
    var root = findRoot();
    if (!root) return;
    var main = root.querySelector('main');
    if (!main) return;
    var cards = main.querySelectorAll('.ltFeedCard[data-ltcard]');
    var byId = feedById();
    for (var i = 0; i < cards.length; i++) {
      var f = byId[cards[i].getAttribute('data-ltcard')];
      var hide = !!(f && isStoreExcluded(f.store));
      cards[i].setAttribute('data-cmel-storehide', hide ? '1' : '0');
    }
    main.classList.toggle('cmelStoreOn', loadExcludedStores().length > 0);
  }
  function buildStoreBar() {
    var bar = document.createElement('div');
    bar.className = 'cmelStoreBar';
    bar.id = STORE_BAR_ID;
    bar.setAttribute('role', 'note');
    bar.innerHTML =
      '<span class="cmelStoreTxt"><span aria-hidden="true">🚫</span> 除外店：<b data-cmel-store-count="1">0</b>件</span>' +
      '<button type="button" class="cmelStoreToggle" data-cmel-store-toggle="1" aria-expanded="false">管理・解除</button>' +
      '<span class="cmelStoreList" data-cmel-store-list="1" hidden></span>';
    bar.hidden = true;
    bar.addEventListener('click', function (e) {
      var tg = e.target && e.target.closest ? e.target.closest('[data-cmel-store-toggle]') : null;
      var rs = e.target && e.target.closest ? e.target.closest('[data-cmel-store-restore]') : null;
      var root = findRoot();
      var main = root ? root.querySelector('main') : null;
      if (tg) {
        e.preventDefault(); e.stopPropagation();
        storeMgrOpen = !storeMgrOpen;
        if (main) updateStoreBar(main);
        return;
      }
      if (rs) {
        e.preventDefault(); e.stopPropagation();
        var key = rs.getAttribute('data-cmel-store-restore');
        var name = storeDisplayName(key);
        var list = loadExcludedStores().slice();
        var idx = list.indexOf(key);
        if (idx >= 0) list.splice(idx, 1);
        saveExcludedStores(list);
        if (!list.length) storeMgrOpen = false;
        if (main) updateStoreBar(main);
        toast('「' + name + '」の除外を解除しました');
        scheduleSyncSoon(160);
      }
    });
    return bar;
  }
  function updateStoreBar(main) {
    var bar = main.querySelector('#' + STORE_BAR_ID);
    if (!bar) return;
    var list = loadExcludedStores();
    var tog = bar.querySelector('[data-cmel-store-toggle]');
    var box = bar.querySelector('[data-cmel-store-list]');
    var cnt = bar.querySelector('[data-cmel-store-count]');
    if (!list.length) storeMgrOpen = false;
    bar.hidden = list.length === 0;
    if (cnt) cnt.textContent = String(list.length);
    if (box) {
      var html = '';
      for (var i = 0; i < list.length; i++) {
        html += '<button type="button" class="cmelStoreChip" data-cmel-store-restore="' + esc(list[i]) + '" aria-label="' + esc(storeDisplayName(list[i])) + 'の除外を解除">' +
          '<span class="cmelStoreName">' + esc(storeDisplayName(list[i])) + '</span><span class="cmelStoreX">× 解除</span></button>';
      }
      box.innerHTML = html;
      box.hidden = !storeMgrOpen;
    }
    if (tog) {
      tog.setAttribute('aria-expanded', storeMgrOpen ? 'true' : 'false');
      tog.textContent = storeMgrOpen ? '閉じる' : '管理・解除';
    }
    applyStoreFilter();
  }

  /* ====================================================================
     ☁️ 端末間の同期（除外・応募済み）— 非個人情報のみ
     ==================================================================== */

  function getSyncKey() {
    try { return String(localStorage.getItem(SYNC_KEY_STORE) || ''); } catch (_) { return ''; }
  }
  function genSyncKey() {
    var alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
    var n = 24;
    var buf = new Uint8Array(n);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(buf);
    else for (var i = 0; i < n; i++) buf[i] = Math.floor(Math.random() * 256);
    var s = '';
    for (var j = 0; j < n; j++) s += alpha.charAt(buf[j] % alpha.length);
    return s;
  }
  function freshSyncState() {
    return {
      v: 1, lastSyncAt: 0, lastError: '',
      observed: { dismissedIds: [], dismissedStores: [], appliedIds: [] },
      pending: { dismissedIds: {}, dismissedStores: {}, appliedIds: {} },
      base: { dismissedIds: {}, dismissedStores: {}, appliedIds: {} }
    };
  }
  function cleanEntries(obj) {
    var out = {};
    if (!obj || typeof obj !== 'object') return out;
    for (var c = 0; c < SYNC_COLS.length; c++) {
      out[SYNC_COLS[c]] = {};
      var src = obj[SYNC_COLS[c]];
      if (!src || typeof src !== 'object') continue;
      for (var id in src) {
        if (!Object.prototype.hasOwnProperty.call(src, id)) continue;
        var e = src[id];
        if (!e || typeof e !== 'object') continue;
        if (typeof e.on !== 'boolean') continue;
        var ts = Number(e.ts);
        if (!isFinite(ts) || ts < 0) continue;
        out[SYNC_COLS[c]][id] = { on: e.on, ts: ts };
      }
    }
    return out;
  }
  function loadSyncState() {
    var st = freshSyncState();
    try {
      var raw = JSON.parse(localStorage.getItem(SYNC_STATE_STORE) || 'null');
      if (raw && typeof raw === 'object' && raw.v === 1) {
        st.lastSyncAt = Number(raw.lastSyncAt) || 0;
        st.lastError = typeof raw.lastError === 'string' ? raw.lastError : '';
        var base = cleanEntries(raw.base);
        st.base = base;
        st.pending = cleanEntries(raw.pending);
        if (raw.observed && typeof raw.observed === 'object') {
          for (var c = 0; c < SYNC_COLS.length; c++) {
            var a = raw.observed[SYNC_COLS[c]];
            if (Array.isArray(a)) {
              var seen = {};
              st.observed[SYNC_COLS[c]] = a.filter(function (x) {
                if (typeof x !== 'string' || !x || seen[x]) return false;
                seen[x] = 1; return true;
              });
            }
          }
        }
      }
    } catch (_) {}
    return st;
  }
  function saveSyncState(st) {
    try { localStorage.setItem(SYNC_STATE_STORE, JSON.stringify(st)); } catch (_) {}
  }

  /* ---- ローカルの真の値（3種類のみ・個人情報は含まない） ---- */

  function readDismissedIds() {
    var out = [], seen = {};
    try {
      var a = JSON.parse(localStorage.getItem(DISMISS_KEY) || '[]');
      if (Array.isArray(a)) {
        for (var i = 0; i < a.length; i++) {
          if (typeof a[i] === 'string' && a[i] && !seen[a[i]]) { seen[a[i]] = 1; out.push(a[i]); }
        }
      }
    } catch (_) {}
    return out;
  }
  function writeDismissedIds(list) {
    try { localStorage.setItem(DISMISS_KEY, JSON.stringify(list)); return true; } catch (_) { return false; }
  }

  function ledgerReadKey() {
    try { if (localStorage.getItem(LEDGER_PREVIEW_KEY)) return LEDGER_PREVIEW_KEY; } catch (_) {}
    return LEDGER_LIVE_KEY;
  }
  function activeReservations(db) {
    var out = [];
    if (!db || !Array.isArray(db.reservations)) return out;
    for (var i = 0; i < db.reservations.length; i++) {
      var r = db.reservations[i];
      if (r && ['予約済み', '当選', '抽選待ち'].indexOf(r.status) >= 0) out.push(r);
    }
    return out;
  }
  function readLedgerDb() {
    var k = ledgerReadKey();
    var raw = null;
    try { raw = localStorage.getItem(k); } catch (_) { return null; }
    if (!raw) return { key: k, db: { v: 1, inv: {}, lotSeq: 0, planSeq: 0, saleSeq: 0, reservations: [] } };
    var db = null;
    try { db = JSON.parse(raw); } catch (_) { db = null; }
    if (!db || typeof db !== 'object' || db.v !== 1 || !db.inv || typeof db.inv !== 'object') return null;
    if (!Array.isArray(db.reservations)) db.reservations = [];
    return { key: k, db: db };
  }
  function writeLedgerDb(led) {
    try { localStorage.setItem(led.key, JSON.stringify(led.db)); return true; } catch (_) { return false; }
  }
  function ltNoSpaceKey(s) {
    var t = String(s == null ? '' : s);
    try { t = t.normalize('NFKC'); } catch (_) {}
    return t.toLowerCase().replace(/[\s\u3000・\-–—\/／()（）【】\[\]「」『』、,。.!！?？+＋×*※〜~]/g, '');
  }
  /* approved.js の ltAppliedRes と同じ判定（eventId 直接一致 → 店舗＋商品/名称の一致） */
  function appliedMatch(f, active) {
    if (!f || !active || !active.length) return false;
    var i;
    for (i = 0; i < active.length; i++) if (active[i].eventId && active[i].eventId === f.id) return true;
    var store = trim(f.store);
    if (!store) return false;
    var same = [];
    for (i = 0; i < active.length; i++) if (trim(active[i].store) === store) same.push(active[i]);
    if (!same.length) return false;
    var pid = f.product || '';
    var fn = ltNoSpaceKey(f.name || '');
    for (i = 0; i < same.length; i++) {
      var r = same[i];
      if (pid && r.product === pid) return true;
      var rn = ltNoSpaceKey(r.name || '');
      if (fn && rn && (fn === rn || fn.indexOf(rn) >= 0 || rn.indexOf(fn) >= 0)) return true;
    }
    return false;
  }
  function localAppliedIds() {
    var out = [], seen = {};
    function add(id) { if (typeof id === 'string' && id && !seen[id]) { seen[id] = 1; out.push(id); } }
    var led = readLedgerDb();
    if (!led) return out;
    var active = activeReservations(led.db);
    if (!active.length) return out;
    var i;
    for (i = 0; i < active.length; i++) add(active[i].eventId);
    var feed = feedList();
    for (i = 0; i < feed.length; i++) {
      var f = feed[i];
      if (!f || !f.id || seen[f.id]) continue;
      if (appliedMatch(f, active)) add(f.id);
    }
    return out;
  }
  function feedUnit(f) {
    if (!f) return 0;
    var raw = f.price != null ? f.price : f.salePrice;
    var n = typeof raw === 'number' ? raw : Number(String(raw == null ? '' : raw).replace(/[^\d]/g, ''));
    if (!Number.isSafeInteger(n) || n <= 0) {
      var nm = String(f.name || '');
      try { nm = nm.normalize('NFKC'); } catch (_) {}
      var m = nm.match(/(\d[\d,]*)\s*円/);
      n = m ? Number(m[1].replace(/,/g, '')) : 0;
    }
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
  }
  function dateTokens(v) {
    var s = String(v == null ? '' : v);
    try { s = s.normalize('NFKC'); } catch (_) {}
    var out = [];
    var re = /(\d{4})[\-\/.年](\d{1,2})[\-\/.月](\d{1,2})/g;
    var m;
    while ((m = re.exec(s))) {
      var mo = Number(m[2]), da = Number(m[3]);
      if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) out.push(m[1] + '-' + ('0' + mo).slice(-2) + '-' + ('0' + da).slice(-2));
    }
    return out;
  }
  function todayIsoLocal() {
    try {
      var d = new Date(Date.now() + 9 * 3600 * 1000);
      return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
    } catch (_) { return ''; }
  }
  function newUuid() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (_) {}
    var b = new Uint8Array(16);
    try { crypto.getRandomValues(b); } catch (_) { for (var i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256); }
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    var h = '';
    for (var j = 0; j < 16; j++) h += (b[j] + 0x100).toString(16).slice(1);
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  /* approved.js の「仮想商品」登録と同じ形の最小予約レコードを作る（個人情報なし・金額は自動推定） */
  function makeSyncedReservation(f, ts) {
    var nm = String(f.name || '');
    var clean = nm;
    try { clean = clean.normalize('NFKC'); } catch (_) {}
    clean = clean.replace(/[（(][^）)]*(?:税込|税抜|円|送料|おひとり様|お一人様|発送|送付)[^）)]*[）)]/g, '')
      .replace(/【(?:抽選販売|抽選|予約|受注|販売|限定|送料無料)】/g, '')
      .replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '') || trim(nm) || '商品名未確認';
    var y = /カートン|carton/i.test(nm) ? 'carton' : (/パック|pack/i.test(nm) && !/BOX/i.test(nm)) ? 'pack' : 'box';
    var isLottery = (f.kind || '') === 'lottery' || /抽選|応募|くじ/.test(String(f.methodLabel || ''));
    var reg = String(f.region || '');
    var area = reg === '愛知' ? '愛知' : /大阪|関西/.test(reg) ? '大阪' : /東京|関東/.test(reg) ? '東京' : 'その他';
    var today = todayIsoLocal();
    var r = {
      key: newUuid(),
      eventId: f.id,
      product: 'event:' + f.id,
      productY: y,
      title: f.title || '',
      name: clean,
      store: trim(f.store || ''),
      area: area,
      method: isLottery ? '抽選応募' : 'オンライン予約',
      number: '',
      date: today,
      qty: 1,
      unit: feedUnit(f),
      paid: 0,
      receipts: [],
      refundDue: 0,
      status: isLottery ? '抽選待ち' : '予約済み',
      log: [{ date: today, text: '端末間同期で「' + (isLottery ? '応募済み' : '予約済み') + '」を引き継ぎ（金額・数量はこの端末で未入力）' }],
      cmSync: true,
      cmSyncAt: ts
    };
    var dl = dateTokens(f.deadline)[0] || dateTokens(f.end)[0]; if (dl) r.deadline = dl;
    var rs = dateTokens(f.result)[0]; if (rs) r.result = rs;
    var rl = dateTokens(f.release)[0]; if (rl) r.release = rl;
    var pk = dateTokens(f.pickup).slice(-1)[0]; if (pk) r.pickup = pk;
    return r;
  }
  function addSyncedPlaceholders(ids) {
    var led = readLedgerDb();
    if (!led) return false;
    var byIdFeed = feedById();
    var active = activeReservations(led.db);
    var changed = false;
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      var f = byIdFeed[id];
      if (!f) continue;
      if (appliedMatch(f, active)) continue;
      var rec = makeSyncedReservation(f, Date.now());
      led.db.reservations.push(rec);
      active.push(rec);
      changed = true;
    }
    if (!changed) return false;
    return writeLedgerDb(led);
  }
  /* 同期で作った予約（cmSync:true）だけを消す。自分で登録した本物の予約には触らない */
  function removeSyncedPlaceholders(ids) {
    var led = readLedgerDb();
    if (!led) return false;
    var before = led.db.reservations.length;
    led.db.reservations = led.db.reservations.filter(function (r) {
      return !(r && r.cmSync === true && typeof r.eventId === 'string' && ids.indexOf(r.eventId) >= 0);
    });
    if (led.db.reservations.length === before) return false;
    return writeLedgerDb(led);
  }

  function factsSnapshot() {
    return {
      dismissedIds: readDismissedIds(),
      dismissedStores: loadExcludedStores().slice(),
      appliedIds: localAppliedIds()
    };
  }
  function toSet(list) { var s = {}; for (var i = 0; i < list.length; i++) s[list[i]] = 1; return s; }
  function sameSet(a, b) {
    var sa = toSet(a), sb = toSet(b), k;
    for (k in sa) if (!sb[k]) return false;
    for (k in sb) if (!sa[k]) return false;
    return true;
  }

  /* ローカル変化を pending {on, ts} として記録する（observed との差分） */
  function noteLocalChanges(st) {
    var f = factsSnapshot();
    var now = Date.now();
    var changed = false;
    for (var ci = 0; ci < SYNC_COLS.length; ci++) {
      var c = SYNC_COLS[ci];
      var cur = f[c] || [], obs = st.observed[c] || [];
      var cs = toSet(cur), os = toSet(obs);
      var union = [], seen = {}, i;
      for (i = 0; i < cur.length; i++) if (!seen[cur[i]]) { seen[cur[i]] = 1; union.push(cur[i]); }
      for (i = 0; i < obs.length; i++) if (!seen[obs[i]]) { seen[obs[i]] = 1; union.push(obs[i]); }
      for (i = 0; i < union.length; i++) {
        var id = union[i];
        var was = !!os[id], is = !!cs[id];
        if (was !== is) { st.pending[c][id] = { on: is, ts: now }; changed = true; }
      }
      if (!sameSet(cur, obs)) { st.observed[c] = cur.slice(); changed = true; }
    }
    return changed;
  }
  function mergePendingInto(S, pending) {
    var M = { dismissedIds: {}, dismissedStores: {}, appliedIds: {} };
    for (var ci = 0; ci < SYNC_COLS.length; ci++) {
      var c = SYNC_COLS[ci], id, e;
      var src = (S && S[c]) || {};
      for (id in src) if (Object.prototype.hasOwnProperty.call(src, id)) { e = src[id]; if (e) M[c][id] = { on: e.on === true, ts: Number(e.ts) || 0 }; }
      var p = (pending && pending[c]) || {};
      for (id in p) {
        if (!Object.prototype.hasOwnProperty.call(p, id)) continue;
        e = p[id]; if (!e) continue;
        var cur = M[c][id];
        var pts = Number(e.ts) || 0;
        if (!cur || pts >= cur.ts) M[c][id] = { on: e.on === true, ts: pts };
      }
    }
    return M;
  }
  function diffItems(M, S) {
    var out = { dismissedIds: {}, dismissedStores: {}, appliedIds: {} };
    var any = false;
    for (var ci = 0; ci < SYNC_COLS.length; ci++) {
      var c = SYNC_COLS[ci];
      for (var id in M[c]) {
        if (!Object.prototype.hasOwnProperty.call(M[c], id)) continue;
        var e = M[c][id], s = S[c] ? S[c][id] : null;
        if (!s || s.on !== e.on || s.ts !== e.ts) { out[c][id] = { on: e.on, ts: e.ts }; any = true; }
      }
    }
    return any ? out : null;
  }
  function dropAckedPending(st, F) {
    for (var ci = 0; ci < SYNC_COLS.length; ci++) {
      var c = SYNC_COLS[ci];
      for (var id in st.pending[c]) {
        if (!Object.prototype.hasOwnProperty.call(st.pending[c], id)) continue;
        var fe = F[c] ? F[c][id] : null;
        if (fe && fe.ts >= st.pending[c][id].ts) delete st.pending[c][id];
      }
    }
  }

  /* マージ結果 M をローカルの localStorage に反映（変更があれば true） */
  function applyMergedToLocal(M) {
    var changed = false, id;
    /* 1) × 受けない */
    var wantIds = [];
    for (id in M.dismissedIds) if (Object.prototype.hasOwnProperty.call(M.dismissedIds, id) && M.dismissedIds[id] && M.dismissedIds[id].on === true) wantIds.push(id);
    var curIds = readDismissedIds();
    if (!sameSet(curIds, wantIds)) { writeDismissedIds(wantIds); changed = true; }
    /* 2) × 店ごと受けない */
    var wantStores = [], seenS = {};
    for (id in M.dismissedStores) {
      if (!Object.prototype.hasOwnProperty.call(M.dismissedStores, id)) continue;
      if (!(M.dismissedStores[id] && M.dismissedStores[id].on === true)) continue;
      var nk = normStore(id);
      if (nk && !seenS[nk]) { seenS[nk] = 1; wantStores.push(nk); }
    }
    var curStores = loadExcludedStores().slice();
    if (!sameSet(curStores, wantStores)) { saveExcludedStores(wantStores.slice()); changed = true; }
    /* 3) 応募済み（ledger の予約 eventId） */
    var wantOn = [], wantOff = [];
    for (id in M.appliedIds) {
      if (!Object.prototype.hasOwnProperty.call(M.appliedIds, id)) continue;
      var ae = M.appliedIds[id];
      if (!ae) continue;
      if (ae.on === true) wantOn.push(id); else wantOff.push(id);
    }
    var localApplied = localAppliedIds();
    var toAdd = wantOn.filter(function (x) { return localApplied.indexOf(x) < 0; });
    if (toAdd.length && addSyncedPlaceholders(toAdd)) changed = true;
    if (wantOff.length && removeSyncedPlaceholders(wantOff)) changed = true;
    return changed;
  }

  function maybeReloadForSync() {
    /* 入力中（マイプロフ編集など）は邪魔しない */
    try {
      if (draft && hasAny(draft)) return false;
      var ae = document.activeElement;
      if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || '')) return false;
    } catch (_) {}
    var now = Date.now(), last = 0;
    try { last = Number(sessionStorage.getItem('cm_lt_sync_reload_at') || 0) || 0; } catch (_) {}
    if (now - last < 8000) return false;
    try { sessionStorage.setItem('cm_lt_sync_reload_at', String(now)); } catch (_) {}
    try { location.reload(); return true; } catch (_) { return false; }
  }
  /* リロードを見送った（直近8秒以内の再読込・入力中など）場合、少し待ってから画面を揃える */
  function markNeedSyncReload() {
    try { sessionStorage.setItem('cm_lt_sync_need_reload', '1'); } catch (_) {}
    if (syncReloadTimer) return;
    syncReloadTimer = setInterval(function () {
      var need = false;
      try { need = sessionStorage.getItem('cm_lt_sync_need_reload') === '1'; } catch (_) {}
      if (!need) { clearInterval(syncReloadTimer); syncReloadTimer = 0; return; }
      if (maybeReloadForSync()) { clearInterval(syncReloadTimer); syncReloadTimer = 0; }
    }, 2000);
  }
  function clearNeedSyncReload() {
    try { sessionStorage.removeItem('cm_lt_sync_need_reload'); } catch (_) {}
  }

  function syncFetch(method, key, payload) {
    var url = SYNC_API + (method === 'GET' ? '?key=' + encodeURIComponent(key) : '');
    var init = { method: method, cache: 'no-store', headers: {} };
    if (payload) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(payload); }
    return fetch(url, init).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) {
        return { ok: r.ok, status: r.status, body: j };
      });
    });
  }

  function syncNow(opts) {
    var key = getSyncKey();
    if (!key || !SYNC_KEY_RE.test(key)) return Promise.resolve(false);
    if (syncing) { syncAgain = true; return Promise.resolve(false); }
    syncing = true;
    var st = loadSyncState();
    noteLocalChanges(st);
    saveSyncState(st);

    return syncFetch('GET', key).then(function (res) {
      if (!(res.ok && res.body && res.body.ok === true && res.body.items)) {
        st.lastError = 'get_' + (res.status || 0);
        saveSyncState(st);
        updateSyncCardDom();
        return false;
      }
      var S = cleanEntries(res.body.items);
      var M = mergePendingInto(S, st.pending);
      var localChanged = applyMergedToLocal(M);
      var patch = diffItems(M, S);
      var postP = patch
        ? syncFetch('POST', key, { key: key, items: patch }).then(function (pr) {
            return (pr.ok && pr.body && pr.body.ok === true && pr.body.items) ? pr.body : null;
          })
        : Promise.resolve({ ok: true, items: S });
      return postP.then(function (done) {
        if (!done) {
          st.lastError = 'post';
          st.observed = factsSnapshot();
          saveSyncState(st);
          updateSyncCardDom();
          if (localChanged && !maybeReloadForSync()) markNeedSyncReload();
          return false;
        }
        var F = cleanEntries(done.items);
        st.base = F;
        dropAckedPending(st, F);
        st.lastError = '';
        st.lastSyncAt = Date.now();
        st.observed = factsSnapshot();
        saveSyncState(st);
        updateSyncCardDom();
        if (localChanged && !maybeReloadForSync()) markNeedSyncReload();
        return true;
      });
    }).catch(function () {
      st.lastError = 'network';
      saveSyncState(st);
      updateSyncCardDom();
      return false;
    }).then(function (ok) {
      syncing = false;
      if (syncAgain) { syncAgain = false; setTimeout(function () { syncNow({ reason: 'queued' }); }, 60); }
      return ok;
    });
  }

  function scheduleSyncSoon(ms) {
    if (!getSyncKey()) return;
    clearTimeout(syncDebounce);
    syncDebounce = setTimeout(function () { syncNow({ reason: 'local' }); }, ms == null ? 220 : ms);
  }

  /* 端末Bが #sync=<key> 付きURLを開いたとき：保存 → ハッシュ消去 */
  function consumeSyncHash() {
    var h = '';
    try { h = String(location.hash || ''); } catch (_) { return false; }
    var m = /^#sync=([A-Za-z0-9_-]{16,80})$/.exec(h);
    if (!m) return false;
    try { localStorage.setItem(SYNC_KEY_STORE, m[1]); localStorage.removeItem(SYNC_STATE_STORE); } catch (_) { return false; }
    try { history.replaceState(null, '', location.pathname + location.search); } catch (_) { try { location.hash = ''; } catch (_) {} }
    return true;
  }

  function onAppClickForSync(e) {
    if (!getSyncKey()) return;
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('[data-ltdismiss],[data-ltundismiss],[data-cmel-act="store"],[data-cmel-store-restore],[data-ltapply]')) {
      scheduleSyncSoon(160);
    }
  }
  function bindAppClickWatcher() {
    waitForRoot(function (root) {
      var app = root.querySelector('#app');
      if (app && !app.__cmelSyncClick) {
        app.__cmelSyncClick = true;
        app.addEventListener('click', onAppClickForSync);
      }
    });
  }
  function ensureSyncWatchers() {
    if (syncWatchersOn) return;
    syncWatchersOn = true;
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible') return;
      if (!getSyncKey()) return;
      var st = loadSyncState();
      if (Date.now() - (st.lastSyncAt || 0) >= 30000) syncNow({ reason: 'visible' });
      else scheduleSyncSoon(120);
    });
    try {
      window.addEventListener('storage', function (ev) {
        if (!ev || ev.key === SYNC_KEY_STORE || ev.key === SYNC_STATE_STORE) return;
        if (getSyncKey()) scheduleSyncSoon(400);
      });
    } catch (_) {}
    try {
      window.addEventListener('pagehide', function () {
        if (!getSyncKey()) return;
        var st = loadSyncState();
        if (noteLocalChanges(st)) saveSyncState(st);
      });
    } catch (_) {}
    setInterval(function () {
      if (document.visibilityState !== 'visible') return;
      if (!getSyncKey()) return;
      var st = loadSyncState();
      if (Date.now() - (st.lastSyncAt || 0) < 60000) return;
      syncNow({ reason: 'interval' });
    }, 15000);
    bindAppClickWatcher();
  }

  /* ---------------- ☁️ 同期カード UI ---------------- */

  function hhmmJst(ms) {
    try {
      var d = new Date(Number(ms) + 9 * 3600 * 1000);
      if (!isFinite(d.getTime())) return '';
      return ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2);
    } catch (_) { return ''; }
  }
  function syncSummaryText() {
    var key = getSyncKey();
    if (!key || !SYNC_KEY_RE.test(key)) return { on: false, sub: 'OFF（この端末のみ）', badge: 'OFF' };
    var st = loadSyncState();
    var hm = hhmmJst(st.lastSyncAt);
    var sub = 'ON（自動同期中）・' + (hm ? '同期済み ' + hm : '未同期');
    if (st.lastError) sub = 'ON（自動同期中）・⚠️ 同期を待機中';
    return { on: true, sub: sub, badge: 'ON' };
  }
  function syncBodyHtml() {
    var key = getSyncKey();
    var on = !!key && SYNC_KEY_RE.test(key);
    if (!on) {
      return '<p class="cmelNote">☁️ 「× 受けない」「× 店ごと受けない」「応募済み」だけを、自分の端末同士（iPhone ⇄ MacBook）で自動同期します。氏名・住所・連絡先・会員番号などは同期しません。</p>' +
        '<button type="button" class="cmelSyncBtn primary" data-cmel-sync-start="1">同期を始める（コード自動作成）</button>' +
        '<p class="cmelNote">別の端末ですでに同期を始めている場合は、その端末の「🔗 他の端末用リンクをコピー」を開くか、下に同期コードを貼り付けてください。</p>' +
        '<div class="cmelSyncJoin">' +
          '<input class="cmelSyncIn" type="text" data-cmel-sync-input="1" aria-label="同期コードを入力" placeholder="同期コードを入力" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">' +
          '<button type="button" class="cmelSyncBtn" data-cmel-sync-join="1">接続</button>' +
        '</div>';
    }
    var st = loadSyncState();
    var hm = hhmmJst(st.lastSyncAt);
    var meta = hm ? '<p class="cmelSyncMeta" data-cmel-sync-meta="1">同期済み ' + esc(hm) + '</p>' : '<p class="cmelSyncMeta" data-cmel-sync-meta="1">まだ同期していません</p>';
    if (st.lastError) meta = '<p class="cmelSyncMeta warn" data-cmel-sync-meta="1">⚠️ 同期できませんでした（通信環境を確認・自動で再試行します）</p>';
    return '<p class="cmelNote">この端末は同期ON。除外・応募済みは端末間で自動的に揃います（個人情報は送信しません）。</p>' + meta +
      '<div class="cmelSyncOps">' +
        '<button type="button" class="cmelSyncBtn primary" data-cmel-sync-copy="1">🔗 他の端末用リンクをコピー</button>' +
        '<button type="button" class="cmelSyncBtn" data-cmel-sync-now="1">今すぐ同期</button>' +
        '<button type="button" class="cmelSyncBtn warn' + (syncArmed ? ' armed' : '') + '" data-cmel-sync-off="1">' + (syncArmed ? 'もう一度押すと同期を切る' : '同期を切る（端末内データは残す）') + '</button>' +
      '</div>';
  }
  function buildSyncCard() {
    var sec = document.createElement('section');
    sec.className = 'cmelSync';
    sec.id = SYNC_CARD_ID;
    sec.setAttribute('aria-label', '端末間の同期（除外・応募済み）');
    var sum = syncSummaryText();
    sec.innerHTML =
      '<details class="cmelFold"' + (syncOpen ? ' open' : '') + '>' +
        '<summary class="cmelSum">' +
          '<span class="cmelIc" aria-hidden="true">☁️</span>' +
          '<span class="cmelTtl"><b>端末間の同期（除外・応募済み）</b><small data-cmel-sync-sub="1">' + esc(sum.sub) + '</small></span>' +
          '<span class="cmelState' + (sum.on ? ' ok' : '') + '" data-cmel-sync-state="1">' + esc(sum.badge) + '</span>' +
          '<span class="cmelChev" aria-hidden="true">▾</span>' +
        '</summary>' +
        '<div class="cmelBody" data-cmel-sync-body="1">' + syncBodyHtml() + '</div>' +
      '</details>';
    var fold = sec.querySelector('details');
    fold.addEventListener('toggle', function () { syncOpen = !!fold.open; }, true);
    sec.addEventListener('click', onSyncCardClick);
    renderSyncBody(sec);
    return sec;
  }
  function renderSyncBody(sec) {
    if (!sec) return;
    var sum = syncSummaryText();
    var sub = sec.querySelector('[data-cmel-sync-sub]');
    if (sub) sub.textContent = sum.sub;
    var badge = sec.querySelector('[data-cmel-sync-state]');
    if (badge) {
      badge.textContent = sum.badge;
      if (badge.classList) badge.classList.toggle('ok', !!sum.on);
    }
    var body = sec.querySelector('[data-cmel-sync-body]');
    if (!body) return;
    var wasOn = body.getAttribute('data-on');
    var nowOn = sum.on ? '1' : '0';
    if (wasOn === nowOn) {
      /* 入力中（同期コード入力など）は本文を作り直さない */
      try {
        var rn = sec.getRootNode ? sec.getRootNode() : null;
        var act = (rn && rn.activeElement) || document.activeElement;
        if (act && body.contains && body.contains(act)) return;
      } catch (_) {}
    }
    body.innerHTML = syncBodyHtml();
    body.setAttribute('data-on', nowOn);
  }
  function updateSyncCardDom() {
    clearTimeout(syncUiTimer);
    var root = findRoot();
    if (!root) return;
    var sec = root.querySelector('#' + SYNC_CARD_ID);
    if (!sec) return;
    renderSyncBody(sec);
  }
  function onSyncCardClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var startB = t.closest('[data-cmel-sync-start]');
    var joinB = t.closest('[data-cmel-sync-join]');
    var copyB = t.closest('[data-cmel-sync-copy]');
    var nowB = t.closest('[data-cmel-sync-now]');
    var offB = t.closest('[data-cmel-sync-off]');
    if (startB) {
      e.preventDefault(); e.stopPropagation();
      var k = genSyncKey();
      try { localStorage.setItem(SYNC_KEY_STORE, k); localStorage.removeItem(SYNC_STATE_STORE); } catch (_) { toast('この端末では保存できません（ブラウザの保存が無効）'); return; }
      ensureSyncWatchers();
      updateSyncCardDom();
      toast('☁️ 同期を始めました（アップロード中…）');
      syncNow({ reason: 'start' }).then(function (ok) {
        toast(ok ? '☁️ 同期を始めました。他の端末は「リンクをコピー」でつなげます' : '⚠️ 同期を始めましたが通信できませんでした（あとで自動再試行）');
      });
      return;
    }
    if (joinB) {
      e.preventDefault(); e.stopPropagation();
      var sec = joinB.closest ? joinB.closest('.cmelSync') : null;
      var inp = sec ? sec.querySelector('[data-cmel-sync-input]') : null;
      var v = inp ? trim(inp.value) : '';
      if (!SYNC_KEY_RE.test(v)) { toast('同期コードの形式が正しくありません（16〜80文字の英数字・_・-）'); return; }
      try { localStorage.setItem(SYNC_KEY_STORE, v); localStorage.removeItem(SYNC_STATE_STORE); } catch (_) { toast('この端末では保存できません'); return; }
      ensureSyncWatchers();
      updateSyncCardDom();
      toast('☁️ 同期コードで接続しました（同期中…）');
      syncNow({ reason: 'join' }).then(function (ok) {
        toast(ok ? '☁️ 接続しました。除外・応募済みを同期しました' : '⚠️ 接続しましたが通信できませんでした（あとで自動再試行）');
      });
      return;
    }
    if (copyB) {
      e.preventDefault(); e.stopPropagation();
      var key = getSyncKey();
      if (!key) return;
      var link = SYNC_LINK_BASE + key;
      copyText(link).then(function (ok) {
        if (ok) toast('🔗 他の端末用リンクをコピーしました（MacBookで開いてね）');
        else toast('コピーできませんでした。もう一度お試しください');
      });
      return;
    }
    if (nowB) {
      e.preventDefault(); e.stopPropagation();
      toast('☁️ 同期中…');
      syncNow({ reason: 'manual' }).then(function (ok) {
        toast(ok ? '☁️ 同期しました' : '⚠️ 同期できませんでした（通信環境を確認してね）');
      });
      return;
    }
    if (offB) {
      e.preventDefault(); e.stopPropagation();
      if (!syncArmed) {
        syncArmed = true;
        updateSyncCardDom();
        clearTimeout(syncArmTimer);
        syncArmTimer = setTimeout(function () { syncArmed = false; updateSyncCardDom(); }, 4000);
        return;
      }
      syncArmed = false;
      clearTimeout(syncArmTimer);
      try { localStorage.removeItem(SYNC_KEY_STORE); localStorage.removeItem(SYNC_STATE_STORE); } catch (_) {}
      updateSyncCardDom();
      toast('同期を切りました（端末内の除外・応募済みはそのまま残ります）');
    }
  }

  /* ---------------- clipboard / toast ---------------- */

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      try { ta.setSelectionRange(0, text.length); } catch (_) {}
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
      document.body.removeChild(ta);
      return ok;
    } catch (_) { return false; }
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function findRoot() {
    var kids = document.body ? document.body.children : [];
    for (var i = 0; i < kids.length; i++) if (kids[i].shadowRoot) return kids[i].shadowRoot;
    return null;
  }

  function toast(msg) {
    var root = findRoot();
    if (!root) return;
    var el = root.querySelector('#' + TOAST_ID);
    if (!el) {
      el = document.createElement('div');
      el.id = TOAST_ID;
      el.className = 'cmelToast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      root.appendChild(el);
    }
    el.textContent = msg;
    // 表示し直しでもアニメーションが効くように一度外す
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2800);
  }

  function openUrl(u) {
    if (!/^https?:\/\//i.test(u || '')) return null;
    try { return window.open(u, '_blank', 'noopener,noreferrer'); } catch (_) { return null; }
  }

  /* ---------------- コピー文面 ---------------- */

  function shortName(n) { n = trim(n); return n.length > 70 ? n.slice(0, 70) + '…' : n; }

  function xText(f, p) {
    var tpl = trim(p && p.memo);
    if (tpl) {
      return tpl
        .replace(/\{商品名\}/g, shortName(f.name))
        .replace(/\{店舗\}/g, trim(f.store))
        .replace(/\{タイトル\}/g, TITLE_NAMES[f.title] || '');
    }
    return '【応募】' + shortName(f.name) + ' の抽選に応募希望です！よろしくお願いします。';
  }

  function addrText(p) {
    var lines = [];
    var name = [trim(p.last), trim(p.first)].filter(Boolean).join(' ');
    var kana = [trim(p.kanaLast), trim(p.kanaFirst)].filter(Boolean).join(' ');
    if (name) lines.push('氏名：' + name);
    if (kana) lines.push('フリガナ：' + kana);
    var zip = trim(p.postal).replace(/^〒/, '');
    if (zip) lines.push('〒' + zip);
    if (trim(p.address)) lines.push('住所：' + trim(p.address));
    if (trim(p.tel)) lines.push('電話番号：' + trim(p.tel));
    if (trim(p.email)) lines.push('メール：' + trim(p.email));
    if (trim(p.x)) lines.push('X：' + trim(p.x));
    return lines.join('\n');
  }

  /* ---------------- style ---------------- */

  var CSS =
    '.cmelProf{background:#fffdf8;border:1px solid #e6d9be;border-radius:16px;box-shadow:0 4px 12px #57400009;margin:0 0 10px;color:#14111b;overflow:hidden}' +
    '.cmelProf .cmelFold{margin:0}' +
    '.cmelProf .cmelSum{list-style:none;display:flex;align-items:center;gap:8px;padding:10px 12px;cursor:pointer;min-height:0;background:transparent;border:0}' +
    '.cmelProf .cmelSum::-webkit-details-marker{display:none}' +
    '.cmelProf .cmelSum::marker{content:""}' +
    '.cmelProf .cmelIc{flex:none;font-size:15px;line-height:1}' +
    '.cmelProf .cmelTtl{flex:1;min-width:0;display:flex;flex-direction:column;text-align:left}' +
    '.cmelProf .cmelTtl b{font-size:13px;font-weight:800;line-height:1.4;letter-spacing:.01em}' +
    '.cmelProf .cmelTtl small{font-size:10px;line-height:1.4;color:#77694f;font-weight:600;margin:0}' +
    '.cmelProf .cmelState{flex:none;font-size:10px;font-weight:800;border-radius:999px;padding:2px 8px;background:#eee9df;color:#6d6455;line-height:1.4;white-space:nowrap}' +
    '.cmelProf .cmelState.ok{background:#d9f2e6;color:#0b6b4f}' +
    '.cmelProf .cmelChev{flex:none;font-size:12px;color:#77694f;transition:transform .15s;display:inline-block;line-height:1}' +
    '.cmelProf details[open] .cmelChev{transform:rotate(180deg)}' +
    '.cmelProf .cmelBody{padding:0 12px 12px;border-top:1px solid #f0e6d2}' +
    '.cmelProf .cmelNote{margin:8px 0;font-size:10px;line-height:1.5;color:#6d6455;font-weight:700}' +
    '.cmelProf .cmelGrid{display:grid;grid-template-columns:1fr 1fr;gap:8px}' +
    '.cmelProf .cmelGrid label{display:flex;flex-direction:column;gap:3px;font-size:10px;font-weight:800;color:#5a5142;min-width:0;margin:0;cursor:default}' +
    '.cmelProf .cmelGrid label.wide{grid-column:1 / -1}' +
    '.cmelProf .cmelIn{display:block;width:100%;min-width:0;max-width:100%;box-sizing:border-box;background:#fff!important;border:1px solid #e0d5bd!important;border-radius:8px!important;padding:7px 8px!important;font-size:16px!important;line-height:1.25;font-weight:600;color:#14111b;font-family:inherit;min-height:0!important;height:auto;margin:0!important}' +
    '.cmelProf textarea.cmelIn{font-size:14px!important;min-height:56px;resize:vertical;line-height:1.45}' +
    '.cmelProf .cmelIn:focus{outline:2px solid #8b5cf6;border-color:#8b5cf6!important}' +
    '.cmelProf .cmelOps{display:flex;gap:8px;margin-top:10px;align-items:center}' +
    '.cmelProf .cmelSave{flex:1;border:none!important;border-radius:999px!important;padding:10px 14px!important;font-size:13px!important;font-weight:800;color:#fff!important;background:linear-gradient(125deg,#8b5cf6,#5b21b6)!important;box-shadow:0 5px 12px #6627de33!important;min-height:0!important;line-height:1.3}' +
    '.cmelProf .cmelClear{flex:none;border-radius:999px!important;padding:8px 12px!important;font-size:11px!important;font-weight:800;border:1px solid #d9cbb0!important;background:#fffaf0!important;color:#2b2733!important;min-height:0!important;line-height:1.2;box-shadow:none}' +
    '.cmelProf .cmelClear.armed{border-color:#e0685f!important;color:#b42318!important;background:#fdeceb!important}' +
    '.ltpage .ltFeedFoot{flex-wrap:wrap;align-items:center;row-gap:6px}' +
    '.cmelBtns{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:6px;flex:1 1 100%;min-width:0}' +
    '.cmelKind{font-size:9.5px;font-weight:800;color:#6d6455;background:#f3ecdc;border:1px solid #e6d9be;border-radius:999px;padding:2px 8px;line-height:1.4;margin-right:auto;white-space:nowrap}' +
    '.cmelBtn{border:1px solid #c9b98f!important;background:#fffaf0!important;color:#2b2733!important;border-radius:999px!important;padding:5px 11px!important;font-size:10.5px!important;font-weight:800;line-height:1.2!important;min-height:0!important;box-shadow:none!important;white-space:nowrap;touch-action:manipulation}' +
    '.cmelBtn.primary{background:linear-gradient(125deg,#8b5cf6,#5b21b6)!important;border-color:transparent!important;color:#fff!important}' +
    '.cmelProf .cmelProfChips{padding:0 12px 10px;min-width:0}' +
    '.cmelProf .cmelProfChips[hidden]{display:none}' +
    '.cmelChipsTtl{display:block;font-size:9.5px;font-weight:800;color:#77694f;line-height:1.5;margin:0 0 5px;text-align:left}' +
    '.cmelChips{display:flex;flex-wrap:wrap;gap:5px;min-width:0}' +
    '.cmelChip{display:inline-flex;align-items:center;justify-content:center;border:1px solid #c9b98f!important;background:#fffaf0!important;color:#2b2733!important;border-radius:999px!important;padding:6px 12px!important;font-size:11.5px!important;font-weight:800;line-height:1.2!important;min-height:0!important;box-shadow:none!important;white-space:nowrap;touch-action:manipulation;cursor:pointer;font-family:inherit}' +
    '.cmelChip:active{transform:scale(.95)}' +
    '.cmelChip.copied{background:#0b6b4f!important;border-color:#0b6b4f!important;color:#fff!important}' +
    '.cmelPanel{flex:1 1 100%;box-sizing:border-box;margin:6px 0 2px;padding:9px 10px 10px;border:1px solid #e6d9be;border-radius:12px;background:#faf6ec;min-width:0}' +
    '.cmelPanel[hidden]{display:none}' +
    '.cmelPanel .cmelChips{gap:6px}' +
    '.cmelPanelFoot{display:flex;justify-content:flex-end;margin-top:8px}' +
    '.cmelPanelAll{border:1px solid #d9cbb0!important;background:#fff!important;color:#6d6455!important;border-radius:999px!important;padding:4px 10px!important;font-size:10px!important;font-weight:800;line-height:1.2!important;min-height:0!important;box-shadow:none!important;white-space:nowrap;cursor:pointer}' +
    '.cmelPanelHint{display:block;font-size:10.5px;font-weight:700;color:#6d6455;line-height:1.5}' +
    '.cmelStoreBtn{border:1px solid #d9cbb0!important;background:#f6f2e9!important;color:#6d6455!important;border-radius:999px!important;padding:5px 11px!important;font-size:10px!important;font-weight:800;line-height:1.2!important;min-height:0!important;box-shadow:none!important;white-space:nowrap;cursor:pointer;touch-action:manipulation}' +
    '.cmelStoreBar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 10px;padding:7px 10px;border:1px dashed #b8a8e0;border-radius:12px;background:#f4f0fb;color:#4b2f8a;font-size:10.5px;font-weight:800;line-height:1.4}' +
    '.cmelStoreBar[hidden]{display:none}' +
    '.cmelStoreTxt{flex:1;min-width:0}' +
    '.cmelStoreToggle{flex:none;border:1px solid #8b5cf6!important;background:#fff!important;color:#5b21b6!important;border-radius:999px!important;padding:4px 10px!important;font-size:10px!important;font-weight:800;line-height:1.2!important;min-height:0!important;box-shadow:none!important;white-space:nowrap;cursor:pointer}' +
    '.cmelStoreList{flex:1 1 100%;display:flex;flex-wrap:wrap;gap:6px;min-width:0}' +
    '.cmelStoreList[hidden]{display:none}' +
    '.cmelStoreChip{display:inline-flex;align-items:center;gap:6px;max-width:100%;min-width:0;border:1px solid #c9b8ec!important;background:#fff!important;color:#2b2733!important;border-radius:12px!important;padding:5px 9px!important;font-size:10.5px!important;font-weight:800;line-height:1.3!important;min-height:0!important;box-shadow:none!important;cursor:pointer;text-align:left;font-family:inherit}' +
    '.cmelStoreName{min-width:0;overflow-wrap:anywhere;word-break:break-word}' +
    '.cmelStoreX{flex:none;color:#b42318;font-weight:800;white-space:nowrap}' +
    '.cmelStoreOn .ltFeedCard[data-cmel-storehide="1"]{display:none!important}' +
    '.cmelToast{position:fixed;left:50%;bottom:calc(150px + env(safe-area-inset-bottom,0px));transform:translate(-50%,8px);max-width:calc(100vw - 32px);width:max-content;box-sizing:border-box;background:#14111b;color:#fff;font-size:12px;font-weight:700;line-height:1.5;padding:10px 14px;border-radius:12px;box-shadow:0 8px 24px #00000040;z-index:9999;opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;text-align:center;overflow-wrap:anywhere;word-break:break-word}' +
    '.cmelToast.show{opacity:1;transform:translate(-50%,0)}' +
    '.cmelWarn{display:inline-flex;align-items:center;gap:3px;font-size:10px;font-weight:800;color:#8a1c13;background:#fdeceb;border:1px solid #e9b1ab;border-radius:999px;padding:2px 8px;line-height:1.45;white-space:nowrap}' +
    '.cmelHistBar{display:flex;align-items:center;gap:8px;margin:0 0 10px;padding:7px 10px;border:1px dashed #e0b46a;border-radius:12px;background:#fff8e6;color:#7a4b00;font-size:10.5px;font-weight:800;line-height:1.4}' +
    '.cmelHistBar[hidden]{display:none}' +
    '.cmelHistTxt{flex:1;min-width:0}' +
    '.cmelHistToggle{flex:none;border:1px solid #d9a441!important;background:#fff!important;color:#7a4b00!important;border-radius:999px!important;padding:4px 10px!important;font-size:10px!important;font-weight:800;line-height:1.2!important;min-height:0!important;box-shadow:none!important;white-space:nowrap;cursor:pointer}' +
    '.cmelHistToggle[aria-pressed="true"]{background:#7a4b00!important;border-color:#7a4b00!important;color:#fff!important}' +
    '.cmelHistOn .ltFeedCard[data-cmel-hist="1"]{display:none!important}' +
    '.cmelSync{background:#f7fbff;border:1px solid #cfe1f5;border-radius:16px;box-shadow:0 4px 12px #0b4a6f09;margin:0 0 10px;color:#14111b;overflow:hidden}' +
    '.cmelSync .cmelFold{margin:0}' +
    '.cmelSync .cmelSum{list-style:none;display:flex;align-items:center;gap:8px;padding:10px 12px;cursor:pointer;min-height:0;background:transparent;border:0}' +
    '.cmelSync .cmelSum::-webkit-details-marker{display:none}' +
    '.cmelSync .cmelSum::marker{content:""}' +
    '.cmelSync .cmelIc{flex:none;font-size:15px;line-height:1}' +
    '.cmelSync .cmelTtl{flex:1;min-width:0;display:flex;flex-direction:column;text-align:left}' +
    '.cmelSync .cmelTtl b{font-size:13px;font-weight:800;line-height:1.4;letter-spacing:.01em}' +
    '.cmelSync .cmelTtl small{font-size:10px;line-height:1.4;color:#4c6a86;font-weight:600;margin:0}' +
    '.cmelSync .cmelState{flex:none;font-size:10px;font-weight:800;border-radius:999px;padding:2px 8px;background:#e6eef6;color:#51657a;line-height:1.4;white-space:nowrap}' +
    '.cmelSync .cmelState.ok{background:#d9f2e6;color:#0b6b4f}' +
    '.cmelSync .cmelChev{flex:none;font-size:12px;color:#4c6a86;transition:transform .15s;display:inline-block;line-height:1}' +
    '.cmelSync details[open] .cmelChev{transform:rotate(180deg)}' +
    '.cmelSync .cmelBody{padding:0 12px 12px;border-top:1px solid #dce9f5}' +
    '.cmelSync .cmelNote{margin:8px 0;font-size:10px;line-height:1.5;color:#3d5a73;font-weight:700}' +
    '.cmelSync .cmelSyncMeta{margin:0 0 8px;font-size:10.5px;font-weight:800;color:#234b67;line-height:1.5}' +
    '.cmelSync .cmelSyncMeta.warn{color:#b42318}' +
    '.cmelSync .cmelSyncOps{display:flex;flex-wrap:wrap;gap:6px;min-width:0}' +
    '.cmelSync .cmelSyncBtn{border:1px solid #a9c6e0!important;background:#fff!important;color:#1d3f5c!important;border-radius:999px!important;padding:7px 12px!important;font-size:11px!important;font-weight:800;line-height:1.2!important;min-height:0!important;box-shadow:none!important;white-space:nowrap;touch-action:manipulation;cursor:pointer;font-family:inherit}' +
    '.cmelSync .cmelSyncBtn.primary{background:linear-gradient(125deg,#2f8fd6,#1d5fa7)!important;border-color:transparent!important;color:#fff!important}' +
    '.cmelSync .cmelSyncBtn.warn{border-color:#e9b1ab!important;color:#b42318!important;background:#fff7f6!important}' +
    '.cmelSync .cmelSyncBtn.warn.armed{background:#fdeceb!important}' +
    '.cmelSync .cmelSyncBtn:active{transform:scale(.96)}' +
    '.cmelSync .cmelSyncJoin{display:flex;gap:6px;align-items:center;min-width:0}' +
    '.cmelSync .cmelSyncIn{flex:1;min-width:0;display:block;box-sizing:border-box;background:#fff!important;border:1px solid #b9d0e4!important;border-radius:8px!important;padding:7px 8px!important;font-size:16px!important;line-height:1.25;font-weight:600;color:#14111b;font-family:inherit;min-height:0!important;height:auto;margin:0!important}' +
    '.cmelSync .cmelSyncIn:focus{outline:2px solid #2f8fd6;border-color:#2f8fd6!important}';

  function ensureStyle(root) {
    if (root.querySelector('#' + STYLE_ID)) return;
    var st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = CSS;
    root.appendChild(st);
  }

  /* ---------------- マイプロフカード ---------------- */

  function inputHtml(key, label, type, placeholder, wide, extra) {
    var v = currentProfile()[key] || '';
    return '<label class="' + (wide ? 'wide' : '') + '"><span>' + esc(label) + '</span>' +
      '<input class="cmelIn" type="' + type + '" data-cmel-f="' + key + '" aria-label="' + esc(label) + '" value="' + esc(v) + '"' +
      ' placeholder="' + esc(placeholder) + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"' + (extra ? ' ' + extra : '') + '></label>';
  }
  function textareaHtml(key, label, placeholder) {
    var v = currentProfile()[key] || '';
    return '<label class="wide"><span>' + esc(label) + '</span>' +
      '<textarea class="cmelIn" rows="2" data-cmel-f="' + key + '" aria-label="' + esc(label) + '" placeholder="' + esc(placeholder) + '" spellcheck="false">' + esc(v) + '</textarea></label>';
  }

  function buildProfileCard() {
    var sec = document.createElement('section');
    sec.className = 'cmelProf';
    sec.id = CARD_ID;
    sec.setAttribute('aria-label', '応募用マイプロフ');
    var ok = hasAny(getSaved());
    sec.innerHTML =
      '<details class="cmelFold"' + (profOpen ? ' open' : '') + '>' +
        '<summary class="cmelSum">' +
          '<span class="cmelIc" aria-hidden="true">⚡</span>' +
          '<span class="cmelTtl"><b>応募用マイプロフ</b><small>この端末のみ保存・友達や外部に送信しません</small></span>' +
          '<span class="cmelState' + (ok ? ' ok' : '') + '" data-cmel-state="1">' + (ok ? '登録済み' : '未登録') + '</span>' +
          '<span class="cmelChev" aria-hidden="true">▾</span>' +
        '</summary>' +
        '<div class="cmelBody">' +
          '<p class="cmelNote">※この端末の中だけに保存されます。友達や外部には送信されません。</p>' +
          '<div class="cmelGrid">' +
            inputHtml('last', '姓', 'text', '山田') +
            inputHtml('first', '名', 'text', '太郎') +
            inputHtml('kanaLast', 'セイ', 'text', 'ヤマダ') +
            inputHtml('kanaFirst', 'メイ', 'text', 'タロウ') +
            inputHtml('postal', '郵便番号', 'text', '000-0000', false, 'inputmode="numeric"') +
            inputHtml('tel', '電話番号', 'tel', '090-0000-0000', false, 'inputmode="tel"') +
            inputHtml('address', '住所', 'text', '都道府県・市区町村・番地・建物', true) +
            inputHtml('email', 'メールアドレス', 'email', 'example@example.com', true, 'inputmode="email"') +
            inputHtml('x', 'Xハンドル（任意）', 'text', '@example', true) +
            inputHtml('memberNo', 'ふるいち会員番号（任意）', 'text', '1234567890', true) +
            inputHtml('playerId', 'プレイヤーID（任意）', 'text', '1234567890', true) +
            textareaHtml('memo', '定型リプ文・メモ（任意）', '例：【応募】{商品名} 抽選希望です！よろしくお願いします。') +
          '</div>' +
          '<div class="cmelOps">' +
            '<button type="button" class="cmelSave" data-cmel-save="1">保存</button>' +
            '<button type="button" class="cmelClear' + (clearArmed ? ' armed' : '') + '" data-cmel-clear="1">' + (clearArmed ? 'もう一度押すと消去' : 'すべて消去') + '</button>' +
          '</div>' +
        '</div>' +
      '</details>' +
      '<div class="cmelProfChips" data-cmel-profchips="1" hidden></div>';

    var fold = sec.querySelector('details');
    fold.addEventListener('toggle', function () { profOpen = !!fold.open; }, true);

    sec.addEventListener('input', function (e) {
      var el = e.target;
      if (!el || !el.getAttribute || !el.getAttribute('data-cmel-f')) return;
      draft = collectValues(sec);
    });

    sec.addEventListener('click', function (e) {
      var chipEl = e.target.closest ? e.target.closest('[data-cmel-copy]') : null;
      var saveBtn = e.target.closest ? e.target.closest('[data-cmel-save]') : null;
      var clrBtn = e.target.closest ? e.target.closest('[data-cmel-clear]') : null;
      if (chipEl) {
        e.preventDefault(); e.stopPropagation();
        onCopyChip(chipEl);
      } else if (saveBtn) {
        e.preventDefault(); e.stopPropagation();
        doSave(sec);
      } else if (clrBtn) {
        e.preventDefault(); e.stopPropagation();
        onClear(sec, clrBtn);
      }
    });
    renderProfChips(sec);
    return sec;
  }

  /* マイプロフカードの個別コピーチップ（登録済みの項目だけ表示） */
  function renderProfChips(sec) {
    var wrap = sec.querySelector('[data-cmel-profchips]');
    if (!wrap) return;
    var p = getSaved();
    var html = '';
    for (var i = 0; i < PROF_CHIP_ITEMS.length; i++) {
      if (copyValue(PROF_CHIP_ITEMS[i].key, p)) html += chipBtn(PROF_CHIP_ITEMS[i], '');
    }
    if (!html) { wrap.hidden = true; wrap.innerHTML = ''; return; }
    wrap.hidden = false;
    wrap.innerHTML = '<span class="cmelChipsTtl">1タップで1項目だけコピー</span><span class="cmelChips">' + html + '</span>';
  }

  function collectValues(sec) {
    var o = {};
    var els = sec.querySelectorAll('[data-cmel-f]');
    for (var i = 0; i < els.length; i++) o[els[i].getAttribute('data-cmel-f')] = trim(els[i].value);
    return o;
  }

  function syncChip(sec) {
    var chip = sec.querySelector('[data-cmel-state]');
    if (!chip) return;
    var ok = hasAny(getSaved());
    chip.textContent = ok ? '登録済み' : '未登録';
    chip.classList.toggle('ok', ok);
  }

  function doSave(sec) {
    var vals = collectValues(sec);
    var obj = { v: 1, savedAt: new Date().toISOString() };
    for (var i = 0; i < FIELDS.length; i++) obj[FIELDS[i]] = vals[FIELDS[i]] || '';
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(obj));
    } catch (_) {
      toast('保存できませんでした（ブラウザの保存が無効になっています）');
      return;
    }
    saved = obj;
    draft = null;
    syncChip(sec);
    renderProfChips(sec);
    refreshPanels();
    toast('マイプロフを保存しました（この端末だけ）');
  }

  function onClear(sec, btn) {
    if (!clearArmed) {
      clearArmed = true;
      btn.textContent = 'もう一度押すと消去';
      btn.classList.add('armed');
      clearTimeout(clearTimer);
      clearTimer = setTimeout(function () {
        clearArmed = false;
        var b = sec.querySelector('[data-cmel-clear]');
        if (b) { b.textContent = 'すべて消去'; b.classList.remove('armed'); }
      }, 3500);
      return;
    }
    clearArmed = false;
    clearTimeout(clearTimer);
    saved = {};
    draft = {};
    try { localStorage.removeItem(PROFILE_KEY); } catch (_) {}
    var els = sec.querySelectorAll('[data-cmel-f]');
    for (var i = 0; i < els.length; i++) els[i].value = '';
    draft = null;
    syncChip(sec);
    renderProfChips(sec);
    refreshPanels();
    btn.textContent = 'すべて消去';
    btn.classList.remove('armed');
    toast('マイプロフを消去しました');
  }

  function openProfile() {
    profOpen = true;
    var root = findRoot();
    if (!root) return;
    var sec = root.querySelector('#' + CARD_ID);
    if (!sec) return;
    var fold = sec.querySelector('details');
    if (fold) fold.open = true;
    try { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (_) { sec.scrollIntoView(); }
    var first = sec.querySelector('input[data-cmel-f]');
    if (first) { try { first.focus({ preventScroll: true }); } catch (_) {} }
  }

  /* ---------------- 抽選カードのボタン ---------------- */

  function histBadgeHtml(need) {
    return need ? '<span class="cmelWarn" data-cmel-hist-badge="1" aria-label="購入履歴が必要な抽選">⚠️ 購入履歴必要</span>' : '';
  }

  function doStoreExclude(id, f) {
    if (!f) f = feedById()[id];
    if (!f) return;
    var st = trim(f.store);
    if (!st) { toast('店舗名が未確認のため店ごと除外できません'); return; }
    var skey = normStore(st);
    var slist = loadExcludedStores().slice();
    if (slist.indexOf(skey) < 0) slist.push(skey);
    saveExcludedStores(slist);
    var sroot = findRoot();
    var smain = sroot ? sroot.querySelector('main') : null;
    if (smain) updateStoreBar(smain);
    toast('「' + st + '」を店ごと除外しました（上部の「除外店」バーから解除できます）');
    scheduleSyncSoon(160);
  }
  function onStoreBtnClick(e) {
    var b = e.currentTarget;
    e.preventDefault();
    e.stopPropagation();
    if (b) doStoreExclude(b.getAttribute('data-cmel-storeid'));
  }

  function doCopyAll(id) {
    var f = feedById()[id];
    if (!f) return;
    var pr = currentProfile();
    if (!hasAny(pr)) {
      openProfile();
      toast('先に「⚡ 応募用マイプロフ」を入力して保存してね');
      return;
    }
    copyText(addrText(pr)).then(function (ok) {
      if (ok) toast('住所・連絡先をまとめてコピーしました');
      else toast('コピーできませんでした。マイプロフを開いて手動でコピーしてね');
    });
  }

  function onCardButton(e) {
    var b = e.target && e.target.closest ? e.target.closest('button[data-cmel-act]') : null;
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    var act = b.getAttribute('data-cmel-act');
    var id = b.getAttribute('data-cmel-id');
    var f = feedById()[id];
    if (!f) return;

    if (act === 'open') {
      openUrl(f.url);
      return;
    }
    if (act === 'panel') {
      var pr0 = currentProfile();
      if (!hasAny(pr0)) {
        openProfile();
        toast('先に「⚡ 応募用マイプロフ」を入力して保存してね');
        return;
      }
      var cardEl = b.closest ? b.closest('.ltFeedCard') : null;
      var panelEl = cardEl ? cardEl.querySelector('.cmelPanel') : null;
      if (!panelEl) return;
      var willOpen = panelEl.hidden;
      panelEl.hidden = !willOpen;
      openPanels[id] = willOpen;
      b.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      if (willOpen) { try { panelEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) {} }
      return;
    }
    if (act === 'store') {
      doStoreExclude(id, f);
      return;
    }    var kind = detectKind(f);
    if (act === 'x') {
      var p = currentProfile();
      var text = xText(f, p);
      openUrl(f.url); // タップ直後（同期）に新タブを開く
      copyText(text).then(function (ok) {
        if (ok) toast('定型文をコピーしました → Xでリポスト・返信して応募してね');
        else toast('コピーできませんでした。マイプロフの定型リプ文を確認してね');
      });
      return;
    }
    if (act === 'addr') {
      doCopyAll(id);
    }
  }

  /* 抽選カード内の個別コピーパネル */
  function cardPanelHtml(id, kind) {
    var p = currentProfile();
    var f = kind === 'x' ? feedById()[id] : null;
    var items = CARD_CHIP_ITEMS.slice();
    if (kind === 'x') items = items.concat(CARD_X_EXTRA);
    var chips = '';
    for (var i = 0; i < items.length; i++) {
      if (copyValue(items[i].key, p, f)) chips += chipBtn(items[i], id);
    }
    if (!chips) return '<span class="cmelPanelHint">先に「⚡ 応募用マイプロフ」を入力して保存してね</span>';
    var out = '<span class="cmelChipsTtl">1タップで1項目だけコピー</span><span class="cmelChips">' + chips + '</span>';
    if (kind !== 'x') {
      out += '<span class="cmelPanelFoot"><button type="button" class="cmelPanelAll" data-cmel-copyall="1" data-cmel-id="' + esc(id) + '">📋 全部まとめてコピー</button></span>';
    }
    return out;
  }

  function onPanelClick(e) {
    var chipEl = e.target && e.target.closest ? e.target.closest('[data-cmel-copy]') : null;
    if (chipEl) { e.preventDefault(); e.stopPropagation(); onCopyChip(chipEl); return; }
    var allEl = e.target && e.target.closest ? e.target.closest('[data-cmel-copyall]') : null;
    if (allEl) { e.preventDefault(); e.stopPropagation(); doCopyAll(allEl.getAttribute('data-cmel-id')); }
  }

  function buildCardPanel(id, kind) {
    var el = document.createElement('div');
    el.className = 'cmelPanel';
    el.setAttribute('data-cmel-panel', id);
    el.hidden = !openPanels[id];
    el.innerHTML = cardPanelHtml(id, kind);
    el.addEventListener('click', onPanelClick);
    return el;
  }

  function refreshPanels() {
    var root = findRoot();
    if (!root) return;
    var panels = root.querySelectorAll('.cmelPanel[data-cmel-panel]');
    for (var i = 0; i < panels.length; i++) {
      var id = panels[i].getAttribute('data-cmel-panel');
      var f = feedById()[id];
      panels[i].innerHTML = cardPanelHtml(id, f ? detectKind(f) : 'web');
    }
  }

  function syncCards(main) {
    var byId = feedById();
    var cards = main.querySelectorAll('.ltFeedCard[data-ltcard]');
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      if (card.querySelector('.cmelBtns')) continue;
      var foot = card.querySelector('.ltFeedFoot');
      if (!foot) continue;
      var id = card.getAttribute('data-ltcard');
      var f = byId[id];
      var kind = f ? detectKind(f) : 'web';
      var hi = f ? needPurchaseHistory(f) : { need: false };
      card.setAttribute('data-cmel-hist', hi.need ? '1' : '0');
      var btns = document.createElement('span');
      btns.className = 'cmelBtns';
      btns.setAttribute('data-cmel-for', id);
      var html = histBadgeHtml(hi.need) + '<span class="cmelKind">' + esc(KIND_LABEL[kind] || 'Web抽選') + '</span>';
      var exp = openPanels[id] ? 'true' : 'false';
      if (kind === 'x') {
        html += '<button type="button" class="cmelBtn primary" data-cmel-act="x" data-cmel-id="' + esc(id) + '" aria-label="' + esc(KIND_LABEL[kind]) + '：定型文をコピーして応募ページを開く">📋 定型文コピーして開く</button>';
        html += '<button type="button" class="cmelBtn" data-cmel-act="panel" data-cmel-id="' + esc(id) + '" aria-expanded="' + exp + '" aria-label="' + esc(KIND_LABEL[kind]) + '：姓名・X・定型文などを1項目ずつコピー">📋 項目コピー</button>';
      } else {
        html += '<button type="button" class="cmelBtn primary" data-cmel-act="panel" data-cmel-id="' + esc(id) + '" aria-expanded="' + exp + '" aria-label="' + esc(KIND_LABEL[kind]) + '：姓名・住所・電話などを1項目ずつコピー">📋 項目コピー</button>';
        if (f && /^https?:\/\//i.test(f.url || '')) {
          html += '<button type="button" class="cmelBtn" data-cmel-act="open" data-cmel-id="' + esc(id) + '" aria-label="' + esc(KIND_LABEL[kind]) + '：応募ページを開く">⚡ 開く</button>';
        }
      }
      btns.innerHTML = html;
      btns.addEventListener('click', onCardButton);
      var dis = foot.querySelector('.ltDismissBtn');
      if (dis && dis.parentNode === foot) foot.insertBefore(btns, dis);
      else foot.appendChild(btns);
      /* 既存の「× 受けない」の隣に「× 店ごと受けない」を小さく並べる */
      if (f && trim(f.store)) {
        var sbtn = document.createElement('button');
        sbtn.type = 'button';
        sbtn.className = 'cmelStoreBtn';
        sbtn.setAttribute('data-cmel-act', 'store');
        sbtn.setAttribute('data-cmel-storeid', id);
        sbtn.setAttribute('aria-label', esc(trim(f.store)) + 'のカードを店ごと除外');
        sbtn.textContent = '× 店ごと受けない';
        sbtn.addEventListener('click', onStoreBtnClick);
        if (dis && dis.parentNode === foot) foot.insertBefore(sbtn, dis);
        else foot.appendChild(sbtn);
      }
      if (!card.querySelector('.cmelPanel')) card.appendChild(buildCardPanel(id, kind));
    }
  }

  /* ---------------- 購入履歴バー（件数表示＋隠すトグル） ---------------- */

  function applyHistFilter() {
    var root = findRoot();
    if (!root) return;
    var main = root.querySelector('main');
    if (!main) return;
    main.classList.toggle('cmelHistOn', !!histHidden);
  }

  function buildHistBar() {
    var bar = document.createElement('div');
    bar.className = 'cmelHistBar';
    bar.id = HIST_BAR_ID;
    bar.setAttribute('role', 'note');
    bar.innerHTML =
      '<span class="cmelHistTxt"><span aria-hidden="true">⚠️</span> 購入履歴が必要な抽選：<b data-cmel-hist-count="1">0</b>件</span>' +
      '<button type="button" class="cmelHistToggle" data-cmel-hist-toggle="1" aria-pressed="' + (histHidden ? 'true' : 'false') + '">' + (histHidden ? '表示する' : '隠す') + '</button>';
    bar.hidden = true;
    bar.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-cmel-hist-toggle]') : null;
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      histHidden = !histHidden;
      b.setAttribute('aria-pressed', histHidden ? 'true' : 'false');
      b.textContent = histHidden ? '表示する' : '隠す';
      applyHistFilter();
    });
    return bar;
  }

  function updateHistBar(main) {
    var bar = main.querySelector('#' + HIST_BAR_ID);
    if (!bar) return;
    var cards = main.querySelectorAll('.ltFeedCard[data-ltcard]');
    var total = 0, flagged = 0;
    for (var i = 0; i < cards.length; i++) {
      total++;
      if (cards[i].getAttribute('data-cmel-hist') === '1') flagged++;
    }
    var cnt = bar.querySelector('[data-cmel-hist-count]');
    if (cnt) cnt.textContent = String(flagged);
    bar.hidden = !(total > 0 && flagged > 0);
    applyHistFilter();
  }

  /* ---------------- placement / observer ---------------- */

  function isTarget() {
    try {
      var u = new URLSearchParams(location.search);
      if (Number(u.get('cm')) !== 32) return false;
      if (u.get('archive') === '1' || u.get('sources') === '1') return false;
      return true;
    } catch (_) { return false; }
  }

  function refresh() {
    if (!isTarget()) return;
    var root = findRoot();
    if (!root) return;
    var app = root.querySelector('#app');
    if (!app) return;
    var main = app.querySelector('main');
    if (!main) return;
    ensureStyle(root);

    // マイプロフカード（未設置なら、プッシュ通知カードの直後 → なければ header の直後へ）
    if (!main.querySelector('#' + CARD_ID)) {
      var card = buildProfileCard();
      var push = main.querySelector('#cmPushCard');
      if (push && push.parentNode === main) push.insertAdjacentElement('afterend', card);
      else {
        var header = main.querySelector(':scope > header') || main.querySelector('header');
        if (header && header.parentNode === main) header.insertAdjacentElement('afterend', card);
        else main.insertBefore(card, main.firstChild);
      }
    }
    syncCards(main);

    // ☁️ 端末間の同期カード（マイプロフカードの直下）
    if (!main.querySelector('#' + SYNC_CARD_ID)) {
      var syncCard = buildSyncCard();
      var profEl = main.querySelector('#' + CARD_ID);
      if (profEl && profEl.parentNode === main) profEl.insertAdjacentElement('afterend', syncCard);
      else main.insertBefore(syncCard, main.firstChild);
    }
    updateSyncCardDom();

    // 購入履歴バー（同期カードの直後。件数と「隠す」トグル）
    if (!main.querySelector('#' + HIST_BAR_ID)) {
      var hb = buildHistBar();
      var anchor = main.querySelector('#' + SYNC_CARD_ID) || main.querySelector('#' + CARD_ID);
      if (anchor && anchor.parentNode === main) anchor.insertAdjacentElement('afterend', hb);
      else main.insertBefore(hb, main.firstChild);
    }
    updateHistBar(main);

    // 除外店バー（購入履歴バーの直後。除外店が1件以上のときだけ表示）
    if (!main.querySelector('#' + STORE_BAR_ID)) {
      var sb = buildStoreBar();
      var hbEl = main.querySelector('#' + HIST_BAR_ID);
      if (hbEl && hbEl.parentNode === main) hbEl.insertAdjacentElement('afterend', sb);
      else main.insertBefore(sb, main.firstChild);
    }
    updateStoreBar(main);
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    var raf = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
    raf(function () { scheduled = false; refresh(); });
  }

  function needsSync(app) {
    if (!app.querySelector('#' + CARD_ID)) return true;
    if (!app.querySelector('#' + SYNC_CARD_ID)) return true;
    if (!app.querySelector('#' + HIST_BAR_ID)) return true;
    if (!app.querySelector('#' + STORE_BAR_ID)) return true;
    if (!app.querySelector('#cmPushCard')) return true;
    var cards = app.querySelectorAll('.ltFeedCard[data-ltcard]');
    for (var i = 0; i < cards.length; i++) if (!cards[i].querySelector('.cmelBtns')) return true;
    return false;
  }

  function setup(root) {
    ensureStyle(root);
    var app = root.querySelector('#app');
    if (!app) return;
    if (observer && observerApp === app) { schedule(); return; }
    if (observer) { try { observer.disconnect(); } catch (_) {} }
    observerApp = app;
    observer = new MutationObserver(function () {
      if (isTarget() && needsSync(app)) schedule();
    });
    try { observer.observe(app, { childList: true }); } catch (_) {}
    refresh();
  }

  function waitForRoot(cb) {
    var done = false;
    function check() {
      if (done) return true;
      var root = findRoot();
      if (root && root.querySelector('#app')) { done = true; cb(root); return true; }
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

  function initSyncEngine() {
    clearNeedSyncReload();
    var linked = false;
    try { linked = consumeSyncHash(); } catch (_) {}
    var key = getSyncKey();
    if (linked) {
      /* #sync= で接続した直後：サーバーの状態を取り込む */
      ensureSyncWatchers();
      setTimeout(function () { toast('☁️ 同期コードで接続しました'); }, 600);
      syncNow({ reason: 'link' });
      return;
    }
    if (!key || !SYNC_KEY_RE.test(key)) return;  /* 同期コード未設定の端末は通信も同期も一切しない */
    ensureSyncWatchers();
    syncNow({ reason: 'load' });
  }

  /* 判定ロジックの単体テスト用フック（画面には出さない） */
  try { window.__cmEntryHist = { needPurchaseHistory: needPurchaseHistory, histText: histText }; } catch (_) {}
  /* 同期エンジンの検証用フック（非個人情報のみ） */
  try { window.__cmEntrySync = { facts: factsSnapshot, syncNow: syncNow, state: loadSyncState, hasKey: function () { return !!getSyncKey(); } }; } catch (_) {}

  initSyncEngine();

  if (!isTarget()) return;
  waitForRoot(setup);
  // 画面遷移なしで再描画された場合の保険（push-client のカード再挿入にも追従）
  setTimeout(function () { var r = findRoot(); if (r) setup(r); }, 800);
  setTimeout(function () { var r = findRoot(); if (r) setup(r); }, 2000);
})();

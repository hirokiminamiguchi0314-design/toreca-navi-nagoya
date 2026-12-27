/* CARD MARKET — ⚡ 1タップ応募ランチャー（cm=32 抽選・予約）
   ・「⚡ 応募用マイプロフ」折りたたみカード
     入力内容はこの端末の localStorage（cm_entry_profile_v1）だけに保存。外部・サーバーへは一切送信しない。
   ・各抽選カードに応募種別ごとのワンタップボタンを追加
     - X抽選         : 📋 定型文コピーして開く（コピー→トースト→新タブで開く。自動フォロー・自動RP・自動リプは一切しない）
     - Googleフォーム / LivePocket / BASE・Shopify / Web抽選 : 📋 住所・連絡先コピー ＋ ⚡ 開く
   ・自動送信・自動応募・自動購入は一切しない（コピーとページを開くだけ）。 */
(function () {
  'use strict';

  var PROFILE_KEY = 'cm_entry_profile_v1';
  var CARD_ID = 'cmEntryProf';
  var HIST_BAR_ID = 'cmelHistBar';
  var STYLE_ID = 'cmEntryStyle';
  var TOAST_ID = 'cmEntryToast';

  var FIELDS = ['last', 'first', 'kanaLast', 'kanaFirst', 'postal', 'address', 'tel', 'email', 'x', 'memo'];
  var TITLE_NAMES = { pokemon: 'ポケモンカード', one_piece: 'ONE PIECEカード', yu_gi_oh: '遊戯王', union_arena: 'UNION ARENA', dragon_ball: 'ドラゴンボール' };
  var KIND_LABEL = { x: 'X抽選', google_form: 'Googleフォーム', livepocket: 'LivePocket', base_shopify: 'BASE/Shopify', web: 'Web抽選' };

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
    '.cmelToast{position:fixed;left:50%;bottom:calc(150px + env(safe-area-inset-bottom,0px));transform:translate(-50%,8px);max-width:calc(100vw - 32px);width:max-content;box-sizing:border-box;background:#14111b;color:#fff;font-size:12px;font-weight:700;line-height:1.5;padding:10px 14px;border-radius:12px;box-shadow:0 8px 24px #00000040;z-index:9999;opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;text-align:center;overflow-wrap:anywhere;word-break:break-word}' +
    '.cmelToast.show{opacity:1;transform:translate(-50%,0)}' +
    '.cmelWarn{display:inline-flex;align-items:center;gap:3px;font-size:10px;font-weight:800;color:#8a1c13;background:#fdeceb;border:1px solid #e9b1ab;border-radius:999px;padding:2px 8px;line-height:1.45;white-space:nowrap}' +
    '.cmelHistBar{display:flex;align-items:center;gap:8px;margin:0 0 10px;padding:7px 10px;border:1px dashed #e0b46a;border-radius:12px;background:#fff8e6;color:#7a4b00;font-size:10.5px;font-weight:800;line-height:1.4}' +
    '.cmelHistBar[hidden]{display:none}' +
    '.cmelHistTxt{flex:1;min-width:0}' +
    '.cmelHistToggle{flex:none;border:1px solid #d9a441!important;background:#fff!important;color:#7a4b00!important;border-radius:999px!important;padding:4px 10px!important;font-size:10px!important;font-weight:800;line-height:1.2!important;min-height:0!important;box-shadow:none!important;white-space:nowrap;cursor:pointer}' +
    '.cmelHistToggle[aria-pressed="true"]{background:#7a4b00!important;border-color:#7a4b00!important;color:#fff!important}' +
    '.cmelHistOn .ltFeedCard[data-cmel-hist="1"]{display:none!important}';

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
            textareaHtml('memo', '定型リプ文・メモ（任意）', '例：【応募】{商品名} 抽選希望です！よろしくお願いします。') +
          '</div>' +
          '<div class="cmelOps">' +
            '<button type="button" class="cmelSave" data-cmel-save="1">保存</button>' +
            '<button type="button" class="cmelClear' + (clearArmed ? ' armed' : '') + '" data-cmel-clear="1">' + (clearArmed ? 'もう一度押すと消去' : 'すべて消去') + '</button>' +
          '</div>' +
        '</div>' +
      '</details>';

    var fold = sec.querySelector('details');
    fold.addEventListener('toggle', function () { profOpen = !!fold.open; }, true);

    sec.addEventListener('input', function (e) {
      var el = e.target;
      if (!el || !el.getAttribute || !el.getAttribute('data-cmel-f')) return;
      draft = collectValues(sec);
    });

    sec.addEventListener('click', function (e) {
      var saveBtn = e.target.closest ? e.target.closest('[data-cmel-save]') : null;
      var clrBtn = e.target.closest ? e.target.closest('[data-cmel-clear]') : null;
      if (saveBtn) {
        e.preventDefault(); e.stopPropagation();
        doSave(sec);
      } else if (clrBtn) {
        e.preventDefault(); e.stopPropagation();
        onClear(sec, clrBtn);
      }
    });
    return sec;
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
    var kind = detectKind(f);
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
      var pr = currentProfile();
      if (!hasAny(pr)) {
        openProfile();
        toast('先に「⚡ 応募用マイプロフ」を入力して保存してね');
        return;
      }
      var payload = addrText(pr);
      copyText(payload).then(function (ok) {
        if (ok) toast((KIND_LABEL[kind] || '応募フォーム') + '用に住所・連絡先をコピーしました → フォームの各欄に貼り付けてね');
        else toast('コピーできませんでした。マイプロフを開いて手動でコピーしてね');
      });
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
      if (kind === 'x') {
        html += '<button type="button" class="cmelBtn primary" data-cmel-act="x" data-cmel-id="' + esc(id) + '" aria-label="' + esc(KIND_LABEL[kind]) + '：定型文をコピーして応募ページを開く">📋 定型文コピーして開く</button>';
      } else {
        html += '<button type="button" class="cmelBtn primary" data-cmel-act="addr" data-cmel-id="' + esc(id) + '" aria-label="' + esc(KIND_LABEL[kind]) + '：住所・連絡先をコピー">📋 住所・連絡先コピー</button>';
        if (f && /^https?:\/\//i.test(f.url || '')) {
          html += '<button type="button" class="cmelBtn" data-cmel-act="open" data-cmel-id="' + esc(id) + '" aria-label="' + esc(KIND_LABEL[kind]) + '：応募ページを開く">⚡ 開く</button>';
        }
      }
      btns.innerHTML = html;
      btns.addEventListener('click', onCardButton);
      var dis = foot.querySelector('.ltDismissBtn');
      if (dis && dis.parentNode === foot) foot.insertBefore(btns, dis);
      else foot.appendChild(btns);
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

    // 購入履歴バー（マイプロフカードの直後。件数と「隠す」トグル）
    if (!main.querySelector('#' + HIST_BAR_ID)) {
      var hb = buildHistBar();
      var prof = main.querySelector('#' + CARD_ID);
      if (prof && prof.parentNode === main) prof.insertAdjacentElement('afterend', hb);
      else main.insertBefore(hb, main.firstChild);
    }
    updateHistBar(main);
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    var raf = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
    raf(function () { scheduled = false; refresh(); });
  }

  function needsSync(app) {
    if (!app.querySelector('#' + CARD_ID)) return true;
    if (!app.querySelector('#' + HIST_BAR_ID)) return true;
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

  /* 判定ロジックの単体テスト用フック（画面には出さない） */
  try { window.__cmEntryHist = { needPurchaseHistory: needPurchaseHistory, histText: histText }; } catch (_) {}

  if (!isTarget()) return;
  waitForRoot(setup);
  // 画面遷移なしで再描画された場合の保険（push-client のカード再挿入にも追従）
  setTimeout(function () { var r = findRoot(); if (r) setup(r); }, 800);
  setTimeout(function () { var r = findRoot(); if (r) setup(r); }, 2000);
})();

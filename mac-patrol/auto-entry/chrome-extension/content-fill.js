/* CARD MARKET 応募フォーム自動入力 — content-fill.js
   ・ポップアップの「⚡ このページに自動入力」を押したときだけ注入される汎用フォーマッター
   ・Googleフォーム（aria-label / aria-labelledby / role=listitem の質問見出し）と
     一般HTMLフォーム（autocomplete / name / id / placeholder / label[for]）の両方に対応
   ・サイト別アダプター：Googleフォーム / ドラスタ通販（dorasuta.membercard.jp）/ LivePocket（livepocket.jp）/ 汎用フォーム
     - ドラスタ通販：氏名・フリガナ・連絡先・郵便番号・住所（都道府県/市区町村/番地/建物の分割欄）・同意/確認チェック補助・選択中の商品名の案内
     - LivePocket：氏名・フリガナ・連絡先・郵便番号・住所・生年月日（プロフィールにあれば）・ふるいち会員番号（memberNo）・プレイヤーID（playerId）・同意チェック補助・選択項目の案内
     - ログイン・Cloudflare認証・決済・最終送信ボタンは絶対に押さない（本人操作前提）
   ・React / Google Forms でも値が反映されるように native setter + input / change / blur を発火
   ・送信ボタン（type=submit / button / 送信）は絶対に押さない・Enter も押さない
   ・プロフィールはポップアップから引数で受け取るだけで、どこにも送信・保存しない */
(function () {
  'use strict';
  if (window.__cmAutoFillInstalled) return;
  window.__cmAutoFillInstalled = true;

  var KEYS = ['last', 'first', 'kanaLast', 'kanaFirst', 'fullName', 'kanaFull', 'birthday', 'postal', 'address', 'pref', 'city', 'street', 'building', 'tel', 'email', 'x', 'memberNo', 'playerId'];
  var LABELS = {
    last: '姓', first: '名', kanaLast: 'セイ', kanaFirst: 'メイ', fullName: '氏名', kanaFull: 'フリガナ',
    birthday: '生年月日', postal: '郵便番号', address: '住所', pref: '都道府県', city: '市区町村',
    street: '番地', building: '建物名', tel: '電話番号', email: 'メールアドレス', x: 'Xハンドル',
    memberNo: '会員番号', playerId: 'プレイヤーID'
  };
  var SITE_NOTES = {
    google_form: 'Googleフォーム：入力後に内容を確認して、自分で送信ボタンを押してください。',
    dorasuta: 'ドラスタ通販：ログイン・Cloudflare認証・最終送信ボタンは押しません（本人操作）。',
    livepocket: 'LivePocket：ログイン・決済・最終申込ボタンは押しません（本人操作）。会員番号・プレイヤーID対応。',
    generic_form: '汎用フォーム：送信ボタンは押しません。内容を確認して自分で送信してください。'
  };

  function norm(s) {
    return String(s == null ? '' : s).normalize('NFKC').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
  }

  /* サイト判定（URLのホスト名から）。アダプター未指定時はこれを使う */
  function detectSite() {
    var host = '', path = '';
    try { host = String(location.hostname || '').toLowerCase(); path = String(location.pathname || ''); } catch (_) {}
    if (host === 'docs.google.com' && /\/forms\//.test(path)) return 'google_form';
    if (host === 'dorasuta.membercard.jp') return 'dorasuta';
    if (/(^|\.)livepocket\.jp$/.test(host)) return 'livepocket';
    return 'generic_form';
  }

  /* 名前に「名」を含む別種の質問（商品名・会社名など）を取り違えないための除外語 */
  var GUARD = /商品名|店舗名|会社名|法人名|屋号|カード名|シリーズ名|学校名|病院名|団体名|部署名|件名|題名|ニックネーム|ペンネーム|口座名|名義|銀行|支店|ミドルネーム/;

  /* ふるいち会員番号（memberNo）の判定。
     「会員番号」「メンバー番号」「メンバーズ番号」「メンバーID」「ふるいち…番号」「furuichi」等。
     パスワード・ログインID・電話番号・郵便番号・メールには絶対に誤爆させない（GUARD を先に判定）。 */
  var MEMBER_NO_RE = /会員番号|会員\s*no\.?|会員\s*ナンバー|会員\s*番号|メンバー\s*番号|メンバー\s*ナンバー|メンバー\s*id|メンバーズ\s*番号|メンバーズ\s*ナンバー|メンバーズ\s*id|ふるいち[^\n]{0,20}番号|furuichi|member\s*_?\s*(?:no\.?|number|num|id)|members?\s*[-_]?\s*(?:no\.?|number|num|id)/i;
  var MEMBER_NO_GUARD_RE = /パスワード|password|passwd|ログイン|login|sign[\s_-]*in|電話|携帯|phone|(^|[^a-z])tel([^a-z]|$)|郵便|postal|postcode|〒|zip|e-?mail|メール/i;

  /* プレイヤーID（playerId）の判定。
     「プレイヤーID」「プレーヤーID」「プレイヤーズID」「トレーナーID」「player_id」「playerid」「player id」等。 */
  var PLAYER_ID_RE = /プレイヤー\s*id|プレーヤー\s*id|プレイヤーズ\s*id|トレーナー\s*id|player[\s_-]*ids?/i;

  /* 住所文字列を 都道府県 / 市区町村 / 番地 / 建物名 に分割（分割欄があるフォーム用） */
  var PREF_RE = /^(東京都|北海道|(?:京都|大阪)府|[^\s]{2,3}県)/;
  function splitAddress(raw) {
    var full = norm(raw);
    if (!full) return {};
    var m = full.match(PREF_RE);
    if (!m) return { street: full };
    var pref = m[1];
    var rest = norm(full.slice(pref.length));
    if (!rest) return { pref: pref };
    var mm = rest.match(/^(.+?郡.+?[町村])/) || rest.match(/^(.+?市.+?区)/) || rest.match(/^(.+?市)/) ||
             rest.match(/^(.+?区)/) || rest.match(/^(.+?[町村])/);
    if (!mm) return { pref: pref, street: rest };
    var city = mm[1];
    var after = norm(rest.slice(city.length));
    if (!after) return { pref: pref, city: city };
    var sp = after.match(/^([^\s]+)\s+(.+)$/);
    if (sp) return { pref: pref, city: city, street: sp[1], building: sp[2] };
    return { pref: pref, city: city, street: after };
  }

  /* テキスト（ラベル・質問文・属性値）からプロフィールの項目キーを判定 */
  function classifyText(raw) {
    var t = norm(raw);
    if (!t) return null;
    if (GUARD.test(t)) return null;

    if (/e-?mail|メールアドレス|メール|mail/i.test(t)) return 'email';
    if (/電話|携帯|tel|phone|連絡先/i.test(t)) return 'tel';
    if (/郵便|postal|postcode|zip|〒/i.test(t)) return 'postal';
    if (/twitter|ツイッター|旧twitter|x\s*ハンドル|x\s*アカウント|x\s*id|@|sns\s*(id|アカウント|ユーザー)/i.test(t)) return 'x';
    if (/生年月日|誕生日|birth\s*_?-?\s*(date|day)|date\s*of\s*birth/i.test(t)) return 'birthday';

    /* ふるいち会員番号（memberNo）・プレイヤーID（playerId）：LivePocket のふるいち抽選フォーム用
       - 会員番号：会員番号 / メンバー番号 / メンバーズ番号 / メンバーID / ふるいち…番号 / furuichi / member_no 等
       - プレイヤーID：プレイヤーID / プレーヤーID / プレイヤーズID / トレーナーID / player_id / playerid / player id 等
       - パスワード・ログインID・電話番号・郵便番号・メールには絶対に誤爆させない
         （メール・電話・郵便は上の判定が先に拾い、残りも MEMBER_NO_GUARD で弾く） */
    if (PLAYER_ID_RE.test(t)) return 'playerId';
    if (MEMBER_NO_RE.test(t) && !MEMBER_NO_GUARD_RE.test(t)) return 'memberNo';

    var kana = /カナ|フリガナ|ふりがな|kana|セイ|メイ/.test(t);
    if (kana && /姓|名字|苗字|last[\s_\-]*name|family[\s_\-]*name|surname/i.test(t)) return 'kanaLast';
    if (kana && !/氏名|フルネーム/.test(t) && (/(^|[\s(【\[（])名($|[\s)】\]）:：])|名\s*\(カナ\)|名カナ|first[\s_\-]*name|given[\s_\-]*name|メイ/.test(t))) return 'kanaFirst';
    if (/^(セイ|せい)$/.test(t)) return 'kanaLast';
    if (/^(メイ|めい)$/.test(t)) return 'kanaFirst';
    /* 姓・名に分かれていないフリガナ欄（ドラスタ通販・LivePocket のフリガナ欄など） */
    if (kana && !/姓|セイ|メイ|first|last|given|family|surname/i.test(t) &&
        (/^(フリガナ|ふりがな|カナ|かな|カタカナ)(\(.*\))?$/.test(t) || /氏名|フルネーム|お名前|名前/.test(t) || /フリガナ.*(カナ)/.test(t))) return 'kanaFull';

    /* 住所が分かれたフォーム（都道府県 / 市区町村 / 番地 / 建物） */
    if (/^(都道府県|府県|県名)(\(.*\))?$/.test(t) || /prefecture|todofuken|address-level1/i.test(t) || /^pref$/i.test(t)) return 'pref';
    if (/^(市区町村|市町村|市区郡|郡市区)(\(.*\))?$/.test(t) || /municipality|shikuchoson|address-level2/i.test(t) || /^city$/i.test(t)) return 'city';
    if (/^(番地|番地・建物|番地等|番地以降|丁目・番地・号|住所番地|それ以降|以降の住所)(\(.*\))?$/i.test(t) || /address-line1|^address1$|^street$|^banchi$/i.test(t)) return 'street';
    if (/^(建物名?|建物・部屋番号|建物名・部屋番号|マンション名?|アパート名?)(\(.*\))?$/i.test(t) || /address-line2|^address2$|^building$|^tatemono$/i.test(t)) return 'building';

    if (/住所|address|都道府県|市区町村|番地|street|prefecture|\bcity\b|県名|市町村/.test(t)) return 'address';
    /* 「氏名（姓）」「お名前（名）」のような分割表記を先に拾い、単独の「氏名」だけを fullName にする */
    if (!kana && /姓|名字|苗字|last[\s_\-]*name|family[\s_\-]*name|surname/i.test(t)) return 'last';
    if (!kana && (/(^|[\s(【\[（])名($|[\s)】\]）:：])|first[\s_\-]*name|given[\s_\-]*name/i.test(t))) return 'first';
    if (!kana && /氏名|お名前|名前|フルネーム|full[\s_\-]*name|your[\s_\-]*name/i.test(t)) return 'fullName';
    return null;
  }

  function textOf(node) {
    return node ? norm(node.innerText || node.textContent || '') : '';
  }

  /* ラベル・質問文のテキストを集める（Googleフォーム／一般フォーム共通） */
  function labelTextFor(el) {
    var parts = [];
    var al = el.getAttribute('aria-label');
    if (al) parts.push(al);

    var lb = el.getAttribute('aria-labelledby');
    if (lb) {
      lb.split(/\s+/).forEach(function (id) {
        if (!id) return;
        var n = null;
        try {
          var rootNode = el.getRootNode ? el.getRootNode() : document;
          n = (rootNode && rootNode.getElementById ? rootNode.getElementById(id) : null) || document.getElementById(id);
        } catch (_) { n = null; }
        if (n) parts.push(textOf(n));
      });
    }

    try {
      if (el.labels && el.labels.length) {
        for (var i = 0; i < el.labels.length; i++) parts.push(textOf(el.labels[i]));
      }
    } catch (_) {}

    var wrap = el.closest ? el.closest('label') : null;
    if (wrap) parts.push(textOf(wrap));

    /* Googleフォーム：質問ブロック（role=listitem）の見出し */
    var q = el.closest ? el.closest('[role="listitem"]') : null;
    if (q) {
      var h = q.querySelector('[role="heading"], .freebirdFormviewerComponentsQuestionBaseTitle, .M7eMe');
      if (h) parts.push(textOf(h));
      var lb2 = q.getAttribute('aria-label');
      if (lb2) parts.push(lb2);
    }

    /* 表形式のフォーム：行の見出しセル */
    var tr = el.closest ? el.closest('tr') : null;
    if (tr) {
      var th = tr.querySelector('th');
      if (th) parts.push(textOf(th));
    }

    var seen = {}, out = [];
    for (var j = 0; j < parts.length; j++) {
      var p = norm(parts[j]);
      if (p && !seen[p]) { seen[p] = 1; out.push(p); }
    }
    return out.join(' | ');
  }

  function attrTextFor(el) {
    var a = [
      el.getAttribute('type'), el.getAttribute('autocomplete'), el.getAttribute('name'),
      el.getAttribute('id'), el.getAttribute('placeholder'), el.getAttribute('data-testid'),
      el.getAttribute('data-field'), el.getAttribute('data-name')
    ];
    return a.filter(Boolean).join(' ');
  }

  function classifyElement(el) {
    var lt = labelTextFor(el);
    var k = lt ? classifyText(lt) : null;
    if (k) return k;
    /* 属性は 1 つずつ判定（name="pref" や autocomplete="address-level2" などを拾う） */
    var attrs = [
      el.getAttribute('autocomplete'), el.getAttribute('name'), el.getAttribute('id'),
      el.getAttribute('placeholder'), el.getAttribute('data-testid'),
      el.getAttribute('data-field'), el.getAttribute('data-name')
    ];
    for (var i = 0; i < attrs.length; i++) {
      if (!attrs[i]) continue;
      var kk = classifyText(attrs[i]);
      if (kk) return kk;
    }
    var at = attrTextFor(el);
    return at ? classifyText(at) : null;
  }

  function valueFor(profile, key) {
    profile = profile || {};
    if (key === 'fullName') {
      var f = norm(profile.fullName);
      if (f) return f;
      return [norm(profile.last), norm(profile.first)].filter(Boolean).join(' ');
    }
    if (key === 'kanaFull') return [norm(profile.kanaLast), norm(profile.kanaFirst)].filter(Boolean).join(' ');
    if (key === 'birthday') return norm(profile.birthday);
    if (key === 'pref' || key === 'city' || key === 'street' || key === 'building') {
      var parts = splitAddress(profile.address);
      return norm(parts[key]);
    }
    return norm(profile[key]);
  }

  /* React / Google Forms の制御コンポーネントにも値が届く設定方法 */
  function setValue(el, value) {
    var proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype
      : el.tagName === 'SELECT' ? HTMLSelectElement.prototype
      : HTMLInputElement.prototype;
    var desc = Object.getOwnPropertyDescriptor(proto, 'value');
    try { el.focus({ preventScroll: true }); } catch (_) {}
    if (desc && desc.set) desc.set.call(el, value); else el.value = value;
    try {
      el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: false, inputType: 'insertText', data: value }));
    } catch (_) {
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
    try { el.blur(); } catch (_) {}
  }

  var SELECTOR = 'input:not([type]), input[type="text"], input[type="email"], input[type="tel"], input[type="search"], input[type="url"], input[type="number"], textarea';

  function visible(el) {
    if (el.disabled || el.readOnly) return false;
    if (el.getClientRects().length === 0) return false;
    try {
      var cs = window.getComputedStyle(el);
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
    } catch (_) {}
    return true;
  }

  /* ---------------- 同意・確認チェックボックス補助 ---------------- */
  /* 「同意」「規約」「確認しました」等のチェックだけを入れる。
     メルマガ・配信希望などの任意オプトインは絶対に触らない。送信はしない。 */
  var AGREE_RE = /同意|規約|承諾|プライバシー|個人情報の?(取扱|取り扱い)|内容を確認|確認しました|確認済み|上記(の|に|を)|注意事項.*確認/;
  var OPT_OUT_RE = /メルマガ|メールマガジン|配信|受け取る|受信|お知らせ.*希望|広告|(^|[^A-Za-z])DM([^A-Za-z]|$)/;

  function shortText(s, n) {
    s = norm(s);
    n = n || 40;
    return s.length > n ? s.slice(0, n) + '…' : s;
  }

  function checkboxLabel(el) {
    var t = labelTextFor(el);
    if (t) return t;
    var p = el.closest ? el.closest('li,dd,td,div,p') : null;
    if (p) {
      var tx = textOf(p);
      if (tx && tx.length <= 200) return tx;
    }
    return '';
  }

  function checkConsents(out) {
    var boxes = document.querySelectorAll('input[type="checkbox"]');
    for (var i = 0; i < boxes.length; i++) {
      var el = boxes[i];
      if (el.disabled) continue;
      if (el.getClientRects().length === 0) continue;
      var lab = checkboxLabel(el);
      if (!lab || !AGREE_RE.test(lab) || OPT_OUT_RE.test(lab)) continue;
      var shortLab = shortText(lab, 40);
      if (el.checked) {
        out.agreeAlready++;
        if (out.agreeLabels.indexOf(shortLab) < 0) out.agreeLabels.push(shortLab);
        continue;
      }
      try { el.click(); } catch (_) {
        try { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); } catch (__) {}
      }
      if (el.checked) {
        out.agreeChecked++;
        if (out.agreeLabels.indexOf(shortLab) < 0) out.agreeLabels.push(shortLab);
      }
    }
  }

  /* ---------------- 選択項目・商品名の案内（LivePocket / ドラスタ通販） ---------------- */

  function controlLabel(el) {
    var lt = labelTextFor(el);
    if (lt) return shortText(lt, 28);
    return shortText(el.getAttribute('aria-label') || el.getAttribute('name') || el.getAttribute('id') || '', 24);
  }

  function collectSelections() {
    var items = [], seen = {};
    function add(k, v) {
      k = norm(k); v = norm(v);
      if (!v) return;
      var line = k ? (shortText(k, 24) + '：' + shortText(v, 36)) : shortText(v, 44);
      if (seen[line]) return;
      seen[line] = 1;
      if (items.length < 8) items.push(line);
    }
    var selects = document.querySelectorAll('select');
    for (var i = 0; i < selects.length; i++) {
      var s = selects[i];
      if (s.disabled || s.getClientRects().length === 0) continue;
      var o = s.options[s.selectedIndex];
      if (!o) continue;
      var t = norm(o.text || o.value), v = norm(o.value);
      if (!t || v === '' || /^(選択|select|please|--)/i.test(t)) continue;
      add(controlLabel(s), t);
    }
    var checks = document.querySelectorAll('input[type="radio"]:checked, input[type="checkbox"]:checked');
    for (var j = 0; j < checks.length; j++) {
      var c = checks[j];
      if (c.getClientRects().length === 0) continue;
      var lab = checkboxLabel(c);
      if (!lab || (AGREE_RE.test(lab) && !OPT_OUT_RE.test(lab))) continue;
      add('', lab);
    }
    return items;
  }

  var PRODUCT_RE = /BOX|パック|カード|セット|デッキ|弾|vol|ex|CELEBRATION|円/i;

  /* ドラスタ通販：選択中の商品名を案内用に拾う */
  function collectProducts(site) {
    if (site !== 'dorasuta') return [];
    var out = [], seen = {};
    function push(t) {
      t = shortText(t, 60);
      if (t && !seen[t] && out.length < 10) { seen[t] = 1; out.push(t); }
    }
    var sels = document.querySelectorAll('input[type="radio"]:checked, input[type="checkbox"]:checked');
    for (var i = 0; i < sels.length; i++) {
      var lab = checkboxLabel(sels[i]);
      if (lab && !(AGREE_RE.test(lab) && !OPT_OUT_RE.test(lab)) && PRODUCT_RE.test(lab)) push(lab);
    }
    var selects = document.querySelectorAll('select');
    for (var j = 0; j < selects.length; j++) {
      var s = selects[j];
      if (s.disabled || s.getClientRects().length === 0) continue;
      var o = s.options[s.selectedIndex];
      if (!o) continue;
      var t = norm(o.text || '');
      if (PRODUCT_RE.test(t)) push(t);
    }
    if (!out.length) {
      var hs = document.querySelectorAll('h1, h2');
      for (var k = 0; k < hs.length && out.length < 2; k++) {
        var h = shortText(textOf(hs[k]), 60);
        if (h && PRODUCT_RE.test(h)) push(h);
      }
    }
    return out;
  }

  function guidanceFor(site, out) {
    var g = SITE_NOTES[site] || SITE_NOTES.generic_form;
    if (site === 'dorasuta') {
      if (out.products && out.products.length) g += ' 選択中の商品：' + out.products.join(' / ');
      else g += ' 応募する商品を選んでから実行してね（商品が未選択です）。';
    } else if (site === 'livepocket') {
      if (out.selections && out.selections.length) g += ' 選択中の項目：' + out.selections.join(' / ');
    }
    return g;
  }

  /* フォーム全体に自動入力（送信はしない） */
  function fill(profile, options) {
    options = options || {};
    var site = options.site || detectSite();
    var out = { ok: true, site: site, filled: 0, fields: [], fieldLabels: [], missing: [], missingLabels: [], alreadyFilled: [], candidates: 0,
                agreeChecked: 0, agreeAlready: 0, agreeLabels: [], selections: [], products: [], guidance: '' };
    var els = document.querySelectorAll(SELECTOR);
    var matched = {};

    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (!visible(el)) continue;
      out.candidates++;
      var key = classifyElement(el);
      if (!key) continue;
      var val = valueFor(profile, key);
      if (!val) continue;
      if (norm(el.value) !== '') {
        matched[key] = true;
        if (out.alreadyFilled.indexOf(LABELS[key] || key) < 0) out.alreadyFilled.push(LABELS[key] || key);
        continue;
      }
      setValue(el, val);
      matched[key] = true;
      out.filled++;
      if (out.fields.indexOf(key) < 0) { out.fields.push(key); out.fieldLabels.push(LABELS[key] || key); }
    }

    var expected = ['last', 'first', 'kanaLast', 'kanaFirst', 'postal', 'address', 'tel', 'email', 'x'];
    for (var j = 0; j < expected.length; j++) {
      var k = expected[j];
      var hit = matched[k] || (k === 'address' && (matched.pref || matched.city || matched.street));
      if (norm(profile && profile[k]) && !hit) { out.missing.push(k); out.missingLabels.push(LABELS[k]); }
    }
    if (norm(profile && profile.birthday) && !matched.birthday) { out.missing.push('birthday'); out.missingLabels.push(LABELS.birthday); }
    if (norm(profile && profile.memberNo) && !matched.memberNo) { out.missing.push('memberNo'); out.missingLabels.push(LABELS.memberNo); }
    if (norm(profile && profile.playerId) && !matched.playerId) { out.missing.push('playerId'); out.missingLabels.push(LABELS.playerId); }
    if ((norm(profile && profile.last) || norm(profile && profile.first)) && !matched.last && !matched.first && !matched.fullName) {
      out.missing.push('fullName'); out.missingLabels.push(LABELS.fullName);
    }

    checkConsents(out);
    out.selections = collectSelections();
    out.products = collectProducts(site);
    out.guidance = guidanceFor(site, out);
    return out;
  }

  /* ポップアップからのメッセージを受け取って結果を返す */
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
      if (!msg || msg.type !== 'cm-auto-fill') return;
      try {
        var res = fill(msg.profile || {}, msg.options || {});
        res.ok = true;
        sendResponse(res);
      } catch (e) {
        sendResponse({ ok: false, error: String((e && e.message) || e) });
      }
    });
  }

  /* テスト用（ページから直接呼べるように公開。Chromeでは隔離ワールド内なのでページ側からは見えない） */
  window.__cmAutoFill = { classifyText: classifyText, classifyElement: classifyElement, fill: fill, setValue: setValue, valueFor: valueFor, detectSite: detectSite, splitAddress: splitAddress };
})();

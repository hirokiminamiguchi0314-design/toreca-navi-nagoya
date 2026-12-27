/* CARD MARKET 応募フォーム自動入力 — content-fill.js
   ・ポップアップの「⚡ このページに自動入力」を押したときだけ注入される汎用フォーマッター
   ・Googleフォーム（aria-label / aria-labelledby / role=listitem の質問見出し）と
     一般HTMLフォーム（autocomplete / name / id / placeholder / label[for]）の両方に対応
   ・React / Google Forms でも値が反映されるように native setter + input / change / blur を発火
   ・送信ボタン（type=submit / button / 送信）は絶対に押さない・Enter も押さない
   ・プロフィールはポップアップから引数で受け取るだけで、どこにも送信・保存しない */
(function () {
  'use strict';
  if (window.__cmAutoFillInstalled) return;
  window.__cmAutoFillInstalled = true;

  var KEYS = ['last', 'first', 'kanaLast', 'kanaFirst', 'fullName', 'postal', 'address', 'tel', 'email', 'x'];
  var LABELS = {
    last: '姓', first: '名', kanaLast: 'セイ', kanaFirst: 'メイ', fullName: '氏名',
    postal: '郵便番号', address: '住所', tel: '電話番号', email: 'メールアドレス', x: 'Xハンドル'
  };

  function norm(s) {
    return String(s == null ? '' : s).normalize('NFKC').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
  }

  /* 名前に「名」を含む別種の質問（商品名・会社名など）を取り違えないための除外語 */
  var GUARD = /商品名|店舗名|会社名|法人名|屋号|カード名|シリーズ名|学校名|病院名|団体名|部署名|件名|題名|ニックネーム|ペンネーム|口座名|名義|銀行|支店|ミドルネーム/;

  /* テキスト（ラベル・質問文・属性値）からプロフィールの項目キーを判定 */
  function classifyText(raw) {
    var t = norm(raw);
    if (!t) return null;
    if (GUARD.test(t)) return null;

    if (/e-?mail|メールアドレス|メール|mail/i.test(t)) return 'email';
    if (/電話|携帯|tel|phone|連絡先/i.test(t)) return 'tel';
    if (/郵便|postal|postcode|zip|〒/i.test(t)) return 'postal';
    if (/twitter|ツイッター|旧twitter|x\s*ハンドル|x\s*アカウント|x\s*id|@|sns\s*(id|アカウント|ユーザー)/i.test(t)) return 'x';

    var kana = /カナ|フリガナ|ふりがな|kana|セイ|メイ/.test(t);
    if (kana && /姓|名字|苗字|last[\s_\-]*name|family[\s_\-]*name|surname/i.test(t)) return 'kanaLast';
    if (kana && !/氏名|フルネーム/.test(t) && (/(^|[\s(【\[（])名($|[\s)】\]）:：])|名\s*\(カナ\)|名カナ|first[\s_\-]*name|given[\s_\-]*name|メイ/.test(t))) return 'kanaFirst';
    if (/^(セイ|せい)$/.test(t)) return 'kanaLast';
    if (/^(メイ|めい)$/.test(t)) return 'kanaFirst';

    if (/住所|address|都道府県|市区町村|番地|street|prefecture|\bcity\b|県名|市町村/.test(t)) return 'address';
    if (!kana && /氏名|お名前|名前|フルネーム|full[\s_\-]*name|your[\s_\-]*name/i.test(t)) return 'fullName';
    if (/姓|名字|苗字|last[\s_\-]*name|family[\s_\-]*name|surname/i.test(t)) return 'last';
    if (/(^|[\s(【\[（])名($|[\s)】\]）:：])|first[\s_\-]*name|given[\s_\-]*name/i.test(t)) return 'first';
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

  /* フォーム全体に自動入力（送信はしない） */
  function fill(profile) {
    var out = { filled: 0, fields: [], fieldLabels: [], missing: [], missingLabels: [], alreadyFilled: [], candidates: 0 };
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
      if (norm(profile && profile[k]) && !matched[k]) { out.missing.push(k); out.missingLabels.push(LABELS[k]); }
    }
    if ((norm(profile && profile.last) || norm(profile && profile.first)) && !matched.last && !matched.first && !matched.fullName) {
      out.missing.push('fullName'); out.missingLabels.push(LABELS.fullName);
    }
    return out;
  }

  /* ポップアップからのメッセージを受け取って結果を返す */
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
      if (!msg || msg.type !== 'cm-auto-fill') return;
      try {
        var res = fill(msg.profile || {});
        res.ok = true;
        sendResponse(res);
      } catch (e) {
        sendResponse({ ok: false, error: String((e && e.message) || e) });
      }
    });
  }

  /* テスト用（ページから直接呼べるように公開。Chromeでは隔離ワールド内なのでページ側からは見えない） */
  window.__cmAutoFill = { classifyText: classifyText, classifyElement: classifyElement, fill: fill, setValue: setValue, valueFor: valueFor };
})();

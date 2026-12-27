/* CARD MARKET 応募フォーム自動入力 — popup.js
   ・プロフィールは chrome.storage.local だけに保存（外部送信なし）
   ・「⚡ このページに自動入力」で、いま開いているタブに content-fill.js を注入して入力
   ・対応サイト（Googleフォーム / ドラスタ通販 / LivePocket / 汎用フォーム）を現在のタブと一覧で表示
   ・送信ボタンは押さない（ドラスタ通販・LivePocket のログイン・決済・最終送信も自動化しない） */
(function () {
  'use strict';

  var STORAGE_KEY = 'cmAutoEntryProfile';
  var FIELDS = ['last', 'first', 'kanaLast', 'kanaFirst', 'postal', 'address', 'tel', 'email', 'birthday', 'x', 'memberNo', 'playerId', 'memo'];
  var LABELS = {
    last: '姓', first: '名', kanaLast: 'セイ', kanaFirst: 'メイ', postal: '郵便番号',
    address: '住所', tel: '電話番号', email: 'メールアドレス', birthday: '生年月日', x: 'Xハンドル',
    memberNo: '会員番号', playerId: 'プレイヤーID', memo: 'メモ'
  };
  var SITE_LABELS = { google_form: 'Googleフォーム', dorasuta: 'ドラスタ通販', livepocket: 'LivePocket', generic_form: '汎用フォーム' };
  var SITE_GUARDS = {
    dorasuta: 'ログイン・Cloudflare認証・最終送信はしません（本人操作）',
    livepocket: 'ログイン・決済・最終申込はしません（本人操作）・会員番号・プレイヤーID対応'
  };
  var currentTabUrl = '';

  function $(id) { return document.getElementById(id); }
  function trim(v) { return String(v == null ? '' : v).replace(/^\s+|\s+$/g, ''); }

  function readInputs() {
    var o = {};
    var els = document.querySelectorAll('[data-f]');
    for (var i = 0; i < els.length; i++) o[els[i].getAttribute('data-f')] = trim(els[i].value);
    return o;
  }
  function writeInputs(p) {
    p = p || {};
    var els = document.querySelectorAll('[data-f]');
    for (var i = 0; i < els.length; i++) {
      var k = els[i].getAttribute('data-f');
      els[i].value = typeof p[k] === 'string' ? p[k] : '';
    }
  }
  function hasAny(p) {
    for (var i = 0; i < FIELDS.length; i++) {
      if (FIELDS[i] === 'memo') continue;
      if (trim(p[FIELDS[i]]) !== '') return true;
    }
    return false;
  }
  function updateChip(p) {
    var chip = $('stateChip');
    var ok = hasAny(p);
    chip.textContent = ok ? '登録済み' : '未登録';
    chip.classList.toggle('ok', ok);
  }
  function saveMsg(text) {
    var m = $('saveMsg');
    m.textContent = text || '';
    if (text) setTimeout(function () { if (m.textContent === text) m.textContent = ''; }, 2200);
  }
  function showResult(kind, html) {
    var r = $('result');
    r.className = 'result ' + (kind || '');
    r.innerHTML = html;
    r.hidden = false;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------------- 対応サイト表示 ---------------- */

  function siteFromUrl(url) {
    try {
      var u = new URL(url);
      var host = u.hostname.toLowerCase();
      if (host === 'docs.google.com' && /\/forms\//.test(u.pathname)) return 'google_form';
      if (host === 'dorasuta.membercard.jp') return 'dorasuta';
      if (/(^|\.)livepocket\.jp$/.test(host)) return 'livepocket';
      return 'generic_form';
    } catch (_) { return ''; }
  }

  function markSite(site) {
    var chips = document.querySelectorAll('.siteChip');
    for (var i = 0; i < chips.length; i++) {
      chips[i].classList.toggle('on', !!site && chips[i].getAttribute('data-site') === site);
    }
    var cur = $('curSite');
    if (!cur) return;
    if (!site) {
      cur.textContent = 'このタブ：対応外のページ（Chromeの内部ページなど）';
      return;
    }
    var html = 'このタブ：<b>' + esc(SITE_LABELS[site] || site) + '</b>';
    if (SITE_GUARDS[site]) html += '　🔒 ' + esc(SITE_GUARDS[site]);
    cur.innerHTML = html;
  }

  function detectCurrentTab() {
    try {
      chrome.tabs.query({ active: true, currentWindow: true }).then(function (tabs) {
        var tab = tabs && tabs[0];
        currentTabUrl = (tab && tab.url) || '';
        markSite(/^https?:/i.test(currentTabUrl) ? siteFromUrl(currentTabUrl) : '');
      }).catch(function () { markSite(''); });
    } catch (_) { markSite(''); }
  }

  /* ---------------- storage ---------------- */

  var saveTimer = 0;

  function persist(silent) {
    var p = readInputs();
    return chrome.storage.local.set({ [STORAGE_KEY]: p }).then(function () {
      updateChip(p);
      if (!silent) saveMsg('保存しました ✓');
      return p;
    });
  }
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { persist(true); }, 400);
  }

  function init() {
    chrome.storage.local.get(STORAGE_KEY).then(function (o) {
      var p = o && o[STORAGE_KEY] ? o[STORAGE_KEY] : {};
      writeInputs(p);
      updateChip(p);
    }).catch(function () { updateChip({}); });

    var els = document.querySelectorAll('[data-f]');
    for (var i = 0; i < els.length; i++) {
      els[i].addEventListener('input', scheduleSave);
      els[i].addEventListener('change', scheduleSave);
    }

    $('saveBtn').addEventListener('click', function () {
      clearTimeout(saveTimer);
      persist(false).catch(function () { saveMsg('保存できませんでした'); });
    });

    var clearArmed = false, clearTimer = 0;
    $('clearBtn').addEventListener('click', function () {
      var btn = $('clearBtn');
      if (!clearArmed) {
        clearArmed = true;
        btn.textContent = 'もう一度押すと消去';
        btn.classList.add('armed');
        clearTimeout(clearTimer);
        clearTimer = setTimeout(function () {
          clearArmed = false;
          btn.textContent = 'すべて消去';
          btn.classList.remove('armed');
        }, 3000);
        return;
      }
      clearArmed = false;
      clearTimeout(clearTimer);
      btn.textContent = 'すべて消去';
      btn.classList.remove('armed');
      chrome.storage.local.remove(STORAGE_KEY).then(function () {
        writeInputs({});
        updateChip({});
        saveMsg('消去しました');
      });
    });

    $('autofillBtn').addEventListener('click', runAutofill);
    detectCurrentTab();
  }

  /* ---------------- autofill ---------------- */

  function runAutofill() {
    var p = readInputs();
    if (!hasAny(p)) {
      showResult('warn', '先にプロフィールを入力して「保存」してね。');
      return;
    }
    clearTimeout(saveTimer);
    var btn = $('autofillBtn');
    var tabSite = '';
    btn.disabled = true;
    btn.textContent = '自動入力中…';
    showResult('', '自動入力中…');

    persist(true).then(function () {
      return chrome.tabs.query({ active: true, currentWindow: true });
    }).then(function (tabs) {
      var tab = tabs && tabs[0];
      if (!tab || !tab.id) throw new Error('no_tab');
      if (tab.url && !/^https?:/i.test(tab.url)) throw new Error('not_http');
      currentTabUrl = tab.url || currentTabUrl;
      tabSite = currentTabUrl ? siteFromUrl(currentTabUrl) : '';
      if (tabSite) markSite(tabSite);
      return chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content-fill.js'] }).then(function () {
        return chrome.tabs.sendMessage(tab.id, { type: 'cm-auto-fill', profile: p, options: tabSite ? { site: tabSite } : {} });
      });
    }).then(function (res) {
      if (!res || !res.ok) throw new Error((res && res.error) || 'no_response');
      if (res.filled === 0 && res.alreadyFilled.length === 0) {
        if (res.candidates === 0) showResult('warn', 'このページに入力できるフォームが見つかりませんでした。<br><small>' + (tabSite && SITE_GUARDS[tabSite] ? esc(SITE_GUARDS[tabSite]) + '。自分でログイン・認証してから、フォームのページで押してね。' : 'Googleフォームや応募フォームのページで押してみてね（iframe内のフォームには対応していない場合があります）。') + '</small>');
        else showResult('warn', 'プロフィールに合う入力欄が見つかりませんでした。<br><small>このページの項目名（姓・名・メール等）が対応表にありませんでした。</small>');
        return;
      }
      var html = '';
      if (res.filled > 0) html += '✅ <b>' + res.filled + '項目</b>を入力しました：' + esc(res.fieldLabels.join('・'));
      if (res.alreadyFilled.length > 0) html += (html ? '<br>' : '') + '🖊 すでに入力済み（触っていません）：' + esc(res.alreadyFilled.join('・'));
      if (res.missingLabels.length > 0) html += '<br>🔍 このページに見つからなかった欄：' + esc(res.missingLabels.join('・'));
      if (res.agreeChecked > 0 || res.agreeAlready > 0) {
        var aparts = [];
        if (res.agreeChecked > 0) aparts.push('自動でチェック ' + res.agreeChecked + '件');
        if (res.agreeAlready > 0) aparts.push('入力済み ' + res.agreeAlready + '件');
        html += '<br>☑ 同意・確認チェック：' + esc(aparts.join('／')) + '<small>' + esc((res.agreeLabels || []).join(' / ')) + '（チェック内容は自分で確認してね）</small>';
      }
      if (res.products && res.products.length) html += '<br>🛍 選択中の商品：' + esc(res.products.join(' / '));
      if (res.selections && res.selections.length) html += '<br>📝 選択中の項目：' + esc(res.selections.join(' / '));
      html += '<small>送信ボタンは押していません。内容を確認して、自分で送信ボタンを押してください。</small>';
      if (res.guidance) html += '<small>' + esc(res.guidance) + '</small>';
      showResult('ok', html);
    }).catch(function (err) {
      var m = String((err && err.message) || err || '');
      if (m === 'not_http') showResult('err', 'このページには自動入力できません（http/https のページで使ってね）。');
      else if (m === 'no_tab') showResult('err', 'タブが見つかりませんでした。ページを開き直して試してね。');
      else if (/Cannot access|chrome:\/\/|extensions gallery/i.test(m)) showResult('err', 'このページには自動入力できません（Chromeの内部ページやストアなど）。<br><small>' + esc(m) + '</small>');
      else showResult('err', '自動入力できませんでした。<br><small>' + esc(m) + '</small>');
    }).then(function () {
      btn.disabled = false;
      btn.textContent = '⚡ このページに自動入力';
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();

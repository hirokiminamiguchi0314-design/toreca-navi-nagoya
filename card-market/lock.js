/* CARD MARKET — owner access gate (URL fragment key, session remember) */
(function(){
  window.CM_STATIC = true;
  var EXPECT = '4f4dc9007be80dbf77f94c1496da894d2f8a22de3961ccd170906a51bd395d0e';
  var SKEY = 'cm8-unlock';
  var html = document.documentElement;
  var unlocked = false;
  var st = document.createElement('style');
  st.textContent = 'html:not(.cm-unlocked) body{display:none!important}';
  (document.head || html).appendChild(st);
  function unlock(){
    unlocked = true;
    html.classList.add('cm-unlocked');
    if (document.body && document.body.dataset && document.body.dataset.cmLocked) { location.reload(); }
  }
  function showLock(){
    if (unlocked) return;
    html.classList.add('cm-locked');
    var render = function(){
      if (!document.body) return;
      if (document.body.dataset.cmLocked) return;
      document.body.dataset.cmLocked = '1';
      document.body.innerHTML = '<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b0c0f;color:#eceef2;font-family:-apple-system,BlinkMacSystemFont,\'Hiragino Sans\',sans-serif;padding:24px;text-align:center;line-height:1.7">'
        + '<div><div style="font-size:20px;letter-spacing:.12em;font-weight:700">CARD MARKET</div>'
        + '<p style="margin:14px 0 0;color:#a6abb6;font-size:14px">本人限定ページです。<br>専用リンク（#k=…）から開いてください。</p></div></div>';
      document.body.style.cssText = 'display:block!important;margin:0;background:#0b0c0f';
    };
    if (document.body) render(); else document.addEventListener('DOMContentLoaded', render);
  }
  function digest(v){
    if (window.crypto && crypto.subtle) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)).then(function(buf){
        return Array.prototype.map.call(new Uint8Array(buf), function(b){ return ('0' + b.toString(16)).slice(-2); }).join('');
      });
    }
    return Promise.resolve(null);
  }
  function check(){
    if (unlocked) return;
    var m = (location.hash || '').match(/(?:^#|&)k=([^&]+)/);
    if (!m) { showLock(); return; }
    digest(decodeURIComponent(m[1])).then(function(h){
      if (h === EXPECT) {
        try { localStorage.setItem(SKEY, EXPECT); } catch (e) {}
        try { sessionStorage.setItem(SKEY, EXPECT); } catch (e) {}
        try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
        unlock();
      } else { showLock(); }
    }).catch(showLock);
  }
  try { if (localStorage.getItem(SKEY) === EXPECT || sessionStorage.getItem(SKEY) === EXPECT) { unlocked = true; html.classList.add('cm-unlocked'); return; } } catch (e) {}
  window.addEventListener('hashchange', check);
  check();
})();

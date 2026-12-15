/* 小游戏通用语言层：主页嵌入跟随 LANG，独立运行显示语言切换。 */
(function (root) {
  'use strict';
  var LANGS = ['zh', 'en', 'es', 'pt', 'ja'];
  var NAMES = { zh: '中文', en: 'English', es: 'Español', pt: 'Português', ja: '日本語' };
  var HTML_LANG = { zh: 'zh-CN', en: 'en', es: 'es', pt: 'pt-BR', ja: 'ja' };
  var STYLE_ID = 'game-i18n-style';

  function detectEmbedded() {
    // 只认主页显式传入的 embedded=1；独立文件即使被预览器 iframe 承载，也保留语言入口。
    try { return new URLSearchParams(location.search).get('embedded') === '1'; } catch (_) {}
    return false;
  }
  function resolveLang() {
    var params;
    try { params = new URLSearchParams(location.search); } catch (_) { params = { get: function () { return null; } }; }
    var fromUrl = params.get('lang');
    if (LANGS.indexOf(fromUrl) >= 0) return fromUrl;
    try {
      var saved = localStorage.getItem('dg:lang');
      if (LANGS.indexOf(saved) >= 0) return saved;
    } catch (_) {}
    try {
      var nav = (navigator.language || 'zh').toLowerCase();
      if (nav.indexOf('zh') === 0) return 'zh';
      if (LANGS.indexOf('en') >= 0) return 'en';
    } catch (_) {}
    return 'zh';
  }
  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = '.game-lang-select{font:inherit;font-size:12px;font-weight:700;color:inherit;background:rgba(255,255,255,.08);border:1px solid currentColor;border-radius:9px;padding:5px 7px;max-width:112px;opacity:.75}.game-lang-select:hover,.game-lang-select:focus{opacity:1}.game-lang-select option{color:#10262b;background:#f7faf0}';
    document.head.appendChild(style);
  }
  function mountSelector(onChange) {
    if (detectEmbedded()) return;
    injectStyle();
    var select = document.createElement('select');
    select.className = 'game-lang-select';
    select.setAttribute('aria-label', 'Language / 语言');
    select.title = 'Language / 语言';
    LANGS.forEach(function (code) {
      var option = document.createElement('option');
      option.value = code;
      option.textContent = NAMES[code];
      select.appendChild(option);
    });
    select.addEventListener('change', function () { onChange(select.value); });
    var host = document.querySelector('.top-actions');
    if (host) host.insertBefore(select, host.firstChild);
    else {
      select.style.cssText = 'position:fixed;right:12px;top:12px;z-index:9999';
      document.body.appendChild(select);
    }
    return select;
  }

  root.GameI18n = {
    langs: LANGS.slice(),
    create: function (dict) {
      var lang = resolveLang();
      var selector = null;
      function t(key) {
        var row = dict[lang] || dict.zh || {};
        return row[key] !== undefined && row[key] !== '' ? row[key] : (dict.zh[key] || key);
      }
      function apply() {
        document.documentElement.lang = HTML_LANG[lang] || lang;
        document.title = t('title');
        document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
        document.querySelectorAll('[data-i18n-title]').forEach(function (el) { el.title = t(el.getAttribute('data-i18n-title')); });
        document.querySelectorAll('[data-i18n-aria]').forEach(function (el) { el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria'))); });
        if (selector) selector.value = lang;
      }
      function setLang(next) {
        if (LANGS.indexOf(next) < 0) return;
        lang = next;
        try { localStorage.setItem('dg:lang', lang); } catch (_) {}
        apply();
        if (typeof api.onChange === 'function') api.onChange(lang);
      }
      var api = {
        get lang() { return lang; },
        embedded: detectEmbedded(),
        t: t,
        apply: apply,
        setLang: setLang,
        mount: function (onChange) {
          api.onChange = onChange;
          selector = mountSelector(function (next) { setLang(next); });
          apply();
          if (typeof onChange === 'function') onChange(lang);
        }
      };
      return api;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);

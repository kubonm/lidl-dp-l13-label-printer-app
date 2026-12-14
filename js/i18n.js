/* Translations live in js/lang/<code>.js, one file per language. To add a language, copy en.js,
   translate it, and list the file in index.html, tests/index.html and sw.js. */
(() => {
  'use strict';
  const LANGS = {}, STRINGS = {};
  let lang = 'en';
  window.I18N = {
    LANGS, STRINGS,
    add(code, name, strings) { LANGS[code] = name; STRINGS[code] = strings; },
    get lang() { return lang; },
    set(l) { lang = LANGS[l] ? l : 'en'; document.documentElement.lang = lang; },
    detect() { return (navigator.languages || []).map(l => l.slice(0, 2).toLowerCase()).find(l => LANGS[l]) || 'en'; },
  };
  window.t = (key, ...args) => {
    const s = STRINGS[lang]?.[key] ?? STRINGS.en[key] ?? key;
    return args.length ? s.replace(/\{(\d)\}/g, (_, i) => args[i]) : s;
  };
})();

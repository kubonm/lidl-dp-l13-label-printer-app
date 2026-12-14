/* Reads .xlsx and text tables without any library.
   Sheet.open(file) -> {sheets: [names], read(i) -> Promise<string[][]>} */
(() => {
  'use strict';
  const MAX_ROWS = 5000, MAX_COLS = 60, MAX_FILE = 40e6, MAX_PART = 150e6;
  const bad = detail => Object.assign(new Error(detail), {code: 'err_file'});

  // ---- ZIP
  async function unzip(buffer) {
    const v = new DataView(buffer), dec = new TextDecoder();
    let end = buffer.byteLength - 22;
    while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw bad('not a zip file');
    const entries = new Map();
    for (let i = 0, p = v.getUint32(end + 16, true), n = v.getUint16(end + 10, true); i < n; i++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw bad('damaged zip file');
      const nameLen = v.getUint16(p + 28, true);
      entries.set(dec.decode(new Uint8Array(buffer, p + 46, nameLen)).replace(/\\/g, '/').toLowerCase(),
        {method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), full: v.getUint32(p + 24, true), at: v.getUint32(p + 42, true)});
      p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return async name => {
      const e = entries.get(name.toLowerCase()); if (!e) return null;
      if (e.full > MAX_PART) throw bad('too large');
      const start = e.at + 30 + v.getUint16(e.at + 26, true) + v.getUint16(e.at + 28, true);
      const blob = new Blob([new Uint8Array(buffer, start, e.size)]);
      if (e.method === 0) return blob.text();
      if (e.method !== 8) throw bad('unknown compression');
      return new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    };
  }

  // ---- XLSX
  const all = (node, tag) => [...node.getElementsByTagNameNS('*', tag)];
  const xml = text => { const d = new DOMParser().parseFromString(text, 'application/xml'); if (d.querySelector('parsererror')) throw bad('damaged xml'); return d; };
  /** Text of a string item, without phonetic hints. */
  const richText = node => all(node, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');

  const BUILTIN_DATES = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
  const BUILTIN = {1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%'};
  const p2 = n => String(n).padStart(2, '0');

  /** Built-in formats follow the language of the app, custom ones are used as written. */
  function formatDate(serial, code, id, date1904) {
    const d = new Date(Math.round((serial + (date1904 ? 1462 : 0) - 25569) * 86400) * 1000), name = o => new Intl.DateTimeFormat(lang(), {...o, timeZone: 'UTC'}).format(d);
    const H = d.getUTCHours(), M = d.getUTCMinutes(), S = d.getUTCSeconds();
    if (id) {
      const day = d.toLocaleDateString(lang(), {timeZone: 'UTC'}), time = `${p2(H)}:${p2(M)}`;
      return id === 22 ? `${day} ${time}` : id < 18 ? day : time;
    }
    const slash = new Intl.DateTimeFormat(lang()).formatToParts(d).find(x => x.type === 'literal').value.trim(); // "/" means the local separator
    const parts = code.split(';')[0].match(/"[^"]*"|\\.|\[[^\]]*\]|_.|\*.|am\/pm|a\/p|y+|m+|d+|h+|s+(?:\.0+)?|[^]/gi) || [], noon = parts.some(x => /^a(m\/pm|\/p)$/i.test(x));
    const unit = parts.map(x => /^\[?([hms])\1*\]?(\.0+)?$/i.test(x) ? x.replace('[', '')[0].toLowerCase() : /^[dy]/i.test(x) ? 'd' : '');
    const minutes = i => { const near = step => { for (let k = i + step; k >= 0 && k < unit.length; k += step) if (unit[k]) return unit[k]; return ''; }; return near(-1) === 'h' || near(1) === 's'; };
    return parts.map((x, i) => {
      const c = x[0].toLowerCase(), n = x.length, two = v => n > 1 ? p2(v) : String(v);
      if (c === '"') return x.slice(1, -1);
      if (c === '\\') return x[1];
      if (/^\[h+\]$/i.test(x)) return String(Math.floor(serial * 24 + 1e-6));
      if (c === '[' || ((c === '_' || c === '*') && n === 2)) return '';
      if (/^a(m\/pm|\/p)$/i.test(x)) return H < 12 ? 'AM' : 'PM';
      if (c === 'y') return n > 2 ? String(d.getUTCFullYear()) : p2(d.getUTCFullYear() % 100);
      if (c === 'd') return n > 3 ? name({weekday: 'long'}) : n > 2 ? name({weekday: 'short'}) : two(d.getUTCDate());
      if (c === 'h') return two(noon ? H % 12 || 12 : H);
      if (c === 's') return (/^s\b|^s\./i.test(x) ? String(S) : p2(S));
      if (c === 'm') return minutes(i) ? two(M) : n > 3 ? name({month: 'long'}) : n > 2 ? name({month: 'short'}) : two(d.getUTCMonth() + 1);
      return x === '/' ? slash : x;
    }).join('').trim();
  }
  /** Covers what matters on labels: leading zeros, decimals, thousands, percent and currency. */
  function formatNumber(raw, code) {
    const n = Number(raw); if (!Number.isFinite(n)) return raw;
    const literals = [], keep = x => { literals.push(x); return String.fromCharCode(0xdfff + literals.length); };
    const c = code.replace(/"([^"]*)"|\\(.)|\[\$([^\]-]*)[^\]]*\]|_.|\*.|\[[^\]]*\]/g, (_, q, esc, money) => { const x = q ?? esc ?? money; return x ? keep(x) : ''; }).split(';')[0];
    const m = /^([^0#?]*)([0#?,]+)(?:\.([0#?]+))?(,*)([^0#?]*)$/.exec(c);
    if (!m || /[eE/]/.test(m[5]) || (!m[3] && !/0/.test(m[2]))) return String(Number(n.toPrecision(15))).replace('.', decimal());
    const [, before, whole, part = '', thousands, after] = m, percent = /%/.test(before + after);
    const text = Math.abs(n * (percent ? 100 : 1) / 1000 ** thousands.length).toLocaleString(lang(), {useGrouping: /,[0#?]/.test(whole),
      minimumIntegerDigits: Math.min(21, Math.max(1, whole.replace(/[^0]/g, '').length)), minimumFractionDigits: part.replace(/[^0]/g, '').length, maximumFractionDigits: part.length});
    const around = x => x.replace(/[-]/g, ch => literals[ch.charCodeAt(0) - 0xe000]);
    return ((n < 0 && /[1-9]/.test(text) ? '-' : '') + around(before) + text + around(after)).trim();
  }
  const lang = () => document.documentElement.lang || 'en';
  const decimal = () => (1.5).toLocaleString(lang())[1];

  async function openXLSX(buffer) {
    const get = await unzip(buffer), book = await get('xl/workbook.xml');
    if (!book) throw bad('not a workbook');
    const wb = xml(book), rels = new Map(all(xml(await get('xl/_rels/workbook.xml.rels')), 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
    const date1904 = /^(1|true)$/.test(all(wb, 'workbookPr')[0]?.getAttribute('date1904') || '');
    const sheets = all(wb, 'sheet').filter(s => !/hidden/i.test(s.getAttribute('state') || '')).map(s => {
      const target = rels.get(s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id')) || '';
      return {name: s.getAttribute('name'), path: target.startsWith('/') ? target.slice(1) : 'xl/' + target};
    });
    if (!sheets.length) throw bad('no sheets');
    const sst = await get('xl/sharedStrings.xml'), strings = sst ? all(xml(sst), 'si').map(richText) : [];
    const styleText = await get('xl/styles.xml'), formats = [];
    if (styleText) {
      const st = xml(styleText), custom = new Map(all(st, 'numFmt').map(f => [+f.getAttribute('numFmtId'), f.getAttribute('formatCode')]));
      for (const xf of all(st, 'cellXfs')[0]?.children || []) {
        const id = +xf.getAttribute('numFmtId'), code = custom.get(id) ?? BUILTIN[id] ?? '';
        const isDate = custom.has(id) ? /[dmyhs]/i.test(code.replace(/\[[^\]hms]*\]|"[^"]*"|\\./gi, '')) : BUILTIN_DATES.has(id);
        formats.push({code, isDate, id: custom.has(id) ? 0 : id});
      }
    }
    const column = ref => [...ref.replace(/\d+/g, '')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
    const value = c => {
      const type = c.getAttribute('t'), v = all(c, 'v')[0]?.textContent ?? '';
      if (type === 's') return strings[+v] ?? '';
      if (type === 'inlineStr') return richText(c);
      if (type === 'b') return v === '1' ? 'TRUE' : 'FALSE';
      if (type === 'str' || type === 'e' || type === 'd' || v === '') return v;
      const f = formats[+(c.getAttribute('s') || 0)];
      return f?.isDate ? formatDate(Number(v), f.code, f.id, date1904) : formatNumber(v, f?.code || '');
    };
    return {sheets: sheets.map(s => s.name), read: async i => {
      const text = await get(sheets[i].path); if (!text) throw bad('missing sheet');
      const rows = [];
      for (const r of all(xml(text), 'row')) {
        const cells = []; let next = 0;
        for (const c of r.children) {
          if (c.localName !== 'c') continue;
          const ref = c.getAttribute('r'), k = ref ? column(ref) : next; next = k + 1;
          if (k < MAX_COLS) cells[k] = value(c).trim();
        }
        if (cells.some(Boolean)) rows.push(Array.from(cells, x => x ?? ''));
        if (rows.length > MAX_ROWS + 1) break;
      }
      return rectangle(rows);
    }};
  }

  // ---- text
  function decode(buffer) {
    const b = new Uint8Array(buffer);
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
    if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
    try { return new TextDecoder('utf-8', {fatal: true}).decode(b); }
    catch { // Excel's plain "CSV" uses the Windows code page
      const central = /^(sk|cs|pl|hu|sl|hr|ro)/.test(navigator.language || '') || document.documentElement.lang === 'sk';
      return new TextDecoder(central ? 'windows-1250' : 'windows-1252').decode(b);
    }
  }
  function parseText(text) {
    let sep = null;
    text = text.replace(/^﻿/, '').replace(/^sep=(.)\r?\n/i, (_, s) => { sep = s; return ''; });
    if (!sep) {
      const line = text.split('\n', 1)[0].replace(/"[^"]*"/g, '');
      sep = ['\t', ';', ',', '|'].map(s => [s, line.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    }
    const rows = []; let row = [], cell = '', quoted = false;
    const endCell = () => { row.push(cell.trim()); cell = ''; }, endRow = () => { endCell(); if (row.some(Boolean)) rows.push(row); row = []; };
    for (let i = 0; i < text.length && rows.length <= MAX_ROWS + 1; i++) {
      const c = text[i];
      if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else if (c === '"' && !cell) quoted = true;
      else if (c === sep) endCell();
      else if (c === '\n') endRow();
      else if (c !== '\r') cell += c;
    }
    endRow();
    return rectangle(rows);
  }
  /** Same length everywhere, without columns that are empty in every row. `cut` tells that rows were left out. */
  function rectangle(rows) {
    const cut = rows.length > MAX_ROWS + 1; rows = rows.slice(0, MAX_ROWS + 1);
    const n = rows.reduce((a, r) => Math.max(a, r.length), 0), used = Array.from({length: n}, (_, i) => i).filter(i => rows.some(r => r[i]));
    return Object.assign(rows.map(r => used.map(i => r[i] ?? '')), {cut});
  }
  const toText = rows => rows.map(r => r.map(c => /["\t\n\r]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join('\t')).join('\n');

  async function open(file) {
    if (file.size > MAX_FILE) throw bad('too large');
    const buffer = await file.arrayBuffer(), magic = new Uint8Array(buffer.slice(0, 4));
    if (magic[0] === 0x50 && magic[1] === 0x4b) return openXLSX(buffer);
    if (magic[0] === 0xd0 && magic[1] === 0xcf) throw Object.assign(new Error('old xls'), {code: 'err_xls'});
    const rows = parseText(decode(buffer));
    return {sheets: [file.name], read: async () => rows};
  }

  window.Sheet = {MAX_ROWS, open, parseText, toText, isTable: f => /\.(xlsx|xlsm|csv|tsv|xls)$/i.test(f.name)};
})();

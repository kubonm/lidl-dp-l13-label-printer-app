/* Label document: model, validation, series data, and rendering to 1-bit dots.
   Coordinates are printer dots (8 per mm), label lying horizontally, 96 dots tall. */
(() => {
  'use strict';

  const H = HEAD;
  const num = (v, min, max, def) => { v = Number(v); return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def; };
  const str = (v, def = '', max = 4000) => typeof v === 'string' ? v.slice(0, max) : def;
  const pick = (v, list) => list.includes(v) ? v : list[0];
  const uid = () => Math.random().toString(36).slice(2, 9);

  const FONTS = ['Arial', 'Arial Narrow', 'Verdana', 'Trebuchet MS', 'Georgia', 'Times New Roman', 'Courier New', 'Impact', 'Comic Sans MS'];

  /** Per type: defaults and a cleaner used for every document that is loaded or imported. */
  const TYPES = {
    text: e => ({text: str(e.text), font: str(e.font, 'Arial', 80), bold: e.bold ?? true, italic: !!e.italic, fit: e.fit ?? true, wrap: !!e.wrap,
      size: num(e.size, 6, 400, 40), align: pick(e.align, ['center', 'left', 'right']), spacing: num(e.spacing, -5, 40, 0), leading: num(e.leading, 0.7, 2.5, 1.1), invert: !!e.invert}),
    qr: e => ({kind: pick(e.kind, ['text', 'wifi']), data: str(e.data, 'https://', 600), ssid: str(e.ssid, '', 64), pass: str(e.pass, '', 64),
      auth: pick(e.auth, ['WPA', 'WEP', 'nopass']), ecc: pick(e.ecc, ['M', 'L', 'Q', 'H'])}),
    barcode: e => ({format: pick(e.format, ['code128', 'ean13', 'ean8']), data: str(e.data, '12345678', 80), caption: e.caption ?? true}),
    image: e => ({src: /^data:image\/(png|jpeg|webp|gif);base64,[\w+/=]+$/.test(e.src) ? e.src : '', mode: pick(e.mode, ['floyd', 'atkinson', 'threshold']),
      light: num(e.light, -100, 100, 0), contrast: num(e.contrast, -100, 100, 0), invert: !!e.invert}),
    icon: e => ({name: ICONS[e.name] ? e.name : 'star', weight: num(e.weight, 0.5, 5, 2), invert: !!e.invert}),
    shape: e => ({kind: pick(e.kind, ['rect', 'ellipse', 'line']), stroke: num(e.stroke, 1, 40, 2), radius: num(e.radius, 0, 48, 0), fill: !!e.fill, dash: !!e.dash}),
  };
  const cleanElement = e => ({
    id: uid(), type: e.type, x: num(e.x, -2400, 2400, 0), y: num(e.y, -400, 400, 0), w: num(e.w, 1, 2400, 40), h: num(e.h, 1, 2400, 40), rot: num(e.rot, -360, 360, 0),
    ...TYPES[e.type](e),
  });
  const cleanDoc = d => {
    d = d && typeof d === 'object' ? d : {};
    const size = d.size || {}, series = d.series || {};
    return {
      v: 1, name: str(d.name, '', 80),
      size: {len: num(size.len, 10, 300, 30), tape: num(size.tape, 12, 30, 15), media: pick(size.media, ['gap', 'cont']), auto: size.auto ?? true, turn: !!size.turn, mirror: !!size.mirror},
      series: {mode: pick(series.mode, ['off', 'count', 'data']), start: Math.round(num(series.start, -1e9, 1e9, 1)), step: Math.round(num(series.step, -1e6, 1e6, 1)),
        count: Math.round(num(series.count, 1, 999, 10)), csv: str(series.csv, '', 2e6), header: series.header ?? true,
        skip: (Array.isArray(series.skip) ? series.skip : []).filter(Number.isInteger).slice(0, 6000), copies: str(series.copies, '', 200)},
      els: (Array.isArray(d.els) ? d.els : []).filter(e => e && TYPES[e.type]).slice(0, 200).map(cleanElement),
    };
  };

  // ---- series and placeholders

  const COPIES = Symbol('copies');
  const letters = n => { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };

  let parsed = {csv: null};
  /** Column names that are unique and safe inside {{ }}, and the data rows. */
  function table({csv, header}) {
    // The preview asks for this on every redraw, so the last table is kept.
    if (parsed.csv !== csv) parsed = {csv, all: csv.trim() ? Sheet.parseText(csv) : []};
    const {all} = parsed, first = header ? all[0] || [] : [], names = [];
    (all[0] || []).forEach((_, i) => {
      const base = (first[i] || '').replace(/[{}:\s]+/g, ' ').trim() || letters(i + 1);
      let name = base; for (let k = 2; names.some(n => n.toLowerCase() === name.toLowerCase()); k++) name = `${base} ${k}`;
      names.push(name);
    });
    return {names, rows: header ? all.slice(1) : all};
  }

  /** One object per label to print, with its own number of copies under COPIES. */
  function seriesRows(series) {
    const {mode, start, step, count, skip = [], copies = ''} = series;
    if (mode === 'count') return Array.from({length: count}, (_, i) => ({n: String(start + i * step), [COPIES]: 1}));
    if (mode === 'data') {
      const {names, rows} = table(series), off = new Set(skip), by = names.findIndex(n => n === copies);
      if (rows.length) return rows.map((r, i) => {
        const c = by < 0 || r[by] === '' ? 1 : Math.round(Number(String(r[by]).replace(',', '.')));
        return {n: String(i + 1), ...Object.fromEntries(names.map((h, k) => [h.toLowerCase(), r[k] ?? ''])), [COPIES]: off.has(i) ? 0 : num(c, 0, 99, 1)};
      }).filter(r => r[COPIES]);
    }
    return [{n: '1', [COPIES]: 1}];
  }
  const copiesOf = row => row[COPIES] ?? 1;

  const pad = (v, n) => v[0] === '-' ? '-' + v.slice(1).padStart(n, '0') : v.padStart(n, '0');
  /** {{n}}, {{n:000}}, {{n:A}}, {{date}}, {{date+30}}, {{date:DD.MM.YYYY}}, {{time}}, {{column}} */
  function expand(text, row, now = new Date()) {
    return text.replace(/\{\{\s*([^{}:]+?)\s*(?::([^{}]*))?\}\}/g, (all, key, fmt) => {
      const k = key.toLowerCase(), date = /^(date|time)\s*([+-]\s*\d+)?$/.exec(k);
      if (Object.hasOwn(row, k)) {
        const f = fmt?.trim();
        if (f && /^a$/i.test(f) && /^\d+$/.test(row[k])) return f === 'a' ? letters(+row[k]).toLowerCase() : letters(+row[k]);
        return f ? pad(row[k], f.length) : row[k];
      }
      if (!date) return all;
      const d = new Date(now); if (date[2]) d.setDate(d.getDate() + Number(date[2].replace(/\s/g, '')));
      const p = {YYYY: d.getFullYear(), YY: String(d.getFullYear()).slice(2), MM: pad(String(d.getMonth() + 1), 2), DD: pad(String(d.getDate()), 2), HH: pad(String(d.getHours()), 2), mm: pad(String(d.getMinutes()), 2)};
      if (fmt) return fmt.replace(/YYYY|YY|MM|DD|HH|mm/g, t => p[t]);
      return date[1] === 'time' ? `${p.HH}:${p.mm}` : d.toLocaleDateString(document.documentElement.lang);
    });
  }

  const wifiEscape = s => s.replace(/([\;,":])/g, '\\$1');
  const qrText = (e, row) => e.kind === 'wifi'
    ? `WIFI:T:${e.auth};S:${wifiEscape(expand(e.ssid, row))};${e.auth === 'nopass' ? '' : `P:${wifiEscape(expand(e.pass, row))};`};`
    : expand(e.data, row);

  // ---- drawing

  const makeCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', {willReadFrequently: true}); };
  const probe = makeCanvas(1, 1);

  function setFont(g, e, size) {
    g.font = `${e.italic ? 'italic ' : ''}${e.bold ? 'bold ' : ''}${size}px "${e.font.replace(/["\\]/g, '')}", Arial, sans-serif`;
    if ('letterSpacing' in g) g.letterSpacing = `${e.spacing}px`;
  }
  function wrapLines(g, text, w) {
    const out = [];
    for (const para of text.split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const next = line ? `${line} ${word}` : word;
        if (line && g.measureText(next).width > w) { out.push(line); line = word; } else line = next;
      }
      out.push(line);
    }
    return out;
  }
  function layoutText(e, text, size) {
    setFont(probe, e, size);
    const lines = e.wrap ? wrapLines(probe, text, e.w) : text.split('\n');
    const m = lines.map(l => probe.measureText(l)), cap = probe.measureText('H').actualBoundingBoxAscent;
    const up = Math.max(cap, m[0].actualBoundingBoxAscent), down = Math.max(0, m[m.length - 1].actualBoundingBoxDescent);
    return {size, lines, up, step: size * e.leading, height: up + down + (lines.length - 1) * size * e.leading,
      width: Math.max(...m.map(x => Math.max(x.width, x.actualBoundingBoxRight + x.actualBoundingBoxLeft)))};
  }
  function fitText(e, text) {
    const inset = e.invert ? 3 : 0, box = {...e, w: e.w - 2 * inset, h: e.h - 2 * inset};
    if (!e.fit) return layoutText(box, text, e.size);
    let lo = 5, hi = 400;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1, l = layoutText(box, text, mid); l.height <= box.h && l.width <= box.w ? lo = mid : hi = mid - 1; }
    return layoutText(box, text, lo);
  }

  /* Painters draw into a box whose centre is the origin. They return a warning key or nothing. */
  const PAINT = {
    text(g, e, row) {
      const text = expand(e.text, row);
      if (e.invert) g.fillRect(-e.w / 2, -e.h / 2, e.w, e.h);
      if (!text.trim()) return;
      const l = fitText(e, text), inset = e.invert ? 3 : 0;
      setFont(g, e, l.size); g.textBaseline = 'alphabetic'; g.textAlign = e.align;
      if (e.invert) g.fillStyle = '#fff';
      const x = {left: -e.w / 2 + inset, right: e.w / 2 - inset, center: e.spacing / 2}[e.align];
      l.lines.forEach((s, i) => g.fillText(s, x, -l.height / 2 + l.up + i * l.step));
      if (l.height > e.h + 2 || l.width > e.w + 2) return 'warn_text';
    },
    qr(g, e, row) {
      const m = qrEncode(qrText(e, row), e.ecc), n = m.length, s = Math.floor(Math.min(e.w, e.h) / n);
      if (s < 1) throw new Error('err_qr_small');
      const o = -Math.floor(n * s / 2);
      m.forEach((r, y) => r.forEach((d, x) => d && g.fillRect(o + x * s, o + y * s, s, s)));
      if (s < 2) return 'warn_qr';
    },
    barcode(g, e, row) {
      const {bars, text} = barcodeEncode(e.format, expand(e.data, row)), s = Math.floor(e.w / bars.length);
      if (s < 1) throw new Error('err_code_small');
      const o = -Math.floor(bars.length * s / 2), cap = e.caption ? Math.min(18, Math.max(10, e.h * 0.28)) : 0;
      bars.forEach((d, i) => d && g.fillRect(o + i * s, -e.h / 2, s, e.h - (cap ? cap + 2 : 0)));
      if (cap) { g.font = `bold ${cap}px Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(text, 0, e.h / 2 - 1, e.w); }
      if (s < 2) return 'warn_code';
    },
    icon(g, e) {
      const i = ICONS[e.name], s = Math.min(e.w, e.h) / 24;
      if (e.invert) { g.fillRect(-e.w / 2, -e.h / 2, e.w, e.h); g.fillStyle = g.strokeStyle = '#fff'; }
      const k = e.invert ? s * 0.8 : s;
      g.scale(k, k); g.translate(-12, -12); g.lineWidth = e.weight; g.lineJoin = g.lineCap = 'round';
      if (i.s) g.stroke(new Path2D(i.s));
      if (i.f) g.fill(new Path2D(i.f));
    },
    shape(g, e) {
      const {w, h} = e, t = e.stroke;
      g.lineWidth = t; if (e.dash) g.setLineDash([t * 3, t * 2]);
      if (e.kind === 'line') { g.beginPath(); g.moveTo(-w / 2, 0); g.lineTo(w / 2, 0); g.stroke(); return; }
      g.beginPath();
      const i = e.fill ? 0 : t / 2, a = Math.max(0.5, w - 2 * i), b = Math.max(0.5, h - 2 * i);
      if (e.kind === 'ellipse') g.ellipse(0, 0, a / 2, b / 2, 0, 0, 7);
      else g.roundRect(-a / 2, -b / 2, a, b, Math.min(e.radius, a / 2, b / 2));
      e.fill ? g.fill() : g.stroke();
    },
  };

  const images = new Map(); // data URL -> ImageBitmap once decoded
  async function loadImages(doc) {
    let fresh = false;
    for (const {src} of doc.els) if (src && !images.has(src)) {
      images.set(src, null);
      const img = new Image(); img.src = src;
      try { await img.decode(); images.set(src, img); fresh = true; } catch { /* stays blank */ }
    }
    return fresh;
  }

  const DIFFUSE = {
    floyd: [[1, 0, 7 / 16], [-1, 1, 3 / 16], [0, 1, 5 / 16], [1, 1, 1 / 16]],
    atkinson: [[1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2]].map(([x, y]) => [x, y, 1 / 8]),
    threshold: [],
  };
  function paintImage(bits, W, g, e) {
    const img = images.get(e.src); if (!img) return;
    g.imageSmoothingQuality = 'high'; g.drawImage(img, -e.w / 2, -e.h / 2, e.w, e.h);
    const px = g.getImageData(0, 0, W, H).data, v = new Float32Array(W * H), c = (100 + e.contrast) / 100, gain = c * c;
    for (let i = 0; i < v.length; i++) {
      const a = px[i * 4 + 3] / 255; let y = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
      y = (y - 128) * gain + 128 + e.light * 1.28; if (e.invert) y = 255 - y;
      v[i] = a < 0.02 ? 255 : Math.min(255, Math.max(0, y)) * a + 255 * (1 - a);
    }
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      const on = v[i] < 128; if (on) bits[i] = 1;
      const err = v[i] - (on ? 0 : 255);
      if (err) for (const [dx, dy, k] of DIFFUSE[e.mode]) if (x + dx >= 0 && x + dx < W && y + dy < H) v[i + dx + dy * W] += err * k;
    }
  }

  /** Size of the axis-aligned box around a rotated element. */
  function bounds(e) {
    const r = e.rot * Math.PI / 180, c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
    const w = e.w * c + e.h * s, h = e.w * s + e.h * c, cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    return {l: cx - w / 2, r: cx + w / 2, t: cy - h / 2, b: cy + h / 2, cx, cy, w, h};
  }

  function labelWidth(doc) {
    const {media, auto, len} = doc.size;
    if (media === 'cont' && auto && doc.els.length) return Math.round(num(Math.max(...doc.els.map(e => bounds(e).r)) + 4, 40, MAX_ROWS, 240));
    return Math.round(len * DPMM);
  }

  /** @returns {{W, bits: Uint8Array, warnings: Map<string, string>}} bits: 1 = black, row by row */
  function render(doc, row = {n: '1'}) {
    const W = labelWidth(doc), bits = new Uint8Array(W * H), warnings = new Map();
    for (const e of doc.els) {
      const g = makeCanvas(W, H);
      g.fillStyle = g.strokeStyle = '#000';
      g.translate(e.x + e.w / 2, e.y + e.h / 2); g.rotate(e.rot * Math.PI / 180);
      if (e.type === 'image') { paintImage(bits, W, g, e); continue; }
      try { const w = PAINT[e.type](g, e, row); if (w) warnings.set(e.id, w); }
      catch (err) { warnings.set(e.id, err.message); continue; }
      const px = g.getImageData(0, 0, W, H).data;
      for (let i = 0; i < bits.length; i++) if (px[i * 4 + 3] >= 128) bits[i] = px[i * 4] < 128 ? 1 : 0;
    }
    return {W, bits, warnings};
  }

  /** Printer rows run across the tape; the right end of the label leaves the printer first. */
  function toRaster({W, bits}, {turn, mirror} = {}) {
    if (turn) bits = bits.slice().reverse();
    if (mirror) bits = bits.map((_, i) => bits[i - i % W + W - 1 - i % W]);
    const out = new Uint8Array(W * H / 8);
    for (let r = 0; r < W; r++) for (let y = 0; y < H; y++) if (bits[y * W + W - 1 - r]) out[r * H / 8 + (y >> 3)] |= 128 >> (y & 7);
    return out;
  }

  function toCanvas({W, bits}, canvas = document.createElement('canvas')) {
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d'), d = g.createImageData(W, H), p = new Uint32Array(d.data.buffer);
    for (let i = 0; i < bits.length; i++) p[i] = bits[i] ? 0xff1a1a1a : 0xffffffff;
    g.putImageData(d, 0, 0);
    return canvas;
  }

  /** Millimetre marks counted from both ends, for calibration. */
  function testLabel(len) {
    const W = Math.round(len * DPMM), g = makeCanvas(W, H);
    g.font = 'bold 18px Arial'; g.textAlign = 'center'; g.textBaseline = 'top';
    for (let mm = 0; mm * DPMM < W / 2; mm++) {
      const x = mm * DPMM, big = mm % 5 === 0;
      for (const px of [x, W - x - 2]) {
        g.fillRect(px, 0, 2, big ? 40 : 20); g.fillRect(px, H - 12, 2, 12);
        if (big && mm && x < W / 2 - 12) g.fillText(mm, px + 1, 46);
      }
    }
    const px = g.getImageData(0, 0, W, H).data;
    return {W, bits: Uint8Array.from({length: W * H}, (_, i) => px[i * 4 + 3] >= 128 ? 1 : 0)};
  }

  window.Label = {FONTS, cleanDoc, cleanElement, seriesRows, copiesOf, table, expand, qrText, render, toRaster, toCanvas, testLabel, loadImages, bounds, labelWidth, fitText, uid};
})();

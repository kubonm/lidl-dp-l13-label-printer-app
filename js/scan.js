/* Reads barcodes from a camera or a picture. Uses the browser's own BarcodeDetector where there is
   one (Android, macOS), which also knows QR codes. Elsewhere a small EAN / Code 128 reader.
   Scan.decode(imageData) -> {format, text} | null      Scan.read(source) -> promise of the same */
(() => {
  'use strict';
  const {C128, EAN_L, EAN_P} = BAR_TABLES;
  const runsOf = bits => { const r = []; let n = 1; for (let i = 1; i <= bits.length; i++) if (bits[i] === bits[i - 1]) n++; else { r.push(n); n = 1; } return r; };
  const digit = EAN_L.map(p => runsOf(p)); // L and R patterns share their widths, G is L read backwards
  const codes = C128.map(p => [...p].map(Number));

  /** Closest pattern for some runs; null when nothing is close enough. */
  function match(runs, at, list, modules, limit = 0.16) {
    const k = list[0].length; if (at < 0 || at + k > runs.length) return null;
    let sum = 0; for (let i = 0; i < k; i++) sum += runs[at + i];
    const unit = sum / modules; let best = null, low = limit * modules;
    list.forEach((p, i) => { let d = 0; for (let j = 0; j < k; j++) d += Math.abs(runs[at + j] / unit - p[j]); if (d < low) { low = d; best = i; } });
    return best;
  }
  const guard = (runs, at, n) => { let s = 0; for (let i = 0; i < n; i++) s += runs[at + i]; const u = s / n; for (let i = 0; i < n; i++) if (!(Math.abs(runs[at + i] - u) < u * 0.6)) return 0; return u; };
  const sumOk = t => [...t].reverse().reduce((a, c, i) => a + c * (i % 2 ? 3 : 1), 0) % 10 === 0;
  const gDigit = digit.map(p => [...p].reverse());

  function ean(runs, at) { // at: first black bar
    for (const half of [6, 4]) {
      const u = guard(runs, at, 3), end = at + 3 + half * 4 + 5 + half * 4;
      if (!u || end + 3 > runs.length || !(runs[at - 1] > u * 4) || !(end + 3 === runs.length || runs[end + 3] > u * 4) || !guard(runs, end, 3) || !guard(runs, at + 3 + half * 4, 5)) continue;
      let text = '', parity = '', ok = true;
      for (let i = 0; ok && i < half * 2; i++) {
        const p = at + 3 + i * 4 + (i >= half ? 5 : 0), both = i < half && half === 6, d = match(runs, p, both ? [...digit, ...gDigit] : digit, 7, 0.2);
        if (d == null) ok = false; else { text += d % 10; if (i < half) parity += d < 10 ? 'L' : 'G'; }
      }
      if (!ok) continue;
      if (half === 6) { const first = EAN_P.indexOf(parity); if (first < 0) continue; text = first + text; }
      if (sumOk(text)) return {format: half === 6 ? 'ean13' : 'ean8', text};
    }
    return null;
  }

  function code128(runs, at) {
    const first = match(runs, at, codes, 11); if (first == null || first < 103 || first > 105) return null;
    const values = [first];
    for (let p = at + 6; ; p += 6) {
      const v = match(runs, p, codes, 11); if (v == null) return null;
      values.push(v);
      if (p + 13 > runs.length) return null;
      const stop = p + 13 === runs.length || runs[p + 13] > (runs[p] + runs[p + 1] + runs[p + 2] + runs[p + 3] + runs[p + 4] + runs[p + 5]) / 11 * 5;
      if (stop && match(runs, p + 6, [[2, 3, 3, 1, 1, 1, 2]], 13) === 0) break;
    }
    const check = values.pop(); if (values.length < 2 || values.reduce((a, c, k) => a + c * (k || 1), 0) % 103 !== check) return null;
    let set = 'ABC'[first - 103], text = '', once = null;
    for (const v of values.slice(1)) {
      const now = once || set; once = null;
      if (now === 'C') { if (v < 100) text += String(v).padStart(2, '0'); else if (v === 100) set = 'B'; else if (v === 101) set = 'A'; continue; }
      if (v < 96) text += String.fromCharCode(now === 'A' && v >= 64 ? v - 64 : v + 32);
      else if (v === 98) once = now === 'A' ? 'B' : 'A'; else if (v === 99) set = 'C'; else if (v === 100 && now === 'A') set = 'B'; else if (v === 101 && now === 'B') set = 'A';
    }
    return text ? {format: 'code128', text} : null;
  }

  /** One line of brightness values. Edges are placed between pixels, which helps with small codes. */
  function line(v) {
    const n = v.length, r = Math.max(8, Math.round(n / 30)), mid = new Float32Array(n);
    for (let i = 0; i < n; i += 4) { // halfway between the darkest and the lightest spot nearby
      let lo = 255, hi = 0; for (let j = Math.max(0, i - r), e = Math.min(n, i + r); j < e; j++) { if (v[j] < lo) lo = v[j]; if (v[j] > hi) hi = v[j]; }
      mid.fill(hi - lo < 24 ? -1 : (lo + hi) / 2, i, i + 4);
    }
    const diff = i => v[i] - mid[i];
    const edges = [0]; let prev = diff(0), black = prev < 0; const startBlack = black;
    for (let i = 1; i < n; i++) { const d = diff(i); if ((d < 0) !== black) { edges.push(i - 1 + prev / (prev - d || 1)); black = !black; } prev = d; }
    edges.push(n);
    const runs = edges.slice(1).map((e, i) => e - edges[i]); if (startBlack) runs.unshift(1);
    for (const list of [runs, [...(runs.length % 2 ? [] : [1]), ...runs.slice().reverse()]]) // white first, so black bars sit at odd places
      for (let at = 1; at < list.length - 20; at += 2) { const hit = ean(list, at) || code128(list, at); if (hit) return hit; }
    return null;
  }

  /** Looks along rows and columns; two lines have to agree. */
  function decode({data, width, height}) {
    const gray = new Float32Array(width * height), votes = {};
    for (let i = 0; i < gray.length; i++) gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    const tries = 31;
    for (let k = 0; k < tries; k++) {
      const f = 0.5 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) / (tries + 1); // from the middle outwards
      for (const row of [true, false]) {
        const at = Math.floor((row ? height : width) * f), len = row ? width : height, v = new Float32Array(len);
        for (let i = 0; i < len; i++) v[i] = row ? gray[at * width + i] : gray[i * width + at];
        const hit = line(v); if (!hit) continue;
        const key = hit.format + hit.text; if ((votes[key] = (votes[key] || 0) + 1) > 1) return hit;
      }
    }
    return null;
  }

  let native = null;
  async function detector() {
    if (native === null) {
      native = false;
      try { const have = await window.BarcodeDetector?.getSupportedFormats() || [], want = ['ean_13', 'ean_8', 'upc_a', 'code_128', 'qr_code', 'data_matrix'].filter(f => have.includes(f)); if (want.length) native = new BarcodeDetector({formats: want}); } catch (e) { console.warn(e); }
    }
    return native;
  }
  const NAMES = {ean_13: 'ean13', upc_a: 'ean13', ean_8: 'ean8', code_128: 'code128', qr_code: 'qr', data_matrix: 'dm'};
  const canvas = document.createElement('canvas').getContext('2d', {willReadFrequently: true});
  async function read(source) {
    const w = source.videoWidth || source.naturalWidth || source.width, h = source.videoHeight || source.naturalHeight || source.height; if (!w || !h) return null;
    const d = await detector();
    if (d) try { const [hit] = await d.detect(source); if (hit?.rawValue) return {format: NAMES[hit.format], text: hit.format === 'upc_a' ? hit.rawValue.padStart(13, '0') : hit.rawValue}; } catch (e) { console.warn(e); }
    for (const size of source.videoWidth ? [1280] : [1600, 800]) {
      const k = Math.min(1, size / Math.max(w, h)), c = canvas.canvas; c.width = Math.round(w * k); c.height = Math.round(h * k);
      canvas.fillStyle = '#fff'; canvas.fillRect(0, 0, c.width, c.height); canvas.drawImage(source, 0, 0, c.width, c.height);
      const hit = decode(canvas.getImageData(0, 0, c.width, c.height)); if (hit) return hit;
    }
    return null;
  }
  window.Scan = {decode, read, qr: async () => !!await detector()};
})();

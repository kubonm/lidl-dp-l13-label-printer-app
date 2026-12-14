/* QR, Code 128 and EAN encoders. No dependencies.
   qrEncode(text, ecc)  -> array of rows (booleans)
   barcodeEncode(type, text) -> {bars: [booleans], text}   throws Error('err_...') on bad input */
(() => {
  'use strict';

  // ---- QR (versions 1-10: more modules than that cannot be read at 203 dpi on a 12 mm head)
  const ECC = {
    L: {bits: 1, perBlock: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18], blocks: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4]},
    M: {bits: 0, perBlock: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26], blocks: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5]},
    Q: {bits: 3, perBlock: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24], blocks: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8]},
    H: {bits: 2, perBlock: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28], blocks: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8]},
  };
  const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

  const rawModules = v => {
    let r = (16 * v + 128) * v + 64;
    if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return r;
  };
  const dataCodewords = (v, e) => Math.floor(rawModules(v) / 8) - e.perBlock[v - 1] * e.blocks[v - 1];

  const gfMul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
  const rsDivisor = n => {
    const r = new Array(n).fill(0); r[n - 1] = 1;
    for (let i = 0, root = 1; i < n; i++, root = gfMul(root, 2))
      for (let j = 0; j < n; j++) { r[j] = gfMul(r[j], root); if (j + 1 < n) r[j] ^= r[j + 1]; }
    return r;
  };
  const rsRemainder = (data, div) => {
    const r = div.map(() => 0);
    for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= gfMul(c, f); }); }
    return r;
  };

  function segment(text) {
    const bits = [], put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
    if (/^\d+$/.test(text)) {
      for (let i = 0; i < text.length; i += 3) { const s = text.slice(i, i + 3); put(+s, s.length * 3 + 1); }
      return {mode: 1, count: text.length, lengthBits: [10, 12], bits};
    }
    if ([...text].every(c => ALNUM.includes(c))) {
      for (let i = 0; i < text.length; i += 2)
        i + 1 < text.length ? put(ALNUM.indexOf(text[i]) * 45 + ALNUM.indexOf(text[i + 1]), 11) : put(ALNUM.indexOf(text[i]), 6);
      return {mode: 2, count: text.length, lengthBits: [9, 11], bits};
    }
    const bytes = new TextEncoder().encode(text);
    bytes.forEach(b => put(b, 8));
    return {mode: 4, count: bytes.length, lengthBits: [8, 16], bits};
  }

  function qrEncode(text, level = 'M') {
    const ecc = ECC[level] || ECC.M, seg = segment(text);
    let v = 1, need;
    for (; ; v++) {
      if (v > 10) throw new Error('err_qr_long');
      need = 4 + seg.lengthBits[v < 10 ? 0 : 1] + seg.bits.length;
      if (need <= dataCodewords(v, ecc) * 8) break;
    }
    const cap = dataCodewords(v, ecc), bits = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >>> i) & 1); };
    put(seg.mode, 4); put(seg.count, seg.lengthBits[v < 10 ? 0 : 1]); for (const b of seg.bits) bits.push(b);
    put(0, Math.min(4, cap * 8 - bits.length)); put(0, (8 - bits.length % 8) % 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let pad = 0xec; data.length < cap; pad ^= 0xec ^ 0x11) data.push(pad);

    // error correction + interleaving
    const nb = ecc.blocks[v - 1], ne = ecc.perBlock[v - 1], raw = Math.floor(rawModules(v) / 8);
    const short = nb - raw % nb, shortLen = Math.floor(raw / nb), div = rsDivisor(ne), blocks = [];
    for (let i = 0, k = 0; i < nb; i++) {
      const d = data.slice(k, k += shortLen - ne + (i < short ? 0 : 1)), e = rsRemainder(d, div);
      if (i < short) d.push(null);
      blocks.push([...d, ...e]);
    }
    const words = [];
    for (let i = 0; i < blocks[0].length; i++) for (const b of blocks) if (b[i] !== null) words.push(b[i]);

    // function patterns
    const n = v * 4 + 17, m = Array.from({length: n}, () => new Array(n).fill(false)), fixed = m.map(r => r.slice());
    const set = (x, y, d) => { m[y][x] = !!d; fixed[y][x] = true; };
    for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]])
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const r = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
        if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, r !== 2 && r !== 4);
      }
    if (v > 1) {
      const num = Math.floor(v / 7) + 2, step = Math.ceil((v * 4 + 4) / (num * 2 - 2)) * 2, pos = [6];
      for (let p = n - 7; pos.length < num; p -= step) pos.splice(1, 0, p);
      pos.forEach((cx, i) => pos.forEach((cy, j) => {
        if ((i === 0 && j === 0) || (i === 0 && j === num - 1) || (i === num - 1 && j === 0)) return;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }));
    }
    const format = mask => {
      const d = ecc.bits << 3 | mask; let rem = d;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const b = (d << 10 | rem) ^ 0x5412, bit = i => (b >>> i) & 1;
      for (let i = 0; i <= 5; i++) set(8, i, bit(i));
      set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
      for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
      set(8, n - 8, true);
    };
    format(0);
    if (v >= 7) {
      let rem = v; for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const b = v << 12 | rem;
      for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, c = Math.floor(i / 3), d = (b >>> i) & 1; set(a, c, d); set(c, a, d); }
    }
    let i = 0;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j, y = ((right + 1) & 2) === 0 ? n - 1 - vert : vert;
        if (!fixed[y][x] && i < words.length * 8) { m[y][x] = ((words[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
      }
    }

    // masking
    const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3,
      (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
    const apply = k => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && MASKS[k](x, y) === 0) m[y][x] = !m[y][x]; };
    const penalty = () => {
      let p = 0, dark = 0;
      const line = get => {
        let run = 0, color = null, s = '';
        for (let k = 0; k < n; k++) {
          const c = get(k); s += c ? 1 : 0;
          if (c === color) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else { color = c; run = 1; }
        }
        for (const pat of ['10111010000', '00001011101']) for (let q = s.indexOf(pat); q >= 0; q = s.indexOf(pat, q + 1)) p += 40;
      };
      for (let a = 0; a < n; a++) { line(k => m[a][k]); line(k => m[k][a]); }
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        if (m[y][x]) dark++;
        if (x + 1 < n && y + 1 < n && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
      }
      return p + Math.floor(Math.abs(dark * 20 / (n * n) - 10)) * 10;
    };
    let best = 0, low = Infinity;
    for (let k = 0; k < 8; k++) { apply(k); format(k); const p = penalty(); if (p < low) { low = p; best = k; } apply(k); }
    apply(best); format(best);
    return m;
  }

  // ---- Code 128
  const C128 = ('212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221' +
    '223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321' +
    '112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131' +
    '311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114' +
    '122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141' +
    '214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232').match(/.{6}/g);

  function code128(text) {
    if (!text) throw new Error('err_code_empty');
    if (!/^[\x20-\x7e]+$/.test(text)) throw new Error('err_code_ascii');
    const codes = [], digits = i => /^\d*/.exec(text.slice(i))[0].length;
    let i = 0, set = null;
    while (i < text.length) {
      const d = digits(i), all = d === text.length;
      if (set !== 'C' && d >= 2 && (d >= 4 || all) && d % 2 === 0) { codes.push(set ? 99 : 105); set = 'C'; }
      else if (set !== 'B' && !(set === 'C' && d >= 2)) { codes.push(set ? 100 : 104); set = 'B'; }
      if (set === 'C') { codes.push(+text.slice(i, i + 2)); i += 2; } else { codes.push(text.charCodeAt(i) - 32); i++; }
    }
    codes.push(codes.reduce((a, c, k) => a + c * (k || 1), 0) % 103);
    let dark = true; const bars = [];
    for (const w of codes.map(c => C128[c]).join('') + '2331112') { for (let k = 0; k < +w; k++) bars.push(dark); dark = !dark; }
    return {bars, text};
  }

  // ---- EAN-13 / EAN-8
  const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const EAN_P = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  const invert = s => s.replace(/./g, c => 1 - c);
  function ean(text, len) {
    const t = text.replace(/[\s-]/g, '');
    if (!new RegExp(`^\\d{${len - 1},${len}}$`).test(t)) throw new Error(len === 13 ? 'err_ean13' : 'err_ean8');
    const body = t.slice(0, len - 1);
    const sum = [...body].reverse().reduce((a, c, i) => a + c * (i % 2 ? 1 : 3), 0), check = (10 - sum % 10) % 10;
    if (t.length === len && +t[len - 1] !== check) throw new Error('err_ean_check');
    const full = body + check, left = len === 13 ? full.slice(1, 7) : full.slice(0, 4), right = full.slice(len === 13 ? 7 : 4);
    const parity = len === 13 ? EAN_P[full[0]] : 'LLLL';
    const L = [...left].map((d, i) => parity[i] === 'L' ? EAN_L[d] : [...invert(EAN_L[d])].reverse().join('')).join('');
    const R = [...right].map(d => invert(EAN_L[d])).join('');
    return {bars: [...`101${L}01010${R}101`].map(c => c === '1'), text: full};
  }

  window.qrEncode = qrEncode;
  window.BAR_TABLES = {C128, EAN_L, EAN_P}; // for the scanner
  window.barcodeEncode = (type, text) => type === 'ean13' ? ean(text, 13) : type === 'ean8' ? ean(text, 8) : code128(text);
})();

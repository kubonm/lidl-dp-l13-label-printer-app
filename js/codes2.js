/* DataMatrix encoder, and the texts behind contact and payment QR codes. No dependencies.
   dmEncode(text) -> array of rows (booleans)
   payText({standard, iban, amount, vs, note, payee}), contactText({name, org, phone, email, web}) -> string */
(() => {
  'use strict';
  const fail = code => { throw new Error(code); };

  // ---- DataMatrix ECC 200, square symbols that still fit a 12 mm head
  // [size, regions per side, data codewords, error correction codewords]
  const SIZES = [[10, 1, 3, 5], [12, 1, 5, 7], [14, 1, 8, 10], [16, 1, 12, 12], [18, 1, 18, 14], [20, 1, 22, 18], [22, 1, 30, 20], [24, 1, 36, 24], [26, 1, 44, 28],
    [32, 2, 62, 36], [36, 2, 86, 42], [40, 2, 114, 48], [44, 2, 144, 56], [48, 2, 174, 68]];
  const mul = (x, y) => { let z = 0; for (; y; y >>= 1) { if (y & 1) z ^= x; x <<= 1; if (x & 256) x ^= 0x12d; } return z; };

  function codewords(text) {
    const out = [], base256 = bytes => {
      out.push(231); const put = v => { v += (149 * (out.length + 1)) % 255 + 1; out.push(v > 255 ? v - 256 : v); };
      if (bytes.length < 250) put(bytes.length); else { put(Math.floor(bytes.length / 250) + 249); put(bytes.length % 250); }
      bytes.forEach(put);
    };
    if (/[^\0-\xff]/.test(text)) { out.push(241, 27); base256([...new TextEncoder().encode(text)]); return out; } // marked as UTF-8
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      if (/^\d\d/.test(text.slice(i, i + 2))) { out.push(130 + +text.slice(i, i + 2)); i++; } else if (c > 127) out.push(235, c - 127); else out.push(c + 1);
    }
    return out;
  }

  /** Which bit of which codeword goes where (ISO/IEC 16022, annex F). */
  function placement(n) {
    const a = new Int32Array(n * n), at = (r, c, chr, bit) => {
      if (r < 0) { r += n; c += 4 - (n + 4) % 8; } if (c < 0) { c += n; r += 4 - (n + 4) % 8; }
      a[r * n + c] = chr * 8 + bit;
    };
    const put = (chr, cells) => cells.forEach(([r, c], i) => at(r, c, chr, i));
    const utah = (r, c, chr) => put(chr, [[r - 2, c - 2], [r - 2, c - 1], [r - 1, c - 2], [r - 1, c - 1], [r - 1, c], [r, c - 2], [r, c - 1], [r, c]]);
    let chr = 1, r = 4, c = 0;
    do {
      if (r === n && c === 0) put(chr++, [[n - 1, 0], [n - 1, 1], [n - 1, 2], [0, n - 2], [0, n - 1], [1, n - 1], [2, n - 1], [3, n - 1]]);
      if (r === n - 2 && c === 0 && n % 4) put(chr++, [[n - 3, 0], [n - 2, 0], [n - 1, 0], [0, n - 4], [0, n - 3], [0, n - 2], [0, n - 1], [1, n - 1]]);
      if (r === n - 2 && c === 0 && n % 8 === 4) put(chr++, [[n - 3, 0], [n - 2, 0], [n - 1, 0], [0, n - 2], [0, n - 1], [1, n - 1], [2, n - 1], [3, n - 1]]);
      if (r === n + 4 && c === 2 && n % 8 === 0) put(chr++, [[n - 1, 0], [n - 1, n - 1], [0, n - 3], [0, n - 2], [0, n - 1], [1, n - 3], [1, n - 2], [1, n - 1]]);
      do { if (r < n && c >= 0 && !a[r * n + c]) utah(r, c, chr++); r -= 2; c += 2; } while (r >= 0 && c < n);
      r += 1; c += 3;
      do { if (r >= 0 && c < n && !a[r * n + c]) utah(r, c, chr++); r += 2; c -= 2; } while (r < n && c >= 0);
      r += 3; c += 1;
    } while (r < n || c < n);
    if (!a[n * n - 1]) a[n * n - 1] = a[n * n - n - 2] = -1; // fixed dark corner
    return a;
  }

  function dmEncode(text) {
    if (!text) fail('err_fill');
    const data = codewords(text), size = SIZES.find(s => s[2] >= data.length); if (!size) fail('err_qr_long');
    const [n, k, cap, ecc] = size;
    if (data.length < cap) data.push(129);
    while (data.length < cap) { const v = 129 + (149 * (data.length + 1)) % 253 + 1; data.push(v > 254 ? v - 254 : v); }
    let gen = [1];
    for (let i = 1, root = 2; i <= ecc; i++, root = mul(root, 2)) { const next = [...gen, 0]; gen.forEach((g, j) => { next[j + 1] ^= mul(g, root); }); gen = next; }
    const rest = new Array(ecc).fill(0);
    for (const b of data) { const f = b ^ rest.shift(); rest.push(0); for (let i = 0; i < ecc; i++) rest[i] ^= mul(gen[i + 1], f); }
    const words = [...data, ...rest], inner = n - 2 * k, map = placement(inner), s = n / k, part = s - 2;
    return Array.from({length: n}, (_, y) => Array.from({length: n}, (_, x) => {
      const rx = x % s, ry = y % s;
      if (rx === 0 || ry === s - 1) return true;
      if (ry === 0) return rx % 2 === 0;
      if (rx === s - 1) return ry % 2 === 1;
      const m = map[(Math.floor(y / s) * part + ry - 1) * inner + Math.floor(x / s) * part + rx - 1];
      return m < 0 || (m > 0 && (words[(m >> 3) - 1] >> (7 - (m & 7)) & 1) === 1);
    }));
  }

  // ---- contact
  function contactText({name, org, phone, email, web}) {
    if (!(name || org).trim()) fail('err_fill');
    const esc = s => s.trim().replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n'), words = (name || org).trim().split(/\s+/), family = words.length > 1 ? words.pop() : '';
    return ['BEGIN:VCARD', 'VERSION:3.0', `N:${esc(family)};${esc(words.join(' '))}`, `FN:${esc(name || org)}`,
      org.trim() && `ORG:${esc(org)}`, phone.trim() && `TEL:${phone.trim()}`, email.trim() && `EMAIL:${email.trim()}`, web.trim() && `URL:${web.trim()}`, 'END:VCARD'].filter(Boolean).join('\n');
  }

  // ---- payments
  const plain = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  function iban(text) {
    const s = text.replace(/\s/g, '').toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) fail('err_iban');
    const digits = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, c => c.charCodeAt(0) - 55);
    if ([...digits].reduce((a, d) => (a * 10 + +d) % 97, 0) !== 1) fail('err_iban');
    return s;
  }
  function money(text) {
    const s = text.replace(/[\s €]|EUR|CZK|Kč/gi, '').replace(',', '.'); if (!s) return '';
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(s) || !+s) fail('err_amount');
    return (+s).toFixed(2);
  }

  function crc32(bytes) {
    let c = -1; for (const b of bytes) { c ^= b; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); }
    return ~c >>> 0;
  }
  /** LZMA stream (lc=3, lp=0, pb=2) built from literals and repeats of the previous byte. Not the
      smallest possible output, but any decoder reads it, and the payment text is short. */
  function lzma(data) {
    const out = [], table = n => new Uint16Array(n).fill(1024), match = table(192), rep = table(12), repG0 = table(12), repLong = table(192), lit = table(0x300 * 8);
    let low = 0, range = 0xffffffff, cache = 0, held = 1, state = 0;
    const shift = () => {
      if (low < 0xff000000 || low >= 2 ** 32) { const carry = low >= 2 ** 32 ? 1 : 0; let b = cache; do { out.push((b + carry) & 255); b = 255; } while (--held); cache = Math.floor(low / 2 ** 24) & 255; }
      held++; low = low % 2 ** 24 * 256;
    };
    const bit = (p, i, b) => {
      const bound = (range >>> 11) * p[i];
      if (b) { low += bound; range -= bound; p[i] -= p[i] >> 5; } else { range = bound; p[i] += (2048 - p[i]) >> 5; }
      while (range < 2 ** 24) { range = range * 256; shift(); }
    };
    data.forEach((b, i) => {
      const prev = i ? data[i - 1] : 0, at = state * 16 + (i & 3);
      if (i && b === prev) { bit(match, at, 1); bit(rep, state, 1); bit(repG0, state, 0); bit(repLong, at, 0); state = state < 7 ? 9 : 11; return; }
      bit(match, at, 0);
      const base = 0x300 * (prev >> 5); let sym = 1, offs = state >= 7 ? 0x100 : 0, m = prev;
      for (let k = 7; k >= 0; k--) {
        const d = b >> k & 1, old = offs; m <<= 1; offs &= m;
        bit(lit, base + offs + old + sym, d); sym = sym << 1 | d; if (!d) offs ^= old;
      }
      state = state < 4 ? 0 : state < 10 ? state - 3 : state - 6;
    });
    for (let i = 0; i < 5; i++) shift();
    return out;
  }
  function paySquare(p) {
    const text = ['', 1, 1, money(p.amount), 'EUR', '', p.vs, '', '', '', plain(p.note), 1, iban(p.iban), '', 0, 0, plain(p.payee), '', ''].join('\t');
    const body = new TextEncoder().encode(text), crc = crc32(body), data = [crc & 255, crc >>> 8 & 255, crc >>> 16 & 255, crc >>> 24, ...body];
    const bytes = [p.payee.trim() ? 2 : 0, 0, data.length & 255, data.length >> 8, ...lzma(data)]; // format 1.2 asks for the payee's name
    let bits = bytes.map(b => b.toString(2).padStart(8, '0')).join(''); bits = bits.padEnd(Math.ceil(bits.length / 5) * 5, '0');
    return bits.replace(/.{5}/g, x => '0123456789ABCDEFGHIJKLMNOPQRSTUV'[parseInt(x, 2)]);
  }
  function payText(o) {
    const p = {...o, vs: o.vs.trim()};
    if (!/^\d{0,10}$/.test(p.vs)) fail('err_vs');
    if (p.standard === 'sk') return paySquare(p);
    const account = iban(p.iban), amount = money(p.amount);
    if (p.standard === 'cz') {
      const esc = s => plain(s).replace(/\*/g, '');
      return ['SPD*1.0', `ACC:${account}`, amount && `AM:${amount}`, 'CC:CZK', esc(p.payee) && `RN:${esc(p.payee).slice(0, 35)}`, p.vs && `X-VS:${p.vs}`, esc(p.note) && `MSG:${esc(p.note).slice(0, 60)}`].filter(Boolean).join('*');
    }
    if (!p.payee.trim()) fail('err_payee');
    const note = [p.vs && `/VS${p.vs}`, p.note.trim()].filter(Boolean).join(' ');
    return ['BCD', '002', '1', 'SCT', '', p.payee.trim().slice(0, 70), account, amount && `EUR${amount}`, '', '', note.slice(0, 140)].join('\n').replace(/\n+$/, '');
  }

  Object.assign(window, {dmEncode, contactText, payText});
})();

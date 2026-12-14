/* Open tests/index.html in a browser. */
(async () => {
  'use strict';
  const eq = (a, b, what = '') => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`${what} got ${x}, expected ${y}`); };
  const rejects = async (p, code) => { try { await p; } catch (e) { eq(e.code ?? e.message, code); return; } throw new Error(`expected ${code}`); };
  const memory = () => { const s = {}; return {s, load: n => s[n] ? {...s[n]} : null, save: (n, c) => { s[n] = {...c}; }}; };
  const label = (rows = 240) => new Uint8Array(rows * 12).fill(0x55);
  const setup = async (opts, store = memory()) => { const mock = installMockPrinter(opts), p = new LabelPrinter(store); await p.choose(); return {mock, p, store}; };
  const offsets = m => m.prints.map(x => x.offset);

  const TESTS = {
    'translations are complete and placeholders match'() {
      const ph = s => (s.match(/\{\{?[^}]+\}?\}/g) || []).sort().join(), {en, ...rest} = I18N.STRINGS;
      eq(Object.keys(I18N.LANGS), ['en', 'sk', 'de', 'cs', 'pl', 'hu']);
      for (const [l, s] of Object.entries(rest)) {
        eq(Object.keys(en).filter(k => !s[k]), [], `${l} lacks`); eq(Object.keys(s).filter(k => !en[k]), [], `${l} has extra`);
        for (const k in en) if (k !== 'form_hint' && ph(en[k]) !== ph(s[k])) throw new Error(`${l}.${k}: placeholders differ`);
      }
    },
    'CSV: separators, quotes, blank lines'() {
      eq(Sheet.parseText('a;b\n1;"x;""y"""\n\n2;z\r\n'), [['a', 'b'], ['1', 'x;"y"'], ['2', 'z']]);
      eq(Sheet.parseText('\uFEFFsep=,\nname,city\nJán,"Nitra; SK"'), [['name', 'city'], ['Ján', 'Nitra; SK']]);
      const odd = [['a\tb', 'c"d'], ['x\ny', '']]; eq(Sheet.parseText(Sheet.toText(odd)), odd);
    },
    async 'Excel: text, numbers, dates, hidden sheets'() {
      const keep = document.documentElement.lang; document.documentElement.lang = 'sk';
      try {
        const book = await Sheet.open(new File([await (await fetch('sample.xlsx')).blob()], 'sample.xlsx'));
        eq(book.sheets, ['Parts', 'Second']); eq(await book.read(1), [['only']]);
        const rows = (await book.read(0)).map(r => r.map(c => c.replace(/\s/g, ' ')));
        eq(rows, [
          ['Name', 'Code', 'Price', 'Made', 'Qty', 'Share', 'Note', ''],
          ['Čučoriedka "L"', '00042', '2,50 €', '2026-12-14', '2', '25%', '', ''],
          ['Ján Novák', '00007', '1 234,50 €', '2026-01-02 13:45:00', '0', '50%', 'TRUE', ''],
          ['Bolt', '123456', '0,30 €', '08:05', '1', '100%', 'a b', ''],
          ['', '', '', '', '', '', '', 'far']]);
        // Saved by Microsoft Excel; the expected values are what Excel displays.
        const real = await Sheet.open(new File([await (await fetch('excel.xlsx')).blob()], 'excel.xlsx'));
        eq((await real.read(0))[2], ['Šróbik 3', '0003', '3,70€', '12.12.2025', '3', 'Šróbik 3-3', 'december 2025', '12. 12. 2025 13:40']);
      } finally { document.documentElement.lang = keep; }
    },
    async 'CSV in the Windows code page'() {
      const keep = document.documentElement.lang; document.documentElement.lang = 'sk';
      try { eq(await (await Sheet.open(new File([new Uint8Array([0x8a, 0x3b, 0xe8, 10, 0x31, 0x3b, 0x32])], 'a.csv'))).read(0), [['Š', 'č'], ['1', '2']]); }
      finally { document.documentElement.lang = keep; }
    },
    'placeholders'() {
      const now = new Date(2026, 11, 14, 9, 5), x = (s, row = {n: '7', name: 'Eva'}) => Label.expand(s, row, now);
      eq(x('{{n}} {{n:000}} {{ Name }}'), '7 007 Eva');
      eq(x('{{date:DD.MM.YYYY}} {{date+30:YY-MM-DD}} {{time}}'), '14.12.2026 27-01-13 09:05');
      eq(x('{{n:A}} {{n:a}}', {n: '28'}), 'AB ab');
      eq(x('{{unknown}} {a} {{constructor}}'), '{{unknown}} {a} {{constructor}}');
    },
    'series'() {
      eq(Label.seriesRows({mode: 'count', start: 5, step: 5, count: 3}).map(r => r.n), ['5', '10', '15']);
      const data = {mode: 'data', header: true, skip: [1], copies: 'ks', csv: 'A\tks\nx\t3\ny\t5\nz\t0\nw\t'}, r = Label.seriesRows(data);
      eq(r, [{n: '1', a: 'x', ks: '3'}, {n: '4', a: 'w', ks: ''}]); eq(r.map(Label.copiesOf), [3, 1]);
      eq(Label.seriesRows({mode: 'data', header: false, csv: 'x\ny'}), [{n: '1', a: 'x'}, {n: '2', a: 'y'}]);
      eq(Label.seriesRows({mode: 'data', header: true, csv: ''}).length, 1);
      eq(Label.table({header: true, csv: 'a\ta\t{b:c}\n1\t2\t3'}).names, ['a', 'a 2', 'b c']);
    },
    'imported documents are cleaned'() {
      const d = Label.cleanDoc({size: {len: 1e9, media: 'x'}, els: [{type: 'evil'}, {type: 'image', src: 'https://example.com/a.png'}, {type: 'text', text: 5, x: 'NaN'}, null]});
      eq([d.size.len, d.size.media, d.els.length, d.els[0].src, d.els[1].text, d.els[1].x], [300, 'gap', 2, '', '', 0]);
      eq(Label.cleanDoc(null).els, []);
    },
    'EAN check digits'() {
      eq(barcodeEncode('ean13', '400638133393').text, '4006381333931'); eq(barcodeEncode('ean8', '7351353').text, '73513537');
      let e; try { barcodeEncode('ean13', '4006381333930'); } catch (x) { e = x.message; } eq(e, 'err_ean_check');
    },
    'raster: the right end comes first, MSB is the top'() {
      const bits = new Uint8Array(40 * 96); bits[39] = 1; bits[95 * 40] = 1; // top right, bottom left
      const r = Label.toRaster({W: 40, bits});
      eq([r.length, r[0], r[39 * 12 + 11], r.reduce((a, b) => a + (b ? 1 : 0), 0)], [480, 0x80, 0x01, 2]);
      const t = Label.toRaster({W: 40, bits}, {turn: true}), m = Label.toRaster({W: 40, bits}, {mirror: true});
      eq([t[0], t[39 * 12 + 11]], [0x80, 0x01]); eq([m[11], m[39 * 12]], [0x01, 0x80]);
    },
    'text stays inside its box'() {
      const doc = Label.cleanDoc({els: [{type: 'text', text: 'Ďábelské gy', x: 20, y: 10, w: 200, h: 76}]}), {W, bits, warnings} = Label.render(doc);
      let l = W, r = 0, t = 96, b = 0; bits.forEach((v, i) => { if (v) { const x = i % W, y = Math.floor(i / W); l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); } });
      if (l < 19 || r > 221 || t < 9 || b > 87 || r - l < 150) throw new Error(`ink ${[l, t, r, b]}`); eq(warnings.size, 0);
    },
    'every template renders without warnings'() {
      for (const l of Object.keys(I18N.LANGS)) { I18N.set(l); for (const [k, make] of Object.entries(TEMPLATES)) { const r = Label.render(Label.cleanDoc(make())); if (r.warnings.size || !r.bits.some(Boolean)) throw new Error(`${l} ${k}: ${[...r.warnings.values()]}`); } }
      I18N.set('en');
    },

    'scanner reads its own barcodes, also upside down, sideways and blurred'() {
      const draw = (type, text, turn, unit, blur) => {
        const {bars} = barcodeEncode(type, text), make = () => { const c = document.createElement('canvas'); c.width = c.height = 640; return c.getContext('2d'); }, ink = make(), g = make();
        ink.translate(320, 320); ink.rotate(turn); ink.fillStyle = '#222'; bars.forEach((b, i) => b && ink.fillRect((i - bars.length / 2) * unit, -90, unit, 180));
        g.fillStyle = '#e8e4da'; g.fillRect(0, 0, 640, 640); g.filter = `blur(${blur}px)`; g.drawImage(ink.canvas, 0, 0); return g.getImageData(0, 0, 640, 640);
      };
      for (const [type, text] of [['ean13', '859000000001'], ['ean13', '400638133393'], ['ean8', '7351353'], ['code128', 'INV-0042'], ['code128', '12345678'], ['code128', 'Abc 123456 x']])
        for (const turn of [0, 0.08, Math.PI / 2, Math.PI, -Math.PI / 2]) for (const [unit, blur] of [[2, 0], [2.7, 0.8], [3.3, 1.2]])
          eq(Scan.decode(draw(type, text, turn, unit, blur)), {format: type, text: barcodeEncode(type, text).text}, `${type} ${text} ${turn} ${unit}`);
      const noise = new ImageData(400, 300); for (let i = 0, x = 7; i < noise.data.length; i++) { x = x * 16807 % 2147483647; noise.data[i] = x & 255; } eq(Scan.decode(noise), null);
    },
    'form fields come from the label'() {
      const d = Label.cleanDoc({els: [{type: 'text', text: '{{Name}} {{n}} {{date+3}} {{Cooked:DD.MM.YYYY}}'}, {type: 'text', text: '{{Cooked+90:DD.MM.YYYY}} {{ name }}'}], series: {mode: 'form'}});
      eq(Label.formFields(d).map(f => [f.key, f.type]), [['Name', 'text'], ['Cooked', 'date']]);
      d.series.form = [{key: 'Name', type: 'text', value: 'Soup'}, {key: 'Cooked', type: 'date', value: '2026-01-31'}];
      const [row] = Label.seriesRows(d.series); eq(Label.expand('{{name}} {{Cooked:DD.MM.YYYY}} {{cooked+1:DD.MM.}}', row), 'Soup 31.01.2026 01.02.');
      d.series.form[1].value = ''; eq(Label.expand('[{{Cooked}}{{Cooked+1}}]', Label.seriesRows(d.series)[0]), '[]');
    },
    async 'a label survives the trip through a link'() {
      for (const make of Object.values(TEMPLATES)) {
        const d = Label.cleanDoc(make()), text = await Label.pack(d), back = await Label.unpack(text), bare = x => ({...x, els: x.els.map(({id, ...e}) => e)});
        if (/[^\w-]/.test(text)) throw new Error('not safe in a link'); eq(bare(back), bare(d));
      }
      await rejects(Label.unpack('AAAA').catch(() => { throw new Error('bad'); }), 'bad');
    },
    'a big text is cut into tiles without losing or repeating anything'() {
      const d = Label.cleanDoc({size: {len: 30, tape: 12}, els: [{type: 'poster', text: 'WWWWWW', rows: 2, cols: 3, x: 0, y: 0, w: 240, h: 96}]});
      const ink = [1, 2, 3, 4, 5, 6].map(n => Label.render(d, {n: String(n)}).bits.reduce((a, b) => a + b, 0)); if (ink.some(v => v < 300)) throw new Error(`ink ${ink}`);
      const one = Label.cleanDoc({size: {len: 90, tape: 12}, els: [{type: 'poster', text: 'WWWWWW', rows: 2, cols: 1, x: 0, y: 0, w: 720, h: 96}]}), all = Label.render(one, {n: '1'});
      const part = Label.render(d, {n: '2'}); let diff = 0; for (let y = 0; y < 96; y++) for (let x = 0; x < 240; x++) if (part.bits[y * 240 + x] !== all.bits[y * 720 + 240 + x]) diff++;
      if (diff > 60) throw new Error(`${diff} dots differ`);
    },
    async 'pictures: every rendering keeps the overall tone'() {
      const c = document.createElement('canvas'); c.width = c.height = 80; const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 80, 80); const src = c.toDataURL();
      for (const mode of ['floyd', 'atkinson', 'bayer', 'halftone']) {
        const d = Label.cleanDoc({els: [{type: 'image', src, mode, x: 80, y: 8, w: 80, h: 80}]}); await Label.loadImages(d); const n = Label.render(d).bits.reduce((a, b) => a + b, 0) / 6400;
        if (n < 0.4 || n > 0.6) throw new Error(`${mode}: ${n}`);
      }
    },
    'DataMatrix, contact and payment codes'() {
      const m = dmEncode('INV-0042'); eq([m.length, m.every(r => r[0]), m.at(-1).every(Boolean)], [14, true, true]);
      const pay = o => payText({standard: 'sk', iban: 'SK31 1200 0000 1987 4263 7541', amount: '12,50', vs: '123', note: '', payee: 'A', ...o});
      if (!/^[0-9A-V]{90,200}$/.test(pay({}))) throw new Error(pay({}));
      eq(pay({standard: 'cz'}), 'SPD*1.0*ACC:SK3112000000198742637541*AM:12.50*CC:CZK*RN:A*X-VS:123');
      for (const [o, code] of [[{iban: 'SK3112000000198742637542'}, 'err_iban'], [{amount: 'x'}, 'err_amount'], [{vs: 'x'}, 'err_vs'], [{standard: 'eu', payee: ''}, 'err_payee']]) { let e; try { pay(o); } catch (x) { e = x.message; } eq(e, code); }
      eq(contactText({name: 'Ján Novák', org: 'A; B', phone: '1', email: '', web: ''}), 'BEGIN:VCARD\nVERSION:3.0\nN:Novák;Ján\nFN:Ján Novák\nORG:A\\; B\nTEL:1\nEND:VCARD');
    },

    async 'printer: identifies and keeps within flow control'() {
      const {mock, p} = await setup();
      eq([p.info.model, p.info.firmware, p.info.battery, p.info.autoOff, p.isNew, p.profile.id], ['DP-L13', 'V3.05', 80, 5, true, 'l13']);
      await p.print(1, () => label(800)); eq(mock.errors, []); eq(mock.prints[0].data.length, 9600);
    },
    async 'printer: consecutive jobs land on the label edge'() {
      const {mock, p} = await setup();
      for (let i = 0; i < 3; i++) await p.print(1, () => label());
      await p.print(3, () => label());
      eq(offsets(mock), [0, 0, 0, 0, 0, 0]); eq(mock.prints.map(x => x.label), [0, 1, 2, 3, 4, 5]); eq(mock.maxBack, 36); eq(mock.errors, []);
    },
    async 'printer: a series only moves forward and is one job'() {
      const {mock, p} = await setup(); await p.print(4, () => label());
      eq(offsets(mock), [0, 0, 0, 0]); eq(mock.log.filter(x => /start|stop|back/.test(x)), ['start', 'stop']); eq(mock.pos, 4 * 296 + 36);
    },
    async 'printer: opening the cover stops a series'() {
      const {mock, p} = await setup({speed: 1}); await rejects(p.print(5, () => label(), {onProgress: d => { if (d === 1) mock.status = 2; }}), 'err_cover');
      if (mock.prints.length > 4) throw new Error('kept printing');
    },
    async 'printer: the tape rests pushed out for tearing'() { const {mock, p} = await setup(); await p.print(1, () => label()); eq(mock.pos, 296 + 36); },
    async 'printer: align recovers an unknown position'() {
      const {mock, p} = await setup({pos: 133}); await p.align(); await p.print(1, () => label()); eq(offsets(mock), [0]); eq(mock.prints[0].label, 1);
    },
    async 'printer: calibration shifts the print and survives a reload'() {
      const {mock, p, store} = await setup();
      await p.print(1, () => label()); p.setCalibration({offset: 24, tear: 20}); await p.print(2, () => label());
      eq(offsets(mock), [0, -16, -16]);
      const p2 = new LabelPrinter(store); mock.connected = false; await p2.choose(); eq(p2.isNew, false);
      await p2.print(1, () => label()); eq(offsets(mock).at(-1), -16);
    },
    async 'printer: never pulls back more than 7 mm'() {
      const {mock, p} = await setup(); p.setCalibration({offset: 80, tear: 999}); await p.print(1, () => label()); p.setCalibration({offset: -99, tear: 0});
      eq([p.calibration.offset, p.calibration.tear], [0, 0]); await p.print(1, () => label()); if (mock.maxBack > 56) throw new Error(`pulled ${mock.maxBack}`);
    },
    async 'printer: continuous tape is never searched for gaps'() {
      const {mock, p} = await setup(); await p.print(2, () => label(100), {gap: false}); eq(mock.log.includes('next'), false); eq(mock.prints.length, 2); eq(mock.prints[1].at - mock.prints[0].at, 132);
    },
    async 'printer: stopping a series leaves the tape ready'() {
      const {mock, p} = await setup(), stop = new AbortController();
      const n = await p.print(10, () => label(), {signal: stop.signal, onProgress: d => { if (d === 1) setTimeout(() => stop.abort(), 5); }});
      if (n >= 10 || n < 1) throw new Error(`printed ${n}`);
      await p.print(1, () => label()); eq(offsets(mock).every(o => o === 0), true); eq(mock.prints.length, n + 1);
    },
    async 'printer: refuses to print when the cover is open or the tape is out'() {
      const {mock, p} = await setup(); mock.status = 2; await rejects(p.print(1, () => label()), 'err_cover'); mock.status = 4; await rejects(p.print(1, () => label()), 'err_paper'); eq(mock.prints.length, 0);
      mock.status = 0; await p.print(1, () => label()); eq(offsets(mock), [0]);
    },
    async 'printer: retries a flaky connection and reconnects by itself'() {
      const {mock, p} = await setup({failConnects: 2}); mock.device.gatt.disconnect(); eq(p.connected, false); await p.print(1, () => label()); eq(mock.prints.length, 1);
    },
    async 'printer: a lost connection ends the job with an error'() {
      const {mock, p} = await setup({speed: 1}); setTimeout(() => mock.device.gatt.disconnect(), 150); await rejects(p.print(1, () => label()), 'err_lost'); eq(p.busy, false);
    },
    async 'printer: closing the chooser is reported'() { installMockPrinter({cancel: true}); await rejects(new LabelPrinter(memory()).choose(), 'err_cancelled'); },
    async 'printer: unknown models are never pulled back'() { const {mock, p} = await setup({model: 'XY-1', name: 'XY'}); eq(p.profile.verified, false); await p.print(2, () => label()); eq(mock.maxBack, 0); },
    async 'printer: auto-off'() { const {mock, p} = await setup(); await p.setAutoOff(30); eq([mock.autoOff, p.info.autoOff], [30, 30]); },
  };

  let bad = 0; const results = {};
  for (const [name, fn] of Object.entries(TESTS)) {
    const li = document.createElement('li');
    try { await fn(); li.textContent = name; results[name] = 'ok'; } catch (e) { bad++; li.className = 'bad'; li.textContent = `${name}: ${e.message}`; results[name] = e.message; console.error(name, e); }
    document.getElementById('list').append(li);
  }
  document.getElementById('sum').textContent = bad ? `${bad} failed` : `All ${Object.keys(TESTS).length} tests passed`;
  window.testResults = results;
})();

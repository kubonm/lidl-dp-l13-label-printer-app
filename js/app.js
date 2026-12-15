/* Editor UI. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /** h('button.cls', {onclick, title}, child, ...) */
  function h(tag, props = {}, ...kids) {
    const [name, ...cls] = tag.split('.'), el = document.createElement(name);
    if (cls.length) el.className = cls.join(' ');
    for (const [k, v] of Object.entries(props)) {
      if (v == null) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k.startsWith('aria') || k === 'role' || k === 'list') el.setAttribute(k.replace('aria', 'aria-'), v);
      else if (k === 'style') Object.assign(el.style, v);
      else el[k] = v;
    }
    el.append(...kids.flat().filter(k => k != null && k !== false));
    return el;
  }

  const UI = {
    undo: 'M8 5L3.5 9.5 8 14M4 9.5h10a6 6 0 0 1 0 12h-3', redo: 'M16 5l4.5 4.5L16 14M20 9.5H10a6 6 0 0 0 0 12h3',
    labels: 'M3 5h18v5.5H3zM3 14h18v5.5H3zM7 7.8h7M7 16.8h4', help: 'M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 17.5v.3M12 2.5a9.5 9.5 0 1 0 .01 0z',
    table: 'M3 4h18v16H3zM3 9.5h18M3 14.7h18M9.5 4v16', text: 'M4 7V4h16v3M12 4v16M8.5 20h7', qr: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM6.5 6.5v.01M17.5 6.5v.01M6.5 17.5v.01M14 14h3v3M21 14v3.5M14 21h3M21 21h-.5',
    barcode: 'M3 5v14M6.5 5v14M9 5v14M13 5v14M15.5 5v14M19 5v14M21 5v14', image: 'M3 4h18v16H3zM3 16l5-5 5 5 3-3 5 5M15.5 8.5v.01',
    clear: 'M4 6h16M9 6V3.5h6V6M6 6l1 14.5h10L18 6M10 10.5v6M14 10.5v6', icon: 'M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z', shape: 'M3 3h11v11H3zM15 9.5a6 6 0 1 1-5.5 5.5',
    duplicate: 'M8 8h13v13H8zM16 8V3H3v13h5', del: 'M4 6h16M9 6V3.5h6V6M6 6l1 14.5h10L18 6', front: 'M12 20V5M6 11l6-6 6 6', back: 'M12 4v15M6 13l6 6 6-6',
    poster: 'M2.5 8h6v8h-6zM9.5 8h5v8h-5zM15.5 8h6v8h-6zM4.5 12h15', scan: 'M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4M7 8v8M10 8v8M13.5 8v8M17 8v8',
    share: 'M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12v8h14v-8', install: 'M12 3.5V15M7.5 10.5L12 15l4.5-4.5M4 20h16',
    rotate: 'M20 4v5.5h-5.5M19.5 9.5A8 8 0 1 0 20 14', center_h: 'M12 3v18M5 8h14v8H5z', center_v: 'M3 12h18M8 5h8v14H8z', fill_label: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
    left: 'M4 6h16M4 12h10M4 18h13', center: 'M4 6h16M7 12h10M5.5 18h13', right: 'M4 6h16M10 12h10M7 18h13', prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18',
  };
  function svg(d, filled) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true');
    for (const [path, fill] of [[d, false], [filled, true]]) if (path) {
      const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', path); if (fill) { p.setAttribute('fill', 'currentColor'); p.setAttribute('stroke', 'none'); } s.append(p);
    }
    return s;
  }
  const icBtn = (key, onclick, disabled) => h('button.ic', {onclick, title: t(key), ariaLabel: t(key), disabled}, svg(UI[key]));

  // ---- storage
  const store = {
    get(k, def) { try { return JSON.parse(localStorage.getItem('stitkovacka.' + k)) ?? def; } catch { return def; } },
    set(k, v) { try { localStorage.setItem('stitkovacka.' + k, JSON.stringify(v)); return true; } catch { return false; } },
  };
  const VERSION = '1.0.1';
  const MM = 96 / 25.4; // CSS pixels per millimetre as browsers assume; screens differ, hence the calibration
  const prefs = {lang: null, density: 1, insertAs: 'text', real: false, mm: MM, smooth: true, ...store.get('prefs', {})};
  const savePrefs = () => store.set('prefs', prefs);

  // ---- state
  I18N.set(prefs.lang || I18N.detect());
  let doc = Label.cleanDoc(store.get('doc', null) || {...TEMPLATES.tpl_welcome(), name: t('tpl_welcome')});
  let selId = null, tab = 'label', rowIndex = 0, rows = [], out = null, px = 4, guides = [];
  const sel = () => doc.els.find(e => e.id === selId);
  const printer = new LabelPrinter({
    load: name => store.get('printer.' + name, null),
    save: (name, c) => store.set('printer.' + name, c),
  });

  // ---- history: JSON snapshots
  let past = [], future = [], snapshot = JSON.stringify(doc), storageWarned = false;
  function commit() {
    const now = JSON.stringify(doc);
    if (now === snapshot) return;
    past.push(snapshot); if (past.length > 100) past.shift();
    for (let size = past.reduce((a, x) => a + x.length, 0); size > 3e7 && past.length > 1;) size -= past.shift().length; // big tables
    future = []; snapshot = now; persist(); historyButtons();
  }
  function persist() {
    if (!store.set('doc', doc) && !storageWarned) { storageWarned = true; toast(t('err_storage'), {bad: true}); }
  }
  function travel(from, to) {
    commit(); if (!from.length) return;
    to.push(snapshot); snapshot = from.pop(); doc = JSON.parse(snapshot);
    if (!sel()) selId = null;
    persist(); historyButtons(); refresh();
  }
  const undo = () => { commit(); travel(past, future); }, redo = () => travel(future, past);
  const historyButtons = () => { $('undo').disabled = !past.length; $('redo').disabled = !future.length; };
  function openDoc(d) { commit(); doc = Label.cleanDoc(d); selId = null; rowIndex = 0; tab = 'label'; commit(); refresh(); }

  // ---- toasts (popover = top layer, so they also show above dialogs)
  $('toasts').popover = 'manual';
  function toast(msg, {bad, action, label, ms = bad ? 8000 : 4500} = {}) {
    const box = $('toasts'), el = h('div.toast' + (bad ? '.bad' : ''), {}, h('span', {}, msg));
    const close = () => { el.remove(); if (!box.children.length && box.matches(':popover-open')) box.hidePopover(); };
    if (action) el.append(h('button.act', {onclick: () => { close(); action(); }}, label));
    el.append(h('button', {onclick: close, ariaLabel: t('close')}, '✕'));
    while (box.children.length > 2) box.firstChild.remove();
    box.append(el); if (box.matches(':popover-open')) box.hidePopover(); box.showPopover();
    setTimeout(close, action ? 20000 : ms);
    return close;
  }
  function fail(e) {
    console.error(e);
    const code = e instanceof PrinterError ? e.code : 'err_bluetooth';
    // The chooser needs a fresh click, so retries go through a button.
    const retry = {err_cancelled: ['all', 'show_all'], err_connect: ['choose', 'choose_again'], err_not_connected: ['choose', 'connect']}[code];
    toast(t(code), {bad: code !== 'err_cancelled', ...(retry && {action: () => connect(retry[0]), label: t(retry[1])})});
  }

  // ---- drawing the stage
  let queued = false;
  const draw = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; paint(); }); } };
  const refresh = () => { buildPanel(); $('docName').value = doc.name; draw(); };

  function paint() {
    rows = Label.seriesRows(doc.series); rowIndex = clamp(rowIndex, 0, Math.max(0, rows.length - 1));
    out = Label.render(doc, rows[rowIndex]);
    prefs.smooth ? smoothCanvas(out, $('canvas')) : Label.toCanvas(out, $('canvas')); $('canvas').classList.toggle('smooth', prefs.smooth);
    Label.loadImages(doc).then(fresh => fresh && draw());

    const tape = doc.size.tape * DPMM, box = $('scroller'), W = out.W;
    px = prefs.real ? prefs.mm / DPMM : clamp(Math.min((box.clientWidth - 90) / W, (box.clientHeight - 84) / tape), 1.2, 5.5);
    const matW = Math.max(box.clientWidth, W * px + 90), left = Math.round((matW - W * px) / 2), top = Math.round((box.clientHeight - tape * px) / 2) + 6;
    const mat = $('mat').style;
    mat.width = matW + 'px';
    for (const [k, v] of [['--mm', DPMM * px], ['--cm', DPMM * 10 * px], ['--ox', left], ['--oy', top]]) mat.setProperty(k, v + 'px');
    const head = (tape - HEAD) / 2 * px, gap = doc.size.media === 'gap', radius = gap ? 1.5 * DPMM * px : 0;
    const put = (el, s) => { for (const k in s) el.style[k] = typeof s[k] === 'number' ? s[k] + 'px' : s[k]; };
    put($('liner'), {top, height: tape * px});
    put($('label'), {left, top, width: W * px, height: tape * px, borderRadius: radius});
    for (const el of [$('canvas'), $('safe'), $('overlay')]) put(el, {top: head, height: HEAD * px, ...(el.id !== 'safe' && {width: W * px})});
    const m = Label.edge(doc) * px; put($('endL'), {left: 0, width: m, height: tape * px, display: m ? '' : 'none'}); put($('endR'), {left: W * px - m, width: m, height: tape * px, display: m ? '' : 'none'});
    $('zoom').ariaPressed = String(prefs.real); $('calib').hidden = !prefs.real;
    const pitch = (W + 7 * DPMM) * px;
    [...$('liner').children].forEach((g, i) => { g.hidden = !gap; put(g, {left: left + (i ? pitch : -pitch), width: W * px, borderRadius: radius}); });
    $('rule').replaceChildren(...Array.from({length: Math.floor(W / 80) + 1}, (_, i) => h('span', {style: {left: left + i * 80 * px + 'px', top: top - 24 + 'px'}}, String(i * 10))));
    $('sizeInfo').textContent = `${+(W / DPMM).toFixed(1)} × ${doc.size.tape} mm`;
    $('clear').disabled = !doc.els.length; $('pager').hidden = rows.length < 2;
    $('rowInfo').textContent = `${rows.length && rowIndex + 1} / ${rows.length}`;
    $('prevRow').disabled = !rowIndex; $('nextRow').disabled = rowIndex >= rows.length - 1;
    overlay(); warning(); paintModes(); printButton();
  }

  /** The printed dots blur into smooth shapes on paper; scale the dots up softly and cut them at half grey to show that. */
  const scratch = document.createElement('canvas');
  function smoothCanvas(res, canvas) {
    const {W} = res, H = HEAD, k = Math.max(1, Math.min(6, Math.round(px * (devicePixelRatio || 1)), Math.floor(Math.sqrt(9e6 / (W * H)))));
    Label.toCanvas(res, scratch);
    canvas.width = W * k; canvas.height = H * k;
    const g = canvas.getContext('2d', {willReadFrequently: true});
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(scratch, 0, 0, W * k, H * k);
    if (k < 2) return;
    const d = g.getImageData(0, 0, W * k, H * k), p = d.data;
    for (let i = 0; i < p.length; i += 4) { const v = clamp((p[i] - 128) * 3.2 + 128, 26, 255); p[i] = p[i + 1] = p[i + 2] = v; }
    g.putImageData(d, 0, 0);
  }

  const GRIPS = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
  const keepsRatio = e => e.type === 'image' || e.type === 'icon' || e.type === 'qr';
  let hoverId = null;
  function overlay() {
    const kids = [];
    for (const e of doc.els) {
      const on = e.id === selId, bad = out.warnings.get(e.id)?.startsWith('err_'), cut = out.warnings.get(e.id) === 'warn_edge';
      if (!on && !bad && !cut && e.id !== hoverId) continue;
      const el = h('div.hit' + (on ? '.sel' : '.hover') + (bad ? '.bad' : cut ? '.cut' : ''), {style: {left: e.x * px + 'px', top: e.y * px + 'px', width: e.w * px + 'px', height: e.h * px + 'px', rotate: e.rot + 'deg'}});
      if (on && e.type !== 'poster') for (const [gx, gy] of GRIPS) {
        if (keepsRatio(e) && !(gx && gy)) continue;
        if (e.type === 'shape' && e.kind === 'line' && gy) continue;
        if ((!gx && e.w * px < 46) || (!gy && e.h * px < 46 && !(e.type === 'shape' && e.kind === 'line'))) continue;
        const angle = (Math.atan2(gy, gx) * 180 / Math.PI + e.rot + 360) % 180, cursor = ['ew', 'nwse', 'ns', 'nesw'][Math.round(angle / 45) % 4] + '-resize';
        el.append(h('div.grip', {style: {left: (gx + 1) * 50 + '%', top: (gy + 1) * 50 + '%', cursor}, onpointerdown: ev => startResize(ev, e, gx, gy)}));
      }
      kids.push(el);
    }
    for (const g of guides) kids.push(h('div.guide', {style: g.x != null ? {left: g.x * px + 'px', top: '-12px', bottom: '-12px', width: '1px'} : {top: g.y * px + 'px', left: '-12px', right: '-12px', height: '1px'}}));
    $('overlay').replaceChildren(...kids);
  }

  // ---- pointer editing
  const rad = e => e.rot * Math.PI / 180;
  const turn = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  function toDots(ev) { const r = $('overlay').getBoundingClientRect(); return [(ev.clientX - r.left) / px, (ev.clientY - r.top) / px]; }
  function hitTest(x, y) {
    const slack = 5 / px;
    for (const e of [...doc.els].reverse()) {
      const [dx, dy] = turn(x - e.x - e.w / 2, y - e.y - e.h / 2, -rad(e));
      if (Math.abs(dx) <= Math.max(e.w / 2, 8) + slack && Math.abs(dy) <= Math.max(e.h / 2, 4) + slack) return e;
    }
  }
  function drag(ev, move) {
    ev.preventDefault(); ev.stopPropagation();
    const target = $('label'), id = ev.pointerId; target.setPointerCapture(id);
    const end = () => { target.removeEventListener('pointermove', onMove); target.removeEventListener('pointerup', end); target.removeEventListener('pointercancel', end); guides = []; commit(); syncPosition(); draw(); };
    const onMove = e => { if (e.pointerId === id) { move(e); syncPosition(); draw(); } };
    target.addEventListener('pointermove', onMove); target.addEventListener('pointerup', end); target.addEventListener('pointercancel', end);
  }

  $('label').addEventListener('pointerdown', ev => {
    if (ev.button) return;
    const [x0, y0] = toDots(ev), e = hitTest(x0, y0);
    document.activeElement?.blur?.();
    if (!e) return select(null);
    if (e.id !== selId) select(e.id);
    if (e.type === 'poster') return; // always covers the whole label
    const start = {x: e.x, y: e.y}, others = doc.els.filter(o => o !== e).map(Label.bounds);
    const fixedWidth = doc.size.media === 'gap' || !doc.size.auto;
    const m = Label.edge(doc) || 4, snapX = [m, ...(fixedWidth ? [out.W / 2, out.W - m] : []), ...others.flatMap(b => [b.l, b.cx, b.r])];
    const snapY = [0, HEAD / 2, HEAD, ...others.flatMap(b => [b.t, b.cy, b.b])];
    drag(ev, m => {
      const [x, y] = toDots(m);
      e.x = start.x + x - x0; e.y = start.y + y - y0;
      if (Math.hypot(x - x0, y - y0) * px < 4) { Object.assign(e, start); return; }
      guides = [];
      if (!m.altKey) {
        const b = Label.bounds(e), snap = (lines, points) => {
          let best = null;
          for (const l of lines) for (const p of points) { const d = l - p; if (Math.abs(d) * px < 7 && (!best || Math.abs(d) < Math.abs(best.d))) best = {d, l}; }
          return best;
        };
        const sx = snap(snapX, [b.l, b.cx, b.r]), sy = snap(snapY, [b.t, b.cy, b.b]);
        if (sx) { e.x += sx.d; guides.push({x: sx.l}); } if (sy) { e.y += sy.d; guides.push({y: sy.l}); }
      }
      e.x = Math.round(e.x); e.y = Math.round(e.y);
    });
  });
  $('label').addEventListener('pointermove', ev => {
    if (ev.buttons || ev.pointerType === 'touch') return;
    const e = hitTest(...toDots(ev)), id = e?.id ?? null; $('label').style.cursor = e ? 'move' : '';
    if (id !== hoverId) { hoverId = id; if (out) overlay(); }
  });
  $('label').addEventListener('pointerleave', () => { hoverId = null; if (out) overlay(); });
  $('label').addEventListener('dblclick', () => { tab = 'element'; buildPanel(); const f = $('panel').querySelector('textarea, input'); f?.focus(); f?.select?.(); });
  $('scroller').addEventListener('pointerdown', ev => { if (!$('label').contains(ev.target)) select(null); });

  function startResize(ev, e, gx, gy) {
    const a = rad(e), s = {w: e.w, h: e.h, cx: e.x + e.w / 2, cy: e.y + e.h / 2}, [ox, oy] = turn(-gx * s.w / 2, -gy * s.h / 2, a), ax = s.cx + ox, ay = s.cy + oy;
    drag(ev, m => {
      const [x, y] = toDots(m), [dx, dy] = turn(x - ax, y - ay, -a);
      let w = gx ? Math.max(6, dx * gx) : s.w, h2 = gy ? Math.max(6, dy * gy) : s.h;
      if (keepsRatio(e)) { const k = Math.max(w / s.w, h2 / s.h); w = s.w * k; h2 = s.h * k; }
      w = Math.round(w); h2 = Math.round(h2);
      const [mx, my] = turn(gx * w / 2, gy * h2 / 2, a);
      Object.assign(e, {w, h: h2, x: Math.round(ax + mx - w / 2), y: Math.round(ay + my - h2 / 2)});
    });
  }

  function select(id) { if (id === selId && (id || tab !== 'element')) return; commit(); selId = id; tab = id ? 'element' : tab === 'element' ? 'label' : tab; buildPanel(); draw(); }

  // ---- adding elements
  function add(e, focus) {
    commit();
    const el = Label.cleanElement(e);
    if (e.x == null) { const W = Label.labelWidth(doc); el.x = Math.round((W - el.w) / 2); el.y = Math.round((HEAD - el.h) / 2); if (doc.size.media === 'cont' && doc.size.auto && doc.els.length) el.x = Math.round(Math.max(...doc.els.map(o => Label.bounds(o).r))) + 8; }
    doc.els.push(el); selId = el.id; tab = 'element'; commit(); buildPanel(); draw();
    if (focus) { const f = $('panel').querySelector('textarea, input'); f?.focus({preventScroll: true}); f?.select?.(); }
  }
  const ADD = {
    text: () => add({type: 'text', text: t('text'), w: 120, h: 40}, true),
    qr: () => add({type: 'qr', w: 84, h: 84}, true),
    barcode: () => add({type: 'barcode', w: 200, h: 64}, true),
    image: () => pickFile('image/*', addImage),
    icon: () => iconDialog(name => add({type: 'icon', name, w: 64, h: 64})),
    shape: () => add({type: 'shape', w: 100, h: 60}),
    poster: () => { // a label of its own, because it changes what a series means
      openDoc({size: doc.size, els: [{type: 'poster', text: t('ex_poster'), w: Label.labelWidth(doc), h: HEAD}]}); tiles(doc.els[0]); commit(); select(doc.els[0].id);
      const f = $('panel').querySelector('textarea'); f?.focus({preventScroll: true}); f?.select();
    },
    scan: () => scanDialog(),
  };
  /** A big text needs one label per tile. */
  function tiles(e) { Object.assign(doc.series, {mode: 'count', start: 1, step: 1, count: e.rows * e.cols, keep: false}); rowIndex = 0; }
  // Phones know .csv under several types (text/comma-separated-values, text/plain...) and grey out files
  // whose type is not listed. The format is recognised from the content anyway, so they get no filter.
  const PHONE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
  const TABLES = PHONE ? '' : '.xlsx,.xlsm,.csv,.tsv,.txt,text/csv,text/comma-separated-values,text/tab-separated-values,text/plain,application/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  function pickFile(accept, use) { const f = $('file'); f.accept = accept; f.value = ''; f.onchange = () => f.files[0] && use(f.files[0]); f.click(); }

  /** Shrink to what the head can resolve, so documents stay small. */
  async function readImage(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode();
      const w0 = img.naturalWidth || 300, h0 = img.naturalHeight || 300, k = Math.min(1, 800 / Math.max(w0, h0)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return {src: c.toDataURL('image/png'), ratio: c.width / c.height};
    } finally { URL.revokeObjectURL(url); }
  }
  async function addImage(file) {
    try {
      const {src, ratio} = await readImage(file), W = Label.labelWidth(doc); let h1 = 88, w = h1 * ratio;
      if (w > W - 8) { w = Math.max(8, W - 8); h1 = w / ratio; }
      add({type: 'image', src, w: Math.round(w), h: Math.round(h1)});
    } catch (e) { console.error(e); toast(t('err_file'), {bad: true}); }
  }
  function duplicate() { const e = sel(); if (e) add({...e, x: e.x + 8, y: e.y + 8}); }
  function remove() { if (!sel()) return; commit(); doc.els = doc.els.filter(e => e.id !== selId); selId = null; tab = 'label'; commit(); refresh(); }
  /** Empty label, one label per print. A loaded table stays available under Series. */
  function clearAll() { commit(); doc.els = []; doc.series.mode = 'off'; selId = null; tab = 'label'; rowIndex = 0; commit(); refresh(); toast(t('cleared'), {label: t('undo'), action: undo}); }
  function order(d) { const i = doc.els.findIndex(e => e.id === selId), j = i + d; if (i < 0 || j < 0 || j >= doc.els.length) return; [doc.els[i], doc.els[j]] = [doc.els[j], doc.els[i]]; commit(); draw(); }

  // ---- inspector controls
  const edited = (rebuild) => { draw(); if (rebuild) { commit(); buildPanel(); } };
  const field = (label, control, extra) => h('label.field', {}, h('span', {}, label, extra ?? null), control);
  const area = (obj, key, cls = '', after) => h('textarea' + cls, {value: obj[key], spellcheck: false, oninput: ev => { obj[key] = ev.target.value; after?.(); edited(); }, onchange: commit});
  const input = (obj, key, props = {}) => h('input', {value: obj[key], autocomplete: 'off', spellcheck: false, oninput: ev => { obj[key] = ev.target.value; edited(); }, onchange: commit, ...props});
  const number = (obj, key, min, max, step = 1) => h('input', {type: 'number', value: obj[key], min, max, step, oninput: ev => {
    const v = ev.target.valueAsNumber; if (v >= min && v <= max) { obj[key] = v; edited(); }
  }, onchange: ev => { const v = ev.target.valueAsNumber; obj[key] = Number.isFinite(v) ? clamp(v, min, max) : obj[key]; ev.target.value = obj[key]; edited(); commit(); }});
  const check = (obj, key, label, rebuild) => h('label.check', {}, h('input', {type: 'checkbox', checked: obj[key], onchange: ev => { obj[key] = ev.target.checked; edited(rebuild); commit(); }}), label);
  const choose = (obj, key, options, rebuild) => h('select', {onchange: ev => { obj[key] = ev.target.value; edited(rebuild); commit(); }}, options.map(([v, l]) => h('option', {value: v, selected: obj[key] === v}, l)));
  const segmented = (obj, key, options, rebuild) => h('div.seg', {role: 'group'}, options.map(([v, l, title]) => h('button', {title, ariaLabel: title, ariaPressed: String(obj[key] === v), onclick: ev => {
    obj[key] = v; for (const b of ev.currentTarget.parentNode.children) b.setAttribute('aria-pressed', b === ev.currentTarget); if (obj === prefs) savePrefs(); edited(rebuild); commit();
  }}, l)));
  const range = (obj, key, label, min, max, step = 1) => {
    const val = h('span', {}, String(obj[key]));
    return field(label, h('input', {type: 'range', min, max, step, value: obj[key], oninput: ev => { obj[key] = ev.target.valueAsNumber; val.textContent = obj[key]; edited(); }, onchange: commit, ondblclick: ev => { if (min < 0) { obj[key] = ev.target.value = 0; val.textContent = 0; edited(); commit(); } }}), val);
  };

  let localFonts = null;
  async function loadFonts() {
    try { localFonts = [...new Set((await window.queryLocalFonts()).map(f => f.family))]; buildPanel(); } catch (e) { console.warn(e); }
  }
  const fontList = e => [...new Set([e.font, ...(localFonts || Label.FONTS)])].map(f => [f, f]);

  const PANEL = {
    text: e => [
      field(t('content'), area(e, 'text', '.big')),
      field(t('font'), choose(e, 'font', fontList(e))),
      !localFonts && window.queryLocalFonts && h('div', {}, h('button.btn', {onclick: loadFonts}, t('all_fonts'))),
      h('div.checks', {}, check(e, 'bold', t('bold')), check(e, 'italic', t('italic')), check(e, 'invert', t('inverted'))),
      h('div.field', {}, h('span', {}, t('align')), segmented(e, 'align', ['left', 'center', 'right'].map(a => [a, svg(UI[a]), t(a)]))),
      check(e, 'fit', t('fit'), true), check(e, 'wrap', t('wrap')),
      !e.fit && range(e, 'size', t('size'), 8, 120),
      h('div.row', {}, range(e, 'spacing', t('spacing'), -5, 20), range(e, 'leading', t('leading'), 0.7, 2, 0.05)),
    ],
    qr: e => [
      field(t('content'), h('select', {onchange: ev => {
        e.kind = ev.target.value;
        if (e.kind === 'pay') { e.symbol = 'qr'; e.ecc = 'L'; const cx = e.x + e.w / 2; e.w = e.h = 96; e.y = 0; e.x = Math.round(clamp(cx - 48, 0, Math.max(0, Label.labelWidth(doc) - 96))); } // dense, needs all the room
        edited(true);
      }}, ['text', 'wifi', 'vcard', 'pay'].map(k => h('option', {value: k, selected: e.kind === k}, t('kind_' + k))))),
      ...{
        text: () => [area(e, 'data')],
        wifi: () => [field(t('ssid'), input(e, 'ssid')),
          h('div.row', {}, field(t('security'), choose(e, 'auth', [['WPA', 'WPA / WPA2'], ['WEP', 'WEP'], ['nopass', t('open_net')]], true)), e.auth !== 'nopass' && field(t('pass'), input(e, 'pass')))],
        vcard: () => [field(t('full_name'), input(e, 'name')), field(t('org'), input(e, 'org')), h('div.row', {}, field(t('phone'), input(e, 'phone', {type: 'tel'})), field(t('email'), input(e, 'email', {type: 'email'}))), field(t('web'), input(e, 'web'))],
        pay: () => [field(t('pay_standard'), choose(e, 'standard', [['sk', 'PAY by square (SK)'], ['cz', 'QR Platba (CZ)'], ['eu', 'EPC QR (SEPA)']], true)), field('IBAN', input(e, 'iban')),
          h('div.row', {}, field(t('amount') + (e.standard === 'cz' ? ' (Kč)' : ' (€)'), input(e, 'amount', {inputMode: 'decimal'})), field(t('vs'), input(e, 'vs', {inputMode: 'numeric'}))),
          field(t('payee'), input(e, 'payee')), field(t('pay_note'), input(e, 'note')), h('p.hint', {}, t('pay_hint'))],
      }[e.kind](),
      e.kind !== 'pay' && field(t('type'), segmented(e, 'symbol', [['qr', 'QR'], ['dm', 'DataMatrix']], true)),
      e.symbol === 'qr' && field(t('ecc'), segmented(e, 'ecc', [['L', '7 %'], ['M', '15 %'], ['Q', '25 %'], ['H', '30 %']])),
    ],
    poster: e => {
      const size = key => h('input', {type: 'number', min: 1, max: key === 'cols' ? 30 : 12, value: e[key], onchange: ev => { e[key] = clamp(Math.round(ev.target.valueAsNumber) || 1, 1, +ev.target.max); tiles(e); edited(true); }});
      return [field(t('content'), area(e, 'text', '.big')), field(t('font'), choose(e, 'font', fontList(e))), h('div.checks', {}, check(e, 'bold', t('bold')), check(e, 'italic', t('italic'))),
        h('div.row', {}, field(t('poster_cols'), size('cols')), field(t('poster_rows'), size('rows'))), h('p.hint', {}, t('poster_hint', e.rows * e.cols))];
    },
    barcode: e => [field(t('type'), choose(e, 'format', [['code128', 'Code 128'], ['ean13', 'EAN-13 / UPC'], ['ean8', 'EAN-8']])), field(t('content'), input(e, 'data')), check(e, 'caption', t('caption'))],
    image: e => [
      h('div.field', {}, h('span', {}, t('rendering')), h('div.modes', {id: 'modes'}, MODES.map(m => h('button', {ariaPressed: String(e.mode === m), onclick: () => { e.mode = m; edited(true); }}, h('canvas'), t(m))))),
      range(e, 'light', t('light'), -100, 100), range(e, 'contrast', t('contrast'), -100, 100), range(e, 'sharp', t('sharp'), 0, 100),
      h('div.checks', {}, check(e, 'auto', t('auto_levels')), check(e, 'invert', t('negative'))),
      h('div.btns', {}, h('button.btn', {onclick: () => trim(e)}, t('trim')), h('button.btn', {onclick: () => pickFile('image/*', async f => { try { const {src, ratio} = await readImage(f); e.src = src; e.w = Math.round(e.h * ratio); commit(); refresh(); } catch { toast(t('err_file'), {bad: true}); } })}, t('replace_image'))),
    ],
    icon: e => [iconGrid(e.name, name => { e.name = name; edited(true); }), ICONS[e.name].s && range(e, 'weight', t('weight'), 0.5, 5, 0.1), check(e, 'invert', t('inverted'))],
    shape: e => [
      segmented(e, 'kind', ['rect', 'ellipse', 'line'].map(k => [k, t(k)]), true),
      range(e, 'stroke', t('weight'), 1, 20), e.kind === 'rect' && range(e, 'radius', t('radius'), 0, 48),
      h('div.checks', {}, e.kind !== 'line' && check(e, 'fill', t('filled')), check(e, 'dash', t('dashed'))),
    ],
  };
  const MODES = ['floyd', 'atkinson', 'bayer', 'halftone', 'threshold'];
  /** Live thumbnails: the picture in every rendering, with the current settings. */
  function paintModes() {
    const box = $('modes'), e = sel(); if (!box || e?.type !== 'image') return;
    [...box.querySelectorAll('canvas')].forEach((c, i) => { const w = Math.min(e.w, 400); Label.toCanvas(Label.render({size: {media: 'gap', len: w / DPMM}, els: [{...e, mode: MODES[i], rot: 0, x: 0, y: Math.round((HEAD - e.h) / 2)}]}), c); });
  }
  /** Cut off empty or single-coloured edges. */
  async function trim(e) {
    const img = new Image(); img.src = e.src; try { await img.decode(); } catch { return; }
    const c = document.createElement('canvas'), g = c.getContext('2d', {willReadFrequently: true}), w = c.width = img.naturalWidth, hh = c.height = img.naturalHeight; g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, w, hh).data, same = i => d[3] < 8 ? d[i + 3] < 8 : Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) < 48 && d[i + 3] > 8;
    let l = w, r = -1, top = hh, b = -1;
    for (let y = 0, i = 0; y < hh; y++) for (let x = 0; x < w; x++, i += 4) if (!same(i)) { if (x < l) l = x; if (x > r) r = x; if (y < top) top = y; if (y > b) b = y; }
    if (r < l || (r - l === w - 1 && b - top === hh - 1)) return toast(t('trim_none'));
    const cut = document.createElement('canvas'); cut.width = r - l + 1; cut.height = b - top + 1; cut.getContext('2d').drawImage(c, -l, -top);
    e.src = cut.toDataURL('image/png'); e.w = Math.round(e.h * cut.width / cut.height); commit(); refresh();
  }
  const iconGrid = (current, use) => h('div.icons', {}, Object.entries(ICONS).map(([name, i]) => h('button', {ariaPressed: String(name === current), ariaLabel: name, title: name, onclick: () => use(name)}, svg(i.s, i.f))));

  function elementPanel() {
    const e = sel();
    if (!e) return [h('p.hint', {}, t('nothing_selected'))];
    const W = () => Label.labelWidth(doc), act = fn => () => { fn(); commit(); syncPosition(); draw(); };
    return [
      h('div.acts', {}, icBtn('duplicate', duplicate), icBtn('rotate', act(() => { e.rot = (e.rot + 90) % 360; })), icBtn('center_h', act(() => { e.x = Math.round((W() - e.w) / 2); })), icBtn('center_v', act(() => { e.y = Math.round((HEAD - e.h) / 2); })),
        icBtn('fill_label', act(() => {
          const w = W() - 2 * Math.max(6, Label.edge(doc)), hh = HEAD - 8;
          if (keepsRatio(e)) { const k = Math.min(w / e.w, hh / e.h); e.w = Math.round(e.w * k); e.h = Math.round(e.h * k); } else { const side = e.rot % 180 !== 0; e.w = side ? hh : w; e.h = side ? w : hh; }
          e.x = Math.round((W() - e.w) / 2); e.y = Math.round((HEAD - e.h) / 2);
        })), icBtn('front', () => order(1)), icBtn('back', () => order(-1)), icBtn('del', remove)),
      h('p.warn', {id: 'warning', hidden: true}),
      ...PANEL[e.type](e),
      e.type !== 'poster' && h('details', {open: positionOpen, ontoggle: ev => { positionOpen = ev.target.open; }}, h('summary', {}, t('position')), h('div', {},
        h('div.row', {}, posField('X', 'x'), posField('Y', 'y'), field(t('angle'), Object.assign(number(e, 'rot', -360, 360), {id: 'pos_rot'}))),
        h('div.row', {}, posField(t('width'), 'w'), posField(t('height'), 'h')))),
    ];
  }
  let positionOpen = false;
  /** Positions are edited in millimetres and stored in dots. */
  const posField = (label, key) => field(label, h('input', {id: 'pos_' + key, type: 'number', step: 0.5, value: +(sel()[key] / DPMM).toFixed(2), onchange: commit, oninput: ev => {
    const v = Math.round(ev.target.valueAsNumber * DPMM), e = sel(); if (!e || !Number.isFinite(v) || ((key === 'w' || key === 'h') && v < 1)) return; e[key] = clamp(v, -2400, 2400); draw();
  }}));
  function syncPosition() { const e = sel(); if (e) for (const k of ['x', 'y', 'w', 'h', 'rot']) { const f = $('pos_' + k); if (f) f.value = k === 'rot' ? e.rot : +(e[k] / DPMM).toFixed(2); } }
  function warning() { const p = $('warning'); if (!p) return; const w = out.warnings.get(selId); p.hidden = !w; if (w) p.textContent = t(w); }

  function labelPanel() {
    const s = doc.size, cont = s.media === 'cont';
    return [
      h('div.field', {}, h('span', {}, t('tape')), segmented(s, 'media', [['gap', t('media_gap')], ['cont', t('media_cont')]], true)),
      cont && check(s, 'auto', t('auto_length'), true),
      h('div.row', {}, !(cont && s.auto) && field(t('length'), number(s, 'len', 10, 300, 1)), field(t('tape_width'), number(s, 'tape', 12, 30, 1))),
      !cont && h('div.btns', {}, [30, 40, 50].map(l => h('button.btn', {onclick: () => { s.len = l; edited(true); }}, `${l} mm`))),
      !(cont && s.auto) && field(t('margin'), number(s, 'margin', 0, 5, 0.5)), !(cont && s.auto) && h('p.hint', {}, t('margin_hint')),
      h('p.hint', {}, t('size_hint')),
      h('h3', {}, t('options')), check(s, 'turn', t('turn')), check(s, 'mirror', t('mirror')), h('label.check', {}, h('input', {type: 'checkbox', checked: prefs.smooth, onchange: ev => { prefs.smooth = ev.target.checked; savePrefs(); draw(); }}), t('smooth_preview')),
      h('div.btns', {}, h('button.btn', {onclick: savePNG}, t('save_png'))),
    ];
  }

  function seriesPanel() {
    const s = doc.series, list = [segmented(s, 'mode', ['off', 'count', 'data', 'form'].map(m => [m, t('series_' + m)]), true)];
    if (s.mode === 'count') list.push(h('div.row', {}, field(t('start'), number(s, 'start', -1e9, 1e9)), field(t('step'), number(s, 'step', -1e6, 1e6)), field(t('count'), number(s, 'count', 1, 999))), check(s, 'keep', t('keep_numbers')), h('p.hint', {}, t('series_count_hint')));
    if (s.mode === 'form') list.push(...formSetup(s));
    if (s.mode === 'data') {
      const {names, rows: data} = Label.table(s);
      list.push(h('button.btn' + (data.length ? '' : '.main'), {onclick: () => pickFile(TABLES, openTable)}, svg(UI.table), t('csv_open')));
      if (data.length) list.push(
        h('button.btn', {onclick: tableDialog}, t('table_open', data.length - s.skip.filter(i => i < data.length).length, data.length)),
        check(s, 'header', t('header_row'), true),
        field(t('copies_col'), choose(s, 'copies', [['', t('copies_one')], ...names.map(n => [n, t('copies_from', n)])])),
        h('h3', {}, t('columns')),
        segmented(prefs, 'insertAs', ['text', 'qr', 'barcode'].map(k => [k, t(k)])),
        h('div.btns', {}, names.map(n => h('button.btn', {onclick: () => insertToken(`{{${n}}}`, prefs.insertAs)}, n))),
        h('p.hint', {}, t('columns_hint')),
        h('div', {}, h('button.btn', {onclick: () => layOut(names)}, t('as_label'))));
      const paste = h('textarea.mono', {value: s.csv, spellcheck: false, onchange: ev => { s.csv = ev.target.value; s.skip = []; commit(); refresh(); }});
      list.push(data.length ? h('details', {}, h('summary', {}, t('csv')), paste) : field(t('csv'), paste));
    }
    list.push(h('p.hint', {}, t('date_hint')));
    return list;
  }

  // ---- forms: labels with blanks to fill in
  function formSetup(s) {
    s.form = Label.formFields(doc);
    const name = h('input', {placeholder: t('form_name'), ariaLabel: t('form_name'), maxLength: 40, onkeydown: ev => { if (ev.key === 'Enter') addField(); }});
    const addField = () => { const key = name.value.replace(/[{}:+\s-]+/g, ' ').trim(); if (key) { insertToken(`{{${key}}}`, 'text'); refresh(); } else name.focus(); };
    return [
      s.form.length > 0 && h('button.btn.main', {onclick: formDialog}, t('form_fill')),
      ...s.form.map(f => h('div.row', {}, field(f.key, f.type === 'list' ? input(f, 'list', {placeholder: t('form_options')}) : formInput(f, edited)), h('label.field.kind', {}, h('span', {}, t('type')), choose(f, 'type', ['text', 'number', 'date', 'list'].map(k => [k, t('form_' + k)]), true)))),
      h('div.row', {}, name, h('button.btn', {onclick: addField}, t('form_add'))), h('p.hint', {}, t('form_hint')),
    ];
  }
  function formInput(f, changed) {
    const set = ev => { f.value = ev.target.value; changed(); };
    if (f.type !== 'list') return h('input', {type: f.type === 'number' ? 'text' : f.type, inputMode: f.type === 'number' ? 'decimal' : 'text', value: f.value, autocomplete: 'off', oninput: set, onchange: commit});
    const options = f.list.split(/[;,\n]/).map(x => x.trim()).filter(Boolean); if (options.length && !options.includes(f.value)) f.value = options[0];
    return h('select', {onchange: ev => { set(ev); commit(); }}, options.map(o => h('option', {value: o, selected: o === f.value}, o)));
  }
  function formDialog() {
    const s = doc.series; s.mode = 'form'; s.form = Label.formFields(doc);
    for (const f of s.form) if (f.type === 'date' && !f.value) { const d = new Date(); f.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
    const view = h('canvas.preview'), amount = h('input', {type: 'number', min: 1, max: 99, value: copies(), onchange: () => setCopies(+amount.value || 1)});
    const look = () => { Label.toCanvas(Label.render(doc, Label.seriesRows(s)[0]), view); draw(); };
    const controls = s.form.map(f => field(f.key, formInput(f, look)));
    show(doc.name || t('series_form'), [view, ...controls, h('div.row', {}, field(t('copies'), amount), h('button.btn.main.grow', {onclick: async () => {
      setCopies(+amount.value || 1); commit(); rows = Label.seriesRows(s); printButton(); await print(); if (!dialog.open && doc.series.mode === 'form') formDialog();
    }}, t('print')))], {small: true});
    Label.loadImages(doc).then(look); look(); dialog.querySelector('.dbody input, .dbody select')?.focus();
  }

  const keepTab = fn => { const keep = tab; fn(); tab = keep; buildPanel(); };
  function insertToken(token, as) {
    const e = sel(), key = {text: 'text', qr: 'data', barcode: 'data'}[as];
    if (e?.type === as) { e[key] += (e[key] && as === 'text' ? ' ' : '') + token; commit(); draw(); return; }
    keepTab(() => { add({type: as, [key]: token, ...{text: {w: 160, h: 40}, qr: {w: 84, h: 84}, barcode: {w: 200, h: 64}}[as]}); selId = null; });
    draw();
  }
  /** Stack every column except the one with copies; the first one is the heading. */
  function layOut(names) {
    const use = names.filter(n => n !== doc.series.copies).slice(0, 4), W = Label.labelWidth(doc), unit = 88 / (use.length + 0.8), x = Math.max(8, Label.edge(doc));
    commit(); let y = 4;
    doc.els = use.map((n, i) => { const hh = Math.round(unit * (i ? 1 : 1.8)), e = {type: 'text', text: `{{${n}}}`, x, y, w: W - 2 * x, h: hh - 3, bold: !i}; y += hh; return Label.cleanElement(e); });
    selId = null; commit(); refresh();
  }

  // ---- tables
  /** A table is loaded but the label shows none of its columns, so every label would come out the same. */
  function noColumn(d) {
    if (d.series.mode !== 'data') return false;
    const names = Label.table(d.series).names.map(n => n.toLowerCase()), used = Label.formFields(d).map(f => f.key.toLowerCase());
    return names.length > 0 && !used.some(k => names.includes(k));
  }
  async function openTable(file) {
    try {
      if (/^(image|video|audio)\//.test(file.type)) throw Object.assign(new Error('not a table'), {code: 'err_file'});
      const book = await Sheet.open(file), use = async i => {
        const data = await book.read(i);
        if (!data.length) return toast(t('err_empty'), {bad: true});
        commit(); Object.assign(doc.series, {mode: 'data', csv: Sheet.toText(data), skip: [], header: true, copies: ''}); tab = 'series'; selId = null; rowIndex = 0; commit(); refresh();
        toast(t(data.cut ? 'loaded_cut' : 'loaded', Math.max(0, data.length - 1)), {bad: data.cut});
        if (noColumn(doc)) toast(t('no_column'), {label: t('as_label'), action: () => layOut(Label.table(doc.series).names), ms: 15000});
      };
      if (book.sheets.length < 2) return await use(0);
      show(t('pick_sheet'), [h('div.btns', {}, book.sheets.map((name, i) => h('button.btn', {onclick: () => { dialog.close(); use(i).catch(tableFail); }}, name)))], {small: true});
    } catch (e) { tableFail(e); }
  }
  const tableFail = e => { console.error(e); toast(t(e.code || 'err_file'), {bad: true}); };

  function tableDialog() {
    const s = doc.series, {names, rows} = Label.table(s), data = rows.map(r => [...r]), skip = new Set(s.skip), boxes = [], lines = [];
    const save = () => { s.skip = [...skip].sort((a, b) => a - b); commit(); count.textContent = t('table_open', data.length - skip.size, data.length); };
    const edit = (i, k) => ev => {
      const v = ev.target.textContent.trim(); if (v === data[i][k]) return;
      data[i][k] = v; s.csv = Sheet.toText(s.header ? [Sheet.parseText(s.csv)[0], ...data] : data); commit();
    };
    const visible = () => lines.map((l, i) => l.hidden ? -1 : i).filter(i => i >= 0);
    const mark = on => () => { for (const i of visible()) { boxes[i].checked = on; on ? skip.delete(i) : skip.add(i); } save(); };
    const count = h('span.hint');
    data.forEach((r, i) => {
      boxes[i] = h('input', {type: 'checkbox', checked: !skip.has(i), ariaLabel: String(i + 1), onchange: ev => { ev.target.checked ? skip.delete(i) : skip.add(i); save(); }});
      lines[i] = h('tr', {}, h('td', {}, boxes[i]), h('td.num', {}, String(i + 1)), names.map((_, k) => h('td', {contentEditable: 'plaintext-only', spellcheck: false, onblur: edit(i, k), onkeydown: ev => { if (ev.key === 'Enter') { ev.preventDefault(); ev.target.blur(); } }}, r[k] ?? '')));
    });
    show(t('table'), [
      h('div.btns', {}, h('input.search', {type: 'search', placeholder: t('search'), ariaLabel: t('search'), oninput: ev => {
        const q = ev.target.value.toLowerCase(); lines.forEach((l, i) => { l.hidden = !!q && !data[i].some(c => c.toLowerCase().includes(q)); });
      }}), h('button.btn', {onclick: mark(true)}, t('sel_all')), h('button.btn', {onclick: mark(false)}, t('sel_none'))),
      h('div.tablebox', {}, h('table', {}, h('thead', {}, h('tr', {}, h('th'), h('th', {}, '#'), names.map(n => h('th', {}, n)))), h('tbody', {}, lines))),
      h('div.btns.between', {}, h('button.btn', {onclick: () => {
        s.csv = Sheet.toText([...Sheet.parseText(s.csv), names.map((_, k) => k ? '' : '…')]); commit(); tableDialog(); const last = dialog.querySelector('tbody tr:last-child td:nth-child(3)'); last.focus(); getSelection().selectAllChildren(last);
      }}, t('add_row')), count, h('button.btn.main', {onclick: () => dialog.close()}, t('done'))),
    ]);
    dialog.addEventListener('close', refresh, {once: true});
    save();
  }

  function stripDialog() {
    const s = {pitch: 17.5, text: t('ex_strip'), lines: true};
    const plain = (key, props) => h(key === 'text' ? 'textarea' : 'input', {value: s[key], ...props, oninput: ev => { s[key] = key === 'pitch' ? ev.target.valueAsNumber : ev.target.value; }});
    show(t('strip'), [
      h('p', {}, t('strip_hint')), field(t('pitch'), plain('pitch', {type: 'number', min: 5, max: 100, step: 0.5})), field(t('fields'), plain('text', {rows: 6})),
      h('label.check', {}, h('input', {type: 'checkbox', checked: true, onchange: ev => { s.lines = ev.target.checked; }}), t('dividers')), h('p.hint', {}, t('strip_tape')),
      h('div', {}, h('button.btn.main', {onclick: () => {
        const items = s.text.split('\n').map(x => x.trim()), w = Math.round(clamp(s.pitch || 17.5, 5, 100) * DPMM); while (items.length > 1 && !items.at(-1)) items.pop();
        if (items.length * w > MAX_ROWS) return toast(t('err_strip'), {bad: true});
        const cell = (text, i) => Label.cleanElement({type: 'text', text, x: i * w + 5, y: 10, w: w - 10, h: 76});
        const size = Math.min(48, ...items.filter(Boolean).map(x => Label.fitText(cell(x, 0), x).size)); // the same size in every field
        const els = items.flatMap((text, i) => [...(text ? [{...cell(text, i), fit: false, size}] : []), ...(s.lines && i ? [{type: 'shape', kind: 'line', x: i * w - 48, y: 45, w: 96, h: 6, rot: 90, stroke: 2}] : [])]);
        dialog.close(); openDoc({name: t('strip'), size: {media: 'cont', auto: false, len: items.length * w / DPMM}, els});
      }}, t('create'))),
    ], {small: true});
  }

  function buildPanel() {
    const top = $('panel').scrollTop;
    $('tabs').replaceChildren(...['element', 'label', 'series'].map(k => h('button', {role: 'tab', ariaSelected: String(k === tab), onclick: () => { commit(); tab = k; buildPanel(); draw(); }}, t('tab_' + k))));
    const make = {element: elementPanel, label: labelPanel, series: seriesPanel}[tab], same = $('panel').dataset.view === tab + selId;
    $('panel').replaceChildren(...make().filter(Boolean)); $('panel').dataset.view = tab + selId; $('panel').scrollTop = same ? top : 0;
  }

  function download(name, href) { h('a', {download: name, href}).click(); }
  const fileName = ext => `${(doc.name || 'label').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'label'}.${ext}`;
  function savePNG() { paint(); download(fileName('png'), $('canvas').toDataURL('image/png')); }

  // ---- dialogs
  const dialog = $('dialog');
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { dialog.rebuild = null; });
  function show(title, body, {small, rebuild} = {}) {
    dialog.className = small ? 'small' : '';
    dialog.replaceChildren(h('div.dhead', {}, h('h2', {tabIndex: -1, autofocus: true}, title), icBtn('close', () => dialog.close())), h('div.dbody', {}, body.filter(Boolean)));
    dialog.rebuild = rebuild; if (!dialog.open) dialog.showModal();
  }
  /** Real size depends on the screen, so the user matches a card of known width (85.6 mm, ISO/IEC 7810 ID-1). */
  function calibDialog() {
    const card = h('div.card-size'), fit = () => { card.style.width = 85.6 * prefs.mm + 'px'; card.style.height = 53.98 * prefs.mm + 'px'; };
    const slider = h('input', {type: 'range', min: 1.5, max: 9, step: 0.01, value: prefs.mm, ariaLabel: t('calibrate_screen'), oninput: ev => { prefs.mm = ev.target.valueAsNumber; fit(); draw(); }, onchange: savePrefs});
    fit();
    show(t('calibrate_screen'), [h('p', {}, t('calib_hint')), card, slider, h('div.btns', {}, h('button.btn.main', {onclick: () => { savePrefs(); dialog.close(); }}, t('done')), h('button.btn', {onclick: () => { prefs.mm = MM; slider.value = MM; fit(); savePrefs(); draw(); }}, t('calib_reset')))]);
  }
  function iconDialog(use) { show(t('icon'), [iconGrid(null, name => { dialog.close(); use(name); })]); }

  const thumb = d => Label.toCanvas(Label.render(d, Label.seriesRows(d.series)[0])).toDataURL();
  async function libraryDialog() {
    const saved = store.get('library', []).map(Label.cleanDoc), recent = store.get('recent', []).map(Label.cleanDoc);
    await Promise.all([...saved, ...recent].map(Label.loadImages));
    const card = (name, d) => h('button.card', {onclick: () => { dialog.close(); openDoc(d); }}, h('img', {src: thumb(d), alt: ''}), h('span', {}, name));
    const keep = list => { const ok = store.set('library', list); if (!ok) toast(t('err_storage'), {bad: true}); return ok; };
    show(t('labels'), [
      h('h3', {}, t('templates')),
      h('div.cards', {}, Object.entries(TEMPLATES).map(([k, make]) => card(t(k), Label.cleanDoc({...make(), name: t(k)})))),
      h('div', {}, h('button.btn', {onclick: stripDialog}, t('strip'), '…')),
      ...(recent.length ? [h('h3', {}, t('recent')), h('div.cards', {}, recent.map(d => card(d.name || t('untitled'), d)))] : []),
      h('h3', {}, t('saved')),
      saved.length ? h('div.cards', {}, saved.map((d, i) => h('div.cardwrap', {}, card(d.name || t('untitled'), d), icBtn('del', () => { keep(saved.filter((_, k) => k !== i)); libraryDialog(); })))) : h('p.hint', {}, t('saved_none')),
      h('div.btns', {},
        h('button.btn.main', {onclick: () => { const same = saved.findIndex(d => d.name && d.name === doc.name), list = saved.slice(); same >= 0 ? list[same] = doc : list.unshift(doc); if (keep(list)) { navigator.storage?.persist?.().catch(() => {}); toast(t('saved_ok')); libraryDialog(); } }}, t('save_current')),
        h('button.btn', {onclick: () => { const url = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 1)], {type: 'application/json'})); download(fileName('label.json'), url); setTimeout(() => URL.revokeObjectURL(url), 5000); }}, t('export')),
        h('button.btn', {onclick: () => pickFile('.json,application/json', openJSON)}, t('import')), h('button.btn', {onclick: shareDialog}, t('share'), '…')),
    ]);
  }

  async function openJSON(f) {
    try { const d = JSON.parse(await f.text()); if (!Array.isArray(d?.els)) throw new Error('not a label'); openDoc(d); dialog.close(); } catch (e) { console.error(e); toast(t('err_file'), {bad: true}); }
  }

  // ---- links
  async function shareDialog() {
    commit();
    const url = `${location.href.split(/[?#]/)[0]}#l=${await Label.pack(doc)}`, secret = doc.els.some(e => e.type === 'qr' && ((e.kind === 'wifi' && e.pass) || e.kind === 'pay'));
    const box = h('textarea.mono', {value: url, readOnly: true, rows: 4, onfocus: () => box.select()});
    const copy = async () => { try { await navigator.clipboard.writeText(url); } catch { box.select(); document.execCommand('copy'); } toast(t('copied')); };
    show(t('share'), [h('p', {}, t('share_hint')), box, secret && h('p.warn', {}, t('share_secret')), url.length > 8000 && h('p.warn', {}, t('share_long')), location.protocol === 'file:' && h('p.warn', {}, t('share_file')),
      h('div.btns', {}, h('button.btn.main', {onclick: copy}, t('copy_link')), navigator.share && h('button.btn', {onclick: () => navigator.share({title: doc.name || t('app'), url}).catch(() => {})}, t('send')))], {small: true});
  }
  async function openLink() {
    const m = /^#l=([\w-]+)$/.exec(location.hash); if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    try { openDoc(await Label.unpack(m[1])); if (doc.series.mode === 'form') formDialog(); else toast(t('opened_link'), {label: t('undo'), action: undo}); } catch (e) { console.error(e); toast(t('err_link'), {bad: true}); }
  }
  addEventListener('hashchange', openLink);

  // ---- scanner
  async function scanDialog() {
    const video = h('video', {muted: true, playsInline: true, autoplay: true}), note = h('p.hint', {}, t('scan_hint')), body = h('div.scan', {}, video);
    let stream, over = false; const stop = () => { over = true; stream?.getTracks().forEach(x => x.stop()); };
    const found = ({format, text}) => {
      stop(); navigator.vibrate?.(60);
      const make = () => format === 'qr' || format === 'dm' ? {type: 'qr', symbol: format, data: text, w: 84, h: 84} : {type: 'barcode', format, data: text, w: Math.min(220, Label.labelWidth(doc) - 16), h: 80};
      show(t('scanned'), [h('p.code', {}, text), h('div.btns', {}, h('button.btn.main', {onclick: () => { dialog.close(); const e = make(); openDoc({size: doc.size, els: [{...e, x: Math.round((Label.labelWidth({...doc, els: []}) - e.w) / 2), y: (HEAD - e.h) / 2}]}); }}, t('scan_new')),
        h('button.btn', {onclick: () => { dialog.close(); add(make()); }}, t('scan_add')), h('button.btn', {onclick: scanDialog}, t('scan_again')))], {small: true});
    };
    const photo = async f => { const url = URL.createObjectURL(f), img = new Image(); img.src = url; try { await img.decode(); const hit = await Scan.read(img); hit ? found(hit) : toast(t('scan_none'), {bad: true}); } catch (e) { console.error(e); toast(t('err_file'), {bad: true}); } finally { URL.revokeObjectURL(url); } };
    show(t('scan'), [body, note, h('div.btns', {}, h('button.btn', {onclick: () => pickFile('image/*', photo)}, t('scan_photo')))], {small: true});
    dialog.addEventListener('close', stop, {once: true});
    Scan.qr().then(yes => { if (!yes) note.textContent += ' ' + t('scan_bars'); });
    try {
      stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment', width: {ideal: 1280}, height: {ideal: 720}}});
      if (over) return stop(); video.srcObject = stream; await video.play();
    } catch (e) { console.warn(e); if (over) return; body.remove(); note.textContent = t('scan_nocam'); return; }
    let last = '';
    while (!over) { // the same answer twice in a row
      const hit = await Scan.read(video), key = hit ? hit.format + hit.text : last;
      if (over) return; if (hit && key === last) return found(hit);
      last = key; await new Promise(r => setTimeout(r, 120));
    }
  }

  function helpDialog() {
    show(t('app'), [
      !LabelPrinter.supported && h('p.warn', {}, t('no_bt')),
      field(t('language'), h('select', {onchange: e => { prefs.lang = e.target.value; savePrefs(); I18N.set(prefs.lang); texts(); refresh(); helpDialog(); }}, Object.entries(I18N.LANGS).map(([c, n]) => h('option', {value: c, selected: c === I18N.lang}, n)))),
      ...['connect', 'batch', 'keys', 'privacy'].flatMap(k => [h('h3', {}, t('help_' + k)), h('p', {}, t(`help_${k}_t`))]),
      installer && h('div', {}, h('button.btn', {onclick: install}, svg(UI.install), t('install'))),
      h('p.hint', {}, t('unofficial')),
      h('p.hint', {}, `v${VERSION} · made by `, h('a', {href: 'https://kjubounmedia.com', target: '_blank', rel: 'noopener'}, 'kjubounmedia'), ' & AI'),
    ], {small: true});
  }

  function printerDialog() {
    if (!printer.connected || !printer.info) return dialog.close();
    const {info, profile, calibration: c} = printer, busy = printer.busy;
    const run = (job, done) => async () => { try { await job(); if (done) toast(t(done)); } catch (e) { fail(e); } };
    const mm = (key, value, min, max) => h('input', {type: 'number', step: 0.25, min, max, value, disabled: busy, onchange: ev => {
      const v = clamp(ev.target.valueAsNumber || 0, min, max) * DPMM;
      printer.setCalibration({offset: key === 'shift' ? profile.offset - v : c.offset, tear: key === 'tear' ? v : c.tear});
    }});
    show(t('printer'), [
      h('dl.facts', {}, h('dt', {}, t('model')), h('dd', {}, `${info.name} (${info.model}, ${info.firmware})`), ...(info.battery != null ? [h('dt', {}, t('battery')), h('dd', {}, `${info.battery} %`)] : [])),
      !profile.verified && h('p.warn', {}, t('untested')),
      field(t('auto_off'), h('select', {disabled: busy, onchange: ev => run(() => printer.setAutoOff(+ev.target.value))()}, [...new Set([info.autoOff, 5, 10, 20, 30, 60])].filter(Boolean).sort((a, b) => a - b).map(m => h('option', {value: m, selected: m === info.autoOff}, `${m} min`)))),
      h('h3', {}, t('alignment')), h('p.hint', {}, t('align_hint')),
      h('div', {}, h('button.btn', {disabled: busy, onclick: run(() => printer.align(), 'aligned')}, t('align_btn'))),
      h('h3', {}, t('fine')), h('p.hint', {}, t('fine_hint')),
      h('div.row', {}, field(t('shift'), mm('shift', (profile.offset - c.offset) / DPMM, -5, Math.min(5, profile.offset / DPMM))), profile.maxTear > 0 && field(t('tear'), mm('tear', c.tear / DPMM, 0, profile.maxTear / DPMM))),
      profile.maxTear > 0 && h('p.hint', {}, t('tear_hint')),
      h('div.btns', {}, h('button.btn', {disabled: busy, onclick: run(() => printer.print(1, () => Label.toRaster(Label.testLabel(doc.size.len)), {density: prefs.density}))}, t('test_label')),
        h('button.btn', {disabled: busy, onclick: () => printer.setCalibration(profile)}, t('defaults')),
        h('button.btn', {disabled: busy, onclick: () => { dialog.close(); printer.disconnect(); }}, t('disconnect'))),
    ], {small: true, rebuild: printerDialog});
  }

  // ---- printer
  let connecting = false;
  /** how: 'choose' or 'all' open the browser's device list; otherwise a known printer is reconnected. */
  async function connect(how, quiet) {
    if (!LabelPrinter.supported) { helpDialog(); return false; }
    if (connecting) return false;
    connecting = true; printerButton();
    try {
      if (printer.device && !how) await printer.reconnect(); else await printer.choose(how === 'all');
      if (!printer.profile.verified) toast(t('untested'), {ms: 9000});
      else if (printer.isNew && !quiet) toast(t('new_printer'), {label: t('align_btn'), action: () => printer.align().then(() => toast(t('aligned')), fail)});
      return true;
    } catch (e) { fail(e); return false; } finally { connecting = false; printerButton(); }
  }
  /** Resolves to 'align', 'skip' or null when the dialog is closed. */
  function askAlign() {
    return new Promise(resolve => {
      const answer = v => () => { resolve(v); dialog.close(); };
      dialog.addEventListener('close', () => resolve(null), {once: true});
      show(t('alignment'), [h('p', {}, t('new_printer')), h('div.btns', {}, h('button.btn.main', {onclick: answer('align')}, t('align_print')), h('button.btn', {onclick: answer('skip')}, t('just_print')))], {small: true});
    });
  }
  function printerButton() {
    const b = $('printerBtn'), on = printer.connected, busy = connecting || printer.busy;
    b.querySelector('.led').className = 'led' + (busy ? ' busy' : on ? ' on' : '');
    b.querySelector('span').textContent = connecting ? t('connecting') : on && printer.info ? printer.info.name + (printer.info.battery != null ? ` · ${printer.info.battery} %` : '') : t('connect');
  }
  let wasBusy = false;
  printer.addEventListener('change', () => { printerButton(); if (wasBusy !== printer.busy || !printer.connected) { wasBusy = printer.busy; dialog.rebuild?.(); } printButton(); });

  let job = null;
  const copies = () => clamp(Math.round(+$('copies').value) || 1, 1, 99);
  function printButton() {
    const b = $('print'); b.classList.toggle('running', !!job);
    b.disabled = job ? job.signal.aborted : printer.busy || connecting || !doc.els.length || !rows.length;
    $('onlyThis').disabled = b.disabled || !!job;
    const n = rows.reduce((a, r) => a + Label.copiesOf(r), 0) * copies();
    b.textContent = job ? t('printing', job.done, job.total) : n > 1 ? t('print_n', n) : t('print');
  }
  /** Every label of a job in printing order. only: a single row, otherwise the whole series. */
  const jobList = ({doc: d, only, each}) => { const all = Label.seriesRows(d.series); return (only != null ? [all[only]] : all).flatMap(r => new Array(only != null ? each : Label.copiesOf(r) * each).fill(r)); };
  async function print(only) {
    if (job) { job.abort(); printButton(); return; }
    if ($('print').disabled) return;
    commit();
    await runJob({doc: JSON.parse(JSON.stringify(doc)), only: only === true ? rowIndex : null, each: copies()}, 0);
  }
  async function runJob(spec, from, align) {
    const jobDoc = spec.doc, list = jobList(spec).slice(from), total = list.length, gap = jobDoc.size.media === 'gap';
    if (!total) return;
    if (spec.only == null && total > 1 && noColumn(jobDoc) && !confirm(t('same_all', total))) return;
    if (!printer.connected && !await connect(undefined, true)) return;
    if (total > 20 && !confirm(t('many', total))) return;
    if (!align && printer.isNew && gap && printer.profile.verified) {
      const answer = await askAlign(); if (!answer) return; align = answer === 'align';
    }
    if (align && gap) try { await printer.align(); } catch (e) { fail(e); return; }
    await Label.loadImages(jobDoc);
    job = Object.assign(new AbortController(), {done: 0, total}); printButton(); resumeBar();
    const track = from + total > 1 && store.set('resume', spec), lock = await navigator.wakeLock?.request('screen').catch(() => null); // keep phones awake
    if (track) store.set('resumeAt', from);
    try {
      let last, raster;
      const done = await printer.print(total, i => { if (list[i] !== last) { last = list[i]; raster = Label.toRaster(Label.render(jobDoc, last), jobDoc.size); } return raster; },
        {density: prefs.density, gap, signal: job.signal, onProgress: d => { job.done = d; if (track) store.set('resumeAt', from + Math.max(0, d - 1)); printButton(); }}); // the last one sent may be incomplete
      if (done < total) store.set('resumeAt', from + done);
      else { if (track) store.set('resume', null); if (spec.only == null) countOn(jobDoc); }
      toast(t('printed', done));
      remember(jobDoc);
    } catch (e) { fail(e); } finally { job = null; lock?.release().catch(() => {}); printButton(); resumeBar(); }
  }
  /** The next series starts where this one ended, in the open label and in its saved copy. */
  function countOn({name, series: s}) {
    if (s.mode !== 'count' || !s.keep) return;
    const next = x => { if (x.series?.mode !== 'count' || x.series.start !== s.start || x.series.step !== s.step) return false; x.series.start = s.start + s.step * s.count; return true; };
    const saved = store.get('library', []), twin = name && saved.find(d => d.name === name);
    if (twin && next(twin)) store.set('library', saved);
    if (doc.name === name && next(doc)) { commit(); refresh(); }
  }
  function resumeBar() {
    const bar = $('resume'), spec = job ? null : store.get('resume', null); bar.hidden = true; if (!spec) return;
    spec.doc = Label.cleanDoc(spec.doc); const total = jobList(spec).length, at = store.get('resumeAt', 0); if (at >= total) return;
    bar.replaceChildren(h('span', {}, t('unfinished', at, total)), h('button.btn', {onclick: () => resumeDialog(spec, at, total)}, t('resume'), '…'), icBtn('close', () => { store.set('resume', null); resumeBar(); })); bar.hidden = false;
  }
  function resumeDialog(spec, at, total) {
    const list = jobList(spec), gap = spec.doc.size.media === 'gap', view = h('canvas.preview'), from = h('input', {type: 'number', min: 1, max: total, value: at + 1, oninput: () => look()});
    const start = () => clamp(Math.round(from.valueAsNumber) || 1, 1, total) - 1, look = () => Label.toCanvas(Label.render(spec.doc, list[start()]), view), go = align => () => { const at0 = start(); dialog.close(); runJob(spec, at0, align); };
    show(t('resume'), [h('p', {}, t('resume_hint')), field(t('resume_from', total), from), view, h('div.btns', {}, gap && h('button.btn.main', {onclick: go(true)}, t('resume_align')), h('button.btn' + (gap ? '' : '.main'), {onclick: go(false)}, t('resume_only')))], {small: true});
    Label.loadImages(spec.doc).then(look); look();
  }

  /** Keep the last labels for reprinting. Best effort: the oldest go first when storage is full. */
  function remember(d) {
    const key = x => JSON.stringify({...x, name: '', els: x.els.map(({id, ...e}) => e)}), k = key(d);
    const list = [d, ...store.get('recent', []).filter(x => key(x) !== k)].slice(0, 8);
    while (list.length && !store.set('recent', list)) list.pop();
  }

  // ---- fixed controls
  function texts() {
    document.title = $('brand').textContent = t('app');
    $('docName').placeholder = t('untitled'); $('docName').setAttribute('aria-label', t('untitled'));
    for (const [id, key] of [['undo', 'undo'], ['redo', 'redo'], ['openHelp', 'help'], ['share', 'share'], ['install', 'install'], ['prevRow', 'prev'], ['nextRow', 'next']]) { $(id).replaceChildren(svg(UI[key])); $(id).title = t(key); $(id).setAttribute('aria-label', t(key)); }
    $('openLibrary').replaceChildren(svg(UI.labels), t('labels')); resumeBar(); $('onlyThis').textContent = t('only_this'); $('zoom').textContent = '1:1'; $('zoom').title = t('real_size'); $('zoom').setAttribute('aria-label', t('real_size')); $('calib').textContent = t('calibrate_screen'); $('clear').replaceChildren(svg(UI.clear), h('span', {}, t('clear'))); $('clear').title = t('clear'); $('clear').setAttribute('aria-label', t('clear'));
    $('tools').replaceChildren(...Object.entries(ADD).map(([k, fn]) => h('button', {onclick: fn}, svg(UI[k]), t(k))));
    $('copiesLbl').textContent = t('copies'); $('densityLbl').textContent = t('darkness');
    $('density').replaceChildren(...[0, 1, 2].map(d => h('button', {ariaPressed: String(prefs.density === d), onclick: () => { prefs.density = d; savePrefs(); texts(); }}, t('d' + d))));
    printerButton(); printButton();
  }
  const setCopies = n => { $('copies').value = clamp(n, 1, 99); printButton(); };
  $('less').onclick = () => setCopies(copies() - 1); $('more').onclick = () => setCopies(copies() + 1);
  $('copies').oninput = printButton; $('copies').onchange = () => setCopies(copies());
  $('undo').onclick = undo; $('redo').onclick = redo; $('openLibrary').onclick = libraryDialog; $('openHelp').onclick = helpDialog; $('share').onclick = shareDialog; $('clear').onclick = clearAll; $('zoom').onclick = () => { prefs.real = !prefs.real; savePrefs(); draw(); }; $('calib').onclick = calibDialog; $('install').onclick = install; $('print').onclick = print; $('onlyThis').onclick = () => print(true);
  $('printerBtn').onclick = () => printer.connected ? printerDialog() : connect();
  $('docName').oninput = e => { doc.name = e.target.value; }; $('docName').onchange = commit;
  $('prevRow').onclick = () => { rowIndex--; draw(); }; $('nextRow').onclick = () => { rowIndex++; draw(); };

  // ---- keyboard, clipboard, drag and drop
  const typing = el => el?.matches?.('input:not([type=checkbox],[type=range]), textarea, select');
  addEventListener('keydown', ev => {
    const mod = ev.ctrlKey || ev.metaKey, key = ev.key.toLowerCase();
    if (mod && key === 'p') { ev.preventDefault(); if (!dialog.open) print(); return; }
    if (dialog.open || typing(ev.target)) return;
    const e = sel(), d = ev.shiftKey ? DPMM : 1, move = {arrowleft: [-d, 0], arrowright: [d, 0], arrowup: [0, -d], arrowdown: [0, d]}[key];
    if (mod && key === 'z') { ev.preventDefault(); ev.shiftKey ? redo() : undo(); }
    else if (mod && key === 'y') { ev.preventDefault(); redo(); }
    else if (!e) return;
    else if (mod && key === 'd') { ev.preventDefault(); duplicate(); }
    else if (key === 'delete' || key === 'backspace') { ev.preventDefault(); remove(); }
    else if (key === 'escape') select(null);
    else if (move && !mod && ev.target.type !== 'range') { ev.preventDefault(); e.x += move[0]; e.y += move[1]; syncPosition(); draw(); }
  });
  addEventListener('keyup', ev => { if (ev.key.startsWith('Arrow')) commit(); });

  const CLIP = 'stitkovacka:';
  addEventListener('copy', ev => { if (typing(ev.target) || dialog.open || !sel() || String(getSelection())) return; ev.preventDefault(); ev.clipboardData.setData('text/plain', CLIP + JSON.stringify(sel())); });
  const openFile = f => Sheet.isTable(f) ? openTable(f) : f.type.startsWith('image/') ? addImage(f) : openJSON(f);
  async function receive(data) {
    const files = [...data.files], text = data.getData('text/plain');
    if (files.length) return openFile(files.find(Sheet.isTable) || files.find(f => f.type.startsWith('image/')) || files[0]);
    if (text.startsWith(CLIP)) { try { const e = JSON.parse(text.slice(CLIP.length)); if (PANEL[e?.type]) add({...e, x: e.x + 8, y: e.y + 8}); } catch { /* not ours */ } }
    else if (text.trim()) add({type: 'text', text: text.trim().slice(0, 500), w: Math.min(200, Label.labelWidth(doc) - 16), h: 60});
  }
  addEventListener('paste', ev => { if (typing(ev.target) || dialog.open) return; ev.preventDefault(); receive(ev.clipboardData); });
  const stage = document.querySelector('.stage');
  addEventListener('dragover', ev => { ev.preventDefault(); stage.classList.add('drop'); });
  addEventListener('dragleave', ev => { if (!ev.relatedTarget) stage.classList.remove('drop'); });
  addEventListener('drop', ev => { stage.classList.remove('drop'); if (typing(ev.target)) return; ev.preventDefault(); receive(ev.dataTransfer); });

  addEventListener('pagehide', commit);
  addEventListener('beforeunload', ev => { if (job) ev.preventDefault(); });
  new ResizeObserver(draw).observe($('scroller'));

  // ---- installed app
  let installer = null;
  addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); installer = ev; $('install').hidden = false; });
  addEventListener('appinstalled', () => { installer = null; $('install').hidden = true; });
  async function install() { const ask = installer; if (!ask) return; installer = null; $('install').hidden = true; dialog.close(); await ask.prompt(); }
  /** Shortcuts, and things shared to the app from a phone. */
  async function launch() {
    const todo = new URLSearchParams(location.search).get('do');
    if (todo) history.replaceState(null, '', location.pathname + location.hash);
    if (todo === 'new') openDoc({}); else if (todo === 'scan') scanDialog(); else if (todo === 'excel') { doc.series.mode = 'data'; tab = 'series'; commit(); refresh(); }
    else if (todo === 'shared' && 'caches' in window) {
      const box = await caches.open('inbox-stitkovacka'), [file, text] = await Promise.all(['file', 'text'].map(k => box.match(k))); await caches.delete('inbox-stitkovacka');
      if (file) await openFile(new File([await file.blob()], decodeURIComponent(file.headers.get('x-name') || 'file'), {type: file.headers.get('content-type') || ''}));
      else if (text) { const s = (await text.text()).trim().slice(0, 500); if (/^https?:\/\/\S+$/.test(s)) add({type: 'qr', data: s, w: 84, h: 84}); else if (s) add({type: 'text', text: s, w: 200, h: 60}); }
    }
  }
  window.launchQueue?.setConsumer(async p => { if (p.files?.length) try { await openFile(await p.files[0].getFile()); } catch (e) { tableFail(e); } });

  texts(); historyButtons(); refresh(); openLink(); launch().catch(console.error);
  if (!LabelPrinter.supported) toast(t('no_bt'), {ms: 15000});
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(console.warn);
})();

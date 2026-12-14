/* A simulated DP-L13 behind navigator.bluetooth. It parses the real byte stream, enforces the
   flow control, and tracks the tape, so tests can check where each label really lands.

   Positions are dots of tape past the head. Labels start at multiples of PITCH. */
'use strict';
window.installMockPrinter = (opts = {}) => {
  const PITCH = 296, STOP = 40; // 30 mm label + 7 mm gap; "next label" stops 40 dots early
  const LAG = opts.lag ?? 35, SETTLE = 1500, BUFFER = 200; // a raster sent while the tape is warm starts LAG dots late
  const m = {
    pos: opts.pos ?? 0, name: opts.name ?? 'L13_TEST_BLE', model: opts.model ?? 'DP-L13', status: 0, battery: 80, autoOff: 5, density: 1,
    packet: 100, credits: 4, prints: [], log: [], errors: [], maxBack: 0, busyUntil: 0, speed: opts.speed ?? 0.05,
    failConnects: opts.failConnects ?? 0, connected: false, buf: [],
  };
  const listeners = {};
  const uuid = u => typeof u === 'number' ? `0000${u.toString(16)}-0000-1000-8000-00805f9b34fb` : u;
  const emit = (id, bytes, ms = 2) => setTimeout(() => {
    if (!m.connected) return;
    for (const l of listeners[id] || []) l({target: {value: new DataView(Uint8Array.from(bytes).buffer)}});
  }, ms);
  const FLOW = uuid(0xff03), RX = uuid(0xff01);
  const ascii = s => [...s].map(c => c.charCodeAt(0));
  const busy = () => performance.now() < m.busyUntil;
  const move = dots => { m.pos += dots; m.busyUntil = Math.max(performance.now(), m.busyUntil) + Math.abs(dots) * m.speed; if (dots > 0) m.warm = m.busyUntil + SETTLE; };

  // [prefix, total length, handler]
  const COMMANDS = [
    [[0x10, 0xff, 0x20, 0xf0], 4, () => emit(RX, ascii(m.model))],
    [[0x10, 0xff, 0x20, 0xf1], 4, () => emit(RX, ascii('V3.05'))],
    [[0x10, 0xff, 0x13], 3, () => emit(RX, [m.autoOff])],
    [[0x10, 0xff, 0x40], 3, () => emit(RX, [m.status | (busy() ? 1 : 0)])],
    [[0x10, 0xff, 0x50, 0xf1], 4, () => emit(RX, [0, m.battery])],
    [[0x10, 0xff, 0x10, 0x00], 5, b => { m.density = b[4]; emit(RX, ascii('OK')); }],
    [[0x10, 0xff, 0x12], 5, b => { m.autoOff = b[3] << 8 | b[4]; emit(RX, ascii('OK')); }],
    [[0x10, 0xff, 0xf1, 0x03], 4, () => m.log.push('start')],
    [[0x10, 0xff, 0xf1, 0x45], 4, () => { m.log.push('stop'); if (busy()) emit(RX, [0xaa], m.busyUntil - performance.now() - 5); }],
    [[0x1b, 0x4a], 3, b => { m.log.push('feed ' + b[2]); move(b[2]); }],
    [[0x1f, 0x11, 0x11], 4, b => { m.log.push('back ' + b[3]); m.maxBack = Math.max(m.maxBack, b[3]); move(-b[3]); }],
    [[0x1d, 0x0c], 2, () => {
      m.log.push('next'); m.sought = true;
      move(Math.ceil((m.pos + STOP + 1) / PITCH) * PITCH - STOP - m.pos);
      emit(RX, ascii('OK'), m.busyUntil - performance.now());
    }],
  ];
  function parse() {
    for (;;) {
      const b = m.buf;
      if (!b.length) return;
      if (b[0] === 0) { b.shift(); continue; } // wake-up padding
      if (b[0] === 0x1d && b[1] === 0x76) {
        if (b.length < 8) return;
        const w = b[4] | b[5] << 8, rows = b[6] | b[7] << 8;
        if (b.length < 8 + w * rows) return;
        const data = Uint8Array.from(b.splice(0, 8 + w * rows).slice(8)), label = Math.round(m.pos / PITCH);
        if (!data.some(Boolean)) { m.log.push('blank ' + rows); move(rows); continue; }
        if (m.sought && performance.now() < m.warm) m.pos += LAG;
        m.sought = false;
        m.prints.push({at: m.pos, label, offset: m.pos - label * PITCH, rows, w, data, density: m.density});
        m.log.push('raster'); move(rows);
        continue;
      }
      const cmd = COMMANDS.find(([p]) => p.every((x, i) => i >= b.length || b[i] === x));
      if (!cmd) { m.errors.push('unknown command ' + b.slice(0, 8).map(x => x.toString(16)).join(' ')); m.buf = []; return; }
      if (b.length < cmd[1]) return;
      cmd[2](b.splice(0, cmd[1]));
    }
  }
  function receive(v) {
    const bytes = new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength));
    if (!m.connected) throw new DOMException('GATT Server is disconnected', 'NetworkError');
    if (bytes.length > m.packet) m.errors.push(`packet of ${bytes.length} bytes`);
    if (--m.credits < 0) m.errors.push('wrote without credit');
    setTimeout(() => { m.buf.push(...bytes); parse(); setTimeout(() => { m.credits++; emit(FLOW, [1, 1], 0); }, m.busyUntil - performance.now() - BUFFER * m.speed); }, 1);
  }
  const characteristic = id => ({
    addEventListener: (_, f) => { (listeners[id] ||= new Set()).add(f); },
    removeEventListener: (_, f) => listeners[id]?.delete(f),
    startNotifications: async () => { if (id === FLOW) { emit(FLOW, [1, 4]); emit(FLOW, [2, 100, 0]); } },
    writeValueWithoutResponse: async v => receive(v),
  });
  const device = Object.assign(new EventTarget(), {name: m.name, id: 'mock'});
  device.gatt = {
    get connected() { return m.connected; },
    connect: async () => {
      if (m.failConnects-- > 0) throw new DOMException('Connection failed', 'NetworkError');
      m.connected = true; m.credits = 4; m.buf = [];
      return {getPrimaryService: async s => {
        if (uuid(s) !== uuid(0xff00)) throw new DOMException('No service', 'NotFoundError');
        return {getCharacteristic: async c => characteristic(uuid(c))};
      }};
    },
    disconnect: () => { if (m.connected) { m.connected = false; device.dispatchEvent(new Event('gattserverdisconnected')); } },
  };
  m.device = device;
  Object.defineProperty(navigator, 'bluetooth', {configurable: true, value: {
    requestDevice: async () => { if (opts.cancel) throw new DOMException('User cancelled', 'NotFoundError'); return device; },
  }});
  return m;
};

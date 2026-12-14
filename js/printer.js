/* Web Bluetooth driver for LuckPrinter-family label printers (see PROTOCOL.md). */
(() => {
  'use strict';

  const uuid16 = n => `0000${n.toString(16)}-0000-1000-8000-00805f9b34fb`;
  const FAMILY_SERVICE = 'e7810a71-73ae-499d-8c15-faa9aef0c3f2'; // advertised by the whole family
  const LINKS = [ // equivalent UART-style services, best first
    {service: uuid16(0xff00), tx: uuid16(0xff02), rx: uuid16(0xff01), flow: uuid16(0xff03)},
    {service: uuid16(0x18f0), tx: uuid16(0x2af1), rx: uuid16(0x2af0)},
  ];

  const HEAD = 96; // dots across the tape
  const ROW_BYTES = HEAD / 8;
  const DPMM = 8;
  const MAX_ROWS = 2400;

  /* Paper positions are in dots:
     offset       from where "next label" (1D 0C) stops to the edge of the label
     tear         how far the tape is pushed out after a job so it can be torn off
     headToCutter tape left in front of the head once it has been torn off
     lag          how much later a label starts when the tape is still moving from the previous one
     maxPull      hard limit for pulling back, so torn tape can never leave the roller */
  const PROFILES = [
    {id: 'l13', model: /L13/i, verified: true, start: [0x10, 0xff, 0xf1, 0x03], stop: [0x10, 0xff, 0xf1, 0x45],
      offset: 40, lag: 35, tear: 36, maxTear: 56, headToCutter: 88, maxPull: 56},
    {id: 'aiyin', model: /^D1[12]|FICHERO/i, verified: false, start: [0x10, 0xff, 0xfe, 0x01], stop: [0x10, 0xff, 0xfe, 0x45],
      offset: 0, lag: 0, tear: 0, maxTear: 0, headToCutter: 88, maxPull: 0},
  ];
  const FALLBACK = {...PROFILES[0], id: 'generic', model: /./, verified: false, offset: 0, lag: 0, tear: 0, maxTear: 0, maxPull: 0};

  const STATUS = {printing: 0x01, cover: 0x02, paper: 0x04, lowBattery: 0x08, hot: 0x50, charging: 0x20};
  const CUT_MARGIN = 16; // blank tape around a label on continuous tape
  const SETTLE = 1700; // ms the tape must rest after a job, or the next one starts `lag` dots late

  /** `code` is a translation key; `detail` is technical text. */
  class PrinterError extends Error {
    constructor(code, detail = '') { super(detail ? `${code}: ${detail}` : code); this.code = code; this.detail = detail; }
  }

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const ascii = b => String.fromCharCode(...b).replace(/[^\x20-\x7e]/g, '');
  const isOK = b => b.length === 2 && b[0] === 0x4f && b[1] === 0x4b;

  class LabelPrinter extends EventTarget {
    constructor(storage) {
      super();
      this.storage = storage; // {load(name) -> calibration|null, save(name, calibration)}
      this.device = null;
      this.info = null;
      this.profile = FALLBACK;
      this.busy = false;
      this._tail = Promise.resolve();
      this._replies = [];
      this._waiter = null;
      this._onDrop = () => { this._tx = null; this._credits = 0; this._wake(); this._emit(); };
    }

    static get supported() { return !!navigator.bluetooth; }
    get connected() { return !!(this._tx && this.device?.gatt.connected); }
    _emit() { this.dispatchEvent(new Event('change')); }

    // ---- connection

    /** Must be called from a click: the browser shows its device chooser. */
    async choose(showAll = false) {
      const optionalServices = [...LINKS.map(l => l.service), FAMILY_SERVICE];
      const names = ['L11', 'L12', 'L13', 'D11', 'D12', 'DP', 'FICHERO'];
      let device;
      try {
        device = await navigator.bluetooth.requestDevice(showAll
          ? {acceptAllDevices: true, optionalServices}
          : {filters: [{services: [FAMILY_SERVICE]}, ...names.map(namePrefix => ({namePrefix}))], optionalServices});
      } catch (e) {
        if (e.name === 'NotFoundError') throw new PrinterError('err_cancelled');
        throw new PrinterError('err_bluetooth', e.message);
      }
      if (this.device && this.device !== device) this.disconnect();
      if (this.device !== device) {
        this.device?.removeEventListener('gattserverdisconnected', this._onDrop);
        device.addEventListener('gattserverdisconnected', this._onDrop);
        this.device = device;
      }
      return this._exclusive(() => this._open());
    }

    /** Connect again to a device chosen earlier; needs no chooser. */
    reconnect() { return this._exclusive(() => this._open()); }

    disconnect() { this.device?.gatt.disconnect(); this._onDrop(); }

    async _open() {
      if (this.connected) return;
      if (!this.device) throw new PrinterError('err_not_connected');
      let failure;
      for (let attempt = 0; attempt < 3; attempt++) { // the first GATT connect often fails on Windows
        try { await this._attach(); failure = null; break; }
        catch (e) { failure = e; this.device.gatt.disconnect(); await sleep(400); }
      }
      if (failure) { this._onDrop(); throw failure instanceof PrinterError ? failure : new PrinterError('err_connect', failure.message); }
      try { await this._identify(); }
      catch (e) { this.disconnect(); throw e; }
      this._emit();
    }

    async _attach() {
      const gatt = await this.device.gatt.connect();
      let link, service;
      for (link of LINKS) { service = await gatt.getPrimaryService(link.service).catch(() => null); if (service) break; }
      if (!service) throw new PrinterError('err_not_printer');
      this._credits = 0; this._flow = false; this._packet = 100; this._replies = [];
      const listen = async (id, fn) => {
        const c = await service.getCharacteristic(id);
        const key = `_h_${id}`;
        if (this[key]) this[key].c.removeEventListener('characteristicvaluechanged', this[key].h);
        const h = e => fn(new Uint8Array(e.target.value.buffer.slice(0)));
        this[key] = {c, h};
        c.addEventListener('characteristicvaluechanged', h);
        await c.startNotifications();
      };
      if (link.flow) await listen(link.flow, b => this._onFlow(b)).catch(() => {});
      await listen(link.rx, b => { this._replies.push(b); this._wake(); });
      const tx = await service.getCharacteristic(link.tx);
      await sleep(300); // packet size and the first credits arrive here
      this._tx = tx;
    }

    _onFlow(b) {
      if (b[0] === 1 && b.length >= 2) { this._flow = true; this._credits += b[1]; this._wake(); }
      else if (b[0] === 2 && b.length >= 3) this._packet = Math.min(244, Math.max(20, b[1] | b[2] << 8));
    }

    // ---- transport

    _wake() { const w = this._waiter; this._waiter = null; w?.(); }

    /** Wait until ready() is truthy; false on timeout. */
    async _until(ready, ms) {
      const end = performance.now() + ms;
      while (!ready()) {
        if (!this._tx) throw new PrinterError('err_lost');
        const left = end - performance.now();
        if (left <= 0) return false;
        await new Promise(resolve => { const t = setTimeout(resolve, left); this._waiter = () => { clearTimeout(t); resolve(); }; });
      }
      return true;
    }

    async _write(bytes) {
      const data = Uint8Array.from(bytes);
      for (let i = 0; i < data.length; i += this._packet) {
        if (this._flow) {
          if (!await this._until(() => this._credits > 0, 15000)) throw new PrinterError('err_stalled');
          this._credits--;
        } else await sleep(20);
        if (!this._tx) throw new PrinterError('err_lost');
        const part = data.slice(i, i + this._packet);
        try { await (this._tx.writeValueWithoutResponse ? this._tx.writeValueWithoutResponse(part) : this._tx.writeValue(part)); }
        catch (e) { throw new PrinterError(this.device.gatt.connected ? 'err_bluetooth' : 'err_lost', e.message); }
      }
    }

    async _query(bytes, ms = 2000) {
      this._replies = [];
      await this._write(bytes);
      await this._until(() => this._replies.length, ms);
      return this._replies.shift() || new Uint8Array();
    }

    /** Run one job at a time on a live connection. */
    _exclusive(job) {
      const run = this._tail.then(async () => {
        this.busy = true; this._emit();
        try { return await job(); } finally { this.busy = false; this._emit(); }
      });
      this._tail = run.catch(() => {});
      return run;
    }
    _job(job) { return this._exclusive(async () => { await this._open(); return job(); }); }

    // ---- printer state

    async _identify() {
      const model = ascii(await this._query([0x10, 0xff, 0x20, 0xf0]));
      const name = this.device.name || model || 'printer';
      this.profile = PROFILES.find(p => p.model.test(model)) || PROFILES.find(p => p.model.test(name)) || FALLBACK;
      const firmware = ascii(await this._query([0x10, 0xff, 0x20, 0xf1]));
      const off = await this._query([0x10, 0xff, 0x13]);
      this.info = {name, model: model || '?', firmware, autoOff: off.length && !isOK(off) ? off.reduce((a, b) => a << 8 | b, 0) : null};
      const saved = this.storage.load(name);
      this.isNew = !saved;
      // Unknown tape position: assume it rests at a label edge, as the vendor app leaves it.
      this.calibration = {offset: this.profile.offset, tear: this.profile.tear, rest: this.profile.offset, ...saved};
      await this._refresh();
      this._settled = performance.now(); // who knows when it last moved
    }

    async _status() {
      for (let i = 0; i < 3; i++) {
        const r = await this._query([0x10, 0xff, 0x40]);
        if (r.length && r[0] !== 0xaa && !isOK(r)) return r[r.length - 1]; // else: late acknowledgement
      }
      throw new PrinterError('err_silent');
    }

    async _refresh() {
      this.info.status = await this._status();
      const b = await this._query([0x10, 0xff, 0x50, 0xf1]);
      this.info.battery = b.length === 2 ? b[1] : null;
    }

    _assertReady(s) {
      if (s & STATUS.cover) throw new PrinterError('err_cover');
      if (s & STATUS.paper) throw new PrinterError('err_paper');
      if (s & STATUS.hot) throw new PrinterError('err_hot');
    }

    /** The stop reply arrives while the head is still moving, so poll the "printing" bit. */
    async _idle(ms = 30000) {
      await sleep(200);
      for (const end = performance.now() + ms; performance.now() < end; await sleep(150)) {
        const s = await this._status();
        if (!(s & STATUS.printing)) return s;
      }
      throw new PrinterError('err_timeout');
    }

    // ---- paper

    /** Positive dots feed forward, negative pull back (limited by the profile). */
    async _feed(dots) {
      dots = Math.max(-this.profile.maxPull, Math.min(255, Math.round(dots)));
      if (!dots) return;
      await this._write(dots > 0 ? [0x1b, 0x4a, dots] : [0x1f, 0x11, 0x11, -dots]);
      await this._idle();
    }

    async _raster(data) {
      const rows = data.length / ROW_BYTES;
      await this._write([0x1d, 0x76, 0x30, 0, ROW_BYTES, 0, rows & 255, rows >> 8]);
      await this._write(data);
    }

    async _nextLabel() {
      if (!(await this._query([0x1d, 0x0c], 20000)).length) throw new PrinterError('err_no_gap');
    }

    _park(rest) { this.isNew = false; this.calibration.rest = rest; this.storage.save(this.info.name, this.calibration); }

    setCalibration({offset, tear}) {
      const p = this.profile, clamp = (v, a, b) => Math.min(b, Math.max(a, Math.round(v)));
      this.calibration.offset = clamp(offset, Math.max(0, p.offset - 40), p.offset + 40);
      this.calibration.tear = clamp(tear, 0, p.maxTear);
      this.storage.save(this.info.name, this.calibration);
      this._emit();
    }

    /** Bring a freshly loaded roll of die-cut labels to the resting position. */
    align() {
      return this._job(async () => {
        this._assertReady(await this._status());
        const {offset, tear} = this.calibration;
        await this._nextLabel();
        await this._feed(offset + tear);
        this._park(offset + tear);
        this._settled = performance.now();
      });
    }

    setAutoOff(minutes) {
      return this._job(async () => {
        const r = await this._query([0x10, 0xff, 0x12, minutes >> 8, minutes & 255]);
        if (!isOK(r)) throw new PrinterError('err_silent');
        this.info.autoOff = minutes;
      });
    }

    /**
     * @param {number} count labels to print
     * @param {(i: number) => Uint8Array} raster 12 bytes per row, MSB first, 1 = black
     * @param {{density: 0|1|2, gap: boolean, onProgress?: Function, signal?: AbortSignal}} o
     */
    print(count, raster, {density = 1, gap = true, onProgress, signal} = {}) {
      return this._job(async () => {
        this._assertReady(await this._status());
        const {offset, tear, rest} = this.calibration, p = this.profile, shift = gap ? offset - rest : -p.tear;
        await sleep(this._settled + SETTLE - performance.now());
        await this._feed(shift);
        if (shift > 0) await sleep(SETTLE);
        await this._query([0x10, 0xff, 0x10, 0x00, density]);
        const start = [...p.start, ...new Array(12).fill(0)];
        let done = 0;
        try {
          // The whole series is one job and the tape only moves forward. Commands are queued ahead
          // of the head, because the tape must not stand still between two labels (see `lag`).
          while (done < count && !signal?.aborted) {
            onProgress?.(done, count);
            const data = raster(done), rows = data.length / ROW_BYTES;
            if (!Number.isInteger(rows) || rows < 1 || rows > MAX_ROWS) throw new PrinterError('err_size');
            if (!done) await this._write(start);
            else if (gap && offset < p.lag) { // too little room to make up for the lag: let the tape rest instead
              await this._write([0x1b, 0x4a, offset]); await this._write(p.stop);
              this._assertReady(await this._idle(60000)); await sleep(SETTLE); await this._write(start);
            } else if (gap) { if (offset > p.lag) await this._write([0x1b, 0x4a, offset - p.lag]); }
            else await this._raster(new Uint8Array(2 * CUT_MARGIN * ROW_BYTES));
            if (!done && gap) this._park(offset);
            await this._raster(data);
            done++;
            if (done < count && !signal?.aborted) {
              if (gap && offset < p.lag) await this._nextLabel();
              else if (gap) await this._write([0x1d, 0x0c]);
              await this._write([0x10, 0xff, 0x40]); // the answer is looked at while printing goes on
              for (const r of this._replies.splice(0)) if (r.length === 1 && r[0] !== 0xaa) this._assertReady(r[0]);
            } else if (gap) await this._nextLabel();
          }
          if (done) {
            await this._write([0x1b, 0x4a, gap ? offset + tear : CUT_MARGIN + p.headToCutter]);
            await this._write(p.stop);
            const s = await this._idle(60000);
            if (gap) this._park(offset + tear);
            this._assertReady(s);
          }
        } finally { this._settled = performance.now(); }
        onProgress?.(done, count);
        await this._refresh();
        return done;
      });
    }
  }

  window.LabelPrinter = LabelPrinter;
  window.PrinterError = PrinterError;
  Object.assign(window, {HEAD, DPMM, MAX_ROWS, PRINTER_STATUS: STATUS});
})();

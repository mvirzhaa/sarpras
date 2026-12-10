// Uji logika FloorPlan (multi-select, duplikat/hapus/geser banyak objek, skala & posisi gambar latar): node test/floorplan.test.js
const fs = require('fs'), vm = require('vm');
const code = fs.readFileSync(__dirname + '/../public/js/floorplan.js', 'utf8').replace("'use strict';", '') + '\n;globalThis.__FP = { FPG, FloorPlan };';

function mkEl() {
  const attrs = {}, listeners = {};
  return {
    attrs, style: {}, classList: { toggle() {} }, hidden: false, textContent: '', innerHTML: '',
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k]; },
    addEventListener(k, fn) { (listeners[k] = listeners[k] || []).push(fn); },
    getBoundingClientRect() { return { width: 800, height: 600 }; },
    querySelectorAll() { return []; },
    querySelector() { return mkEl(); },
    closest() { return null; },
    clientWidth: 800,
    listeners,
  };
}

const docListeners = {};
const host = mkEl();
const els = { svg: mkEl(), '.w': mkEl(), '.rooms': mkEl(), '.ov': mkEl(), '.fp-hint': mkEl(), '.bounds': mkEl(), '.bg': mkEl(), '.grid-minor': mkEl(), '.grid-major': mkEl() };
const ctx = {
  console, Math, JSON, Set, Map, Array, Object, String, Number, Date,
  esc: s => String(s ?? ''),
  I: n => `<svg data-i="${n}"></svg>`,
  Pages: {},
  UI: { toast() {} },
  $: (s, el) => (s === 'svg' ? els.svg : (els[s] || null)),
  $$: () => [],
  ResizeObserver: class { observe() {} disconnect() {} },
  Image: class { set src(_) {} },
  document: {
    body: { contains: () => true },
    addEventListener(k, fn) { (docListeners[k] = docListeners[k] || []).push(fn); },
    removeEventListener() {},
  },
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(code, ctx);

const { FPG, FloorPlan } = ctx.__FP;
let fail = 0;
const eq = (name, a, b) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) { fail++; console.log('GAGAL', name, JSON.stringify(a), '!=', JSON.stringify(b)); }
  else console.log('ok  ', name);
};

let lastSel = null;
const fp = new FloorPlan(host, {
  mode: 'edit',
  width: 20,
  height: 30,
  grid: 0.5,
  bg: '/api/files/1/raw',
  annotations: { bgRect: { x: 2, y: 3, w: 10, h: 15 } },
  rooms: [
    { id: 1, code: 'R-101', name: 'Ruang 1', shape: { type: 'rect', x: 1, y: 1, w: 4, h: 4 } },
    { id: 2, code: 'R-102', name: 'Ruang 2', shape: { type: 'rect', x: 6, y: 1, w: 4, h: 4 } },
    { id: 3, code: 'R-103', name: 'Ruang 3', shape: { type: 'poly', points: [[1, 6], [5, 6], [5, 10], [1, 10]] } },
  ],
  onSelect: (r, i, sels) => { lastSel = { i, sels }; },
});

eq('bgRect dimuat dari annotations', fp.getBgRect(), { x: 2, y: 3, w: 10, h: 15 });
fp.scaleBg(1.2);
eq('scaleBg memperbesar gambar sekitar pusat', fp.getBgRect(), { x: 1, y: 1.5, w: 12, h: 18 });
eq('atribut SVG image ikut berubah', { x: els['.bg'].attrs.x, w: els['.bg'].attrs.width }, { x: '1', w: '12' });
fp.resetBg();
eq('resetBg mengembalikan ke ukuran kanvas', fp.getBgRect(), { x: 0, y: 0, w: 20, h: 30 });
eq('payload menyimpan annotations.bgRect', fp.payload().annotations.bgRect, { x: 0, y: 0, w: 20, h: 30 });

fp.selectMany([0, 1]);
eq('multi-select 2 ruang -> sel=-1, sels=[0,1]', lastSel, { i: -1, sels: [0, 1] });
fp.toggleSelect(2);
eq('toggleSelect tambah ruang ke-3', lastSel, { i: -1, sels: [0, 1, 2] });
fp.toggleSelect(1);
eq('toggleSelect lepas ruang ke-2', lastSel, { i: -1, sels: [0, 2] });

// Simulasi geser dengan tombol panah pada multi-select
docListeners.keydown.forEach(fn => fn({ key: 'ArrowRight', target: { tagName: 'BODY' }, preventDefault() {} }));
eq('ArrowRight menggeser semua ruang terpilih (R-101 & R-103)', [fp.rooms[0].shape.x, fp.rooms[1].shape.x, fp.rooms[2].shape.points[0][0]], [1.5, 6, 1.5]);

// Duplikat banyak ruang sekaligus
fp.duplicate();
eq('duplikat multi-select menambah 2 ruang baru', fp.rooms.length, 5);
eq('ruang baru hasil duplikat terpilih', [...fp.sels], [3, 4]);

// Hapus banyak ruang sekaligus
fp.remove();
eq('hapus multi-select menghapus kedua ruang terpilih', fp.rooms.length, 3);
eq('setelah hapus tidak ada yang terpilih', [...fp.sels], []);

// Marquee overlap check via FPG.overlap
const box = [[0.5, 0.5], [11, 0.5], [11, 5.5], [0.5, 5.5]];
const hits = fp.rooms.map((r, i) => (FPG.overlap(FPG.pts(r.shape), box) ? i : -1)).filter(i => i >= 0);
eq('marquee box mengenai R-101 dan R-102', hits, [0, 1]);

console.log(fail ? `${fail} uji gagal` : 'semua uji FloorPlan lulus');
process.exit(fail ? 1 : 0);

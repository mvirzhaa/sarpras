/* ===== Halaman: dashboard, gedung & denah, peta, jadwal, peminjaman, kerusakan, masukan ===== */
'use strict';
const unitFilter = async (cur, all = 'Seluruh unit') => (App.isSA() || App.me.role === 'pimpinan')
  ? `<select data-f="unit_id"><option value="">${all}</option>${UI.options(await Ref.opts('units', u => u.name), cur)}</select>` : '';
const setQ = (base, q) => { location.hash = base + API.qs(q); };

// ---------------- Dashboard ----------------
route(/^#\/dashboard$/, async (view, _, q) => {
  const d = await API.get('/dashboard', { unit_id: q.unit_id });
  const h = new Date().getHours(), greet = h < 11 ? 'pagi' : h < 15 ? 'siang' : h < 18 ? 'sore' : 'malam';
  const cond = Object.fromEntries(d.conditions.map(c => [c.condition, c.n]));
  view.innerHTML = App.head(`Selamat ${greet}, ${App.me.name || App.me.username}`, `Pemanfaatan ruang, masukan, dan aset ${esc(App.me.unit_name || 'seluruh kampus')} per ${fmt.date(d.date)}.`,
    await unitFilter(q.unit_id)) + `
    <div class="stats">
      <div class="stat"><b>${d.busy_now}<small style="font-size:15px;color:var(--muted)"> / ${d.rooms.total}</small></b><span>Ruang sedang dipakai</span></div>
      <div class="stat"><b>${fmt.num(d.util_today, 1)}%</b><span>Utilisasi hari ini</span></div>
      <div class="stat"><b>${fmt.num(d.util_7d, 1)}%</b><span>Utilisasi 7 hari</span></div>
      <div class="stat"><b>${d.pending}</b><span><a href="#/peminjaman">Peminjaman menunggu</a></span></div>
      <div class="stat"><b>${d.feedback.new || 0}</b><span><a href="#/masukan?status=baru">Masukan baru</a></span></div>
      <div class="stat"><b>${d.damages.open || 0}</b><span><a href="#/kerusakan">Kerusakan terbuka</a>${d.damages.severe ? ` · <span class="badge bad">${d.damages.severe} berat</span>` : ''}</span></div>
      <div class="stat"><b style="font-size:19px">${fmt.rp(d.assets.book)}</b><span>Nilai buku ${fmt.num(d.assets.total)} aset</span></div>
    </div>
    <div class="grid2">
      <div class="panel"><div class="panel-head"><h3>Kegiatan per hari, 30 hari terakhir</h3></div><div class="panel-body">${UI.spark(d.trend.map(t => t.events), d.trend.map(t => fmt.date(t.day).slice(0, -5)))}</div></div>
      <div class="panel"><div class="panel-head"><h3>Ruang tersibuk (7 hari)</h3><div class="actions"><a class="btn sm ghost" href="#/tabulasi">Tabulasi</a></div></div><div class="panel-body">${UI.bars(d.top_rooms.map(r => ({ label: `${r.code} · ${r.building}`, value: r.utilization })), { max: 100, fmtv: v => fmt.num(v, 1) + '%' })}</div></div>
      <div class="panel"><div class="panel-head"><h3>Ruang paling jarang dipakai (7 hari)</h3></div><div class="panel-body">${UI.bars(d.idle_rooms.map(r => ({ label: `${r.code} · ${r.building}`, value: r.utilization })), { max: 100, color: 'var(--amber)', fmtv: v => fmt.num(v, 1) + '%' })}
        <p class="muted" style="margin-top:10px;font-size:13px">Ruang dengan utilisasi rendah dapat ditawarkan ke unit lain melalui peminjaman.</p></div></div>
      <div class="panel"><div class="panel-head"><h3>Kondisi aset</h3><div class="actions"><a class="btn sm ghost" href="#/valuasi">Valuasi</a></div></div><div class="panel-body">
        ${UI.bars(Object.entries(COND).map(([k, v]) => ({ label: v[0], value: cond[k] || 0 })), { fmtv: v => fmt.num(v), color: 'var(--plan)' })}
        <p class="muted" style="margin-top:10px;font-size:13px">Nilai perolehan ${fmt.rp(d.assets.value)} · nilai buku ${fmt.rp(d.assets.book)}</p></div></div>
      <div class="panel"><div class="panel-head"><h3>Ruang dengan keluhan terbanyak (90 hari)</h3></div><div class="panel-body">${UI.bars(d.top_complaints.map(r => ({ label: `${r.code} — ${r.name}`, value: r.n })), { fmtv: v => fmt.num(v), color: 'var(--red)' })}</div></div>
      <div class="panel"><div class="panel-head"><h3>Masukan pengguna ruang</h3></div><div class="panel-body"><dl class="kv">
        <dt>Rata-rata nilai (90 hari)</dt><dd>${d.feedback.rating ? `<b>${d.feedback.rating}</b> / 5` : '–'}</dd><dt>Masuk 30 hari terakhir</dt><dd>${fmt.num(d.feedback.month)}</dd>
        <dt>Sedang diproses</dt><dd>${fmt.num(d.feedback.process)}</dd><dt>Rata-rata waktu perbaikan</dt><dd>${d.damages.avg_days ? d.damages.avg_days + ' hari' : '–'}</dd></dl>
        <p style="margin-top:12px"><a class="btn sm" href="${API.base}/portal.html" target="_blank">${I('ext')} Buka portal masukan publik</a></p></div></div>
    </div>`;
  const u = $('[data-f=unit_id]', view); if (u) u.onchange = () => setQ('#/dashboard', { unit_id: u.value });
});

// ---------------- Gedung ----------------
const FLOOR_MAP_FIELDS = [
  { name: 'floor_height', label: 'Tinggi lantai (m)', type: 'number', min: 2, step: '0.1', default: 4, help: 'Bawaan 4 m; dipakai untuk tampilan 3D Peta kampus' },
  { name: 'wall_custom', label: 'Warna dinding khusus lantai ini (bila tidak, ikut warna gedung)', type: 'checkbox', full: true },
  { name: 'wall_color', label: 'Warna dinding lantai', type: 'color', default: '#6799FE' }];
const floorBody = (v, edit) => { const { wall_custom, ...r } = v; r.wall_color = wall_custom ? v.wall_color : null; if (r.floor_height == null) r.floor_height = 4; return r; };

const BUILDING_FIELDS = [
  { name: 'code', label: 'Kode gedung', required: true, placeholder: 'mis. GKB-A' }, { name: 'name', label: 'Nama gedung', required: true },
  { name: 'address', label: 'Alamat', full: true }, { name: 'floors_count', label: 'Jumlah lantai', type: 'number', min: 1, help: 'Lantai dibuat otomatis' },
  { name: 'year_built', label: 'Tahun dibangun', type: 'number' }, { name: 'building_area', label: 'Luas bangunan (m²)', type: 'number', step: '0.01' },
  { name: 'land_area', label: 'Luas tanah (m²)', type: 'number', step: '0.01' },
  { name: 'ownership', label: 'Status kepemilikan', type: 'select', options: ['Milik sendiri', 'Sewa', 'Pinjam pakai', 'Hibah', 'Wakaf'].map(v => ({ value: v, label: v })) },
  { name: 'condition', label: 'Kondisi', type: 'select', options: [['baik', 'Baik'], ['rusak_ringan', 'Rusak ringan'], ['rusak_sedang', 'Rusak sedang'], ['rusak_berat', 'Rusak berat']].map(([v, l]) => ({ value: v, label: l })) },
  { name: 'certificate_no', label: 'No. sertifikat tanah' }, { name: 'permit_no', label: 'No. IMB/PBG' }, { name: 'slf_no', label: 'No. SLF' },
  { name: 'acquisition_value', label: 'Nilai perolehan (Rp)', type: 'money' }, { name: 'latitude', label: 'Lintang', type: 'number', step: 'any' }, { name: 'longitude', label: 'Bujur', type: 'number', step: 'any' },
  { name: 'wall_color', label: 'Warna dinding gedung', type: 'color', default: '#6799FE', help: 'Dinding otomatis melapisi seluruh lantai di Peta kampus' },
  { name: 'description', label: 'Keterangan', type: 'textarea' },
];
route(/^#\/gedung$/, async view => {
  const rows = await Ref.get('buildings', true);
  view.innerHTML = App.head('Gedung & denah', 'Daftar gedung, dokumen, dan denah ruang per lantai.',
    `<a class="btn" href="#/ruang">${I('layers')} Daftar ruang</a>${App.isSA() ? `<button class="btn primary" id="add">${I('plus')} Daftarkan gedung</button>` : ''}`) +
    `<div class="panel">${UI.table({ rows, empty: 'Belum ada gedung. Daftarkan gedung pertama untuk mulai menggambar denah.', rowAttr: r => `class="click" data-go="#/gedung/${r.id}"`,
      columns: [{ label: 'Kode', render: r => `<b>${esc(r.code)}</b>` }, { label: 'Nama', key: 'name' }, { label: 'Lantai', num: true, render: r => r.floor_total },
        { label: 'Ruang', num: true, render: r => r.room_total }, { label: 'Kapasitas', num: true, render: r => fmt.num(r.capacity_total) },
        { label: 'Luas bangunan', num: true, render: r => r.building_area ? fmt.num(r.building_area) + ' m²' : '–' }, { label: 'Unit pengelola', render: r => esc(r.units || '–') }] })}</div>`;
  view.onclick = e => { const tr = e.target.closest('[data-go]'); if (tr) location.hash = tr.dataset.go; };
  const add = $('#add'); if (add) add.onclick = () => UI.formModal({ title: 'Daftarkan gedung', wide: true, fields: BUILDING_FIELDS, values: { floors_count: 1, ownership: 'Milik sendiri', condition: 'baik' },
    onSubmit: async v => { const b = await API.post('/buildings', v); Ref.clear('buildings'); location.hash = '#/gedung/' + b.id; } });
});

const DOC_TYPES = [['foto_sampul', 'Foto sampul'], ['foto', 'Foto'], ['sertifikat', 'Sertifikat tanah'], ['imb_pbg', 'IMB/PBG'], ['slf', 'SLF'], ['gambar_teknis', 'Gambar teknis/as-built'], ['kontrak', 'Kontrak/BAST'], ['lainnya', 'Lainnya']];
async function filesPanel(el, entity_type, entity_id, canUpload, types = DOC_TYPES) {
  const load = async () => {
    const rows = await API.get('/files', { entity_type, entity_id });
    $('.flist', el).innerHTML = rows.length ? `<ul class="room-list">${rows.map(f => `<li style="cursor:default">${/^image\//.test(f.mime) ? `<img src="${API.file(f.id)}" alt="" style="width:44px;height:44px;object-fit:cover;border-radius:4px">` : I('doc')}
      <div style="flex:1;min-width:0"><a href="${API.file(f.id)}" target="_blank">${esc(f.title || f.file_name)}</a><br><small>${esc((types.find(t => t[0] === f.doc_type) || [, f.doc_type || ''])[1])} · ${fmt.date(f.created_at)} · ${fmt.num(f.size / 1024)} KB</small></div>
      ${canUpload ? `<button class="btn ghost sm" data-delf="${f.id}" aria-label="Hapus">${I('trash')}</button>` : ''}</li>`).join('')}</ul>` : '<div class="empty">Belum ada dokumen.</div>';
  };
  el.innerHTML = `${canUpload ? `<div class="btn-row" style="margin-bottom:10px"><select class="dt" style="width:auto">${types.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
    <label class="btn sm">${I('plus')} Unggah<input type="file" hidden multiple></label></div>` : ''}<div class="flist"></div>`;
  if (canUpload) {
    $('input[type=file]', el).onchange = async e => {
      for (const f of e.target.files) { try { await API.upload(f, { entity_type, entity_id, doc_type: $('.dt', el).value, title: f.name }); } catch (er) { UI.err(er); } }
      e.target.value = ''; load(); UI.toast('Dokumen diunggah');
    };
    el.onclick = async e => { const b = e.target.closest('[data-delf]'); if (b && await UI.confirm('Hapus dokumen ini?', { danger: true, ok: 'Hapus' })) { await API.del('/files/' + b.dataset.delf); load(); } };
  }
  await load();
}

route(/^#\/gedung\/(\d+)$/, async (view, [id]) => {
  const b = await API.get('/buildings/' + id), sa = App.isSA();
  const units = [...new Map(b.assignments.map(a => [a.unit_id, a])).values()];
  view.innerHTML = App.head(b.name, `<span class="mono">${esc(b.code)}</span> · ${esc(b.address || 'Alamat belum diisi')}`,
    `<a class="btn" href="#/gedung">Kembali</a>${sa ? `<button class="btn" id="edit">Ubah data</button><button class="btn danger" id="del">Hapus</button>` : ''}`) + `
    <div class="stats"><div class="stat"><b>${b.floors.length}</b><span>Lantai</span></div><div class="stat"><b>${b.floors.reduce((s, f) => s + f.room_total, 0)}</b><span>Ruang</span></div>
      <div class="stat"><b>${fmt.num(b.floors.reduce((s, f) => s + f.area_total, 0))} m²</b><span>Luas ruang tergambar</span></div>
      <div class="stat"><b>${fmt.num(b.stats.assets)}</b><span>Aset aktif</span></div><div class="stat"><b style="font-size:19px">${fmt.rp(b.stats.value)}</b><span>Nilai aset di gedung</span></div></div>
    <div class="grid2">
      <div class="panel"><div class="panel-head"><h3>Lantai & denah</h3><div class="actions">${sa ? `<button class="btn sm" id="addFloor">${I('plus')} Lantai</button>` : ''}</div></div>
        ${UI.table({ rows: b.floors, empty: 'Belum ada lantai.', rowAttr: f => (sa ? `class="click" data-floor-row="${f.id}"` : ''), columns: [{ label: 'Lantai', render: f => `<b>${esc(f.name || 'Lantai ' + f.level)}</b>` }, { label: 'Ukuran', render: f => `${fmt.num(f.width)} × ${fmt.num(f.height)} m` },
          { label: 'Tinggi', num: true, render: f => fmt.num(f.floor_height || 4) + ' m' }, { label: 'Dinding', render: f => `<i class="dot" style="background:${esc(f.wall_color || b.wall_color || '#C9B79C')}"></i>${f.wall_color ? '' : '<span class="muted">ikut gedung</span>'}` },
          { label: 'Ruang', num: true, render: f => f.room_total }, { label: 'Luas', num: true, render: f => fmt.num(f.area_total) + ' m²' },
          { label: '', render: f => `<div class="btn-row" style="justify-content:flex-end"><a class="btn sm ${sa ? 'primary' : ''}" href="#/denah/${f.id}" target="_blank" rel="noopener" title="Buka di tab baru">${sa ? 'Gambar denah' : 'Lihat denah'}</a><a class="btn sm" href="#/peta?f=${f.id}">Keterisian</a>${sa ? `<button class="btn sm ghost" data-delfloor="${f.id}" aria-label="Hapus lantai">${I('trash')}</button>` : ''}</div>` }] })}</div>
      <div class="panel"><div class="panel-head"><h3>Data gedung</h3></div><div class="panel-body"><dl class="kv">
        <dt>Tahun dibangun</dt><dd>${esc(b.year_built || '–')}</dd><dt>Luas bangunan / tanah</dt><dd>${fmt.num(b.building_area)} / ${fmt.num(b.land_area)} m²</dd>
        <dt>Kepemilikan</dt><dd>${esc(b.ownership || '–')}</dd><dt>Kondisi</dt><dd>${esc(b.condition || '–')}</dd><dt>Sertifikat</dt><dd>${esc(b.certificate_no || '–')}</dd>
        <dt>IMB/PBG · SLF</dt><dd>${esc(b.permit_no || '–')} · ${esc(b.slf_no || '–')}</dd><dt>Nilai perolehan</dt><dd>${b.acquisition_value ? fmt.rp(b.acquisition_value) : '–'}</dd>
        <dt>Koordinat</dt><dd>${b.latitude ? `${b.latitude}, ${b.longitude} · <a href="#/peta-kampus?b=${b.id}">lihat di peta</a>` : '– · <a href="#/peta-kampus?b=' + b.id + '">tempatkan di peta</a>'}</dd><dt>Tinggi gedung</dt><dd>${fmt.num(b.floors.filter(f => f.level >= 1).reduce((s, f) => s + Number(f.floor_height || 4), 0))} m</dd><dt>Unit pengelola</dt><dd>${units.map(u => esc(u.unit_name) + (u.room_id ? ' (sebagian ruang)' : '')).join(', ') || '<span class="muted">Belum ditugaskan — atur di menu Unit pengelola</span>'}</dd></dl>
        ${b.description ? `<p style="margin-top:12px">${esc(b.description)}</p>` : ''}</div></div>
      <div class="panel" style="grid-column:1/-1"><div class="panel-head"><h3>Dokumentasi gedung</h3></div><div class="panel-body" id="docs"></div></div>
    </div>`;
  filesPanel($('#docs'), 'building', b.id, sa);
  if (!sa) return;
  const FLOOR_FIELDS = [{ name: 'level', label: 'Nomor lantai', type: 'number', required: true, help: 'Basement: 0 atau negatif' }, { name: 'name', label: 'Nama', placeholder: 'mis. Lantai 3' },
    { name: 'width', label: 'Lebar area gambar (m)', type: 'number', default: 60 }, { name: 'height', label: 'Panjang area gambar (m)', type: 'number', default: 30 }];
  $('#edit').onclick = () => UI.formModal({ title: 'Ubah data gedung', wide: true, fields: BUILDING_FIELDS.filter(f => f.name !== 'floors_count'), values: b, onSubmit: async v => { await API.put('/buildings/' + id, v); Ref.clear('buildings'); App.render(); } });
  $('#del').onclick = async () => { if (await UI.confirm(`Hapus gedung <b>${esc(b.name)}</b> beserta seluruh lantai dan ruangnya?`, { danger: true, ok: 'Hapus gedung' })) { await API.del('/buildings/' + id).catch(UI.err); Ref.clear('buildings', 'rooms'); location.hash = '#/gedung'; } };
  $('#addFloor').onclick = () => UI.formModal({ title: 'Tambah lantai', fields: [...FLOOR_FIELDS, ...FLOOR_MAP_FIELDS],
    values: { level: (Math.max(0, ...b.floors.map(f => f.level)) + 1) }, onSubmit: async v => { await API.post(`/buildings/${id}/floors`, floorBody(v, false)); App.render(); } });
  view.addEventListener('click', async e => {
    const tr = e.target.closest('[data-floor-row]');
    if (tr && !e.target.closest('button, a')) {
      const fl = b.floors.find(x => x.id === Number(tr.dataset.floorRow));
      if (fl) UI.formModal({ title: 'Ubah lantai', fields: [...FLOOR_FIELDS, ...FLOOR_MAP_FIELDS], values: { ...fl, wall_custom: !!fl.wall_color, wall_color: fl.wall_color || b.wall_color || '#C9B79C' }, onSubmit: async v => { await API.put('/floors/' + fl.id, floorBody(v, true)); App.render(); } });
      return;
    }
    const d = e.target.closest('[data-delfloor]');
    if (d && await UI.confirm('Hapus lantai beserta semua ruangnya?', { danger: true, ok: 'Hapus' })) { await API.del('/floors/' + d.dataset.delfloor).catch(UI.err); App.render(); }
  });
});

// ---------------- Editor denah ----------------
route(/^#\/denah\/(\d+)$/, async (view, [fid]) => {
  const [f, cats] = await Promise.all([API.get('/floors/' + fid), Ref.get('categories')]);
  if (!App.isSA()) { location.hash = '#/peta?f=' + fid; return; }
  view.innerHTML = App.head(`Denah ${f.building_name}`, 'Gambar ruang di kanvas, lalu lengkapi data tiap ruang di panel kanan. Perubahan baru tersimpan setelah menekan Simpan denah.',
    `<a class="btn" id="back" href="#/gedung/${f.building_id}">${history.length <= 1 ? 'Tutup denah' : 'Kembali ke gedung'}</a><button class="btn primary" id="save">${I('save')} Simpan denah</button>`) + `
    <div class="floor-tabs" style="margin-bottom:10px">${f.siblings.map(s => `<button data-floor="${s.id}" class="${s.id === f.id ? 'on' : ''}">${esc(s.name || 'Lantai ' + s.level)}</button>`).join('')}</div>
    <div class="fp-layout"><div><div class="fp-toolbar no-print">
      <button class="tool on" data-tool="select" title="Pilih & pindah (V)" aria-label="Pilih">${I('pointer')}</button>
      <button class="tool" data-tool="rect" title="Ruang persegi (R)" aria-label="Ruang persegi">${I('rect')}</button>
      <button class="tool" data-tool="poly" title="Ruang poligon (P)" aria-label="Ruang poligon">${I('poly')}</button>
      <button class="tool" data-tool="wand" id="wandBtn" ${f.background_file_id ? '' : 'hidden'} title="Isi ruang otomatis dari gambar latar: klik di dalam area ruang (W)" aria-label="Isi ruang otomatis dari gambar latar">${I('wand')}</button>
      <button class="tool" data-tool="pan" title="Geser tampilan (H / tahan Spasi)" aria-label="Geser">${I('hand')}</button><span class="sep"></span>
      <button class="tool" data-act="undo" title="Urungkan (Ctrl+Z)" aria-label="Urungkan">${I('undo')}</button><button class="tool" data-act="redo" title="Ulangi (Ctrl+Y)" aria-label="Ulangi">${I('redo')}</button>
      <button class="tool" data-act="dup" title="Duplikat (Ctrl+D)" aria-label="Duplikat">${I('copy')}</button><button class="tool" data-act="del" title="Hapus (Del)" aria-label="Hapus">${I('trash')}</button><span class="sep"></span>
      <label class="tool" title="Gambar latar untuk dijiplak (scan denah lama)" aria-label="Gambar latar">${I('img')}<input type="file" accept="image/*" hidden id="bgFile"></label>
      <input type="range" min="0" max="1" step="0.05" value="${f.background_opacity}" id="bgOp" style="width:90px;min-height:0" title="Transparansi latar" aria-label="Transparansi latar">
      <button class="tool" data-tool="bg" id="bgEditBtn" ${f.background_file_id ? '' : 'hidden'} title="Atur ukuran &amp; posisi gambar latar" aria-label="Atur gambar latar">${I('move')}</button>
      <button class="tool on" id="edgeSnapBtn" ${f.background_file_id ? '' : 'hidden'} title="Tempel ke tepi gambar latar saat menggambar" aria-label="Snap ke tepi gambar latar" aria-pressed="true">${I('magnet')}</button>
      <button class="btn sm ghost" data-act="size">Ukuran ${fmt.num(f.width)}×${fmt.num(f.height)} m</button>
      ${f.siblings.length > 1 ? `<button class="btn sm ghost" data-act="copy">Salin dari lantai…</button>` : ''}
      <span class="muted" id="dirty" style="margin-left:auto;font-size:13px"></span></div>
      <div id="fpHost"></div></div><aside class="fp-side" id="fpSide"></aside></div>`;
  const draftKey = 'fp_draft_' + fid;
  let fp;
  const catOpts = cats.map(c => ({ value: c.id, label: c.name }));
  const init = (rooms) => {
    fp && fp.destroy();
    fp = new FloorPlan($('#fpHost'), { mode: 'edit', width: f.width, height: f.height, grid: f.grid, rooms, categories: cats, bg: f.background_file_id ? API.file(f.background_file_id) : null, bgOpacity: f.background_opacity, annotations: f.annotations,
      codePrefix: `${f.building_code}-${f.level}`, onSelect: (r, i, sels) => side(r, i, sels), onTool: t => setTool(t), onOpen: i => fp.select(i),
      onChange: () => { $('#dirty').textContent = 'Ada perubahan belum disimpan'; localStorage.setItem(draftKey, JSON.stringify(fp.rooms)); if (fp.tool === 'bg') side(null, -1, []); } });
    side(null, -1, []);
  };
  const setTool = t => { fp.setTool(t); $$('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); side(fp.sel >= 0 ? fp.rooms[fp.sel] : null, fp.sel, [...fp.sels]); };
  const side = (r, i, sels = []) => {
    const s = $('#fpSide');
    if (fp && fp.tool === 'bg' && fp.o.bg) {
      const br = fp.getBgRect();
      s.innerHTML = `<div class="btn-row" style="justify-content:space-between;margin-bottom:12px"><h3>Atur gambar latar</h3><button class="btn sm primary" id="bgDone">Selesai</button></div>
        <div class="btn-row" style="margin-bottom:12px">
          <button class="btn sm" id="bgSmaller">Perkecil (-10%)</button>
          <button class="btn sm" id="bgLarger">Perbesar (+10%)</button>
          <button class="btn sm ghost" id="bgReset">Pas kanvas</button>
        </div>
        <div class="form-grid" style="grid-template-columns:repeat(2,1fr)">
          ${[['x', 'Posisi X (m)'], ['y', 'Posisi Y (m)'], ['w', 'Lebar (m)'], ['h', 'Tinggi (m)']].map(([k, lbl]) => `<label class="field"><span>${lbl}</span><input type="number" step="${f.grid}" data-bggeo="${k}" value="${br[k]}"></label>`).join('')}
        </div>
        <p class="muted" style="font-size:12.5px;margin-top:12px">Seret gambar latar di kanvas untuk memindahkan, atau seret kotak sudut untuk memperbesar/mengecilkan secara proporsional (tahan Shift untuk ubah bebas). Klik <b>Simpan denah</b> agar posisi tersimpan.</p>`;
      s.onclick = null;
      $('#bgDone').onclick = () => setTool('select');
      $('#bgSmaller').onclick = () => fp.scaleBg(0.9);
      $('#bgLarger').onclick = () => fp.scaleBg(1.1);
      $('#bgReset').onclick = () => fp.resetBg();
      $$('[data-bggeo]', s).forEach(inp => inp.addEventListener('change', () => {
        const k = inp.dataset.bggeo, cur = fp.getBgRect();
        fp.bgRect = { ...cur, [k]: (k === 'w' || k === 'h') ? Math.max(1, Number(inp.value)) : Number(inp.value) };
        fp.applyBg(); fp.changed();
      }));
      return;
    }
    if (sels && sels.length > 1) {
      const picked = sels.map(idx => fp.rooms[idx]).filter(Boolean);
      const area = picked.reduce((a, x) => a + FPG.area(FPG.pts(x.shape)), 0);
      s.innerHTML = `<div class="btn-row" style="justify-content:space-between;margin-bottom:12px"><h3>${picked.length} ruang dipilih</h3><button class="btn sm ghost" id="deselAll">Batal pilih</button></div>
        <p class="muted" style="margin-bottom:10px">Total luas: <b>${fmt.num(area, 1)} m²</b></p>
        <div class="btn-row" style="margin-bottom:12px"><button class="btn sm" id="dupMany">${I('copy')} Duplikat semua</button><button class="btn sm danger" id="delMany">${I('trash')} Hapus semua</button></div>
        <ul class="room-list">${picked.map(x => `<li><i class="dot" style="background:${fp.color(x)}"></i><b class="mono">${esc(x.code)}</b> <span style="flex:1">${esc(x.name)}</span><small>${fmt.num(FPG.area(FPG.pts(x.shape)), 1)} m²</small></li>`).join('')}</ul>
        <p class="muted" style="font-size:12.5px;margin-top:12px">Seret salah satu ruang yang dipilih atau gunakan tombol panah (Shift ×5) untuk memindahkan semua ruang bersamaan.</p>`;
      s.onclick = null;
      $('#deselAll').onclick = () => fp.select(-1);
      $('#dupMany').onclick = () => fp.duplicate();
      $('#delMany').onclick = () => fp.remove();
      return;
    }
    if (!r) {
      const area = fp.rooms.reduce((a, x) => a + FPG.area(FPG.pts(x.shape)), 0);
      s.innerHTML = `<h3>${fp.rooms.length} ruang · ${fmt.num(area, 1)} m²</h3>
        ${fp.overlaps && fp.overlaps.size ? `<div class="form-error" style="margin-top:10px">${fp.overlaps.size} ruang bertumpuk (garis merah putus-putus). Periksa kembali.</div>` : ''}
        ${fp.unplaced.length ? `<p class="muted" style="margin-top:8px">${fp.unplaced.length} ruang terdaftar belum digambar.</p>` : ''}
        <div class="fp-legend" style="margin:12px 0">${cats.map(c => `<span><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</span>`).join('')}</div>
        <ul class="room-list">${fp.rooms.map((x, k) => `<li data-pick="${k}"><i class="dot" style="background:${fp.color(x)}"></i><b class="mono">${esc(x.code)}</b> <span style="flex:1">${esc(x.name)}</span><small>${fmt.num(FPG.area(FPG.pts(x.shape)), 1)} m²</small></li>`).join('') || '<li class="muted" style="cursor:default">Belum ada ruang. Pilih alat Ruang persegi lalu seret di kanvas.</li>'}</ul>
        <p class="muted" style="font-size:12.5px;margin-top:14px">Pintasan: V pilih (seret kotak / Shift+klik untuk pilih banyak) · R persegi · P poligon · W isi otomatis dari gambar latar · H geser · Del hapus · Ctrl+A pilih semua · Ctrl+D duplikat · panah geser 1 grid (Shift ×5) · roda tetikus zoom · Alt nonaktifkan snap.</p>`;
      s.onclick = e => { const li = e.target.closest('[data-pick]'); if (li) fp.select(Number(li.dataset.pick)); };
      return;
    }
    const p = FPG.pts(r.shape), bb = FPG.bbox(p);
    s.innerHTML = `<div class="btn-row" style="justify-content:space-between;margin-bottom:12px"><h3>Data ruang</h3><button class="btn sm ghost" id="desel">Tutup</button></div>
      <div class="form-grid" style="grid-template-columns:1fr 1fr">
        ${UI.field({ name: 'code', label: 'Kode ruang', required: true }, r.code)}${UI.field({ name: 'capacity', label: 'Kapasitas (orang)', type: 'number', min: 0 }, r.capacity)}
        <div class="full">${UI.field({ name: 'name', label: 'Nama ruang', required: true }, r.name)}</div>
        <div class="full">${UI.field({ name: 'category_id', label: 'Kategori', type: 'select', options: catOpts }, r.category_id)}</div>
        ${UI.field({ name: 'status', label: 'Status', type: 'select', empty: false, options: [{ value: 'aktif', label: 'Aktif' }, { value: 'perbaikan', label: 'Perbaikan' }, { value: 'nonaktif', label: 'Nonaktif' }] }, r.status)}
        <div class="field"><span>Luas</span><b style="padding:7px 0">${fmt.num(FPG.area(p), 2)} m²</b></div>
        <div class="full">${UI.field({ name: 'facilities', label: 'Fasilitas', placeholder: 'Proyektor, AC, papan tulis…' }, r.facilities)}</div>
        <div class="full">${UI.field({ name: 'description', label: 'Keterangan', type: 'textarea' }, r.description)}</div>
      </div>
      ${r.shape.type === 'rect' ? `<div class="form-grid" style="grid-template-columns:repeat(4,1fr);margin-top:12px">${['x', 'y', 'w', 'h'].map(k => `<label class="field"><span>${{ x: 'X', y: 'Y', w: 'Lebar', h: 'Panjang' }[k]} (m)</span><input type="number" step="${f.grid}" data-geo="${k}" value="${r.shape[k]}"></label>`).join('')}</div>`
        : `<p class="muted" style="font-size:13px;margin-top:10px">Poligon ${p.length} titik, ${fmt.num(bb.w, 2)} × ${fmt.num(bb.h, 2)} m. Seret titik sudut untuk mengubah bentuk.</p>`}
      <div class="btn-row" style="margin-top:14px">${r.shape.type === 'rect' ? '<button class="btn sm" id="toPoly">Jadikan poligon</button>' : '<button class="btn sm" id="toRect">Jadikan persegi</button>'}
        <button class="btn sm" id="dupR">${I('copy')} Duplikat</button><button class="btn sm danger" id="delR">${I('trash')} Hapus</button></div>
      ${typeof r.id === 'number' ? `<p style="margin-top:12px"><button class="btn sm ghost" id="openRoom">Lihat detail ruang ${I('ext')}</button></p>` : ''}`;
    s.onclick = null;
    $$('[name]', s).forEach(inp => inp.addEventListener('change', () => fp.update(i, { [inp.name]: inp.type === 'number' ? Number(inp.value) : inp.value || null })));
    $$('[data-geo]', s).forEach(inp => inp.addEventListener('change', () => { const sh = { ...r.shape, [inp.dataset.geo]: Math.max(inp.dataset.geo === 'w' || inp.dataset.geo === 'h' ? f.grid : -1e9, Number(inp.value)) }; fp.update(i, { shape: sh }); }));
    $('#desel').onclick = () => fp.select(-1);
    $('#delR').onclick = () => fp.remove(i); $('#dupR').onclick = () => fp.duplicate(i);
    const tp = $('#toPoly'); if (tp) tp.onclick = () => fp.toPoly(i); const tr = $('#toRect'); if (tr) tr.onclick = () => fp.toRect(i);
    const op = $('#openRoom'); if (op) op.onclick = () => Pages.roomModal(r.id);
  };
  init(f.rooms);
  const draft = localStorage.getItem(draftKey);
  if (draft && draft !== JSON.stringify(fp.rooms) && await UI.confirm('Ada perubahan denah yang belum disimpan dari sesi sebelumnya. Pulihkan?', { ok: 'Pulihkan' })) { fp.pushUndo(); fp.rooms = JSON.parse(draft); fp.changed(); }
  else localStorage.removeItem(draftKey);
  App.cleanup = () => fp.destroy();
  window.onbeforeunload = () => (fp.dirty ? 'Perubahan denah belum disimpan' : undefined);
  // Denah dibuka di tab baru: tombol kembali menutup tab ini (tab daftar gedung masih terbuka)
  $('#back').onclick = e => { if (history.length > 1) return; e.preventDefault(); const to = e.currentTarget.getAttribute('href'); window.close(); setTimeout(() => (location.hash = to), 300); };
  $$('[data-floor]').forEach(b => (b.onclick = async () => { if (fp.dirty && !(await UI.confirm('Perubahan lantai ini belum disimpan. Pindah lantai? (Draf tetap tersimpan di perangkat ini)', { ok: 'Pindah' }))) return; location.hash = '#/denah/' + b.dataset.floor; }));
  $$('[data-tool]').forEach(b => (b.onclick = () => setTool(b.dataset.tool)));
  $('.fp-toolbar').addEventListener('click', async e => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act;
    if (act === 'undo') fp.undo(); if (act === 'redo') fp.redo(); if (act === 'dup') fp.duplicate(); if (act === 'del') fp.remove();
    if (act === 'size') UI.formModal({ title: 'Ukuran area gambar', fields: [{ name: 'width', label: 'Lebar (m)', type: 'number', step: '0.5', required: true }, { name: 'height', label: 'Panjang (m)', type: 'number', step: '0.5', required: true },
      { name: 'grid', label: 'Snap grid (m)', type: 'select', empty: false, options: [0.1, 0.25, 0.5, 1].map(v => ({ value: v, label: v + ' m' })) }], values: f,
    onSubmit: async v => { await API.put('/floors/' + fid, v); Object.assign(f, v); fp.setFloor(v); fp.fit(); a.textContent = `Ukuran ${fmt.num(v.width)}×${fmt.num(v.height)} m`; } });
    if (act === 'copy') UI.formModal({ title: 'Salin denah dari lantai lain', fields: [{ name: 'source_floor_id', label: 'Lantai sumber', type: 'select', required: true, options: f.siblings.filter(s => s.id !== f.id).map(s => ({ value: s.id, label: s.name || 'Lantai ' + s.level })) }],
      extra: '<p class="muted" style="margin-top:12px">Ruang disalin dengan kode disesuaikan nomor lantai (mis. A-101 → A-201). Ruang dengan kode yang sudah ada dilewati. Simpan perubahan lantai ini dulu bila ada.</p>',
      onSubmit: async v => { const r = await API.post(`/floors/${fid}/copy-from`, v); UI.toast(`${r.copied} ruang disalin`); localStorage.removeItem(draftKey); App.render(); } });
  });
  $('#bgFile').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    const a = await API.upload(file, { entity_type: 'floor', entity_id: fid, doc_type: 'latar_denah' }).catch(UI.err); if (!a) return;
    await API.put('/floors/' + fid, { background_file_id: a.id }); f.background_file_id = a.id; fp.setFloor({ bg: API.file(a.id) });
    $('#edgeSnapBtn').hidden = false; $('#wandBtn').hidden = false; $('#bgEditBtn').hidden = false;
    UI.toast('Gambar latar dipasang. Gunakan ikon Atur gambar latar untuk memperbesar/perkecil atau memindahkan gambar.');
  };
  $('#bgOp').oninput = e => fp.setFloor({ bgOpacity: e.target.value });
  $('#bgOp').onchange = e => API.put('/floors/' + fid, { background_opacity: Number(e.target.value) });
  $('#edgeSnapBtn').onclick = () => { fp.o.edgeSnap = !fp.o.edgeSnap; $('#edgeSnapBtn').classList.toggle('on', fp.o.edgeSnap); $('#edgeSnapBtn').setAttribute('aria-pressed', fp.o.edgeSnap); };
  $('#save').onclick = async () => {
    const bad = fp.rooms.find(r => !r.code || !r.name); if (bad) return UI.toast(`Ruang tanpa kode/nama. Lengkapi dulu.`, true);
    const dup = fp.rooms.map(r => r.code).find((c, i, a) => a.indexOf(c) !== i); if (dup) return UI.toast(`Kode ruang ${dup} dipakai lebih dari sekali`, true);
    try {
      const pl = fp.payload();
      if (pl.deleted.length && !(await UI.confirm(`${pl.deleted.length} ruang akan dihapus permanen beserta jadwalnya. Lanjutkan?`, { danger: true, ok: 'Simpan & hapus' }))) return;
      await API.put(`/floors/${fid}/layout`, pl);
      localStorage.removeItem(draftKey); Ref.clear('rooms', 'myrooms', 'buildings');
      const nf = await API.get('/floors/' + fid); f.annotations = nf.annotations; const vb = fp.vb; init(nf.rooms); fp.vb = vb; fp.applyVB(); fp.dirty = false;
      $('#dirty').textContent = 'Tersimpan ' + fmt.time(new Date()); UI.toast('Denah disimpan');
    } catch (e) { UI.err(e); }
  };
});

// ---------------- Daftar ruang ----------------
route(/^#\/ruang$/, async (view, _, q) => {
  const [rows, cats, blds] = await Promise.all([API.get('/rooms', q).then(r => r.rows), Ref.get('categories'), Ref.get('buildings')]);
  view.innerHTML = App.head('Daftar ruang', `${rows.length} ruang. Ruang dibuat melalui editor denah.`) + `
    <div class="filters"><input type="search" data-f="q" placeholder="Cari kode / nama" value="${esc(q.q || '')}">
      <select data-f="building_id"><option value="">Semua gedung</option>${UI.options(blds.map(b => ({ value: b.id, label: b.name })), q.building_id)}</select>
      <select data-f="category_id"><option value="">Semua kategori</option>${UI.options(cats.map(c => ({ value: c.id, label: c.name })), q.category_id)}</select>${await unitFilter(q.unit_id)}</div>
    <div class="panel">${UI.table({ rows, rowAttr: r => `class="click" data-room="${r.id}"`, columns: [{ label: 'Kode', render: r => `<b class="mono">${esc(r.code)}</b>` }, { label: 'Nama', key: 'name' },
      { label: 'Kategori', render: r => `<i class="dot" style="background:${r.color || '#ccc'}"></i>${esc(r.category_name || '–')}` }, { label: 'Gedung / lantai', render: r => `${esc(r.building_name)} · ${esc(r.floor_name || r.floor_level)}` },
      { label: 'Kapasitas', num: true, render: r => r.capacity }, { label: 'Luas', num: true, render: r => r.area ? fmt.num(r.area, 1) + ' m²' : '–' }, { label: 'Pengelola', render: r => esc(r.owner_unit || '–') }, { label: 'Status', render: r => badge(r.status) }] })}</div>`;
  bindFilters(view, '#/ruang', q);
  view.onclick = e => { const tr = e.target.closest('[data-room]'); if (tr) Pages.roomModal(Number(tr.dataset.room)); };
});
function bindFilters(view, base, q) {
  $$('[data-f]', view).forEach(el => { const ev = el.type === 'search' ? 'change' : 'change'; el.addEventListener(ev, () => setQ(base, { ...q, [el.dataset.f]: el.value })); });
}

Pages.roomModal = async (id) => {
  const r = await API.get('/rooms/' + id);
  const m = UI.modal({ title: `${r.code} — ${r.name}`, wide: true, body: `<div class="grid2"><div><dl class="kv">
      <dt>Gedung</dt><dd>${esc(r.building_name)} · ${esc(r.floor_name || 'Lantai ' + r.floor_level)}</dd><dt>Kategori</dt><dd><i class="dot" style="background:${r.color || '#ccc'}"></i>${esc(r.category_name || '–')}</dd>
      <dt>Kapasitas</dt><dd>${r.capacity} orang</dd><dt>Luas</dt><dd>${r.area ? fmt.num(r.area, 2) + ' m²' : '–'}</dd><dt>Status</dt><dd>${badge(r.status)}</dd>
      <dt>Unit pengelola</dt><dd>${esc(r.owner_unit || 'Belum ditugaskan')}</dd><dt>Fasilitas</dt><dd>${esc(r.facilities || '–')}</dd>
      <dt>Aset</dt><dd><a href="#/aset?room_id=${r.id}">${fmt.num(r.assets.total)} aset · ${fmt.rp(r.assets.value)}</a>${r.assets.broken ? ` <span class="badge bad">${r.assets.broken} rusak</span>` : ''}</dd>
      <dt>Masukan</dt><dd>${r.feedback.total} masukan${r.feedback.rating ? ` · nilai ${r.feedback.rating}/5` : ''}${r.feedback.open ? ` · <span class="badge warn">${r.feedback.open} terbuka</span>` : ''}</dd></dl>
      <div class="btn-row" style="margin-top:16px"><a class="btn sm" href="#/jadwal?room=${r.id}">${I('cal')} Jadwal ruang</a><a class="btn sm" href="#/kerusakan?room_id=${r.id}">${I('wrench')} Riwayat kerusakan</a>
      ${r.can_manage ? `<button class="btn sm" id="rmEdit">Ubah status/fasilitas</button><button class="btn sm" id="rmDmg">Catat kerusakan</button>` : ''}</div></div>
    <div style="text-align:center"><img src="${API.url('/rooms/' + r.id + '/qr.svg')}" alt="QR masukan ruang" style="width:160px;height:160px"><p class="muted" style="font-size:13px">QR pintu ruang: pengguna memindai untuk mengirim masukan.<br><button class="btn sm" id="qrPrint">${I('print')} Cetak poster QR</button></p></div></div>
    <div id="roomAssets" style="margin-top:18px"></div>
    <h3 style="margin-top:18px">Catatan kerusakan terakhir</h3>${UI.table({ rows: r.damages.slice(0, 6), empty: 'Tidak ada catatan kerusakan.', columns: [{ label: 'Tanggal', render: d => fmt.date(d.reported_at) }, { label: 'Kerusakan', key: 'title' }, { label: 'Tingkat', render: d => badge(d.severity) }, { label: 'Status', render: d => badge(d.status) }] })}` });
  if (r.can_manage) {
    $('#rmEdit', m.el).onclick = () => UI.formModal({ title: 'Ubah data ruang', values: r, fields: [{ name: 'capacity', label: 'Kapasitas', type: 'number' }, { name: 'status', label: 'Status', type: 'select', empty: false, options: [{ value: 'aktif', label: 'Aktif' }, { value: 'perbaikan', label: 'Perbaikan' }, { value: 'nonaktif', label: 'Nonaktif' }] },
      { name: 'facilities', label: 'Fasilitas', full: true }, { name: 'description', label: 'Keterangan', type: 'textarea' }], onSubmit: async v => { await API.put('/rooms/' + id, v); m.close(); Ref.clear('rooms', 'myrooms'); Pages.roomModal(id); } });
    $('#rmDmg', m.el).onclick = () => { m.close(); Pages.damageForm({ room_id: id }); };
  }
  Pages.roomAssets(m, r);
  $('#qrPrint', m.el).onclick = () => {
    const w = window.open('', '_blank');
    w.document.write(`<html><head><title>QR ${esc(r.code)}</title><style>body{font-family:sans-serif;text-align:center;padding:40px}img{width:12cm;height:12cm}h1{font-size:40px;margin:10px 0}p{font-size:20px}</style></head><body>
      <p>${esc(App.me.org.name || '')}</p><h1>${esc(r.code)}</h1><p>${esc(r.name)}</p><img src="${location.origin + API.url('/rooms/' + r.id + '/qr.svg')}"><p>Pindai untuk memberi saran, keluhan, atau laporan kerusakan ruangan ini.</p>
      <script>setTimeout(()=>print(),600)<\/script></body></html>`);
    w.document.close();
  };
};

// ---------------- Peta keterisian ----------------
route(/^#\/peta$/, async (view, _, q) => {
  const blds = await Ref.get('buildings');
  if (!blds.length) { view.innerHTML = App.head('Peta keterisian') + '<div class="empty">Belum ada gedung.</div>'; return; }
  let floorId = q.f ? Number(q.f) : null, floor;
  if (floorId) floor = await API.get('/floors/' + floorId);
  else { const b = await API.get('/buildings/' + (q.b || blds[0].id)); if (!b.floors.length) { view.innerHTML = App.head('Peta keterisian') + '<div class="empty">Gedung ini belum punya lantai.</div>'; return; } floor = await API.get('/floors/' + b.floors[0].id); floorId = floor.id; }
  const cats = await Ref.get('categories');
  const live = !q.at;
  const atVal = q.at ? new Date(q.at) : new Date();
  view.innerHTML = App.head('Peta keterisian', 'Ruang yang sedang terpakai dan yang kosong pada waktu yang dipilih. Klik ruang untuk detail.') + `
    <div class="filters"><select id="bSel">${UI.options(blds.map(b => ({ value: b.id, label: b.name })), floor.building_id)}</select>
      <div class="floor-tabs">${floor.siblings.map(s => `<button data-floor="${s.id}" class="${s.id === floor.id ? 'on' : ''}">${esc(s.name || 'Lantai ' + s.level)}</button>`).join('')}</div>
      <input type="datetime-local" id="at" value="${fmt.local(atVal)}" style="width:auto"><button class="btn sm" id="now">Sekarang</button>
      <span class="muted" id="liveTag" style="font-size:13px">${live ? 'Diperbarui otomatis tiap menit' : ''}</span></div>
    <div class="fp-layout view"><div id="fpHost"></div><aside class="fp-side" id="fpSide"></aside></div>`;
  let fp, occ = {};
  const load = async () => {
    const at = live ? new Date() : atVal;
    const o = await API.get(`/floors/${floorId}/occupancy`, { at: at.toISOString() });
    occ = Object.fromEntries(o.rooms.map(r => [r.room_id, r]));
    const state = r => { const x = occ[r.id] || {}; if (r.status !== 'aktif' || x.open_damages > 0 && r.status === 'perbaikan') return 'repair'; if (!r.bookable) return 'na'; return x.current ? 'busy' : 'free'; };
    const COL = { free: '#BFE3CF', busy: '#EDC27A', repair: '#E7AFA4', na: '#E2E7E5' };
    if (!fp) {
      fp = new FloorPlan($('#fpHost'), { mode: 'view', width: floor.width, height: floor.height, grid: floor.grid, rooms: floor.rooms, categories: cats,
        colorOf: r => COL[state(r)], subOf: r => { const x = occ[r.id] || {}; return x.current ? x.current.title : state(r) === 'free' ? (x.next ? 'Kosong s.d. ' + fmt.time(x.next.start_at) : 'Kosong') : r.name; },
        onSelect: r => side(r) });
    } else fp.render();
    const all = fp.rooms.filter(r => r.bookable); const busy = all.filter(r => state(r) === 'busy').length;
    $('#fpSide').dataset.summary = `${busy} dari ${all.length} ruang terpakai`;
    if (!$('#fpSide').dataset.sel) side(null);
    function side(r) {
      const s = $('#fpSide');
      s.dataset.sel = r ? r.id : '';
      if (!r) {
        s.innerHTML = `<h3>${s.dataset.summary}</h3><p class="muted">${live ? 'Saat ini' : fmt.dt(atVal)}</p>
          <div class="fp-legend" style="margin:12px 0"><span><i class="dot" style="background:${COL.free}"></i>Kosong</span><span><i class="dot" style="background:${COL.busy}"></i>Terpakai</span><span><i class="dot" style="background:${COL.repair}"></i>Perbaikan/nonaktif</span><span><i class="dot" style="background:${COL.na}"></i>Bukan ruang pinjam</span></div>
          <ul class="room-list">${fp.rooms.filter(x => x.bookable).map(x => { const o2 = occ[x.id] || {}; return `<li data-pick="${x.id}"><i class="dot" style="background:${COL[state(x)]}"></i><b class="mono">${esc(x.code)}</b><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(o2.current ? o2.current.title : x.name)}</span><small>${o2.today_count || 0} keg.</small></li>`; }).join('')}</ul>`;
        s.onclick = e => { const li = e.target.closest('[data-pick]'); if (li) fp.selectById(Number(li.dataset.pick)); };
        return;
      }
      const o2 = occ[r.id] || {};
      s.innerHTML = `<div class="btn-row" style="justify-content:space-between"><h3>${esc(r.code)}</h3><button class="btn sm ghost" id="back">Semua ruang</button></div><p>${esc(r.name)}</p>
        <dl class="kv" style="margin:10px 0"><dt>Kategori</dt><dd>${esc(r.category_name || '–')}</dd><dt>Kapasitas</dt><dd>${r.capacity}</dd><dt>Pengelola</dt><dd>${esc(r.owner_unit || '–')}</dd>
        <dt>Sekarang</dt><dd>${o2.current ? `<b>${esc(o2.current.title)}</b><br><small>${fmt.time(o2.current.start_at)}–${fmt.time(o2.current.end_at)} · ${esc(o2.current.unit || '')}</small>` : '<span class="badge ok">Kosong</span>'}</dd>
        <dt>Berikutnya</dt><dd>${o2.next ? `${esc(o2.next.title)}<br><small>${fmt.time(o2.next.start_at)}–${fmt.time(o2.next.end_at)}</small>` : '–'}</dd>
        <dt>Hari ini</dt><dd>${o2.today_count || 0} kegiatan</dd>${o2.open_damages ? `<dt>Kerusakan</dt><dd><span class="badge bad">${o2.open_damages} terbuka</span></dd>` : ''}</dl>
        <div class="btn-row"><a class="btn sm primary" href="#/jadwal?room=${r.id}">Jadwal & pinjam</a><button class="btn sm" id="detail">Detail ruang</button></div>`;
      $('#back').onclick = () => { fp.select(-1); side(null); };
      $('#detail').onclick = () => Pages.roomModal(r.id);
    }
  };
  await load();
  if (live) { const t = setInterval(load, 60000); App.cleanup = () => { clearInterval(t); fp && fp.destroy(); }; } else App.cleanup = () => fp && fp.destroy();
  $('#bSel').onchange = e => setQ('#/peta', { b: e.target.value, at: q.at });
  $$('[data-floor]').forEach(b => (b.onclick = () => setQ('#/peta', { f: b.dataset.floor, at: q.at })));
  $('#at').onchange = e => setQ('#/peta', { f: floorId, at: new Date(e.target.value).toISOString() });
  $('#now').onclick = () => setQ('#/peta', { f: floorId });
});

// ---------------- Tabulasi harian ----------------
route(/^#\/tabulasi$/, async (view, _, q) => {
  const date = q.date || fmt.ymd(new Date());
  const [g, cats, blds] = await Promise.all([API.get('/schedule/grid', { ...q, date }), Ref.get('categories'), Ref.get('buildings')]);
  const [h1, m1] = g.operational.start.split(':').map(Number), [h2, m2] = g.operational.end.split(':').map(Number);
  const S = h1 * 60 + m1, E = h2 * 60 + m2, span = E - S;
  const pos = d => { const t = new Date(d), base = new Date(date + 'T00:00:00'); return Math.max(0, Math.min(100, (((t - base) / 60000 - S) / span) * 100)); };
  const byRoom = {}; g.events.forEach(e => (byRoom[e.room_id] = byRoom[e.room_id] || []).push(e));
  const hours = []; for (let m = Math.ceil(S / 60) * 60; m < E; m += 60) hours.push(m);
  const used = g.rooms.filter(r => byRoom[r.id]).length;
  const nowPct = date === fmt.ymd(new Date()) ? ((new Date().getHours() * 60 + new Date().getMinutes() - S) / span) * 100 : -1;
  const d0 = new Date(date + 'T00:00:00');
  view.innerHTML = App.head('Tabulasi penggunaan ruang', `${HARI[d0.getDay()]}, ${fmt.date(date)} · ${used} dari ${g.rooms.length} ruang terpakai`,
    `<a class="btn" href="#/laporan?kind=harian&date=${date}">${I('report')} Laporan harian</a>`) + `
    <div class="filters"><button class="btn sm" data-shift="-1" aria-label="Hari sebelumnya">‹</button><input type="date" data-f="date" value="${date}" style="width:auto"><button class="btn sm" data-shift="1" aria-label="Hari berikutnya">›</button>
      ${await unitFilter(q.unit_id)}<select data-f="building_id"><option value="">Semua gedung</option>${UI.options(blds.map(b => ({ value: b.id, label: b.name })), q.building_id)}</select>
      <select data-f="category_id"><option value="">Semua kategori</option>${UI.options(cats.filter(c => c.bookable).map(c => ({ value: c.id, label: c.name })), q.category_id)}</select></div>
    <div class="tl"><div class="tl-row head"><div class="tl-name"><b>Ruang</b></div><div class="tl-track">${hours.map(m => `<span class="tl-hour" style="left:${((m - S) / span) * 100}%">${pad(m / 60)}.00</span>`).join('')}</div></div>
    ${g.rooms.map(r => `<div class="tl-row"><div class="tl-name"><b class="mono">${esc(r.code)}</b> <small>${esc(r.building_code)} · ${r.capacity}</small><br><small class="muted">${esc(r.owner_unit || '')}</small></div>
      <div class="tl-track" data-room="${r.id}">${hours.map(m => `<span class="tl-hour" style="left:${((m - S) / span) * 100}%"></span>`).join('')}${nowPct >= 0 && nowPct <= 100 ? `<span class="tl-now" style="left:${nowPct}%"></span>` : ''}
      ${(byRoom[r.id] || []).map(e => `<div class="tl-ev ${e.event_type}" data-ev='${esc(JSON.stringify({ ...e, room_code: r.code }))}' style="left:${pos(e.start_at)}%;width:${Math.max(0.6, pos(e.end_at) - pos(e.start_at))}%" title="${esc(`${fmt.time(e.start_at)}–${fmt.time(e.end_at)} ${e.title} (${e.unit_name || ''})`)}">${esc(e.title)}</div>`).join('')}</div></div>`).join('') || '<div class="empty">Tidak ada ruang pada filter ini.</div>'}</div>
    <div class="fp-legend" style="margin-top:10px"><span><i class="dot" style="background:var(--blue)"></i>Kuliah</span><span><i class="dot" style="background:var(--amber)"></i>Rapat/seminar</span><span><i class="dot" style="background:var(--brand)"></i>Lainnya</span><span><i class="dot" style="background:var(--red)"></i>Waktu sekarang</span></div>`;
  bindFilters(view, '#/tabulasi', { ...q, date });
  $$('[data-shift]', view).forEach(b => (b.onclick = () => { const d = new Date(date + 'T00:00:00'); d.setDate(d.getDate() + Number(b.dataset.shift)); setQ('#/tabulasi', { ...q, date: fmt.ymd(d) }); }));
  view.onclick = e => {
    const ev = e.target.closest('[data-ev]'); if (ev) return Pages.eventModal(JSON.parse(ev.dataset.ev));
    const tr = e.target.closest('.tl-track[data-room]');
    if (tr) location.hash = `#/jadwal?room=${tr.dataset.room}&week=${date}`;
  };
});

// ---------------- Jadwal ruang (pekan) ----------------
const startOfWeek = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); const k = (x.getDay() + 6) % 7; x.setDate(x.getDate() - k); return x; };
route(/^#\/jadwal$/, async (view, _, q) => {
  const opts = await Ref.roomOpts();
  const roomId = Number(q.room) || (opts[0] && opts[0].value);
  if (!roomId) { view.innerHTML = App.head('Jadwal ruang') + '<div class="empty">Belum ada ruang.</div>'; return; }
  const room = await API.get('/rooms/' + roomId);
  const ws = startOfWeek(q.week ? new Date(q.week + 'T00:00:00') : new Date()), we = new Date(ws); we.setDate(we.getDate() + 7);
  const settings = await API.get('/settings'); const op = settings.operational || { start: '07:00', end: '21:00', days: [1, 2, 3, 4, 5, 6] };
  const h1 = Number(op.start.split(':')[0]), h2 = Math.ceil(Number(op.end.split(':')[0]) + Number(op.end.split(':')[1]) / 60);
  const days = [0, 1, 2, 3, 4, 5, 6].filter(i => op.days.includes(i + 1) || i === 6 && false);
  const evs = await API.get('/events', { room_id: roomId, from: ws.toISOString(), to: we.toISOString() });
  const HR = 44;
  view.innerHTML = App.head(`Jadwal ${room.code}`, `${esc(room.name)} · ${esc(room.building_name)} · kapasitas ${room.capacity} · pengelola ${esc(room.owner_unit || '–')}`,
    room.can_manage ? `<button class="btn primary" id="newEv">${I('plus')} Buat kegiatan</button>` : `<button class="btn primary" id="newBk">${I('swap')} Ajukan peminjaman</button>`) + `
    <div class="filters"><select id="roomSel" style="min-width:260px">${UI.options(opts, roomId)}</select>
      <button class="btn sm" data-wk="-7" aria-label="Pekan sebelumnya">‹</button><b>${fmt.date(ws)} – ${fmt.date(new Date(we - 86400000))}</b><button class="btn sm" data-wk="7" aria-label="Pekan berikutnya">›</button><button class="btn sm" data-wk="0">Pekan ini</button>
      ${room.status !== 'aktif' ? badge(room.status) : ''}</div>
    <div class="week" style="grid-template-columns:54px repeat(${days.length},1fr)">
      <div><div class="week-head">&nbsp;</div>${Array.from({ length: h2 - h1 }, (_, i) => `<div class="week-hr" style="font-size:11px;color:var(--faint);padding:2px 4px;text-align:right">${pad(h1 + i)}.00</div>`).join('')}</div>
      ${days.map(i => { const d = new Date(ws); d.setDate(d.getDate() + i); const ymd = fmt.ymd(d);
        const list = evs.filter(e => fmt.ymd(new Date(e.start_at)) === ymd);
        return `<div class="week-col"><div class="week-head ${ymd === fmt.ymd(new Date()) ? 'today' : ''}">${HARI[d.getDay()]}<br><small>${d.getDate()} ${BULAN[d.getMonth()]}</small></div>
          <div class="week-body">${Array.from({ length: h2 - h1 }, (_, k) => `<div class="week-hr click" data-slot="${ymd}T${pad(h1 + k)}:00"></div>`).join('')}
          ${list.map(e => { const s = new Date(e.start_at), en = new Date(e.end_at); const top = ((s.getHours() - h1) * 60 + s.getMinutes()) / 60 * HR, ht = Math.max(18, (en - s) / 3600000 * HR - 2);
            return `<div class="week-ev ${e.event_type} ${e.change_note ? 'moved' : ''}" data-evi="${e.id}" style="top:${top}px;height:${ht}px" title="${esc(e.change_note || '')}"><b>${fmt.time(s)}</b> ${esc(e.title)}${e.session_no ? ` <span class="ev-no">P${e.session_no}</span>` : ''}${e.change_note ? ' <span class="ev-mv" aria-label="dipindah">⇄</span>' : ''}<br><small>${esc(e.unit_name || '')}</small></div>`; }).join('')}</div></div>`; }).join('')}
    </div><p class="muted" style="margin-top:8px;font-size:13px">Klik slot kosong untuk ${room.can_manage ? 'membuat kegiatan' : 'mengajukan peminjaman'}.</p>`;
  $('#roomSel').onchange = e => setQ('#/jadwal', { room: e.target.value, week: q.week });
  $$('[data-wk]', view).forEach(b => (b.onclick = () => { const d = b.dataset.wk === '0' ? new Date() : new Date(ws.getTime() + Number(b.dataset.wk) * 86400000); setQ('#/jadwal', { room: roomId, week: fmt.ymd(d) }); }));
  const open = (start) => { const s = new Date(start), e = new Date(s.getTime() + 2 * 3600000); room.can_manage ? Pages.eventForm({ room_id: roomId, start_at: s, end_at: e }) : Pages.bookingForm({ room_id: roomId, start_at: s, end_at: e }, room); };
  const nb = $('#newEv') || $('#newBk'); nb.onclick = () => { const s = new Date(); s.setMinutes(0, 0, 0); s.setHours(s.getHours() + 1); open(s); };
  view.addEventListener('click', e => {
    const ev = e.target.closest('[data-evi]'); if (ev) return Pages.eventModal(evs.find(x => x.id === Number(ev.dataset.evi)), room.can_manage);
    const sl = e.target.closest('[data-slot]'); if (sl) open(sl.dataset.slot);
  });
});

// ---------- Detail kegiatan ----------
const EV_TYPE = t => (EVENT_TYPES.find(x => x[0] === t) || [, t])[1];
Pages.eventModal = (e, canManage) => {
  const sess = e.session_no ? `Pertemuan ke-${e.session_no}${e.series_total ? ` dari ${e.series_total}` : ''}` : e.series_id ? 'Berulang mingguan' : '';
  const m = UI.modal({ title: e.title, body: `<dl class="kv"><dt>Ruang</dt><dd>${esc(e.room_code || '')} ${esc(e.room_name || '')}${e.orig_room_code ? ` <span class="badge warn">semula ${esc(e.orig_room_code)}</span>` : ''}</dd>
    <dt>Waktu</dt><dd>${fmt.dt(e.start_at)} – ${fmt.time(e.end_at)}${e.orig_start_at ? ` <span class="badge warn">semula ${fmt.dt(e.orig_start_at)}</span>` : ''}</dd>
    ${sess ? `<dt>Pola</dt><dd>${sess}</dd>` : ''}<dt>Jenis</dt><dd>${esc(EV_TYPE(e.event_type))}</dd><dt>Penyelenggara</dt><dd>${esc(e.unit_name || '–')}</dd>
    ${e.lecturer_name ? `<dt>Dosen</dt><dd>${esc(e.lecturer_name)}</dd>` : ''}${e.participants ? `<dt>Peserta</dt><dd>${e.participants}</dd>` : ''}${e.description ? `<dt>Keterangan</dt><dd>${esc(e.description)}</dd>` : ''}</dl>
    ${e.change_note ? `<p class="ev-note">${I('swap')} ${esc(e.change_note)}</p>` : ''}
    ${e.series_id ? '<button class="btn sm" id="evSeries" style="margin-top:12px">Lihat semua pertemuan</button>' : ''}`,
  actions: canManage ? [
    { label: 'Batalkan…', kind: 'danger', onClick: async () => {
      const series = e.series_id && await UI.confirm('Batalkan <b>pertemuan ini saja</b>? Pilih <b>Seri berikutnya</b> untuk membatalkan pertemuan ini dan semua sesudahnya.', { ok: 'Pertemuan ini saja', danger: true, alt: 'Seri berikutnya' });
      if (e.series_id) { if (series === false) return false; await API.del(`/events/${e.id}${series === 'alt' ? '?scope=series' : ''}`); }
      else { if (!(await UI.confirm('Batalkan kegiatan ini?', { danger: true }))) return false; await API.del('/events/' + e.id); }
      UI.toast('Kegiatan dibatalkan'); App.render(); } },
    { label: 'Ubah detail', onClick: () => { setTimeout(() => Pages.eventForm(e), 0); } },
    { label: 'Pindah / jadwal ulang', kind: 'primary', onClick: () => { setTimeout(() => Pages.moveForm(e), 0); } }] : [{ label: 'Tutup' }] });
  const sb = $('#evSeries', m.el); if (sb) sb.onclick = () => Pages.seriesModal(e);
  return m;
};
Pages.seriesModal = async e => {
  const rows = await API.get('/events', { series_id: e.series_id });
  UI.modal({ title: `Semua pertemuan · ${e.title}`, wide: true, body: UI.table({ rows, columns: [
    { label: 'Ke', num: true, render: x => x.session_no || '–' }, { label: 'Tanggal', render: x => `${HARI[new Date(x.start_at).getDay()]}, ${fmt.date(x.start_at)}` },
    { label: 'Jam', render: x => `${fmt.time(x.start_at)}–${fmt.time(x.end_at)}` }, { label: 'Ruang', render: x => `<b class="mono">${esc(x.room_code)}</b>${x.orig_room_code ? ` <small class="muted">semula ${esc(x.orig_room_code)}</small>` : ''}` },
    { label: 'Catatan', render: x => (x.id === e.id ? '<span class="badge info">dipilih</span> ' : '') + esc(x.change_note || '') }] }), actions: [{ label: 'Tutup' }] });
};

// ---------- Buat kegiatan (sekali / sejumlah pertemuan / sampai tanggal) ----------
Pages.eventForm = async (v) => {
  const people = await Ref.opts('people', p => p.name + (p.id_number ? ` (${p.id_number})` : ''));
  const edit = !!v.id;
  const common = [{ name: 'title', label: 'Nama kegiatan', required: true, full: true }, { name: 'event_type', label: 'Jenis', type: 'select', empty: false, options: EVENT_TYPES.map(([a, b]) => ({ value: a, label: b })) },
    { name: 'participants', label: 'Jumlah peserta', type: 'number', min: 0 }];
  if (edit) {   // detail saja; ruang & waktu lewat "Pindah / jadwal ulang"
    const fields = [...common, { name: 'lecturer_id', label: 'Dosen (untuk kuliah)', type: 'select', options: people }, { name: 'attendance', label: 'Realisasi peserta', type: 'number', min: 0 }, { name: 'description', label: 'Keterangan', type: 'textarea' }];
    return UI.formModal({ title: 'Ubah detail kegiatan', fields, values: v, extra: '<p class="muted" style="margin-top:10px;font-size:13px">Untuk mengubah ruang atau waktu, gunakan <b>Pindah / jadwal ulang</b>.</p>',
      onSubmit: async x => { await API.put('/events/' + v.id, x); UI.toast('Kegiatan disimpan'); App.render(); } });
  }
  const per = ((await Ref.get('periods').catch(() => [])) || []).find(p => p.is_active);
  const fields = [...common, { name: 'start_at', label: 'Mulai (pertemuan pertama)', type: 'datetime', required: true }, { name: 'end_at', label: 'Selesai', type: 'datetime', required: true },
    { name: 'lecturer_id', label: 'Dosen (untuk kuliah)', type: 'select', options: people },
    { name: 'pattern', label: 'Pengulangan', type: 'select', empty: false, options: [{ value: 'once', label: 'Sekali saja' }, { value: 'sessions', label: 'Tiap pekan, sejumlah pertemuan' }, { value: 'until', label: 'Tiap pekan, sampai tanggal' }] },
    { name: 'sessions', label: 'Jumlah pertemuan', type: 'number', min: 1, default: 16, help: 'Tanggal yang dilewati tidak dihitung, jadi jumlah pertemuan tetap.' },
    { name: 'repeat_until', label: 'Sampai tanggal', type: 'date', help: per ? `Akhir periode aktif: ${fmt.date(per.end_date)}` : '' },
    { name: 'skip_dates', label: 'Tanggal yang dilewati (libur, UTS, UAS)', full: true, placeholder: 'mis. 25/12/2026, 1/1/2027, 2027-01-12', help: 'Pisahkan dengan koma. Pada tanggal ini tidak ada pertemuan.' },
    { name: 'description', label: 'Keterangan', type: 'textarea' }];
  const values = { event_type: v.event_type || 'kuliah', pattern: v.repeat_until ? 'until' : 'once', repeat_until: v.repeat_until || (per && per.end_date), ...v };
  const m = UI.formModal({ title: 'Buat kegiatan', fields, values, submit: 'Periksa jadwal', onSubmit: async x => {
    const body = { room_id: v.room_id, start_at: x.start_at, end_at: x.end_at, participants: x.participants, skip_dates: x.pattern === 'once' ? '' : x.skip_dates,
      sessions: x.pattern === 'sessions' ? x.sessions : null, repeat_until: x.pattern === 'until' ? x.repeat_until : null };
    if (x.pattern === 'sessions' && !(x.sessions >= 1)) throw new Error('Isi jumlah pertemuan');
    if (x.pattern === 'until' && !x.repeat_until) throw new Error('Isi tanggal akhir pengulangan');
    const plan = await API.post('/events/plan', body);
    const base = { title: x.title, event_type: x.event_type, participants: x.participants, lecturer_id: x.lecturer_id, description: x.description };
    if (plan.items.length === 1 && plan.items[0].status === 'ok' && !plan.capacity_warning) { await Pages.applyPlan(plan, base, {}); return; }
    setTimeout(() => Pages.planner(plan, base), 0);
  } });
  // tampilkan isian sesuai pola pengulangan
  const sync = () => { const pat = $('[name=pattern]', m.el).value;
    const show = (n, on) => { const f = $(`[name=${n}]`, m.el).closest('.field'); f.style.display = on ? '' : 'none'; };
    show('sessions', pat === 'sessions'); show('repeat_until', pat === 'until'); show('skip_dates', pat !== 'once'); };
  $('[name=pattern]', m.el).addEventListener('change', sync); sync();
  return m;
};

// ---------- Pindah ruang / jadwal ulang ----------
Pages.moveForm = async e => {
  const rooms = await Ref.roomOpts(!App.isSA());
  const fields = [
    ...(e.series_id ? [{ name: 'scope', label: 'Berlaku untuk', type: 'select', empty: false, full: true, options: [
      { value: 'one', label: `Pertemuan ini saja${e.session_no ? ` (ke-${e.session_no})` : ''} — mis. ada acara insidentil` }, { value: 'following', label: 'Pertemuan ini dan seterusnya' }] }] : []),
    { name: 'room_id', label: 'Ruang', type: 'select', empty: false, full: true, options: rooms },
    { name: 'start_at', label: 'Mulai', type: 'datetime', required: true }, { name: 'end_at', label: 'Selesai', type: 'datetime', required: true },
    { name: 'note', label: 'Alasan perubahan', full: true, placeholder: 'mis. ruang dipakai Seminar Nasional', help: 'Ditampilkan di jadwal dan dikirim ke unit penyelenggara.' }];
  const m = UI.formModal({ title: `Pindah / jadwal ulang · ${e.title}`, wide: true, fields, values: { scope: 'one', ...e },
    extra: `<div style="margin-top:12px"><button class="btn sm" id="mvFree" type="button">${I('search')} Tampilkan ruang kosong pada waktu ini</button><div id="mvList" style="margin-top:8px"></div></div>`,
    submit: 'Periksa perubahan', onSubmit: async x => {
      const plan = await API.post(`/events/${e.id}/plan-move`, { scope: x.scope || 'one', room_id: x.room_id, start_at: x.start_at, end_at: x.end_at });
      plan.note = x.note;
      if (plan.items.length === 1 && plan.items[0].status === 'ok') { await Pages.applyPlan(plan, null, { note: x.note }); return; }
      setTimeout(() => Pages.planner(plan, null), 0);
    } });
  $('#mvFree', m.el).onclick = async () => {
    let x; try { x = UI.read(m.body, fields.filter(f => f.name !== 'note')); } catch (er) { return UI.err(er); }
    const list = (await API.get('/availability', { start_at: x.start_at, end_at: x.end_at, capacity: e.participants || 0 })).filter(r => r.mine);
    $('#mvList', m.el).innerHTML = list.length ? `<div class="rd-chips" style="padding:0">${list.slice(0, 12).map(r => `<button type="button" class="rd-chip" data-pickroom="${r.id}">${esc(r.code)} · ${r.capacity} org</button>`).join('')}</div>`
      : '<p class="muted">Tidak ada ruang kosong yang Anda kelola pada waktu ini.</p>';
  };
  $('#mvList', m.el).addEventListener('click', ev => { const b = ev.target.closest('[data-pickroom]'); if (b) { $('[name=room_id]', m.el).value = b.dataset.pickroom; UI.toast('Ruang dipilih: ' + b.textContent); } });
};

// ---------- Periksa rencana: tindakan untuk tiap pertemuan bentrok ----------
Pages.planner = (plan, base) => {
  const create = plan.mode === 'create', S = plan.summary;
  const roomLbl = r => `${r.code} · ${r.name} (${r.capacity} org)`;
  const optsFor = (it, i) => {
    const o = [];
    (it.alternatives || []).forEach(a => o.push([`alt:${a.id}`, `Pakai ruang ${roomLbl(a)}`]));
    const cf = it.conflicts || [];
    if (cf.length === 1) cf[0].bump_targets.forEach(t => o.push([`bump:${t.id}`, `Utamakan ini — pindahkan “${cf[0].title}” ke ${t.code}`]));
    else if (cf.length > 1 && cf.every(c => c.bump_targets.length)) o.push(['bumpall', `Utamakan ini — pindahkan ${cf.length} kegiatan (${cf.map(c => `${c.title} → ${c.bump_targets[0].code}`).join('; ')})`]);
    o.push(['skip', create ? 'Lewati pertemuan ini' : 'Biarkan di jadwal semula']);
    return o.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('');
  };
  const rows = plan.items.map((it, i) => {
    const d = new Date(it.start_at);
    const when = `${HARI[d.getDay()]}, ${fmt.date(it.start_at)}`, jam = `${fmt.time(it.start_at)}–${fmt.time(it.end_at)}`;
    const roomCode = it.room_id === plan.room.id ? plan.room.code : (it.alternatives || [])[0] ? plan.room.code : '';
    if (it.holiday) return `<tr class="pl-hol"><td class="num">–</td><td>${when}</td><td>${jam}</td><td></td><td><span class="badge">Dilewati (libur)</span></td></tr>`;
    const status = it.status === 'ok' ? `<span class="badge ok">Siap</span>${it.past ? ' <span class="badge warn">sudah lewat</span>' : ''}`
      : `<div class="pl-cf">Bentrok: ${it.conflicts.map(c => `<b>${esc(c.title)}</b>${c.unit_name ? ` <small>(${esc(c.unit_name)})</small>` : ''} ${fmt.time(c.start_at)}–${fmt.time(c.end_at)}`).join(', ')}</div>
         <select data-act="${i}">${optsFor(it, i)}</select>`;
    return `<tr class="${it.status === 'conflict' ? 'pl-bad' : ''}"><td class="num">${it.no || '–'}</td><td>${when}</td><td>${jam}</td><td class="mono">${esc(roomCode || plan.room.code)}</td><td>${status}</td></tr>`;
  }).join('');
  const multi = S.conflict > 1;
  const m = UI.modal({ title: create ? `Periksa jadwal · ${base.title}` : `Periksa perubahan · ${plan.event.title}`, wide: true, body: `
    <div class="pl-sum">${create ? `<b>${S.total}</b> pertemuan` : `<b>${S.total}</b> pertemuan diubah`} · <span class="badge ok">${S.ok} siap</span>
      ${S.conflict ? `<span class="badge bad">${S.conflict} bentrok</span>` : ''}${S.holiday ? `<span class="badge">${S.holiday} tanggal dilewati</span>` : ''} · ruang <b>${esc(plan.room.code)}</b> ${esc(plan.room.name)}</div>
    ${plan.capacity_warning ? `<div class="form-error" style="margin:8px 0">${esc(plan.capacity_warning)}</div>` : ''}
    ${S.conflict ? `<p class="muted" style="font-size:13px;margin:6px 0">Pilih tindakan untuk tiap pertemuan yang bentrok: pakai ruang lain, <b>utamakan kegiatan ini</b> (kegiatan yang bentrok dipindah ke ruang kosong lain dan unitnya diberi notifikasi), atau lewati.</p>` : ''}
    ${multi ? `<label class="field" style="max-width:420px"><span>Terapkan ke semua bentrok</span><select id="plAll"><option value="">— pilih satu per satu —</option><option value="alt">Pakai ruang alternatif pertama</option><option value="bump">Utamakan kegiatan ini</option><option value="skip">${create ? 'Lewati semua' : 'Biarkan semua'}</option></select></label>` : ''}
    <div class="pl-wrap"><table class="table pl"><thead><tr><th class="num">Ke</th><th>Tanggal</th><th>Jam</th><th>Ruang</th><th>Status / tindakan</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${S.conflict || !create ? `<label class="field" style="margin-top:12px"><span>${create ? 'Catatan untuk kegiatan yang dipindah' : 'Alasan perubahan'}</span><input id="plNote" value="${esc(plan.note || '')}" placeholder="mis. ruang dipakai Seminar Nasional"></label>` : ''}
    <p class="muted" id="plCount" style="margin-top:8px;font-size:13px"></p>`,
  actions: [{ label: 'Kembali' }, { label: 'Simpan', kind: 'primary', onClick: async () => {
    const choice = {}; $$('[data-act]', m.el).forEach(s => (choice[s.dataset.act] = s.value));
    await Pages.applyPlan(plan, base, { choice, note: ($('#plNote', m.el) || {}).value });
  } }] });
  const count = () => {
    const skipped = $$('[data-act]', m.el).filter(s => s.value === 'skip').length, bumped = $$('[data-act]', m.el).filter(s => s.value.startsWith('bump')).length;
    $('#plCount', m.el).textContent = create
      ? `${S.total - skipped} pertemuan akan disimpan${skipped ? ` (${skipped} dilewati)` : ''}${bumped ? `; ${bumped} kegiatan lain dipindah ruang` : ''}.`
      : `${S.total - skipped} pertemuan akan diubah${skipped ? `, ${skipped} tetap di jadwal semula` : ''}${bumped ? `; ${bumped} kegiatan lain dipindah ruang` : ''}.`;
  };
  m.el.addEventListener('change', ev => {
    if (ev.target.id === 'plAll' && ev.target.value) $$('[data-act]', m.el).forEach(s => {
      const want = ev.target.value, opt = [...s.options].find(o => want === 'alt' ? o.value.startsWith('alt:') : want === 'bump' ? o.value.startsWith('bump') : o.value === 'skip');
      if (opt) s.value = opt.value;
    });
    count();
  });
  count();
};
// Kirim rencana yang sudah diputuskan
Pages.applyPlan = async (plan, base, { choice = {}, note } = {}) => {
  const items = [], bumps = [];
  plan.items.forEach((it, i) => {
    if (it.holiday) return;
    let room = it.room_id;
    if (it.status === 'conflict') {
      const c = choice[i] || 'skip';
      if (c === 'skip') return;
      if (c.startsWith('alt:')) room = Number(c.slice(4));
      else if (c.startsWith('bump:')) bumps.push({ event_id: it.conflicts[0].id, to_room_id: Number(c.slice(5)) });
      else if (c === 'bumpall') it.conflicts.forEach(x => bumps.push({ event_id: x.id, to_room_id: x.bump_targets[0].id }));
    }
    items.push(plan.mode === 'create' ? { start_at: it.start_at, end_at: it.end_at, room_id: room } : { event_id: it.event_id, start_at: it.start_at, end_at: it.end_at, room_id: room });
  });
  if (!items.length) throw new Error('Tidak ada pertemuan yang disimpan');
  if (plan.mode === 'create' && items.length > 1) items.forEach((x, k) => (x.no = k + 1));   // nomor pertemuan berurutan
  const r = await API.post('/events/apply', { mode: plan.mode, base, items, bumps, note });
  UI.toast(plan.mode === 'create' ? `${r.created} pertemuan tersimpan${r.moved ? `, ${r.moved} kegiatan lain dipindah ruang` : ''}` : `${r.updated} pertemuan diperbarui${r.moved ? `, ${r.moved} kegiatan lain dipindah ruang` : ''}`);
  $$('.modal-bg').forEach(x => x.remove());
  App.render();
};
Pages.bookingForm = (v, room) => UI.formModal({
  title: `Ajukan peminjaman ${room ? room.code : ''}`, values: { event_type: 'rapat', ...v },
  extra: room ? `<p class="muted" style="margin-top:12px">Permintaan dikirim ke <b>${esc(room.owner_unit || 'Super Admin')}</b> untuk disetujui. Anda mendapat notifikasi atas keputusannya.</p>` : '',
  fields: [{ name: 'title', label: 'Nama kegiatan', required: true, full: true }, { name: 'event_type', label: 'Jenis', type: 'select', empty: false, options: EVENT_TYPES.map(([a, b]) => ({ value: a, label: b })) },
    { name: 'participants', label: 'Jumlah peserta', type: 'number', min: 1 }, { name: 'start_at', label: 'Mulai', type: 'datetime', required: true }, { name: 'end_at', label: 'Selesai', type: 'datetime', required: true },
    { name: 'repeat_until', label: 'Ulangi tiap pekan sampai', type: 'date', help: 'Mis. perkuliahan satu semester' }, { name: 'purpose', label: 'Keperluan / keterangan', type: 'textarea' }],
  onSubmit: async x => { const b = await API.post('/bookings', { ...x, room_id: v.room_id }); UI.toast(`Permintaan ${b.code} terkirim`); location.hash = '#/peminjaman?tab=outgoing'; },
});

// ---------------- Cari ruang kosong ----------------
route(/^#\/cari-ruang$/, async (view, _, q) => {
  const [cats, blds] = await Promise.all([Ref.get('categories'), Ref.get('buildings')]);
  const now = new Date(); now.setMinutes(0, 0, 0); now.setHours(now.getHours() + 1);
  const v = { start_at: q.start_at || now.toISOString(), end_at: q.end_at || new Date(now.getTime() + 2 * 3600000).toISOString(), capacity: q.capacity, category_id: q.category_id, building_id: q.building_id, repeat_until: q.repeat_until };
  const fields = [{ name: 'start_at', label: 'Mulai', type: 'datetime', required: true }, { name: 'end_at', label: 'Selesai', type: 'datetime', required: true }, { name: 'capacity', label: 'Minimal kapasitas', type: 'number', min: 0 },
    { name: 'category_id', label: 'Kategori', type: 'select', empty: 'Semua kategori', options: cats.filter(c => c.bookable).map(c => ({ value: c.id, label: c.name })) },
    { name: 'building_id', label: 'Gedung', type: 'select', empty: 'Semua gedung', options: blds.map(b => ({ value: b.id, label: b.name })) }, { name: 'repeat_until', label: 'Berulang tiap pekan sampai', type: 'date' }];
  view.innerHTML = App.head('Cari ruang kosong', 'Temukan ruang yang bebas di seluruh unit. Ruang unit lain dapat dipinjam dengan persetujuan unit pengelolanya.') +
    `<div class="panel panel-body" style="margin-bottom:18px">${UI.form(fields, v)}<div class="btn-row" style="margin-top:14px"><button class="btn primary" id="go">${I('search')} Cari</button></div></div><div id="res"></div>`;
  const run = async () => {
    let x; try { x = UI.read(view, fields); } catch (e) { return UI.err(e); }
    const rows = await API.get('/availability', x).catch(UI.err); if (!rows) return;
    $('#res').innerHTML = `<div class="panel"><div class="panel-head"><h3>${rows.length} ruang tersedia</h3><span class="muted">${fmt.dt(x.start_at)} – ${fmt.time(x.end_at)}${x.repeat_until ? ', tiap pekan s.d. ' + fmt.date(x.repeat_until) : ''}</span></div>
      ${UI.table({ rows, empty: 'Tidak ada ruang kosong yang memenuhi kriteria.', columns: [{ label: 'Ruang', render: r => `<b class="mono">${esc(r.code)}</b> ${esc(r.name)}` }, { label: 'Gedung', render: r => `${esc(r.building_name)} · ${esc(r.floor_name || '')}` },
        { label: 'Kategori', render: r => `<i class="dot" style="background:${r.color}"></i>${esc(r.category_name)}` }, { label: 'Kapasitas', num: true, render: r => r.capacity }, { label: 'Pengelola', render: r => esc(r.owner_unit || '–') + (r.mine ? ' <span class="badge ok">unit Anda</span>' : '') },
        { label: '', render: r => `<button class="btn sm ${r.mine ? 'primary' : ''}" data-pick="${r.id}">${r.mine ? 'Buat kegiatan' : 'Ajukan pinjam'}</button>` }] })}</div>`;
    $('#res').onclick = e => { const b = e.target.closest('[data-pick]'); if (!b) return; const r = rows.find(z => z.id === Number(b.dataset.pick));
      const base = { room_id: r.id, start_at: x.start_at, end_at: x.end_at, repeat_until: x.repeat_until, participants: x.capacity };
      r.mine && App.canWrite() ? Pages.eventForm(base) : Pages.bookingForm(base, r); };
  };
  $('#go').onclick = run; if (q.start_at) run();
});

// ---------------- Peminjaman ----------------
route(/^#\/peminjaman$/, async (view, _, q) => {
  const tab = q.tab || 'incoming';
  view.innerHTML = App.head('Peminjaman ruang antar unit', 'Permintaan untuk ruang yang dikelola unit Anda perlu persetujuan sebelum menjadi jadwal.', `<a class="btn primary" href="#/cari-ruang">${I('search')} Cari & pinjam ruang</a>`) +
    `<div class="tabs" id="tabs"></div><div class="filters"><select data-f="status"><option value="">Semua status</option>${UI.options(['pending', 'approved', 'rejected', 'cancelled'].map(s => ({ value: s, label: STATUS[s][0] })), q.status)}</select></div><div class="panel" id="list"></div>`;
  UI.tabs($('#tabs'), [['incoming', App.isSA() ? 'Semua permintaan masuk' : 'Masuk ke unit saya'], ['outgoing', 'Diajukan unit saya'], ...(App.isSA() || App.me.role === 'pimpinan' ? [] : [['all', 'Semua terkait unit saya']])], tab, t => setQ('#/peminjaman', { ...q, tab: t }));
  bindFilters(view, '#/peminjaman', q);
  const rows = await API.get('/bookings', { box: tab, status: q.status });
  $('#list').innerHTML = UI.table({ rows, empty: tab === 'incoming' ? 'Tidak ada permintaan masuk.' : 'Belum ada pengajuan.', columns: [
    { label: 'No.', render: b => `<span class="mono">${esc(b.code)}</span>` }, { label: 'Kegiatan', render: b => `<b>${esc(b.title)}</b><br><small>${esc(b.purpose || '')}</small>` },
    { label: 'Ruang', render: b => `${esc(b.room_code)}<br><small>${esc(b.building_name)}</small>` },
    { label: 'Waktu', render: b => `${fmt.dt(b.start_at)}–${fmt.time(b.end_at)}${b.repeat_until ? `<br><small>tiap pekan s.d. ${fmt.date(b.repeat_until)}</small>` : ''}` },
    { label: tab === 'incoming' ? 'Peminjam' : 'Pengelola', render: b => esc(tab === 'incoming' ? `${b.requester_unit || ''} (${b.requester_name || ''})` : b.owner_unit || 'Super Admin') },
    { label: 'Status', render: b => badge(b.status) + (b.decision_note ? `<br><small>${esc(b.decision_note)}</small>` : '') },
    { label: '', render: b => `<div class="btn-row" style="justify-content:flex-end">${b.status === 'pending' && (App.isSA() || b.owner_unit_id === App.me.unit_id) ? `<button class="btn sm primary" data-ok="${b.id}">Setujui</button><button class="btn sm danger" data-no="${b.id}">Tolak</button>` : ''}
      ${['pending', 'approved'].includes(b.status) && (b.requester_unit_id === App.me.unit_id || App.isSA()) ? `<button class="btn sm" data-cancel="${b.id}">Batalkan</button>` : ''}</div>` }] });
  $('#list').onclick = async e => {
    const ok = e.target.closest('[data-ok]'), no = e.target.closest('[data-no]'), c = e.target.closest('[data-cancel]');
    if (ok) UI.formModal({ title: 'Setujui peminjaman', submit: 'Setujui', fields: [{ name: 'note', label: 'Catatan untuk peminjam', type: 'textarea' }], onSubmit: async v => { const r = await API.post(`/bookings/${ok.dataset.ok}/approve`, v); UI.toast(`Disetujui. ${r.created.length} jadwal dibuat${r.skipped.length ? `, ${r.skipped.length} dilewati karena bentrok` : ''}`); App.refreshBadge(); App.render(); } });
    if (no) UI.formModal({ title: 'Tolak peminjaman', submit: 'Tolak', fields: [{ name: 'note', label: 'Alasan penolakan', type: 'textarea', required: true }], onSubmit: async v => { await API.post(`/bookings/${no.dataset.no}/reject`, v); App.refreshBadge(); App.render(); } });
    if (c && await UI.confirm('Batalkan peminjaman ini? Jadwal yang akan datang ikut dibatalkan.', { danger: true })) { await API.post(`/bookings/${c.dataset.cancel}/cancel`).catch(UI.err); App.render(); }
  };
});

// ---------------- Kerusakan ruang ----------------
Pages.damageForm = async (v = {}) => {
  const rooms = await Ref.roomOpts(!App.isSA());
  UI.formModal({ title: v.id ? 'Perbarui catatan kerusakan' : 'Catat kerusakan ruang', values: { severity: 'sedang', ...v },
    fields: [...(v.id ? [] : [{ name: 'room_id', label: 'Ruang', type: 'select', required: true, options: rooms, full: true }]), { name: 'title', label: 'Kerusakan', required: true, full: true, placeholder: 'mis. AC tidak dingin, plafon bocor' },
      { name: 'severity', label: 'Tingkat', type: 'select', empty: false, options: [['ringan', 'Ringan'], ['sedang', 'Sedang'], ['berat', 'Berat']].map(([a, b]) => ({ value: a, label: b })) },
      ...(v.id ? [{ name: 'status', label: 'Status', type: 'select', empty: false, options: ['dilaporkan', 'diproses', 'selesai', 'ditolak'].map(s => ({ value: s, label: STATUS[s][0] })) }, { name: 'actual_cost', label: 'Biaya perbaikan (Rp)', type: 'money' }] : [{ name: 'set_room_status', label: 'Tandai ruang sedang perbaikan', type: 'checkbox' }]),
      { name: 'estimated_cost', label: 'Perkiraan biaya (Rp)', type: 'money' }, { name: 'description', label: 'Uraian', type: 'textarea' }, ...(v.id ? [{ name: 'resolution', label: 'Tindak lanjut / hasil', type: 'textarea' }] : [])],
    onSubmit: async x => { v.id ? await API.put('/damages/' + v.id, x) : await API.post('/damages', x); UI.toast('Catatan kerusakan disimpan'); if (location.hash.startsWith('#/kerusakan')) App.render(); } });
};
route(/^#\/kerusakan$/, async (view, _, q) => {
  const rows = await API.get('/damages', { status: q.status, room_id: q.room_id, open: q.status ? '' : q.all ? '' : '1' });
  view.innerHTML = App.head('Catatan kerusakan ruang', 'Dari laporan internal, kondisi aset rusak, dan masukan publik.', App.canWrite() ? `<button class="btn primary" id="add">${I('plus')} Catat kerusakan</button>` : '') + `
    <div class="filters"><select data-f="status"><option value="">${q.all ? 'Semua status' : 'Masih terbuka'}</option>${UI.options(['dilaporkan', 'diproses', 'selesai', 'ditolak'].map(s => ({ value: s, label: STATUS[s][0] })), q.status)}</select>
      <label class="check"><input type="checkbox" id="all" ${q.all ? 'checked' : ''}> Tampilkan yang sudah selesai</label></div>
    <div class="panel">${UI.table({ rows, empty: 'Tidak ada kerusakan terbuka.', rowAttr: d => `class="click" data-d="${d.id}"`, columns: [{ label: 'Dilaporkan', render: d => fmt.date(d.reported_at) },
      { label: 'Ruang', render: d => `<b class="mono">${esc(d.room_code)}</b><br><small>${esc(d.building_name)}</small>` }, { label: 'Kerusakan', render: d => `<b>${esc(d.title)}</b>${d.asset_tag ? `<br><small class="mono">${esc(d.asset_tag)}</small>` : ''}${d.ticket ? `<br><small>dari tiket ${esc(d.ticket)}</small>` : ''}` },
      { label: 'Tingkat', render: d => badge(d.severity) }, { label: 'Status', render: d => badge(d.status) }, { label: 'Biaya', num: true, render: d => d.actual_cost ? fmt.rp(d.actual_cost) : d.estimated_cost ? `<small>±${fmt.rp(d.estimated_cost)}</small>` : '–' },
      { label: 'Unit', render: d => esc(d.unit_name || '–') }] })}</div>`;
  bindFilters(view, '#/kerusakan', q);
  $('#all').onchange = e => setQ('#/kerusakan', { ...q, all: e.target.checked ? 1 : '' });
  const add = $('#add'); if (add) add.onclick = () => Pages.damageForm(q.room_id ? { room_id: q.room_id } : {});
  view.onclick = e => { const tr = e.target.closest('[data-d]'); if (tr && App.canWrite()) Pages.damageForm(rows.find(d => d.id === Number(tr.dataset.d))); };
});

// ---------------- Masukan publik ----------------
route(/^#\/masukan$/, async (view, _, q) => {
  const rows = await API.get('/feedback', q);
  const KIND = { saran: ['Saran', 'info'], keluhan: ['Keluhan', 'warn'], kerusakan: ['Kerusakan', 'bad'], apresiasi: ['Apresiasi', 'ok'] };
  view.innerHTML = App.head('Masukan & saran ruangan', 'Masukan dari mahasiswa dan pengguna umum melalui portal publik atau QR di pintu ruang.', `<a class="btn" href="${API.base}/portal.html" target="_blank">${I('ext')} Buka portal</a>`) + `
    <div class="filters"><select data-f="status"><option value="">Semua status</option>${UI.options(['baru', 'diproses', 'selesai', 'ditolak'].map(s => ({ value: s, label: STATUS[s][0] })), q.status)}</select>
      <select data-f="kind"><option value="">Semua jenis</option>${UI.options(Object.entries(KIND).map(([k, v]) => ({ value: k, label: v[0] })), q.kind)}</select>
      <input type="date" data-f="from" value="${esc(q.from || '')}" style="width:auto" aria-label="Dari tanggal"><input type="date" data-f="to" value="${esc(q.to || '')}" style="width:auto" aria-label="Sampai tanggal"></div>
    <div class="panel">${UI.table({ rows, empty: 'Belum ada masukan.', rowAttr: f => `class="click" data-fb="${f.id}"`, columns: [{ label: 'Tiket', render: f => `<span class="mono">${esc(f.ticket)}</span><br><small>${fmt.rel(f.created_at)}</small>` },
      { label: 'Ruang', render: f => `<b class="mono">${esc(f.room_code)}</b><br><small>${esc(f.building_name)}</small>` }, { label: 'Jenis', render: f => badge(f.kind, KIND) + (f.rating ? `<br><small>${'★'.repeat(f.rating)}${'☆'.repeat(5 - f.rating)}</small>` : '') },
      { label: 'Isi', render: f => `<div style="max-width:52ch">${esc(f.message.length > 180 ? f.message.slice(0, 180) + '…' : f.message)}</div>${f.photo_file_id ? '<small>📎 foto</small>' : ''}` },
      { label: 'Pengirim', render: f => esc(f.reporter_name || 'Anonim') + (f.reporter_nim ? `<br><small>${esc(f.reporter_nim)}</small>` : '') }, { label: 'Status', render: f => badge(f.status) }] })}</div>`;
  bindFilters(view, '#/masukan', q);
  view.onclick = e => {
    const tr = e.target.closest('[data-fb]'); if (!tr) return;
    const f = rows.find(x => x.id === Number(tr.dataset.fb));
    const m = UI.formModal({ title: `Masukan ${f.ticket}`, wide: true, values: f,
      fields: [{ html: `<dl class="kv"><dt>Ruang</dt><dd>${esc(f.room_code)} — ${esc(f.room_name)} (${esc(f.building_name)})</dd><dt>Jenis</dt><dd>${badge(f.kind, KIND)} ${f.rating ? `· nilai ${f.rating}/5` : ''}</dd>
          <dt>Pengirim</dt><dd>${esc(f.reporter_name || 'Anonim')} ${esc(f.reporter_nim || '')} ${esc(f.reporter_email || '')}</dd><dt>Dikirim</dt><dd>${fmt.dt(f.created_at)}</dd></dl>
          <p style="margin-top:12px;white-space:pre-wrap;background:var(--sunk);padding:12px;border-radius:6px">${esc(f.message)}</p>${f.photo_file_id ? `<img src="${API.file(f.photo_file_id)}" alt="Foto lampiran" style="max-width:100%;max-height:320px;border-radius:6px">` : ''}
          ${f.damage_id ? '<p class="badge info">Sudah dicatat sebagai kerusakan</p>' : App.canWrite() ? '<p><button class="btn sm" id="toDmg">' + I('wrench') + ' Jadikan catatan kerusakan</button></p>' : ''}` },
        { name: 'status', label: 'Status', type: 'select', empty: false, options: ['baru', 'diproses', 'selesai', 'ditolak'].map(s => ({ value: s, label: STATUS[s][0] })) },
        { name: 'response', label: 'Tanggapan (terlihat oleh pengirim lewat nomor tiket)', type: 'textarea' }],
      submit: 'Simpan tanggapan', onSubmit: async v => { await API.put('/feedback/' + f.id, v); App.render(); } });
    const td = $('#toDmg', m.el); if (td) td.onclick = () => UI.formModal({ title: 'Jadikan catatan kerusakan', values: { title: f.message.slice(0, 80), severity: 'sedang' },
      fields: [{ name: 'title', label: 'Judul kerusakan', required: true, full: true }, { name: 'severity', label: 'Tingkat', type: 'select', empty: false, options: [['ringan', 'Ringan'], ['sedang', 'Sedang'], ['berat', 'Berat']].map(([a, b]) => ({ value: a, label: b })) }],
      onSubmit: async v => { await API.post(`/feedback/${f.id}/damage`, v); m.close(); UI.toast('Dicatat sebagai kerusakan'); App.render(); } });
  };
});

Pages.roomAssets = async (m, r) => {
  const box = $('#roomAssets', m.el); if (!box) return;
  const load = async () => (await API.get('/assets', { room_id: r.id, limit: 1000 })).rows;
  const draw = async () => {
    let rows; try { rows = await load(); } catch (e) { box.innerHTML = `<div class="form-error">${esc(e.message)}</div>`; return; }
    const val = rows.reduce((t, a) => t + Number(a.price || 0), 0), bad = rows.filter(a => ['rusak', 'rusak_parah'].includes(a.condition)).length;
    box.innerHTML = `<div class="panel-head" style="padding:0 0 8px"><h3>Aset tetap di ruangan ini</h3><div class="actions">
        ${r.can_manage ? '<button class="btn sm" id="raNew">Daftarkan aset baru</button><button class="btn sm" id="raAdd">Tambah dari daftar aset</button>' : ''}<a class="btn sm" href="#/aset?room_id=${r.id}">Daftar lengkap</a><button class="btn sm primary" id="raKir">${I('print')} Cetak KIR</button></div></div>
      <p class="muted" style="margin-bottom:8px">${rows.length} aset · nilai perolehan ${fmt.rp(val)}${bad ? ` · <span class="badge bad">${bad} rusak</span>` : ''}</p>
      ${UI.table({ rows, empty: 'Belum ada aset tetap yang ditempatkan di ruangan ini.', columns: [
        { label: 'Kode / NUP', render: a => `<a href="#/aset/${a.id}" class="mono">${esc(a.tag)}</a>` },
        { label: 'Nama barang', render: a => `<a href="#" data-info="${a.id}"><b>${esc(a.name)}</b></a>${a.brand || a.model ? `<br><small>${esc([a.brand, a.model].filter(Boolean).join(' '))}</small>` : ''}` },
        { label: 'Perolehan', render: a => a.acquisition_date ? String(a.acquisition_date).slice(0, 4) : '–' }, { label: 'Nilai', num: true, render: a => fmt.rp(a.price) },
        { label: 'Kondisi', render: a => r.can_manage ? `<select data-cond="${a.id}" style="width:auto;min-width:120px">${UI.options(roomCondOpts, a.condition)}</select>` : badge(a.condition) },
        ...(r.can_manage ? [{ label: '', render: a => `<span class="btn-row" style="flex-wrap:nowrap"><button class="btn sm" data-edit="${a.id}">Ubah</button><button class="btn sm" data-move="${a.id}">Pindah</button><button class="btn sm danger" data-del="${a.id}">Hapus</button></span>` }] : [])] })}`;
    $$('[data-info]', box).forEach(b => b.onclick = ev => { ev.preventDefault(); Pages.assetInfo(Number(b.dataset.info), draw); });
    $$('[data-edit]', box).forEach(b => b.onclick = async () => { const a = rows.find(x => x.id === Number(b.dataset.edit));
      UI.formModal({ title: `Ubah data ${a.tag}`, wide: true, fields: await assetFields(true), values: a, onSubmit: async v => { await API.put('/assets/' + a.id, v); UI.toast('Data aset diperbarui'); draw(); } }); });
    $$('[data-move]', box).forEach(b => b.onclick = async () => { const a = rows.find(x => x.id === Number(b.dataset.move)), rooms = await Ref.get('rooms');
      UI.formModal({ title: `Pindahkan ${a.name} (${a.tag})`, submit: 'Pindahkan', fields: [{ name: 'to_room_id', label: 'Ruang tujuan', type: 'select', required: true, options: rooms.filter(x => x.id !== r.id).map(x => ({ value: x.id, label: `${x.code} — ${x.name}` })) }, { name: 'reason', label: 'Alasan', full: true }],
        onSubmit: async v => { await API.post('/mutations', { asset_ids: [a.id], to_room_id: Number(v.to_room_id), reason: v.reason || null }); UI.toast('Aset dipindahkan (mutasi tercatat)'); draw(); } }); });
    $$('[data-del]', box).forEach(b => b.onclick = () => Pages.disposeForm([Number(b.dataset.del)]));
    $$('[data-cond]', box).forEach(sel => { const a = rows.find(x => x.id === Number(sel.dataset.cond));
      sel.onchange = () => UI.formModal({ title: `Kondisi ${a.name} (${a.tag})`, values: { condition: sel.value }, submit: 'Simpan kondisi',
        fields: [{ name: 'condition', label: 'Kondisi', type: 'select', empty: false, options: roomCondOpts }, { name: 'note', label: 'Catatan (opsional)', type: 'textarea' },
          { name: 'report_damage', label: 'Catat juga sebagai kerusakan ruang (bila rusak)', type: 'checkbox' }],
        onSubmit: async v => { await API.post(`/assets/${a.id}/condition`, v); UI.toast('Kondisi diperbarui'); draw(); }, onClose: () => draw() }); });
    const nw = $('#raNew', box); if (nw) nw.onclick = async () => UI.formModal({ title: `Daftarkan aset baru di ${r.code}`, wide: true, fields: await assetFields(false), values: { quantity: 1, condition: 'baru', acquisition_method: 'pembelian', room_id: r.id },
      onSubmit: async v => { const x = await API.post('/assets', { ...v, room_id: r.id }); UI.toast(`${x.ids.length} aset terdaftar di ${r.code}`); draw(); } });
    const add = $('#raAdd', box); if (add) add.onclick = () => Pages.roomAssetPicker(r, draw);
    $('#raKir', box).onclick = () => Pages.roomKir(r, rows);
  };
  await draw();
};
const roomCondOpts = Object.entries(COND).map(([k, v]) => ({ value: k, label: v[0] }));
// Pilih aset yang sudah dimiliki (unit pengelola) untuk ditempatkan ke ruangan ini
Pages.roomAssetPicker = async (r, done) => {
  const all = (await API.get('/assets', { limit: 5000 })).rows.filter(a => a.room_id !== r.id);
  const sel = new Set();
  const m = UI.modal({ title: `Tambah aset ke ${r.code} (${r.name})`, wide: true,
    body: `<p class="help">Pilih aset yang sudah tercatat untuk dipindahkan/ditempatkan ke ruangan ini (mutasi internal).</p>
      <div class="filters" style="margin:10px 0"><input type="search" id="pq" placeholder="Cari nama, kode/NUP, merek, ruang asal…">
        <label class="check" style="margin-left:auto"><input type="checkbox" id="pfree"> Hanya yang belum punya ruang</label></div>
      <div class="table-wrap" style="max-height:360px;overflow:auto"><table class="t"><thead><tr><th style="width:36px"></th><th>Kode / NUP</th><th>Nama barang</th><th>Ruang asal</th><th>Kondisi</th></tr></thead>
        <tbody id="pbody"></tbody></table></div><div class="muted" id="pcnt" style="margin-top:6px;font-size:13px"></div>`,
    actions: [{ label: 'Batal' }, { label: 'Tempatkan ke ruang ini', kind: 'primary', onClick: async () => {
      if (!sel.size) throw new Error('Pilih setidaknya satu aset');
      await API.post('/mutations', { asset_ids: [...sel], to_room_id: r.id, reason: 'Penempatan ke ' + r.code });
      UI.toast(`${sel.size} aset ditempatkan di ${r.code}`); done();
    } }] });
  const draw = () => {
    const q = $('#pq', m.el).value.trim().toLowerCase(), free = $('#pfree', m.el).checked;
    const list = all.filter(a => (!free || !a.room_id) && (!q || [a.tag, a.name, a.brand, a.model, a.room_code].some(x => String(x || '').toLowerCase().includes(q)))).slice(0, 300);
    $('#pbody', m.el).innerHTML = list.map(a => `<tr><td><input type="checkbox" data-a="${a.id}" ${sel.has(a.id) ? 'checked' : ''}></td><td class="mono">${esc(a.tag)}</td><td>${esc(a.name)}${a.brand ? `<br><small>${esc(a.brand)}</small>` : ''}</td>
      <td>${a.room_code ? esc(a.room_code) : '<span class="muted">Belum ada ruang</span>'}</td><td>${badge(a.condition)}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Tidak ada aset yang cocok.</td></tr>';
    $('#pcnt', m.el).textContent = `${list.length} ditampilkan · ${sel.size} dipilih`;
  };
  m.el.addEventListener('change', e => { const c = e.target.closest('[data-a]'); if (c) { c.checked ? sel.add(Number(c.dataset.a)) : sel.delete(Number(c.dataset.a)); draw(); } else if (e.target.id === 'pfree') draw(); });
  $('#pq', m.el).oninput = draw; draw();
};
// Kartu Inventaris Ruangan (format cetak A4 landscape)
Pages.roomKir = (r, rows) => {
  const kb = c => ['baru', 'baik'].includes(c) ? 'B' : c === 'rusak_parah' ? 'RB' : 'KB';
  const org = App.me.org || {}, tot = rows.reduce((t, a) => t + Number(a.price || 0), 0), n = { B: 0, KB: 0, RB: 0 };
  rows.forEach(a => n[kb(a.condition)]++);
  const w = window.open('', '_blank'); if (!w) return UI.err(new Error('Izinkan jendela pop-up untuk mencetak KIR'));
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>KIR ${esc(r.code)}</title><style>
    @page{size:A4 landscape;margin:12mm} body{font-family:Arial,sans-serif;font-size:11px;color:#000} h1{font-size:15px;text-align:center;margin:0 0 2px} .sub{text-align:center;margin:0 0 10px}
    table{border-collapse:collapse;width:100%} th,td{border:1px solid #000;padding:3px 5px;vertical-align:top} th{background:#eee;text-align:center} td.c{text-align:center} td.n{text-align:right;white-space:nowrap}
    .meta td{border:0;padding:1px 4px} .sign{display:flex;justify-content:space-between;margin-top:22px;page-break-inside:avoid} .sign div{width:40%;text-align:center} .sign .sp{height:60px}</style></head><body>
    <h1>KARTU INVENTARIS RUANGAN (KIR)</h1><p class="sub">${esc(org.name || '')}${r.owner_unit ? ' · ' + esc(r.owner_unit) : ''}</p>
    <table class="meta" style="width:auto"><tr><td>Gedung</td><td>: ${esc(r.building_name)}</td><td style="padding-left:40px">Kode ruang</td><td>: ${esc(r.code)}</td></tr>
      <tr><td>Lantai</td><td>: ${esc(r.floor_name || 'Lantai ' + r.floor_level)}</td><td style="padding-left:40px">Nama ruang</td><td>: ${esc(r.name)}</td></tr>
      <tr><td>Unit pengelola</td><td>: ${esc(r.owner_unit || '–')}</td><td style="padding-left:40px">Tanggal cetak</td><td>: ${fmt.date(new Date())}</td></tr></table>
    <table style="margin-top:8px"><thead><tr><th rowspan="2">No</th><th rowspan="2">Nama barang</th><th rowspan="2">Merk / model</th><th rowspan="2">No. seri</th><th rowspan="2">Kode barang / NUP</th><th rowspan="2">Tahun perolehan</th><th rowspan="2">Jumlah</th><th rowspan="2">Harga perolehan (Rp)</th><th colspan="3">Keadaan barang</th><th rowspan="2">Keterangan</th></tr><tr><th>B</th><th>KB</th><th>RB</th></tr></thead><tbody>
    ${rows.map((a, i) => { const k = kb(a.condition); return `<tr><td class="c">${i + 1}</td><td>${esc(a.name)}</td><td>${esc([a.brand, a.model].filter(Boolean).join(' '))}</td><td>${esc(a.serial_number || '')}</td><td>${esc(a.tag)}</td><td class="c">${a.acquisition_date ? String(a.acquisition_date).slice(0, 4) : ''}</td><td class="c">1</td><td class="n">${fmt.num(a.price)}</td>
      <td class="c">${k === 'B' ? '✓' : ''}</td><td class="c">${k === 'KB' ? '✓' : ''}</td><td class="c">${k === 'RB' ? '✓' : ''}</td><td>${esc(a.notes || '')}</td></tr>`; }).join('') || '<tr><td colspan="12" class="c">Belum ada aset di ruangan ini</td></tr>'}
    <tr><th colspan="6" style="text-align:right">Jumlah</th><th>${rows.length}</th><th class="n">${fmt.num(tot)}</th><th>${n.B}</th><th>${n.KB}</th><th>${n.RB}</th><th></th></tr></tbody></table>
    <p style="margin-top:6px">Keterangan: B = Baik (baru/baik), KB = Kurang baik (rusak/dalam perbaikan), RB = Rusak berat.</p>
    <div class="sign"><div>Mengetahui,<br>${esc(r.owner_unit ? 'Pimpinan ' + r.owner_unit : 'Pimpinan unit')}<div class="sp"></div><b><u>${esc(r.owner_head_name || '………………………')}</u></b>${r.owner_head_nip ? '<br>NIP/NIDN ' + esc(r.owner_head_nip) : ''}</div>
      <div>Bogor, ……………………………<br>Penanggung jawab ruangan<div class="sp"></div><b>(……………………………)</b></div></div>
    <script>setTimeout(()=>print(),500)<\/script></body></html>`);
  w.document.close();
};

// Detail aset dari daftar aset ruang: posisi & kondisi sekarang, QR label, riwayat mutasi dan perbaikan
Pages.assetInfo = async (id, onChange) => {
  let a; try { a = await API.get('/assets/' + id); } catch (e) { return UI.err(e); }
  const rm = a.history.filter(h => ['registrasi', 'mutasi'].includes(h.action)), cd = a.history.filter(h => h.action === 'kondisi');
  const scan = `${location.origin}${API.base || ''}/a.html?t=${encodeURIComponent(a.tag)}`;
  const m = UI.modal({ title: `${a.name}`, wide: true, body: `
    <div class="asset-head"><div><div class="asset-tag">${esc(a.tag)}</div>
      <p class="muted">${a.code_path.map(c => esc(c.name)).join(' › ')}</p>
      <div class="btn-row" style="margin:8px 0">${badge(a.condition, COND)} ${badge(a.status)} <span class="muted">NUP ${a.nup}</span></div>
      <dl class="kv"><dt>Posisi saat ini</dt><dd><b>${a.room_code ? `${esc(a.room_code)} — ${esc(a.room_name)}` : '–'}</b>${a.building_name ? `<br><small>${esc(a.building_name)}</small>` : ''}</dd>
        <dt>Pemegang</dt><dd>${esc(a.holder_name || '–')}</dd><dt>Merek / tipe</dt><dd>${esc([a.brand, a.model].filter(Boolean).join(' / ') || '–')}</dd>
        <dt>Perolehan</dt><dd>${fmt.date(a.acquisition_date)} · ${fmt.rp(a.price)}</dd><dt>Nilai buku</dt><dd>${fmt.rp(a.book_value)}</dd></dl></div>
      <div style="text-align:center"><img class="qr" src="${API.url('/assets/' + a.id + '/qr.svg')}" alt="QR ${esc(a.tag)}"><br><small class="muted">Pindai dengan kamera/pemindai QR biasa untuk melihat posisi &amp; kondisi terkini</small></div></div>
    <h4 style="margin:16px 0 6px">Riwayat mutasi / penempatan</h4>
    ${UI.table({ rows: rm, empty: 'Belum ada mutasi.', columns: [{ label: 'Tanggal', render: h => fmt.dt(h.created_at) }, { label: 'Kegiatan', render: h => HIST[h.action] || h.action }, { label: 'Dari', render: h => esc(h.from_room || '–') }, { label: 'Ke', render: h => esc(h.to_room || '–') }, { label: 'Oleh', render: h => esc(h.user_name || 'sistem') }, { label: 'Catatan', render: h => esc(h.note || '') }] })}
    <h4 style="margin:16px 0 6px">Riwayat perbaikan</h4>
    ${UI.table({ rows: a.maintenance, empty: 'Belum pernah diperbaiki.', columns: [{ label: 'Mulai', render: x => fmt.date(x.start_date) }, { label: 'Uraian', key: 'description' }, { label: 'Penyedia', key: 'vendor' }, { label: 'Biaya', num: true, render: x => fmt.rp(x.cost) }, { label: 'Status', render: x => badge(x.status) }] })}
    <h4 style="margin:16px 0 6px">Riwayat kondisi</h4>
    ${UI.table({ rows: cd, empty: 'Belum ada perubahan kondisi.', columns: [{ label: 'Tanggal', render: h => fmt.dt(h.created_at) }, { label: 'Perubahan', render: h => `${esc((COND[h.from_condition] || ['–'])[0])} → ${esc((COND[h.to_condition] || ['–'])[0])}` }, { label: 'Catatan', render: h => esc(h.note || '') }] })}
    <div class="btn-row" style="margin-top:14px"><a class="btn sm" href="#/aset/${a.id}" id="aiFull">Kartu lengkap</a>${a.can_manage ? `<button class="btn sm" id="aiMnt">${I('wrench')} Catat perbaikan</button>` : ''}<button class="btn sm" id="aiLbl">${I('qr')} Cetak label QR</button><a class="btn sm" href="${esc(scan)}" target="_blank" rel="noopener">Buka halaman pindai</a></div>`, onClose: () => onChange && onChange() });
  $('#aiFull', m.el).onclick = () => m.close();
  $('#aiLbl', m.el).onclick = () => { sessionStorage.setItem('sp_labels', JSON.stringify([a.id])); m.close(); location.hash = '#/label'; };
  const mn = $('#aiMnt', m.el); if (mn) mn.onclick = () => { m.close(); location.hash = '#/aset/' + a.id; };
};

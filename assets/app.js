/* Soedirman Intelligence: router, views and book reader. Plain JS, no build step. */
{
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NF = new Intl.NumberFormat('id-ID');
  const nf = (v) => (v == null || v === '' ? '—' : NF.format(v));
  const n2 = (v) => (v == null ? '—' : new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v));
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const dmy = (iso) => { const d = new Date(iso); return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`; };
  const SEKTOR = { B: 'Jawa', C: 'Sumatera', D: 'Bali dan Nusa Tenggara', E: 'Kalimantan', F: 'Sulawesi', G: 'Maluku' };
  const wcol = (g) => `var(--w${g})`;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view = $('#view');
  const tip = $('#tip');
  let CAT = null, PROV = new Map(), BOOK = new Map(), SEARCH = null;
  const DOS = new Map();
  const UI = { mapMode: 'operasi', sektor: 'all', q: '', qf: 'all', mode: null, zoom: 1 };

  // ---------------------------------------------------------------- clock and theme
  const clock = $('#clock');
  const p2 = (x) => String(x).padStart(2, '0');
  function tick() {
    const n = new Date();
    clock.innerHTML = `DTG ${p2(n.getUTCDate())}${p2(n.getUTCHours())}${p2(n.getUTCMinutes())}Z ${MON[n.getUTCMonth()].toUpperCase()} ${String(n.getUTCFullYear()).slice(2)}<br>${p2(n.getHours())}:${p2(n.getMinutes())}:${p2(n.getSeconds())} LOKAL`;
  }
  tick(); setInterval(tick, 1000);
  const themeBtn = $('#theme'), themeLbl = $('#themeLbl');
  const curTheme = () => document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  const showTheme = () => { themeLbl.textContent = curTheme() === 'light' ? 'SIANG' : 'MALAM'; };
  showTheme();
  themeBtn.addEventListener('click', () => {
    const t = curTheme() === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('si-theme', t); } catch (e) {}
    showTheme();
  });
  const setHdr = () => document.documentElement.style.setProperty('--hdr', $('#top').offsetHeight + 'px');
  const hdrObs = new ResizeObserver(setHdr); hdrObs.observe($('#top'));

  // ---------------------------------------------------------------- tooltip
  function showTip(ev, html) { tip.innerHTML = html; tip.style.opacity = '1'; const w = tip.offsetWidth, h = tip.offsetHeight; let x = ev.clientX + 16, y = ev.clientY + 14; if (x + w > innerWidth - 8) x = ev.clientX - w - 12; if (y + h > innerHeight - 8) y = ev.clientY - h - 12; tip.style.left = x + 'px'; tip.style.top = y + 'px'; }
  const hideTip = () => { tip.style.opacity = '0'; };

  // ---------------------------------------------------------------- data
  async function boot() {
    try {
      CAT = await (await fetch('data/catalog.json')).json();
    } catch (e) {
      view.innerHTML = '<section class="wrap"><h1 class="t">Data gagal dimuat</h1><p class="sub">Periksa koneksi lalu muat ulang halaman.</p></section>';
      return;
    }
    CAT.prov.forEach((p) => PROV.set(p.kode, p));
    CAT.books.forEach((b) => BOOK.set(b.slug, b));
    route();
  }
  async function dosir(pc) {
    if (!DOS.has(pc)) DOS.set(pc, fetch(`data/dosir/${pc}.json`).then((r) => r.json()));
    return DOS.get(pc);
  }
  async function loadSearch(onProgress) {
    if (SEARCH) return SEARCH;
    const r = await fetch('data/search.json');
    const reader = r.body && r.body.getReader ? r.body.getReader() : null;
    let text;
    if (reader) {
      const chunks = []; let got = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; onProgress && onProgress(got); }
      text = new TextDecoder().decode(await new Blob(chunks).arrayBuffer());
    } else text = await r.text();
    SEARCH = JSON.parse(text).map(([slug, p, h, t]) => ({ slug, p, h, t, n: norm(t) }));
    return SEARCH;
  }
  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  // ---------------------------------------------------------------- summary numbers from the catalog
  function totals() {
    const aktif = CAT.prov.filter((p) => p.status === 'Aktif');
    return {
      dokumen: CAT.books.length, halaman: CAT.books.reduce((a, b) => a + b.halaman, 0), provinsi: CAT.prov.length,
      ti: aktif.reduce((a, p) => a + p.tim_inti, 0), td: aktif.reduce((a, p) => a + p.tim_daerah, 0), cad: CAT.prov.length - aktif.length,
    };
  }

  // ---------------------------------------------------------------- tactical map
  const MODES = { operasi: ['OPERASI', null], miskin: ['KEMISKINAN', 'var(--red)'], tumbuh: ['PERTUMBUHAN', 'var(--g)'] };
  function mapSVG(sel, opts = {}) {
    const { w: W, h: H, shapes } = CAT.peta;
    const mode = opts.mode || 'operasi';
    const key = mode === 'miskin' ? 'miskin' : mode === 'tumbuh' ? 'tumbuh' : 'tim_inti';
    const vals = CAT.prov.map((p) => p[key]);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const op = (v) => 0.2 + 0.8 * ((v - lo) / (hi - lo || 1));
    const cols = 12, rows = Math.max(3, Math.round(cols * H / W)), gw = W / cols, gh = H / rows;
    const pad = 22;
    let s = `<svg viewBox="${-pad} ${-pad} ${W + pad * 2} ${H + pad * 2}" role="img" aria-label="Peta situasi Indonesia per provinsi">`;
    s += '<defs><pattern id="hz" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="var(--off)"/><line x1="0" y1="0" x2="0" y2="8" stroke="var(--dim)" stroke-width="1.5"/></pattern></defs>';
    for (let i = 1; i < cols; i++) s += `<line class="gl" x1="${i * gw}" x2="${i * gw}" y1="0" y2="${H}"/>`;
    for (let j = 1; j < rows; j++) s += `<line class="gl" y1="${j * gh}" y2="${j * gh}" x1="0" x2="${W}"/>`;
    for (let i = 0; i < cols; i++) s += `<text class="gt" x="${i * gw + gw / 2}" y="-6" text-anchor="middle">${'ABCDEFGHIJKL'[i]}</text>`;
    for (let j = 0; j < rows; j++) s += `<text class="gt" x="-8" y="${j * gh + gh / 2 + 4}" text-anchor="end">${j + 1}</text>`;
    const cx = W / 2, cy = H / 2, R = Math.hypot(W, H) / 2;
    [0.25, 0.5, 0.75, 1].forEach((k) => { s += `<circle class="ring" cx="${cx}" cy="${cy}" r="${R * k}"/>`; });
    // provinces
    shapes.forEach(([k, nm, d]) => {
      const p = PROV.get(k);
      const fill = !p ? 'url(#hz)' : mode === 'operasi' ? wcol(p.grup) : MODES[mode][1];
      const fo = !p ? 1 : mode === 'operasi' ? 0.38 + 0.5 * ((p.tim_inti - 1) / 8) : op(p[key]);
      s += `<path class="pv${!p ? ' off' : ''}${sel === k ? ' sel' : ''}" data-pc="${k}" d="${d}" style="fill:${fill};fill-opacity:${fo.toFixed(2)}${p && p.status !== 'Aktif' ? ';stroke-dasharray:5 4;stroke:var(--ink)' : ''}"/>`;
    });
    // radar sweep
    if (!opts.noSweep) {
      s += `<g transform="translate(${cx},${cy})" pointer-events="none"><g>`;
      for (let i = 0; i < 6; i++) {
        const a0 = -i * 7 * Math.PI / 180, a1 = -(i + 1) * 7 * Math.PI / 180;
        s += `<path d="M0,0L${R * Math.cos(a0)},${R * Math.sin(a0)}A${R},${R} 0 0 0 ${R * Math.cos(a1)},${R * Math.sin(a1)}Z" fill="var(--g)" fill-opacity="${(0.16 - i * 0.025).toFixed(3)}"/>`;
      }
      s += `<line x1="0" y1="0" x2="${R}" y2="0" stroke="var(--g)" stroke-opacity=".55" stroke-width="1.5"/>`;
      if (!reduce) s += '<animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="8s" repeatCount="indefinite"/>';
      s += '</g></g>';
    }
    // unit symbols (NATO-style frame with a cross) at each province
    shapes.forEach(([k, nm, d, x, y]) => {
      const p = PROV.get(k);
      if (!p) { s += `<text class="lb" x="${x}" y="${y + 4}" text-anchor="middle">NON-OPS</text>`; return; }
      const big = opts.small ? 0.8 : 1;
      const w = 24 * big, h = 15 * big;
      s += `<g class="u${sel === k ? ' sel' : ''}" data-pc="${k}" transform="translate(${x - w / 2},${y - h / 2})">`;
      if (sel === k && !reduce) s += `<circle class="blip" cx="${w / 2}" cy="${h / 2}" r="3"><animate attributeName="r" from="4" to="34" dur="2s" repeatCount="indefinite"/><animate attributeName="opacity" from="1" to="0" dur="2s" repeatCount="indefinite"/></circle>`;
      s += `<rect width="${w}" height="${h}" style="stroke:${wcol(p.grup)}"/><line x1="0" y1="0" x2="${w}" y2="${h}" style="stroke:${wcol(p.grup)}"/><line x1="${w}" y1="0" x2="0" y2="${h}" style="stroke:${wcol(p.grup)}"/>`;
      if (!opts.small || sel === k) s += `<text x="${w + 3}" y="${h - 2}" class="lbt">${esc(p.lampiran)}${opts.labels ? ' · ' + p.tim_inti : ''}</text>`;
      s += '</g>';
    });
    s += '</svg>';
    return s;
  }
  function wireMap(box, onPick) {
    box.addEventListener('mousemove', (ev) => {
      const t = ev.target.closest('[data-pc]');
      if (!t) return hideTip();
      const k = t.dataset.pc, p = PROV.get(k);
      const shp = CAT.peta.shapes.find((s) => s[0] === k);
      if (!p) return showTip(ev, `<b>${esc(shp ? shp[1].toUpperCase() : k)}</b>Di luar cakupan: tidak ada Tim Inti`);
      showTip(ev, `<b>${esc(p.lampiran)} · ${esc(p.nama.toUpperCase())}</b>Tim Inti ${p.tim_inti} · Tim Daerah ${p.tim_daerah}${p.status === 'Aktif' ? '' : ' (cadangan)'}<br>Miskin ${n2(p.miskin)}% · Tumbuh ${n2(p.tumbuh)}%<br>Gub. ${esc(p.gubernur)}<br>▸ klik untuk dosir`);
    });
    box.addEventListener('mouseleave', hideTip);
    box.addEventListener('click', (ev) => { const t = ev.target.closest('[data-pc]'); if (t && PROV.get(t.dataset.pc)) { hideTip(); onPick(t.dataset.pc); } });
  }
  const legendHTML = (mode) => {
    if (mode === 'operasi') return Object.entries(SEKTOR).map(([g, n]) => `<span><i style="background:${wcol(g)}"></i>${g} ${esc(n)}</span>`).join('') + '<span><i style="background:repeating-linear-gradient(45deg,var(--dim) 0 2px,transparent 2px 5px)"></i>non-operasi</span><span>☒ satuan = Tim Inti per provinsi; garis putus = cadangan</span>';
    const key = mode === 'miskin' ? 'miskin' : 'tumbuh';
    const v = CAT.prov.map((p) => p[key]);
    return `<span>${MODES[mode][0]} %</span><span>${n2(Math.min(...v))}</span><span><i style="width:90px;background:linear-gradient(90deg,color-mix(in srgb,${MODES[mode][1]} 20%,transparent),${MODES[mode][1]})"></i></span><span>${n2(Math.max(...v))}</span>`;
  };
  function mapPanel(id, sel, title, hint) {
    return `<div class="panel" id="${id}"><div class="ph"><span>▣ ${title}</span><span>${hint}</span></div>
      <div class="mapbar" role="group" aria-label="Lapisan peta">${Object.entries(MODES).map(([k, [l]]) => `<button type="button" class="seg${UI.mapMode === k ? ' on' : ''}" data-mm="${k}">${l}</button>`).join('')}</div>
      <div class="map" data-map>${mapSVG(sel, { mode: UI.mapMode })}</div><div class="legend" data-leg>${legendHTML(UI.mapMode)}</div></div>`;
  }
  function bindMapPanel(root, sel, onPick) {
    const box = $('[data-map]', root);
    wireMap(box, onPick);
    $$('[data-mm]', root).forEach((b) => b.addEventListener('click', () => {
      UI.mapMode = b.dataset.mm;
      $$('[data-mm]', root).forEach((x) => x.classList.toggle('on', x === b));
      box.innerHTML = mapSVG(sel, { mode: UI.mapMode });
      $('[data-leg]', root).innerHTML = legendHTML(UI.mapMode);
    }));
  }

  // ---------------------------------------------------------------- views
  const VIEWS = {};
  VIEWS.puskodal = () => {
    const T = totals();
    const start = new Date(2027, 0, 1), now = new Date();
    const days = Math.ceil((start - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
    const tm = days > 0 ? `T-${days}` : `H+${-days}`;
    const sek = Object.keys(SEKTOR).map((g) => {
      const ps = CAT.prov.filter((p) => p.grup === g), act = ps.filter((p) => p.status === 'Aktif');
      return { g, n: ps.length, ti: act.reduce((a, p) => a + p.tim_inti, 0), td: act.reduce((a, p) => a + p.tim_daerah, 0) };
    });
    const maxTi = Math.max(...sek.map((s) => s.ti));
    const core = CAT.books.filter((b) => b.grup === 'Inti' || b.grup === 'A');
    const log = CAT.books.slice().sort((a, b) => b.rilis.localeCompare(a.rilis)).slice(0, 9);
    view.innerHTML = `
    <section class="wrap hero">
      <div>
        <div class="eyebrow">// OPERASI SATGAS TPP · DESEMBER 2026 – APRIL 2027</div>
        <h1 class="t">Pusat komando pustaka</h1>
        <p class="brief">Semua doktrin, peta sektor, dan dosir wilayah untuk Tim Penatar Pemerintah ada di satu layar. Isinya sama dengan buku pembekalan v1.1: baca per menu, buka daerah dari peta, atau cari kata di seluruh halaman.</p>
        <div class="tminus"><b>${tm}</b><span>${days > 0 ? 'hari menuju pelaksanaan Januari 2027' : 'hari sejak pelaksanaan dimulai Januari 2027'}<br>Tahap Jawa 29 tim inti, 145 tim daerah, 174 titik (Buku 1, hlm 12)</span></div>
        <div class="kpis">
          <div class="kpi"><b>${nf(T.dokumen)}</b><span>DOKUMEN</span></div>
          <div class="kpi"><b>${nf(T.halaman)}</b><span>HALAMAN</span></div>
          <div class="kpi"><b>${nf(T.provinsi)}</b><span>PROVINSI</span></div>
          <div class="kpi a"><b>${nf(T.ti)}</b><span>TIM INTI AKTIF</span></div>
          <div class="kpi"><b>${nf(T.td)}</b><span>TIM DAERAH</span></div>
        </div>
        <div class="btns"><a class="btn amb" href="#mandala">▸ PETA MANDALA</a><a class="btn" href="#doktrin">▸ BACA DOKTRIN</a><a class="btn" href="#intel">▸ CARI INTEL</a></div>
      </div>
      ${mapPanel('peta-situasi', null, 'PETA SITUASI · 32 PROVINSI', 'klik satuan untuk dosir')}
    </section>
    <section class="wrap">
      <div class="eyebrow">// SUSUNAN TEMPUR</div><h2 class="t">Order of battle per sektor</h2>
      <p class="sub">Usulan sebaran tim di lampiran daerah, dijumlah per sektor. ${T.cad} provinsi berstatus cadangan dan tidak dihitung.</p>
      <div class="orbat">${sek.map((s) => `<a class="ob" href="#mandala-${s.g.toLowerCase()}"><div class="n">SEKTOR ${s.g} · ${s.n} PROVINSI</div><div class="r">${esc(SEKTOR[s.g])}</div>
        <div class="f">${s.ti} Tim Inti</div><div class="bar"><i style="width:${(100 * s.ti / maxTi).toFixed(1)}%;background:${wcol(s.g)}"></i></div><div class="f" style="color:var(--mut)">${s.td} Tim Daerah</div></a>`).join('')}</div>
    </section>
    <section class="wrap">
      <div class="eyebrow">// DOKTRIN</div><h2 class="t">Sembilan buku inti dan buku saku</h2>
      <p class="sub">Urutannya mengikuti lapis pemerintahan, dari mandat Satgas sampai TNI. Klik map untuk membaca.</p>
      <div class="folders">${core.map(folder).join('')}</div>
    </section>
    <section class="wrap grid2">
      <div class="panel"><div class="ph"><span>▤ SITREP · PEMBARUAN TERAKHIR</span><span>waktu unggah ke Drive</span></div>
        <ul class="log">${log.map((b) => `<li><time>${dmy(b.rilis)}</time><a href="#baca-${b.slug}">${esc(b.kode)} · ${esc(b.judul)} (${b.halaman} hlm)</a></li>`).join('')}</ul></div>
      <div class="panel"><div class="ph"><span>⧉ RANTAI KOMANDO</span><span>buku mana untuk lapis mana</span></div>
        <p>Pemerintahan, TNI, dan Polri berjalan sejajar dari pusat sampai desa. Lihat buku yang menjawab setiap lapis, dan celah yang belum ada bukunya.</p>
        <a class="btn" href="#komando">▸ BUKA RANTAI KOMANDO</a></div>
    </section>`;
    bindMapPanel($('#peta-situasi'), null, (pc) => { location.hash = 'mandala-' + pc; });
  };
  function folder(b) {
    const secs = b.toc.filter(([t]) => !/^(Ringkasan|Daftar isi|Catatan perubahan)$/.test(t)).slice(0, 4).map(([t]) => t).join(' · ');
    const fresh = (Date.now() - new Date(b.rilis)) < 3 * 864e5;
    return `<a class="fd" href="#baca-${b.slug}">${fresh ? '<span class="stamp">BARU</span>' : ''}<span class="k">${esc(b.kode.toUpperCase())}</span><span class="tt">${esc(b.judul)}</span><span class="note">${esc(secs)}</span><span class="m">${b.halaman} HLM · ${dmy(b.rilis).toUpperCase()}</span></a>`;
  }

  VIEWS.doktrin = () => {
    const core = CAT.books.filter((b) => b.grup === 'Inti' || b.grup === 'A');
    view.innerHTML = `<section class="wrap">
      <div class="eyebrow">// DOKTRIN · BUKU INTI</div><h1 class="t">Doktrin Satgas TPP</h1>
      <p class="sub">Buku 1 dan 2 adalah dasar misi. Buku 3 sampai 8 menaiki tangga pemerintahan dari RT sampai pusat, Buku 9 membahas TNI, dan Lampiran A adalah buku saku untuk satu titik.</p>
      <div class="grid3">${core.map((b) => `<div class="panel"><div class="ph"><span>${esc(b.kode.toUpperCase())}</span><span>${b.halaman} hlm · ${dmy(b.rilis)}</span></div>
        <h2 class="t" style="font-size:24px">${esc(b.judul)}</h2>
        <ol class="note" style="padding-left:20px;margin:8px 0 12px">${b.toc.filter(([t]) => !/^(Ringkasan|Daftar isi|Catatan perubahan)$/.test(t)).slice(0, 8).map(([t, h]) => `<li><a href="#baca-${b.slug}-h${h}" style="text-decoration:none">${esc(t)}</a> <span style="font-family:var(--hud);color:var(--dim)">h${h}</span></li>`).join('')}</ol>
        <div class="btns"><a class="btn amb" href="#baca-${b.slug}">▸ BACA</a><a class="btn" href="${esc(b.drive)}" target="_blank" rel="noopener">PDF ↗</a></div></div>`).join('')}</div></section>`;
  };

  VIEWS.mandala = (arg) => {
    if (arg && PROV.has(arg)) return VIEWS.dosir(arg);
    if (arg && SEKTOR[arg.toUpperCase()]) UI.sektor = arg.toUpperCase();
    const list = CAT.prov.filter((p) => UI.sektor === 'all' || p.grup === UI.sektor).sort((a, b) => a.lampiran.localeCompare(b.lampiran, 'id', { numeric: true }));
    view.innerHTML = `<section class="wrap">
      <div class="eyebrow">// MANDALA OPERASI · LAMPIRAN B–G</div><h1 class="t">Peta mandala</h1>
      <p class="sub">Setiap provinsi punya satu lampiran daerah. Klik satuan di peta atau kartu di bawah untuk membuka dosirnya: pimpinan, isu, kab/kota, politik, ekonomi, bahasa, dan risiko.</p>
      ${mapPanel('peta-mandala', null, 'PETA MANDALA', 'klik satuan untuk dosir')}
      <div class="tabs" style="margin-top:18px" role="group" aria-label="Pilih sektor"><button class="seg${UI.sektor === 'all' ? ' on' : ''}" data-sk="all">SEMUA</button>${Object.entries(SEKTOR).map(([g, n]) => `<button class="seg${UI.sektor === g ? ' on' : ''}" data-sk="${g}">${g} · ${esc(n.toUpperCase())}</button>`).join('')}</div>
      <div class="plist">${list.map((p) => `<a class="pc" href="#mandala-${p.kode}"><span class="st tag ${p.status === 'Aktif' ? 'ok' : 'warn'}">${p.status.toUpperCase()}</span><div class="k">LAMPIRAN ${esc(p.lampiran)} · SEKTOR ${p.grup}</div><div class="nm">${esc(p.nama)}</div>
        <div class="m">TIM ${p.tim_inti} INTI / ${p.tim_daerah} DAERAH<br>${p.kab_kota} KAB/KOTA · ${nf(p.kecamatan)} KEC<br>GUB. ${esc(p.gubernur.toUpperCase())}</div></a>`).join('')}</div></section>`;
    bindMapPanel($('#peta-mandala'), null, (pc) => { location.hash = 'mandala-' + pc; });
    $$('[data-sk]').forEach((b) => b.addEventListener('click', () => { UI.sektor = b.dataset.sk; VIEWS.mandala(); }));
  };

  VIEWS.dosir = async (pc) => {
    const p = PROV.get(pc);
    const book = CAT.books.find((b) => b.prov === pc);
    view.innerHTML = `<section class="wrap"><div class="boot"><div class="radar-boot"></div><p>MEMBUKA DOSIR ${esc(p.lampiran)}…</p></div></section>`;
    const D = await dosir(pc);
    const ac = (n) => CAT.acuan.find((a) => a.indikator === n);
    const ind = [['Kemiskinan, Mar 2026', 'miskin', ac('Kemiskinan'), false], ['Pengangguran, Agu 2026', 'pengangguran', ac('Pengangguran terbuka'), false], ['Pertumbuhan, Tw III 2026', 'tumbuh', ac('Pertumbuhan ekonomi'), true]];
    const dsum = D.dprd.reduce((a, x) => a + x[1], 0);
    const pmax = Math.max(...D.pdrb.map((x) => x[1]));
    const rowK = (k, i) => `<tr class="kk" data-i="${i}"><td>${esc(k.nama)}</td><td>${esc(k.kepala || '—')}</td><td class="n">${nf(k.penduduk)}</td><td class="n">${k.miskin == null ? '—' : n2(k.miskin)}</td><td class="n">${k.kec}</td><td class="n">${k.desa}</td><td class="n">${k.kel}</td></tr>`;
    view.innerHTML = `<section class="wrap">
      <div class="dhead"><div><div class="code">◆ DOSIR INTELIJEN · LAMPIRAN ${esc(p.lampiran)} · SEKTOR ${p.grup} ${esc(SEKTOR[p.grup].toUpperCase())}</div>
        <h1 class="t">${esc(p.nama)}</h1><p class="sub" style="margin:0">${esc(p.profil)}</p></div>
        <div class="btns"><span class="tag ${p.status === 'Aktif' ? 'ok' : 'warn'}" style="align-self:center">${p.status.toUpperCase()}</span>${book ? `<a class="btn amb" href="#baca-${book.slug}">▸ BACA LAMPIRAN</a><a class="btn" href="${esc(book.drive)}" target="_blank" rel="noopener">PDF ↗</a>` : ''}<a class="btn" href="#mandala">◂ PETA</a></div></div>
      <div class="stats">${[['TIM INTI', p.tim_inti], ['TIM DAERAH', p.tim_daerah], ['KAB/KOTA', p.kab_kota], ['KECAMATAN', p.kecamatan], ['DESA', p.desa], ['KELURAHAN', p.kelurahan]].map(([l, v], i) => `<div class="stat"><b${i === 0 ? ' style="color:var(--amb)"' : ''}>${nf(v)}</b><span>${l}</span></div>`).join('')}</div>
      <div class="grid2">
        <div class="panel"><div class="ph"><span>▤ KOMANDO DAERAH</span><span>per 11–15 Des 2026</span></div>
          <dl class="kv">${[['Gubernur', p.gubernur], ['Wakil', p.wakil], ['Masa jabatan', `${p.masa}, ${p.dasar}`], ['Ketua DPRD', p.ketua_dprd], ['Sekda', p.sekda], ['Kodam', p.kodam], ['Ibu kota', p.ibu_kota], ['Penduduk', p.penduduk], ['Masyarakat', p.suku], ['IPM', p.ipm]].map(([k, v]) => `<dt>${k}</dt><dd>${esc(v || '—')}</dd>`).join('')}</dl>
          <div class="sec">FORKOPIMDA</div>
          <div class="scroll"><table class="tb"><thead><tr><th>Jabatan</th><th>Nama</th><th>Sejak</th></tr></thead><tbody>${D.forkopimda.map((f) => `<tr><td>${esc(f.jabatan)}</td><td>${esc(f.nama)}${f.catatan ? `<br><span class="note">${esc(f.catatan)}</span>` : ''}</td><td style="font-family:var(--hud)">${esc(f.sejak)}</td></tr>`).join('')}</tbody></table></div></div>
        <div class="panel"><div class="ph"><span>◈ POSISI DI PETA</span><span>klik provinsi lain untuk pindah</span></div>
          <div class="map" data-map>${mapSVG(pc, { mode: 'operasi', small: true, noSweep: true })}</div>
          <div class="sec">INDIKATOR VS NASIONAL</div>
          <div class="ind">${ind.map(([l, k, a, up]) => { const max = Math.max(...CAT.prov.map((x) => x[k]), a ? a.nilai : 0) * 1.05; const better = up ? p[k] >= a.nilai : p[k] <= a.nilai;
            return `<div class="row"><span class="k">${l}</span><div><div class="trk"><i style="width:${(100 * p[k] / max).toFixed(1)}%;background:${up ? 'var(--g)' : 'var(--red)'}"></i>${a ? `<em style="left:${(100 * a.nilai / max).toFixed(1)}%"></em>` : ''}</div>
              <small>${n2(p[k])}% · nasional ${a ? n2(a.nilai) : '—'}% · <span class="${better ? 'ok' : 'bad'}">${better ? '▲ lebih baik' : '▼ lebih buruk'}</span></small></div></div>`; }).join('')}</div></div>
      </div>
      ${D.sorotan.length ? `<div class="sec">TIGA HAL YANG HARUS DIKETAHUI</div><div class="hl">${D.sorotan.map(([a, b]) => `<div><b>${esc(a)}</b><p>${esc(b)}</p></div>`).join('')}</div>` : ''}
      <div class="sec">ISU STRATEGIS · KARTU 4W</div>
      <div class="issues">${D.isu.map((i) => `<details class="issue"><summary><span class="tag">${esc(i.kode)} · ${esc(i.tag)}</span><b>${esc(i.judul)}</b></summary><p class="fakta">${esc(i.fakta)}</p>
        <div class="w4">${[['APA', i.apa], ['MENGAPA', i.mengapa], ['KE MANA', i.kemana], ['BAGAIMANA', i.bagaimana]].filter(([, v]) => v && v.length).map(([l, v]) => `<div><b>${l}</b><ul>${v.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div></details>`).join('')}</div>
      <div class="sec">KABUPATEN DAN KOTA · ${D.kab.length} WILAYAH · klik baris untuk kecamatan</div>
      <div class="tbwrap"><table class="tb" id="kabtb"><thead><tr><th data-s="nama">Kab/kota</th><th data-s="kepala">Bupati/wali kota</th><th data-s="penduduk">Penduduk</th><th data-s="miskin">Miskin %</th><th data-s="kec">Kec</th><th data-s="desa">Desa</th><th data-s="kel">Kel</th></tr></thead><tbody>${D.kab.map(rowK).join('')}</tbody></table></div>
      <p class="note">Penduduk: ${esc(D.pop_src || 'lihat sumber lampiran')}. Kepala daerah dan kemiskinan seperti tercetak di lampiran.</p>
      <div class="grid2" style="margin-top:8px">
        <div class="panel"><div class="ph"><span>▥ POLITIK · DPRD PROVINSI</span><span>${dsum} kursi</span></div>
          <div class="seats">${D.dprd.map(([n, k, c]) => `<i title="${esc(n)} ${k}" style="width:${(100 * k / dsum).toFixed(2)}%;background:${/^#[0-9a-f]{3,8}$/i.test(c) ? c : 'var(--dim)'}"></i>`).join('')}</div>
          <div class="bars">${D.dprd.map(([n, k, c]) => `<div class="r"><span>${esc(n)}</span><div><i style="width:${(100 * k / D.dprd[0][1]).toFixed(1)}%;background:${/^#[0-9a-f]{3,8}$/i.test(c) ? c : 'var(--dim)'}"></i></div><span>${k}</span></div>`).join('')}</div></div>
        <div class="panel"><div class="ph"><span>▥ EKONOMI</span><span>PDRB dan pertumbuhan</span></div>
          <div class="bars">${D.pdrb.map(([n, v]) => `<div class="r"><span>${esc(n)}</span><div><i style="width:${(100 * v / pmax).toFixed(1)}%;background:var(--amb)"></i></div><span>${n2(v)}%</span></div>`).join('')}</div>
          <p class="note">${esc(D.pdrb_cap)}</p>
          <svg class="spark" id="spark" role="img" aria-label="Pertumbuhan ekonomi per triwulan"></svg>
          <p class="note">${esc(D.tumbuh_cap)}</p></div>
      </div>
      ${D.potensi.length ? `<div class="sec">POTENSI LOKAL</div><div class="hl">${D.potensi.map(([a, b, c, d]) => `<div><b>${esc(a)}</b><p>${esc(c)} <span style="font-family:var(--hud)">${esc(b)}</span><br><span class="warn">${esc(d)}</span></p></div>`).join('')}</div>` : ''}
      <div class="grid2" style="margin-top:8px">
        <div class="panel"><div class="ph"><span>▤ MASYARAKAT DAN ADAT</span><span>etika masuk</span></div>
          ${D.adat ? `<p>${esc(D.adat)}</p>` : ''}<p class="note">${esc(D.sosial)}</p>
          <div class="sec">BAHASA</div><dl class="kv">${D.bahasa.map((b) => `<dt>${esc(b.bahasa)}</dt><dd>${esc(b.wilayah)}</dd>`).join('')}</dl>
          ${D.istilah.length ? `<div class="sec">SEBUTAN LOKAL</div><dl class="kv">${D.istilah.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>` : ''}
          ${D.padanan.length ? `<div class="sec">ISTILAH DAN PADANAN</div><dl class="kv">${D.padanan.map(([a, b, c]) => `<dt>${esc(a)}</dt><dd><b>${esc(b)}</b>. ${esc(c)}</dd>`).join('')}</dl>` : ''}</div>
        <div class="panel"><div class="ph"><span>⚠ RISIKO LAPANGAN</span><span>baca sebelum berangkat</span></div>
          <div class="hl" style="grid-template-columns:1fr">${D.risiko.map((r) => `<div style="border-color:var(--red)"><b>${esc(r.risiko)}</b><p>${esc(r.uraian)}</p></div>`).join('')}</div>
          ${D.khusus.length ? `<div class="sec">HARI DAN ACARA KHUSUS</div><p><b>${esc(D.khusus[0])}</b>. ${esc(D.khusus[1] || '')}</p>` : ''}
          ${D.konfirmasi.length ? `<div class="sec">KONFIRMASI SEBELUM BERANGKAT</div><ul>${D.konfirmasi.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
          ${D.linimasa.length ? `<div class="sec">LINI MASA</div><ul class="ltl">${D.linimasa.map(([a, b]) => `<li><b>${esc(a)}</b>${esc(b)}</li>`).join('')}</ul>` : ''}</div>
      </div>
      ${D.rute.length ? `<div class="sec">KE MANA UNTUK APA · JALUR LAYANAN</div><div class="tbwrap"><table class="tb"><thead><tr><th>Kode</th><th>Masalah</th><th>Desa</th><th>Kab/kota</th><th>Provinsi</th><th>Pusat</th></tr></thead><tbody>${D.rute.map((r) => `<tr>${r.map((c, i) => `<td${i === 0 ? ' style="font-family:var(--hud);color:var(--amb)"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
      ${D.temuan.length ? `<div class="sec">DARI TEMUAN KE TINDAKAN</div><div class="tbwrap"><table class="tb"><thead><tr><th>Temuan</th><th>Yang dilakukan Satgas</th><th>Alasan</th><th>Rute</th><th>Tindak lanjut</th></tr></thead><tbody>${D.temuan.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
      ${D.sumber.length ? `<details class="issue" style="margin-top:18px"><summary><span class="tag">SUMBER</span><b>${D.sumber.length} rujukan dosir ini</b></summary><ol class="src">${D.sumber.map(([u, per, kl, url]) => `<li>${esc(u)} <span style="font-family:var(--hud)">(${esc(per)} · ${esc(kl)})</span>${/^https?:\/\//.test(url) ? ` <a href="${esc(url)}" target="_blank" rel="noopener">tautan ↗</a>` : ''}</li>`).join('')}</ol></details>` : ''}
    </section>`;
    const box = $('[data-map]');
    wireMap(box, (k) => { location.hash = 'mandala-' + k; });
    // kab/kota: sort and expand kecamatan
    const tb = $('#kabtb');
    let kab = D.kab.slice(), sortK = null, asc = true;
    const paint = () => { $('tbody', tb).innerHTML = kab.map((k) => rowK(k, D.kab.indexOf(k))).join(''); };
    $$('th', tb).forEach((th) => th.addEventListener('click', () => {
      const k = th.dataset.s; asc = sortK === k ? !asc : true; sortK = k;
      kab.sort((a, b) => { const x = a[k], y = b[k]; const r = typeof x === 'number' || typeof y === 'number' ? (x ?? -1) - (y ?? -1) : String(x ?? '').localeCompare(String(y ?? ''), 'id'); return asc ? r : -r; });
      paint();
    }));
    tb.addEventListener('click', (ev) => {
      const tr = ev.target.closest('tr.kk'); if (!tr) return;
      const nx = tr.nextElementSibling;
      if (nx && nx.classList.contains('kc')) { nx.remove(); return; }
      const k = D.kab[+tr.dataset.i];
      const c = document.createElement('tr'); c.className = 'kc';
      c.innerHTML = `<td colspan="7"><b>${k.keclist.length} kecamatan:</b> ${k.keclist.map(([n, d, l]) => `${esc(n)} <span style="font-family:var(--hud)">(${d}d/${l}k)</span>`).join(' · ')}</td>`;
      tr.after(c);
    });
    drawSpark($('#spark'), D.tumbuh);
  };
  function drawSpark(svg, data) {
    if (!svg || !data.length) return;
    const draw = () => {
      const w = svg.clientWidth || 300, h = 110, m = { l: 8, r: 8, t: 22, b: 22 };
      const vs = data.map((d) => d[1]), lo = Math.min(...vs, 0), hi = Math.max(...vs);
      const x = (i) => m.l + (w - m.l - m.r) * (data.length === 1 ? 0.5 : i / (data.length - 1));
      const y = (v) => m.t + (h - m.t - m.b) * (1 - (v - lo) / (hi - lo || 1));
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      svg.innerHTML = `<polyline fill="none" stroke="var(--g)" stroke-width="2" points="${data.map((d, i) => `${x(i)},${y(d[1])}`).join(' ')}"/>` +
        data.map((d, i) => `<circle cx="${x(i)}" cy="${y(d[1])}" r="4" fill="${d[2] ? 'var(--amb)' : 'var(--g)'}"/><text x="${x(i)}" y="${y(d[1]) - 8}" text-anchor="${i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}">${n2(d[1])}</text><text x="${x(i)}" y="${h - 4}" text-anchor="${i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'}">${esc(d[0])} ${esc(String(d[3]).slice(2))}</text>`).join('');
    };
    draw();
    const sparkObs = new ResizeObserver(draw); sparkObs.observe(svg);
  }

  // ---------------------------------------------------------------- command chain
  VIEWS.komando = () => {
    const chip = (slug, h, label) => { const b = BOOK.get(slug); return b ? `<a class="chip" href="#baca-${slug}${h ? '-h' + h : ''}">${esc(b.kode.toUpperCase())} <b>${h ? 'h' + h : b.halaman + ' hlm'}</b>${label ? ' · ' + esc(label) : ''}</a>` : ''; };
    const L = [
      ['PUSAT', ['Presiden, kabinet, DPR', 'Kebijakan nasional dan APBN', chip('buku-8', 9, 'Presiden') + chip('buku-8', 10, 'Kabinet')], ['Mabes TNI', 'Panglima dan komando utama', chip('buku-9', 15)], ['Mabes Polri', 'Kapolri', chip('buku-8', 15, 'TNI, Polri, kejaksaan')]],
      ['PROVINSI', ['Gubernur, DPRD provinsi', 'Wakil pusat di daerah', chip('buku-7', 9, 'Gubernur') + '<a class="chip" href="#mandala">LAMPIRAN B–G <b>32 provinsi</b></a>'], ['Kodam', 'Komando daerah militer', chip('buku-9', 11)], ['Polda', 'Kepolisian daerah', chip('buku-7', 15, 'Forkopimda')]],
      ['KAB/KOTA', ['Bupati, wali kota, DPRD', 'Urusan dan uang daerah', chip('buku-6', 9, 'Bupati')], ['Korem, Kodim', 'Komando teritorial', chip('buku-9', 11)], ['Polres', 'Kepolisian resor', chip('buku-6', 16, 'Forkopimda')]],
      ['KECAMATAN', ['Camat, Forkopimcam', 'Simpul kerja satu titik', chip('buku-5', 9, 'Camat') + chip('lampiran-a', 0)], ['Koramil', 'Komando rayon militer', chip('buku-9', 10)], ['Polsek', 'Kepolisian sektor', chip('buku-5', 14, 'Forkopimcam')]],
      ['DESA/KEL', ['Kepala desa, lurah, BPD', 'Pintu pertama warga', chip('buku-4', 9, 'Kepala desa')], ['Babinsa', 'Bintara pembina desa', chip('buku-9', 10)], ['Bhabinkamtibmas', 'Polisi di desa', chip('buku-4', 16, 'Petugas di desa')]],
      ['RT/RW/DUSUN', ['Ketua RT, RW, kepala dusun', 'Lapis warga', chip('buku-3', 8, 'Rukun tetangga')], null, null],
    ];
    const cell = (c, col, gap) => !c ? `<div class="c" data-col="${col}" style="opacity:.35">—</div>` : `<div class="c${gap ? ' gap' : ''}" data-col="${col}"><span class="who">${esc(c[0])}</span><span class="what">${esc(c[1])}</span>${gap ? '<span class="nb">BELUM ADA BUKU KHUSUS · RUJUKAN SEMENTARA:</span>' : ''}${c[2]}</div>`;
    view.innerHTML = `<section class="wrap">
      <div class="eyebrow">// RANTAI KOMANDO PARALEL</div><h1 class="t">Buku mana untuk lapis mana</h1>
      <p class="sub">Pemerintahan sipil, TNI, dan Polri bertemu di setiap lapis. Klik chip untuk membuka buku tepat di halamannya. Kolom Polri ditandai merah: belum ada buku khusus, jadi rujukannya diambil dari buku pemerintahan.</p>
      <div class="chain"><div class="h"></div><div class="h">PEMERINTAHAN</div><div class="h">TNI</div><div class="h">POLRI</div>
      ${L.map(([lv, a, b, c]) => `<div class="lv">${lv}</div>${cell(a, 'PEMERINTAHAN')}${cell(b, 'TNI')}${cell(c, 'POLRI', !!c)}`).join('')}
      <div class="lv" style="background:var(--amb);color:var(--bg);border-color:var(--amb)">DASAR</div><div class="c base"><span class="who">Mandat misi dan peta pemerintahan</span><span class="what">Baca lebih dulu sebelum buku lapis</span><div class="btns">${chip('buku-1', 0)}${chip('buku-2', 6, 'Sembilan lapis')}</div></div></div>
    </section>`;
  };

  // ---------------------------------------------------------------- intel search
  VIEWS.intel = () => {
    view.innerHTML = `<section class="wrap">
      <div class="eyebrow">// INTEL · PENCARIAN TEKS</div><h1 class="t">Cari di seluruh buku</h1>
      <p class="sub">Ketik nama tempat, pejabat, istilah, atau masalah. Pencarian membaca teks semua ${nf(totals().halaman)} halaman. Hasil membuka buku tepat di halamannya.</p>
      <form class="sbox" id="sf"><input id="q" type="search" placeholder="contoh: Babinsa, Dana Desa, Luwu Utara" value="${esc(UI.q)}" autocomplete="off" aria-label="Kata kunci"><button class="btn amb" type="submit">▸ CARI</button></form>
      <div class="tabs" style="margin-top:12px" role="group" aria-label="Saring buku"><button class="seg${UI.qf === 'all' ? ' on' : ''}" data-qf="all">SEMUA</button><button class="seg${UI.qf === 'Inti' ? ' on' : ''}" data-qf="Inti">BUKU INTI</button><button class="seg${UI.qf === 'A' ? ' on' : ''}" data-qf="A">LAMPIRAN A</button>${Object.keys(SEKTOR).map((g) => `<button class="seg${UI.qf === g ? ' on' : ''}" data-qf="${g}">${g}</button>`).join('')}</div>
      <div class="count" id="qc"></div><ol class="res" id="qr"></ol></section>`;
    const q = $('#q'), qc = $('#qc'), qr = $('#qr');
    const run = async () => {
      UI.q = q.value.trim();
      if (UI.q.length < 2) { qc.textContent = 'Ketik minimal dua huruf.'; qr.innerHTML = ''; return; }
      if (!SEARCH) qc.textContent = 'Memuat indeks teks…';
      await loadSearch((got) => { qc.textContent = `Memuat indeks teks… ${Math.round(got / 1024)} KB`; });
      const terms = norm(UI.q).split(/\s+/).filter(Boolean);
      const hits = SEARCH.filter((r) => { const b = BOOK.get(r.slug); return (UI.qf === 'all' || b.grup === UI.qf) && terms.every((t) => r.n.includes(t)); })
        .map((r) => ({ r, sc: terms.reduce((a, t) => a + r.n.split(t).length - 1, 0) + (norm(r.h).includes(terms[0]) ? 20 : 0) }))
        .sort((x, y) => y.sc - x.sc).map((x) => x.r);
      const books = new Set(hits.map((h) => h.slug));
      qc.textContent = hits.length ? `${nf(hits.length)} halaman di ${books.size} buku cocok dengan “${UI.q}”.${hits.length > 150 ? ' Ditampilkan 150 pertama.' : ''}` : `Tidak ada halaman yang cocok dengan “${UI.q}”.`;
      qr.innerHTML = hits.slice(0, 150).map((r) => { const b = BOOK.get(r.slug); return `<li><a href="#baca-${r.slug}-h${r.p}"><div class="rk">${esc(b.kode.toUpperCase())} · HLM ${r.p}</div><div class="rt">${esc(r.h || b.judul)}</div><div class="rs">${snippet(r, terms)}</div></a></li>`; }).join('');
    };
    $('#sf').addEventListener('submit', (e) => { e.preventDefault(); run(); });
    $$('[data-qf]').forEach((b) => b.addEventListener('click', () => { UI.qf = b.dataset.qf; $$('[data-qf]').forEach((x) => x.classList.toggle('on', x === b)); if (UI.q) run(); }));
    q.focus();
    if (UI.q) run();
  };
  function snippet(r, terms) {
    const i = r.n.indexOf(terms[0]);
    const a = Math.max(0, i - 90), z = Math.min(r.t.length, i + 160);
    let s = (a > 0 ? '…' : '') + r.t.slice(a, z) + (z < r.t.length ? '…' : '');
    let out = esc(s);
    terms.forEach((t) => { const re = new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'); out = out.replace(re, '<mark>$1</mark>'); });
    return out;
  }

  // ---------------------------------------------------------------- reader
  const RCSS = `
  :host{display:block}
  .bk{color-scheme:light;display:block!important;padding:0!important;background:none!important}
  .bk .page{margin:0 auto 22px;box-shadow:0 6px 22px rgba(0,0,0,.45);scroll-margin-top:calc(var(--hdr,62px) + 70px)}
  .bk .page.flash{outline:4px solid #ffb547;outline-offset:2px}
  ::highlight(si-hit){background:#ffb547;color:#000}
  .bk.flow .page{width:100%!important;height:auto!important;overflow:visible!important;margin:0 0 18px}
  .bk.flow .page:not(.cover){zoom:var(--fz,1)}
  .bk.flow .page:not(.cover) .hdr,.bk.flow .page:not(.cover) .ftr{position:static!important;height:auto!important;padding:8px 14px;flex-wrap:wrap;gap:6px}
  .bk.flow .page:not(.cover) .body{position:static!important;padding:6px 14px 10px}
  .bk.flow .tab{display:none}
  .bk.flow .page.cover{width:var(--pw)!important;height:var(--ph)!important;zoom:var(--cz,1);margin:0 auto 18px}
  .bk.flow .g2,.bk.flow .g3,.bk.flow .g64,.bk.flow .g46{grid-template-columns:minmax(0,1fr)!important}
  .bk.flow .g4,.bk.flow .g5{grid-template-columns:repeat(2,minmax(0,1fr))!important}
  .bk.flow .body [style*="grid-template-columns"]{grid-template-columns:minmax(0,1fr)!important}
  .bk.flow .body [style*="display:flex"]{flex-wrap:wrap}
  .bk.flow table{display:block;overflow-x:auto;max-width:100%}
  .bk.flow .body svg,.bk.flow .body img{max-width:100%;height:auto}
  .bk.flow .body *{max-width:100%}
  `;
  let RD = null;
  VIEWS.baca = async (arg) => {
    const m = arg.match(/^(.*?)(?:-h(\d+))?$/);
    const slug = m[1], hal = m[2] ? +m[2] : null;
    const b = BOOK.get(slug);
    if (!b) { view.innerHTML = '<section class="wrap"><h1 class="t">Buku tidak ditemukan</h1><a class="btn" href="#doktrin">◂ DOKTRIN</a></section>'; return; }
    if (RD && RD.slug === slug && $('#bookhost')) { if (hal) goPage(hal); return; }
    if (UI.mode == null) UI.mode = innerWidth < 760 ? 'flow' : 'page';
    const back = b.prov ? `#mandala-${b.prov}` : '#doktrin';
    view.innerHTML = `
      <div class="rbar"><a class="btn" href="${back}" aria-label="Kembali">◂</a><span class="bk">${esc(b.kode.toUpperCase())}</span><span class="tt">${esc(b.judul)}</span>
        <span class="pg" id="pg">HLM 1 / ${b.halaman}</span>
        <button class="seg" id="prev" type="button" aria-label="Halaman sebelumnya">◂ HLM</button><button class="seg" id="next" type="button" aria-label="Halaman berikutnya">HLM ▸</button>
        <button class="seg" id="tocb" type="button">☰ ISI</button>
        <button class="seg" id="modeb" type="button"></button>
        <button class="seg" id="zo" type="button" aria-label="Perkecil">−</button><button class="seg" id="zi" type="button" aria-label="Perbesar">+</button>
        <a class="seg" href="${esc(b.drive)}" target="_blank" rel="noopener" style="text-decoration:none;display:inline-flex;align-items:center">PDF ↗</a></div>
      <div class="reader"><aside class="toc" id="toc"><input class="fsearch" id="fs" type="search" placeholder="Cari di buku ini" aria-label="Cari di buku ini"><div id="fsr"></div>
        <ol>${b.toc.map(([t, h]) => `<li><button type="button" data-h="${h}"><span>${esc(t)}</span><span>${h}</span></button></li>`).join('')}</ol></aside>
        <div class="stage" id="stage"><div class="boot" id="rboot"><div class="radar-boot"></div><p>MEMBUKA ${esc(b.kode.toUpperCase())}…</p></div><div id="bookhost"></div></div></div>`;
    const host = $('#bookhost');
    const root = host.attachShadow({ mode: 'open' });
    let frag;
    try { frag = await (await fetch(`books/${slug}.html`)).text(); } catch (e) { $('#rboot').innerHTML = '<p>Buku gagal dimuat. Muat ulang halaman.</p>'; return; }
    if (location.hash.slice(1).split('-h')[0] !== 'baca-' + slug) return; // navigated away meanwhile
    root.innerHTML = `<style>${RCSS}</style><div class="bk">${frag}</div>`;
    $('#rboot').remove();
    const bk = root.querySelector('.bk');
    const pages = [...root.querySelectorAll('[data-p]')];
    RD = { slug, b, root, bk, pages, cur: 1 };
    const pw = b.a5 ? 559.37 : 793.7, ph = b.a5 ? 793.7 : 1122.5;
    bk.style.setProperty('--pw', pw + 'px'); bk.style.setProperty('--ph', ph + 'px');
    const stage = $('#stage');
    const fit = () => {
      const w = stage.clientWidth - 32;
      bk.classList.toggle('flow', UI.mode === 'flow');
      $('#modeb').textContent = UI.mode === 'flow' ? '▤ MODE HALAMAN' : '≡ MODE BACA';
      if (UI.mode === 'page') { bk.style.zoom = String(Math.min(1.35, w / pw) * UI.zoom); }
      else { bk.style.zoom = ''; bk.style.setProperty('--cz', String(Math.min(1, w / pw))); bk.style.setProperty('--fz', String(UI.zoom * (w < 600 ? 1.12 : 1))); }
    };
    fit();
    const fitObs = new ResizeObserver(fit); fitObs.observe(stage);
    $('#modeb').addEventListener('click', () => { const p = RD.cur; UI.mode = UI.mode === 'flow' ? 'page' : 'flow'; fit(); goPage(p, true); });
    $('#zi').addEventListener('click', () => { const p = RD.cur; UI.zoom = Math.min(2, UI.zoom + 0.15); fit(); goPage(p, true); });
    $('#zo').addEventListener('click', () => { const p = RD.cur; UI.zoom = Math.max(0.5, UI.zoom - 0.15); fit(); goPage(p, true); });
    $('#prev').addEventListener('click', () => goPage(Math.max(1, RD.cur - 1)));
    $('#next').addEventListener('click', () => goPage(Math.min(pages.length, RD.cur + 1)));
    $('#tocb').addEventListener('click', () => $('#toc').classList.toggle('open'));
    $$('#toc [data-h]').forEach((x) => x.addEventListener('click', () => { goPage(+x.dataset.h); if (innerWidth < 900) $('#toc').classList.remove('open'); }));
    // in-book links (#s-05, #k-1...) stay inside the reader
    root.addEventListener('click', (ev) => {
      const a = ev.target.closest('a[href^="#"]');
      if (!a) return;
      ev.preventDefault();
      const el = root.getElementById(decodeURIComponent(a.getAttribute('href').slice(1)));
      if (el) scrollTo({ top: el.getBoundingClientRect().top + scrollY - $('#top').offsetHeight - $('.rbar').offsetHeight - 10, behavior: reduce ? 'auto' : 'smooth' });
    });
    // current page
    const io = new IntersectionObserver((ents) => {
      ents.forEach((e) => { if (e.isIntersecting) { RD.cur = +e.target.dataset.p; } });
      $('#pg').textContent = `HLM ${RD.cur} / ${pages.length}`;
      let on = null; $$('#toc [data-h]').forEach((x) => { if (+x.dataset.h <= RD.cur) on = x; x.classList.remove('on'); });
      if (on) on.classList.add('on');
      history.replaceState(null, '', `#baca-${slug}${RD.cur > 1 ? '-h' + RD.cur : ''}`);
    }, { rootMargin: '-45% 0px -50% 0px' });
    pages.forEach((p) => io.observe(p));
    RD.io = io;
    // search inside this book
    $('#fs').addEventListener('input', async (e) => {
      const v = e.target.value.trim(); const out = $('#fsr');
      if (v.length < 2) { out.innerHTML = ''; clearHits(); return; }
      out.innerHTML = '<p class="note">Memuat indeks…</p>';
      await loadSearch();
      const terms = norm(v).split(/\s+/);
      const hits = SEARCH.filter((r) => r.slug === slug && terms.every((t) => r.n.includes(t)));
      out.innerHTML = hits.length ? `<p class="note">${hits.length} halaman</p><ol>${hits.map((h) => `<li><button type="button" data-hp="${h.p}"><span>${esc(h.h || 'Halaman ' + h.p)}</span><span>${h.p}</span></button></li>`).join('')}</ol>` : '<p class="note">Tidak ditemukan.</p>';
      $$('[data-hp]', out).forEach((x) => x.addEventListener('click', () => { goPage(+x.dataset.hp); markHits(v); }));
    });
    try { await document.fonts.ready; } catch (e) {}
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (hal) { goPage(hal, true); setTimeout(() => goPage(hal, true), 700); }
    else scrollTo(0, 0);
  };
  function goPage(n, instant) {
    if (!RD) return;
    const el = RD.pages[n - 1];
    if (!el) return;
    const off = $('#top').offsetHeight + ($('.rbar') ? $('.rbar').offsetHeight : 0) + 10;
    scrollTo({ top: el.getBoundingClientRect().top + scrollY - off, behavior: instant || reduce ? 'auto' : 'smooth' });
    el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1200);
  }
  function clearHits() { if (window.CSS && CSS.highlights) CSS.highlights.delete('si-hit'); }
  function markHits(v) {
    if (!(window.CSS && CSS.highlights && window.Highlight) || !RD) return;
    const ranges = [], t = norm(v.split(/\s+/)[0]);
    const walk = document.createTreeWalker(RD.bk, NodeFilter.SHOW_TEXT);
    let nd;
    while ((nd = walk.nextNode())) {
      const s = norm(nd.nodeValue); let i = s.indexOf(t);
      while (i >= 0) { const r = new Range(); r.setStart(nd, i); r.setEnd(nd, i + t.length); ranges.push(r); i = s.indexOf(t, i + t.length); }
    }
    CSS.highlights.set('si-hit', new Highlight(...ranges));
  }

  // ---------------------------------------------------------------- router
  function route() {
    if (!CAT) return;
    hideTip();
    const h = decodeURIComponent(location.hash.slice(1)) || 'puskodal';
    let name = h, arg = '';
    const m = h.match(/^(baca|mandala)-(.+)$/);
    if (m) { name = m[1]; arg = m[2]; }
    if (name !== 'baca') { if (RD && RD.io) RD.io.disconnect(); RD = null; clearHits(); }
    document.body.classList.toggle('reading', name === 'baca');
    const fn = VIEWS[name] || VIEWS.puskodal;
    let nav = name;
    if (name === 'baca') { const b = BOOK.get(arg.replace(/-h\d+$/, '')); nav = b && b.prov ? 'mandala' : 'doktrin'; }
    $$('#nav a').forEach((a) => { const on = a.dataset.r === nav; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const before = RD && RD.slug;
    fn(arg);
    if (name !== 'baca' || !before) { scrollTo(0, 0); view.focus({ preventScroll: true }); }
  }
  addEventListener('hashchange', route);
  boot();
}

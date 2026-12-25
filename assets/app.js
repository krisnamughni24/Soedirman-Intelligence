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
  const UI = { mapMode: 'operasi', sektor: 'all', q: '', qf: 'all', mode: null, zoom: 1, metric: 'tim', sx: 'miskin', sy: 'tumbuh', comp: 'tim', tm: 'desa', org: 'satgas', cols: ['sipil', 'tni', 'polri'], pprov: '', pk: 'all' };
  const PDRBC = ['var(--amb)', 'var(--g)', 'var(--cy)', 'var(--wE)', 'var(--wF)', 'var(--wG)', 'var(--dim)'];
  let OBS = [];
  const track = (o) => { if (o) OBS.push(o); return o; };
  let STRUK = null;
  const struktur = async () => STRUK || (STRUK = await (await fetch('data/struktur.json')).json());
  let PAN = null;
  const pantau = async () => PAN || (PAN = await (await fetch('data/pantau.json')).json());
  const domain = (u) => String(u).replace(/^https?:\/\//, '').split('/')[0];
  const ext = (u, label, cls = 'btn') => `<a class="${cls}" href="${esc(u)}" target="_blank" rel="noopener">${label}</a>`;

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
    const key = mode === 'miskin' ? 'miskin' : mode === 'tumbuh' ? 'tumbuh' : 'tim';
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
      const fo = !p ? 1 : mode === 'operasi' ? 0.38 + 0.5 * Math.min(1, Math.max(0, (p.tim - 5) / 35)) : op(p[key]);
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
      if (!opts.small || sel === k) s += `<text x="${w + 3}" y="${h - 2}" class="lbt">${esc(p.lampiran)}${opts.labels ? ' · ' + p.tim : ''}</text>`;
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
      if (!p) return showTip(ev, `<b>${esc(shp ? shp[1].toUpperCase() : k)}</b>Di luar cakupan: Papua ditiadakan (Lampiran Jadwal v4-2)`);
      showTip(ev, `<b>${esc(p.lampiran)} · ${esc(p.nama.toUpperCase())}</b>TPP ${p.tim_inti} · TPD ${p.tim_daerah}<br>Miskin ${n2(p.miskin)}% · Tumbuh ${n2(p.tumbuh)}%<br>Gub. ${esc(p.gubernur)}<br>▸ klik untuk dosir`);
    });
    box.addEventListener('mouseleave', hideTip);
    box.addEventListener('click', (ev) => { const t = ev.target.closest('[data-pc]'); if (t && PROV.get(t.dataset.pc)) { hideTip(); onPick(t.dataset.pc); } });
  }
  const legendHTML = (mode) => {
    if (mode === 'operasi') return Object.entries(SEKTOR).map(([g, n]) => `<span><i style="background:${wcol(g)}"></i>${g} ${esc(n)}</span>`).join('') + '<span><i style="background:repeating-linear-gradient(45deg,var(--dim) 0 2px,transparent 2px 5px)"></i>non-operasi</span><span>☒ satuan = jumlah tim (TPP + TPD) per provinsi; Papua ditiadakan</span>';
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
    const start = new Date(2027, 0, 11), now = new Date();
    const days = Math.ceil((start - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
    const tm = days > 0 ? `T-${days}` : `H+${-days}`;
    const sek = Object.keys(SEKTOR).map((g) => {
      const ps = CAT.prov.filter((p) => p.grup === g), act = ps.filter((p) => p.status === 'Aktif');
      return { g, n: ps.length, ti: act.reduce((a, p) => a + p.tim_inti, 0), td: act.reduce((a, p) => a + p.tim_daerah, 0), tt: act.reduce((a, p) => a + p.tim, 0) };
    });
    const maxTi = Math.max(...sek.map((s) => s.tt));
    const core = CAT.books.filter((b) => b.grup === 'Inti' || b.grup === 'A' || b.grup === 'H');
    const log = CAT.books.slice().sort((a, b) => b.rilis.localeCompare(a.rilis)).slice(0, 9);
    view.innerHTML = `
    <section class="wrap hero">
      <div>
        <div class="eyebrow">// OPERASI SATGAS TPP · DESEMBER 2026 – MARET 2027</div>
        <h1 class="t">Pusat komando pustaka</h1>
        <p class="brief">Semua doktrin, peta sektor, dan dosir wilayah untuk Tim Penatar Pemerintah ada di satu layar. Isinya sama dengan buku pembekalan v3.0, yang datanya mengikuti Lampiran Jadwal 6.492 Kecamatan v4-2: baca per menu, buka daerah dari peta, atau cari kata di seluruh halaman.</p>
        <div class="tminus"><b>${tm}</b><span>${days > 0 ? 'hari menuju sesi pertama, Senin 11 Januari 2027' : 'hari sejak sesi pertama, Senin 11 Januari 2027'}<br>614 tim · 6.492 kecamatan · TPP selesai 25 Feb · Fase III 15–31 Mar (Lampiran Jadwal v4-2)</span></div>
        <div class="kpis">
          <div class="kpi"><b>${nf(T.dokumen)}</b><span>DOKUMEN</span></div>
          <div class="kpi"><b>${nf(T.halaman)}</b><span>HALAMAN</span></div>
          <div class="kpi"><b>${nf(T.provinsi)}</b><span>PROVINSI</span></div>
          <div class="kpi a"><b>${nf(T.ti)}</b><span>TPP</span></div>
          <div class="kpi"><b>${nf(T.td)}</b><span>TPD</span></div>
        </div>
        <div class="btns"><a class="btn amb" href="#mandala">▸ PETA MANDALA</a><a class="btn" href="#doktrin">▸ BACA DOKTRIN</a><a class="btn" href="#pantau">▸ PANTAU DASBOR</a><a class="btn" href="#intel">▸ CARI INTEL</a></div>
      </div>
      ${mapPanel('peta-situasi', null, 'PETA SITUASI · 32 PROVINSI', 'klik satuan untuk dosir')}
    </section>
    <section class="wrap">
      <div class="eyebrow">// SUSUNAN TEMPUR</div><h2 class="t">Order of battle per sektor</h2>
      <p class="sub">Tim per sektor menurut Lampiran Jadwal v4-2: TPP hanya di Jawa–Sumatera, satu TPD per kab/kota ditambah TPD Provinsi. Papua ditiadakan.</p>
      <div class="orbat">${sek.map((s) => `<a class="ob" href="#mandala-${s.g.toLowerCase()}"><div class="n">SEKTOR ${s.g} · ${s.n} PROVINSI</div><div class="r">${esc(SEKTOR[s.g])}</div>
        <div class="f">${s.tt} tim</div><div class="bar"><i style="width:${(100 * s.tt / maxTi).toFixed(1)}%;background:${wcol(s.g)}"></i></div><div class="f" style="color:var(--mut)">${s.ti} TPP · ${s.td} TPD</div></a>`).join('')}</div>
    </section>
    <section class="wrap">
      <div class="eyebrow">// DOKTRIN</div><h2 class="t">Buku inti, buku saku, dan panduan dasbor</h2>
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
    const core = CAT.books.filter((b) => b.grup === 'Inti' || b.grup === 'A' || b.grup === 'H');
    view.innerHTML = `<section class="wrap">
      <div class="eyebrow">// DOKTRIN · BUKU INTI</div><h1 class="t">Doktrin Satgas TPP</h1>
      <p class="sub">Buku 1 dan 2 adalah dasar misi. Buku 3 sampai 8 menaiki tangga pemerintahan dari RT sampai pusat, Buku 9 membahas TNI, Lampiran A adalah buku saku untuk satu titik, dan Lampiran H memandu 19 dasbor pemerintah real time.</p>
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
        <div class="m">TIM ${p.tim_inti} TPP / ${p.tim_daerah} TPD<br>${p.kab_kota} KAB/KOTA · ${nf(p.kecamatan)} KEC<br>GUB. ${esc(p.gubernur.toUpperCase())}</div></a>`).join('')}</div></section>`;
    bindMapPanel($('#peta-mandala'), null, (pc) => { location.hash = 'mandala-' + pc; });
    $$('[data-sk]').forEach((b) => b.addEventListener('click', () => { UI.sektor = b.dataset.sk; VIEWS.mandala(); }));
  };

  VIEWS.dosir = async (pc) => {
    const p = PROV.get(pc);
    const book = CAT.books.find((b) => b.prov === pc);
    view.innerHTML = `<section class="wrap"><div class="boot"><div class="radar-boot"></div><p>MEMBUKA DOSIR ${esc(p.lampiran)}…</p></div></section>`;
    const [D, PX] = await Promise.all([dosir(pc), pantau().catch(() => null)]);
    const pri = PX && PX.prov[pc] ? PX.prov[pc] : [];
    const dmap = PX ? new Map(PX.dasbor.map((d) => [d.id, d])) : new Map();
    const ac = (n) => CAT.acuan.find((a) => a.indikator === n);
    const ind = [['Kemiskinan, Mar 2026', 'miskin', ac('Kemiskinan'), false], ['Pengangguran, Agu 2026', 'pengangguran', ac('Pengangguran terbuka'), false], ['Pertumbuhan, Tw III 2026', 'tumbuh', ac('Pertumbuhan ekonomi'), true]];
    const dsum = D.dprd.reduce((a, x) => a + x[1], 0);
    const pmax = Math.max(...D.pdrb.map((x) => x[1]));
    const rowK = (k, i) => `<tr class="kk" data-i="${i}"><td>${esc(k.nama)}</td><td>${esc(k.kepala || '—')}</td><td class="n">${nf(k.penduduk)}</td><td class="n">${k.miskin == null ? '—' : n2(k.miskin)}</td><td class="n">${k.kec}</td><td class="n">${k.desa}</td><td class="n">${k.kel}</td></tr>`;
    view.innerHTML = `<section class="wrap">
      <div class="dhead"><div><div class="code">◆ DOSIR INTELIJEN · LAMPIRAN ${esc(p.lampiran)} · SEKTOR ${p.grup} ${esc(SEKTOR[p.grup].toUpperCase())}</div>
        <h1 class="t">${esc(p.nama)}</h1><p class="sub" style="margin:0">${esc(p.profil)}</p></div>
        <div class="btns"><span class="tag ${p.status === 'Aktif' ? 'ok' : 'warn'}" style="align-self:center">${p.status.toUpperCase()}</span>${book ? `<a class="btn amb" href="#baca-${book.slug}">▸ BACA LAMPIRAN</a><a class="btn" href="${esc(book.drive)}" target="_blank" rel="noopener">PDF ↗</a>` : ''}<a class="btn" href="#mandala">◂ PETA</a></div></div>
      <div class="stats">${[['TPP', p.tim_inti], ['TPD', p.tim_daerah], ['KAB/KOTA', p.kab_kota], ['KECAMATAN', p.kecamatan], ['DESA', p.desa], ['KELURAHAN', p.kelurahan]].map(([l, v], i) => `<div class="stat"><b${i === 0 ? ' style="color:var(--amb)"' : ''}>${nf(v)}</b><span>${l}</span></div>`).join('')}</div>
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
      <div class="sec">KABUPATEN DAN KOTA · ${D.kab.length} WILAYAH</div>
      <div class="panel"><div class="mapbar" role="group" aria-label="Ukuran kab/kota">${[['penduduk', 'PENDUDUK'], ['miskin', 'MISKIN %'], ['kec', 'KECAMATAN'], ['desa', 'DESA'], ['kel', 'KELURAHAN']].map(([k, l], i) => `<button type="button" class="seg${i === 0 ? ' on' : ''}" data-km="${k}">${l}</button>`).join('')}</div>
        <div class="vbox" id="kabchart"></div><p class="note">Klik batang untuk melihat kecamatannya. Penduduk: ${esc(D.pop_src || 'lihat sumber lampiran')}.</p><div id="kecbox"></div></div>
      <details class="issue" style="margin-top:10px"><summary><span class="tag">TABEL</span><b>Tabel lengkap kab/kota · klik baris untuk kecamatan</b></summary>
      <div class="tbwrap"><table class="tb" id="kabtb"><thead><tr><th data-s="nama">Kab/kota</th><th data-s="kepala">Bupati/wali kota</th><th data-s="penduduk">Penduduk</th><th data-s="miskin">Miskin %</th><th data-s="kec">Kec</th><th data-s="desa">Desa</th><th data-s="kel">Kel</th></tr></thead><tbody>${D.kab.map(rowK).join('')}</tbody></table></div></details>
      <div class="grid2" style="margin-top:8px">
        <div class="panel"><div class="ph"><span>▥ POLITIK · DPRD PROVINSI</span><span>${dsum} kursi</span></div>
          <div class="vbox" id="hemi"></div>
          <div class="plegend" id="pleg">${D.dprd.map(([n, k, c], i) => `<span tabindex="0" data-pi="${i}"><i style="background:${/^#[0-9a-f]{3,8}$/i.test(c) ? c : 'var(--dim)'}"></i>${esc(n)} <b>${k}</b></span>`).join('')}</div></div>
        <div class="panel"><div class="ph"><span>▥ EKONOMI</span><span>PDRB dan pertumbuhan</span></div>
          <div class="eco"><div class="vbox" id="pdrbd"></div><div class="plegend col">${D.pdrb.map(([n, v], i) => `<span><i style="background:${PDRBC[i % PDRBC.length]}"></i>${esc(n)} <b>${n2(v)}%</b></span>`).join('')}</div></div>
          <p class="note">${esc(D.pdrb_cap)}</p>
          <div class="vbox" id="growth"></div>
          <p class="note">${esc(D.tumbuh_cap.replace(/\s*Garis emas:.*$/, ''))}</p></div>
      </div>
      <div class="sec">TATA ORGANISASI PEMPROV ${esc(p.nama.toUpperCase())} · klik kotak untuk membuka</div>
      <div class="panel"><div class="otools"><button type="button" class="seg" data-oz="fit">⤢ PAS</button><button type="button" class="seg" data-oz="in">+</button><button type="button" class="seg" data-oz="out">−</button><button type="button" class="seg" data-oz="all">BUKA SEMUA</button></div><div class="vbox org" id="porg"></div>
        <p class="note">Pola dari lampiran daerah: sekretariat daerah, kelompok perangkat daerah, dan instansi vertikal di provinsi. Nama dinas berbeda antarprovinsi.</p></div>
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
      ${pri.length ? `<div class="sec">◉ PANTAU SEBELUM BERANGKAT · ${pri.length} DASBOR PRIORITAS</div>
      <div class="panel"><div class="ph"><span>DASBOR PEMERINTAH REAL TIME</span><span>dipilih dari risiko, isu, dan jalur layanan lampiran ini</span></div>
        <ul class="plist2">${pri.map(([id, why, when]) => { const d = dmap.get(id); return `<li><div><b>${esc(d.nama)}</b> <span class="tag">${esc(d.inst)}</span><p>${esc(why)}</p></div><div class="pw">${esc(when)}</div>${ext(d.url, 'BUKA ↗')}</li>`; }).join('')}</ul>
        <div class="btns" style="margin-top:10px"><a class="btn amb" href="#pantau-${pc}">▸ SEMUA DASBOR DAN DAFTAR CEK</a>${ext(PX.sumber.url, 'REAL TIME GOVERNMENT ↗')}</div>
        <p class="note">Bagian 12 lampiran ${esc(p.lampiran)} v3.0 memuat daftar yang sama dengan kode QR. Dasbor bukan janji: tunjukkan data dan jalur resmi, jangan menjanjikan bantuan.</p></div>` : ''}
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
    // charts
    const kabRows = (k) => D.kab.filter((x) => x[k] != null).map((x) => ({ kode: x.kode, label: x.nama.replace(/^Kabupaten /, 'Kab. '), grup: p.grup, v: x[k] }));
    const kabDraw = (k) => { track(VIZ.rank($('#kabchart'), { rows: kabRows(k), name: { penduduk: 'Penduduk', miskin: 'Kemiskinan', kec: 'Kecamatan', desa: 'Desa', kel: 'Kelurahan' }[k], fmt: k === 'miskin' ? (v) => n2(v) + '%' : nf, ref: k === 'miskin' ? p.miskin : null, refLabel: 'PROVINSI', aria: 'Kabupaten dan kota menurut ' + k,
      onPick: (kode) => { const x = D.kab.find((q) => q.kode === kode); $('#kecbox').innerHTML = `<div class="kec"><b>${esc(x.nama)}</b> · ${esc(x.kepala || '')} · ${x.keclist.length} kecamatan<div>${x.keclist.map(([n, d, l]) => `<span>${esc(n)} <i>${d}d/${l}k</i></span>`).join('')}</div></div>`; } })); };
    kabDraw('penduduk');
    $$('[data-km]').forEach((b) => b.addEventListener('click', () => { $$('[data-km]').forEach((x) => x.classList.toggle('on', x === b)); kabDraw(b.dataset.km); }));
    if (D.dprd.length) track(VIZ.hemicycle($('#hemi'), { parties: D.dprd.map(([n, k, c]) => [n, k, /^#[0-9a-f]{3,8}$/i.test(c) ? c : 'var(--dim)']), legend: $('#pleg') }));
    if (D.pdrb.length) track(VIZ.donut($('#pdrbd'), { data: D.pdrb.map(([n, v], i) => ({ label: n, v, color: PDRBC[i % PDRBC.length] })), fmt: (v) => n2(v) + '%', center: 'PDRB', totalLabel: D.pdrb.length + ' SEKTOR', max: 220, aria: 'Struktur PDRB' }));
    if (D.tumbuh.length) { const g = ac('Pertumbuhan ekonomi'); track(VIZ.line($('#growth'), { data: D.tumbuh.map(([a, v, hi, y]) => ({ label: `${a} ${String(y).slice(2)}`, v, hi })), ref: g ? g.nilai : null, refLabel: 'NASIONAL TW III 2026', aria: 'Pertumbuhan ekonomi per triwulan' })); }
    const porg = { n: 'Gubernur ' + p.nama, s: p.gubernur, t: 'top', c: [
      { n: 'DPRD provinsi', s: p.ketua_dprd.split(';')[0], t: 'mitra' },
      { n: 'Sekretariat daerah', s: 'Sekda ' + (p.sekda || ''), t: 'lead', c: D.org.asisten.map(([a, b]) => ({ n: a, s: b, t: 'item' })) },
      ...D.org.klaster.map(([a, items]) => ({ n: a, s: items.length + ' perangkat', t: 'unit', c: items.map((x) => ({ n: x, t: 'item' })) })),
      { n: 'Instansi vertikal', s: D.org.vertikal.length + ' instansi', t: 'mitra', c: D.org.vertikal.map((x) => ({ n: x.split(';')[0], s: x.split(';').slice(1).join(';').trim(), t: 'item' })) },
    ] };
    const ot = VIZ.orgTree($('#porg'), porg, { height: innerWidth < 700 ? 460 : 560, collapseDepth: 1 });
    $$('[data-oz]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.oz; if (k === 'fit') ot.fit(); else if (k === 'in') ot.zoom(1.25); else if (k === 'out') ot.zoom(0.8); else ot.expand(true); }));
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
  VIEWS.komando = async (arg) => {
    const S = await struktur();
    const tab = arg === 'organisasi' ? 'org' : 'rantai';
    const bk = (h) => { const b = BOOK.get(h[0]); return b ? `<a class="chip" href="#baca-${h[0]}${h[1] ? '-h' + h[1] : ''}">${esc(b.kode.toUpperCase())} <b>h${h[1]}</b> · BACA</a>` : ''; };
    view.innerHTML = `<section class="wrap">
      <div class="eyebrow">// KOMANDO</div><h1 class="t">${tab === 'org' ? 'Tata organisasi' : 'Rantai komando paralel'}</h1>
      <div class="tabs" role="tablist"><a class="seg${tab === 'rantai' ? ' on' : ''}" href="#komando" role="tab" aria-selected="${tab === 'rantai'}">⧉ RANTAI KOMANDO</a><a class="seg${tab === 'org' ? ' on' : ''}" href="#komando-organisasi" role="tab" aria-selected="${tab === 'org'}">▦ TATA ORGANISASI</a></div>
      <div id="kbody"></div></section>`;
    const body = $('#kbody');
    if (tab === 'rantai') {
      body.innerHTML = `<p class="sub">Enam tangga sejajar dari pusat sampai desa. Garis tegak adalah garis komando; kotak putus-putus adalah forum tempat mereka bertemu. Arahkan kursor untuk menyorot, klik untuk rincian.</p>
        <div class="mapbar" role="group" aria-label="Pilih jalur">${S.cols.map(([k, l]) => `<button type="button" class="seg${UI.cols.includes(k) ? ' on' : ''}" data-col="${k}" style="--c:${VIZ.COLC[k]}">${esc(l)}</button>`).join('')}</div>
        <div class="kgrid"><div class="panel"><p class="scrollhint">⇆ geser diagram ke samping bila jalur dipilih lebih dari tiga</p><div class="scroll"><div class="vbox chainbox" id="chain"></div></div></div>
        <aside class="panel kdet" id="kdet"><div class="ph"><span>▤ RINCIAN</span><span>klik kotak atau forum</span></div><p class="note">Pilih satu kotak di diagram untuk melihat pemimpinnya, forumnya, dan halaman buku yang membahasnya.</p></aside></div>`;
      const det = $('#kdet');
      const showNode = (n) => {
        const col = S.cols.find((c) => c[0] === n[1]), lv = S.levels.find((l) => l[0] === n[2]);
        const fs = S.forums.filter((f) => f[3].includes(n[0]));
        const same = S.nodes.filter((m) => m[2] === n[2] && m[0] !== n[0]);
        det.innerHTML = `<div class="ph"><span style="color:${VIZ.COLC[n[1]]}">▤ ${esc(col[1])} · ${esc(lv[1])}</span><span></span></div>
          <h2 class="t" style="font-size:26px">${esc(n[3])}</h2><p><b>Pimpinan:</b> ${esc(n[4])}</p><p>${esc(n[5])}</p>
          ${fs.length ? `<div class="sec">FORUM</div>${fs.map((f) => `<p><b>${esc(f[2])}</b>: ${esc(f[4])}</p>`).join('')}` : ''}
          <div class="sec">SEJAJAR DI LAPIS INI</div><div class="btns">${same.map((m) => `<button type="button" class="chip" data-jump="${m[0]}" style="border-color:${VIZ.COLC[m[1]]}">${esc(m[3])}</button>`).join('')}</div>
          <div class="sec">SUMBER</div><div class="btns">${bk(n[6])}</div>`;
        $$('[data-jump]', det).forEach((x) => x.addEventListener('click', () => { const m = S.nodes.find((q) => q[0] === x.dataset.jump); if (!UI.cols.includes(m[1])) { UI.cols.push(m[1]); ch.setCols(UI.cols); $$('[data-col]').forEach((b) => b.classList.toggle('on', UI.cols.includes(b.dataset.col))); } ch.select(m[0]); showNode(m); }));
      };
      const showForum = (f) => {
        det.innerHTML = `<div class="ph"><span>◆ FORUM · ${esc(S.levels.find((l) => l[0] === f[1])[1])}</span><span></span></div><h2 class="t" style="font-size:26px">${esc(f[2])}</h2><p>${esc(f[4])}</p>
          <div class="sec">ANGGOTA</div><div class="btns">${f[3].map((id) => S.nodes.find((n) => n[0] === id)).filter(Boolean).map((m) => `<button type="button" class="chip" data-jump="${m[0]}" style="border-color:${VIZ.COLC[m[1]]}">${esc(m[4])}</button>`).join('')}</div>
          <div class="sec">SUMBER</div><div class="btns">${bk(f[5])}</div>`;
        $$('[data-jump]', det).forEach((x) => x.addEventListener('click', () => { const m = S.nodes.find((q) => q[0] === x.dataset.jump); ch.select(m[0]); showNode(m); }));
      };
      const ch = VIZ.chain($('#chain'), S, { cols: UI.cols, onNode: showNode, onForum: showForum });
      track(ch);
      $$('[data-col]').forEach((b) => b.addEventListener('click', () => {
        const k = b.dataset.col;
        UI.cols = UI.cols.includes(k) ? UI.cols.filter((x) => x !== k) : [...UI.cols, k];
        if (!UI.cols.length) UI.cols = [k];
        UI.cols = S.cols.map((c) => c[0]).filter((c) => UI.cols.includes(c));
        $$('[data-col]').forEach((x) => x.classList.toggle('on', UI.cols.includes(x.dataset.col)));
        ch.setCols(UI.cols);
      }));
    } else {
      const O = S.org;
      body.innerHTML = `<p class="sub">Bagan organisasi dari buku seri. Klik kotak untuk membuka atau menutup cabangnya; geser dan cubit untuk memperbesar.</p>
        <div class="mapbar" role="group" aria-label="Pilih bagan">${O.map((o) => `<button type="button" class="seg${UI.org === o.id ? ' on' : ''}" data-org="${o.id}">${esc(o.judul.toUpperCase())}</button>`).join('')}</div>
        <div class="kgrid"><div class="panel"><div class="ph"><span id="ojud"></span><span id="osrc"></span></div>
          <div class="otools"><button type="button" class="seg" data-oz="fit">⤢ PAS</button><button type="button" class="seg" data-oz="in">+</button><button type="button" class="seg" data-oz="out">−</button><button type="button" class="seg" data-oz="all">BUKA SEMUA</button><button type="button" class="seg" data-oz="list">☰ DAFTAR</button></div>
          <div class="vbox org" id="otree"></div><div id="olist" hidden></div></div>
        <aside class="panel kdet" id="odet"><div class="ph"><span>▤ RINCIAN</span><span></span></div><p class="note">Klik satu kotak untuk melihat keterangannya.</p></aside></div>`;
      let ot = null;
      const draw = () => {
        const o = O.find((x) => x.id === UI.org) || O[0];
        $('#ojud').textContent = '▦ ' + o.judul.toUpperCase() + ' · ' + o.sub;
        $('#osrc').innerHTML = bk(o.src);
        $('#olist').innerHTML = VIZ.orgList(o.root);
        ot = VIZ.orgTree($('#otree'), o.root, { height: innerWidth < 700 ? 440 : 560, onNode: (d) => {
          $('#odet').innerHTML = `<div class="ph"><span>▤ ${esc(o.judul.toUpperCase())}</span><span></span></div><h2 class="t" style="font-size:24px">${esc(d.n)}</h2>${d.s ? `<p>${esc(d.s)}</p>` : ''}${d.c ? `<div class="sec">MEMBAWAHI</div><ul>${d.c.map((x) => `<li>${esc(x.n)}${x.s ? ` <span class="note">· ${esc(x.s)}</span>` : ''}</li>`).join('')}</ul>` : ''}<div class="sec">SUMBER</div><div class="btns">${bk(d.h || o.src)}</div>`;
        } });
      };
      draw();
      $$('[data-org]').forEach((b) => b.addEventListener('click', () => { UI.org = b.dataset.org; $$('[data-org]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
      $$('[data-oz]').forEach((b) => b.addEventListener('click', () => {
        const k = b.dataset.oz;
        if (k === 'list') { const l = $('#olist'), t = $('#otree'); const show = l.hidden; l.hidden = !show; t.hidden = show; b.textContent = show ? '▦ BAGAN' : '☰ DAFTAR'; if (!show) ot.fit(); return; }
        if (k === 'fit') ot.fit(); else if (k === 'in') ot.zoom(1.25); else if (k === 'out') ot.zoom(0.8); else ot.expand(true);
      }));
    }
  };

  // ---------------------------------------------------------------- data analytics
  const METRICS = {
    tim: ['Jumlah tim', nf], tim_inti: ['TPP', nf], tim_daerah: ['TPD', nf], miskin: ['Kemiskinan %', (v) => n2(v) + '%'], pengangguran: ['Pengangguran %', (v) => n2(v) + '%'],
    tumbuh: ['Pertumbuhan %', (v) => n2(v) + '%'], kab_kota: ['Kab/kota', nf], kecamatan: ['Kecamatan', nf], desa: ['Desa', nf], kelurahan: ['Kelurahan', nf],
  };
  const NATREF = { miskin: 'Kemiskinan', pengangguran: 'Pengangguran terbuka', tumbuh: 'Pertumbuhan ekonomi' };
  VIEWS.data = () => {
    const T = totals();
    const goP = (k) => { location.hash = 'mandala-' + k; };
    const sel = (id, cur, keys) => `<select class="sel" id="${id}" aria-label="Pilih ukuran">${keys.map((k) => `<option value="${k}"${k === cur ? ' selected' : ''}>${esc(METRICS[k][0])}</option>`).join('')}</select>`;
    view.innerHTML = `<section class="wrap">
      <div class="eyebrow">// DATA · ANALITIK WILAYAH</div><h1 class="t">Data 32 provinsi</h1>
      <div class="kpis">${[['PROVINSI', T.provinsi], ['TPP', T.ti], ['TPD', T.td], ['KECAMATAN', CAT.prov.reduce((a, p) => a + p.kecamatan, 0)], ['DESA + KEL.', CAT.prov.reduce((a, p) => a + p.desa + p.kelurahan, 0)]].map(([l, v], i) => `<div class="kpi${i === 1 ? ' a' : ''}"><b>${nf(v)}</b><span>${l}</span></div>`).join('')}</div>
      <div class="panel" id="peringkat"><div class="ph"><span>▥ PERINGKAT PROVINSI</span><span>klik batang untuk dosir</span></div>
        <div class="mapbar" role="group" aria-label="Ukuran peringkat">${Object.keys(METRICS).map((k) => `<button type="button" class="seg${UI.metric === k ? ' on' : ''}" data-m="${k}">${esc(METRICS[k][0].toUpperCase())}</button>`).join('')}</div>
        <div class="vbox" id="rank"></div><p class="note" id="rnote"></p></div>
      <div class="grid2" style="margin-top:16px">
        <div class="panel"><div class="ph"><span>◈ MATRIKS INDIKATOR</span><span>ukuran titik = jumlah tim</span></div>
          <div class="axsel"><label>Sumbu X ${sel('sx', UI.sx, Object.keys(METRICS))}</label><label>Sumbu Y ${sel('sy', UI.sy, Object.keys(METRICS))}</label></div>
          <div class="vbox" id="scat"></div></div>
        <div class="panel"><div class="ph"><span>◔ KOMPOSISI PER SEKTOR</span><span>arahkan ke irisan</span></div>
          <div class="mapbar" role="group" aria-label="Ukuran komposisi">${['tim', 'tim_inti', 'tim_daerah', 'kecamatan', 'desa'].map((k) => `<button type="button" class="seg${UI.comp === k ? ' on' : ''}" data-c="${k}">${esc(METRICS[k][0].toUpperCase())}</button>`).join('')}</div>
          <div class="eco"><div class="vbox" id="comp"></div><div class="plegend col" id="compleg"></div></div></div>
      </div>
      <div class="panel" style="margin-top:16px"><div class="ph"><span>▦ BEBAN WILAYAH KERJA</span><span>luas kotak = jumlah wilayah</span></div>
        <div class="mapbar" role="group" aria-label="Ukuran treemap"><button type="button" class="seg${UI.tm === 'desa' ? ' on' : ''}" data-t="desa">DESA + KELURAHAN</button><button type="button" class="seg${UI.tm === 'kecamatan' ? ' on' : ''}" data-t="kecamatan">KECAMATAN</button></div>
        <div class="vbox" id="tree"></div></div>
      <p class="note">Sumber: lampiran daerah B–G (tim menurut Lampiran Jadwal v4-2, data wilayah Kepmendagri, indikator BPS Maret–Agustus 2026).</p>
    </section>`;
    const sekLabel = (p) => `${p.lampiran} ${p.singkat}`;
    const drawRank = () => {
      const [name, fmt] = METRICS[UI.metric];
      const nat = NATREF[UI.metric] && CAT.acuan.find((a) => a.indikator === NATREF[UI.metric]);
      track(VIZ.rank($('#rank'), { rows: CAT.prov.map((p) => ({ kode: p.kode, label: sekLabel(p), grup: p.grup, v: p[UI.metric], cad: p.status !== 'Aktif' })), name, fmt, ref: nat ? nat.nilai : null, refLabel: 'NASIONAL', onPick: goP,
        extra: (r) => { const p = PROV.get(r.kode); return `${esc(p.nama)} · sektor ${p.grup}`; }, aria: 'Peringkat provinsi menurut ' + name }));
      $('#rnote').textContent = nat ? `Garis putus-putus: nasional ${n2(nat.nilai)}% (${nat.periode}).` : '';
    };
    const drawScat = () => {
      const [xl, xf] = METRICS[UI.sx], [yl, yf] = METRICS[UI.sy];
      const xr = NATREF[UI.sx] && CAT.acuan.find((a) => a.indikator === NATREF[UI.sx]), yr = NATREF[UI.sy] && CAT.acuan.find((a) => a.indikator === NATREF[UI.sy]);
      track(VIZ.scatter($('#scat'), { rows: CAT.prov.map((p) => ({ kode: p.kode, label: `${p.lampiran} · ${p.nama}`, short: p.singkat, grup: p.grup, x: p[UI.sx], y: p[UI.sy], r: p.tim })), xLab: xl, yLab: yl, xFmt: xf, yFmt: yf, rLab: 'Jumlah tim', xTick: (v) => nf(v) + (NATREF[UI.sx] ? '%' : ''), yTick: (v) => nf(v) + (NATREF[UI.sy] ? '%' : ''),
        xRef: xr ? xr.nilai : null, yRef: yr ? yr.nilai : null, onPick: goP }));
    };
    const drawComp = () => {
      const data = Object.entries(SEKTOR).map(([g, n]) => ({ label: `${g} ${n}`, v: CAT.prov.filter((p) => p.grup === g && (UI.comp.startsWith('tim') ? p.status === 'Aktif' : true)).reduce((a, p) => a + p[UI.comp], 0), color: wcol(g), g }));
      track(VIZ.donut($('#comp'), { data, totalLabel: METRICS[UI.comp][0].toUpperCase(), max: 260, onPick: (d) => { UI.sektor = d.g; location.hash = 'mandala'; } }));
      $('#compleg').innerHTML = data.map((d) => `<span><i style="background:${d.color}"></i>${esc(d.label)} <b>${nf(d.v)}</b></span>`).join('');
    };
    const drawTree = () => {
      const k = UI.tm;
      track(VIZ.treemap($('#tree'), { name: k === 'desa' ? 'Desa + kelurahan' : 'Kecamatan', onPick: goP,
        groups: Object.entries(SEKTOR).map(([g, n]) => ({ name: n, grup: g, items: CAT.prov.filter((p) => p.grup === g).map((p) => ({ kode: p.kode, label: `${p.lampiran} · ${p.nama}`, short: p.singkat, v: k === 'desa' ? p.desa + p.kelurahan : p.kecamatan, tim: p.tim })) })),
        extra: (d) => `${d.tim} tim` }));
    };
    drawRank(); drawScat(); drawComp(); drawTree();
    $$('[data-m]').forEach((b) => b.addEventListener('click', () => { UI.metric = b.dataset.m; $$('[data-m]').forEach((x) => x.classList.toggle('on', x === b)); drawRank(); }));
    $$('[data-c]').forEach((b) => b.addEventListener('click', () => { UI.comp = b.dataset.c; $$('[data-c]').forEach((x) => x.classList.toggle('on', x === b)); drawComp(); }));
    $$('[data-t]').forEach((b) => b.addEventListener('click', () => { UI.tm = b.dataset.t; $$('[data-t]').forEach((x) => x.classList.toggle('on', x === b)); drawTree(); }));
    $('#sx').addEventListener('change', (e) => { UI.sx = e.target.value; drawScat(); });
    $('#sy').addEventListener('change', (e) => { UI.sy = e.target.value; drawScat(); });
  };

  // ---------------------------------------------------------------- pantau: government dashboards
  const PCOLS = [['karhutla', 'Karhutla'], ['inatews', 'Gempa'], ['cews', 'Iklim'], ['dwt', 'Cuaca jalan'], ['perlinsos', 'Perlinsos'], ['sekolahrakyat', 'Sekolah Rakyat'], ['kopdes', 'Kopdes'], ['knmp', 'Kampung Nelayan'], ['kp2mi', 'PMI'], ['bsps', 'BSPS'], ['sp2kp', 'Harga pangan'], ['bkpm', 'Investasi']];
  const loadCek = () => { try { return JSON.parse(localStorage.getItem('si-cek') || '{}'); } catch (e) { return {}; } };
  const saveCek = (o) => { try { localStorage.setItem('si-cek', JSON.stringify(o)); } catch (e) {} };
  VIEWS.pantau = async (arg) => {
    view.innerHTML = `<section class="wrap"><div class="boot"><div class="radar-boot"></div><p>MENGHUBUNGKAN DASBOR…</p></div></section>`;
    let X;
    try { X = await pantau(); } catch (e) { view.innerHTML = '<section class="wrap"><h1 class="t">Data dasbor gagal dimuat</h1><p class="sub">Periksa koneksi lalu muat ulang halaman.</p></section>'; return; }
    if (arg && PROV.has(arg)) UI.pprov = arg;
    const dmap = new Map(X.dasbor.map((d) => [d.id, d]));
    const inst = new Set(X.dasbor.map((d) => d.inst.split(' ·')[0])).size;
    const provs = CAT.prov.slice().sort((a, b) => a.lampiran.localeCompare(b.lampiran, 'id', { numeric: true }));
    const lh = CAT.books.find((b) => b.grup === 'H');
    view.innerHTML = `<section class="wrap">
      <div class="eyebrow">// PANTAU · DASBOR PEMERINTAH REAL TIME</div><h1 class="t">Pantau situasi</h1>
      <p class="sub">${X.dasbor.length} dasbor resmi kementerian dan lembaga, dihimpun Bagian Risdikti dalam <b>Real Time Government</b> dan divalidasi instansi terkait. Pakai dengan pola cek, jawab, catat: cek sebelum berangkat, jawab warga dengan data dan jalur resmi, catat angka beserta waktunya.</p>
      <div class="kpis">${[['DASBOR', X.dasbor.length], ['INSTANSI', inst], ['KELOMPOK', X.kelompok.length], ['PROVINSI DIPETAKAN', Object.keys(X.prov).length]].map(([l, v], i) => `<div class="kpi${i === 0 ? ' a' : ''}"><b>${nf(v)}</b><span>${l}</span></div>`).join('')}</div>
      <div class="btns">${ext(X.sumber.url, '▸ REAL TIME GOVERNMENT ↗', 'btn amb')}${lh ? `<a class="btn" href="#baca-${lh.slug}">▸ BACA LAMPIRAN H</a>` : ''}<a class="btn" href="#mandala">▸ DOSIR PROVINSI</a></div>
    </section>
    <section class="wrap"><div class="panel"><div class="ph"><span>◉ PAPAN DASBOR</span><span id="pnote">pilih provinsi untuk menyorot prioritas</span></div>
      <div class="axsel"><label>Provinsi <select class="sel" id="pp" aria-label="Sorot provinsi"><option value="">Semua provinsi</option>${provs.map((p) => `<option value="${p.kode}"${UI.pprov === p.kode ? ' selected' : ''}>${esc(p.lampiran)} · ${esc(p.nama)}</option>`).join('')}</select></label></div>
      <div class="tabs" role="group" aria-label="Saring kelompok"><button type="button" class="seg${UI.pk === 'all' ? ' on' : ''}" data-pk="all">SEMUA</button>${X.kelompok.map(([k, n]) => `<button type="button" class="seg${UI.pk === k ? ' on' : ''}" data-pk="${k}">${esc(n.toUpperCase())}</button>`).join('')}</div>
      <div class="dgrid" id="dgrid"></div></div></section>
    <section class="wrap grid2">
      <div class="panel"><div class="ph"><span>☑ CEK SEBELUM BERANGKAT</span><span id="cekn"></span></div><div id="cek"></div>
        <div class="btns" style="margin-top:10px"><button type="button" class="btn" id="cekreset">↺ KOSONGKAN</button></div>
        <p class="note">Centang tersimpan di peramban ini saja. Versi cetak ada di Lampiran A, Lembar 1B, dan Lampiran H, Bagian 03.</p></div>
      <div class="panel"><div class="ph"><span>⚠ ATURAN PAKAI</span><span>baca sebelum membuka dasbor di depan warga</span></div>
        <div class="hl" style="grid-template-columns:1fr">${X.etika.map(([a, b]) => `<div><b>${esc(a)}</b><p>${esc(b)}</p></div>`).join('')}</div></div>
    </section>
    <section class="wrap"><div class="sec">WARGA BERTANYA · DARI PERTANYAAN KE DASBOR DAN RUTE</div>
      <div class="tbwrap"><table class="tb"><thead><tr><th>Warga bertanya</th><th>Dasbor</th><th>Yang dilakukan tim</th><th>Rute</th></tr></thead><tbody>${X.skenario.map(([q, id, a, r]) => { const d = dmap.get(id); return `<tr><td>“${esc(q)}”</td><td>${ext(d.url, esc(d.nama) + ' ↗', 'lnk')}<br><span class="note">${esc(d.inst)}</span></td><td>${esc(a)}</td><td style="font-family:var(--hud);color:var(--amb)">${esc(r)}</td></tr>`; }).join('')}</tbody></table></div>
      <p class="note">Rute merujuk tabel <i>Ke mana untuk apa</i> di setiap dosir provinsi.</p></section>
    <section class="wrap"><div class="panel"><div class="ph"><span>▦ MATRIKS PRIORITAS 32 PROVINSI</span><span>klik baris untuk menyorot · ● disebut di lampiran · ○ dasar semua provinsi</span></div>
      <div class="scroll"><table class="pmx"><thead><tr><th>Provinsi</th>${PCOLS.map(([, n]) => `<th>${esc(n)}</th>`).join('')}</tr></thead><tbody>${provs.map((p) => { const r = X.matriks[p.kode] || {};
        return `<tr data-pc="${p.kode}" tabindex="0"${UI.pprov === p.kode ? ' class="on"' : ''}><td><span class="pl">${esc(p.lampiran)}</span> ${esc(p.nama)}</td>${PCOLS.map(([c]) => `<td>${r[c] === 1 ? '<i class="pd"></i>' : r[c] === 0 ? '<i class="pd o"></i>' : ''}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div></div></section>`;
    const drawCards = () => {
      const pr = UI.pprov && X.prov[UI.pprov] ? new Map(X.prov[UI.pprov].map(([id, why, when]) => [id, [why, when]])) : null;
      const p = UI.pprov ? PROV.get(UI.pprov) : null;
      let ds = X.dasbor.filter((d) => UI.pk === 'all' || d.k === UI.pk);
      if (pr) ds = ds.slice().sort((a, b) => (pr.has(b.id) ? 1 : 0) - (pr.has(a.id) ? 1 : 0));
      $('#pnote').textContent = p ? `${pr.size} dasbor prioritas untuk ${p.nama}` : 'pilih provinsi untuk menyorot prioritas';
      $('#dgrid').innerHTML = ds.map((d) => { const w = pr && pr.get(d.id); const c = X.cuplikan[d.id];
        return `<article class="dcard${w ? ' pri' : pr ? ' dim' : ''}"><div class="dh"><span class="tag">${esc(d.inst)}</span>${w ? '<span class="tag warn">PRIORITAS</span>' : ''}</div>
          <h3>${esc(d.nama)}</h3><p>${esc(d.guna)}</p>${w ? `<p class="why">▸ ${esc(p.singkat || p.nama)}: ${esc(w[0])}</p>` : ''}
          <dl><dt>KAPAN</dt><dd>${esc(d.kapan)}</dd><dt>BATAS</dt><dd>${esc(d.batas)}</dd></dl>
          ${c ? `<div class="snap">${c.angka.slice(0, 6).map(([a, b]) => `<div><b>${esc(b)}</b><span>${esc(a)}</span></div>`).join('')}<small>cuplikan ${esc(c.waktu)}</small></div>` : ''}
          ${ext(d.url, `BUKA ↗ <small>${esc(domain(d.url))}</small>`)}</article>`; }).join('');
    };
    const drawCek = () => {
      const st = loadCek(); let n = 0;
      const ph = [...new Set(X.cek.map((c) => c[0]))];
      $('#cek').innerHTML = ph.map((f) => `<div class="cph">${esc(f)}</div><ul class="cek">${X.cek.map((c, i) => [c, i]).filter(([c]) => c[0] === f).map(([[, t, id], i]) => { const on = !!st[i]; if (on) n++; const d = id && dmap.get(id);
        return `<li class="${on ? 'done' : ''}"><label><input type="checkbox" data-ci="${i}"${on ? ' checked' : ''}><span>${esc(t)}${d ? ` · ${ext(d.url, esc(d.nama) + ' ↗', 'lnk')}` : ''}</span></label></li>`; }).join('')}</ul>`).join('');
      $('#cekn').textContent = `${n} dari ${X.cek.length} beres`;
      $$('#cek input').forEach((b) => b.addEventListener('change', () => { const o = loadCek(); o[b.dataset.ci] = b.checked; saveCek(o); drawCek(); }));
    };
    drawCards(); drawCek();
    $('#pp').addEventListener('change', (e) => { UI.pprov = e.target.value; $$('.pmx tr[data-pc]').forEach((r) => r.classList.toggle('on', r.dataset.pc === UI.pprov)); drawCards(); });
    $$('[data-pk]').forEach((b) => b.addEventListener('click', () => { UI.pk = b.dataset.pk; $$('[data-pk]').forEach((x) => x.classList.toggle('on', x === b)); drawCards(); }));
    $('#cekreset').addEventListener('click', () => { saveCek({}); drawCek(); });
    const pick = (tr) => { UI.pprov = tr.dataset.pc; $('#pp').value = UI.pprov; $$('.pmx tr[data-pc]').forEach((r) => r.classList.toggle('on', r === tr)); drawCards(); $('#dgrid').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); };
    $$('.pmx tr[data-pc]').forEach((tr) => { tr.addEventListener('click', () => pick(tr)); tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') pick(tr); }); });
  };

  // ---------------------------------------------------------------- intel search
  VIEWS.intel = () => {
    view.innerHTML = `<section class="wrap">
      <div class="eyebrow">// INTEL · PENCARIAN TEKS</div><h1 class="t">Cari di seluruh buku</h1>
      <p class="sub">Ketik nama tempat, pejabat, istilah, atau masalah. Pencarian membaca teks semua ${nf(totals().halaman)} halaman. Hasil membuka buku tepat di halamannya.</p>
      <form class="sbox" id="sf"><input id="q" type="search" placeholder="contoh: Babinsa, Dana Desa, Luwu Utara" value="${esc(UI.q)}" autocomplete="off" aria-label="Kata kunci"><button class="btn amb" type="submit">▸ CARI</button></form>
      <div class="tabs" style="margin-top:12px" role="group" aria-label="Saring buku"><button class="seg${UI.qf === 'all' ? ' on' : ''}" data-qf="all">SEMUA</button><button class="seg${UI.qf === 'Inti' ? ' on' : ''}" data-qf="Inti">BUKU INTI</button><button class="seg${UI.qf === 'A' ? ' on' : ''}" data-qf="A">LAMPIRAN A</button><button class="seg${UI.qf === 'H' ? ' on' : ''}" data-qf="H">LAMPIRAN H</button>${Object.keys(SEKTOR).map((g) => `<button class="seg${UI.qf === g ? ' on' : ''}" data-qf="${g}">${g}</button>`).join('')}</div>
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
    if (location.hash.slice(1).replace(/-h\d+$/, '') !== 'baca-' + slug) return; // navigated away meanwhile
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
    const m = h.match(/^(baca|mandala|komando|pantau)-(.+)$/);
    if (m) { name = m[1]; arg = m[2]; }
    OBS.forEach((o) => { try { (o.disconnect || o.stop).call(o); } catch (e) {} }); OBS = [];
    if (name !== 'baca') { if (RD && RD.io) RD.io.disconnect(); RD = null; clearHits(); }
    document.body.classList.toggle('reading', name === 'baca');
    const fn = VIEWS[name] || VIEWS.puskodal;
    let nav = name;
    if (name === 'baca') { const b = BOOK.get(arg.replace(/-h\d+$/, '')); nav = b && b.prov ? 'mandala' : b && b.grup === 'H' ? 'pantau' : 'doktrin'; }
    $$('#nav a').forEach((a) => { const on = a.dataset.r === nav; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const before = RD && RD.slug;
    fn(arg);
    if (name !== 'baca' || !before) { scrollTo(0, 0); view.focus({ preventScroll: true }); }
  }
  addEventListener('hashchange', route);
  boot();
}

/* Soedirman Intelligence: interactive charts and diagrams (D3 v7). Exposes window.VIZ. */
{
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DUR = reduce ? 0 : 650;
  const NF2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const NF = new Intl.NumberFormat('id-ID');
  const tipEl = () => document.getElementById('tip');
  function tip(ev, html) {
    const t = tipEl(); t.innerHTML = html; t.style.opacity = '1';
    const w = t.offsetWidth, h = t.offsetHeight;
    let x = ev.clientX + 16, y = ev.clientY + 14;
    if (x + w > innerWidth - 8) x = ev.clientX - w - 12;
    if (y + h > innerHeight - 8) y = ev.clientY - h - 12;
    t.style.left = x + 'px'; t.style.top = y + 'px';
  }
  const untip = () => { tipEl().style.opacity = '0'; };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wcol = (g) => `var(--w${g})`;
  // redraw a chart whenever its box changes width; returns the observer so views can drop it
  function responsive(el, draw) {
    if (el.__obs) el.__obs.disconnect();
    let w0 = -1;
    const run = () => { const w = el.clientWidth; if (w && Math.abs(w - w0) > 4) { w0 = w; draw(w); } };
    const obs = new ResizeObserver(run); obs.observe(el); el.__obs = obs; run();
    return obs;
  }

  // ------------------------------------------------------------------ ranking bars
  function rank(el, o) {
    return responsive(el, (W) => {
      const rows = o.rows.slice().sort((a, b) => b.v - a.v || a.label.localeCompare(b.label));
      const rh = 20, mt = o.ref != null ? 26 : 8, mr = 70;
      const ml = Math.min(W * 0.42, Math.max(90, d3.max(rows, (r) => r.label.length) * 7.6 + 16));
      const H = mt + rows.length * rh + 8;
      const max = d3.max(rows, (r) => r.v) * 1.04 || 1;
      const x = d3.scaleLinear().domain([0, Math.max(max, o.ref || 0)]).range([0, W - ml - mr]);
      const svg = d3.select(el).selectAll('svg').data([0]).join('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', o.aria || 'Peringkat provinsi');
      svg.selectAll('*').remove();
      const g = svg.append('g');
      const row = g.selectAll('g').data(rows).join('g').attr('class', 'vr').attr('transform', (r, i) => `translate(0,${mt + i * rh})`).style('cursor', 'pointer')
        .on('mousemove', (ev, r) => tip(ev, `<b>${esc(r.label)}</b>${esc(o.name)}: ${esc(o.fmt(r.v))}${o.extra ? '<br>' + o.extra(r) : ''}<br>▸ klik untuk dosir`))
        .on('mouseleave', untip).on('click', (ev, r) => { untip(); o.onPick && o.onPick(r.kode); });
      row.append('rect').attr('class', 'hit').attr('x', 0).attr('y', 0).attr('width', W).attr('height', rh).attr('fill', 'transparent');
      row.append('text').attr('class', 'vl').attr('x', ml - 8).attr('y', rh / 2 + 4).attr('text-anchor', 'end').text((r) => r.label);
      row.append('rect').attr('x', ml).attr('y', 3).attr('height', rh - 6).attr('width', 0).style('fill', (r) => wcol(r.grup)).style('fill-opacity', (r) => r.cad ? 0.35 : 0.9)
        .transition().duration(DUR).delay((r, i) => (reduce ? 0 : i * 12)).attr('width', (r) => Math.max(2, x(r.v)));
      row.append('text').attr('class', 'vv').attr('x', (r) => ml + x(r.v) + 6).attr('y', rh / 2 + 4).text((r) => o.fmt(r.v));
      if (o.ref != null) {
        g.append('line').attr('class', 'ref').attr('x1', ml + x(o.ref)).attr('x2', ml + x(o.ref)).attr('y1', mt - 6).attr('y2', H - 4);
        g.append('text').attr('class', 'reft').attr('x', ml + x(o.ref)).attr('y', mt - 10).attr('text-anchor', 'middle').text(`${o.refLabel} ${o.fmt(o.ref)}`);
      }
    });
  }

  // ------------------------------------------------------------------ bubble scatter
  function scatter(el, o) {
    return responsive(el, (W) => {
      const H = Math.max(300, Math.min(460, W * 0.62)), m = { t: 16, r: 18, b: 42, l: 48 };
      const xs = o.rows.map((r) => r.x).concat(o.xRef != null ? [o.xRef] : []), ys = o.rows.map((r) => r.y).concat(o.yRef != null ? [o.yRef] : []);
      const pad = (a, b) => (b - a) * 0.08 || 1;
      const x = d3.scaleLinear().domain([d3.min(xs) - pad(d3.min(xs), d3.max(xs)), d3.max(xs) + pad(d3.min(xs), d3.max(xs))]).range([m.l, W - m.r]).nice();
      const y = d3.scaleLinear().domain([d3.min(ys) - pad(d3.min(ys), d3.max(ys)), d3.max(ys) + pad(d3.min(ys), d3.max(ys))]).range([H - m.b, m.t]).nice();
      const r = d3.scaleSqrt().domain([0, d3.max(o.rows, (d) => d.r) || 1]).range([4, Math.max(10, W / 45)]);
      const svg = d3.select(el).selectAll('svg').data([0]).join('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', o.aria || 'Sebaran provinsi');
      svg.selectAll('*').remove();
      svg.append('g').attr('class', 'grid').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(W < 480 ? 4 : 8).tickSize(-(H - m.t - m.b)).tickFormat(''));
      svg.append('g').attr('class', 'grid').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(-(W - m.l - m.r)).tickFormat(''));
      svg.append('g').attr('class', 'ax').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(W < 480 ? 4 : 8).tickFormat(o.xTick || o.xFmt));
      svg.append('g').attr('class', 'ax').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat(o.yTick || o.yFmt));
      svg.append('text').attr('class', 'axt').attr('x', W - m.r).attr('y', H - 6).attr('text-anchor', 'end').text(o.xLab + ' →');
      svg.append('text').attr('class', 'axt').attr('x', m.l + 6).attr('y', m.t + 10).text('↑ ' + o.yLab);
      if (o.xRef != null) svg.append('line').attr('class', 'ref').attr('x1', x(o.xRef)).attr('x2', x(o.xRef)).attr('y1', m.t).attr('y2', H - m.b);
      if (o.yRef != null) {
        svg.append('line').attr('class', 'ref').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(o.yRef)).attr('y2', y(o.yRef));
        svg.append('text').attr('class', 'reft').attr('x', W - m.r - 4).attr('y', y(o.yRef) - 5).attr('text-anchor', 'end').text('NASIONAL');
      }
      const dots = svg.append('g').selectAll('circle').data(o.rows.slice().sort((a, b) => b.r - a.r)).join('circle')
        .attr('class', 'dot').attr('cx', (d) => x(d.x)).attr('cy', (d) => y(d.y)).attr('r', 0)
        .style('fill', (d) => wcol(d.grup)).style('cursor', 'pointer')
        .on('mousemove', (ev, d) => tip(ev, `<b>${esc(d.label)}</b>${esc(o.xLab)}: ${esc(o.xFmt(d.x))}<br>${esc(o.yLab)}: ${esc(o.yFmt(d.y))}<br>${esc(o.rLab)}: ${esc(NF.format(d.r))}<br>▸ klik untuk dosir`))
        .on('mouseleave', untip).on('click', (ev, d) => { untip(); o.onPick && o.onPick(d.kode); });
      dots.transition().duration(DUR).attr('r', (d) => r(d.r));
      const lab = o.rows.filter((d) => d.r >= d3.quantile(o.rows.map((q) => q.r).sort(d3.ascending), 0.92) || d.y === d3.max(o.rows, (q) => q.y) || d.x === d3.max(o.rows, (q) => q.x) || d.y === d3.min(o.rows, (q) => q.y));
      svg.append('g').selectAll('text').data(lab).join('text').attr('class', 'dl').attr('x', (d) => x(d.x) + r(d.r) + 3).attr('y', (d) => y(d.y) + 4).text((d) => d.short);
    });
  }

  // ------------------------------------------------------------------ treemap
  function treemap(el, o) {
    return responsive(el, (W) => {
      const H = Math.max(320, Math.min(480, W * 0.55));
      const root = d3.hierarchy({ children: o.groups.map((g) => ({ name: g.name, grup: g.grup, children: g.items })) }).sum((d) => d.v || 0).sort((a, b) => b.value - a.value);
      d3.treemap().size([W, H]).paddingOuter(3).paddingTop((d) => (d.depth === 1 ? 18 : 0)).paddingInner(2).round(true)(root);
      const svg = d3.select(el).selectAll('svg').data([0]).join('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', o.aria || 'Treemap wilayah kerja');
      svg.selectAll('*').remove();
      const grp = svg.selectAll('g.tg').data(root.children).join('g').attr('class', 'tg');
      grp.append('rect').attr('x', (d) => d.x0).attr('y', (d) => d.y0).attr('width', (d) => d.x1 - d.x0).attr('height', (d) => d.y1 - d.y0).style('fill', 'none').style('stroke', (d) => wcol(d.data.grup)).style('stroke-opacity', 0.6);
      grp.append('text').attr('class', 'tgl').attr('x', (d) => d.x0 + 5).attr('y', (d) => d.y0 + 13).text((d) => (d.x1 - d.x0 > 70 ? `${d.data.grup} · ${d.data.name.toUpperCase()}` : d.data.grup)).style('fill', (d) => wcol(d.data.grup));
      const leaf = svg.selectAll('g.tl').data(root.leaves()).join('g').attr('class', 'tl').style('cursor', 'pointer')
        .on('mousemove', (ev, d) => tip(ev, `<b>${esc(d.data.label)}</b>${esc(o.name)}: ${esc(NF.format(d.value))}${o.extra ? '<br>' + o.extra(d.data) : ''}<br>▸ klik untuk dosir`))
        .on('mouseleave', untip).on('click', (ev, d) => { untip(); o.onPick && o.onPick(d.data.kode); });
      leaf.append('rect').attr('x', (d) => d.x0).attr('y', (d) => d.y0).attr('width', (d) => d.x1 - d.x0).attr('height', (d) => d.y1 - d.y0)
        .style('fill', (d) => wcol(d.parent.data.grup)).style('fill-opacity', 0).transition().duration(DUR).style('fill-opacity', 0.55);
      leaf.filter((d) => d.x1 - d.x0 > 46 && d.y1 - d.y0 > 26).append('text').attr('class', 'tll').attr('x', (d) => d.x0 + 5).attr('y', (d) => d.y0 + 15).text((d) => d.data.short);
      leaf.filter((d) => d.x1 - d.x0 > 46 && d.y1 - d.y0 > 40).append('text').attr('class', 'tlv').attr('x', (d) => d.x0 + 5).attr('y', (d) => d.y0 + 30).text((d) => NF.format(d.value));
    });
  }

  // ------------------------------------------------------------------ donut
  function donut(el, o) {
    return responsive(el, (W) => {
      const S = Math.min(W, o.max || 300), R = S / 2 - 6, total = d3.sum(o.data, (d) => d.v);
      const svg = d3.select(el).selectAll('svg').data([0]).join('svg').attr('width', S).attr('height', S).attr('role', 'img').attr('aria-label', o.aria || 'Komposisi');
      svg.selectAll('*').remove();
      const g = svg.append('g').attr('transform', `translate(${S / 2},${S / 2})`);
      const arc = d3.arc().innerRadius(R * 0.62).outerRadius(R).padAngle(0.012);
      const arcH = d3.arc().innerRadius(R * 0.6).outerRadius(R + 5).padAngle(0.012);
      const c1 = g.append('text').attr('class', 'dv').attr('text-anchor', 'middle').attr('y', 4);
      const c2 = g.append('text').attr('class', 'dk').attr('text-anchor', 'middle').attr('y', 24);
      const reset = () => { c1.text(o.center != null ? o.center : (o.fmt ? o.fmt(total) : NF.format(total))); c2.text(o.totalLabel || 'TOTAL'); };
      reset();
      g.selectAll('path').data(d3.pie().sort(null).value((d) => d.v)(o.data)).join('path').attr('d', arc).style('fill', (d) => d.data.color).style('stroke', 'var(--panel)').style('stroke-width', 1.5).style('cursor', o.onPick ? 'pointer' : 'default')
        .on('mouseenter', function (ev, d) { d3.select(this).attr('d', arcH); c1.text(o.fmt ? o.fmt(d.data.v) : NF.format(d.data.v)); c2.text(`${d.data.label.toUpperCase()} · ${NF2.format(100 * d.data.v / total)}%`); })
        .on('mouseleave', function () { d3.select(this).attr('d', arc); reset(); })
        .on('click', (ev, d) => o.onPick && o.onPick(d.data));
    });
  }

  // ------------------------------------------------------------------ parliament hemicycle
  function hemicycle(el, o) {
    return responsive(el, (W) => {
      const parties = o.parties, N = d3.sum(parties, (p) => p[1]);
      const H = Math.min(W * 0.55, 300), R = Math.min(W / 2 - 8, H - 30), r0 = R * 0.38;
      const rows = Math.max(3, Math.round(Math.sqrt(N / 4.5)));
      const radii = d3.range(rows).map((i) => r0 + (R - r0) * (i + 0.5) / rows);
      const tot = d3.sum(radii);
      let counts = radii.map((rr) => Math.round(N * rr / tot));
      counts[rows - 1] += N - d3.sum(counts);
      const seats = [];
      radii.forEach((rr, i) => { const n = counts[i]; for (let k = 0; k < n; k++) { const a = Math.PI * (n === 1 ? 0.5 : k / (n - 1)); seats.push({ a, x: -rr * Math.cos(a), y: -rr * Math.sin(a) }); } });
      seats.sort((p, q) => p.a - q.a || q.x * q.x + q.y * q.y - (p.x * p.x + p.y * p.y));
      let i = 0; parties.forEach((p, pi) => { for (let k = 0; k < p[1]; k++) seats[i++].p = pi; });
      const dot = Math.max(2.5, Math.min(9, ((R - r0) / rows) * 0.36));
      const svg = d3.select(el).selectAll('svg').data([0]).join('svg').attr('width', W).attr('height', H + 10).attr('role', 'img').attr('aria-label', `Kursi DPRD, ${N} kursi`);
      svg.selectAll('*').remove();
      const g = svg.append('g').attr('transform', `translate(${W / 2},${H})`);
      const cs = g.selectAll('circle').data(seats).join('circle').attr('cx', (s) => s.x).attr('cy', (s) => s.y).attr('r', 0)
        .style('fill', (s) => parties[s.p][2]).style('cursor', 'pointer')
        .on('mousemove', (ev, s) => { const p = parties[s.p]; focus(s.p); tip(ev, `<b>${esc(p[0])}</b>${p[1]} kursi · ${NF2.format(100 * p[1] / N)}%`); })
        .on('mouseleave', () => { focus(null); untip(); });
      cs.transition().duration(DUR).delay((s, k) => (reduce ? 0 : k * 4)).attr('r', dot);
      g.append('text').attr('class', 'hv').attr('text-anchor', 'middle').attr('y', -6).text(N);
      g.append('text').attr('class', 'hk').attr('text-anchor', 'middle').attr('y', 8).text('KURSI');
      function focus(pi) { cs.style('opacity', (s) => (pi == null || s.p === pi ? 1 : 0.18)); if (o.legend) o.legend.querySelectorAll('[data-pi]').forEach((x) => x.classList.toggle('on', +x.dataset.pi === pi)); }
      if (o.legend) o.legend.querySelectorAll('[data-pi]').forEach((x) => { x.onmouseenter = () => focus(+x.dataset.pi); x.onmouseleave = () => focus(null); x.onfocus = () => focus(+x.dataset.pi); x.onblur = () => focus(null); });
    });
  }

  // ------------------------------------------------------------------ line with reference
  function line(el, o) {
    return responsive(el, (W) => {
      const H = 200, m = { t: 22, r: 16, b: 30, l: 40 };
      const d = o.data;
      const x = d3.scalePoint().domain(d.map((p, i) => i)).range([m.l, W - m.r]).padding(0.3);
      const vals = d.map((p) => p.v).concat(o.ref != null ? [o.ref] : []);
      const y = d3.scaleLinear().domain([Math.min(0, d3.min(vals)), d3.max(vals) * 1.15]).nice().range([H - m.b, m.t]);
      const svg = d3.select(el).selectAll('svg').data([0]).join('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', o.aria || 'Tren');
      svg.selectAll('*').remove();
      svg.append('g').attr('class', 'grid').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W - m.l - m.r)).tickFormat(''));
      svg.append('g').attr('class', 'ax').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((v) => NF.format(v) + '%'));
      svg.append('g').attr('class', 'ax').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickFormat((i) => d[i].label));
      if (o.ref != null) { svg.append('line').attr('class', 'ref').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(o.ref)).attr('y2', y(o.ref)); svg.append('text').attr('class', 'reft').attr('x', m.l + 6).attr('y', y(o.ref) + 15).text(o.refLabel + ' ' + NF2.format(o.ref) + '%'); }
      const path = svg.append('path').datum(d).attr('fill', 'none').style('stroke', 'var(--g)').attr('stroke-width', 2.5).attr('d', d3.line().x((p, i) => x(i)).y((p) => y(p.v)));
      if (!reduce) { const L = path.node().getTotalLength(); path.attr('stroke-dasharray', L).attr('stroke-dashoffset', L).transition().duration(900).attr('stroke-dashoffset', 0); }
      svg.append('g').selectAll('circle').data(d).join('circle').attr('cx', (p, i) => x(i)).attr('cy', (p) => y(p.v)).attr('r', 5)
        .style('fill', (p) => (p.hi ? 'var(--amb)' : 'var(--g)')).style('stroke', 'var(--panel)').attr('stroke-width', 2)
        .on('mousemove', (ev, p) => tip(ev, `<b>${esc(p.label)}</b>${NF2.format(p.v)}%${o.ref != null ? ` · nasional ${NF2.format(o.ref)}%` : ''}`)).on('mouseleave', untip);
      svg.append('g').selectAll('text').data(d).join('text').attr('class', 'pv').attr('x', (p, i) => x(i)).attr('y', (p) => y(p.v) - 10).attr('text-anchor', 'middle').text((p) => NF2.format(p.v));
    });
  }

  // ------------------------------------------------------------------ parallel chain of command
  const COLC = { sipil: 'var(--amb)', tni: 'var(--g)', polri: 'var(--cy)', jaksa: 'var(--wE)', kemenag: 'var(--wG)', damping: 'var(--wF)' };
  function chain(el, S, o) {
    const state = { cols: new Set(o.cols || ['sipil', 'tni', 'polri']), sel: null };
    const byId = new Map(S.nodes.map((n) => [n[0], n]));
    let obs = null;
    function draw() {
      if (obs) obs.disconnect();
      obs = responsive(el, (Wc) => {
        const cols = S.cols.filter((c) => state.cols.has(c[0]));
        const lv = S.levels.filter(([k]) => k !== 'korem' || state.cols.has('tni'));
        const narrow = Wc < 560, lw = narrow ? 62 : 104;
        const W = Math.max(Wc, lw + 8 + cols.length * (narrow ? 96 : 150)), cw = (W - lw - 8) / cols.length;
        const SHORT = { pusat: 'PUSAT', provinsi: 'PROV', korem: 'KOREM', kab: 'KAB', kec: 'KEC', desa: 'DESA', rt: 'RT/RW' };
        const RH = { korem: 62, rt: 78 }, rowH = (k) => RH[k] || 96, top = 40;
        const ys = {}; let acc = top; lv.forEach(([k]) => { ys[k] = acc; acc += rowH(k); });
        const H = acc + 10, nw = Math.min(cw - (narrow ? 10 : 18), 210), nh = narrow ? 38 : 46;
        const pos = (n) => { const ci = cols.findIndex((c) => c[0] === n[1]); return ci < 0 || ys[n[2]] == null ? null : { x: lw + ci * cw + cw / 2, y: ys[n[2]] + rowH(n[2]) / 2 }; };
        d3.select(el).selectAll('*').remove();
        const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Diagram rantai komando paralel').attr('class', 'chainsvg');
        const defs = svg.append('defs');
        defs.append('marker').attr('id', 'arw').attr('viewBox', '0 0 10 10').attr('refX', 9).attr('refY', 5).attr('markerWidth', 7).attr('markerHeight', 7).attr('orient', 'auto-start-reverse').append('path').attr('d', 'M0,0L10,5L0,10z').style('fill', 'var(--dim)');
        // level bands
        lv.forEach(([k, l], i) => {
          svg.append('rect').attr('x', 0).attr('y', ys[k]).attr('width', W).attr('height', rowH(k)).style('fill', i % 2 ? 'transparent' : 'var(--panel2)').style('opacity', 0.7);
          svg.append('text').attr('class', 'lvl').attr('x', narrow ? 6 : 10).attr('y', ys[k] + rowH(k) / 2 + 4).text(narrow ? SHORT[k] : l);
        });
        cols.forEach((c, i) => {
          svg.append('text').attr('class', 'colh').attr('x', lw + i * cw + cw / 2).attr('y', 24).attr('text-anchor', 'middle').style('fill', COLC[c[0]]).text(narrow ? c[1].split(' ').slice(-1)[0] : c[1]);
          svg.append('line').attr('x1', lw + i * cw + 10).attr('x2', lw + (i + 1) * cw - 10).attr('y1', 32).attr('y2', 32).style('stroke', COLC[c[0]]).attr('stroke-width', 2);
        });
        // command lines inside each column
        const gl = svg.append('g');
        cols.forEach((c) => {
          const ns = S.nodes.filter((n) => n[1] === c[0]).map((n) => [n, pos(n)]).filter(([, p]) => p).sort((a, b) => a[1].y - b[1].y);
          for (let i = 1; i < ns.length; i++) {
            const a = ns[i - 1], b = ns[i];
            gl.append('line').attr('class', 'cmd').attr('data-a', a[0][0]).attr('data-b', b[0][0]).attr('x1', a[1].x).attr('x2', b[1].x).attr('y1', a[1].y + nh / 2).attr('y2', b[1].y - nh / 2 - 2).style('stroke', COLC[c[0]]).attr('marker-end', 'url(#arw)');
          }
        });
        // forums
        const gf = svg.append('g');
        S.forums.forEach((f) => {
          const ps = f[3].map((id) => byId.get(id)).map((n) => n && pos(n)).filter(Boolean);
          if (ps.length < 2) return;
          const x0 = d3.min(ps, (p) => p.x) - nw / 2 - 6, x1 = d3.max(ps, (p) => p.x) + nw / 2 + 6, y = ys[f[1]] + 4;
          const g = gf.append('g').attr('class', 'forum').attr('data-f', f[0]).style('cursor', 'pointer')
            .on('mousemove', (ev) => { hl(null, f); tip(ev, `<b>${esc(f[2])}</b>${esc(f[4])}`); }).on('mouseleave', () => { hl(state.sel); untip(); })
            .on('click', () => o.onForum && o.onForum(f));
          g.append('rect').attr('x', x0).attr('y', y).attr('width', x1 - x0).attr('height', rowH(f[1]) - 8).attr('rx', 6);
          if (!narrow) g.append('text').attr('class', 'ft').attr('x', x1 - 8).attr('y', y + 12).attr('text-anchor', 'end').text('◆ ' + f[2].toUpperCase());
        });
        // nodes
        const gn = svg.append('g');
        S.nodes.forEach((n) => {
          const p = pos(n); if (!p) return;
          const g = gn.append('g').attr('class', 'nd').attr('data-id', n[0]).attr('transform', `translate(${p.x - nw / 2},${p.y - nh / 2})`).attr('tabindex', 0).attr('role', 'button').attr('aria-label', `${n[3]}: ${n[4]}`).style('cursor', 'pointer')
            .on('mouseenter', () => hl(n[0])).on('mouseleave', () => hl(state.sel))
            .on('click', () => { state.sel = n[0]; hl(n[0]); o.onNode && o.onNode(n); })
            .on('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); state.sel = n[0]; hl(n[0]); o.onNode && o.onNode(n); } });
          g.append('rect').attr('width', nw).attr('height', nh).attr('rx', 3).style('stroke', COLC[n[1]]);
          g.append('rect').attr('width', 4).attr('height', nh).style('fill', COLC[n[1]]).style('stroke', 'none');
          const cut = (t, px) => { const k = Math.floor((nw - 18) / px); return t.length > k ? t.slice(0, k - 1) + '…' : t; };
          if (narrow) g.append('text').attr('class', 'nn').attr('x', 10).attr('y', nh / 2 + 5).text(cut(n[7] || n[3], 7.4));
          else { g.append('text').attr('class', 'nn').attr('x', 12).attr('y', 19).text(cut(n[3], 7.4)); g.append('text').attr('class', 'nl').attr('x', 12).attr('y', 36).text(cut(n[4], 7.9)); }
          g.append('title').text(`${n[3]} · ${n[4]}`);
        });
        if (!reduce) svg.selectAll('line.cmd').classed('flow', true);
        hl(state.sel);
      });
    }
    function related(id) {
      const n = byId.get(id); if (!n) return new Set();
      const s = new Set([id]);
      S.nodes.filter((m) => m[1] === n[1]).forEach((m) => s.add(m[0]));
      S.forums.filter((f) => f[3].includes(id)).forEach((f) => f[3].forEach((x) => s.add(x)));
      return s;
    }
    function hl(id, forum) {
      const svg = d3.select(el).select('svg'); if (svg.empty()) return;
      if (!id && !forum) { svg.selectAll('.nd,.cmd,.forum').classed('dim', false).classed('hi', false); return; }
      const keep = forum ? new Set(forum[3]) : related(id);
      svg.selectAll('.nd').classed('dim', function () { return !keep.has(this.dataset.id); }).classed('hi', function () { return this.dataset.id === id; });
      svg.selectAll('.cmd').classed('dim', function () { return !(keep.has(this.dataset.a) && keep.has(this.dataset.b)); });
      svg.selectAll('.forum').classed('dim', function () { return forum ? this.dataset.f !== forum[0] : !S.forums.find((f) => f[0] === this.dataset.f && f[3].includes(id)); });
    }
    draw();
    return { setCols(c) { state.cols = new Set(c); draw(); }, select(id) { state.sel = id; hl(id); }, stop() { obs && obs.disconnect(); } };
  }

  // ------------------------------------------------------------------ collapsible organisation chart
  function orgTree(el, data, o = {}) {
    const NW = 190, NH = 50, GX = 14, GY = 70;
    const root = d3.hierarchy(data, (d) => d.c);
    root.descendants().forEach((d, i) => { d.id = i; if (d.children && d.depth >= 1 && (d.children.length > 6 || (o.collapseDepth != null && d.depth >= o.collapseDepth))) { d._children = d.children; d.children = null; } });
    const H = o.height || 520;
    d3.select(el).selectAll('*').remove();
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('height', H).attr('role', 'img').attr('aria-label', 'Bagan organisasi ' + (data.n || '')).attr('class', 'orgsvg');
    const g = svg.append('g');
    const gL = g.append('g'), gN = g.append('g');
    const zoom = d3.zoom().scaleExtent([0.25, 2.2]).on('zoom', (ev) => g.attr('transform', ev.transform));
    svg.call(zoom).on('dblclick.zoom', null);
    const tree = d3.tree().nodeSize([NW + GX, NH + GY]).separation((a, b) => (a.parent === b.parent ? 1 : 1.15));
    function fit(dur) {
      const nodes = root.descendants(); const W = el.clientWidth || 600;
      const x0 = d3.min(nodes, (d) => d.x) - NW / 2 - 20, x1 = d3.max(nodes, (d) => d.x) + NW / 2 + 20, y0 = -20, y1 = d3.max(nodes, (d) => d.y) + NH + 20;
      const k = Math.max(0.45, Math.min(1.1, W / (x1 - x0)));
      const Hh = Math.max(o.minH || 260, Math.min(H, (y1 - y0) * k));
      svg.attr('height', Hh);
      const t = d3.zoomIdentity.translate((W - (x1 - x0) * k) / 2 - x0 * k, Math.max(0, (Hh - (y1 - y0) * k) / 2) - y0 * k).scale(k);
      svg.transition().duration(dur ?? DUR).call(zoom.transform, t);
    }
    function update(src, refit) {
      tree(root);
      const nodes = root.descendants(), links = root.links();
      const elbow = (l) => `M${l.source.x},${l.source.y + NH}V${(l.source.y + NH + l.target.y) / 2}H${l.target.x}V${l.target.y}`;
      gL.selectAll('path').data(links, (l) => l.target.id).join(
        (en) => en.append('path').attr('class', 'ol').attr('d', elbow).style('opacity', 0).call((e) => e.transition().duration(DUR).style('opacity', 1)),
        (up) => up.call((u) => u.transition().duration(DUR).attr('d', elbow)),
        (ex) => ex.remove());
      const nd = gN.selectAll('g.on').data(nodes, (d) => d.id).join(
        (en) => {
          const e = en.append('g').attr('class', (d) => 'on t-' + (d.data.t || 'unit')).attr('tabindex', 0).attr('role', 'button')
            .attr('transform', (d) => `translate(${(src ? src.x0 ?? src.x : d.x) - NW / 2},${src ? src.y0 ?? src.y : d.y})`).style('opacity', 0);
          e.append('rect').attr('width', NW).attr('height', NH).attr('rx', 4);
          e.append('text').attr('class', 'n1').attr('x', 10).attr('y', 20);
          e.append('text').attr('class', 'n2').attr('x', 10).attr('y', 37);
          e.append('text').attr('class', 'tg').attr('x', NW - 8).attr('y', 18).attr('text-anchor', 'end');
          e.on('click', (ev, d) => act(d)).on('keydown', (ev, d) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); act(d); } })
            .on('mousemove', (ev, d) => tip(ev, `<b>${esc(d.data.n)}</b>${esc(d.data.s || '')}${d._children ? `<br>▸ klik untuk membuka ${d._children.length} unit` : d.children ? '<br>▸ klik untuk menutup' : ''}`)).on('mouseleave', untip);
          return e;
        }, (up) => up, (ex) => ex.remove());
      nd.select('.n1').text((d) => clip(d.data.n, 23));
      nd.select('.n2').text((d) => clip(d.data.s || '', 22));
      nd.select('.tg').text((d) => (d._children ? `+${d._children.length}` : d.children ? '−' : ''));
      nd.transition().duration(DUR).style('opacity', 1).attr('transform', (d) => `translate(${d.x - NW / 2},${d.y})`);
      nodes.forEach((d) => { d.x0 = d.x; d.y0 = d.y; });
      if (refit) fit();
    }
    function act(d) {
      untip();
      if (d.children) { d._children = d.children; d.children = null; } else if (d._children) { d.children = d._children; d._children = null; }
      update(d, true);
      o.onNode && o.onNode(d.data, d);
    }
    const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
    update(null, false); fit(0);
    return {
      fit: () => fit(),
      zoom: (k) => svg.transition().duration(250).call(zoom.scaleBy, k),
      expand(all) { root.descendants().forEach((d) => { if (all && d._children) { d.children = d._children; d._children = null; } else if (!all && d.depth >= 1 && d.children) { d._children = d.children; d.children = null; } }); update(null, true); },
    };
  }
  // the same tree as a nested list, for small screens and screen readers
  function orgList(data) {
    const li = (d) => `<li><details${d.c ? ' open' : ''}><summary><b>${esc(d.n)}</b>${d.s ? ` <span>${esc(d.s)}</span>` : ''}</summary>${d.c ? `<ul>${d.c.map(li).join('')}</ul>` : ''}</details></li>`;
    return `<ul class="olist">${li(data)}</ul>`;
  }

  window.VIZ = { rank, scatter, treemap, donut, hemicycle, line, chain, orgTree, orgList, COLC };
}

import { makeChart, markLinePP, ppItem, tooltipBase } from '../charts.js';
import { detailMetrics, openDetail } from '../detail-core.js';
import { WIND_DIRS, detailPollutantPair, detailSourceStation, detailWindSector } from '../detail-views.js';
import { scopeLabel } from '../diurnal.js';
import { ISLAND_COLORS, kpiCard2, pickByPixel, pickPolar, round1 } from './overview.js';
import { periodText, rangeBounds } from '../range-engine.js';
import { card, pageHead } from '../render.js';
import { $, C, DATA, esc, fmt, fmtInt, fmtR, state } from '../state.js';

/* ------------------------------------------------------------------ sources */
export function sourceRows() {
  const rows = DATA.sources.all;
  if (state.island === 'Semua') return rows;
  return rows.filter((r) => {
    const st = DATA.stationsById.get(r.station);
    return st && st.island === state.island;
  });
}

export function pearson(rows, key) {
  const pts = rows.filter((r) => r[key] != null && r.pm25 != null);
  const n = pts.length;
  if (n < 3) return null;
  const mx = pts.reduce((a, r) => a + r[key], 0) / n;
  const my = pts.reduce((a, r) => a + r.pm25, 0) / n;
  let num = 0, dx = 0, dy = 0;
  pts.forEach((r) => {
    num += (r[key] - mx) * (r.pm25 - my);
    dx += (r[key] - mx) ** 2;
    dy += (r.pm25 - my) ** 2;
  });
  const den = Math.sqrt(dx * dy);
  return den ? { r: num / den, n } : null;
}

export function renderSource() {
  const mode = 'all';
  const rows = sourceRows();
  const corr = {
    baseline: pearson(rows, 'baseline'),
    distance: pearson(rows, 'distance'),
    traffic: pearson(rows, 'traffic'),
  };
  const corrDisplay = corr;
  const pmCorr = DATA.sources.pollutant_matrix ? DATA.sources.pollutant_matrix.matrix[0][1] : null;
  const scopeNote = state.station ? `${scopeLabel()} · korelasi skala ${state.island === 'Semua' ? 'nasional' : state.island}` : `${scopeLabel()}`;
  const kpis = [
    { id: 'cb', label: 'Nilai Korelasi baseline', value: corrDisplay.baseline ? fmtR(corrDisplay.baseline.r) : '—', unit: '', baseline: corrDisplay.baseline ? `n=${corrDisplay.baseline.n}` : '', window: DATA.view.name, note: `Pearson baseline vs rata-rata PM2.5 · ${scopeNote}`,
      tip: [['Definisi', 'Korelasi Pearson baseline situs vs rata-rata PM2.5 tiap stasiun'], ['Cakupan', scopeNote], ['Rentang', DATA.view.label], ['Sifat', 'Asosiatif, bukan kausal']] },
    { id: 'cd', label: 'Nilai Korelasi jarak jalan', value: corrDisplay.distance ? fmtR(corrDisplay.distance.r) : '—', unit: '', baseline: corrDisplay.distance ? `n=${corrDisplay.distance.n}` : '', window: 'm', note: `Pearson jarak ke jalan vs rata-rata PM2.5; semakin jauh → cenderung lebih rendah · ${scopeNote}`,
      tip: [['Definisi', 'Korelasi Pearson jarak ke jalan (meter) vs rata-rata PM2.5 tiap stasiun'], ['Cakupan', scopeNote], ['Arah', 'Negatif = makin jauh makin rendah'], ['Sifat', 'Asosiatif, bukan kausal']] },
    { id: 'ct', label: 'Nilai Korelasi lalu lintas', value: corrDisplay.traffic ? fmtR(corrDisplay.traffic.r) : '—', unit: '', baseline: corrDisplay.traffic ? `n=${corrDisplay.traffic.n}` : '', window: '/jam', note: `Pearson volume lalu lintas vs rata-rata PM2.5 · ${scopeNote}`,
      tip: [['Definisi', 'Korelasi Pearson volume kendaraan/jam vs rata-rata PM2.5 tiap stasiun'], ['Cakupan', scopeNote], ['Rentang', DATA.view.label], ['Sifat', 'Asosiatif, bukan kausal']] },
    { id: 'pm', label: 'Nilai Korelasi PM2.5–PM10', value: pmCorr == null ? '—' : fmtR(pmCorr), unit: '', baseline: DATA.sources.pollutant_matrix ? `n=${fmtInt(DATA.sources.pollutant_matrix.n)} hari-stasiun` : '', window: '2024–2026', note: 'Korelasi pooled hari-stasiun PM2.5 vs PM10 · seluruh periode',
      tip: [['Definisi', 'Korelasi Pearson PM2.5 vs PM10 pada tingkat hari-stasiun'], ['Cakupan', 'Seluruh periode 2024–2026'], ['Sifat', 'Asosiatif, bukan kausal']] },
  ].map(kpiCard2).join('');
  const scopeMeans = sourceScopeMeans();
  const pollutants = scopeMeans.pollutants;
  const meteoMeans = scopeMeans.meteo;
  const windStations = filteredSourceStations();
  const windDefault = (windStations.includes(state.station) ? state.station : (windStations.includes(state.windStation) ? state.windStation : windStations[0])) || '';
  const windOptions = windStations.map((s) => `<option ${s === windDefault ? 'selected' : ''}>${s}</option>`).join('');
  return `${pageHead('Sumber', `${DATA.view.label} · korelasi tingkat stasiun · asosiasi, bukan kausal`, `<span class="badge est" data-tip="Korelasi Pearson pada tingkat stasiun; bukan klaim kausal">Asosiasi, bukan kausal</span>`)}
  <div class="page-body">
    <div class="kpi-row">${kpis}</div>
    <div class="grid-12">
      ${card('Baseline vs PM2.5', `X baseline µg/m³ · Y ${DATA.view.label} µg/m³`, `<div class="chart" id="scatter-baseline"></div>`, { cls: 'span-4 h-320', right: `<div class="card-sub">r ${corrDisplay.baseline ? fmtR(corrDisplay.baseline.r) : ''} · garis 55</div>`, period: 'range' })}
      ${card('Jarak jalan vs PM2.5', `X meter (log) · Y ${DATA.view.label} µg/m³`, `<div class="chart" id="scatter-distance"></div>`, { cls: 'span-4 h-320', right: `<div class="card-sub">r ${corrDisplay.distance ? fmtR(corrDisplay.distance.r) : ''} · garis 55</div>`, period: 'range' })}
      ${card('Lalu lintas vs PM2.5', `X kendaraan/jam · Y ${DATA.view.label} µg/m³`, `<div class="chart" id="scatter-traffic"></div>`, { cls: 'span-4 h-320', right: `<div class="card-sub">r ${corrDisplay.traffic ? fmtR(corrDisplay.traffic.r) : ''} · garis 55</div>`, period: 'range' })}
    </div>
    <div class="grid-12">
      ${card('Korelasi polutan × meteorologi', `nilai korelasi · ${scopeNote}`, `<div class="chart" id="chart-meteo-corr"></div>`, { cls: 'span-6 h-340', right: '<div class="card-sub">klik sel untuk rincian</div>', period: 'range' })}
      <section class="card span-6 h-340">
        <div class="card-head"><div class="card-title">Rata-rata polutan</div><div class="card-head-right"><div class="card-sub">${esc(scopeNote)}</div><div class="card-sub period">${esc(periodText('range'))}</div></div></div>
        <div class="card-body"><div class="stat-grid">${pollutants.map((r) => `<div class="stat-block"><div class="k">${esc(r.label)}</div><div class="v">${fmt(r.value, 1)} <small>${esc(r.unit)}</small></div><div class="n">n = ${fmtInt(r.n)}</div></div>`).join('')}</div></div>
      </section>
    </div>
    <div class="grid-12">
      ${card('Matriks korelasi polutan', 'Pearson · pooled hari-stasiun · 2024–2026', `<div class="chart" id="chart-pollutant-matrix"></div>`, { cls: 'span-6 h-340', right: '<div class="card-sub">PM2.5 · PM10 · SO2 · NO2 · O3 · CO</div>', period: 'full' })}
      <section class="card span-6 h-340">
        <div class="card-head"><div class="card-title">Arah angin</div><div class="card-head-right"><label class="filter-group"><span class="filter-label">Stasiun</span><select class="select" id="wind-station">${windOptions}</select></label><div class="card-sub">16 sektor · 5 kelas</div><div class="card-sub period">${esc(periodText('full'))}</div></div></div>
        <div class="card-body"><div class="chart" id="chart-windrose"></div></div>
      </section>
    </div>
    <div class="grid-12">
      <section class="card span-12 h-auto">
        <div class="card-head"><div class="card-title">Meteorologi</div><div class="card-head-right"><div class="card-sub">rata-rata · ${esc(scopeNote)}</div><div class="card-sub period">${esc(periodText('range'))}</div></div></div>
        <div class="card-body"><div class="stat-grid">${meteoMeans.map((r) => `<div class="stat-block"><div class="k">${esc(r.label)}</div><div class="v">${fmt(r.value, 1)} <small>${esc(r.unit)}</small></div><div class="n">n = ${fmtInt(r.n)}</div></div>`).join('')}</div></div>
      </section>
    </div>
  </div>`;
}
export function filteredSourceStations() {
  const rows = DATA.sources.all;
  return rows.filter((r) => state.island === 'Semua' || r.island === state.island).map((r) => r.station);
}

/* Stasiun acuan wind rose: ikut filter stasiun bila ada, kalau tidak pilihan terakhir. */
export function windStationId() {
  const list = filteredSourceStations();
  if (state.station && list.includes(state.station)) return state.station;
  if (state.windStation && list.includes(state.windStation)) return state.windStation;
  return list[0] || null;
}

/* Rata-rata polutan & meteorologi untuk cakupan aktif (stasiun bila dipilih,
   kalau tidak pulau/nasional) pada rentang aktif. Semua dari data/*.json. */
export function sourceScopeMeans() {
  const keys = (DATA.pollutants && DATA.pollutants.keys) || [];
  const [from, to] = rangeBounds();
  const ids = state.station ? [state.station] : filteredSourceStations();
  const acc = {};
  keys.forEach((k) => { acc[k] = { s: 0, n: 0 }; });
  let pmSum = 0;
  let pmN = 0;
  ids.forEach((id) => {
    const rows = (DATA.pollutants.stations || {})[id] || [];
    const dayIdx = DATA.stationDayIndex ? DATA.stationDayIndex[id] : null;
    rows.forEach((r) => {
      if (r[0] < from || r[0] > to) return;
      keys.forEach((k, i) => {
        const v = r[i + 1];
        if (v == null) return;
        acc[k].s += v;
        acc[k].n += 1;
      });
      const pm = dayIdx ? dayIdx.get(r[0]) : null;
      if (pm != null) { pmSum += pm; pmN += 1; }
    });
  });
  const val = (k) => (acc[k] && acc[k].n ? round1(acc[k].s / acc[k].n) : null);
  return {
    pollutants: (DATA.sources.pollutants || []).map((p) => ({
      ...p,
      value: p.key === 'pm25' ? (pmN ? round1(pmSum / pmN) : null) : val(p.key),
      n: p.key === 'pm25' ? pmN : (acc[p.key] ? acc[p.key].n : 0),
    })),
    meteo: (DATA.sources.meteo || []).map((p) => ({ ...p, value: val(p.key), n: acc[p.key] ? acc[p.key].n : 0 })),
    stations: ids.length,
  };
}

export function afterSource() {
  const rows = sourceRows();
  const yName = `PM2.5 ${DATA.view.label} (µg/m³)`;
  makeScatter('scatter-baseline', rows, 'baseline', false, 'Baseline (µg/m³)', yName);
  makeScatter('scatter-distance', rows, 'distance', true, 'Jarak ke jalan (m, log)', yName);
  makeScatter('scatter-traffic', rows, 'traffic', false, 'Lalu lintas (kendaraan/jam)', yName);
  makePollutantMatrix();
  makeMeteoCorrChart();
  makeWindrose();
  const windSel = $('#wind-station');
  if (windSel) windSel.addEventListener('change', () => { state.windStation = windSel.value; makeWindrose(); });
}
export function makePollutantMatrix() {
  const p = DATA.sources.pollutant_matrix;
  if (!p) return null;
  const labels = p.labels;
  const data = [];
  p.matrix.forEach((row, i) => row.forEach((v, j) => data.push({ value: [j, i, v], label: { color: v != null && Math.abs(v) > 0.45 ? '#FFFFFF' : C.navy } })));
  const chart = makeChart('chart-pollutant-matrix', {
    aria: { enabled: true },
    grid: { left: 74, right: 20, top: 8, bottom: 48 },
    tooltip: { ...tooltipBase(), formatter: (pp) => `<b>${labels[pp.value[0]]} vs ${labels[pp.value[1]]}</b><br>r = ${pp.value[2] == null ? '—' : fmtR(pp.value[2])} · n = ${fmtInt(p.n)}` },
    xAxis: { type: 'category', data: labels, axisLabel: { color: C.muted, fontSize: 8.5 }, axisTick: { show: false }, position: 'bottom' },
    yAxis: { type: 'category', data: labels, axisLabel: { color: C.navy, fontSize: 8.5 }, axisTick: { show: false }, inverse: true },
    visualMap: { show: false, dimension: 2, min: -1, max: 1, inRange: { color: ['#D9663F', '#F6F3EC', '#182048'] } },
    series: [{ type: 'heatmap', data, label: { show: true, fontSize: 8, color: C.navy, formatter: (pp) => pp.value[2] == null ? '' : fmt(pp.value[2], 2) }, itemStyle: { borderColor: C.paper, borderWidth: 1 } }],
  });
  pickByPixel(chart, document.getElementById('chart-pollutant-matrix'), 'x', (col, rowV) => {
    const i = Math.round(Number(rowV));
    const j = col;
    if (i < 0 || j < 0 || i >= labels.length || j >= labels.length || i === j) return;
    const spec = detailPollutantPair(labels[i], labels[j]);
    if (spec) openDetail(spec);
  });
  return chart;
}
export function makeWindrose() {
  const id = windStationId();
  const w = id ? DATA.sources.windrose[id] : null;
  if (!w) return null;
  const dirs = ['U', 'UTL', 'TL', 'TTL', 'T', 'TTR', 'TGR', 'TS', 'S', 'SB', 'STB', 'ST', 'B', 'BB', 'BBL', 'BS'];
  const speedLabels = ['0–0,5', '0,5–1,5', '1,5–3,3', '3,3–5,5', '>5,5'];
  const colors = ['#FFF3BF', '#E3A008', '#D9663F', '#B3261E', '#182048'];
  const series = colors.map((color, i) => ({ name: speedLabels[i], type: 'bar', coordinateSystem: 'polar', data: w.matrix.map((row) => row[i]), stack: 'wind', itemStyle: { color, opacity: .9 } }));
  const chart = makeChart('chart-windrose', {
    aria: { enabled: true },
    polar: { center: ['50%', '52%'], radius: '68%' },
    angleAxis: { type: 'category', data: dirs, axisLabel: { color: C.muted, fontSize: 8 }, axisLine: { lineStyle: { color: C.line } } },
    radiusAxis: { axisLabel: { color: C.muted, fontSize: 8 }, splitLine: { lineStyle: { color: C.grid } } },
    legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 7, textStyle: { fontSize: 8, color: C.muted } },
    tooltip: { ...tooltipBase(), trigger: 'item' },
    series,
  });
  pickPolar(chart, document.getElementById('chart-windrose'), (di, radius) => {
    const dir = WIND_DIRS[di];
    if (!dir) return;
    const total = (w.matrix[di] || []).reduce((a, v) => a + v, 0);
    if (radius > total + 0.5) return;
    const spec = detailWindSector(dir);
    if (spec) openDetail(spec);
  });
  return chart;
}

/* Korelasi polutan × meteorologi — dihitung runtime dari data harian
   (pollutants.json) sesuai filter pulau/stasiun + rentang aktif.
   Tidak ada angka yang ditulis manual di HTML. */
export const METEO_FIELDS = [
  { key: 'temp', label: 'Suhu' },
  { key: 'hum', label: 'Kelembapan' },
  { key: 'wind', label: 'Angin' },
];
export const CORR_POLLUTANTS = [
  { key: 'pm25', label: 'PM2.5' },
  { key: 'pm10', label: 'PM10' },
  { key: 'so2', label: 'SO2' },
  { key: 'no2', label: 'NO2' },
  { key: 'o3', label: 'O3' },
  { key: 'co', label: 'CO' },
];
export const METEO_MIN_N = 30;

/* Pasangan (polutan, bidang meteo) → nilai korelasi + n, pada filter aktif.
   PM2.5 diambil dari indeks harian stasiun (data/time.json → station_daily),
   polutan lain & meteorologi dari data/pollutants.json. */
export function meteoCorrRows() {
  const keys = (DATA.pollutants && DATA.pollutants.keys) || [];
  const [from, to] = rangeBounds();
  const ids = state.station ? [state.station] : filteredSourceStations();
  const pols = CORR_POLLUTANTS.filter((p) => p.key === 'pm25' || keys.includes(p.key));
  const pairs = pols
    .flatMap((p) => METEO_FIELDS.map((m) => ({ pol: p, met: m, xs: [], ys: [], n: 0 })));

  ids.forEach((id) => {
    const rows = ((DATA.pollutants.stations || {})[id] || []);
    const dayIdx = DATA.stationDayIndex ? DATA.stationDayIndex[id] : null;
    rows.forEach((r) => {
      if (r[0] < from || r[0] > to) return;
      pols.forEach((p) => {
        const y = p.key === 'pm25'
          ? (dayIdx && dayIdx.has(r[0]) ? dayIdx.get(r[0]) : null)
          : r[keys.indexOf(p.key) + 1];
        if (y == null) return;
        METEO_FIELDS.forEach((m) => {
          const x = r[keys.indexOf(m.key) + 1];
          if (x == null) return;
          const pair = pairs.find((pp) => pp.pol.key === p.key && pp.met.key === m.key);
          pair.xs.push(x);
          pair.ys.push(y);
          pair.n += 1;
        });
      });
    });
  });

  return pairs.map((pair) => {
    if (pair.n < METEO_MIN_N) return { pol: pair.pol, met: pair.met, r: null, n: pair.n };
    const mx = pair.xs.reduce((a, b) => a + b, 0) / pair.n;
    const my = pair.ys.reduce((a, b) => a + b, 0) / pair.n;
    let num = 0; let dx = 0; let dy = 0;
    for (let i = 0; i < pair.n; i += 1) {
      const a = pair.xs[i] - mx;
      const b = pair.ys[i] - my;
      num += a * b; dx += a * a; dy += b * b;
    }
    const den = Math.sqrt(dx * dy);
    return { pol: pair.pol, met: pair.met, r: den ? Math.round(num / den * 1000) / 1000 : null, n: pair.n };
  });
}

export function makeMeteoCorrChart() {
  const rows = meteoCorrRows();
  const usable = rows.filter((r) => r.r != null);

  /* Tanpa nilai sama sekali (rentang 1 hari, atau stasiun tanpa baris polutan/meteo):
     tampilkan keterangan, bukan grid "—" yang terbaca sebagai chart rusak. */
  if (!usable.length) {
    const el = document.getElementById('chart-meteo-corr');
    if (el) {
      const maxN = rows.reduce((m, r) => Math.max(m, r.n), 0);
      el.innerHTML = `<div class="empty"><div>Tidak ada nilai korelasi pada rentang ini</div><div class="card-sub">${maxN ? `n maksimum ${fmtInt(maxN)} hari-stasiun` : 'stasiun ini tidak punya baris polutan/meteo'} · butuh ≥ ${METEO_MIN_N} per pasangan</div></div>`;
    }
    return null;
  }

  /* Skala warna mengikuti besaran data: korelasi satu stasiun jarang melewati ±0,2,
     sehingga skala tetap -1..1 membuat semua sel nyaris sewarna latar. */
  const maxAbs = Math.max(...usable.map((r) => Math.abs(r.r)));
  const cap = Math.max(0.2, Math.ceil(maxAbs * 10) / 10);

  const pols = CORR_POLLUTANTS.filter((p) => rows.some((r) => r.pol.key === p.key));
  const data = [];
  pols.forEach((p, pi) => {
    METEO_FIELDS.forEach((m, mi) => {
      const row = rows.find((r) => r.pol.key === p.key && r.met.key === m.key);
      data.push({ value: [mi, pi, row && row.r != null ? row.r : null, row ? row.n : 0] });
    });
  });
  const chart = makeChart('chart-meteo-corr', {
    aria: { enabled: true },
    grid: { left: 54, right: 16, top: 22, bottom: 24, containLabel: true },
    tooltip: {
      ...tooltipBase(),
      formatter: (pp) => {
        const v = pp.value;
        const pol = pols[v[1]] ? pols[v[1]].label : '';
        const met = METEO_FIELDS[v[0]] ? METEO_FIELDS[v[0]].label : '';
        return `<b>${esc(pol)} vs ${esc(met)}</b><br>Nilai korelasi ${v[2] == null ? '—' : fmtR(v[2])}<br>n = ${fmtInt(v[3])} hari-stasiun<br><span style="opacity:.7">skala warna ±${fmt(cap, 1)}</span>`;
      },
    },
    xAxis: { type: 'category', data: METEO_FIELDS.map((m) => m.label), axisLabel: { color: C.navy, fontSize: 9 }, axisTick: { show: false }, splitArea: { show: false } },
    yAxis: { type: 'category', data: pols.map((p) => p.label), axisLabel: { color: C.navy, fontSize: 9 }, axisTick: { show: false }, inverse: true },
    visualMap: { show: false, dimension: 2, min: -cap, max: cap, inRange: { color: ['#D9663F', '#F6F3EC', '#182048'] } },
    series: [{
      type: 'heatmap',
      data,
      itemStyle: { borderColor: C.paper, borderWidth: 1 },
      label: {
        show: true,
        fontSize: 9,
        fontFamily: 'IBM Plex Mono',
        formatter: (pp) => (pp.value[2] == null ? '—' : fmt(pp.value[2], 2)),
      },
      emphasis: { itemStyle: { borderColor: C.navy, borderWidth: 1.4 } },
    }],
  });
  if (chart) {
    chart.off('click');
    chart.on('click', (pp) => {
      const v = pp.value || [];
      const pol = pols[v[1]];
      const met = METEO_FIELDS[v[0]];
      if (!pol || !met) return;
      const row = rows.find((r) => r.pol.key === pol.key && r.met.key === met.key);
      if (!row) return;
      const spec = detailMeteoPair(row);
      if (spec) openDetail(spec);
    });
  }
  return chart;
}

export function detailMeteoPair(row) {
  const strength = row.r == null ? '—' : Math.abs(row.r) >= 0.7 ? 'Kuat' : Math.abs(row.r) >= 0.4 ? 'Sedang' : 'Lemah';
  const direction = row.r == null ? '—' : row.r < 0 ? 'Berlawanan arah' : 'Searah';
  const body = `
    ${detailMetrics([
      ['Nilai korelasi', row.r == null ? '—' : fmtR(row.r), ''],
      ['Kekuatan', strength, ''],
      ['Observasi', fmtInt(row.n), 'hari-stasiun'],
    ])}
    <div class="detail-list">
      <div class="row"><span>Arah hubungan</span><b>${esc(direction)}</b></div>
      <div class="row"><span>Polutan</span><b>${esc(row.pol.label)}</b></div>
      <div class="row"><span>Meteorologi</span><b>${esc(row.met.label)}</b></div>
      <div class="row"><span>Rentang</span><b>${esc(DATA.view.label)}</b></div>
    </div>
    <div class="detail-note">Rata-rata harian per stasiun · asosiasi, bukan sebab-akibat</div>`;
  return {
    key: `meteo:${row.pol.key}:${row.met.key}`,
    kicker: 'Korelasi polutan × meteorologi',
    title: `${row.pol.label} vs ${row.met.label}`,
    chip: row.pol.label,
    body,
  };
}

export function makeScatter(id, rows, xKey, logX, xName = xKey, yName = 'PM2.5 2026 (µg/m³)') {
  const pts = rows.map((r) => [r[xKey], r.pm25, r.days, r.station, r.status, r.island, r.episode_days]);
  const xvals = pts.map((p) => logX ? Math.log10(Math.max(1, p[0])) : p[0]);
  const yvals = pts.map((p) => p[1]);
  const n = pts.length;
  const mx = xvals.reduce((a, b) => a + b, 0) / n;
  const my = yvals.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) { num += (xvals[i] - mx) * (yvals[i] - my); den += (xvals[i] - mx) ** 2; }
  const b = den ? num / den : 0;
  const a = my - b * mx;
  const xmin = Math.min(...xvals), xmax = Math.max(...xvals);
  const lx0 = logX ? Math.pow(10, xmin) : xmin;
  const lx1 = logX ? Math.pow(10, xmax) : xmax;
  const line = [[lx0, a + b * xmin], [lx1, a + b * xmax]];
  // Style per-titik dihitung di sini: callback itemStyle.borderColor/borderWidth/opacity
  // tidak dievaluasi oleh build ECharts yang dipakai (titik jadi tak ter-render).
  const scatterData = pts.map((v) => {
    const sel = !!state.station && v[3] === state.station;
    return {
      value: v,
      symbolSize: sel ? 13 : 5 + Math.min(9, Math.sqrt(v[6] || v[2]) / 3.5),
      itemStyle: {
        color: ISLAND_COLORS[v[5]] || C.navy,
        borderColor: sel ? C.navy : C.paper,
        borderWidth: sel ? 2 : 1,
        opacity: state.station && !sel ? 0.42 : 1,
      },
    };
  });
  const chart = makeChart(id, {
    aria: { enabled: true },
    grid: { left: 52, right: 14, top: 18, bottom: 38 },
    tooltip: {
      ...tooltipBase(),
      formatter: (p) => {
        if (p.seriesType === 'line') return '';
        return `<b>${esc(p.value[3])}</b><br>${esc(xName)}: ${fmt(p.value[0], 1)}<br>${esc(yName)}: ${fmt(p.value[1], 1)} µg/m³<br>episode ${fmtInt(p.value[6] || 0)} hari · ${esc(p.value[5] || '')} · ${esc(p.value[4])}`;
      },
    },
    xAxis: {
      type: logX ? 'log' : 'value',
      min: logX ? 5 : undefined,
      name: xName,
      nameLocation: 'middle',
      nameGap: 26,
      nameTextStyle: { fontSize: 8.5, color: C.muted },
      axisLine: { lineStyle: { color: C.line } },
      axisTick: { show: false },
      axisLabel: { color: C.muted, fontSize: 8.5, formatter: (v) => fmtInt(v) },
      splitLine: { lineStyle: { color: C.grid } },
    },
    yAxis: {
      type: 'value',
      name: yName,
      nameLocation: 'middle',
      nameGap: 42,
      nameTextStyle: { fontSize: 8.5, color: C.muted },
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: C.muted, fontSize: 8.5 },
      splitLine: { lineStyle: { color: C.grid } },
    },
    series: [
      {
        type: 'scatter',
        data: scatterData,
        emphasis: { itemStyle: { color: C.yellow, borderColor: C.navy }, label: { show: true } },
        label: {
          show: true,
          position: 'top',
          fontSize: 7.5,
          color: C.muted,
          distance: 4,
          formatter: (p) => {
            if (p.value[3] === state.station) return p.value[3];
            return (p.value[1] > 250 || p.value[0] > 400 || p.value[3] === 'KTG-02' || p.value[3] === 'KTG-01' || p.value[3] === 'SM2-01') ? p.value[3] : '';
          },
        },
        labelLayout: { hideOverlap: true },
        // Label garis PP dilepas dari kanvas (crowded 15 label stasiun);
        // keterangan ambang ada di header kartu.
        markLine: markLinePP({ ...ppItem('y', 55, 'PP 55', C.yellow), label: { show: false } }),
      },
      {
        type: 'line',
        data: line,
        showSymbol: false,
        silent: true,
        lineStyle: { type: 'dashed', width: 1.4, color: C.terra, opacity: .7 },
      },
    ],
  });
  chart.on('click', (p) => {
    if (p.seriesType !== 'scatter') return;
    const id = p.value[3];
    if (!id) return;
    const spec = detailSourceStation(id);
    if (spec) openDetail(spec);
  });
  return chart;
}


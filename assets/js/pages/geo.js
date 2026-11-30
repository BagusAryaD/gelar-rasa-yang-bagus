import { makeChart, makeMonthlyChart, markLinePP, monthLabel, ppItem, tooltipBase } from '../charts.js';
import { openDetail, renderBackChip } from '../detail-core.js';
import { bindRowActivate, detailMonthScope, detailStation } from '../detail-views.js';
import { makeMap } from '../maps.js';
import { catBadge, defaultStationForIsland, filteredStations, ispuLegendFull, topRowsFull } from './overview.js';
import { shortDate } from '../range-engine.js';
import { card, pageHead, render } from '../render.js';
import { $, C, CAT_COLORS, DATA, catColor, esc, fmt, fmtDateISO, fmtInt, state, statusBadge, statusSlug, unitLabel } from '../state.js';

/* ------------------------------------------------------------------ geo */
export function defaultCompareA() {
  if (state.compareA && DATA.stationsById.has(state.compareA)) return state.compareA;
  return state.station || defaultStationForIsland() || 'KTG-02';
}
export function defaultCompareB(a) {
  if (state.compareB && DATA.stationsById.has(state.compareB) && state.compareB !== a) return state.compareB;
  const ranked = filteredStations().filter((s) => s.id !== a && s.mean_2026 != null).sort((x, y) => y.mean_2026 - x.mean_2026);
  return ranked[0] ? ranked[0].id : null;
}
export function renderGeo() {
  const valid = state.station && filteredStations().some((s) => s.id === state.station);
  const stId = valid ? state.station : defaultStationForIsland();
  if (stId) state.station = stId;
  const st = DATA.stationsById.get(stId) || null;
  const meta = `${DATA.view.label} · ${filteredStations().length} stasiun · data hingga ${DATA.meta.periods.data_end}`;
  return `${pageHead('Stasiun', meta, `<span class="pill">${esc(DATA.view.name)}</span>`)}
  <div class="page-body">
    <div class="grid-12">
      <section class="card span-7 h-420">
        <div class="card-head"><div class="card-title">Peta stasiun</div><div class="card-head-right"><div class="card-sub">ISPU · ${esc(shortDate(state.date))}</div></div></div>
        <div class="card-body"><div class="map" id="map-geo"></div><div class="map-legend" id="legend-geo"></div></div>
      </section>
      <section class="card span-5 h-420">
        <div class="card-head"><div class="card-title">Profil stasiun</div><div class="card-head-right">${st ? `<button class="ghost-btn" type="button" data-action="compare-station">Bandingkan</button>` : ''}<div class="card-sub">${st ? 'klik titik lain' : 'pilih stasiun'}</div><div class="card-sub period">${esc(DATA.view.label)}</div></div></div>
        <div class="card-body" id="profile-body">${renderProfile(st)}</div>
      </section>
    </div>
    <div class="grid-12">
      ${card('Tren bulanan stasiun', 'µg/m³ · 2024–2026', `<div class="chart" id="chart-profile-trend"></div>`, { cls: 'span-12 h-280', right: '<div class="card-sub">µg/m³ · garis 55</div>', period: 'full' })}
    </div>
    <div class="grid-12">
      ${card('Kronis–akut', `rata-rata vs P95 harian · ${DATA.view.label}`, `<div class="chart" id="chart-chronic"></div>`, { cls: 'span-7 h-320', right: '<div class="card-sub">X rata-rata · Y P95</div>', period: 'range' })}
      ${card('Ringkasan beban', 'µg/m³', `<div class="card-body" id="chronic-stats" style="padding:12px;display:grid;grid-template-columns:1fr 1fr;gap:8px;align-content:start"></div>`, { cls: 'span-5 h-320', right: `<div class="card-sub">${esc(DATA.view.label)}</div>` })}
    </div>
    ${renderGeoTable()}
  </div>`;
}
export function renderGeoTable() {
  const rows = geoTableRows();
  return `<section class="card span-12 h-auto">
    <div class="card-head">
      <div class="card-title">Tabel 27 stasiun</div>
      <div class="card-head-right">
        <div class="card-sub">${esc(DATA.view.label)}</div>
        <input class="method-search" id="geo-table-search" type="search" placeholder="Cari stasiun/kota" value="${esc(state.tableSearch)}" aria-label="Cari stasiun">
        <label class="filter-group"><span class="filter-label">Urut</span><select class="select" id="geo-table-sort">${['mean','p95','usable','name'].map((k) => `<option value="${k}" ${state.tableSort === k ? 'selected' : ''}>${({mean:'Rata-rata',p95:'P95',usable:'Kelayakan',name:'Nama'})[k]}</option>`).join('')}</select></label>
      </div>
    </div>
    <div class="card-body"><div class="table-wrap" style="height:auto;max-height:360px"><table class="data" id="geo-table"></table></div></div>
  </section>`;
}
export function geoTableRows() {
  const rows = filteredStations().slice();
  const q = state.tableSearch.toLowerCase().trim();
  const filtered = q ? rows.filter((s) => s.id.toLowerCase().includes(q) || s.city.toLowerCase().includes(q) || s.island.toLowerCase().includes(q)) : rows;
  const by = {
    mean: (a, b) => (b.mean_2026 || 0) - (a.mean_2026 || 0),
    p95: (a, b) => (b.p95_2026 || 0) - (a.p95_2026 || 0),
    usable: (a, b) => (a.usable_pct || 0) - (b.usable_pct || 0),
    name: (a, b) => a.id.localeCompare(b.id),
  }[state.tableSort] || ((a, b) => (b.mean_2026 || 0) - (a.mean_2026 || 0));
  return filtered.sort(by);
}

export function afterGeo() {
  const selectedId = state.station || defaultStationForIsland() || 'KTG-02';
  const rows = filteredStations();
  const mapped = rows.map((s) => ({
    id: s.id,
    lat: s.lat,
    lon: s.lon,
    color: catColor(s.day_category),
    r: s.day_value == null ? 4.5 : 3.5 + Math.min(3.5, s.day_value / 100),
    selected: s.id === selectedId,
    popup: `<b>${esc(s.id)}</b><br>${esc(shortDate(state.date))} · ${s.day_value == null ? 'tanpa data' : fmt(s.day_value, 1) + ' µg/m³'}<br>rata-rata ${fmt(s.mean_2026, 1)} µg/m³ · ${esc(s.status)}`,
  }));
  makeMap('map-geo', mapped, {
    onClick: (id) => { state.station = id; render(); },
    legend: ispuLegendFull(),
    labels: true,
  });
  const st = DATA.stationsById.get(selectedId) || null;
  if (st) {
    makeProfileSpark(st);
    makeMonthlyChart('chart-profile-trend', DATA.time.station_monthly[st.id] || [], {
      compact: true,
      onPick: (m) => { const spec = detailMonthScope(m); if (spec) openDetail(spec); },
    });
  }
  makeChronicChart();
  renderGeoTableBody();
  const search = $('#geo-table-search');
  const sort = $('#geo-table-sort');
  if (search) search.addEventListener('input', () => { state.tableSearch = search.value; renderGeoTableBody(); });
  if (sort) sort.addEventListener('change', () => { state.tableSort = sort.value; renderGeoTableBody(); });
}
export function makeChronicChart() {
  const rows = filteredStations().filter((s) => s.mean_2026 != null);
  const chart = makeChart('chart-chronic', {
    aria: { enabled: true },
    grid: { left: 48, right: 16, top: 30, bottom: 34 },
    tooltip: { ...tooltipBase(), formatter: (p) => `<b>${esc(p.value[3])}</b><br>mean ${fmt(p.value[0], 1)} µg/m³<br>P95 ${fmt(p.value[1], 1)} µg/m³<br>${esc(p.value[2])} · ${fmtInt(p.value[4])} hari` },
    xAxis: { type: 'value', name: 'mean µg/m³', nameLocation: 'middle', nameGap: 20, nameTextStyle: { fontSize: 9, color: C.muted }, splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 8 } },
    yAxis: { type: 'value', name: 'P95 µg/m³', nameGap: 16, nameTextStyle: { fontSize: 9, color: C.muted }, splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 8 } },
    series: rows.map((s, si) => ({ type: 'scatter', data: [[s.mean_2026, s.p95_2026, s.ispu_dominant || '—', s.id, s.days_2026]], symbolSize: 8, itemStyle: { color: catColor(s.ispu_dominant), borderColor: C.paper, borderWidth: 1.2 }, label: { show: true, position: 'top', fontSize: 7.5, color: C.muted, formatter: (p) => (p.value[0] > 150 || p.value[1] > 400 || p.value[3] === 'SM2-01') ? p.value[3] : '', distance: 4 }, labelLayout: { hideOverlap: true }, markLine: si === 0 ? markLinePP(ppItem('x', 55, '55', C.yellow), ppItem('y', 55, 'PP 55', C.yellow)) : undefined })),
  });
  chart.on('click', (p) => {
    if (p.seriesType !== 'scatter') return;
    const s = rows[p.seriesIndex];
    if (!s) return;
    const spec = detailStation(s.id);
    if (spec) openDetail(spec);
  });
  const stats = $('#chronic-stats');
  if (stats) {
    const valid = rows.filter((s) => s.mean_2026 != null);
    const kronis = valid.slice().sort((a, b) => a.mean_2026 - b.mean_2026)[0];
    const akut = valid.slice().sort((a, b) => b.p95_2026 - a.p95_2026)[0];
    stats.innerHTML = [
      ['Rata-rata terendah', kronis ? `${kronis.id} · ${fmt(kronis.mean_2026, 1)}` : '—', 'µg/m³'],
      ['Rata-rata tertinggi', topRowsFull()[0] ? `${topRowsFull()[0].id} · ${fmt(topRowsFull()[0].mean_2026, 1)}` : '—', 'µg/m³'],
      ['P95 tertinggi', akut ? `${akut.id} · ${fmt(akut.p95_2026, 1)}` : '—', 'µg/m³'],
      ['Stasiun', valid.length ? `${valid.length}` : '—', 'stasiun'],
    ].map(([k, v, u]) => `<div class="metric"><div class="metric-label">${k}</div><div class="metric-value">${v} <small>${u}</small></div></div>`).join('');
  }
}
export function renderGeoTableBody() {
  const el = $('#geo-table');
  if (!el) return;
  const rows = geoTableRows();
  el.innerHTML = `<thead><tr><th>Stasiun</th><th>Kota</th><th>Pulau</th><th>ISPU dominan</th><th class="num">Mean</th><th class="num">P95</th><th class="num">Maks</th><th class="num">Hari >55</th><th class="num">Layak</th><th>Status</th></tr></thead><tbody>${rows.map((s) => { const comp = DATA.overview.ispu_station_pct[s.id] || {}; const pct55 = (comp['Tidak Sehat'] || 0) + (comp['Sangat Tidak Sehat'] || 0) + (comp['Berbahaya'] || 0); const hari55 = Math.round((s.days_2026 || 0) * pct55 / 100); return `<tr data-geo-station="${esc(s.id)}" tabindex="0"><td class="mono">${esc(s.id)}</td><td>${esc(s.city)}</td><td>${esc(s.island)}</td><td>${catBadge(s.ispu_dominant, s.ispu_share)}</td><td class="num">${s.lower_bound ? '≥' : ''}${fmt(s.mean_2026, 1)}</td><td class="num">${fmt(s.p95_2026, 1)}</td><td class="num">${fmt(s.max_2026, 1)}</td><td class="num">${fmtInt(hari55)}</td><td class="num">${fmt(s.usable_pct, 1)}%</td><td><span class="st ${statusSlug(s.status)}">${esc(s.status)}</span></td></tr>`; }).join('')}</tbody>`;
  bindRowActivate('#geo-table tbody tr', 'data-geo-station', detailStation);
}
export function renderCompare(root = document) {
  const body = root.querySelector('#compare-body');
  const table = root.querySelector('#compare-table');
  if (!body || !table) return;
  const a = DATA.stationsById.get(state.compareA || '');
  const b = DATA.stationsById.get(state.compareB || '');
  if (!a || !b || a.id === b.id) { body.innerHTML = `<div class="empty">Tidak ada pembanding</div>`; table.innerHTML = ''; return; }
  const pct = (x, y) => (x == null || y == null || y === 0) ? null : (x - y) / y * 100;
  body.innerHTML = [a, b].map((s, i) => `<div class="profile" style="height:auto">
    <div class="profile-head"><div><div class="profile-name">${esc(s.id)}</div><div class="profile-sub">${esc(s.city)} · ${esc(s.province)}</div></div>${statusBadge(s.status)}</div>
    <div class="metric-grid">
      <div class="metric"><div class="metric-label">ISPU dominan</div><div class="metric-value"><span class="cat-badge" style="background:${catColor(s.ispu_dominant)}22;border-color:${catColor(s.ispu_dominant)};color:${catColor(s.ispu_dominant)}">${esc(s.ispu_dominant || '—')} · ${s.ispu_share == null ? '—' : fmt(s.ispu_share, 1) + '%'}</span></div></div>
      <div class="metric"><div class="metric-label">Mean</div><div class="metric-value">${s.lower_bound ? '≥' : ''}${fmt(s.mean_2026, 1)} <small>µg/m³</small></div></div>
      <div class="metric"><div class="metric-label">P95</div><div class="metric-value">${fmt(s.p95_2026, 1)} <small>µg/m³</small></div></div>
      <div class="metric"><div class="metric-label">Maks</div><div class="metric-value">${fmt(s.max_2026, 1)} <small>µg/m³</small></div></div>
      <div class="metric"><div class="metric-label">Hari</div><div class="metric-value">${fmtInt(s.days_2026)} <small>hari</small></div></div>
      <div class="metric"><div class="metric-label">Kelayakan</div><div class="metric-value">${fmt(s.usable_pct, 1)} <small>%</small></div></div>
      <div class="metric"><div class="metric-label">Baseline</div><div class="metric-value">${fmt(s.baseline, 1)} <small>µg/m³</small></div></div>
      <div class="metric"><div class="metric-label">Lalu lintas · jarak</div><div class="metric-value">${fmtInt(s.traffic)} <small>/jam · ${fmtInt(s.distance)} m</small></div></div>
    </div>
    <div class="spark-wrap"><div class="spark-label">Bulanan 2024–2026</div><div class="chart spark" id="compare-spark-${i}"></div></div>
    <div class="detail-list">
      <div class="row"><span>Tipe situs</span><b>${esc(s.site_class)}</b></div>
      <div class="row"><span>Data lolos pemeriksaan</span><b>${fmt(s.valid_pct, 1)}%</b></div>
      <div class="row"><span>Hari layak · 2024–2026</span><b>${s.usable_days}/${s.total_days}</b></div>
      ${s.issues ? `<div class="row"><span>Catatan QC</span><b>${esc(s.issues)}</b></div>` : ''}
    </div>
  </div>`).join('');
  const rows = [
    ['Mean µg/m³', a.mean_2026, b.mean_2026, (x, y) => fmt(x, 1), (x, y) => pct(x, y)],
    ['P95 µg/m³', a.p95_2026, b.p95_2026, (x, y) => fmt(x, 1), (x, y) => pct(x, y)],
    ['Maks µg/m³', a.max_2026, b.max_2026, (x, y) => fmt(x, 1), (x, y) => pct(x, y)],
    ['Hari', a.days_2026, b.days_2026, (x, y) => fmtInt(x), (x, y) => pct(x, y)],
    ['Kelayakan %', a.usable_pct, b.usable_pct, (x, y) => fmt(x, 1), (x, y) => x == null ? null : x - y],
    ['Baseline µg/m³', a.baseline, b.baseline, (x, y) => fmt(x, 1), (x, y) => pct(x, y)],
    ['Traffic /jam', a.traffic, b.traffic, (x, y) => fmtInt(x), (x, y) => pct(x, y)],
    ['Distance m', a.distance, b.distance, (x, y) => fmtInt(x), (x, y) => pct(x, y)],
  ];
  table.innerHTML = `<thead><tr><th>Metrik</th><th class="num">A · ${esc(a.id)}</th><th class="num">B · ${esc(b.id)}</th><th class="num">Selisih</th></tr></thead><tbody>${rows.map(([label, x, y, f, d]) => { const dv = d(x, y); const cls = dv == null ? '' : dv >= 0 ? 'delta-pos' : 'delta-neg'; return `<tr><td>${label}</td><td class="num">${x == null ? '—' : f(x, y)}</td><td class="num">${y == null ? '—' : f(y, x)}</td><td class="num ${cls}">${dv == null ? '—' : (dv >= 0 ? '+' : '') + fmt(dv, 1) + (label.includes('%') ? ' poin' : '%')}</td></tr>`; }).join('')}</tbody>`;
  [a, b].forEach((s, i) => {
    const rows2 = DATA.time.station_monthly[s.id] || [];
    makeChart(`compare-spark-${i}`, {
      aria: { enabled: true },
      grid: { left: 8, right: 8, top: 6, bottom: 20 },
      tooltip: { ...tooltipBase(), formatter: (p) => `<b>${p.axisValue}</b><br>${fmt(p.value, 1)} µg/m³` },
      xAxis: { type: 'category', data: rows2.map((r) => monthLabel(r.month)), axisLine: { lineStyle: { color: C.line } }, axisTick: { show: false }, axisLabel: { color: C.muted, fontSize: 7.5, interval: 5 } },
      yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { show: false } },
      series: [{ type: 'line', data: rows2.map((r) => r.pm25), smooth: false, symbol: 'none', lineStyle: { width: 1.6, color: i === 0 ? C.navy : C.terra }, itemStyle: { color: i === 0 ? C.navy : C.terra }, areaStyle: { color: 'rgba(231,179,58,.14)' }, markLine: { silent: true, symbol: 'none', label: { show: false }, lineStyle: { type: 'dashed', color: C.terra, opacity: .45 }, data: [{ yAxis: 55 }] } }],
    });
  });
}

export function detailCompare() {
  const aId = defaultCompareA();
  const bId = defaultCompareB(aId);
  state.compareA = aId; state.compareB = bId;
  const opts = (sel) => filteredStations().slice().sort((a, b) => a.id.localeCompare(b.id))
    .map((s) => `<option value="${esc(s.id)}" ${s.id === sel ? 'selected' : ''}>${esc(s.id)} · ${esc(s.city)}</option>`).join('');
  return {
    key: 'compare',
    wide: true,
    kicker: `Perbandingan stasiun · ${DATA.view.label}`,
    title: 'Bandingkan profil',
    chip: `${aId} vs ${bId}`,
    body: `<div class="compare-pick">
      <label class="filter-group"><span class="filter-label">Stasiun A</span><select class="select wide" data-compare="a">${opts(aId)}</select></label>
      <label class="filter-group"><span class="filter-label">Stasiun B</span><select class="select wide" data-compare="b">${opts(bId)}</select></label>
    </div>
    <div class="compare-2" id="compare-body"></div>
    <div class="table-wrap" style="height:auto;max-height:260px"><table class="data" id="compare-table"></table></div>
    <div class="detail-note">Selisih relatif terhadap stasiun B; kelayakan dihitung dalam poin persentase.</div>`,
    after: (root) => {
      renderCompare(root);
      root.querySelectorAll('[data-compare]').forEach((sel) => sel.addEventListener('change', () => {
        if (sel.dataset.compare === 'a') state.compareA = sel.value;
        else state.compareB = sel.value;
        const next = detailCompare();
        state.detail = next;
        $('#detail-kicker').textContent = next.kicker;
        $('#detail-title').textContent = next.title;
        $('#detail-body').innerHTML = next.body;
        next.after($('#detail-body'));
        renderBackChip();
      }));
    },
  };
}

export const POLL_META = [
  ['pm10', 'PM10', 'µg/m³'],
  ['so2', 'SO2', 'µg/m³'],
  ['no2', 'NO2', 'µg/m³'],
  ['o3', 'O3', 'µg/m³'],
  ['co', 'CO', 'µg/m³'],
  ['temp', 'Suhu', '°C'],
  ['hum', 'Kelembapan', '%'],
  ['wind', 'Angin', 'm/s'],
];

export function pollutantAt(stationId, iso) {
  const rows = (DATA.pollutants.stations || {})[stationId] || [];
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    if (rows[i][0] === iso) {
      return Object.fromEntries(DATA.pollutants.keys.map((k, j) => [k, rows[i][j + 1]]));
    }
    if (rows[i][0] < iso) break;
  }
  return null;
}

export function metricRow(k, v, u) {
  return `<div class="metric"><div class="metric-label">${k}</div><div class="metric-value">${v} <small>${u}</small></div></div>`;
}

export function renderProfile(st) {
  if (!st) {
    return `<div class="empty"><svg viewBox="0 0 24 24"><path d="M12 21s7-5.2 7-11a7 7 0 1 0-14 0c0 5.8 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg><div>Pilih stasiun</div></div>`;
  }
  const today = pollutantAt(st.id, state.date);
  const todayRows = [
    ['PM2.5', st.day_value == null ? '—' : fmt(st.day_value, 1), 'µg/m³'],
    ...POLL_META.map(([k, label, unit]) => [label, today && today[k] != null ? fmt(today[k], 1) : '—', unit]),
  ];
  const rangeStat = DATA.view.byStation[st.id] || {};
  const rangeRows = [
    ['Rata-rata', fmt(st.mean_2026, 1), 'µg/m³'],
    ['P95', fmt(st.p95_2026, 1), 'µg/m³'],
    ['Maks', fmt(st.max_2026, 1), 'µg/m³'],
    ['Hari', fmtInt(st.days_2026), 'hari'],
    ['Hari >55', fmtInt(rangeStat.above55_n || 0), 'hari'],
  ];
  const fixedRows = [
    ['Layak', fmt(st.usable_pct, 1), '%'],
    ['Baseline', fmt(st.baseline, 1), 'µg/m³'],
    ['Lalu lintas', fmtInt(st.traffic), '/jam'],
    ['Jarak jalan', fmtInt(st.distance), 'm'],
  ];
  const ranked = filteredStations()
    .filter((s) => s.mean_2026 != null)
    .slice()
    .sort((a, b) => b.mean_2026 - a.mean_2026);
  const idx = ranked.findIndex((r) => r.id === st.id);
  const rank = idx >= 0 ? `${idx + 1}/${ranked.length}` : '—';
  const nat = DATA.overview.kpis.find((k) => k.id === 'national').value;
  const vs = st.mean_2026 == null ? null : st.mean_2026 / nat;
  const sensor = st.sensor;
  const instruments = st.instruments || [];
  const sensorTone = sensor ? (sensor.status === 'Active' ? 'baik' : sensor.status === 'Intermittent' ? 'perhatian' : 'terbatas') : '';
  const sensorBlock = sensor ? `
    <div class="sensor-block">
      <div class="sensor-head"><span class="sensor-title">Sensor</span><span class="badge ${sensorTone}">${esc(sensor.status)}</span></div>
      <div class="sensor-meta"><b class="mono">${esc(sensor.id)}</b> · ${esc(sensor.model)}</div>
      <div class="sensor-meta">${esc(sensor.mounting)} · terpasang ${esc(fmtDateISO(sensor.installed))}</div>
      <details class="sensor-acc">
        <summary>${instruments.length} instrumen & satuan</summary>
        <div class="sensor-rows">${instruments.map((i) => `<div class="sensor-row"><span>${esc(i.pollutant)}</span><span class="sensor-eq">${esc(i.equipment)}</span><span class="sensor-unit">${i.converted ? '<span class="badge est">ppm → µg/m³</span>' : esc(unitLabel(i.unit_raw))}</span></div>`).join('')}</div>
      </details>
    </div>` : '';
  return `<div class="profile">
    <div class="profile-head">
      <div><div class="profile-name">${esc(st.id)}</div><div class="profile-sub">${esc(st.city)} · ${esc(st.province)}</div></div>
      <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end">${catBadge(st.day_category)}${statusBadge(st.status)}${st.lower_bound ? '<span class="badge est">≥999 batas bawah</span>' : ''}</div>
    </div>
    <div class="detail-label">Pada ${esc(shortDate(state.date))}</div>
    <div class="metric-grid">${todayRows.map(([k, v, u]) => metricRow(k, v, u)).join('')}</div>
    ${state.range === 'hari' ? '' : `<div class="detail-label">Rentang ${esc(DATA.view.label)}</div>
    <div class="metric-grid">${rangeRows.map(([k, v, u]) => metricRow(k, v, u)).join('')}</div>`}
    ${sensorBlock}
    <div class="detail-list">
      <div class="row"><span>Peringkat ${esc(DATA.view.name)}</span><b>${rank}</b></div>
      <div class="row"><span>Vs nasional</span><b>${vs == null ? '—' : fmt(vs, 1) + '×'}</b></div>
      <div class="row"><span>Tipe situs</span><b>${esc(st.site_class)}</b></div>
      <div class="row"><span>Data lolos pemeriksaan</span><b>${fmt(st.valid_pct, 1)}%</b></div>
      <div class="row"><span>Hari layak · 2024–2026</span><b>${st.usable_days}/${st.total_days}</b></div>
      ${st.issues ? `<div class="row"><span>Catatan</span><b>${esc(st.issues)}</b></div>` : ''}
    </div>
  </div>`;
}

export function makeProfileSpark(st) {
  const el = $('#profile-spark');
  if (!el) return;
  const rows = DATA.time.station_monthly[st.id] || [];
  makeChart('profile-spark', {
    aria: { enabled: true },
    grid: { left: 6, right: 8, top: 6, bottom: 18 },
    tooltip: { ...tooltipBase(), formatter: (p) => `<b>${p.axisValue}</b><br>${fmt(p.value, 1)} µg/m³` },
    xAxis: { type: 'category', data: rows.map((r) => monthLabel(r.month)), axisLine: { lineStyle: { color: C.line } }, axisTick: { show: false }, axisLabel: { color: C.muted, fontSize: 7.5, interval: 5 } },
    yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { show: false } },
    series: [{ type: 'line', data: rows.map((r) => r.pm25), smooth: false, symbol: 'none', lineStyle: { width: 1.6, color: C.navy }, itemStyle: { color: C.navy }, areaStyle: { color: 'rgba(231,179,58,.14)' }, markLine: { silent: true, symbol: 'none', label: { show: false }, lineStyle: { type: 'dashed', color: C.terra, opacity: .45 }, data: [{ yAxis: 55 }] } }],
  });
}

export function ispuLegend() {
  return Object.entries(CAT_COLORS).map(([k, v]) => `<div class="row"><span class="sw" style="background:${v}"></span>${esc(k)}</div>`).join('');
}
export function usableLegend() {
  return `<div class="row"><span class="sw" style="background:${C.teal}"></span>≥95%</div><div class="row"><span class="sw" style="background:${C.yellow}"></span>80–95%</div><div class="row"><span class="sw" style="background:${C.terra}"></span>&lt;80%</div>`;
}



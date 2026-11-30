import { makeBarChart, makeChart, markLinePP, monthLabel, ppItem, tooltipBase } from '../charts.js';
import { openDetail } from '../detail-core.js';
import { bindRowActivate, detailHealthMonth, detailHealthStation, detailHealthYear, detailHospital, detailLag, detailOutcome, detailProvince, hospitalRows, per100Unit, provToggleHtml } from '../detail-views.js';
import { makeMap, provRampHtml } from '../maps.js';
import { ISLAND_COLORS, healthLag, healthSpan, healthStations, healthYears, kpiCard2, pickByPixel } from './overview.js';
import { periodText } from '../range-engine.js';
import { card, pageHead } from '../render.js';
import { $, $$, C, DATA, esc, fmt, fmtInt, fmtR, state, statusSlug } from '../state.js';

/* ------------------------------------------------------------------ health */
export function renderHealth() {
  const y = healthSpan();
  const scope = state.island === 'Semua' ? 'nasional' : state.island;
  const meta = `${DATA.view.label} · ${y.days} hari · ${scope} · kunjungan aktual`;
  const stations = healthStations();
  const totalResp = stations.reduce((a, r) => a + (r.resp_actual || 0), 0);
  const totalUnder5 = stations.reduce((a, r) => a + (r.resp_under5_actual || 0), 0);
  const totalOver60 = stations.reduce((a, r) => a + (r.resp_over60_actual || 0), 0);
  const under5Share = totalResp ? totalUnder5 / totalResp * 100 : null;
  const over60Share = totalResp ? totalOver60 / totalResp * 100 : null;
  const lag0 = healthLag()['0'] ? healthLag()['0'].resp : null;
  const healthTab = state.healthTable === 'rs' ? 'rs' : 'stasiun';
  const hospitalMeta = DATA.hospitals.meta;
  const stationPerHospital = new Set((DATA.hospitals.hospitals || []).map((h) => h.station)).size;
  const kpis = [
    { id: 'total', label: 'Kunjungan respirasi', value: totalResp, unit: 'kasus', baseline: `${y.days} hari · ${DATA.hospitals.meta.count} RS`, window: DATA.view.name, note: `aktual ${scope} · ${DATA.view.label}`,
      tip: [['Definisi', 'Jumlah kunjungan respirasi tercatat'], ['Cakupan', `${y.days} hari · ${DATA.hospitals.meta.count} RS · ${DATA.hospitals.meta.beds_total.toLocaleString('id-ID')} tempat tidur`], ['Rentang', DATA.view.label], ['Sifat', 'Beban layanan, bukan insidensi penduduk']],
      tipNote: 'Bukan kasus yang diatribusikan ke PM2.5.' },
    { id: 'under5', label: 'Kunjungan respirasi · balita', value: under5Share, unit: '%', baseline: `${fmtInt(totalUnder5)} kunjungan`, window: 'porsi respirasi', note: `porsi kunjungan balita dari total respirasi · ${DATA.view.label}`,
      tip: [['Definisi', 'Kunjungan balita ÷ total kunjungan respirasi'], ['Hitung', `${fmtInt(totalUnder5)} dari ${fmtInt(totalResp)} kunjungan`], ['Cakupan', `${y.days} hari · ${scope}`], ['Rentang', DATA.view.label]] },
    { id: 'over60', label: 'Kunjungan respirasi · lansia', value: over60Share, unit: '%', baseline: `${fmtInt(totalOver60)} kunjungan`, window: 'porsi respirasi', note: `porsi kunjungan usia 60+ dari total respirasi · ${DATA.view.label}`,
      tip: [['Definisi', 'Kunjungan usia 60+ ÷ total kunjungan respirasi'], ['Hitung', `${fmtInt(totalOver60)} dari ${fmtInt(totalResp)} kunjungan`], ['Cakupan', `${y.days} hari · ${scope}`], ['Rentang', DATA.view.label]] },
    { id: 'lag0', label: 'Asosiasi lag 0', value: lag0, unit: '', baseline: 'r anomali · hari sama', window: '2024–2026', note: 'Korelasi anomali PM2.5 dan kunjungan respirasi pada hari yang sama',
      tip: [['Definisi', 'Pearson anomali PM2.5 vs anomali kunjungan, hari sama'], ['Cakupan', '2024–2026 · minimal 30 hari tumpang tindih'], ['Rentang', '−1 sampai +1'], ['Sifat', 'Asosiatif, bukan kausal']] },
  ].map((k) => ({ ...k, value: k.id === 'lag0' ? fmtR(k.value) : k.id === 'total' ? fmtInt(k.value) : fmt(k.value, 1) })).map(kpiCard2).join('');
  return `${pageHead('Kesehatan', meta, `<span class="badge est" data-tip="Kunjungan rumah sakit yang tercatat. Bukan estimasi kasus akibat PM2.5.">Kunjungan aktual</span>`)}
  <div class="page-body">
    <div class="kpi-row">${kpis}</div>
    <div class="rs-strip">
      <span class="status-chip"><b>${fmtInt(hospitalMeta.count)}</b> rumah sakit mitra</span>
      <span class="status-chip"><b>${fmtInt(hospitalMeta.beds_total)}</b> tempat tidur</span>
      <span class="status-chip"><b>${fmt(hospitalMeta.count / Math.max(1, stationPerHospital), 0)}</b> RS per stasiun</span>
      <span class="status-chip total">${esc(DATA.view.label)} · <b>${fmtInt(y.days)}</b> hari</span>
    </div>
    <div class="grid-12">
      ${card('Distribusi kasus & dampak', `kasus · ${y.days} hari`, `<div class="chart" id="chart-health"></div>`, { cls: 'span-6 h-340', right: '<div class="card-sub">aktual</div>', period: 'range' })}
      ${card('Kasus respirasi & kematian per tahun', 'kasus · rentang sama tiap tahun', `<div class="chart" id="chart-health-year"></div>`, { cls: 'span-6 h-340', right: '<div class="card-sub">kasus · 2024–2026</div>' })}
    </div>
    <div class="grid-12">
      <section class="card span-12 h-460">
        <div class="card-head"><div class="card-title">PM2.5 dan kunjungan</div><div class="card-head-right"><div class="card-sub">dua panel · bukan dual axis</div><div class="card-sub period">${esc(periodText('full'))}</div></div></div>
        <div class="card-body" style="display:flex;flex-direction:column"><div class="legend-note" style="padding:5px 12px 0">atas: PM2.5 µg/m³ · bawah: kunjungan harian</div><div style="height:128px;flex:0 0 128px;position:relative"><div class="chart" id="chart-pm-month"></div></div><div style="height:128px;flex:0 0 128px;position:relative"><div class="chart" id="chart-resp-month"></div></div></div>
      </section>
    </div>
    <div class="grid-12">
      <section class="card map-card span-7 h-320">
        <div class="card-head"><div class="card-title">Peta kasus rumah sakit</div><div class="card-head-right"><div class="card-sub">${esc(DATA.view.label)}</div>${provToggleHtml()}</div></div>
        <div class="card-body"><div class="map" id="map-health"></div><div class="map-ramp" id="ramp-health">${provRampHtml()}</div></div>
      </section>
      ${card('Kunjungan per 100 TT vs PM2.5', `X rata-rata PM2.5 · Y kunjungan/100 TT`, `<div class="chart" id="chart-health-scatter"></div>`, { cls: 'span-5 h-320', right: '<div class="card-sub">µg/m³ · kasus</div>', period: 'range' })}
    </div>
    <div class="grid-12">
      ${card('Lag 0–14', 'r anomali', `<div class="chart" id="chart-lag"></div>`, { cls: 'span-7 h-320', right: '<div class="card-sub">r · lag 0–14</div>', period: 'full' })}
      ${card('Kelompok rentan', 'kunjungan harian · bulanan', `<div class="chart" id="chart-vulnerable"></div>`, { cls: 'span-5 h-320', right: '<div class="card-sub">bulanan</div>', period: 'full' })}
    </div>
    <div class="grid-12">
      <section class="card span-12 h-auto">
        <div class="card-head">
          <div class="card-title">Peringkat</div>
          <div class="card-head-right">
            <div class="seg" role="group" aria-label="Pilih tabel">
              <button type="button" data-health-table="stasiun" class="${healthTab === 'stasiun' ? 'active' : ''}" aria-pressed="${healthTab === 'stasiun'}">Stasiun</button>
              <button type="button" data-health-table="rs" class="${healthTab === 'rs' ? 'active' : ''}" aria-pressed="${healthTab === 'rs'}">Rumah sakit</button>
            </div>
            <div class="card-sub" id="health-table-sub">${healthTab === 'rs' ? per100Unit() : 'r lag 0 tertinggi'}</div>
            <div class="card-sub period">${esc(DATA.view.label)}</div>
          </div>
        </div>
        <div class="card-body"><div class="table-wrap" style="height:auto;max-height:360px"><table class="data" id="health-top-table"></table></div></div>
      </section>
    </div>
    <div class="grid-12">
      <section class="card span-12 h-auto">
        <div class="card-head"><div class="card-title">Kunjungan 7 outcome</div><div class="card-head-right"><div class="card-sub">${y.days} hari · ${esc(DATA.view.label)}</div></div></div>
        <div class="card-body"><div class="stat-grid">${DATA.health.outcomes.map((o) => `<div class="stat-block"><div class="k">${esc(o.label)}</div><div class="v">${fmtInt(y.actual[o.key])} <small>kasus</small></div><div class="n">${y.days} hari · aktual</div></div>`).join('')}</div></div>
      </section>
    </div>
  </div>`;
}

export function afterHealth() {
  makeObservedChart();
  makeHealthYearChart();
  makeHealthMonthlyCharts();
  makeHealthCaseMap();
  makeLagMultiChart();
  makeVulnerableChart();
  renderHealthTopTable();
  makeHealthScatter();
}

export function makeObservedChart(id = 'chart-health', opts = {}) {
  const el = document.getElementById(id);
  if (!el) return null;
  const y = healthSpan();
  const outcomes = DATA.health.outcomes;
  const actual = outcomes.map((o) => y.actual[o.key] || 0);
  const chart = makeChart(id, {
    aria: { enabled: true },
    grid: opts.grid || { left: 104, right: 64, top: 14, bottom: 20 },
    tooltip: {
      ...tooltipBase(),
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (ps) => {
        const i = ps[0].dataIndex;
        return `<b>${outcomes[i].label}</b><br>${fmtInt(actual[i])} kunjungan<br><span style="opacity:.7">${esc(DATA.view.label)}</span>`;
      },
    },
    xAxis: { type: 'value', splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 8.5, hideOverlap: true, formatter: (v) => fmtInt(v) } },
    yAxis: { type: 'category', inverse: true, data: outcomes.map((o) => o.label), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: C.navy, fontSize: opts.yFont || 9.5, interval: 0 } },
    series: [
      { name: 'Kunjungan', type: 'bar', data: actual, barWidth: 11, itemStyle: { color: C.navy, borderRadius: [0, 3, 3, 0] }, label: { show: true, position: 'right', fontFamily: 'IBM Plex Mono', fontSize: 8.5, color: C.navy, formatter: (p) => fmtInt(p.value) } },
    ],
  });
  if (!chart) return null;
  pickByPixel(chart, el, 'y', (i) => {
    const o = outcomes[i];
    if (!o) return;
    const spec = detailOutcome(o.key);
    if (spec) openDetail(spec);
  });
  return chart;
}
export function makeHealthYearChart() {
  const years = healthYears();
  const chart = makeChart('chart-health-year', {
    aria: { enabled: true },
    grid: { left: 50, right: 12, top: 28, bottom: 26 },
    legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 6, textStyle: { fontSize: 9, color: C.muted } },
    tooltip: { ...tooltipBase(), trigger: 'axis' },
    xAxis: { type: 'category', data: years.map((r) => String(r.year)), axisLine: { lineStyle: { color: C.line } }, axisTick: { show: false }, axisLabel: { color: C.muted, fontSize: 9 } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 8.5, formatter: (v) => fmtInt(v) } },
    series: [
      { name: 'Respirasi', type: 'bar', data: years.map((r) => r.actual.resp || 0), barWidth: 22, itemStyle: { color: C.navy, borderRadius: [3, 3, 0, 0] } },
      { name: 'Kematian', type: 'bar', data: years.map((r) => r.actual.death || 0), barWidth: 22, itemStyle: { color: C.terra, borderRadius: [3, 3, 0, 0] } },
    ],
  });
  pickByPixel(chart, document.getElementById('chart-health-year'), 'x', (i) => {
    const r = years[i];
    if (!r) return;
    const spec = detailHealthYear(r.year);
    if (spec) openDetail(spec);
  });
}
export function makeHealthMonthlyCharts() {
  const rows = state.island === 'Semua' ? DATA.health.monthly : (DATA.health.monthly_island || []).filter((r) => r.island === state.island);
  const months = Array.from(new Set(rows.map((r) => r.month))).sort();
  const by = new Map(rows.map((r) => [r.month, r]));
  const pmRows = DATA.time.monthly || [];
  const pmBy = new Map(pmRows.map((r) => [r.month, r.pm25]));
  const x = months.map((m) => monthLabel(m));
  const chartPm = makeChart('chart-pm-month', {
    aria: { enabled: true },
    grid: { left: 40, right: 12, top: 6, bottom: 18 },
    tooltip: { ...tooltipBase(), trigger: 'axis', formatter: (ps) => `<b>${ps[0].axisValue}</b><br>PM2.5 ${fmt(ps[0].value, 1)} µg/m³` },
    xAxis: { type: 'category', data: x, axisLabel: { color: C.muted, fontSize: 7.5, interval: 4 }, axisTick: { show: false } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 8 } },
    series: [{ type: 'line', data: months.map((m) => pmBy.get(m) ?? null), showSymbol: false, lineStyle: { width: 1.8, color: C.teal }, itemStyle: { color: C.teal }, markLine: { silent: true, symbol: 'none', label: { show: false }, lineStyle: { type: 'dashed', color: C.terra, width: 1, opacity: .6 }, data: [{ yAxis: 55 }] } }],
  });
  const chartResp = makeChart('chart-resp-month', {
    aria: { enabled: true },
    grid: { left: 40, right: 12, top: 6, bottom: 22 },
    tooltip: { ...tooltipBase(), trigger: 'axis', formatter: (ps) => `<b>${ps[0].axisValue}</b><br>${fmt(ps[0].value, 1)} kunjungan/hari` },
    xAxis: { type: 'category', data: x, axisLabel: { color: C.muted, fontSize: 7.5, interval: 4 }, axisTick: { show: false } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 8 } },
    series: [{ type: 'line', data: months.map((m) => by.get(m) ? by.get(m).resp : null), showSymbol: false, lineStyle: { width: 1.8, color: C.navy }, itemStyle: { color: C.navy } }],
  });
  const pickMonth = (idx) => {
    const m = months[idx];
    if (!m) return;
    const spec = detailHealthMonth(m);
    if (spec) openDetail(spec);
  };
  pickByPixel(chartPm, document.getElementById('chart-pm-month'), 'x', pickMonth);
  pickByPixel(chartResp, document.getElementById('chart-resp-month'), 'x', pickMonth);
}
export function makeLagMultiChart() {
  const lag = healthLag();
  const keys = Object.keys(lag).sort((a, b) => Number(a) - Number(b));
  const defs = [
    ['resp', 'Respirasi total', C.navy, false],
    ['resp_admissions_under5', 'Balita', '#C98A12', false],
    ['resp_admissions_over60', 'Lansia', '#7B6BB0', false],
    ['asthma_emergency_cases', 'Asma', '#2F8FB0', true],
    ['copd_admissions', 'PPOK', '#C0453C', true],
  ];
  const all = keys.flatMap((k) => defs.map(([key]) => lag[k][key]).filter((v) => typeof v === 'number' && !Number.isNaN(v)));
  const lo = all.length ? Math.min(...all) : 0;
  const hi = all.length ? Math.max(...all) : 1;
  const pad = Math.max(0.005, (hi - lo) * 0.15);
  const chart = makeChart('chart-lag', {
    aria: { enabled: true },
    grid: { left: 42, right: 12, top: 30, bottom: 26 },
    legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 7, textStyle: { fontSize: 8, color: C.muted } },
    tooltip: { ...tooltipBase(), trigger: 'axis' },
    xAxis: { type: 'category', data: keys, axisLabel: { color: C.muted, fontSize: 8 }, axisTick: { show: false } },
    yAxis: { type: 'value', min: Number((lo - pad).toFixed(3)), max: Number((hi + pad).toFixed(3)), splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 8, formatter: (v) => fmt(v, 2) } },
    series: defs.map(([key, label, color, dashed]) => ({ name: label, type: 'line', data: keys.map((k) => lag[k][key]), symbol: 'circle', symbolSize: 3, lineStyle: { width: 1.8, color, type: dashed ? 'dashed' : 'solid' }, itemStyle: { color } })),
  });
  pickByPixel(chart, document.getElementById('chart-lag'), 'x', (idx) => {
    const k = keys[idx];
    if (k == null) return;
    const spec = detailLag(k);
    if (spec) openDetail(spec);
  });
}function makeVulnerableChart() {
  const rows = state.island === 'Semua' ? DATA.health.monthly : (DATA.health.monthly_island || []).filter((r) => r.island === state.island);
  const months = Array.from(new Set(rows.map((r) => r.month))).sort();
  const by = new Map(rows.map((r) => [r.month, r]));
  const chart = makeChart('chart-vulnerable', {
    aria: { enabled: true },
    grid: { left: 42, right: 12, top: 30, bottom: 26 },
    legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 7, textStyle: { fontSize: 8, color: C.muted } },
    tooltip: { ...tooltipBase(), trigger: 'axis' },
    xAxis: { type: 'category', data: months.map((m) => monthLabel(m)), axisLabel: { color: C.muted, fontSize: 7.5, interval: 4 }, axisTick: { show: false } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 8 } },
    series: [
      { name: 'Balita', type: 'line', data: months.map((m) => by.get(m) ? by.get(m).under5 : null), smooth: false, symbol: 'none', lineStyle: { width: 1.8, color: '#C98A12' }, itemStyle: { color: '#C98A12' } },
      { name: 'Lansia', type: 'line', data: months.map((m) => by.get(m) ? by.get(m).over60 : null), smooth: false, symbol: 'none', lineStyle: { width: 1.8, color: '#7B6BB0' }, itemStyle: { color: '#7B6BB0' } },
    ],
  });
  pickByPixel(chart, document.getElementById('chart-vulnerable'), 'x', (idx) => {
    const m = months[idx];
    if (!m) return;
    const spec = detailHealthMonth(m);
    if (spec) openDetail(spec);
  });
}function renderHealthTopTable() {
  const el = $('#health-top-table');
  if (!el) return;
  if (state.healthTable === 'rs') {
    const rows = hospitalRows().slice().sort((a, b) => (b.per100beds || 0) - (a.per100beds || 0)).slice(0, 10);
    el.innerHTML = `<thead><tr><th>Rumah sakit</th><th>Kota</th><th>Kelas</th><th class="num">Tempat tidur</th><th class="num">Kunjungan</th><th class="num">Kunjungan per 100 tempat tidur</th></tr></thead><tbody>${rows.map((h) => `<tr data-hospital-row="${esc(h.id)}" tabindex="0"><td>${esc(h.name)}</td><td>${esc(h.city)}</td><td>${esc(h.kelas)}</td><td class="num">${fmtInt(h.beds)}</td><td class="num">${fmtInt(h.actual.resp)}</td><td class="num">${fmt(h.per100beds, 0)}</td></tr>`).join('')}</tbody>`;
    bindRowActivate('#health-top-table tbody tr', 'data-hospital-row', detailHospital);
    return;
  }
  const rows = healthStations().slice().sort((a, b) => (b.lag0_resp || 0) - (a.lag0_resp || 0)).slice(0, 10);
  el.innerHTML = `<thead><tr><th>Stasiun</th><th>Pulau</th><th class="num">Kunjungan</th><th class="num">Balita</th><th class="num">r lag 0</th><th class="num">Hari episode</th><th>Status</th></tr></thead><tbody>${rows.map((r) => `<tr data-health-station="${esc(r.station)}" tabindex="0"><td class="mono">${esc(r.station)}</td><td>${esc(r.island)}</td><td class="num">${fmtInt(r.resp_actual)}</td><td class="num">${fmtInt(r.resp_under5_actual)}</td><td class="num">${r.lag0_resp == null ? '—' : fmtR(r.lag0_resp)}</td><td class="num">${fmtInt(r.episode_days)}</td><td><span class="st ${statusSlug(r.status)}">${esc(r.status)}</span></td></tr>`).join('')}</tbody>`;
  bindRowActivate('#health-top-table tbody tr', 'data-health-station', detailHealthStation);
}

export function setHealthTable(kind) {
  state.healthTable = kind === 'rs' ? 'rs' : 'stasiun';
  $$('[data-health-table]').forEach((b) => {
    const on = b.dataset.healthTable === state.healthTable;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  const sub = $('#health-table-sub');
  if (sub) sub.textContent = state.healthTable === 'rs' ? per100Unit() : 'r lag 0 tertinggi';
  renderHealthTopTable();
}

export function makeHealthCaseMap() {
  const el = document.getElementById('map-health');
  if (!el) return null;
  return makeMap('map-health', [], {
    islands: false,
    zoom: true,
    choropleth: { onProvince: (name) => { const spec = detailProvince(name); if (spec) openDetail(spec); } },
  });
}
export function stationBeds() {
  const m = new Map();
  (DATA.hospitals.hospitals || []).forEach((h) => {
    const cur = m.get(h.station) || { beds: 0, resp: 0 };
    cur.beds += h.beds || 0;
    cur.resp += (h.actual && h.actual.resp) || 0;
    m.set(h.station, cur);
  });
  return m;
}

export function makeHealthScatter() {
  const st = DATA.stationsById;
  const beds = stationBeds();
  const rows = healthStations().map((r) => {
    const b = beds.get(r.station);
    return {
      station: r.station, island: r.island, pm: st.get(r.station) ? st.get(r.station).mean_2026 : null,
      per100: b && b.beds ? b.resp / b.beds * 100 : null, episode: r.episode_days, actual: r.resp_actual,
    };
  }).filter((r) => r.pm != null && r.per100 != null);
  const pts = rows.map((r) => [r.pm, r.per100, r.episode, r.station, r.island, r.actual]);
  const chart = makeChart('chart-health-scatter', {
    aria: { enabled: true },
    grid: { left: 46, right: 16, top: 30, bottom: 34 },
    tooltip: { ...tooltipBase(), formatter: (p) => `<b>${esc(p.value[3])}</b><br>PM2.5 ${fmt(p.value[0], 1)} µg/m³<br>${fmt(p.value[1], 0)} kunjungan/100 TT<br>${fmtInt(p.value[5])} kunjungan · ${esc(p.value[4])}` },
    xAxis: { type: 'value', name: 'rata-rata PM2.5 (µg/m³)', nameLocation: 'middle', nameGap: 20, nameTextStyle: { fontSize: 9, color: C.muted }, splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 8 } },
    yAxis: { type: 'value', name: 'kunjungan/100 TT', nameGap: 16, nameTextStyle: { fontSize: 9, color: C.muted }, splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 8, formatter: (v) => fmt(v, 0) } },
    series: [{
      type: 'scatter', data: pts, symbolSize: (v) => 5 + Math.min(9, Math.sqrt(v[2] || 1) / 3.5),
      itemStyle: { color: (p) => ISLAND_COLORS[p.value[4]] || C.navy, borderColor: C.paper, borderWidth: 1 },
      label: { show: true, position: 'top', fontSize: 7.5, color: C.muted, distance: 4, formatter: (p) => (p.value[1] > 80 || p.value[0] > 250 ? p.value[3] : '') },
      labelLayout: { hideOverlap: true },
      markLine: markLinePP(ppItem('x', 55, 'PP 55', C.yellow)),
    }],
  });
  chart.on('click', (p) => {
    if (p.seriesType !== 'scatter') return;
    const id = p.value[3];
    if (!id) return;
    const spec = detailHealthStation(id);
    if (spec) openDetail(spec);
  });
}
export function renderHealthPanel() {
  const el = $('#health-panel');
  if (!el) return;
  const tab = state.tab.kesehatan || 'lag';
  if (tab === 'beban') {
    el.innerHTML = `<div class="chart" id="health-panel-chart"></div>`;
    const rows = healthStations().slice(0, 10).map((r) => ({ id: r.station, value: r.resp_actual, status: r.status })).reverse();
    if (!rows.length) {
      el.innerHTML = `<div class="empty">Tidak ada stasiun pada filter ini</div>`;
      return;
    }
    makeBarChart('health-panel-chart', rows, { horizontal: true, color: (r) => r.value > 3000 ? C.terra : C.navy, label: (r) => fmtInt(r.value), grid: { left: 54, right: 44, top: 6, bottom: 6 }, yFont: 9 });
    return;
  }
  if (tab === 'tahun') {
    el.innerHTML = `<div class="chart" id="health-panel-chart"></div>`;
    const years = healthYears();
    makeChart('health-panel-chart', {
      aria: { enabled: true },
      grid: { left: 42, right: 12, top: 28, bottom: 26 },
      legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 6, textStyle: { fontSize: 9, color: C.muted } },
      tooltip: { ...tooltipBase(), trigger: 'axis' },
      xAxis: { type: 'category', data: years.map((r) => String(r.year)), axisLine: { lineStyle: { color: C.line } }, axisTick: { show: false }, axisLabel: { color: C.muted, fontSize: 9 } },
      yAxis: { type: 'value', splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 8.5, formatter: (v) => fmtInt(v) } },
      series: [
        { name: 'Respirasi', type: 'bar', data: years.map((r) => r.actual.resp || 0), barWidth: 26, itemStyle: { color: C.navy, borderRadius: [3, 3, 0, 0] } },
        { name: 'Kematian', type: 'bar', data: years.map((r) => r.actual.death || 0), barWidth: 26, itemStyle: { color: C.terra, borderRadius: [3, 3, 0, 0] } },
      ],
    });
    return;
  }
  el.innerHTML = `<div style="padding:10px 12px 0"><select class="select wide" id="lag-select" aria-label="Pilih outcome">${DATA.health.outcomes.map((o) => `<option value="${o.key}" ${o.key === state.lagOutcome ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></div><div class="chart" id="health-panel-chart"></div>`;
  const sel = $('#lag-select');
  if (sel) sel.addEventListener('change', () => { state.lagOutcome = sel.value; renderHealthPanel(); });
  const lag = healthLag();
  const keys = Object.keys(lag).sort((a, b) => Number(a) - Number(b));
  makeChart('health-panel-chart', {
    aria: { enabled: true },
    grid: { left: 42, right: 16, top: 18, bottom: 28 },
    tooltip: { ...tooltipBase(), trigger: 'axis', formatter: (ps) => `<b>lag ${ps[0].axisValue}</b><br>r = ${fmtR(ps[0].value)}` },
    xAxis: { type: 'category', data: keys, axisLine: { lineStyle: { color: C.line } }, axisTick: { show: false }, axisLabel: { color: C.muted, fontSize: 9 } },
    yAxis: { type: 'value', min: 0.25, max: 0.4, interval: 0.05, splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 8.5, formatter: (v) => fmt(v, 2) } },
    series: [{ type: 'line', data: keys.map((k) => lag[k][state.lagOutcome]), smooth: false, symbol: 'circle', symbolSize: 4, lineStyle: { width: 2, color: C.navy }, itemStyle: { color: C.navy }, areaStyle: { color: 'rgba(231,179,58,.14)' } }],
  });
}


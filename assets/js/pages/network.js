import { makeChart, markLinePP, monthLabel, ppItem, tooltipBase } from '../charts.js';
import { openDetail } from '../detail-core.js';
import { bindRowActivate, detailCompleteness, detailNetworkStation, detailQc } from '../detail-views.js';
import { makeMap } from '../maps.js';
import { kpiCard2, pickByPixel } from './overview.js';
import { networkMeanPeriod, periodText } from '../range-engine.js';
import { card, pageHead } from '../render.js';
import { $, C, DATA, QC_COLOR, STATUS_ORDER, esc, fmt, fmtInt, qcLabel, state, statusSlug } from '../state.js';

/* ------------------------------------------------------------------ network */
export function networkRows() {
  if (state.island === 'Semua') return DATA.network.stations;
  return DATA.network.stations.filter((s) => s.island === state.island);
}

export function renderNetwork() {
  const d = DATA.meta.data_quality;
  const rows = networkRows();
  const provinces = new Set(rows.map((r) => r.province)).size;
  const islands = new Set(rows.map((r) => r.island)).size;
  const meta = `${rows.length} stasiun · ${provinces} provinsi · ${islands} pulau`;
  const counts = Object.fromEntries(STATUS_ORDER.map((s) => [s, rows.filter((r) => r.status === s).length]));
  const strip = STATUS_ORDER.map((s) => `<span class="status-chip"><span class="dot" style="background:${s === 'Baik' ? C.teal : s === 'Perhatian' ? C.yellow : s === 'Terbatas' ? C.terra : s === 'Tidak memadai' ? '#C0453C' : C.red}"></span>${esc(s)} <b>${counts[s] || 0}</b></span>`).join('');
  const worst = rows.slice().sort((a, b) => a.usable_pct - b.usable_pct)[0];
  const validPct = d.valid_overall_pct;
  const usablePct = d.usable_station_days / d.daily_station_days * 100;
  const kpis = [
    { id: 'rows', label: 'Baris pengamatan', value: fmtInt(d.raw_rows), unit: 'baris', baseline: '27 berkas AQMS', window: '2024–2026', note: 'Baris mentah 27 berkas AQMS' },
    { id: 'valid', label: 'Baris lolos pemeriksaan', value: fmt(validPct, 1), unit: '%', baseline: `${fmtInt(d.valid_rows)} baris`, window: 'pemeriksaan', note: 'Porsi baris yang lolos pemeriksaan kualitas data' },
    { id: 'usable', label: 'Hari-stasiun layak', value: fmt(usablePct, 1), unit: '%', baseline: `${fmtInt(d.usable_station_days)}/${fmtInt(d.daily_station_days)}`, window: '≥18 jam', note: 'Hari dengan minimal 18 jam data yang lolos pemeriksaan' },
    { id: 'fragile', label: 'Stasiun paling rapuh', value: worst ? worst.station : '—', unit: '', baseline: worst ? `${fmt(worst.usable_pct, 1)}% layak` : '', window: '2024–2026', note: worst ? `${worst.station} · ${worst.status} · ${fmt(worst.usable_pct, 1)}% hari layak` : '' },
  ].map(kpiCard2).join('');
  const qc = DATA.network.qc_totals || {};
  const qcTotal = Object.values(qc).reduce((a, v) => a + v, 0) || 1;
  const qcLegend = Object.entries(qc).map(([k, v]) => `<span class="item"><span class="sw" style="background:${QC_COLOR[k] || C.grey}"></span>${qcLabel(k)} ${fmt(v / qcTotal * 100, 1)}%</span>`).join('');
  const exclusions = DATA.network.exclusions || {};
  return `${pageHead('Jaringan', meta, `<span class="pill warning" data-tip="${esc(DATA.network.blind_spots.join(' · '))}">${DATA.network.blind_spots.length} wilayah tanpa stasiun</span>`)}
  <div class="page-body">
    <div class="kpi-row">${kpis}</div>
    <div class="network-strip">${strip}<span class="status-chip total">Total <b>${rows.length}</b></span></div>
    <div class="grid-12">
      <section class="card span-6 h-320">
        <div class="card-head"><div class="card-title">Peta status</div><div class="card-head-right"><div class="card-sub">status stasiun</div><div class="card-sub period">${esc(periodText('full'))}</div></div></div>
        <div class="card-body"><div class="map" id="map-network"></div><div class="map-legend" id="legend-network"></div></div>
      </section>
      ${card('Hasil pemeriksaan data', 'proporsi baris', `<div class="chart" id="chart-qc"></div>` + `<div class="stack-legend">${qcLegend}</div>`, { cls: 'span-6 h-320', right: `<div class="card-sub">${fmtInt(qcTotal)} baris</div>`, period: 'full' })}
    </div>
    <div class="grid-12">
      <section class="card span-6 h-240">
        <div class="card-head"><div class="card-title">Eksklusi & pengecualian</div><div class="card-head-right"><div class="card-sub">diagnostik</div><div class="card-sub period">${esc(periodText('full'))}</div></div></div>
        <div class="card-body"><div class="stat-grid">${Object.entries(exclusions).map(([k, v]) => `<div class="stat-block"><div class="k">${esc(k)}</div><div class="v" style="font-size:9px;white-space:normal">${esc(v)}</div></div>`).join('')}</div></div>
      </section>
      <section class="card span-6 h-240">
        <div class="card-head"><div class="card-title">Blind spot</div><div class="card-head-right"><div class="card-sub">tanpa stasiun</div><div class="card-sub period">${esc(periodText('full'))}</div></div></div>
        <div class="card-body" style="padding:12px;display:flex;flex-direction:column;gap:8px">${DATA.network.blind_spots.map((b) => `<span class="pill warning">${esc(b)}</span>`).join('')}</div>
      </section>
    </div>
    <div class="grid-12">
      ${card('Matriks kelengkapan stasiun × bulan', '% hari layak', `<div class="chart" id="chart-completeness-matrix"></div>`, { cls: 'span-12 h-420', right: '<div class="card-sub">hari layak / hari kalender</div>', period: 'full' })}
    </div>
    <div class="grid-12">
      ${card('Prioritas pemantauan', 'X gap data · Y rata-rata', `<div class="chart" id="chart-priority"></div>`, { cls: 'span-7 h-320', right: '<div class="card-sub">mean vs gap</div>', period: networkMeanPeriod() })}
      ${card('Titik perhatian', 'gap >20% atau status buruk', `<div class="table-wrap" style="height:auto;max-height:320px"><table class="data" id="network-attention"></table></div>`, { cls: 'span-5 h-auto', right: '<div class="card-sub">perhatian</div>', period: 'full' })}
    </div>
    <section class="card span-12 h-auto">
      <div class="card-head"><div class="card-title">Status 27 stasiun</div><div class="card-head-right"><div class="card-sub">kelengkapan terendah dulu</div><div class="card-sub period">${esc(periodText('full'))}</div></div></div>
      <div class="card-body"><div class="table-wrap" style="height:auto;max-height:360px"><table class="data" id="network-table"></table></div></div>
    </section>
  </div>`;
}

export function afterNetwork() {
  const rows = networkRows();
  makeMap('map-network', rows.map((s) => ({ id: s.station, lat: s.lat, lon: s.lon, color: s.status === 'Baik' ? C.teal : s.status === 'Perhatian' ? C.yellow : s.status === 'Terbatas' ? C.terra : s.status === 'Tidak memadai' ? '#C0453C' : C.red, r: 3.5 + Math.min(7, s.usable_pct / 22), selected: s.station === state.station, popup: `<b>${esc(s.station)}</b><br>${esc(s.status)} · ${fmt(s.usable_pct, 1)}%<br>${fmt(s.mean_2026, 1)} µg/m³` })), {
    onClick: (id) => { const spec = detailNetworkStation(id); if (spec) openDetail(spec); },
    legend: STATUS_ORDER.map((s) => `<div class="row"><span class="sw" style="background:${s === 'Baik' ? C.teal : s === 'Perhatian' ? C.yellow : s === 'Terbatas' ? C.terra : s === 'Tidak memadai' ? '#C0453C' : C.red}"></span>${esc(s)}</div>`).join(''),
    badge: 'status',
    labels: false,
  });
  makeQcChart();
  makeCompletenessMatrix();
  makePriorityChart(rows);
  renderNetworkTables();
}
/* Proporsi hasil pemeriksaan data sebagai donat; nama & warna ada di legenda bawah. */
export function makeQcChart() {
  const qc = DATA.network.qc_totals || {};
  const rows = Object.entries(qc).map(([key, value]) => ({ key, name: qcLabel(key), value }));
  const total = rows.reduce((a, r) => a + r.value, 0) || 1;
  const chart = makeChart('chart-qc', {
    aria: { enabled: true },
    tooltip: {
      ...tooltipBase(),
      trigger: 'item',
      formatter: (p) => `<b>${esc(p.name)}</b><br>${fmtInt(p.value)} baris · ${fmt(p.percent, 1)}%`,
    },
    series: [{
      type: 'pie',
      radius: ['52%', '76%'],
      center: ['50%', '50%'],
      avoidLabelOverlap: true,
      minAngle: 3,
      padAngle: 0.6,
      itemStyle: { borderColor: C.paper, borderWidth: 1.5, borderRadius: 2 },
      data: rows.map((r) => ({ name: r.name, value: r.value, itemStyle: { color: QC_COLOR[r.key] || C.grey } })),
      /* Nama & warna tiap segmen ada di legenda bawah kartu; kanvas cukup
         menampilkan total di tengah supaya label luar tidak bertumpuk. */
      label: {
        show: true,
        position: 'inside',
        fontFamily: 'IBM Plex Mono',
        fontSize: 9,
        color: '#FFFFFF',
        formatter: (p) => (p.percent >= 8 ? `${fmt(p.percent, 1)}%` : ''),
      },
      labelLine: { show: false },
      emphasis: {
        scale: true,
        scaleSize: 4,
        label: { show: true, fontSize: 9 },
      },
    }],
    graphic: [{
      type: 'text',
      left: 'center',
      top: 'middle',
      style: {
        text: `${fmtInt(total)}\nbaris`,
        textAlign: 'center',
        fill: C.navy,
        font: '600 11px "IBM Plex Mono", monospace',
        lineHeight: 13,
      },
      silent: true,
    }],
  });
  chart.on('click', (p) => {
    const r = rows[p.dataIndex];
    if (!r) return;
    const spec = detailQc(r.key);
    if (spec) openDetail(spec);
  });
  return chart;
}
export function makeCompletenessMatrix() {
  const comp = DATA.network.completeness || [];
  const rows = networkRows().map((r) => r.station).sort();
  const months = Array.from(new Set(comp.map((r) => r.month))).sort();
  const by = new Map(comp.map((r) => [`${r.station}|${r.month}`, r.pct]));
  const data = [];
  rows.forEach((st, yi) => months.forEach((mo, xi) => { const v = by.get(`${st}|${mo}`); data.push([xi, yi, v == null ? null : v, st, mo]); }));
  const chart = makeChart('chart-completeness-matrix', {
    aria: { enabled: true },
    grid: { left: 56, right: 18, top: 8, bottom: 34 },
    tooltip: { ...tooltipBase(), formatter: (p) => { const [x, y, v, st, mo] = p.value; return `<b>${esc(st)} · ${mo}</b><br>${v == null ? 'tidak ada data' : fmt(v, 1) + '% hari layak'}`; } },
    xAxis: { type: 'category', data: months.map((m) => monthLabel(m)), axisLabel: { color: C.muted, fontSize: 7, interval: 2 }, axisTick: { show: false } },
    yAxis: { type: 'category', data: rows, axisLabel: { color: C.navy, fontSize: 7.5 }, axisTick: { show: false } },
    visualMap: { show: false, dimension: 2, pieces: [{ lte: 80, color: C.terra }, { gt: 80, lte: 95, color: C.yellow }, { gt: 95, color: C.teal }] },
    series: [{ type: 'heatmap', data, itemStyle: { borderColor: C.paper, borderWidth: 1 } }],
  });
  pickByPixel(chart, document.getElementById('chart-completeness-matrix'), 'x', (xi, yiV) => {
    const yi = Math.round(Number(yiV));
    const st = rows[yi];
    const mo = months[xi];
    if (!st || !mo) return;
    const spec = detailCompleteness(st, mo);
    if (spec) openDetail(spec);
  });
}
export function renderNetworkTables() {
  const rows = networkRows();
  const attention = $('#network-attention');
  if (attention) {
    const att = rows.filter((r) => r.gap > 20 || r.status !== 'Baik').sort((a, b) => b.gap - a.gap);
    attention.innerHTML = `<thead><tr><th>Stasiun</th><th class="num">Gap</th><th class="num">Rata-rata</th><th>Status</th></tr></thead><tbody>${att.map((r) => `<tr data-net-station="${esc(r.station)}" tabindex="0"><td class="mono">${esc(r.station)}</td><td class="num">${fmt(r.gap, 1)}%</td><td class="num">${fmt(r.mean_2026, 1)}</td><td><span class="st ${statusSlug(r.status)}">${esc(r.status)}</span></td></tr>`).join('')}</tbody>`;
  }
  const table = $('#network-table');
  if (table) {
    const sorted = rows.slice().sort((a, b) => a.usable_pct - b.usable_pct);
    table.innerHTML = `<thead><tr><th>Stasiun</th><th>Kota/Pulau</th><th class="num">Lolos</th><th class="num">Layak</th><th class="num">Gap</th><th class="num">Rata-rata</th><th class="num">Hari data</th><th>Status</th></tr></thead><tbody>${sorted.map((r) => { const st = DATA.stationsById.get(r.station); const valid = DATA.network.valid_pct_by_station[r.station]; return `<tr data-net-station="${esc(r.station)}" tabindex="0"><td class="mono">${esc(r.station)}</td><td>${esc(st ? st.city : '')} · ${esc(r.island)}</td><td class="num">${valid == null ? '—' : fmt(valid, 1)}%</td><td class="num">${fmt(r.usable_pct, 1)}%</td><td class="num">${fmt(r.gap, 1)}%</td><td class="num">${fmt(r.mean_2026, 1)}</td><td class="num">${fmtInt(r.days_2026)}</td><td><span class="st ${statusSlug(r.status)}">${esc(r.status)}</span></td></tr>`; }).join('')}</tbody>`;
  }
  bindRowActivate('[data-net-station]', 'data-net-station', detailNetworkStation);
}

export function makePriorityChart(rows) {
  const pts = rows.filter((r) => r.mean_2026 != null).map((r) => [r.gap, r.mean_2026, r.days_2026, r.station, r.status]);
  const chart = makeChart('chart-priority', {
    aria: { enabled: true },
    grid: { left: 44, right: 16, top: 28, bottom: 30 },
    tooltip: { ...tooltipBase(), formatter: (p) => `<b>${esc(p.value[3])}</b><br>gap ${fmt(p.value[0], 1)}%<br>mean ${fmt(p.value[1], 1)} µg/m³<br>${esc(p.value[4])}` },
    xAxis: { type: 'value', min: 0, max: 40, name: 'gap data (%)', nameLocation: 'middle', nameGap: 18, nameTextStyle: { fontSize: 8.5, color: C.muted }, splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 8 } },
    yAxis: { type: 'value', name: 'µg/m³', nameGap: 14, nameTextStyle: { fontSize: 8.5, color: C.muted }, splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 8 } },
    series: [{
      type: 'scatter',
      data: pts,
      symbolSize: (v) => 5 + Math.min(7, v[2] / 14),
      itemStyle: { color: (p) => p.data[4] === 'Baik' ? C.teal : p.data[4] === 'Perhatian' ? C.yellow : p.data[4] === 'Terbatas' ? C.terra : p.data[4] === 'Tidak memadai' ? '#C0453C' : C.red, borderColor: C.paper, borderWidth: 1 },
      label: { show: true, position: 'right', offset: [5, 0], align: 'left', verticalAlign: 'middle', fontSize: 7.5, color: C.muted, formatter: (p) => (p.value[1] > 150 || p.value[0] > 8) ? p.value[3] : '' },
      labelLayout: { hideOverlap: true },
      markLine: markLinePP(ppItem('y', 55, 'PP 55', C.yellow), { xAxis: 10, lineStyle: { type: [4, 3], width: 1, color: C.muted, opacity: .5 }, label: { show: false } }, { yAxis: 100, lineStyle: { type: [4, 3], width: 1, color: C.muted, opacity: .4 }, label: { show: false } }),
    }],
  });
  chart.on('click', (p) => {
    if (p.seriesType !== 'scatter') return;
    const id = p.value[3];
    if (!id) return;
    const spec = detailNetworkStation(id);
    if (spec) openDetail(spec);
  });
}


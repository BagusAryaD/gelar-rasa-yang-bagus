import { makeBarChart, makeChart, makeCycleChart, makeMonthlyChart, makeSiteClassChart, tooltipBase } from '../charts.js';
import { detailIsland, detailIslandCategory, detailMetrics, detailMonth, detailStack, openDetail } from '../detail-core.js';
import { detailProvince, detailStation, provToggleHtml, stationTip } from '../detail-views.js';
import { scopeLabel } from '../diurnal.js';
import { makeMap, provRampHtml } from '../maps.js';
import { makeObservedChart } from './health.js';
import { diurnalNote } from './time.js';
import { shortDate } from '../range-engine.js';
import { card, pageHead } from '../render.js';
import { $, C, CAT_COLORS, DATA, PAGE_NAMES, catColor, esc, fmt, fmtInt, fmtRatio, pmColor, state, statusSlug } from '../state.js';

/* ------------------------------------------------------------------ overview */
export function filteredStations() {
  return DATA.stations.stations.filter((s) => state.island === 'Semua' || s.island === state.island);
}

export function topRows() {
  const map = new Map(DATA.stations.stations.map((s) => [s.id, s]));
  return DATA.overview.top26
    .map((r) => ({ ...map.get(r.station), ...r, id: r.station }))
    .filter((r) => state.island === 'Semua' || r.island === state.island)
    .filter((r) => r.mean_2026 !== null && r.mean_2026 !== undefined)
    .sort((a, b) => b.mean_2026 - a.mean_2026);
}

export function kpiCard(k) {
  const value = k.id === 'resp' ? fmtInt(k.value) : fmt(k.value, 1);
  const est = k.id === 'resp';
  return `<div class="kpi" data-id="${k.id}">
    <div class="kpi-top"><div class="kpi-label">${k.label}</div><span class="info" tabindex="0" data-tip="${esc(k.note)}">i</span></div>
    <div class="kpi-value-row"><span class="kpi-value">${value}</span><span class="kpi-unit">${k.unit}</span></div>
    <div class="kpi-bottom"><span class="kpi-base ${est ? 'est' : ''}">${k.baseline}</span>${k.window ? `<span class="kpi-window">${k.window}</span>` : ''}</div>
  </div>`;
}

export function categoryFromPm(v) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return 'Tanpa data';
  if (v <= 15.5) return 'Baik';
  if (v <= 55.4) return 'Sedang';
  if (v <= 150.4) return 'Tidak Sehat';
  if (v <= 250.4) return 'Sangat Tidak Sehat';
  return 'Berbahaya';
}
export function catBadge(cat, share) {
  const c = CAT_COLORS[cat] || '#C3CAD9';
  const label = share == null ? cat : `${cat} · ${fmt(share, 1)}%`;
  return `<span class="cat-badge" style="background:${c}22;border-color:${c};color:${c}"><span class="sw" style="background:${c}"></span>${esc(label)}</span>`;
}
export const ISLAND_COLORS = { Sumatera: '#D9663F', Jawa: '#182048', Kalimantan: '#E3A008', Sulawesi: '#0F9D8A', Papua: '#5C8FD6' };
export const CAT_ORDER = ['Baik', 'Sedang', 'Tidak Sehat', 'Sangat Tidak Sehat', 'Berbahaya'];
export const DIURNAL_COLORS = { 'Clean/Regional': '#0F9D8A', Industrial: '#D9663F', 'Peatland/Forest': '#6B9B2E', 'Traffic/Roadside': '#B3261E', 'Urban Background': '#E3A008' };

export function scopeStats() {
  const stats = DATA.overview.stats_window;
  if (state.station && stats.by_station[state.station]) return stats.by_station[state.station];
  if (state.island !== 'Semua') return stats.by_island[state.island] || stats.all;
  return stats.all;
}

export function overviewKpis() {
  const scope = scopeStats();
  const cat = categoryFromPm(scope.mean);
  const top = topRowsFull();
  const topStation = state.station ? (DATA.stationsById.get(state.station) || top[0]) : top[0];
  const topLabel = topStation ? `${fmt(topStation.mean_2026 ?? scope.mean, 1)}` : '—';
  const span = healthSpan();
  const scopeName = state.station || (state.island === 'Semua' ? 'nasional' : state.island);
  const resp = span ? span.actual.resp : null;
  const respDays = span ? span.days : null;
  const ratioRow = (DATA.overview.kpis || []).find((k) => k.id === 'national');
  const ratio = ratioRow && ratioRow.ratio ? `${fmt(ratioRow.ratio, 2)}× 2024` : '—';
  const label = DATA.view.label;
  return [
    {
      id: 'mean', label: 'Rata-rata PM2.5', value: scope.mean, unit: 'µg/m³',
      baseline: catBadge(cat), window: DATA.view.name,
      note: `${scopeName} · n=${fmtInt(scope.days)} hari-stasiun · ${scope.stations} stasiun · ${label}`,
      tip: [
        ['Definisi', 'Rata-rata PM2.5 harian tiap stasiun, lalu dirata-rata'],
        ['Cakupan', `${fmtInt(scope.days)} hari-stasiun · ${scope.stations} stasiun`],
        ['Rentang', label],
        ['Ambang', 'PP 55 · WHO 15 µg/m³'],
        ['Pembanding', ratio],
      ],
      tipNote: 'JMB-02 dan MER-01 dikeluarkan (status bukan Active).',
    },
    {
      id: 'above55', label: 'Hari melampaui 55 µg/m³', value: scope.above55_pct, unit: '%',
      baseline: `${fmtInt(scope.severe_n)} hari-stasiun >150,4`, window: DATA.view.name,
      note: `${scopeName} · ${fmtInt(scope.above55_n)} dari ${fmtInt(scope.days)} hari-stasiun · ${label}`,
      tip: [
        ['Definisi', 'Porsi hari-stasiun dengan PM2.5 di atas 55 µg/m³'],
        ['Hitung', `${fmtInt(scope.above55_n)} dari ${fmtInt(scope.days)} hari-stasiun`],
        ['Rentang', label],
        ['Ambang', '55 = batas PP · 150,4 = ISPU Tidak Sehat'],
      ],
      tipNote: 'Satu hari-stasiun = satu stasiun pada satu hari.',
    },
    {
      id: 'heaviest', label: 'Stasiun terberat', value: topLabel, unit: topStation ? ` ${topStation.id}` : '',
      baseline: `${categoryFromPm(topStation ? topStation.mean_2026 : 0)} · ISPU`, window: DATA.view.name,
      note: topStation ? `${topStation.id} · ${fmt(topStation.mean_2026, 1)} µg/m³ · ${label}` : 'Tidak ada stasiun pada filter',
      tip: topStation ? [
        ['Stasiun', topStation.id],
        ['Kota', topStation.city],
        ['Rata-rata', `${fmt(topStation.mean_2026, 1)} µg/m³`],
        ['Peringkat', `1 dari ${top.length} stasiun`],
        ['Status', topStation.status],
      ] : [],
      tipNote: topStation ? 'Nilai batas bawah bila sensor menyentuh 999.' : 'Tidak ada stasiun pada filter ini.',
    },
    {
      id: 'resp', label: 'Kunjungan respirasi', value: resp, unit: 'kasus',
      baseline: 'aktual rumah sakit', window: DATA.view.name,
      note: `${scopeName} · ${label} · ${respDays} hari · ${DATA.hospitals.meta.count} RS`,
      tip: [
        ['Definisi', 'Jumlah kunjungan/rawat inap respirasi yang tercatat'],
        ['Cakupan', `${respDays} hari · rumah sakit mitra`],
        ['Rentang', label],
        ['Sifat', 'Aktual, bukan estimasi atau klaim kausal'],
      ],
      tipNote: 'Kunjungan rumah sakit, bukan kasus yang diatribusikan ke PM2.5.',
    },
  ];
}

export function healthStationRow(id) {
  return (DATA.health.stations || []).find((s) => s.station === id) || null;
}
export function topRowsFull() {
  const map = new Map(DATA.stations.stations.map((s) => [s.id, s]));
  return DATA.overview.top26
    .map((r) => ({ ...map.get(r.station), ...r, id: r.station }))
    .filter((r) => state.island === 'Semua' || r.island === state.island)
    .filter((r) => r.mean_2026 !== null && r.mean_2026 !== undefined)
    .sort((a, b) => (b.mean_2026 - a.mean_2026) || ((b.p95_2026 || 0) - (a.p95_2026 || 0)));
}
export function kpiIcon(id) {
  const icons = {
    mean: '<path d="M3 8h11a3 3 0 1 0-3-3"/><path d="M3 12h15a3 3 0 1 1-3 3"/><path d="M3 16h8"/>',
    above55: '<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v5"/><path d="M12 17.6v.4"/>',
    heaviest: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/>',
    resp: '<path d="M12 21s-7-4.4-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.6-7 9-7 9Z"/>',
  };
  return `<span class="kpi-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${icons[id] || icons.mean}</svg></span>`;
}

export function kpiTipHtml(k) {
  const rows = k.tip || [];
  const head = `<div class="tip-title">${esc(k.label)}</div>`;
  if (!rows.length) return `${head}<div class="tip-note">${esc(k.note || '')}</div>`;
  const body = rows.map(([a, b]) => `<div class="tip-row"><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('');
  return `${head}<div class="tip-rows">${body}</div>${k.tipNote ? `<div class="tip-note">${esc(k.tipNote)}</div>` : ''}`;
}

export function kpiCard2(k) {
  const value = k.id === 'resp' ? fmtInt(k.value) : k.value;
  const est = k.id === 'resp';
  const valHtml = typeof value === 'number' ? fmt(value, 1) : value;
  const dest = KPI_DEST[k.id];
  const tipAttr = `data-tip-html="${esc(kpiTipHtml(k))}" aria-label="Info ${esc(k.label)}"`;
  if (!dest) {
    return `<div class="kpi" data-id="${k.id}">
      <div class="kpi-top">${kpiIcon(k.id)}<div class="kpi-label">${k.label}</div><span class="info" tabindex="0" ${tipAttr}>i</span></div>
      <div class="kpi-value-row"><span class="kpi-value${k.id === 'heaviest' ? ' small' : ''}">${valHtml}</span><span class="kpi-unit">${k.unit}</span></div>
      <div class="kpi-bottom"><span class="kpi-base ${est ? 'est' : ''}">${k.baseline}</span>${k.window ? `<span class="kpi-window">${k.window}</span>` : ''}</div>
    </div>`;
  }
  const destLabel = `Buka ${PAGE_NAMES[dest.page] || 'rincian'}`;
  return `<div class="kpi is-link" data-id="${k.id}" data-kpi="${k.id}" role="link" tabindex="0" aria-label="${esc(`${k.label}: ${valHtml} ${k.unit || ''} — ${destLabel}`)}">
    <div class="kpi-top">${kpiIcon(k.id)}<div class="kpi-label">${k.label}</div><span class="info" tabindex="0" ${tipAttr}>i</span></div>
    <div class="kpi-value-row"><span class="kpi-value${k.id === 'heaviest' ? ' small' : ''}">${valHtml}</span><span class="kpi-unit">${k.unit}</span></div>
    <div class="kpi-bottom"><span class="kpi-base ${est ? 'est' : ''}">${k.baseline}</span>${k.window ? `<span class="kpi-window">${k.window}</span>` : ''}</div>
  </div>`;
}

// Each KPI hands the story off to the page that explains it (no narration needed).
export const KPI_DEST = {
  mean: { page: 'waktu' },
  above55: { page: 'waktu' },
  heaviest: { station: true },
  resp: { page: 'kesehatan' },
};

export function round1(v) { return Math.round(v * 10) / 10; }

export function healthYears() {
  if (DATA.health.scopeYears) return DATA.health.scopeYears;
  if (state.island === 'Semua') return DATA.health.years;
  return (DATA.health.byIsland || {})[state.island] || DATA.health.years;
}

/* Cakupan sebenarnya rentang aktif (tanpa pergeseran tahun):
   haridistinct + total kunjungan sepanjang rentang terpilih. */
export function healthSpan() {
  if (DATA.health.span) return DATA.health.span;
  const years = healthYears();
  const actual = {};
  let days = 0;
  years.forEach((r) => {
    days += r.days || 0;
    Object.keys(r.actual || {}).forEach((k) => { actual[k] = (actual[k] || 0) + (r.actual[k] || 0); });
  });
  return { days, actual };
}

export function healthLag() {
  if (state.island === 'Semua') return DATA.health.lag;
  return DATA.health.lag_by_island[state.island] || DATA.health.lag;
}

export function healthStations() {
  const rows = DATA.health.stations;
  return rows.filter((r) => (state.island === 'Semua' || r.island === state.island) && (!state.station || r.station === state.station));
}

export function defaultStationForIsland() {
  const rows = filteredStations();
  const preferred = rows.find((s) => s.id === 'KTG-02');
  return preferred ? preferred.id : (rows[0] ? rows[0].id : null);
}

export function ispuLegendFull() {
  const rows = [...CAT_ORDER.map((k) => `<div class="row"><span class="sw" style="background:${CAT_COLORS[k]}"></span>${esc(k)}</div>`), '<div class="row"><span class="sw" style="background:#C3CAD9"></span>Tanpa data</div>'];
  return `<div class="map-legend-title">ISPU dominan</div>${rows.join('')}`;
}
export function overviewPills() {
  const dq = DATA.meta.data_quality;
  const ratio = (DATA.overview.kpis || []).find((k) => k.id === 'national');
  const blind = (DATA.network.blind_spots || []).length;
  const ratioTip = state.range === 'semua'
    ? 'Rentang Semua tidak dibandingkan dengan 2024'
    : `Rata-rata ${DATA.view.label} dibanding rentang sama pada 2024`;
  return `<span class="pill static" data-tip="${esc(ratioTip)}">${fmtRatio(ratio ? ratio.ratio : null)}× 2024</span>
    <span class="pill static" data-tip="Baris lolos pemeriksaan ${fmtInt(dq.valid_rows)} dari ${fmtInt(dq.raw_rows)} baris mentah">${fmt(dq.valid_overall_pct, 1)}% data layak</span>
    <span class="pill warning" data-tip="${esc((DATA.network.blind_spots || []).join(' · '))}">${blind} wilayah tanpa stasiun</span>`;
}

export function renderOverview() {
  const d = DATA.meta.data_quality;
  const meta = `${DATA.view.label} · ${d.stations} stasiun · ${d.provinces} provinsi · data hingga ${DATA.meta.periods.data_end}`;
  const kpis = overviewKpis().map(kpiCard2).join('');
  const islandCompTitle = state.station
    ? `Komposisi ISPU · ${state.station}`
    : (state.island === 'Semua' ? 'Komposisi ISPU per pulau' : `Komposisi ISPU · ${state.island}`);
  const trendTitle = state.station
    ? `Tren ${state.station}`
    : (state.island === 'Semua' ? 'Tren nasional' : `Tren ${state.island}`);
  const trend = trendMeta();
  return `${pageHead('Ringkasan', meta, overviewPills())}
  <div class="page-body">
    <div class="kpi-row">${kpis}</div>
    <div class="grid-55">
      <section class="card map-card h-420">
        <div class="card-head"><div class="card-title">Peta hotspot</div><div class="card-head-right"><div class="card-sub">ISPU · ${esc(shortDate(state.date))}</div>${provToggleHtml()}</div></div>
        <div class="card-body"><div class="map" id="map-overview"></div><div class="map-ramp" id="ramp-overview">${provRampHtml()}</div><div class="map-legend" id="legend-overview"></div></div>
      </section>
      ${card(trendTitle, 'µg/m³ · bulanan · garis PP 55 & WHO 15', `<div class="chart" id="chart-trend"></div>`, { cls: 'h-420', right: `<div class="card-sub">P95 ${fmt(trend.p95, 1)} · ${esc(DATA.view.label)}</div>` })}
    </div>
    <div class="grid-12">
      ${card('Ranking pulau', `µg/m³ · ${DATA.view.label}`, `<div class="chart" id="chart-rank-island"></div>`, { cls: 'span-3 h-320' })}
      ${card('Siklus 24 jam', `µg/m³ · per jam · ${scopeLabel()}`, `<div class="chart" id="chart-cycle"></div>`, { cls: 'span-4 h-320', right: `<div class="card-sub">${esc(diurnalNote())}</div>`, period: 'range' })}
      ${card('Distribusi kasus & dampak', `kasus · ${healthSpan().days} hari`, `<div class="chart" id="chart-ov-health"></div>`, { cls: 'span-5 h-320', right: '<div class="card-sub">aktual</div>', period: 'range' })}
    </div>
    <div class="grid-12">
      ${card(islandCompTitle, '% hari-stasiun', `<div class="chart" id="chart-ispu-island"></div>` + ispuStackLegend(), { cls: 'span-6 h-280', period: 'range' })}
      ${card('Perbandingan 5 kelas lokasi', 'baseline vs rata-rata · µg/m³', `<div class="chart" id="chart-class"></div>`, { cls: 'span-6 h-280', right: '<div class="card-sub">klik untuk rincian</div>', period: 'range' })}
    </div>
  </div>`;
}

export function trendMeta() {
  const rows = trendRows();
  const last = rows.length ? rows[rows.length - 1] : null;
  const partialDays = last && last.stations ? Math.round(last.days / last.stations) : null;
  const st = state.station ? DATA.overview.stats_window.by_station[state.station] : null;
  const scope = st || (state.island === 'Semua' ? DATA.overview.stats_window.all : (DATA.overview.stats_window.by_island[state.island] || DATA.overview.stats_window.all));
  return { p95: scope.p95, partialDays };
}
export function ispuStackLegend() {
  return `<div class="stack-legend">${CAT_ORDER.map((k) => `<span class="item"><span class="sw" style="background:${CAT_COLORS[k]}"></span>${esc(k)}</span>`).join('')}</div>`;
}

export function afterOverview() {
  const rows = filteredStations();
  const hot = makeMap('map-overview', rows.map((s) => ({
    id: s.id,
    lat: s.lat,
    lon: s.lon,
    color: catColor(s.day_category),
    r: s.day_value == null ? 4.5 : 4 + Math.min(4, s.day_value / 90),
    selected: s.id === state.station,
    mean: s.day_value,
    tip: stationTip(s),
  })), {
    onClick: (id) => {
      const spec = detailStation(id, { cta: 'wilayah' });
      if (!spec) return;
      openDetail(spec);
      if (hot && hot.getLayer('stations-selected')) {
        hot.setFilter('stations-selected', ['==', ['get', 'id'], id]);
      }
    },
    legend: ispuLegendFull(),
    legendKind: 'stations',
    labels: true,
    islands: false,
    zoom: true,
    choropleth: { onProvince: (name) => { const spec = detailProvince(name); if (spec) openDetail(spec); } },
  });
  makeMonthlyChart('chart-trend', trendRows(), {
    compact: true,
    who15: true,
    xInterval: 2,
    onPick: (m) => { const spec = detailMonth(m, state.island === 'Semua' ? null : state.island); if (spec) openDetail(spec); },
  });
  const islandRows = state.station
    ? (() => {
      const st = DATA.stationsById.get(state.station);
      if (!st) return [];
      return [{ name: state.station, ...(DATA.overview.ispu_station_pct[state.station] || {}) }];
    })()
    : (state.island === 'Semua'
      ? Object.entries(DATA.overview.ispu_haze26_pct).map(([name, v]) => ({ name, ...v }))
      : Object.entries(DATA.overview.ispu_station_pct).filter(([id]) => { const s = DATA.stationsById.get(id); return s && s.island === state.island; }).map(([name, v]) => ({ name, ...v })));
  makeStackedComposition('chart-ispu-island', islandRows.sort((a, b) => (b['Berbahaya'] || 0) - (a['Berbahaya'] || 0)), {
    onPick: (name, cat) => {
      const spec = DATA.overview.ispu_haze26_pct[name] ? detailIslandCategory(name, cat) : null;
      if (spec) openDetail(spec);
      else {
        const st = DATA.stationsById.get(name);
        if (st) openDetail({
          key: `station:${name}`,
          kicker: `Komposisi ISPU · ${st.island}`,
          title: name,
          chip: name,
          body: `<div class="detail-block"><div class="detail-label">${esc(cat)}</div>${detailStack(DATA.overview.ispu_station_pct[name] || {}, st.days_2026)}</div>
            ${detailMetrics([['Kota', esc(st.city), ''], ['Mean', fmt(st.mean_2026, 1), 'µg/m³'], ['Layak', fmt(st.usable_pct, 1), '%']])}
            <button class="primary-btn detail-cta" type="button" data-station="${esc(name)}">Buka profil stasiun</button>`,
        });
      }
    },
  });
  makeCycleChart('chart-cycle');
  makeObservedChart('chart-ov-health', { grid: { left: 92, right: 48, top: 24, bottom: 24 }, yFont: 9 });
  makeSiteClassChart('chart-class');
  const islands = DATA.overview.island26.slice().sort((a, b) => b.mean - a.mean).map((r) => ({ id: r.island, value: r.mean, cat: categoryFromPm(r.mean), days: r.days }));
  const selIsland = state.station ? (DATA.stationsById.get(state.station) || {}).island : null;
  makeBarChart('chart-rank-island', islands, {
    horizontal: true,
    color: (r) => (selIsland ? (r.id === selIsland ? CAT_COLORS[r.cat] || C.navy : 'rgba(24,32,72,.18)') : (CAT_COLORS[r.cat] || C.navy)),
    label: (r) => fmt(r.value, 1),
    grid: { left: 78, right: 54, top: 18, bottom: 22 },
    yFont: 8.5,
    pp55: true,
    onPick: (r) => { const spec = detailIsland(r.id); if (spec) openDetail(spec); },
  });
}

export function makeStackedComposition(id, rows, opts = {}) {
  if (!rows || !rows.length) return null;
  const chart = makeChart(id, {
    aria: { enabled: true },
    grid: { left: 86, right: 28, top: 8, bottom: 24 },
    tooltip: { ...tooltipBase(), trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps) => `<b>${esc(ps[0].axisValue)}</b>` + ps.map((p) => `<br>${esc(p.seriesName)} ${fmt(p.value, 1)}%`).join('') },
    xAxis: { type: 'value', max: 100, axisLabel: { color: C.muted, fontSize: 8.5, formatter: '{value}%' }, splitLine: { lineStyle: { color: C.grid } } },
    yAxis: { type: 'category', inverse: true, data: rows.map((r) => r.name), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: C.navy, fontSize: 9 } },
    series: CAT_ORDER.map((cat) => ({ name: cat, type: 'bar', stack: 'total', data: rows.map((r) => r[cat] ?? 0), barWidth: 16, itemStyle: { color: CAT_COLORS[cat], borderRadius: 4, borderColor: 'rgba(255,255,255,.5)', borderWidth: 1 }, emphasis: {} })),
  });
  if (chart && opts.onPick) {
    pickByPixel(chart, document.getElementById(id), 'y', (i, val) => {
      const row = rows[i];
      if (!row) return;
      let acc = 0;
      let cat = null;
      CAT_ORDER.forEach((c) => {
        const v = Number(row[c]) || 0;
        if (!cat && v > 0 && val <= acc + v + 1e-6) cat = c;
        acc += v;
      });
      if (cat) opts.onPick(row.name, cat);
    });
  }
  return chart;
}

export function pickPolar(chart, el, onPick) {
  if (!chart || !el) return;
  el.style.cursor = 'pointer';
  chart.getZr().on('click', (e) => {
    if (chart.isDisposed()) return;
    const pt = [e.offsetX, e.offsetY];
    if (!chart.containPixel({ polarIndex: 0 }, pt)) return;
    const v = chart.convertFromPixel({ polarIndex: 0 }, pt);
    if (!v) return;
    requestAnimationFrame(() => onPick(Math.round(Number(v[1])), Number(v[0])));
  });
}

export function pickByPixel(chart, el, axis, onPick) {
  if (!chart || !el) return;
  el.style.cursor = 'pointer';
  chart.getZr().on('click', (e) => {
    if (chart.isDisposed()) return;
    const pt = [e.offsetX, e.offsetY];
    if (!chart.containPixel({ gridIndex: 0 }, pt)) return;
    const v = chart.convertFromPixel({ gridIndex: 0 }, pt);
    if (!v) return;
    const idx = Math.round(Number(axis === 'y' ? v[1] : v[0]));
    const other = Number(axis === 'y' ? v[0] : v[1]);
    if (!Number.isFinite(idx) || idx < 0) return;
    requestAnimationFrame(() => onPick(idx, other));
  });
}

export function trendRows() {
  if (state.station) return DATA.time.station_monthly[state.station] || [];
  if (state.island === 'Semua') return DATA.overview.monthly;
  return DATA.time.island_monthly.filter((r) => r.island === state.island);
}

export function renderOverviewPanel() {
  const el = $('#ov-panel');
  if (!el) return;
  const tab = state.tab.ringkasan || 'ranking';
  if (tab === 'tabel') {
    const rows = topRows();
    el.innerHTML = `<div class="table-wrap"><table class="data"><thead><tr><th>Stasiun</th><th>Pulau</th><th class="num">Rata-rata</th><th class="num">P95</th><th class="num">Maks</th><th class="num">Hari</th><th>Status</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td class="mono">${esc(r.id)}</td><td>${esc(r.island)}</td><td class="num">${fmt(r.mean_2026, 1)}</td><td class="num">${fmt(r.p95_2026, 1)}</td><td class="num">${fmt(r.max_2026, 1)}</td><td class="num">${r.days_2026}</td><td><span class="st ${statusSlug(r.status)}">${esc(r.status)}</span></td></tr>`).join('')}
    </tbody></table></div>`;
    return;
  }
  el.innerHTML = `<div class="chart" id="ov-panel-chart"></div>`;
  const rows = tab === 'pulau'
    ? DATA.overview.island26.slice().sort((a, b) => b.mean - a.mean).map((r) => ({ id: r.island, value: r.mean, status: r.island === state.island ? 'selected' : '' }))
    : topRows().slice(0, 10).map((r) => ({ id: r.id, value: r.mean_2026, status: r.status }));
  makeBarChart('ov-panel-chart', rows, {
    horizontal: true,
    color: (r) => tab === 'pulau' ? (r.status === 'selected' ? C.yellow : C.navy) : pmColor(r.value),
    label: (r) => fmt(r.value, 1),
    grid: { left: 54, right: 38, top: 6, bottom: 6 },
    yFont: 9,
  });
}

export function pmLegend() {
  return `<div class="row"><span class="sw" style="background:${C.teal}"></span>&lt;15</div>
    <div class="row"><span class="sw" style="background:${C.moss}"></span>15–55</div>
    <div class="row"><span class="sw" style="background:${C.yellow}"></span>55–100</div>
    <div class="row"><span class="sw" style="background:${C.terra}"></span>&gt;100</div>
    <div class="row"><span class="sw" style="background:#C3CAD9"></span>tanpa data</div>`;
}


import { makeChart, makeCycleChart, markLinePP, monthLabel, ppItem, tooltipBase } from '../charts.js';
import { detailIspuYear, detailMonth, openDetail } from '../detail-core.js';
import { detailDay, detailDayNearest, detailEpisodeMonth, detailHourDow } from '../detail-views.js';
import { diurnalCurve, scopeLabel } from '../diurnal.js';
import { ISLAND_COLORS, categoryFromPm, defaultStationForIsland, ispuLegendFull, ispuStackLegend, kpiCard2, makeStackedComposition, pickByPixel, scopeStats, trendRows } from './overview.js';
import { daySpan, periodText, rangeBounds, shiftIso, shortDate } from '../range-engine.js';
import { card, pageHead } from '../render.js';
import { $, C, DATA, esc, fmt, fmtInt, state } from '../state.js';

/* ------------------------------------------------------------------ time */
export function timeKpis() {
  const sub = `${scopeLabel()} · ${DATA.view.label}`;
  const curve = diurnalCurve();
  const peakIdx = curve.means.reduce((best, v, i) => (v != null && (best < 0 || v > curve.means[best]) ? i : best), -1);
  const peak = peakIdx >= 0 ? { hour: peakIdx, pm25: curve.means[peakIdx] } : null;
  const w26 = state.island === 'Semua' ? DATA.time.weekday.find((r) => r.year === 2026) : (DATA.time.weekday_island || []).find((r) => r.year === 2026 && r.island === state.island);
  const diff = w26 && w26.weekend != null && w26.weekday != null ? w26.weekend - w26.weekday : null;
  const scope = scopeStats();
  let streak = 0; let streakStation = null;
  const streakId = state.station || defaultStationForIsland();
  if (streakId && DATA.time.episode_stats[streakId]) { streak = DATA.time.episode_stats[streakId].longest || 0; streakStation = streakId; }
  else Object.entries(DATA.time.episode_stats).forEach(([id, r]) => {
    if (state.island !== 'Semua') { const s = DATA.stationsById.get(id); if (!s || s.island !== state.island) return; }
    if ((r.longest || 0) > streak) { streak = r.longest; streakStation = id; }
  });
  return [
    { id: 'peak', label: `Jam terburuk${state.station ? ' · ' + state.station : ''}`, value: peak ? `${String(peak.hour).padStart(2, '0')}:00` : '—', unit: '', baseline: peak ? `${fmt(peak.pm25, 1)} µg/m³` : '', window: DATA.view.name, note: sub },
    { id: 'weekend', label: 'Selisih akhir pekan', value: diff == null ? '—' : (diff >= 0 ? '+' : '') + fmt(diff, 1), unit: diff == null ? '' : 'µg/m³', baseline: w26 && diff != null ? `libur ${fmt(w26.weekend, 1)} − kerja ${fmt(w26.weekday, 1)}` : 'tidak cukup hari', window: DATA.view.name, note: `akhir pekan − hari kerja · ${DATA.view.label}` },
    { id: 'above55', label: 'Hari >55 µg/m³', value: scope.above55_pct, unit: '%', baseline: `${fmtInt(scope.above55_n)}/${fmtInt(scope.days)} hari-stasiun`, window: DATA.view.name, note: `porsi hari-stasiun di atas 55 · ${DATA.view.label}` },
    { id: 'streak', label: 'Rentetan episode terpanjang', value: streak ? fmtInt(streak) : '—', unit: 'hari', baseline: streakStation ? `${streakStation} · >55 µg/m³` : '', window: '2024–2026', note: 'hari berurutan >55 µg/m³ · seluruh periode' },
  ];
}
/* Catatan cakupan & satuan kartu siklus 24 jam. */
export function diurnalNote() {
  return state.range === 'hari' ? 'satu hari penuh' : 'garis putus-putus = rata-rata';
}
export function renderTime() {
  const d = DATA.meta.data_quality;
  const meta = `${DATA.view.label} · ${d.stations} stasiun · data hingga ${DATA.meta.periods.data_end}`;
  const sub = `${scopeLabel()} · ${DATA.view.label}`;
  const kpis = timeKpis().map(kpiCard2).join('');
  return `${pageHead('Waktu', meta, `<span class="pill">${esc(DATA.view.name)}</span>`)}
  <div class="page-body">
    <div class="kpi-row">${kpis}</div>
    <div class="grid-12">
      ${card('Perubahan PM2.5 harian', 'µg/m³', `<div class="chart" id="chart-daily"></div>`, { cls: 'span-12 h-460', right: '<div class="card-sub">µg/m³ · garis 15 / 55 / 100</div>', period: state.range === 'hari' ? `${daySpan(shiftIso(state.date, -14), shiftIso(state.date, 7))} hari sekitar ${shortDate(state.date)}` : 'full' })}
    </div>
    <div class="grid-12">
      ${card('Siklus 24 jam', `µg/m³ · per jam · ${scopeLabel()} + tiap kelas lokasi`, `<div class="chart" id="chart-time-cycle"></div>`, { cls: 'span-8 h-320', right: `<div class="card-sub">${esc(diurnalNote())} · klik legenda untuk kelas lain · klik garis untuk rincian</div>`, period: 'range' })}
      ${card('Bulanan per pulau', 'µg/m³ · 2024–2026', `<div class="chart" id="chart-month-island"></div>`, { cls: 'span-4 h-320', right: '<div class="card-sub">µg/m³ · garis 55</div>', period: 'full' })}
    </div>
    <div class="grid-12">
      ${card('Kalender harian', `PM2.5 · ${sub}`, `<div class="chart" id="chart-heat"></div>`, { cls: 'span-7 h-340', right: `<div class="heat-legend" id="legend-heat"></div>`, period: `PM2.5 · ${sub} · ${periodText('full')}` })}
      ${card('Jam × hari', 'µg/m³ · 2024–2026', `<div class="chart" id="chart-hour-dow"></div>`, { cls: 'span-5 h-340', right: '<div class="card-sub">µg/m³ · jam × hari</div>', period: 'full' })}
    </div>
    <div class="grid-12">
      ${card('Episode per bulan', 'hari-stasiun >55 · 2024–2026', `<div class="chart" id="chart-episode-month"></div>`, { cls: 'span-7 h-280', right: '<div class="card-sub">hari-stasiun >55</div>', period: 'full' })}
      ${card('Hari kerja vs akhir pekan', `µg/m³ · ${DATA.view.label}`, `<div class="chart" id="chart-weekday"></div>`, { cls: 'span-5 h-280', right: '<div class="card-sub">µg/m³ · per tahun</div>', period: 'range' })}
    </div>
    <div class="grid-12">
      ${card('Komposisi ISPU per tahun', '% hari-stasiun', `<div class="chart" id="chart-ispu-year"></div>` + ispuStackLegend(), { cls: 'span-12 h-280', period: 'full' })}
    </div>
  </div>`;
}

export function afterTime() {
  makeHeatmap();
  makeHourDowChart();
  makeCycleChart('chart-time-cycle', { detail: true });
  makeMonthIslandChart();
  makeEpisodeMonthChart();
  makeWeekdayChart();
  makeEpisodeChart();
  const yearRows = Object.entries(DATA.overview.ispu_year_pct).map(([name, v]) => ({ name, ...v }));
  makeStackedComposition('chart-ispu-year', yearRows, {
    onPick: (name) => {
      const spec = detailIspuYear(name);
      if (spec) openDetail(spec);
    },
  });
}

export function timeMonthlyRows() {
  return trendRows();
}

export function makeHourDowChart() {
  const rows = state.station ? (DATA.time.hour_dow_by_station[state.station] || []) : (state.island === 'Semua' ? (DATA.time.hour_dow_all || []) : (DATA.time.hour_dow_by_island[state.island] || []));
  if (!rows.length) return null;
  const dows = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
  const hours = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'));
  const data = rows.map((r) => [r.hour, r.dow, r.pm25, r.n]);
  const chart = makeChart('chart-hour-dow', {
    aria: { enabled: true },
    grid: { left: 44, right: 34, top: 8, bottom: 30 },
    tooltip: { ...tooltipBase(), formatter: (p) => `<b>${hours[p.value[0]]}:00 · ${dows[p.value[1]]}</b><br>${fmt(p.value[2], 1)} µg/m³ · n=${fmtInt(p.value[3])}` },
    xAxis: { type: 'category', data: hours, axisLabel: { color: C.muted, fontSize: 7.5, interval: 2 }, axisTick: { show: false } },
    yAxis: { type: 'category', inverse: true, data: dows, axisLabel: { color: C.muted, fontSize: 8 }, axisTick: { show: false } },
    visualMap: { show: false, dimension: 2, min: 37.8, max: 55, inRange: { color: ['#DFF6F1', '#FFE9A8', '#E3A008', '#D9663F'] } },
    series: [{ type: 'heatmap', data, itemStyle: { borderColor: C.paper, borderWidth: 1 } }],
  });
  pickByPixel(chart, document.getElementById('chart-hour-dow'), 'x', (hour, dowV) => {
    const dow = Math.round(Number(dowV));
    if (hour >= 0 && hour < 24 && dow >= 0 && dow < 7) {
      const spec = detailHourDow(hour, dow);
      if (spec) openDetail(spec);
    }
  });
  return chart;
}
export function makeMonthIslandChart() {
  const rows = DATA.time.island_monthly;
  const months = Array.from(new Set(rows.map((r) => r.month))).sort();
  const islands = Array.from(new Set(rows.map((r) => r.island))).sort();
  const by = new Map(rows.map((r) => [`${r.month}|${r.island}`, r.pm25]));
  const chart = makeChart('chart-month-island', {
    aria: { enabled: true },
    grid: { left: 40, right: 12, top: 30, bottom: 26 },
    legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 7, textStyle: { fontSize: 8, color: C.muted } },
    tooltip: { ...tooltipBase(), trigger: 'axis' },
    xAxis: { type: 'category', data: months.map((m) => monthLabel(m)), axisLabel: { color: C.muted, fontSize: 7.5, interval: 4 }, axisTick: { show: false } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 8 } },
    series: islands.map((isl) => ({ name: isl, type: 'line', data: months.map((m) => by.get(`${m}|${isl}`) ?? null), smooth: false, symbol: 'none', lineStyle: { width: isl === state.island ? 2.4 : 1.3, color: ISLAND_COLORS[isl] || C.navy, opacity: state.island === 'Semua' || isl === state.island ? 1 : 0.35 }, itemStyle: { color: ISLAND_COLORS[isl] || C.navy }, markLine: isl === islands[0] ? markLinePP(ppItem('y', 55, 'PP 55', C.yellow)) : undefined })),
  });
  pickByPixel(chart, document.getElementById('chart-month-island'), 'x', (mi2, yVal) => {
    const month = months[mi2];
    if (!month) return;
    let best = null;
    islands.forEach((isl) => {
      const v = by.get(`${month}|${isl}`);
      if (v == null) return;
      const d = Math.abs(v - yVal);
      if (!best || d < best.d) best = { isl, d };
    });
    if (!best) return;
    const spec = detailMonth(month, best.isl);
    if (spec) openDetail(spec);
  });
  return chart;
}
export function makeEpisodeMonthChart() {
  const rows = DATA.time.episode_monthly_island || [];
  const months = Array.from(new Set(rows.map((r) => r.month))).sort();
  const islands = Array.from(new Set(rows.map((r) => r.island))).sort();
  const by = new Map(rows.map((r) => [`${r.month}|${r.island}`, r.episode]));
  const chart = makeChart('chart-episode-month', {
    aria: { enabled: true },
    grid: { left: 40, right: 12, top: 30, bottom: 26 },
    legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 7, textStyle: { fontSize: 8, color: C.muted } },
    tooltip: { ...tooltipBase(), trigger: 'axis' },
    xAxis: { type: 'category', data: months.map((m) => monthLabel(m)), axisLabel: { color: C.muted, fontSize: 7.5, interval: 4 }, axisTick: { show: false } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 8 } },
    series: islands.map((isl) => ({ name: isl, type: 'bar', stack: 'ep', data: months.map((m) => by.get(`${m}|${isl}`) || 0), barWidth: 10, itemStyle: { color: ISLAND_COLORS[isl] || C.navy } })),
  });
  pickByPixel(chart, document.getElementById('chart-episode-month'), 'x', (mi2) => {
    const month = months[mi2];
    if (!month) return;
    const spec = detailEpisodeMonth(month);
    if (spec) openDetail(spec);
  });
  return chart;
}
export function makeHeatmap() {
  const el = $('#chart-heat');
  if (!el) return;
  let rows;
  let months;
  if (state.station) {
    rows = DATA.time.station_daily[state.station] || [];
    months = Array.from(new Set(rows.map((r) => r[0].slice(0, 7)))).sort();
  } else {
    rows = state.island === 'Semua' ? DATA.time.daily : (DATA.time.daily_island[state.island] || []);
    months = [];
    const start = new Date('2024-01-01T00:00:00');
    for (let i = 0; i < 34; i++) {
      const d = new Date(start);
      d.setMonth(start.getMonth() + i);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
  }
  const mi = new Map(months.map((m, i) => [m, i]));
  const data = [];
  rows.forEach((r) => {
    const date = r[0];
    const m = date.slice(0, 7);
    if (!mi.has(m)) return;
    const day = Number(date.slice(8, 10));
    data.push([day - 1, mi.get(m), r[1], categoryFromPm(r[1]), r[2] || 0]);
  });
  const chart = makeChart('chart-heat', {
    aria: { enabled: true },
    grid: { left: 52, right: 12, top: 8, bottom: 24 },
    tooltip: {
      ...tooltipBase(),
      formatter: (p) => {
        const [x, y, v, cat, n] = p.value;
        return `<b>${months[y]}-${String(x + 1).padStart(2, '0')}</b><br>${fmt(v, 1)} µg/m³<br>${esc(cat)}${n ? ` · n=${fmtInt(n)}` : ''}`;
      },
    },
    xAxis: {
      type: 'category',
      data: Array.from({ length: 31 }, (_, i) => String(i + 1)),
      splitArea: { show: false },
      axisLine: { lineStyle: { color: C.line } },
      axisTick: { show: false },
      axisLabel: { color: C.muted, fontSize: 8, interval: 2 },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: months.map((m) => monthLabel(m)),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: C.muted, fontSize: 8.5 },
    },
    visualMap: {
      show: false,
      dimension: 2,
      pieces: [
        { lte: 15.5, color: C.teal },
        { gt: 15.5, lte: 55.4, color: C.moss },
        { gt: 55.4, lte: 150.4, color: C.yellow },
        { gt: 150.4, lte: 250.4, color: C.terra },
        { gt: 250.4, color: C.red },
      ],
    },
    series: [{
      type: 'heatmap',
      data,
      itemStyle: { borderColor: C.paper, borderWidth: 1 },
      emphasis: { itemStyle: { borderColor: C.navy, borderWidth: 1 } },
    }],
  });
  pickByPixel(chart, el, 'x', (dayIdx, monthIdx) => {
    const mi2 = Math.round(Number(monthIdx));
    const day = Math.round(Number(dayIdx)) + 1;
    if (mi2 < 0 || mi2 >= months.length || day < 1 || day > 31) return;
    const dateStr = `${months[mi2]}-${String(day).padStart(2, '0')}`;
    const spec = detailDay(dateStr);
    if (spec) openDetail(spec);
  });
  const legend = $('#legend-heat');
  if (legend) legend.innerHTML = ispuLegendFull();
  return chart;
}

export function makeEpisodeChart() {
  const rows = state.station ? (DATA.time.station_daily[state.station] || []) : (state.island === 'Semua' ? DATA.time.daily : (DATA.time.daily_island[state.island] || []));
  const [from, to] = rangeBounds();
  const shiftDay = (iso, days) => {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const dayOnly = state.range === 'hari';
  const chart = makeChart('chart-daily', {
    aria: { enabled: true },
    grid: { left: 40, right: 16, top: 26, bottom: 28 },
    tooltip: {
      ...tooltipBase(),
      trigger: 'axis',
      formatter: (ps) => {
        const ts = ps[0].value[0];
        const iso = new Date(ts).toISOString().slice(0, 10);
        return `<b>${esc(shortDate(iso))}</b><br>${fmt(ps[0].value[1], 1)} µg/m³`;
      },
    },
    xAxis: {
      type: 'time',
      min: dayOnly ? shiftDay(from, -14) : undefined,
      max: dayOnly ? shiftDay(to, 7) : undefined,
      axisLine: { lineStyle: { color: C.line } },
      axisTick: { show: false },
      axisLabel: { color: C.muted, fontSize: 9 },
    },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 9 } },
    series: [{
      type: 'line',
      data: rows.map((r) => [r[0], r[1]]),
      showSymbol: false,
      sampling: 'lttb',
      lineStyle: { width: 1.6, color: C.navy },
      areaStyle: { color: 'rgba(16,42,67,.06)' },
      markLine: {
        silent: true,
        symbol: 'none',
        label: { show: dayOnly, formatter: 'Tanggal acuan', color: C.terra, fontSize: 8.5 },
        data: [
          ...(dayOnly ? [{ xAxis: to, lineStyle: { type: 'dashed', width: 1.2, color: C.terra } }] : []),
          ppItem('y', 55, 'PP 55', C.yellow),
          { yAxis: 15, lineStyle: { type: [4, 3], width: 1, color: C.teal, opacity: .5 }, label: { show: false } },
          { yAxis: 100, lineStyle: { type: [4, 3], width: 1, color: C.terra, opacity: .45 }, label: { show: false } },
        ],
      },
    }],
  });
  pickByPixel(chart, document.getElementById('chart-daily'), 'x', (ts) => {
    const spec = detailDayNearest(ts);
    if (spec) openDetail(spec);
  });
  return chart;
}

export function makeWeekdayChart() {
  const rows = DATA.time.weekday;
  const chart = makeChart('chart-weekday', {
    aria: { enabled: true },
    grid: { left: 40, right: 16, top: 30, bottom: 28 },
    tooltip: { ...tooltipBase(), trigger: 'axis' },
    legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 6, textStyle: { fontSize: 9, color: C.muted } },
    xAxis: { type: 'category', data: rows.map((r) => String(r.year)), axisLine: { lineStyle: { color: C.line } }, axisTick: { show: false }, axisLabel: { color: C.muted, fontSize: 10 } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 9 } },
    series: [
      { name: 'Hari kerja', type: 'bar', data: rows.map((r) => r.weekday), barWidth: 22, itemStyle: { color: C.navy, borderRadius: [3, 3, 0, 0] }, label: { show: true, position: 'top', fontFamily: 'IBM Plex Mono', fontSize: 9, color: C.navy, formatter: (p) => fmt(p.value, 1) }, markLine: markLinePP(ppItem('y', 55, 'PP 55', C.yellow)) },
      { name: 'Akhir pekan', type: 'bar', data: rows.map((r) => r.weekend), barWidth: 22, itemStyle: { color: C.yellow, borderRadius: [3, 3, 0, 0] } },
    ],
  });
  return chart;
}


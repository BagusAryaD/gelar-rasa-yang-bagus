import { detailBars, detailMetrics, jumpTo, openDetail } from './detail-core.js';
import { HOUR_LABELS, diurnalClassCurves, diurnalCurve } from './diurnal.js';
import { DIURNAL_COLORS, categoryFromPm, filteredStations, pickByPixel } from './pages/overview.js';
import { C, CAT_COLORS, DATA, YEAR_COLORS, average, esc, fmt, runtime } from './state.js';

export function tooltipBase() {
  return {
    appendToBody: true,
    confine: false,
    backgroundColor: 'rgba(19,26,56,.92)',
    borderWidth: 0,
    padding: [9, 11],
    textStyle: { color: '#FFFFFF', fontFamily: 'Plus Jakarta Sans', fontSize: 10.5 },
    extraCssText: 'border-radius:12px;box-shadow:0 18px 40px -18px rgba(19,26,56,.75);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);z-index:9999',
  };
}

export function areaGradient(color, from = 0.24, to = 0.01) {
  return new echarts.graphic.LinearGradient(0, 0, 0, 1, [
    { offset: 0, color: hexA(color, from) },
    { offset: 1, color: hexA(color, to) },
  ]);
}

export function hexA(hex, alpha) {
  const h = String(hex).replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function axisX(extra = {}) {
  return {
    axisLine: { lineStyle: { color: C.line } },
    axisTick: { show: false },
    axisLabel: { color: C.muted, fontSize: 9 },
    ...extra,
  };
}

export function axisY(extra = {}) {
  return {
    splitLine: { lineStyle: { color: C.grid, type: 'solid' } },
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: C.muted, fontSize: 9 },
    ...extra,
  };
}

export function makeChart(id, option) {
  const el = document.getElementById(id);
  if (!el || !window.echarts) return null;
  const chart = echarts.init(el, null, { renderer: 'canvas' });
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  chart.setOption({
    textStyle: { fontFamily: 'Plus Jakarta Sans', color: C.muted },
    animation: !reduced,
    animationDuration: reduced ? 0 : 420,
    animationEasing: 'cubicOut',
    ...option,
  });
  runtime.charts.push(chart);
  observeChartSize(el, chart);
  return chart;
}

/* Kontainer chart bisa berubah ukuran tanpa event `resize` jendela — mis. kepala
   kartu membungkus jadi dua baris setelah font selesai dimuat. Tanpa ini kanvas
   tetap seukuran lama dan label sumbu X terpotong. */
export function observeChartSize(el, chart) {
  if (!window.ResizeObserver) return;
  if (!runtime.chartRO) {
    runtime.chartRO = new ResizeObserver((entries) => {
      entries.forEach((entry) => {
        const inst = entry.target.__chart;
        if (!inst || inst.isDisposed()) return;
        const w = Math.round(entry.contentRect.width);
        const h = Math.round(entry.contentRect.height);
        if (w < 2 || h < 2) return;
        if (w === inst.getWidth() && h === inst.getHeight()) return;
        requestAnimationFrame(() => {
          try { if (!inst.isDisposed()) inst.resize(); } catch (_) {}
        });
      });
    });
  }
  el.__chart = chart;
  runtime.chartRO.observe(el);
}

/* Font web dimuat setelah render pertama. Saat itu metrik teks berubah,
   kepala kartu bisa membungkus jadi dua baris, dan kanvas jadi tidak lagi
   seukuran kontainernya — label sumbu X ikut terpotong. Setelah font siap,
   paksa satu kali penyesuaian ukuran (yang menentukan letak label). */
export function refreshChartsAfterFonts() {
  if (!document.fonts || !document.fonts.ready) return;
  document.fonts.ready.then(() => {
    requestAnimationFrame(() => {
      runtime.charts.forEach((c) => {
        try {
          if (c.isDisposed()) return;
          const el = c.getDom();
          if (el && el.clientWidth === c.getWidth() && el.clientHeight === c.getHeight()) return;
          c.resize();
        } catch (_) {}
      });
    });
  }).catch(() => {});
}

export function monthLabel(m) {
  const [y, mo] = String(m).split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${names[Number(mo) - 1]} ${String(y).slice(2)}`;
}

// Shared threshold line for runtime.charts whose value axis is µg/m³.
export function ppItem(axis, value, text, color, pos = 'insideEndTop') {
  return {
    [axis === 'y' ? 'yAxis' : 'xAxis']: value,
    lineStyle: { color, type: [4, 3], width: 1, opacity: 0.9 },
    label: {
      show: true,
      formatter: text,
      position: pos,
      rotate: 0,
      distance: 3,
      fontFamily: 'IBM Plex Mono',
      fontSize: 8,
      color,
      backgroundColor: 'rgba(255,255,255,.78)',
      padding: [1, 2],
      borderRadius: 2,
    },
  };
}

export function markLinePP(...items) {
  const data = items.filter(Boolean);
  if (!data.length) return undefined;
  return { silent: true, symbol: 'none', animation: false, data };
}

export function ppLines(extra = []) {
  return markLinePP(ppItem('y', 55, 'PP 55', C.yellow), ...extra);
}

export function makeMonthlyChart(id, rows, opts = {}) {
  const months = Array.from(new Set(rows.map((r) => r.month))).sort();
  const years = Array.from(new Set(rows.map((r) => Number(r.year || String(r.month).slice(0, 4))))).sort();
  const by = new Map(rows.map((r) => [r.month, r.pm25]));
  const idxByYear = new Map();
  months.forEach((m, i) => {
    const y = Number(m.slice(0, 4));
    if (!idxByYear.has(y)) idxByYear.set(y, []);
    idxByYear.get(y).push(i);
  });
  // One continuous path: each year's series starts on the previous year's last month
  // so the line never breaks at Jan. Colour changes per year, newest year is emphasised.
  const series = years.map((y, si) => {
    const idx = idxByYear.get(y) || [];
    if (!idx.length) return null;
    const from = Math.max(0, idx[0] - 1);
    const to = idx[idx.length - 1];
    const isLast = si === years.length - 1;
    const data = months.map((m, i) => (i >= from && i <= to && by.has(m) ? by.get(m) : null));
    if (isLast) {
      for (let i = data.length - 1; i >= 0; i -= 1) {
        if (data[i] != null) {
          data[i] = { value: data[i], symbolSize: 7, itemStyle: { borderWidth: 1.6 } };
          break;
        }
      }
    }
    return {
      name: String(y),
      type: 'line',
      data,
      connectNulls: false,
      showSymbol: isLast,
      symbol: 'circle',
      symbolSize: 3.6,
      smooth: false,
      lineStyle: {
        width: isLast ? 2.6 : 1.9,
        color: YEAR_COLORS[y] || C.navy,
        shadowBlur: isLast ? 12 : 0,
        shadowColor: isLast ? hexA(YEAR_COLORS[y] || C.navy, 0.26) : 'transparent',
      },
      itemStyle: { color: YEAR_COLORS[y] || C.navy, borderColor: '#fff', borderWidth: 0.9 },
      areaStyle: isLast ? { color: areaGradient(YEAR_COLORS[y] || C.navy, 0.14, 0.005) } : undefined,
      z: isLast ? 3 : 1,
      markLine: isLast ? ppLines(opts.who15 ? [ppItem('y', 15, 'WHO 15', C.teal)] : []) : undefined,
      markArea: si === 0 ? {
        silent: true,
        itemStyle: { color: 'rgba(24,32,72,.032)' },
        data: years.filter((_, k) => k % 2 === 1).map((yy) => {
          const ix = idxByYear.get(yy);
          if (!ix || !ix.length) return null;
          return [{ xAxis: monthLabel(months[ix[0]]) }, { xAxis: monthLabel(months[ix[ix.length - 1]]) }];
        }).filter(Boolean),
      } : undefined,
    };
  }).filter(Boolean);
  const chart = makeChart(id, {
    aria: { enabled: true },
    grid: { left: 36, right: 14, top: opts.compact ? 26 : 30, bottom: opts.compact ? 42 : 48 },
    legend: { top: 0, right: 0, itemWidth: 12, itemHeight: 7, itemGap: 12, icon: 'roundRect', textStyle: { fontSize: 9, color: C.muted } },
    tooltip: {
      ...tooltipBase(),
      trigger: 'axis',
      formatter: (ps) => {
        const p = ps.find((x) => x.value != null);
        if (!p) return '';
        const v = typeof p.value === 'object' && p.value ? p.value.value : p.value;
        return `<b>${monthLabel(months[p.dataIndex])}</b><br>${fmt(v, 1)} µg/m³`;
      },
    },
    xAxis: {
      type: 'category',
      data: months.map((m) => monthLabel(m)),
      axisLine: { lineStyle: { color: C.line } },
      axisTick: { show: false },
      axisLabel: { color: C.muted, fontSize: 8, interval: opts.xInterval || 2, rotate: 45, align: 'right', verticalAlign: 'middle', margin: 8 },
    },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 8.5 } },
    series,
  });
  if (chart && opts.onPick) {
    pickByPixel(chart, document.getElementById(id), 'x', (i) => {
      const m = months[i];
      if (m) opts.onPick(m);
    });
  }
  return chart;
}

export function makeBarChart(id, rows, opts = {}) {
  const horizontal = opts.horizontal !== false;
  const data = rows.map((r) => r.value);
  const cats = rows.map((r) => r.id);
  const grid = opts.grid || { left: 50, right: 30, top: 8, bottom: 8 };
  const n = rows.length;
  const avail = Math.max(10, (opts.height || 0) || 0);
  const common = {
    aria: { enabled: true },
    grid,
    tooltip: { ...tooltipBase(), formatter: (p) => `<b>${esc(cats[p.dataIndex])}</b><br>${fmt(p.value, 1)}` },
    xAxis: horizontal
      ? { type: 'value', splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 9, hideOverlap: true }, axisLine: { show: false }, axisTick: { show: false } }
      : { type: 'category', data: cats, axisLine: { lineStyle: { color: C.line } }, axisTick: { show: false }, axisLabel: { color: C.muted, fontSize: opts.yFont || 9 } },
    yAxis: horizontal
      ? { type: 'category', inverse: true, data: cats, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: C.navy, fontSize: opts.yFont || 9, interval: 0 } }
      : { type: 'value', splitLine: { lineStyle: { color: C.grid } }, axisLabel: { color: C.muted, fontSize: 9 } },
  };
  const chart = makeChart(id, {
    ...common,
    series: [{
      type: 'bar',
      data: data.map((v, i) => ({ value: v, itemStyle: { color: opts.color ? opts.color(rows[i]) : C.navy, borderRadius: horizontal ? [0, 8, 8, 0] : [8, 8, 0, 0] } })),
      barWidth: opts.barWidth || (horizontal ? 10 : 22),
      showBackground: horizontal && opts.track !== false,
      backgroundStyle: { color: 'rgba(24,32,72,.045)', borderRadius: 8 },
      label: { show: true, position: horizontal ? 'right' : 'top', fontFamily: 'IBM Plex Mono', fontSize: opts.labelFont || 9, color: C.navy, formatter: (p) => opts.label ? opts.label(rows[p.dataIndex]) : fmt(p.value, 1) },
      markLine: opts.pp55 ? markLinePP(ppItem(horizontal ? 'x' : 'y', 55, 'PP 55', C.yellow, horizontal ? 'start' : 'insideEndTop')) : undefined,
    }],
  });
  if (chart && opts.onPick) {
    pickByPixel(chart, document.getElementById(id), horizontal ? 'y' : 'x', (i) => {
      const row = rows[i];
      if (row) opts.onPick(row);
    });
  }
  return chart;
}

/* ------------------------------------------------------- overview runtime.charts */

/* Waktu: tampilkan Nasional + Lahan gambut + Koridor jalan sejak awal, sama
   seperti Ringkasan. Kelas lain tetap muncul di legenda (diklik = nyala).
   Rentang sumbu Y tetap dihitung dari semua kelas supaya tidak ada kurva yang
   terpotong saat kelas lain dinyalakan. */
export function detailLegendSelected(classes) {
  const on = new Set(['Traffic/Roadside', 'Peatland/Forest']);
  const selected = {};
  classes.forEach((c) => { selected[c.label] = on.has(c.cls); });
  return selected;
}

/* Tinggi kepala plot untuk legenda. Ringkasan cukup satu baris; Waktu punya 6
   entri sehingga membungkus jadi dua baris di kartu sempit. */
export function gridTopFor(id, detail) {
  if (!detail) return 32;
  const el = document.getElementById(id);
  const w = el ? el.clientWidth : 0;
  return w && w < 560 ? 46 : 32;
}

/* Kurva 24 jam — satu pembangun untuk Ringkasan & Waktu.
   Ringkasan: ringkas (lokasi terpilih + 2 pembanding).
   Waktu: lebih rinci (lokasi terpilih + seluruh kelas lokasi + klik rincian).
   Satuan µg/m³. Semua kurva padat; gaya putus-putus hanya untuk garis acuan
   horizontal (rata-rata harian & baku mutu PP 55), sesuai catatan di kepala kartu. */
export function makeCycleChart(id, opts = {}) {
  const detail = !!opts.detail;
  const curve = diurnalCurve();
  const classes = diurnalClassCurves();
  const mainColor = C.navy;
  const series = [curve.means];
  const allVals = curve.means.filter((v) => v != null);

  const compare = detail
    ? classes
    : classes.filter((c) => ['Traffic/Roadside', 'Peatland/Forest'].includes(c.cls));
  compare.forEach((c) => {
    series.push(c.vals);
    c.vals.forEach((v) => { if (v != null) allVals.push(v); });
  });
  if (!allVals.length) return null;

  /* Rentang sumbu Y dihitung dari seri yang sedang tampil saja. Di Waktu,
     default hanya Nasional + 2 kelas; kelas lain baru menambah rentang saat
     dinyalakan lewat legenda (lihat legendselectchanged di bawah). */
  const sel = detail ? detailLegendSelected(classes) : null;
  const rangeFor = (vals) => {
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    return { min: Math.max(0, Math.floor((lo - 6) / 10) * 10), max: Math.ceil((hi + 6) / 10) * 10 };
  };
  const initialVals = detail
    ? [curve.means, ...classes.filter((c) => sel[c.label] !== false).map((c) => c.vals)]
      .flat().filter((v) => v != null)
    : allVals;
  const startRange = rangeFor(initialVals);
  const yMin = startRange.min;
  const yMax = startRange.max;

  const mk = (name, data, color, { width = 1.5, dots = false, z = 3, opacity = 1 } = {}) => ({
    name,
    type: 'line',
    data,
    smooth: false,
    connectNulls: true,
    showSymbol: dots,
    symbol: 'circle',
    symbolSize: dots ? 3.4 : 0,
    lineStyle: { color, width, type: 'solid', opacity },
    itemStyle: { color, borderColor: C.paper, borderWidth: 1 },
    z,
  });

  const lines = [
    mk(curve.label, curve.means, mainColor, { width: 2.4, dots: true, z: 4 }),
    ...compare.map((c) => mk(c.label, c.vals, DIURNAL_COLORS[c.cls] || C.grey, { width: 1.5, z: 3 })),
  ];

  const dailyLine = curve.daily == null ? [] : [{
    yAxis: curve.daily,
    lineStyle: { color: mainColor, type: [2, 3], width: 1.1, opacity: 0.55 },
    label: {
      show: true,
      position: 'insideStartTop',
      formatter: `rata-rata ${fmt(curve.daily, 1)}`,
      fontFamily: 'IBM Plex Mono',
      fontSize: 8,
      color: mainColor,
      backgroundColor: 'rgba(255,255,255,.8)',
      padding: [1, 3],
      borderRadius: 3,
    },
  }];

  const chart = makeChart(id, {
    aria: { enabled: true },
    /* Legenda Waktu punya 6 entri; di kartu sempit ia membungkus jadi dua baris.
       Beri ruang atas ekstra supaya label sumbu Y teratas tidak tertabrak. */
    grid: { left: 40, right: 14, top: gridTopFor(id, detail), bottom: 22 },
    legend: {
      top: 0, left: 0, itemWidth: 12, itemHeight: 7, itemGap: 9, icon: 'roundRect', textStyle: { fontSize: 8.5, color: C.muted },
      /* Waktu: default hanya Nasional + 2 kelas pembanding (sama seperti Ringkasan).
         Kelas lain tetap ada di legenda, tinggal diklik untuk dinyalakan. */
      ...(detail ? { selected: detailLegendSelected(classes) } : {}),
    },
    tooltip: {
      ...tooltipBase(),
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { color: 'rgba(24,32,72,.18)' } },
      formatter: (ps) => {
        const i = ps[0] ? ps[0].dataIndex : 0;
        const body = ps
          .filter((p) => p.value != null)
          .map((p) => `<br>${esc(p.seriesName)} <b>${fmt(p.value, 1)} µg/m³</b>`)
          .join('');
        const foot = `<br><span style="opacity:.75">${esc(DATA.view.label)} · rata-rata ${fmt(curve.daily, 1)} µg/m³</span>`;
        return `<b>${HOUR_LABELS[i]}:00</b>${body}${foot}`;
      },
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: HOUR_LABELS,
      axisLine: { lineStyle: { color: C.line } },
      axisTick: { show: false },
      axisLabel: { color: C.muted, fontSize: 8.5, interval: detail ? 2 : 3 },
    },
    yAxis: {
      type: 'value',
      min: yMin,
      max: yMax,
      splitNumber: 3,
      splitLine: { lineStyle: { color: C.grid } },
      axisLabel: { color: C.muted, fontSize: 8.5 },
    },
    series: [
      {
        ...lines[0],
        markLine: markLinePP(ppItem('y', 55, 'PP 55', C.yellow), ...dailyLine),
      },
      ...lines.slice(1),
    ],
  });

  if (chart && detail) {
    pickByPixel(chart, document.getElementById(id), 'x', (i) => {
      const spec = detailHour(i);
      if (spec) openDetail(spec);
    });
    /* Saat kelas lain dinyalakan/dimatikan, skala Y ikut menyesuaikan supaya
       kurva tidak gepeng di dasar plot. */
    chart.on('legendselectchanged', (ev) => {
      const on = ev.selected || {};
      const vals = [curve.means];
      classes.forEach((c) => { if (on[c.label] !== false) vals.push(c.vals); });
      const flat = [];
      vals.forEach((arr) => arr.forEach((v) => { if (v != null) flat.push(v); }));
      if (!flat.length) return;
      const r = rangeFor(flat);
      chart.setOption({ yAxis: { min: r.min, max: r.max } });
    });
  }
  return chart;
}

export const SITE_CLASSES = ['Peatland/Forest', 'Industrial', 'Urban Background', 'Traffic/Roadside', 'Clean/Regional'];

export function siteClassRows() {
  const rows = filteredStations();
  return SITE_CLASSES.map((cls) => {
    const g = rows.filter((r) => r.site_class === cls);
    return {
      id: cls,
      n: g.length,
      baseline: average(g.map((r) => r.baseline)),
      mean: average(g.map((r) => r.mean_2026)),
      p95: average(g.map((r) => r.p95_2026)),
    };
  }).filter((r) => r.n > 0 && r.mean != null)
    .sort((a, b) => b.mean - a.mean);
}

export function makeSiteClassChart(id) {
  const rows = siteClassRows();
  if (!rows.length) return null;
  const chart = makeChart(id, {
    aria: { enabled: true },
    grid: { left: 102, right: 46, top: 26, bottom: 20 },
    legend: { top: 0, left: 0, itemWidth: 10, itemHeight: 7, itemGap: 10, icon: 'roundRect', textStyle: { fontSize: 9, color: C.muted } },
    tooltip: {
      ...tooltipBase(),
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (ps) => {
        const i = ps[0] ? ps[0].dataIndex : 0;
        const r = rows[i];
        const ratio = r.baseline ? r.mean / r.baseline : null;
        return `<b>${esc(r.id)}</b><br>Baseline <b>${fmt(r.baseline, 1)}</b> µg/m³<br>Rata-rata <b>${fmt(r.mean, 1)}</b> µg/m³${ratio ? `<br>${fmt(ratio, 2)}× baseline` : ''}<br>${r.n} stasiun`;
      },
    },
    xAxis: {
      type: 'value',
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: C.grid } },
      axisLabel: { color: C.muted, fontSize: 8.5 },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((r) => r.id),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: C.navy, fontSize: 8.5, interval: 0 },
    },
    series: [
      { name: 'Baseline', type: 'bar', data: rows.map((r) => r.baseline), barWidth: 8, barGap: '30%', itemStyle: { color: '#8FA0C4', borderRadius: [0, 4, 4, 0] } },
      {
        name: 'Rata-rata',
        type: 'bar',
        data: rows.map((r) => r.mean),
        barWidth: 8,
        itemStyle: { color: C.terra, borderRadius: [0, 4, 4, 0] },
        label: { show: true, position: 'right', fontFamily: 'IBM Plex Mono', fontSize: 8.5, color: C.navy, formatter: (p) => fmt(p.value, 1) },
        labelLayout: { hideOverlap: true },
        markLine: markLinePP(ppItem('x', 55, 'PP 55', C.yellow, 'start')),
      },
    ],
  });
  if (chart) {
    pickByPixel(chart, document.getElementById(id), 'y', (i) => {
      const spec = detailSiteClass(rows[i].id);
      if (spec) openDetail(spec);
    });
  }
  return chart;
}

export function detailHour(h) {
  const curve = diurnalCurve();
  const classes = diurnalClassCurves();
  const i = Number(h);
  const val = curve.means[i];
  if (val == null) return null;
  const prev = curve.means[(i + 23) % 24];
  const delta = prev == null ? null : val - prev;
  const rows = [
    { label: curve.label, value: val, color: C.navy },
    ...classes.map((c) => ({ label: c.label, value: c.vals[i], color: DIURNAL_COLORS[c.cls] || C.grey })),
  ].filter((r) => r.value != null);
  const label = `${HOUR_LABELS[i]}:00`;
  const body = `
    ${detailMetrics([
      ['Kadar', `${fmt(val, 1)}`, 'µg/m³'],
      ['Vs jam sebelumnya', delta == null ? '—' : `${delta >= 0 ? '+' : '−'}${fmt(Math.abs(delta), 1)}`, 'µg/m³'],
      ['Rata-rata harian', curve.daily == null ? '—' : fmt(curve.daily, 1), 'µg/m³'],
    ])}
    <div class="detail-block"><div class="detail-label">Per lokasi · µg/m³</div>${detailBars(rows.map((r) => ({ ...r, display: fmt(r.value, 1) })))}</div>
    <div class="detail-note">${esc(DATA.view.label)} · garis PP 55 µg/m³ sebagai acuan</div>
    <button class="primary-btn detail-cta" type="button" data-detail-go="waktu">Buka di Waktu</button>`;
  return {
    key: `hour:${i}`,
    kicker: `Siklus 24 jam · ${curve.label}`,
    title: label,
    chip: label,
    body,
    after: (root) => {
      const cta = root.querySelector('[data-detail-go]');
      if (cta) cta.addEventListener('click', () => jumpTo('waktu'));
    },
  };
}

export function detailSiteClass(cls) {
  const rows = filteredStations().filter((r) => r.site_class === cls);
  if (!rows.length) return null;
  const baseline = average(rows.map((r) => r.baseline));
  const mean = average(rows.map((r) => r.mean_2026));
  const p95 = average(rows.map((r) => r.p95_2026));
  const ratio = baseline && mean ? mean / baseline : null;
  const sorted = rows.slice().sort((a, b) => (b.mean_2026 == null ? -1 : b.mean_2026) - (a.mean_2026 == null ? -1 : a.mean_2026));
  const body = `
    ${detailMetrics([
      ['Stasiun', String(rows.length), ''],
      ['Baseline', fmt(baseline, 1), 'µg/m³'],
      ['Rata-rata', fmt(mean, 1), 'µg/m³'],
    ])}
    <div class="detail-list">
      <div class="row"><span>Rasio mean / baseline</span><b>${ratio ? `${fmt(ratio, 2)}×` : '—'}</b></div>
      <div class="row"><span>P95 2026 rata-rata</span><b>${fmt(p95, 1)} µg/m³</b></div>
    </div>
    <div class="detail-block"><div class="detail-label">Stasiun · rata-rata</div>${detailBars(sorted.map((r) => ({ label: r.id, value: r.mean_2026 || 0, color: CAT_COLORS[categoryFromPm(r.mean_2026)] || C.navy })))}</div>
    <button class="primary-btn detail-cta" type="button" data-detail-go="wilayah">Buka Stasiun</button>`;
  return {
    key: `class:${cls}`,
    kicker: `Kelas lokasi · ${DATA.view.label}`,
    title: cls,
    chip: cls,
    body,
    after: (root) => {
      const cta = root.querySelector('[data-detail-go]');
      if (cta) cta.addEventListener('click', () => jumpTo('wilayah'));
    },
  };
}


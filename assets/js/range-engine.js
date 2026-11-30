import { CAT_ORDER, round1 } from './pages/overview.js';
import { $, $$, DATA, average, esc, fmtInt, runtime, state } from './state.js';

export const EXCLUDED_STATIONS = new Set(['JMB-02', 'MER-01']);
export const RANGE_KEYS = ['hari', 'bulan', 'tahun', 'semua'];
export const RANGE_NAMES = { hari: 'Hari', bulan: 'Bulan', tahun: 'Tahun', semua: 'Semua' };
export const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function clampDate(iso) {
  if (!iso) return runtime.dateMax;
  return iso < runtime.dateMin ? DATE_MIN : (iso > runtime.dateMax ? DATE_MAX : iso);
}

export function boundsFor(range, date) {
  const d = clampDate(date);
  if (range === 'hari') return [d, d];
  if (range === 'bulan') return [`${d.slice(0, 7)}-01`, d];
  if (range === 'tahun') return [`${d.slice(0, 4)}-01-01`, d];
  return [runtime.dateMin, d];
}

export function rangeBounds() {
  return boundsFor(state.range, state.date);
}

export function shortDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${Number(d)} ${MONTH_ABBR[Number(m) - 1]} ${y}`;
}

export function dayMonth(iso) {
  const [, m, d] = iso.split('-');
  return `${Number(d)} ${MONTH_ABBR[Number(m) - 1]}`;
}

export function rangeText(from, to) {
  if (from === to) return shortDate(from);
  if (from.slice(0, 4) === to.slice(0, 4)) return `${dayMonth(from)}–${shortDate(to)}`;
  return `${shortDate(from)} – ${shortDate(to)}`;
}

/* Jumlah hari inklusif antara dua tanggal ISO (dihitung, bukan ditulis manual). */
export function daySpan(from, to) {
  const utc = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  return Math.round((utc(to) - utc(from)) / 86400000) + 1;
}

/* Label rentang ringkas untuk badge kartu: "14 Okt 2026" · "Okt 2026" · "2026" · "2024–2026". */
export function viewRangeShort() {
  const [from, to] = rangeBounds();
  if (from === to) return shortDate(to);
  const fy = from.slice(0, 4);
  const ty = to.slice(0, 4);
  if (fy === ty) {
    if (from.slice(5) === '01-01') return ty;
    return `${MONTH_ABBR[Number(from.slice(5, 7)) - 1]} ${ty}`;
  }
  return `${fy}–${ty}`;
}

export function rangeLabel() {
  const [from, to] = rangeBounds();
  return rangeText(from, to);
}

/* Keterangan periode di samping judul plot.
   'range' → mengikuti rentang filter · 'full' → seluruh periode data · 'day' → tanggal acuan.
   Nilai lain dipakai apa adanya (teks literal, mis. jendela khusus sebuah grafik). */
export function periodText(kind) {
  if (kind === 'range') return DATA.view.label;
  if (kind === 'full') return `${runtime.dateMin.slice(0, 4)}–${runtime.dateMax.slice(0, 4)} penuh`;
  if (kind === 'day') return shortDate(state.date);
  return kind || '';
}

/* Geser tanggal ISO sejumlah hari (jendela grafik harian ± hari). */
export function shiftIso(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/* Jendela rata-rata jaringan: N hari terakhir dataset (N dari days_2026 di JSON). */
export function networkMeanPeriod() {
  const days = Math.max(0, ...(DATA.network.stations || []).map((s) => s.days_2026 || 0));
  if (!days) return '';
  return rangeText(shiftIso(runtime.dateMax, -(days - 1)), runtime.dateMax);
}

/* Penjelas tiap opsi rentang — jendela konkret dihitung dari tanggal acuan. */
export const RANGE_TIPS = {
  hari: 'Satu hari penuh pada tanggal acuan.',
  bulan: 'Dari tanggal 1 bulan berjalan sampai tanggal acuan.',
  tahun: 'Dari 1 Januari tahun berjalan sampai tanggal acuan.',
  semua: 'Seluruh periode data yang tersedia, tanpa batas tahun.',
};

export function rangeTipHtml(key) {
  const [from, to] = boundsFor(key, state.date);
  const days = daySpan(from, to);
  return `<div class="tip-title">Rentang · ${esc(RANGE_NAMES[key])}</div>`
    + '<div class="tip-rows">'
    + `<div class="tip-row"><span>Periode</span><b>${esc(rangeText(from, to))}</b></div>`
    + `<div class="tip-row"><span>Hari</span><b>${fmtInt(days)} hari</b></div>`
    + '</div>'
    + `<div class="tip-note">${esc(RANGE_TIPS[key])}</div>`;
}

export function shiftSpan(from, to, year) {
  const shift = (iso) => {
    const md = iso.slice(5);
    const month = Number(md.slice(0, 2));
    const dim = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const day = Math.min(Number(md.slice(3, 5)), dim);
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };
  return [shift(from), shift(to)];
}

export function catOf(v) {
  if (v == null) return null;
  if (v <= 15.5) return 'Baik';
  if (v <= 55.4) return 'Sedang';
  if (v <= 150.4) return 'Tidak Sehat';
  if (v <= 250.4) return 'Sangat Tidak Sehat';
  return 'Berbahaya';
}

export function compOf(vals) {
  const counts = {};
  CAT_ORDER.forEach((k) => { counts[k] = 0; });
  vals.forEach((v) => { const c = catOf(v); if (c) counts[c] += 1; });
  const n = vals.length || 1;
  const out = {};
  CAT_ORDER.forEach((k) => { out[k] = vals.length ? round1(counts[k] / n * 100) : 0; });
  return out;
}

export function dominantCat(comp) {
  let best = null;
  CAT_ORDER.forEach((k) => { if (comp && comp[k] > 0 && (best === null || comp[k] > comp[best])) best = k; });
  return best || 'Tanpa data';
}

export function quantile(sorted, q) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (pos - lo) * (sorted[hi] - sorted[lo]);
}

export function stationRange(id, from, to) {
  const rows = (DATA.time.station_daily || {})[id] || [];
  const vals = [];
  for (const r of rows) if (r[0] >= from && r[0] <= to) vals.push(r[1]);
  return vals;
}

export function statsFrom(vals, stationCount) {
  if (!vals.length) {
    return { mean: null, days: 0, stations: 0, above55_pct: null, above55_n: 0, severe_n: 0, p95: null, max: null, comp: null };
  }
  const sorted = vals.slice().sort((a, b) => a - b);
  let sum = 0;
  let a55 = 0;
  let sev = 0;
  for (const v of vals) { sum += v; if (v > 55) a55 += 1; if (v > 150.4) sev += 1; }
  return {
    mean: round1(sum / vals.length),
    days: vals.length,
    stations: stationCount,
    above55_pct: round1(a55 / vals.length * 100),
    above55_n: a55,
    severe_n: sev,
    p95: round1(quantile(sorted, 0.95)),
    max: round1(sorted[sorted.length - 1]),
    comp: compOf(vals),
  };
}

export function scopeStationIds() {
  return DATA.stations.stations.filter((s) => !EXCLUDED_STATIONS.has(s.id)).map((s) => s.id);
}

export function statsForStations(ids, from, to) {
  const per = {};
  const all = [];
  for (const id of ids) {
    const v = stationRange(id, from, to);
    if (!v.length) continue;
    per[id] = statsFrom(v, 1);
    for (const x of v) all.push(x);
  }
  return { all: statsFrom(all, Object.keys(per).length), per };
}

export function dayValue(id, iso) {
  const m = DATA.stationDayIndex && DATA.stationDayIndex[id];
  if (!m) return null;
  const v = m.get(iso);
  return v == null ? null : v;
}

export function dayCategory(id, iso) {
  const v = dayValue(id, iso);
  return v == null ? 'Tanpa data' : catOf(v);
}

export function healthHospitalIds() {
  return (DATA.hospitals.hospitals || [])
    .filter((h) => state.island === 'Semua' || h.island === state.island)
    .filter((h) => !state.station || h.station === state.station)
    .map((h) => h.id);
}

export function sumHealth(ids, from, to) {
  const keys = (DATA.health_daily && DATA.health_daily.keys) || [];
  const totals = {};
  keys.forEach((k) => { totals[k] = 0; });
  const days = new Set();
  ids.forEach((id) => {
    const rows = (DATA.health_daily.hospitals || {})[id] || [];
    rows.forEach((r) => {
      if (r[0] < from || r[0] > to) return;
      days.add(r[0]);
      for (let i = 0; i < keys.length; i += 1) totals[keys[i]] += r[i + 1] || 0;
    });
  });
  return { days: days.size, actual: totals };
}

export function healthYearsFor(ids, from, to) {
  return [2024, 2025, 2026].map((y) => {
    const [f, t] = shiftSpan(from, to, y);
    const s = sumHealth(ids, f, t);
    return { year: y, days: s.days, actual: s.actual };
  });
}

export function applyHealthRange(from, to) {
  const keys = (DATA.health_daily && DATA.health_daily.keys) || [];
  const ids = healthHospitalIds();
  DATA.health.scopeYears = healthYearsFor(ids, from, to);
  DATA.health.years = DATA.health.scopeYears;
  DATA.health.span = sumHealth(ids, from, to);
  const byIsland = {};
  DATA.islands.forEach((isl) => {
    const iids = (DATA.hospitals.hospitals || []).filter((h) => h.island === isl).map((h) => h.id);
    byIsland[isl] = healthYearsFor(iids, from, to);
  });
  DATA.health.byIsland = byIsland;

  const stations = [];
  DATA.stations.stations.forEach((s) => {
    const hids = (DATA.hospitals.hospitals || []).filter((h) => h.station === s.id).map((h) => h.id);
    if (!hids.length) return;
    const base = (DATA.health.stations || []).find((r) => r.station === s.id) || {};
    const cur = sumHealth(hids, from, to);
    const resp = cur.actual.resp || 0;
    const u5 = cur.actual.resp_admissions_under5 || 0;
    const o60 = cur.actual.resp_admissions_over60 || 0;
    stations.push({
      station: s.id,
      island: s.island,
      days: cur.days,
      resp_actual: resp,
      resp_under5_actual: u5,
      resp_over60_actual: o60,
      under5_share: resp ? round1(u5 / resp * 100) : null,
      over60_share: resp ? round1(o60 / resp * 100) : null,
      lag0: base.lag0 || {},
      lag0_resp: base.lag0_resp,
      episode_days: (DATA.view.byStation[s.id] || {}).above55_n || 0,
      usable_pct: base.usable_pct,
      status: base.status,
      outcomes: Object.fromEntries(keys.map((k) => [k, cur.actual[k] || 0])),
    });
  });
  stations.sort((a, b) => b.resp_actual - a.resp_actual);
  DATA.health.stations = stations;
}

export function applyHospitalRange(from, to) {
  const keys = (DATA.health_daily && DATA.health_daily.keys) || [];
  (DATA.hospitals.hospitals || []).forEach((h) => {
    const s = sumHealth([h.id], from, to);
    h.actual = s.actual;
    h.days = s.days;
    h.per100beds = h.beds ? round1(s.actual.resp / h.beds * 100) : null;
  });
  const daysSeen = (DATA.hospitals.hospitals || []).reduce((a, h) => Math.max(a, h.days || 0), 0);
  if (DATA.hospitals.meta) {
    DATA.hospitals.meta.days = daysSeen;
    DATA.hospitals.meta.window = DATA.view.label;
  }
  const byProv = new Map();
  (DATA.hospitals.hospitals || []).forEach((h) => {
    const p = byProv.get(h.province) || {
      province: h.province,
      hospitals: 0,
      beds: 0,
      island: h.island,
      actual: Object.fromEntries(keys.map((k) => [k, 0])),
    };
    p.hospitals += 1;
    p.beds += h.beds || 0;
    keys.forEach((k) => { p.actual[k] += h.actual[k] || 0; });
    byProv.set(h.province, p);
  });
  const provinces = Array.from(byProv.values()).map((p) => ({
    ...p,
    beds: Math.round(p.beds),
    per100beds: p.beds ? round1(p.actual.resp / p.beds * 100) : null,
  }));
  provinces.sort((a, b) => b.actual.resp - a.actual.resp);
  DATA.hospitals.provinces = provinces;
  DATA.provincesByName = new Map(provinces.map((p) => [p.province, p]));
  const byIsland = {};
  provinces.forEach((p) => {
    const agg = byIsland[p.island] || { island: p.island, hospitals: 0, beds: 0, actual: Object.fromEntries(keys.map((k) => [k, 0])) };
    agg.hospitals += p.hospitals;
    agg.beds += p.beds;
    keys.forEach((k) => { agg.actual[k] += p.actual[k]; });
    byIsland[p.island] = agg;
  });
  DATA.hospitals.provinces_by_island = Object.values(byIsland).map((p) => ({
    ...p,
    per100beds: p.beds ? round1(p.actual.resp / p.beds * 100) : null,
  }));
}

export function applyWeekdayRange(from, to) {
  const rows = [];
  const islandRows = {};
  const split = (src, f, t) => {
    const wd = [];
    const we = [];
    src.forEach((r) => {
      if (r[0] < f || r[0] > t) return;
      const dow = new Date(`${r[0]}T00:00:00Z`).getUTCDay();
      if (dow === 0 || dow === 6) we.push(r[1]); else wd.push(r[1]);
    });
    return {
      weekday: wd.length ? round1(average(wd)) : null,
      weekend: we.length ? round1(average(we)) : null,
    };
  };
  [2024, 2025, 2026].forEach((y) => {
    const [f, t] = shiftSpan(from, to, y);
    rows.push({ year: y, ...split(DATA.time.daily || [], f, t) });
    DATA.islands.forEach((isl) => {
      (islandRows[isl] = islandRows[isl] || []).push({
        year: y,
        island: isl,
        ...split((DATA.time.daily_island || {})[isl] || [], f, t),
      });
    });
  });
  DATA.time.weekday = rows;
  DATA.time.weekday_island = Object.values(islandRows).flat();
}

export function applySourceRange(from, to) {
  if (!DATA.pollutants) return;
  const keys = (DATA.pollutants && DATA.pollutants.keys) || [];
  const sums = {};
  const counts = {};
  const perStation = {};
  keys.forEach((k) => { sums[k] = 0; counts[k] = 0; });
  DATA.stations.stations.forEach((s) => {
    if (EXCLUDED_STATIONS.has(s.id)) return;
    const rows = (DATA.pollutants.stations || {})[s.id] || [];
    const acc = {};
    keys.forEach((k) => { acc[k] = { s: 0, n: 0 }; });
    rows.forEach((r) => {
      if (r[0] < from || r[0] > to) return;
      for (let i = 0; i < keys.length; i += 1) {
        const v = r[i + 1];
        if (v == null) continue;
        acc[keys[i]].s += v;
        acc[keys[i]].n += 1;
        sums[keys[i]] += v;
        counts[keys[i]] += 1;
      }
    });
    perStation[s.id] = acc;
  });
  const valueOf = (k) => (counts[k] ? round1(sums[k] / counts[k]) : null);
  DATA.sources.pollutants = (DATA.sources.pollutants || []).map((p) => (
    p.key === 'pm25'
      ? { ...p, value: DATA.view.stats.mean, n: DATA.view.stats.days }
      : { ...p, value: valueOf(p.key), n: counts[p.key] || 0 }
  ));
  DATA.sources.meteo = (DATA.sources.meteo || []).map((p) => ({ ...p, value: valueOf(p.key), n: counts[p.key] || 0 }));

  const islandAgg = (isl) => {
    const acc = {};
    keys.forEach((k) => { acc[k] = { s: 0, n: 0 }; });
    DATA.stations.stations.forEach((s) => {
      if (s.island !== isl || !perStation[s.id]) return;
      keys.forEach((k) => { acc[k].s += perStation[s.id][k].s; acc[k].n += perStation[s.id][k].n; });
    });
    return acc;
  };
  DATA.sources.pollutants_by_island = Object.fromEntries(DATA.islands.map((isl) => {
    const acc = islandAgg(isl);
    const islDays = (DATA.view.byIsland[isl] || {}).days || 0;
    return [isl, (DATA.sources.pollutants || []).map((p) => ({
      key: p.key,
      label: p.label,
      unit: p.unit,
      value: p.key === 'pm25' ? ((DATA.view.byIsland[isl] || {}).mean ?? null) : (acc[p.key] && acc[p.key].n ? round1(acc[p.key].s / acc[p.key].n) : null),
      n: p.key === 'pm25' ? islDays : (acc[p.key] ? acc[p.key].n : 0),
    }))];
  }));

  const updateScatter = (rows) => (rows || []).map((r) => {
    const st = DATA.view.byStation[r.station];
    if (!st) return { ...r, pm25: null };
    return { ...r, pm25: st.mean, days: st.days, episode_days: st.above55_n };
  }).filter((r) => r.pm25 != null);
  DATA.sources.all = updateScatter(DATA.sources.all);
  DATA.sources.only2026 = updateScatter(DATA.sources.only2026);
}


export function applyRange() {
  const [from, to] = rangeBounds();
  state.date = clampDate(state.date);
  const ids = scopeStationIds();
  const { all, per } = statsForStations(ids, from, to);

  const islandIds = {};
  DATA.stations.stations.forEach((s) => {
    if (EXCLUDED_STATIONS.has(s.id)) return;
    (islandIds[s.island] = islandIds[s.island] || []).push(s.id);
  });
  const byIsland = {};
  Object.keys(islandIds).forEach((isl) => {
    const v = islandIds[isl].flatMap((id) => stationRange(id, from, to));
    byIsland[isl] = statsFrom(v, islandIds[isl].filter((id) => stationRange(id, from, to).length).length);
  });

  DATA.overview.stats_window = { all, by_island: byIsland, by_station: per };
  DATA.overview.island26 = Object.keys(byIsland)
    .map((isl) => ({ island: isl, mean: byIsland[isl].mean, max: byIsland[isl].max, days: byIsland[isl].days, stations: byIsland[isl].stations }))
    .sort((a, b) => (b.mean || 0) - (a.mean || 0));
  DATA.overview.ispu_haze26_pct = Object.fromEntries(Object.keys(byIsland).map((isl) => [isl, byIsland[isl].comp]));
  DATA.overview.ispu_station_pct = Object.fromEntries(Object.keys(per).map((id) => [id, per[id].comp]));
  DATA.overview.top26 = ids.filter((id) => per[id]).map((id) => {
    const s = DATA.stationsById.get(id);
    return { station: id, island: s.island, site_class: s.site_class, mean: per[id].mean, p95: per[id].p95, max: per[id].max, days: per[id].days };
  }).sort((a, b) => b.mean - a.mean);

  const prev = shiftSpan(from, to, 2024);
  const prevStats = state.range === 'semua' || to < '2025-01-01'
    ? { mean: null }
    : statsForStations(ids, prev[0], prev[1]).all;
  const ratio = prevStats.mean ? all.mean / prevStats.mean : null;

  DATA.view = { from, to, label: rangeText(from, to), name: RANGE_NAMES[state.range], stats: all, byIsland, byStation: per, ratio, date: state.date };
  DATA.overview.kpis = [{
    id: 'national',
    value: all.mean,
    ratio,
    note: `${rangeText(from, to)} · ${fmtInt(all.days)} hari-stasiun · ${all.stations} stasiun`,
  }];

  DATA.stations.stations.forEach((s) => {
    const st = per[s.id] || null;
    s.mean_2026 = st ? st.mean : null;
    s.p95_2026 = st ? st.p95 : null;
    s.max_2026 = st ? st.max : null;
    s.days_2026 = st ? st.days : 0;
    s.ispu_dominant = st ? dominantCat(st.comp) : 'Tanpa data';
    s.ispu_share = st ? st.comp[s.ispu_dominant] : null;
    s.day_value = dayValue(s.id, state.date);
    s.day_category = s.day_value == null ? 'Tanpa data' : catOf(s.day_value);
  });

  applyHealthRange(from, to);
  applyHospitalRange(from, to);
  applyWeekdayRange(from, to);
  applySourceRange(from, to);
}

export function syncRangeUi() {
  const input = $('#filter-date');
  if (input) {
    input.min = runtime.dateMin;
    input.max = runtime.dateMax;
    input.value = state.date;
  }
  $$('#range-seg button').forEach((b) => {
    const on = b.dataset.range === state.range;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.setAttribute('data-tip-html', rangeTipHtml(b.dataset.range));
  });
}

export function parseUrl() {
  const p = new URLSearchParams(location.search);
  const page = p.get('page');
  if (['ringkasan', 'waktu', 'wilayah', 'sumber', 'kesehatan', 'jaringan', 'metodologi'].includes(page)) state.page = page;
  const island = p.get('island');
  if (island && (island === 'Semua' || DATA.islands.includes(island))) state.island = island;
  const station = p.get('station');
  if (station && DATA.stationsById.has(station)) state.station = station;
  const date = p.get('date');
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) state.date = clampDate(date);
  const range = p.get('range');
  if (RANGE_KEYS.includes(range)) state.range = range;
  const tab = p.get('tab');
  if (tab) state.tab[state.page] = tab;
  const src = p.get('source');
}

export function updateUrl() {
  const p = new URLSearchParams();
  if (state.page !== 'ringkasan') p.set('page', state.page);
  if (state.island !== 'Semua') p.set('island', state.island);
  if (state.station) p.set('station', state.station);
  if (state.date !== '2026-10-14') p.set('date', state.date);
  if (state.range !== 'tahun') p.set('range', state.range);
  const t = state.tab[state.page];
  if (t) p.set('tab', t);
  const q = p.toString();
  history.replaceState(history.state, '', q ? `?${q}` : location.pathname);
}


import { monthLabel } from './charts.js';
import { closeDetail, detailBars, detailMetrics, detailMonth, detailStack, jumpTo, monthFull, openDetail, openStationProfile } from './detail-core.js';
import { scopeLabel } from './diurnal.js';
import { ISLAND_COLORS, categoryFromPm, healthLag, healthSpan, healthYears, topRowsFull } from './pages/overview.js';
import { sourceRows, windStationId } from './pages/sources.js';
import { healthHospitalIds, shortDate } from './range-engine.js';
import { render } from './render.js';
import { go } from './shell.js';
import { $$, C, CAT_COLORS, DATA, catColor, esc, fmt, fmtInt, fmtR, qcLabel, state } from './state.js';

/* --------------------------------------------------------------- detail: waktu */
export function timeScopeRows() {
  if (state.station) return DATA.time.station_daily[state.station] || [];
  return state.island === 'Semua' ? DATA.time.daily : (DATA.time.daily_island[state.island] || []);
}

export function detailDay(dateStr) {
  const rows = timeScopeRows();
  const row = rows.find((r) => r[0] === dateStr);
  if (!row) return null;
  const value = row[1];
  const n = row[2] || 0;
  const monthKey = dateStr.slice(0, 7);
  const monthRows = rows.filter((r) => r[0].slice(0, 7) === monthKey && r[1] != null);
  const mean = monthRows.length ? monthRows.reduce((a, r) => a + r[1], 0) / monthRows.length : null;
  const sorted = monthRows.slice().sort((a, b) => b[1] - a[1]);
  const rank = sorted.findIndex((r) => r[0] === dateStr) + 1;
  const worst = sorted[0];
  const body = `
    ${detailMetrics([
      ['PM2.5', fmt(value, 1), 'µg/m³'],
      ['Kategori ISPU', esc(categoryFromPm(value)), ''],
      ['Stasiun', fmtInt(n), ''],
    ])}
    <div class="detail-block"><div class="detail-label">Bulan ini</div>
      ${detailBars([
        { label: 'Hari ini', value, color: CAT_COLORS[categoryFromPm(value)] || C.navy },
        { label: 'Rata-rata', value: mean, color: C.muted },
        { label: 'Tertinggi', value: worst ? worst[1] : null, color: C.terra },
      ])}
    </div>
    <div class="detail-list">
      <div class="row"><span>Peringkat hari</span><b>${rank || '—'}/${monthRows.length || '—'}</b></div>
      <div class="row"><span>Selisih vs rata-rata</span><b>${mean == null ? '—' : `${value - mean >= 0 ? '+' : ''}${fmt(value - mean, 1)} µg/m³`}</b></div>
    </div>`;
  return {
    key: `day:${scopeLabel()}:${dateStr}`,
    kicker: `Kalender harian · ${scopeLabel()}`,
    title: `${dateStr.slice(8, 10)} ${monthFull(monthKey)}`,
    chip: `${dateStr.slice(8, 10)} ${monthFull(monthKey)}`,
    body,
  };
}

export function detailHourDow(hour, dow) {
  const rows = state.station ? (DATA.time.hour_dow_by_station[state.station] || []) : (state.island === 'Semua' ? (DATA.time.hour_dow_all || []) : (DATA.time.hour_dow_by_island[state.island] || []));
  const dows = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
  const row = rows.find((r) => r.hour === hour && r.dow === dow);
  if (!row) return null;
  const sameHour = rows.filter((r) => r.hour === hour).sort((a, b) => b.pm25 - a.pm25);
  const dayRows = rows.filter((r) => r.dow === dow).sort((a, b) => b.pm25 - a.pm25);
  const body = `
    ${detailMetrics([
      ['PM2.5', fmt(row.pm25, 1), 'µg/m³'],
      ['Observasi', fmtInt(row.n), ''],
      ['Kategori', esc(categoryFromPm(row.pm25)), ''],
    ])}
    <div class="detail-block"><div class="detail-label">Jam ini · per hari</div>
      ${detailBars(sameHour.map((r) => ({ label: dows[r.dow].slice(0, 3), value: r.pm25, color: r.dow === dow ? (CAT_COLORS[categoryFromPm(r.pm25)] || C.navy) : C.grey2 })))}
    </div>
    <div class="detail-block"><div class="detail-label">Hari ini · per jam</div>
      ${detailBars(dayRows.slice(0, 8).map((r) => ({ label: `${String(r.hour).padStart(2, '0')}:00`, value: r.pm25, color: CAT_COLORS[categoryFromPm(r.pm25)] || C.navy })))}
    </div>`;
  return {
    key: `hourdow:${scopeLabel()}:${hour}:${dow}`,
    kicker: `Jam × hari · ${scopeLabel()}`,
    title: `${String(hour).padStart(2, '0')}:00 · ${dows[dow]}`,
    chip: `${String(hour).padStart(2, '0')}:00 ${dows[dow].slice(0, 3)}`,
    body,
  };
}


export function detailEpisodeMonth(month) {
  const rows = (DATA.time.episode_monthly_island || []).filter((r) => r.month === month);
  if (!rows.length) return null;
  const total = rows.reduce((a, r) => a + (r.episode || 0), 0);
  const days = rows.reduce((a, r) => a + (r.days || 0), 0);
  const sorted = rows.slice().sort((a, b) => b.episode - a.episode);
  const body = `
    ${detailMetrics([
      ['Episode', fmtInt(total), 'hari-stasiun'],
      ['Hari-stasiun', fmtInt(days), ''],
      ['Porsi', days ? fmt(total / days * 100, 1) : '—', '%'],
    ])}
    <div class="detail-block"><div class="detail-label">Episode per pulau</div>
      ${detailBars(sorted.map((r) => ({ label: r.island, value: r.episode, color: ISLAND_COLORS[r.island] || C.navy, display: fmtInt(r.episode) })))}
    </div>
    <div class="detail-note">Episode = hari-stasiun dengan PM2.5 > 55 µg/m³</div>`;
  return {
    key: `episode:${month}`,
    kicker: 'Episode per bulan',
    title: monthFull(month),
    chip: monthFull(month),
    body,
  };
}

export function detailMonthScope(month) {
  if (!state.station) return detailMonth(month, state.island === 'Semua' ? null : state.island);
  const rows = DATA.time.station_monthly[state.station] || [];
  const row = rows.find((r) => r.month === month);
  if (!row) return null;
  const [y, mo] = String(month).split('-').map(Number);
  const prev = rows.find((r) => r.month === `${y - 1}-${String(mo).padStart(2, '0')}`);
  const delta = prev ? row.pm25 - prev.pm25 : null;
  const ranked = rows.filter((r) => r.pm25 != null).slice().sort((a, b) => b.pm25 - a.pm25);
  const rank = ranked.findIndex((r) => r.month === month) + 1;
  const body = `
    ${detailMetrics([
      ['PM2.5', fmt(row.pm25, 1), 'µg/m³'],
      ['Vs tahun lalu', delta == null ? '—' : `${delta >= 0 ? '+' : ''}${fmt(delta, 1)}`, 'µg/m³'],
      ['Hari layak', fmtInt(row.days), ''],
    ])}
    <div class="detail-block"><div class="detail-label">Peringkat bulan</div>${detailBars(ranked.slice(0, 6).map((r) => ({ label: monthLabel(r.month), value: r.pm25, color: r.month === month ? (CAT_COLORS[categoryFromPm(r.pm25)] || C.navy) : C.grey2 })))}</div>
    <div class="detail-list"><div class="row"><span>Peringkat</span><b>${rank || '—'}/${ranked.length}</b></div></div>
    <button class="primary-btn detail-cta" type="button" data-station="${esc(state.station)}">Buka profil stasiun</button>`;
  return {
    key: `stmonth:${state.station}:${month}`,
    kicker: `Bulanan · ${state.station}`,
    title: monthFull(month),
    chip: monthFull(month),
    body,
  };
}

export function detailDayNearest(ts) {
  const rows = timeScopeRows();
  if (!rows.length) return null;
  const target = new Date(ts).getTime();
  let best = rows[0];
  let bd = Infinity;
  rows.forEach((r) => {
    const d = Math.abs(new Date(r[0] + 'T00:00:00').getTime() - target);
    if (d < bd) { bd = d; best = r; }
  });
  return detailDay(best[0]);
}

/* ------------------------------------------------------- detail: wilayah/sumber */
export function bindRowActivate(selector, attr, make) {
  $$(selector).forEach((tr) => {
    const run = () => {
      const spec = make(tr.getAttribute(attr));
      if (spec) openDetail(spec);
    };
    tr.addEventListener('click', run);
    tr.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); run(); }
    });
  });
}

export function stationTip(s) {
  const cat = s.day_category || '—';
  const day = s.day_value == null ? '—' : fmt(s.day_value, 1);
  return `<div class="map-tip-h"><span class="dot" style="background:${catColor(cat)}"></span><b>${esc(s.id)}</b><span class="cat">${esc(cat)}</span></div>`
    + `<div class="map-tip-n">${day}<small> µg/m³</small><small class="sep"> · ${esc(shortDate(state.date))}</small></div>`
    + `<div class="map-tip-s">${esc(s.city)} · rata-rata ${fmt(s.mean_2026, 1)}</div>`;
}

export function detailStation(id, opts = {}) {
  const st = DATA.stationsById.get(id);
  if (!st) return null;
  const toWilayah = opts.cta === 'wilayah';
  const comp = DATA.overview.ispu_station_pct[id] || {};
  const months = (DATA.time.station_monthly[id] || []).slice(-12);
  const rank = topRowsFull().findIndex((r) => r.id === id) + 1;
  const body = `
    ${detailMetrics([
      ['Pada acuan', st.day_value == null ? '—' : fmt(st.day_value, 1), 'µg/m³'],
      ['Rata-rata', `${st.lower_bound ? '≥' : ''}${fmt(st.mean_2026, 1)}`, 'µg/m³'],
      ['P95', fmt(st.p95_2026, 1), 'µg/m³'],
      ['Maksimum', fmt(st.max_2026, 1), 'µg/m³'],
    ])}
    <div class="detail-block"><div class="detail-label">Komposisi ISPU · ${esc(DATA.view.label)}</div>${detailStack(comp, st.days_2026)}</div>
    <div class="detail-block"><div class="detail-label">12 bulan terakhir</div>${detailBars(months.map((r) => ({ label: monthLabel(r.month), value: r.pm25, color: CAT_COLORS[categoryFromPm(r.pm25)] || C.navy })))}</div>
    <div class="detail-list">
      <div class="row"><span>Kota · provinsi</span><b>${esc(st.city)} · ${esc(st.province)}</b></div>
      <div class="row"><span>Tanggal acuan</span><b>${esc(shortDate(state.date))} · ${esc(st.day_category)}</b></div>
      <div class="row"><span>Peringkat nasional</span><b>${rank || '—'}/${topRowsFull().length}</b></div>
      <div class="row"><span>Hari layak</span><b>${fmtInt(st.days_2026)} hari</b></div>
    </div>
    <button class="primary-btn detail-cta" type="button" ${toWilayah ? `data-station-go="${esc(id)}"` : `data-station-profile="${esc(id)}"`}>Buka profil stasiun</button>`;
  return {
    key: `station:${id}`,
    kicker: `Stasiun · ${st.island}`,
    title: id,
    chip: id,
    body,
    after: (root) => {
      const go = root.querySelector('[data-station-go]');
      if (go) go.addEventListener('click', () => {
        closeDetail(true);
        openStationProfile(id);
      });
      const btn = root.querySelector('[data-station-profile]');
      if (btn) btn.addEventListener('click', () => {
        closeDetail(true);
        state.station = id;
        render();
      });
    },
  };
}

export function detailPollutantPair(a, b) {
  const p = DATA.sources.pollutant_matrix;
  const i = p.labels.indexOf(a);
  const j = p.labels.indexOf(b);
  const r = p.matrix[i] && p.matrix[i][j];
  const row = (p.matrix[i] || []).map((v, k) => ({ label: p.labels[k], value: v == null ? 0 : Math.abs(v), display: v == null ? '—' : fmtR(v), color: v != null && v < 0 ? C.terra : C.navy }));
  const body = `
    ${detailMetrics([
      ['Korelasi r', fmtR(r), ''],
      ['Kekuatan', Math.abs(r) >= 0.7 ? 'Kuat' : Math.abs(r) >= 0.4 ? 'Sedang' : 'Lemah', ''],
      ['Observasi', fmtInt(p.n), 'jam'],
    ])}
    <div class="detail-block"><div class="detail-label">${esc(a)} vs polutan lain · |r|</div>${detailBars(row)}</div>
    <div class="detail-note">Korelasi antar polutan · r negatif berwarna jingga</div>`;
  return {
    key: `pair:${a}:${b}`,
    kicker: 'Matriks korelasi polutan',
    title: `${a} vs ${b}`,
    chip: `${a}·${b}`,
    body,
  };
}

export const WIND_DIRS = ['U', 'UTL', 'TL', 'TTL', 'T', 'TTR', 'TGR', 'TS', 'S', 'SB', 'STB', 'ST', 'B', 'BB', 'BBL', 'BS'];
export const WIND_SPEEDS = ['0–0,5', '0,5–1,5', '1,5–3,3', '3,3–5,5', '>5,5'];
export const WIND_COLORS = ['#FFF3BF', '#E3A008', '#D9663F', '#B3261E', '#182048'];

export function detailWindSector(dir) {
  const id = windStationId();
  const w = id ? DATA.sources.windrose[id] : null;
  if (!w) return null;
  const di = WIND_DIRS.indexOf(dir);
  if (di < 0) return null;
  const counts = w.matrix[di] || [];
  const total = counts.reduce((a, b) => a + b, 0);
  const grand = w.matrix.flat().reduce((a, b) => a + b, 0);
  const share = grand ? total / grand * 100 : null;
  const top = counts.reduce((best, v, k) => (v > counts[best] ? k : best), 0);
  const body = `
    ${detailMetrics([
      ['Frekuensi', share == null ? '—' : fmt(share, 1), '%'],
      ['Observasi', fmtInt(total), 'jam'],
      ['Kelas dominan', WIND_SPEEDS[top] || '—', 'm/s'],
    ])}
    <div class="detail-block"><div class="detail-label">Distribusi kecepatan · jam</div>
      ${detailBars(counts.map((v, k) => ({ label: WIND_SPEEDS[k], value: v, color: WIND_COLORS[k], display: fmtInt(v) })))}
    </div>
    <div class="detail-note">Stasiun angin ${esc(id)} · 16 arah mata angin</div>`;
  return {
    key: `wind:${id}:${dir}`,
    kicker: `Wind rose · ${id}`,
    title: `Angin dari ${dir}`,
    chip: `Angin ${dir}`,
    body,
  };
}

export function detailSourceStation(id) {
  const row = sourceRows().find((r) => r.station === id);
  if (!row) return null;
  const body = `
    ${detailMetrics([
      ['PM2.5', fmt(row.pm25, 1), 'µg/m³'],
      ['Baseline', fmt(row.baseline, 1), 'µg/m³'],
      ['Jarak jalan', fmt(row.distance, 0), 'm'],
      ['Lalu lintas', fmtInt(row.traffic), 'kend/jam'],
    ])}
    <div class="detail-list">
      <div class="row"><span>Hari episode</span><b>${fmtInt(row.episode_days)} hari</b></div>
      <div class="row"><span>Hari layak</span><b>${fmtInt(row.days)} hari</b></div>
      <div class="row"><span>Status</span><b>${esc(row.status)}</b></div>
    </div>
    <button class="primary-btn detail-cta" type="button" data-station="${esc(id)}">Buka profil stasiun</button>`;
  return {
    key: `srcstation:${id}`,
    kicker: `Sumber · ${row.island}`,
    title: id,
    chip: id,
    body,
  };
}

/* ------------------------------------------------------- detail: kesehatan */
export function detailOutcome(key) {
  const o = (DATA.health.outcomes || []).find((x) => x.key === key);
  if (!o) return null;
  const years = healthYears();
  const cur = years[years.length - 1];
  const span = healthSpan();
  if (!cur || !span) return null;
  const a = span.actual[key] || 0;
  const totalResp = span.actual.resp || 0;
  const scope = state.island === 'Semua' ? 'nasional' : state.island;
  const body = `
    ${detailMetrics([
      ['Kunjungan', fmtInt(a), 'kasus'],
      ['Hari', fmtInt(span.days), 'hari'],
      ['Porsi respirasi', totalResp ? `${fmt(a / totalResp * 100, 1)}%` : '—', ''],
    ])}
    <div class="detail-block"><div class="detail-label">Kunjungan per tahun · rentang sama</div>
      ${detailBars(years.map((r) => ({ label: String(r.year), value: r.actual[key] || 0, color: r.year === cur.year ? C.navy : C.grey2, display: fmtInt(r.actual[key] || 0) })))}
    </div>
    <div class="detail-list">
      <div class="row"><span>Rentang</span><b>${esc(DATA.view.label)}</b></div>
      <div class="row"><span>Hari tercatat</span><b>${span.days} hari</b></div>
      <div class="row"><span>Rumah sakit</span><b>${healthHospitalIds().length}</b></div>
    </div>
    <div class="detail-note">Kunjungan yang tercatat di rumah sakit mitra, bukan kasus yang diatribusikan ke PM2.5.</div>
    <button class="primary-btn detail-cta" type="button" data-detail-go="kesehatan">Buka Kesehatan</button>`;
  return {
    key: `outcome:${key}`,
    kicker: `Kunjungan aktual · ${scope} · ${DATA.view.label}`,
    title: o.label,
    chip: o.label,
    body,
    after: (root) => {
      const cta = root.querySelector('[data-detail-go]');
      if (cta) cta.addEventListener('click', () => jumpTo('kesehatan'));
    },
  };
}

export function detailHealthYear(year) {
  const r = (DATA.health.years || []).find((x) => x.year === year);
  if (!r) return null;
  const isl = (DATA.health.byIsland || {});
  const islRows = Object.keys(isl).map((name) => {
    const row = (isl[name] || []).find((x) => x.year === year);
    return { label: name, value: row ? row.actual.resp : 0, color: ISLAND_COLORS[name] || C.navy, display: row ? fmtInt(row.actual.resp) : '—' };
  }).filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
  const body = `
    ${detailMetrics([
      ['Hari', fmtInt(r.days), 'hari'],
      ['Respirasi', fmtInt(r.actual.resp), 'kasus'],
      ['Kematian', fmtInt(r.actual.death), 'kasus'],
    ])}
    <div class="detail-block"><div class="detail-label">Kunjungan respirasi per pulau</div>${detailBars(islRows)}</div>
    <div class="detail-list">
      <div class="row"><span>Balita</span><b>${fmtInt(r.actual.resp_admissions_under5)}</b></div>
      <div class="row"><span>Lansia 60+</span><b>${fmtInt(r.actual.resp_admissions_over60)}</b></div>
      <div class="row"><span>Rentang</span><b>${esc(DATA.view.label)}</b></div>
    </div>`;
  return {
    key: `healthyear:${year}`,
    kicker: 'Kunjungan aktual per tahun',
    title: String(year),
    chip: String(year),
    body,
  };
}

export function detailLag(n) {
  const lag = healthLag();
  const row = lag[String(n)];
  if (!row) return null;
  const labels = Object.fromEntries((DATA.health.outcomes || []).map((o) => [o.key, o.label]));
  const bars = Object.keys(row).map((k) => ({ label: labels[k] || k, value: row[k], color: row[k] >= 0.35 ? C.navy : C.grey2, display: fmtR(row[k]) })).sort((a, b) => b.value - a.value);
  const best = bars[0];
  const body = `
    ${detailMetrics([
      ['Lag', String(n), 'hari'],
      ['r tertinggi', best ? best.label : '—', ''],
      ['Nilai r', best ? best.display : '—', ''],
    ])}
    <div class="detail-block"><div class="detail-label">r anomali per outcome</div>${detailBars(bars)}</div>
    <div class="detail-note">Korelasi anomali PM2.5 dan kunjungan pada lag ${n} hari</div>`;
  return {
    key: `lag:${n}:${state.island}`,
    kicker: `Lag ${n} hari · ${state.island === 'Semua' ? 'nasional' : state.island}`,
    title: `Lag ${n}`,
    chip: `Lag ${n}`,
    body,
  };
}

export function detailHealthMonth(month) {
  const rows = state.island === 'Semua' ? DATA.health.monthly : (DATA.health.monthly_island || []).filter((r) => r.island === state.island);
  const row = rows.find((r) => r.month === month);
  if (!row) return null;
  const pm = (DATA.time.monthly || []).find((r) => r.month === month);
  const sorted = rows.slice().sort((a, b) => b.resp - a.resp);
  const rank = sorted.findIndex((r) => r.month === month) + 1;
  const body = `
    ${detailMetrics([
      ['Kunjungan/hari', fmt(row.resp, 1), 'kasus'],
      ['Balita', fmt(row.under5, 1), 'kasus'],
      ['Lansia', fmt(row.over60, 1), 'kasus'],
    ])}
    <div class="detail-block"><div class="detail-label">12 bulan tertinggi</div>
      ${detailBars(sorted.slice(0, 8).map((r) => ({ label: monthLabel(r.month), value: r.resp, color: r.month === month ? C.navy : C.grey2 })))}
    </div>
    <div class="detail-list">
      <div class="row"><span>PM2.5 nasional</span><b>${pm && pm.pm25 != null ? `${fmt(pm.pm25, 1)} µg/m³` : '—'}</b></div>
      <div class="row"><span>Peringkat bulan</span><b>${rank || '—'}/${rows.length}</b></div>
      <div class="row"><span>Total kunjungan</span><b>${fmtInt(row.resp_total)}</b></div>
    </div>`;
  return {
    key: `healthmonth:${month}:${state.island}`,
    kicker: `Bulanan · ${state.island === 'Semua' ? 'nasional' : state.island}`,
    title: monthFull(month),
    chip: monthFull(month),
    body,
  };
}

export function detailHealthStation(id) {
  const r = (DATA.health.stations || []).find((s) => s.station === id);
  if (!r) return null;
  const labels = Object.fromEntries((DATA.health.outcomes || []).map((o) => [o.key, o.label]));
  const bars = Object.keys(r.lag0 || {}).map((k) => ({ label: labels[k] || k, value: r.lag0[k], color: r.lag0[k] >= 0.5 ? C.navy : C.grey2, display: fmtR(r.lag0[k]) })).sort((a, b) => b.value - a.value);
  const body = `
    ${detailMetrics([
      ['r lag 0', fmtR(r.lag0_resp), ''],
      ['Kunjungan', fmtInt(r.resp_actual), 'kasus'],
      ['Balita', fmtInt(r.resp_under5_actual), 'kasus'],
    ])}
    <div class="detail-block"><div class="detail-label">r lag 0 per outcome</div>${detailBars(bars)}</div>
    <div class="detail-list">
      <div class="row"><span>Lansia 60+</span><b>${fmtInt(r.resp_over60_actual)} kasus</b></div>
      <div class="row"><span>Hari episode &gt;55</span><b>${fmtInt(r.episode_days)} hari</b></div>
      <div class="row"><span>Hari layak</span><b>${fmt(r.usable_pct, 1)}%</b></div>
      <div class="row"><span>Status</span><b>${esc(r.status)}</b></div>
      <div class="row"><span>Rentang</span><b>${esc(DATA.view.label)}</b></div>
    </div>
    <button class="primary-btn detail-cta" type="button" data-station="${esc(id)}">Buka profil stasiun</button>`;
  return {
    key: `healthstation:${id}`,
    kicker: `Kesehatan · ${r.island}`,
    title: id,
    chip: id,
    body,
  };
}

/* ---------------------------------------------------------- detail: jaringan */
export function provToggleHtml() {
  const mk = (key, label) => `<button type="button" data-provmetric="${key}" class="${state.provMetric === key ? 'active' : ''}" aria-pressed="${state.provMetric === key}">${label}</button>`;
  return `<div class="seg" role="group" aria-label="Metrik peta provinsi">${mk('actual', 'Kunjungan')}${mk('per100', 'per 100 tempat tidur')}</div>`;
}

export function per100Unit() {
  const days = (DATA.hospitals.meta && DATA.hospitals.meta.days) || '';
  return `kunjungan per 100 tempat tidur · ${days} hari`;
}

export function hospitalRows() {
  const rows = DATA.hospitals.hospitals || [];
  if (state.island === 'Semua') return rows;
  return rows.filter((h) => h.island === state.island);
}

export function detailHospital(id) {
  const h = DATA.hospitalsById.get(id);
  if (!h) return null;
  const labels = Object.fromEntries((DATA.hospitals.outcomes || []).map((o) => [o.key, o.label]));
  const outcomes = (DATA.hospitals.outcomes || []).map((o) => ({ key: o.key, label: labels[o.key], value: (h.actual || {})[o.key] || 0, color: o.key === 'resp' ? C.navy : C.grey2, display: fmtInt((h.actual || {})[o.key] || 0) }));
  const months = (h.monthly || []).slice(-13);
  const max = Math.max(...months.map((m) => m.v || 0), 1);
  const spark = months.map((m) => `<span class="hspark-bar${m.partial ? ' partial' : ''}" style="height:${Math.max(3, (m.v / max) * 100)}%" data-tip="${esc(monthFull(m.m))} · ${fmtInt(m.v)} kunjungan"></span>`).join('');
  const body = `
    ${detailMetrics([
      ['Kunjungan', fmtInt(h.actual.resp), 'kasus'],
      ['Kunjungan per 100 TT', fmt(h.per100beds, 0), 'kasus'],
      ['Hari', fmtInt(h.days), 'hari'],
    ])}
    <div class="detail-list">
      <div class="row"><span>Tempat tidur</span><b>${fmtInt(h.beds)}</b></div>
      <div class="row"><span>Kelas</span><b>${esc(h.kelas)}</b></div>
      <div class="row"><span>Kota</span><b>${esc(h.city)} · ${esc(h.kecamatan)}</b></div>
      <div class="row"><span>Provinsi</span><b>${esc(h.province)}</b></div>
      <div class="row"><span>Stasiun</span><b class="mono">${esc(h.station || '—')}</b></div>
      <div class="row"><span>Rentang</span><b>${esc(DATA.view.label)}</b></div>
    </div>
    <div class="detail-block"><div class="detail-label">Kunjungan respirasi bulanan</div><div class="hspark">${spark}</div><div class="detail-note">${months.length} bulan terakhir · batang pucat = bulan parsial</div></div>
    <div class="detail-block"><div class="detail-label">Kunjungan per outcome · ${h.days} hari</div>${detailBars(outcomes)}</div>
    <div class="detail-note">Kasus = kunjungan tercatat, bukan kasus yang diatribusikan ke PM2.5.</div>
    <button class="primary-btn detail-cta" type="button" data-station="${esc(h.station || '')}">Buka profil stasiun</button>`;
  return {
    key: `hospital:${h.id}`,
    kicker: `${h.kelas} · ${h.island}`,
    title: h.name,
    chip: h.city,
    body,
  };
}

export function detailProvince(name) {
  const p = DATA.provincesByName.get(name);
  if (!p) return null;
  const list = hospitalRows().filter((h) => h.province === name).slice().sort((a, b) => (b.per100beds || 0) - (a.per100beds || 0));
  const max = Math.max(...list.map((h) => h.per100beds || 0), 1);
  const bars = list.map((h) => `<button class="drow" type="button" data-hospital="${esc(h.id)}">
      <span class="drow-label sans">${esc(h.name)}</span>
      <span class="drow-track"><span style="width:${Math.max(3, (h.per100beds || 0) / max * 100)}%;background:${C.terra}"></span></span>
      <span class="drow-value">${fmt(h.per100beds, 0)}</span>
    </button>`).join('');
  const body = `
    ${detailMetrics([
      ['Kunjungan', fmtInt(p.actual.resp), 'kasus'],
      ['Kunjungan per 100 TT', fmt(p.per100beds, 0), 'kasus'],
      ['Hari', fmtInt(p.days || DATA.hospitals.meta.days), 'hari'],
    ])}
    <div class="detail-list">
      <div class="row"><span>Rumah sakit</span><b>${p.hospitals}</b></div>
      <div class="row"><span>Tempat tidur</span><b>${fmtInt(p.beds)}</b></div>
      <div class="row"><span>Rentang</span><b>${esc(DATA.view.label)}</b></div>
    </div>
    <div class="detail-block"><div class="detail-label">Kasus per 100 tempat tidur · per RS</div><div class="dlist wide">${bars || '<div class="detail-note">Tidak ada RS mitra di provinsi ini.</div>'}</div></div>
    <div class="detail-note">Klik baris untuk membuka rumah sakit. Warna provinsi mengikuti RS mitra, bukan sensus kasus.</div>
    <button class="primary-btn detail-cta" type="button" data-detail-go="kesehatan">Buka Kesehatan</button>`;
  return {
    key: `province:${name}`,
    kicker: `Provinsi · ${p.island || 'Indonesia'}`,
    title: name,
    chip: name,
    body,
    after: (root) => {
      const cta = root.querySelector('[data-detail-go]');
      if (cta) cta.addEventListener('click', () => jumpTo('kesehatan'));
    },
  };
}


export function detailQc(segment) {
  const qc = DATA.network.qc_detail || {};
  const totals = DATA.network.qc_totals || {};
  const v = totals[segment];
  if (v == null) return null;
  const grand = Object.values(totals).reduce((a, b) => a + b, 0) || 1;
  const bars = Object.entries(qc).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => ({ label: qcLabel(k), value: n, color: k === segment ? C.navy : C.grey2, display: fmtInt(n) }));
  const body = `
    ${detailMetrics([
      ['Baris', fmtInt(v), 'baris'],
      ['Porsi', fmt(v / grand * 100, 1), '%'],
      ['Segmen', qcLabel(segment), ''],
    ])}
    <div class="detail-block"><div class="detail-label">Rincian pemeriksaan data</div>${detailBars(bars)}</div>
    <div class="detail-note">Total baris tersegmentasi ${fmtInt(grand)}</div>`;
  return {
    key: `qc:${segment}`,
    kicker: 'Pemeriksaan data · 2024–2026',
    title: qcLabel(segment),
    chip: qcLabel(segment),
    body,
  };
}

export function detailCompleteness(station, month) {
  const comp = DATA.network.completeness || [];
  const row = comp.find((r) => r.station === station && r.month === month);
  if (!row) return null;
  const stRows = comp.filter((r) => r.station === station && r.pct != null);
  const moRows = comp.filter((r) => r.month === month && r.pct != null);
  const stMean = stRows.length ? stRows.reduce((a, r) => a + r.pct, 0) / stRows.length : null;
  const moMean = moRows.length ? moRows.reduce((a, r) => a + r.pct, 0) / moRows.length : null;
  const body = `
    ${detailMetrics([
      ['Hari layak', fmt(row.pct, 1), '%'],
      ['Hari', `${row.usable_days}/${row.total_days}`, ''],
      ['Vs rata-rata stasiun', stMean == null ? '—' : `${row.pct - stMean >= 0 ? '+' : ''}${fmt(row.pct - stMean, 1)}`, 'pp'],
    ])}
    <div class="detail-block"><div class="detail-label">Kelengkapan 12 bulan · ${esc(station)}</div>
      ${detailBars(stRows.slice(-12).map((r) => ({ label: monthLabel(r.month), value: r.pct, color: r.month === month ? C.navy : C.grey2, display: `${fmt(r.pct, 0)}%` })))}
    </div>
    <div class="detail-list"><div class="row"><span>Rata-rata bulan ini</span><b>${moMean == null ? '—' : `${fmt(moMean, 1)}%`}</b></div></div>`;
  return {
    key: `completeness:${station}:${month}`,
    kicker: 'Matriks kelengkapan',
    title: `${station} · ${monthLabel(month)}`,
    chip: `${station} · ${monthLabel(month)}`,
    body,
  };
}

export function detailNetworkStation(id) {
  const s = (DATA.network.stations || []).find((r) => r.station === id);
  if (!s) return null;
  const comp = (DATA.network.completeness || []).filter((r) => r.station === id && r.pct != null).slice(-12);
  const valid = DATA.network.valid_pct_by_station[id];
  const body = `
    ${detailMetrics([
      ['Hari layak', fmt(s.usable_pct, 1), '%'],
      ['Gap data', fmt(s.gap, 1), '%'],
      ['Baris lolos', valid == null ? '—' : fmt(valid, 1), '%'],
    ])}
    <div class="detail-block"><div class="detail-label">Kelengkapan 12 bulan</div>
      ${detailBars(comp.map((r) => ({ label: monthLabel(r.month), value: r.pct, color: r.pct < 80 ? C.terra : r.pct < 95 ? C.yellow : C.teal, display: `${fmt(r.pct, 0)}%` })))}
    </div>
    <div class="detail-list">
      <div class="row"><span>Status</span><b>${esc(s.status)}</b></div>
      <div class="row"><span>Rata-rata</span><b>${fmt(s.mean_2026, 1)} µg/m³</b></div>
      <div class="row"><span>Hari data</span><b>${fmtInt(s.days_2026)} hari</b></div>
    </div>
    <button class="primary-btn detail-cta" type="button" data-station="${esc(id)}">Buka profil stasiun</button>`;
  return {
    key: `netstation:${id}`,
    kicker: `Jaringan · ${s.island}`,
    title: id,
    chip: id,
    body,
  };
}


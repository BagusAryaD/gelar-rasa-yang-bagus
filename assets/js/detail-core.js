import { monthLabel } from './charts.js';
import { CAT_ORDER, categoryFromPm } from './pages/overview.js';
import { render } from './render.js';
import { closeFilters, closeMore } from './shell.js';
import { $, C, CAT_COLORS, DATA, MONTH_NAMES, PAGE_NAMES, esc, fmt, fmtInt, state } from './state.js';

export function monthFull(m) {
  const [y, mo] = String(m).split('-');
  return `${MONTH_NAMES[Number(mo) - 1]} ${y}`;
}

export function renderBackChip() {
  const chip = $('#back-chip');
  if (!chip) return;
  const label = state.detail ? state.detail.chip : (state.origin ? PAGE_NAMES[state.origin.page] : null);
  document.body.classList.toggle('has-back', !!label);
  if (!label) {
    chip.hidden = true;
    chip.classList.remove('to-page');
    $('#back-chip-label').textContent = '';
    return;
  }
  chip.hidden = false;
  chip.classList.toggle('to-page', !state.detail);
  $('#back-chip-label').textContent = label;
  chip.setAttribute('aria-label', state.detail ? `Tutup detail ${label}` : `Kembali ke ${label}`);
}

export function pageSnapshot() {
  return {
    page: state.page,
    island: state.island,
    station: state.station,
    tab: { ...state.tab },
    scrollTop: ($('#page') && $('#page').scrollTop) || 0,
  };
}

export function jumpTo(page, opts = {}) {
  closeDetail(true);
  state.origin = pageSnapshot();
  state.page = page;
  if (opts.station !== undefined) state.station = opts.station;
  if (opts.island !== undefined) state.island = opts.island;
  closeFilters();
  closeMore();
  render();
  history.pushState({ napas: 'origin' }, '', location.href);
  renderBackChip();
}

export function returnToOrigin() {
  const origin = state.origin;
  state.origin = null;
  closeDetail(true);
  if (!origin) {
    state.page = 'ringkasan';
    state.station = null;
    render();
    renderBackChip();
    return;
  }
  state.page = origin.page;
  state.island = origin.island;
  state.station = origin.station;
  state.tab = { ...origin.tab };
  state.pendingScroll = origin.scrollTop;
  render();
  renderBackChip();
}

export function openDetail(spec) {
  const panel = $('#detail');
  if (!panel) return;
  state.detail = spec;
  $('#detail-kicker').textContent = spec.kicker;
  $('#detail-title').textContent = spec.title;
  $('#detail-body').innerHTML = spec.body;
  panel.classList.toggle('is-wide', !!spec.wide);
  panel.classList.remove('closing');
  panel.hidden = false;
  $('#detail-scrim').hidden = false;
  document.body.classList.add('detail-open');
  renderBackChip();
  history.pushState({ napas: 'detail', key: spec.key }, '', location.href);
  requestAnimationFrame(() => {
    const btn = $('#detail-close');
    if (btn) btn.focus({ preventScroll: true });
    if (spec.after) spec.after($('#detail-body'));
  });
}

export function closeDetail(fromHistory) {
  const panel = $('#detail');
  if (!panel || panel.hidden) return;
  state.detail = null;
  $('#detail-scrim').hidden = true;
  document.body.classList.remove('detail-open');
  renderBackChip();
  const done = () => {
    panel.hidden = true;
    panel.classList.remove('closing');
    $('#detail-body').innerHTML = '';
  };
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) done();
  else {
    panel.classList.add('closing');
    setTimeout(done, 190);
  }
}

export function dismissDetail() {
  if (history.state && history.state.napas === 'detail') history.back();
  else closeDetail(true);
}

export function openStationProfile(id) {
  const st = DATA.stationsById.get(id);
  if (!st) return;
  const island = state.island !== 'Semua' && st.island !== state.island ? 'Semua' : state.island;
  jumpTo('wilayah', { station: id, island });
}

export function detailMetrics(rows) {
  return `<div class="metric-grid">${rows.map(([k, v, u]) => `<div class="metric"><div class="metric-label">${esc(k)}</div><div class="metric-value">${v}${u ? ` <small>${esc(u)}</small>` : ''}</div></div>`).join('')}</div>`;
}

export function detailStack(pct, total) {
  const parts = CAT_ORDER.filter((c) => (pct[c] || 0) > 0);
  const bar = parts.map((c) => `<span style="width:${pct[c]}%;background:${CAT_COLORS[c]}" data-tip="${esc(c)} · ${fmt(pct[c], 1)}%"></span>`).join('');
  const legend = parts.map((c) => `<div class="dleg-row"><span class="sw" style="background:${CAT_COLORS[c]}"></span><span>${esc(c)}</span><b>${fmt(pct[c], 1)}%</b></div>`).join('');
  return `<div class="dstack" role="img" aria-label="Komposisi ISPU">${bar}</div><div class="dlegend">${legend}</div>${total ? `<div class="detail-note">${fmtInt(total)} hari-stasiun</div>` : ''}`;
}

export function detailBars(rows, opts = {}) {
  const max = Math.max(...rows.map((r) => r.value || 0), 1);
  return `<div class="dlist">${rows.map((r) => `<button class="drow" type="button" ${r.id ? `data-station="${esc(r.id)}"` : ''} ${r.disabled ? 'disabled' : ''}>
    <span class="drow-label">${esc(r.label)}</span>
    <span class="drow-track"><span style="width:${Math.max(2, (r.value || 0) / max * 100)}%;background:${r.color || C.navy}"></span></span>
    <span class="drow-value">${r.display || fmt(r.value, 1)}${opts.unit ? ` <small>${esc(opts.unit)}</small>` : ''}</span>
  </button>`).join('')}</div>`;
}

export function detailIspuYear(year) {
  const all = DATA.overview.ispu_year_pct || {};
  const key = String(year);
  const pct = all[key];
  if (!pct) return null;
  const prevKey = String(Number(year) - 1);
  const prev = all[prevKey] || null;
  const rows = CAT_ORDER.map((c) => {
    const v = pct[c] || 0;
    const d = prev ? v - (prev[c] || 0) : null;
    return {
      label: c,
      value: v,
      color: CAT_COLORS[c],
      display: `${fmt(v, 1)}%${d == null ? '' : ` <small>${d >= 0 ? '+' : '−'}${fmt(Math.abs(d), 1)}</small>`}`,
    };
  });
  const body = `
    <div class="detail-block"><div class="detail-label">Komposisi ${esc(key)}</div>${detailStack(pct)}</div>
    <div class="detail-block"><div class="detail-label">Per kategori · % hari-stasiun</div>${detailBars(rows)}</div>
    ${prev ? `<div class="detail-note">Angka kecil = selisih terhadap ${esc(prevKey)} dalam poin persentase</div>` : ''}`;
  return {
    key: `ispu-year:${key}`,
    kicker: 'Komposisi ISPU · semua stasiun',
    title: key,
    chip: key,
    body,
  };
}

export function detailMonth(month, island) {
  const source = island ? DATA.time.island_monthly.filter((r) => r.island === island) : DATA.overview.monthly;
  const row = source.find((r) => r.month === month);
  if (!row) return null;
  const [y, mo] = String(month).split('-').map(Number);
  const prevKey = `${y - 1}-${String(mo).padStart(2, '0')}`;
  const prev = source.find((r) => r.month === prevKey);
  const delta = prev && prev.pm25 != null ? row.pm25 - prev.pm25 : null;
  const ispu = island
    ? (DATA.overview.ispu_month_island || []).find((r) => r.month === month && r.island === island)
    : (DATA.overview.ispu_month_national || {})[month];
  const islandRows = DATA.time.island_monthly.filter((r) => r.month === month).sort((a, b) => b.pm25 - a.pm25);
  const eps = DATA.time.episode_monthly_island.filter((r) => r.month === month && (!island || r.island === island));
  const episode = eps.reduce((a, r) => a + (r.episode || 0), 0);
  const body = `
    ${detailMetrics([
      ['PM2.5 rata-rata', `${fmt(row.pm25, 1)}`, 'µg/m³'],
      ['Vs tahun lalu', delta == null ? '—' : `${delta >= 0 ? '+' : ''}${fmt(delta, 1)}`, 'µg/m³'],
      ['Stasiun · hari', `${row.stations} · ${fmtInt(row.days)}`, ''],
    ])}
    <div class="detail-block"><div class="detail-label">Komposisi ISPU</div>${ispu ? detailStack(ispu.pct, ispu.days) : '<div class="detail-note">Tidak tersedia</div>'}</div>
    <div class="detail-block"><div class="detail-label">Per pulau · µg/m³</div>${detailBars(islandRows.map((r) => ({ label: r.island, value: r.pm25, color: CAT_COLORS[categoryFromPm(r.pm25)] || C.navy })))}</div>
    <div class="detail-list">
      <div class="row"><span>Hari >55 µg/m³</span><b>${fmtInt(episode)}</b></div>
      <div class="row"><span>Bulan sebelumnya</span><b>${(() => { const d = new Date(Date.UTC(y, mo - 2, 1)); const k = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; const p = source.find((r) => r.month === k); return p ? `${fmt(p.pm25, 1)} µg/m³` : '—'; })()}</b></div>
    </div>
    <button class="primary-btn detail-cta" type="button" data-detail-go="waktu">Buka di Waktu</button>`;
  return {
    key: `month:${island || 'nasional'}:${month}`,
    kicker: `Tren ${island || 'nasional'} · bulanan`,
    title: monthFull(month),
    chip: `${island ? `${island} · ` : ''}${monthFull(month)}`,
    body,
    after: (root) => {
      const cta = root.querySelector('[data-detail-go]');
      if (cta) cta.addEventListener('click', () => jumpTo('waktu'));
    },
  };
}

export function detailIslandCategory(island, cat) {
  const rows = DATA.stations.stations
    .filter((s) => s.island === island)
    .map((s) => ({ ...s, pct: ((DATA.overview.ispu_station_pct[s.id] || {})[cat] || 0) }))
    .sort((a, b) => b.pct - a.pct);
  const withData = rows.filter((r) => r.pct > 0);
  const mean = withData.length ? withData.reduce((a, r) => a + r.pct, 0) / withData.length : null;
  const body = `
    ${detailMetrics([
      ['Kategori', esc(cat), ''],
      ['Stasiun terdampak', `${withData.length}/${rows.length}`, ''],
      ['Rata-rata porsi', mean == null ? '—' : fmt(mean, 1), '%'],
    ])}
    <div class="detail-block"><div class="detail-label">Porsi hari per stasiun</div>
      ${detailBars(rows.map((r) => ({ label: r.id, value: r.pct, id: r.id, color: CAT_COLORS[cat] || C.navy, display: `${fmt(r.pct, 1)}%` })))}
    </div>
    <div class="detail-note">Klik stasiun untuk membuka profil · ${esc(DATA.view.label)}</div>`;
  return {
    key: `islandcat:${island}:${cat}`,
    kicker: `Komposisi ISPU · ${island}`,
    title: cat,
    chip: `${island} · ${cat}`,
    body,
  };
}

export function detailIsland(name) {
  const isl = DATA.overview.island26.find((r) => r.island === name);
  if (!isl) return null;
  const stations = DATA.stations.stations
    .filter((s) => s.island === name && s.mean_2026 != null)
    .sort((a, b) => b.mean_2026 - a.mean_2026);
  const months = DATA.time.island_monthly.filter((r) => r.island === name).slice(-10);
  const eps = DATA.time.episode_monthly_island.filter((r) => r.island === name);
  const episode = eps.reduce((a, r) => a + (r.episode || 0), 0);
  const pct = DATA.overview.ispu_haze26_pct[name] || {};
  const body = `
    ${detailMetrics([
      ['PM2.5 rata-rata', fmt(isl.mean, 1), 'µg/m³'],
      ['Maksimum', fmt(isl.max, 1), 'µg/m³'],
      ['Stasiun · hari', `${isl.stations} · ${fmtInt(isl.days)}`, ''],
    ])}
    <div class="detail-block"><div class="detail-label">Komposisi ISPU</div>${detailStack(pct, isl.days)}</div>
    <div class="detail-block"><div class="detail-label">Tren bulanan · µg/m³</div>${detailBars(months.map((r) => ({ label: monthLabel(r.month), value: r.pm25, color: CAT_COLORS[categoryFromPm(r.pm25)] || C.navy })))}</div>
    <div class="detail-block"><div class="detail-label">Stasiun terberat</div>${detailBars(stations.slice(0, 6).map((s) => ({ label: s.id, value: s.mean_2026, id: s.id, color: CAT_COLORS[categoryFromPm(s.mean_2026)] || C.navy })))}</div>
    <div class="detail-list"><div class="row"><span>Hari >55 µg/m³ · seluruh periode</span><b>${fmtInt(episode)}</b></div></div>`;
  return {
    key: `island:${name}`,
    kicker: `Ranking pulau · ${DATA.view.label}`,
    title: name,
    chip: name,
    body,
  };
}


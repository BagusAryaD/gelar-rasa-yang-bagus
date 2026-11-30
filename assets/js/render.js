import { ensureData } from './data-loader.js';
import { afterGeo, renderGeo } from './pages/geo.js';
import { afterHealth, renderHealth } from './pages/health.js';
import { afterMethod, renderMethod } from './pages/method.js';
import { afterNetwork, renderNetwork } from './pages/network.js';
import { afterOverview, renderOverview } from './pages/overview.js';
import { afterSource, renderSource } from './pages/sources.js';
import { afterTime, renderTime } from './pages/time.js';
import { periodText, rangeLabel, syncRangeUi, updateUrl } from './range-engine.js';
import { $, $$, DATA, PAGE_NAMES, esc, runtime, state } from './state.js';

export function renderSkeleton() {
  return `<div class="sk-wrap" aria-busy="true" aria-label="Memuat data dashboard">
    <div class="sk-head">
      <div class="sk-bar sk-title"></div>
      <div class="sk-bar sk-meta"></div>
    </div>
    <div class="kpi-row">
      <div class="card sk-kpi"><div class="sk-bar sk-sm"></div><div class="sk-bar sk-lg"></div></div>
      <div class="card sk-kpi"><div class="sk-bar sk-sm"></div><div class="sk-bar sk-lg"></div></div>
      <div class="card sk-kpi"><div class="sk-bar sk-sm"></div><div class="sk-bar sk-lg"></div></div>
      <div class="card sk-kpi"><div class="sk-bar sk-sm"></div><div class="sk-bar sk-lg"></div></div>
    </div>
    <div class="grid-12">
      <div class="card span-7 sk-panel"><div class="sk-bar sk-sm"></div><div class="sk-block"></div></div>
      <div class="card span-5 sk-panel"><div class="sk-bar sk-sm"></div><div class="sk-block"></div></div>
    </div>
  </div>`;
}

function missingDataForView() {
  const need = [];
  if (state.station && !DATA.hourly_stations) need.push('hourly_stations');
  if ((state.page === 'wilayah' || state.page === 'sumber') && !DATA.pollutants) need.push('pollutants');
  return need;
}

export function disposeAll() {
  if (runtime.chartRO) { try { runtime.chartRO.disconnect(); } catch (_) {} }
  runtime.charts.forEach((c) => { try { c.dispose(); } catch (_) {} });
  runtime.charts = [];
  runtime.maps.forEach((m) => {
    try { if (m.__napasTip && m.__napasTip.destroy) m.__napasTip.destroy(); } catch (_) {}
    try { m.remove(); } catch (_) {}
  });
  runtime.maps = [];
}

export function render() {
  const seq = ++runtime.renderSeq;
  disposeAll();
  $$('.nav-item').forEach((a) => a.classList.toggle('active', a.dataset.page === state.page));
  $$('.mnav-item[data-page]').forEach((a) => {
    const on = a.dataset.page === state.page;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const moreBtn = $('#btn-more');
  if (moreBtn) moreBtn.classList.toggle('active', !['ringkasan', 'waktu', 'wilayah', 'kesehatan'].includes(state.page));
  $$('.more-item[data-page]').forEach((a) => a.classList.toggle('active', a.dataset.page === state.page));
  syncFilters();
  syncRangeUi();
  const footEnd = $('#foot-end');
  if (footEnd) footEnd.textContent = `Data hingga ${DATA.meta.periods.data_end}`;
  updateUrl();

  const missing = missingDataForView();
  if (missing.length) {
    $('#page').innerHTML = renderSkeleton();
    ensureData(missing)
      .then(() => {
        if (runtime.renderSeq === seq) render();
      })
      .catch((err) => {
        if (runtime.renderSeq === seq) {
          $('#page').innerHTML = `<div class="empty"><div>Data halaman gagal dimuat.</div><div class="card-sub">${esc(err.message)}</div></div>`;
        }
      });
    return;
  }

  $('#page').innerHTML = renderPage();
  requestAnimationFrame(() => {
    if (runtime.renderSeq !== seq) return;
    if (state.pendingScroll) {
      $('#page').scrollTop = state.pendingScroll;
      state.pendingScroll = 0;
    }
    afterRender();
  });
}

export function periodLabel() {
  return rangeLabel();
}

export function syncFilters() {
  const islandPages = ['ringkasan', 'waktu', 'wilayah', 'sumber', 'kesehatan', 'jaringan'];
  const stationPages = ['ringkasan', 'waktu', 'wilayah', 'sumber'];
  const isl = $('#filter-island');
  const st = $('#filter-station');
  isl.disabled = !islandPages.includes(state.page);
  st.disabled = !stationPages.includes(state.page);
  isl.title = isl.disabled ? 'Filter pulau tidak dipakai di halaman ini' : '';
  st.title = st.disabled ? 'Filter stasiun tidak dipakai di halaman ini' : '';
  isl.value = state.island;
  st.value = state.station || '';
}

export function afterRender() {
  if (state.page === 'ringkasan') afterOverview();
  if (state.page === 'waktu') afterTime();
  if (state.page === 'wilayah') afterGeo();
  if (state.page === 'sumber') afterSource();
  if (state.page === 'kesehatan') afterHealth();
  if (state.page === 'jaringan') afterNetwork();
  if (state.page === 'metodologi') afterMethod();
}

export function pageHead(title, meta, actions = '') {
  const back = state.origin
    ? `<button class="ghost-btn back-btn" type="button" data-action="back-origin">← ${esc(PAGE_NAMES[state.origin.page] || 'Kembali')}</button>`
    : '';
  return `<div class="page-head">
    <div><h1 class="page-title">${title}</h1><div class="page-meta">${meta}</div></div>
    <div class="page-actions">${back}${actions}</div>
  </div>`;
}

export function card(title, sub, body, opts = {}) {
  const id = opts.id ? ` id="${opts.id}"` : '';
  const cls = opts.cls ? ` ${opts.cls}` : '';
  /* opts.period = keterangan periode; digabung ke sub kalau kartu tidak punya konten kanan. */
  const period = opts.period ? periodText(opts.period) : '';
  const right = opts.right
    ? `${opts.right}${period ? `<div class="card-sub period">${esc(period)}</div>` : ''}`
    : `<div class="card-sub">${[sub, period].filter(Boolean).join(' · ')}</div>`;
  return `<section class="card${cls}"${id}>
    <div class="card-head"><div class="card-title">${title}</div><div class="card-head-right">${right}</div></div>
    <div class="card-body">${body}</div>
  </section>`;
}

export function renderPage() {
  switch (state.page) {
    case 'waktu': return renderTime();
    case 'wilayah': return renderGeo();
    case 'sumber': return renderSource();
    case 'kesehatan': return renderHealth();
    case 'jaringan': return renderNetwork();
    case 'metodologi': return renderMethod();
    default: return renderOverview();
  }
}

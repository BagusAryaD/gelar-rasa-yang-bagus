import { closeDetail, dismissDetail, jumpTo, openDetail, openStationProfile, renderBackChip, returnToOrigin } from './detail-core.js';
import { detailHospital, detailStation } from './detail-views.js';
import { applyProvMetric } from './maps.js';
import { detailCompare } from './pages/geo.js';
import { setHealthTable } from './pages/health.js';
import { KPI_DEST, topRowsFull } from './pages/overview.js';
import { RANGE_KEYS, applyRange, clampDate } from './range-engine.js';
import { render } from './render.js';
import { $, $$, DATA, TEAM_LINKS, esc, runtime, state, toast } from './state.js';
import { initTip } from './tip.js';

export function initShell() {
  const footTeam = $('#foot-team');
  if (footTeam) {
    footTeam.innerHTML = `<span class="foot-team-label">Dibuat oleh:</span>`
      + TEAM_LINKS.map((t) => `<a class="foot-team-link" href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">${esc(t.name)}</a>`).join('');
  }
  const islandSel = $('#filter-island');
  islandSel.innerHTML = ['Semua', ...DATA.islands].map((x) => `<option value="${esc(x)}">${x === 'Semua' ? 'Semua pulau' : esc(x)}</option>`).join('');
  islandSel.value = state.island;

  const stationSel = $('#filter-station');
  stationSel.innerHTML = '<option value="">Semua stasiun</option>' + DATA.stations.stations
    .slice().sort((a, b) => a.id.localeCompare(b.id))
    .map((s) => `<option value="${esc(s.id)}">${esc(s.id)} · ${esc(s.city)}</option>`).join('');
  stationSel.value = state.station || '';

  islandSel.addEventListener('change', () => {
    state.island = islandSel.value;
    if (state.station) {
      const st = DATA.stationsById.get(state.station);
      if (st && state.island !== 'Semua' && st.island !== state.island) state.station = null;
    }
    applyRange();
    render();
  });
  stationSel.addEventListener('change', () => {
    state.station = stationSel.value || null;
    if (!state.station && state.page === 'ringkasan') state.origin = null;
    applyRange();
    render();
  });
  const dateInput = $('#filter-date');
  if (dateInput) {
    dateInput.addEventListener('change', () => {
      const next = clampDate(dateInput.value);
      if (!next) return;
      state.date = next;
      applyRange();
      render();
    });
  }
  $$('#range-seg button').forEach((b) => b.addEventListener('click', () => {
    if (!RANGE_KEYS.includes(b.dataset.range)) return;
    state.range = b.dataset.range;
    applyRange();
    render();
  }));
  $('#btn-reset').addEventListener('click', () => {
    state.island = 'Semua';
    state.station = null;
    state.date = runtime.dateMax;
    state.range = 'tahun';
    applyRange();
    render();
  });
  $$('.nav-item').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    go(a.dataset.page);
  }));
  $('#btn-share').addEventListener('click', shareLink);
  $('#more-share').addEventListener('click', () => { closeMore(); shareLink(); });
  const chip = $('#back-chip');
  if (chip) chip.addEventListener('click', () => {
    const s = history.state || {};
    if (state.detail && s.napas === 'detail') history.back();
    else if (!state.detail && state.origin && s.napas === 'origin') history.back();
    else if (state.detail) closeDetail(true);
    else returnToOrigin();
  });
  $('#detail-close').addEventListener('click', dismissDetail);
  $('#detail-scrim').addEventListener('click', dismissDetail);
  $('#detail-body').addEventListener('click', (e) => {
    const hosp = e.target.closest('[data-hospital]');
    if (hosp) {
      e.preventDefault();
      const spec = detailHospital(hosp.dataset.hospital);
      if (spec) openDetail(spec);
      return;
    }
    const st = e.target.closest('[data-station]');
    if (st) { e.preventDefault(); openStationProfile(st.dataset.station); }
  });
  window.addEventListener('popstate', (e) => {
    const s = e.state || {};
    if (state.detail && s.key !== state.detail.key) closeDetail(true);
    if (!state.detail && state.origin && s.napas !== 'origin') returnToOrigin();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (state.detail) dismissDetail();
      else if (document.body.classList.contains('filters-open')) closeFilters();
      else if (!$('#more-sheet').hidden) closeMore();
    }
  });
  $('#page').addEventListener('click', onPageClick);
  $('#page').addEventListener('keydown', (e) => {
    const kpi = e.target.closest('[data-kpi]');
    if (!kpi || e.target.closest('.info')) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      kpiGo(kpi.dataset.kpi);
    }
  });
  initMobileChrome();
  initTip();
}

export function initMobileChrome() {
  $$('.mnav-item[data-page]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    go(a.dataset.page);
  }));
  $$('.more-item[data-page]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    go(a.dataset.page);
  }));
  $('#btn-more').addEventListener('click', () => {
    const sheet = $('#more-sheet');
    const open = sheet.hidden;
    sheet.hidden = !open;
    $('#btn-more').setAttribute('aria-expanded', String(open));
  });
  $('#btn-filter-mobile').addEventListener('click', openFilters);
  $('#btn-filter-close').addEventListener('click', closeFilters);
  $('#btn-filter-apply').addEventListener('click', closeFilters);
  $('#filter-scrim').addEventListener('click', closeFilters);
}

export function openFilters() {
  closeMore();
  document.body.classList.add('filters-open');
  $('#filter-scrim').hidden = false;
  $('#btn-filter-mobile').setAttribute('aria-expanded', 'true');
}

export function closeFilters() {
  document.body.classList.remove('filters-open');
  const scrim = $('#filter-scrim');
  if (scrim) scrim.hidden = true;
  const btn = $('#btn-filter-mobile');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

export function closeMore() {
  const sheet = $('#more-sheet');
  if (sheet) sheet.hidden = true;
  const btn = $('#btn-more');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

export async function shareLink() {
  try {
    await navigator.clipboard.writeText(location.href);
    toast('Tautan disalin');
  } catch {
    toast(location.href);
  }
}

export function go(page) {
  state.page = page;
  state.origin = null;
  closeDetail(true);
  closeFilters();
  closeMore();
  render();
  renderBackChip();
}

// KPI cards are entry points: they hand the story to the page that explains it.
export function kpiGo(id) {
  if (state.page !== 'ringkasan') return;
  const dest = KPI_DEST[id];
  if (!dest) return;
  if (dest.station) {
    const top = topRowsFull()[0];
    const spec = top ? detailStation(top.id, { cta: 'wilayah' }) : null;
    if (spec) openDetail(spec);
    return;
  }
  jumpTo(dest.page);
}

export function onPageClick(e) {
  const kpi = e.target.closest('[data-kpi]');
  if (kpi && !e.target.closest('.info')) {
    kpiGo(kpi.dataset.kpi);
    return;
  }
  const nav = e.target.closest('[data-go]');
  if (nav) {
    e.preventDefault();
    go(nav.dataset.go);
    return;
  }
    const tab = e.target.closest('[data-tab]');
  if (tab) {
    state.tab[state.page] = tab.dataset.tab;
    render();
    return;
  }
  const provMetric = e.target.closest('[data-provmetric]');
  if (provMetric) {
    state.provMetric = provMetric.dataset.provmetric === 'per100' ? 'per100' : 'actual';
    applyProvMetric();
    return;
  }
  const healthTable = e.target.closest('[data-health-table]');
  if (healthTable) {
    setHealthTable(healthTable.dataset.healthTable === 'rs' ? 'rs' : 'stasiun');
    return;
  }
  const st = e.target.closest('[data-station]');
  if (st) {
    state.station = st.dataset.station;
    render();
    return;
  }
  const act = e.target.closest('[data-action]');
  if (act) {
    e.preventDefault();
    const a = act.dataset.action;
    if (a === 'back-origin') returnToOrigin();
    if (a === 'compare-station') {
      const spec = detailCompare();
      if (spec) openDetail(spec);
    }
  }
}


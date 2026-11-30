import { refreshChartsAfterFonts } from './charts.js';
import { ensureData, initDataIndexes, loadTier1, schedulePrefetch } from './data-loader.js';
import { applyRange, parseUrl } from './range-engine.js';
import { render, renderSkeleton } from './render.js';
import { initShell } from './shell.js';
import { $, esc, runtime, state } from './state.js';

export function fit() {
  const app = $('#app');
  if (app) app.style.transform = '';
}

function initialTier2Needs() {
  const p = new URLSearchParams(location.search);
  const needs = [];
  const page = p.get('page');
  if (page === 'wilayah' || page === 'sumber') needs.push('pollutants');
  if (p.get('station')) needs.push('hourly_stations');
  return needs;
}

export async function boot() {
  if (!window.echarts || !window.maplibregl) {
    $('#page').innerHTML = `<div class="empty"><div>Library chart belum termuat.</div><div class="card-sub">Periksa koneksi CDN, lalu muat ulang.</div></div>`;
    return;
  }
  $('#page').innerHTML = renderSkeleton();
  try {
    await loadTier1(initialTier2Needs());
  } catch (err) {
    $('#page').innerHTML = `<div class="empty"><div>Data preview gagal dimuat.</div><div class="card-sub">${esc(err.message)}</div></div>`;
    return;
  }
  initDataIndexes();
  parseUrl();

  const lateNeeds = [];
  if ((state.page === 'wilayah' || state.page === 'sumber') && !window.__skipTier2) lateNeeds.push('pollutants');
  if (state.station) lateNeeds.push('hourly_stations');
  if (lateNeeds.length) await ensureData(lateNeeds);

  initShell();
  applyRange();
  render();
  fit();
  refreshChartsAfterFonts();
  schedulePrefetch();

  window.addEventListener('resize', () => {
    fit();
    requestAnimationFrame(() => {
      runtime.charts.forEach((c) => { try { c.resize(); } catch (_) {} });
      runtime.maps.forEach((m) => { try { m.resize(); } catch (_) {} });
    });
  });
}

boot();

import { pageHead } from '../render.js';
import { $, $$, DATA, TEAM_LINKS, esc, fmt, fmtInt } from '../state.js';

/* ------------------------------------------------------------------ methodology */
export function defList(pairs) {
  return `<dl class="defs">${pairs.map(([k, v]) => `<div class="def"><dt>${esc(k)}</dt><span class="colon">:</span><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
}

export function renderMethod() {
  const m = DATA.method;
  const d = m.data_quality;
  const meta = `Definisi, aturan QC, dan batasan klaim`;
  return `${pageHead('Metodologi', meta, `<input class="method-search" id="method-search" type="search" placeholder="Cari definisi" aria-label="Cari definisi">`)}
  <div class="page-body">
    <section class="card method-card">
      <div class="method-scroll" id="method-scroll">
        <details class="acc" open><summary><span class="chev">›</span>Definisi KPI</summary><div class="acc-body">${defList(m.definitions)}</div></details>
        <details class="acc"><summary><span class="chev">›</span>Aturan QC</summary><div class="acc-body">${defList(m.qc)}</div></details>
        <details class="acc"><summary><span class="chev">›</span>Data contract</summary><div class="acc-body">
          <table><thead><tr><th>Item</th><th class="num">Nilai</th></tr></thead><tbody>
            <tr><td>Baris mentah</td><td class="num">${fmtInt(d.raw_rows)}</td></tr>
            <tr><td>Baris hourly</td><td class="num">${fmtInt(d.hourly_rows)}</td></tr>
            <tr><td>Baris lolos pemeriksaan</td><td class="num">${fmtInt(d.valid_rows)}</td></tr>
            <tr><td>Hari-stasiun</td><td class="num">${fmtInt(d.daily_station_days)}</td></tr>
            <tr><td>Hari-stasiun layak</td><td class="num">${fmtInt(d.usable_station_days)}</td></tr>
            <tr><td>Stasiun / RS / provinsi</td><td class="num">${d.stations} / ${d.hospitals} / ${d.provinces}</td></tr>
            <tr><td>Ambang WHO 15</td><td class="num">${fmt(m.exceed.who15_pct, 1)}%</td></tr>
            <tr><td>Ambang 55</td><td class="num">${fmt(m.exceed.pp55_pct, 1)}%</td></tr>
            <tr><td>Ambang 100</td><td class="num">${fmt(m.exceed.gt100_pct, 1)}%</td></tr>
          </tbody></table>
        </div></details>
        <details class="acc"><summary><span class="chev">›</span>Sitasi</summary><div class="acc-body"><ul>${m.citations.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></details>
        <details class="acc"><summary><span class="chev">›</span>Tim</summary><div class="acc-body"><ul>${TEAM_LINKS.map((t) => `<li><a class="team-link" href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">${esc(t.name)}</a></li>`).join('')}</ul></div></details>
      </div>
    </section>
  </div>`;
}

export function afterMethod() {
  const search = $('#method-search');
  if (search) {
    search.addEventListener('input', () => {
      const q = search.value.toLowerCase().trim();
      $$('.acc').forEach((el) => {
        const hit = !q || el.textContent.toLowerCase().includes(q);
        el.hidden = !hit;
        if (hit && q) el.open = true;
      });
    });
  }
  $$('.acc').forEach((el) => {
    el.addEventListener('toggle', () => {
      if (el.open) $$('.acc').forEach((other) => { if (other !== el) other.open = false; });
    });
  });
}


import { round1 } from './pages/overview.js';
import { rangeBounds } from './range-engine.js';
import { DATA, state } from './state.js';

export const HOUR_LABELS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'));

/* Nama lokasi baku — dipakai semua plot 24 jam supaya istilahnya seragam. */
export function scopeLabel() {
  if (state.station) return state.station;
  return state.island === 'Semua' ? 'Nasional' : state.island;
}

/* Nama kelas lokasi dalam bahasa Indonesia (legenda, tooltip, rincian). */
export const CLASS_LABELS = {
  'Traffic/Roadside': 'Koridor jalan',
  'Peatland/Forest': 'Lahan gambut',
  Industrial: 'Industri',
  'Urban Background': 'Latar perkotaan',
  'Clean/Regional': 'Luar kota',
};
export function classLabel(cls) { return CLASS_LABELS[cls] || cls; }

/* Rata-rata per jam pada rentang aktif + rata-rata harian (µg/m³).
   mat = larik [tanggal][24 jam]; tanggal disejajarkan lewat dates. */
export function hourMeans(dates, mat, from, to) {
  const sums = new Array(24).fill(0);
  const counts = new Array(24).fill(0);
  let total = 0;
  let totalN = 0;
  for (let i = 0; i < dates.length; i += 1) {
    if (dates[i] < from || dates[i] > to) continue;
    const row = mat[i];
    if (!row) continue;
    for (let h = 0; h < 24; h += 1) {
      const v = row[h];
      if (v == null) continue;
      sums[h] += v;
      counts[h] += 1;
      total += v;
      totalN += 1;
    }
  }
  return {
    means: sums.map((s, h) => (counts[h] ? round1(s / counts[h]) : null)),
    counts,
    daily: totalN ? round1(total / totalN) : null,
  };
}

/* Matriks jam cakupan terpilih: stasiun bila dipilih, kalau tidak pulau/nasional. */
export function hourlyScopeMatrix() {
  const hs = DATA.hourly_stations || {};
  if (state.station && hs.stations && hs.stations[state.station]) {
    return { dates: hs.dates || [], mat: hs.stations[state.station] };
  }
  const h = DATA.hourly || {};
  const key = state.island === 'Semua' ? 'Nasional' : state.island;
  return { dates: h.dates || [], mat: (h.scopes || {})[key] || null };
}

/* Kurva 24 jam cakupan terpilih pada rentang aktif (mode Hari = tanggal itu). */
export function diurnalCurve() {
  const [from, to] = rangeBounds();
  const { dates, mat } = hourlyScopeMatrix();
  const out = mat
    ? hourMeans(dates, mat, from, to)
    : { means: new Array(24).fill(null), counts: new Array(24).fill(0), daily: null };
  return { ...out, label: scopeLabel(), from, to };
}

/* Kurva 24 jam tiap kelas lokasi pada pulau aktif (tidak tersedia per stasiun). */
export function diurnalClassCurves() {
  const [from, to] = rangeBounds();
  const h = DATA.hourly || {};
  const key = state.island === 'Semua' ? 'Nasional' : state.island;
  const per = (h.class_scopes || {})[key] || {};
  const dates = h.dates || [];
  return Object.keys(per).map((cls) => {
    const r = hourMeans(dates, per[cls], from, to);
    return { cls, label: classLabel(cls), vals: r.means, daily: r.daily };
  }).filter((s) => s.vals.some((v) => v != null));
}

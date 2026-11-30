import { applySourceRange, rangeBounds } from './range-engine.js';
import { DATA, runtime } from './state.js';

export const TIER1_FILES = [
  'meta',
  'overview',
  'stations',
  'time',
  'sources',
  'health',
  'hospitals',
  'network',
  'method',
  'hourly',
  'health_daily',
];

export const TIER2_FILES = ['hourly_stations', 'pollutants'];

const inflight = new Map();

function fetchJson(name) {
  if (DATA[name]) return Promise.resolve(DATA[name]);
  if (inflight.has(name)) return inflight.get(name);
  const p = fetch(`data/${name}.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`${name}.json ${r.status}`);
      return r.json();
    })
    .then((payload) => {
      DATA[name] = payload;
      if (name === 'pollutants' && DATA.view) {
        const [from, to] = rangeBounds();
        applySourceRange(from, to);
      }
      return payload;
    })
    .finally(() => {
      inflight.delete(name);
    });
  inflight.set(name, p);
  return p;
}

export function ensureData(files) {
  const needed = Array.from(new Set(files)).filter((f) => !DATA[f]);
  if (!needed.length) return Promise.resolve();
  return Promise.all(needed.map(fetchJson));
}

export function loadTier1(extra = []) {
  return ensureData([...TIER1_FILES, ...extra]);
}

export function schedulePrefetch() {
  const run = () => {
    ensureData(TIER2_FILES).catch(() => {});
  };
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(run, { timeout: 500 });
  } else {
    setTimeout(run, 250);
  }
}

export function initDataIndexes() {
  DATA.stationsById = new Map(DATA.stations.stations.map((s) => [s.id, s]));
  DATA.islands = Array.from(new Set(DATA.stations.stations.map((s) => s.island)));
  const per = DATA.meta && DATA.meta.periods;
  if (per && per.data_start_iso) runtime.dateMin = per.data_start_iso;
  if (per && per.data_end_iso) runtime.dateMax = per.data_end_iso;
  DATA.hospitalsById = new Map((DATA.hospitals.hospitals || []).map((h) => [h.id, h]));
  DATA.hospitalsByStation = new Map((DATA.hospitals.hospitals || []).map((h) => [h.station, h]));
  DATA.provincesByName = new Map((DATA.hospitals.provinces || []).map((p) => [p.province, p]));
  DATA.stationDayIndex = {};
  Object.entries(DATA.time.station_daily || {}).forEach(([id, rows]) => {
    const m = new Map();
    rows.forEach((r) => m.set(r[0], r[1]));
    DATA.stationDayIndex[id] = m;
  });
}

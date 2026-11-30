export const C = {
  navy: '#182048',
  navy2: '#2A3568',
  navy3: '#3B4784',
  yellow: '#E3A008',
  yellowSoft: '#FFF3BF',
  teal: '#0F9D8A',
  tealSoft: '#DFF6F1',
  moss: '#6B9B2E',
  mossSoft: '#EEF5DC',
  cream: '#F1F6FD',
  paper: '#FFFFFF',
  ink: '#131A38',
  muted: '#5B6484',
  muted2: '#7A82A0',
  terra: '#D9663F',
  terraSoft: '#FBE8E1',
  red: '#B3261E',
  redSoft: '#F8E1DE',
  line: 'rgba(24,32,72,.10)',
  lineSoft: 'rgba(24,32,72,.065)',
  grid: 'rgba(24,32,72,.075)',
  grey: '#A8B0C2',
  grey2: '#C3CAD9',
};

// Year colours for monthly trend lines: two slate tones + a contrasting 2026.
export const YEAR_COLORS = { 2024: '#B4BCCD', 2025: '#5E6A93', 2026: '#D9663F' };

export const CAT_COLORS = {
  Baik: '#0F9D8A',
  Sedang: '#6B9B2E',
  'Tidak Sehat': '#E3A008',
  'Sangat Tidak Sehat': '#D9663F',
  Berbahaya: '#B3261E',
};

export const STATUS_ORDER = ['Baik', 'Perhatian', 'Terbatas', 'Tidak memadai', 'Gagal'];
export const QC_PLAIN = {
  VALID: 'Lolos pemeriksaan',
  SUSPECT: 'Perlu pemeriksaan',
  MISSING: 'Tidak ada data',
  NONAKTIF: 'Sensor nonaktif',
  ERROR: 'Gangguan sensor',
};
export const QC_COLOR = { VALID: '#0F9D8A', SUSPECT: '#E3A008', MISSING: '#A8B0C2', NONAKTIF: '#7B6BB0', ERROR: '#C0453C' };
export function qcLabel(k) { return QC_PLAIN[k] || k; }
export const OUTCOME_LABELS = {
  resp: 'Respirasi',
  resp_admissions_under5: 'Balita',
  resp_admissions_over60: 'Lansia',
  asthma_emergency_cases: 'Asma',
  copd_admissions: 'PPOK',
  cvd: 'Kardiovaskular',
  death: 'Kematian',
};

export const state = {
  page: 'ringkasan',
  island: 'Semua',
  station: null,
  date: '2026-10-14',
  range: 'tahun',
  tab: {},
  lagOutcome: 'resp',
  compare: [],
  compareA: null,
  compareB: null,
  provMetric: 'actual',
  healthTable: 'stasiun',
  tableSort: 'mean',
  tableSearch: '',
  networkSort: 'usable',
  detail: null,
  origin: null,
  pendingScroll: 0,
};

export const DATA = {};
export const runtime = {
  charts: [],
  maps: [],
  chartRO: null,
  dateMin: '2024-01-01',
  dateMax: '2026-10-14',
  basemapPromise: null,
  renderSeq: 0,
};

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export const nf1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const nf0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
export const nf2 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const nf3 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export function fmt(v, d = 1) {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return '—';
  if (d === 0) return nf0.format(Number(v));
  if (d === 2) return nf2.format(Number(v));
  return nf1.format(Number(v));
}
export function fmtInt(v) { return fmt(v, 0); }
export function fmtDateISO(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '—';
  return `${Number(m[3])} ${MONTH_NAMES[Number(m[2]) - 1]} ${m[1]}`;
}
export function unitLabel(raw) {
  const s = String(raw || '').trim();
  if (!s || s === '—') return '—';
  if (s === 'ug/m3') return 'µg/m³';
  if (s === 'ppm') return 'ppm';
  return s;
}
export function average(values) {
  const clean = (values || []).filter((v) => v != null && !Number.isNaN(Number(v)));
  if (!clean.length) return null;
  return clean.reduce((a, v) => a + Number(v), 0) / clean.length;
}
export function fmtRatio(v) { return fmt(v, 1).replace('-', '−'); }
export function fmtR(v) { return nf3.format(Number(v)).replace('-', '−'); }
export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function statusSlug(s) { return String(s || '').toLowerCase().replace(/\s+/g, '-'); }
export function statusBadge(s) { return `<span class="badge ${statusSlug(s)}"><span class="dot"></span>${esc(s)}</span>`; }
export function pmColor(v) {
  if (v === null || v === undefined) return '#C3CAD9';
  if (v <= 15) return C.teal;
  if (v <= 55) return C.moss;
  if (v <= 100) return C.yellow;
  if (v <= 200) return C.terra;
  return C.red;
}
export function completenessColor(v) {
  if (v === null || v === undefined) return '#C3CAD9';
  if (v >= 95) return C.teal;
  if (v >= 80) return C.yellow;
  return C.terra;
}
export function catColor(c) { return CAT_COLORS[c] || '#C3CAD9'; }

export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.hidden = true; }, 1800);
}

export const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export const PAGE_NAMES = {
  ringkasan: 'Ringkasan', waktu: 'Waktu', wilayah: 'Stasiun', sumber: 'Sumber',
  kesehatan: 'Kesehatan', jaringan: 'Jaringan', metodologi: 'Metodologi',
};

/* Anggota tim — satu sumber, dipakai kaki sidebar (desktop) & accordion "Tim"
   di Metodologi (satu-satunya jalur yang terlihat di mobile).
   Nama, bukan angka, jadi tidak lewat metrics.json. */
export const TEAM = ['Ariya Zuhdi Ismail', 'Bagus Arya Dwipangga', 'Fabian Naufal Lidani'];
export const TEAM_LINKS = [
  { name: 'Ariya Zuhdi Ismail', url: 'https://www.linkedin.com/in/ariya-zuhdi-ismail-348202318/' },
  { name: 'Bagus Arya Dwipangga', url: 'https://www.bagusad.web.id/' },
  { name: 'Fabian Naufal Lidani', url: 'https://www.linkedin.com/in/fabiannaufal/' },
];

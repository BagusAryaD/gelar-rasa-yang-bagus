import { C, DATA, esc, fmt, fmtInt, runtime, state } from './state.js';

export function loadBasemap() {
  if (!runtime.basemapPromise) {
    runtime.basemapPromise = fetch('data/geo/id_provinces.geojson')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  return runtime.basemapPromise;
}

export function addBasemap(map, beforeId) {
  loadBasemap().then((geo) => {
    if (!geo || !map || (map.isDisposed && map.isDisposed())) return;
    try {
      if (!map.getSource('basemap')) map.addSource('basemap', { type: 'geojson', data: geo });
      const anchor = beforeId && map.getLayer(beforeId) ? beforeId : undefined;
      if (!map.getLayer('basemap-land')) {
        map.addLayer({
          id: 'basemap-land',
          type: 'fill',
          source: 'basemap',
          paint: { 'fill-color': '#FFFFFF', 'fill-antialias': true },
        }, anchor);
      }
      if (!map.getLayer('basemap-prov')) {
        map.addLayer({
          id: 'basemap-prov',
          type: 'line',
          source: 'basemap',
          paint: { 'line-color': 'rgba(24,32,72,.26)', 'line-width': 0.7 },
        }, anchor);
      }
    } catch (_) { /* map disposed mid-load */ }
  });
}

/* ------------------------------------------------ province choropleth */
export const PROV_RAMP = ['#F8E9E0', '#F0CBB8', '#DFA184', '#C56C4C', '#9C3F26'];
export const PROV_NODATA = 'rgba(198,205,219,.62)';

export function provRows() {
  return DATA.hospitals.provinces || [];
}

export function provMetricKey() {
  return state.provMetric === 'per100' ? 'per100beds' : 'actual';
}

export function provValue(p) {
  return state.provMetric === 'per100' ? p.per100beds : p.actual.resp;
}

export function provUnitLabel() {
  const days = (DATA.hospitals.meta && DATA.hospitals.meta.days) || '';
  return state.provMetric === 'per100'
    ? `kunjungan per 100 tempat tidur · ${days} hari`
    : `kasus · ${days} hari`;
}

export function quantileBreaks(values, steps = 5) {
  const arr = values.filter((v) => v != null && !Number.isNaN(v)).slice().sort((a, b) => a - b);
  if (arr.length < 2) return [];
  const out = [];
  for (let i = 1; i < steps; i += 1) {
    const pos = ((arr.length - 1) * i) / steps;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    const v = arr[lo] + (arr[hi] - arr[lo]) * (pos - lo);
    out.push(Math.max(1, Math.round(v)));
  }
  return Array.from(new Set(out)).sort((a, b) => a - b);
}

export function provBreaks() {
  return quantileBreaks(provRows().map(provValue), PROV_RAMP.length);
}

export function provFillExpr(breaks) {
  const key = state.provMetric === 'per100' ? 'p' : 'a';
  let expr = ['step', ['get', key], PROV_RAMP[0]];
  breaks.forEach((b, i) => { expr = expr.concat([b, PROV_RAMP[Math.min(i + 1, PROV_RAMP.length - 1)]]); });
  return ['case', ['==', ['get', 'has'], 0], PROV_NODATA, expr];
}

export function provLegendTitle() {
  const days = (DATA.hospitals.meta && DATA.hospitals.meta.days) || '';
  return state.provMetric === 'per100'
    ? `Kunjungan per 100 TT · ${days} hari`
    : `Kasus RS mitra · ${days} hari`;
}

/* Judul legenda dipecah dua baris sengaja: metrik di atas, periode di bawah.
   Satu baris penuh akan terlipat di tengah frasa pada lebar panel 108px. */
export function provRampTitle() {
  const days = (DATA.hospitals.meta && DATA.hospitals.meta.days) || '';
  const metric = state.provMetric === 'per100' ? 'Kunjungan per 100 TT' : 'Kasus RS mitra';
  return `<span>${esc(metric)}</span><span class="ramp-period">${days ? `${esc(String(days))} hari` : ''}</span>`;
}

/* Legenda spektrum peta provinsi (pojok kanan atas): 5 blok kuantil + dua angka ujung.
   Angka ujung diambil dari data aktif, jadi ikut berubah saat metrik diganti.
   Rincian tiap provinsi ada di tooltip, bukan ditulis ulang di legenda. */
export function provRampHtml() {
  const vals = provRows().map(provValue).filter((v) => v != null && !Number.isNaN(v));
  const lo = vals.length ? Math.min(...vals) : null;
  const hi = vals.length ? Math.max(...vals) : null;
  const edge = (v) => (v == null ? '—' : fmtInt(v));
  const bar = PROV_RAMP.map((c) => `<i style="background:${c}"></i>`).join('');
  return `<div class="ramp-title">${provRampTitle()}</div>
    <div class="ramp-bar" role="img" aria-label="${esc(provLegendTitle())}: ${edge(lo)} sampai ${edge(hi)}">${bar}</div>
    <div class="ramp-edges"><span>${edge(lo)}</span><span>${edge(hi)}</span></div>
    <div class="ramp-nodata"><i style="background:${PROV_NODATA}"></i>tanpa RS mitra</div>`;
}

export function provinceTip(name) {
  const p = (DATA.hospitals.provinces || []).find((r) => r.province === name);
  if (!p) {
    return `<div class="map-tip-h"><b>${esc(name)}</b></div>`
      + '<div class="map-tip-s">Tanpa RS mitra</div>';
  }
  return `<div class="map-tip-h"><b>${esc(name)}</b></div>`
    + `<div class="map-tip-n">${fmtInt(p.actual.resp)}<small> kasus</small></div>`
    + `<div class="map-tip-s">${fmtInt(p.hospitals)} RS · ${fmtInt(p.beds)} tempat tidur</div>`
    + `<div class="map-tip-s">${fmt(p.per100beds, 0)} kunjungan per 100 tempat tidur</div>`;
}

export function addChoropleth(map, cho) {
  loadBasemap().then((geo) => {
    if (!geo || !map || (map.isDisposed && map.isDisposed())) return;
    try {
      if (map.getSource('provcases')) return;
      const byName = new Map(provRows().map((p) => [p.province, p]));
      const features = (geo.features || []).map((f) => {
        const name = f.properties.name;
        const p = byName.get(name) || null;
        return {
          type: 'Feature',
          geometry: f.geometry,
          properties: { name, has: p ? 1 : 0, a: p ? p.actual.resp : 0, p: p ? p.per100beds || 0 : 0 },
        };
      });
      const breaks = provBreaks();
      map.addSource('provcases', { type: 'geojson', data: { type: 'FeatureCollection', features } });
      const anchor = map.getLayer('stations-halo') ? 'stations-halo' : undefined;
      map.addLayer({
        id: 'prov-fill',
        type: 'fill',
        source: 'provcases',
        paint: { 'fill-color': provFillExpr(breaks), 'fill-opacity': 0.72 },
      }, anchor);
      map.addLayer({
        id: 'prov-line',
        type: 'line',
        source: 'provcases',
        paint: { 'line-color': 'rgba(24,32,72,.30)', 'line-width': 0.8 },
      }, anchor);
      map.__choropleth = { breaks };
      const tip = map.__napasTip;
      map.on('mousemove', 'prov-fill', (e) => {
        const f = e.features && e.features[0];
        map.getCanvas().style.cursor = f && f.properties.has ? 'pointer' : '';
        if (!f || !tip) return;
        // Titik stasiun menang: biarkan tooltip stasiun yang tampil.
        if (map.queryRenderedFeatures(e.point, { layers: ['stations-hit'] }).length) return;
        tip.show(provinceTip(f.properties.name), e.point);
      });
      map.on('mouseleave', 'prov-fill', () => {
        map.getCanvas().style.cursor = '';
        if (tip) tip.hide();
      });
      map.on('click', 'prov-fill', (e) => {
        const f = e.features && e.features[0];
        if (!f || !f.properties.has) return;
        // A station dot may sit on top of the fill; the dot owns the click.
        if (map.queryRenderedFeatures(e.point, { layers: ['stations-hit'] }).length) return;
        if (cho && cho.onProvince) cho.onProvince(f.properties.name);
      });
    } catch (_) { /* map disposed mid-load */ }
  });
}

export function applyProvMetric() {
  document.querySelectorAll('[data-provmetric]').forEach((b) => {
    b.classList.toggle('active', b.dataset.provmetric === state.provMetric);
    b.setAttribute('aria-pressed', String(b.dataset.provmetric === state.provMetric));
  });
  const breaks = provBreaks();
  runtime.maps.forEach((m) => {
    try {
      if (!m.getLayer('prov-fill')) return;
      m.setPaintProperty('prov-fill', 'fill-color', provFillExpr(breaks));
      m.__choropleth = { breaks };
    } catch (_) { /* disposed */ }
  });
  ['ramp-overview', 'ramp-health'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = provRampHtml();
  });
}

export function makeMap(id, rows, opts = {}) {  const el = document.getElementById(id);
  if (!el || !window.maplibregl) return null;
  const map = new maplibregl.Map({
    container: el,
    style: { version: 8, sources: {}, layers: [] },
    center: [118, -2],
    zoom: 3.1,
    attributionControl: false,
    dragRotate: false,
    pitchWithRotate: false,
  });
  runtime.maps.push(map);
  el.__napasMap = map;
  const tip = makeMapTip(el);
  map.__napasTip = tip;
  const byId = new Map();
  rows.forEach((r) => byId.set(r.id, r));
  map.on('load', () => {
    map.addLayer({ id: 'sea', type: 'background', paint: { 'background-color': '#EAF2FB' } });
    addBasemap(map, 'stations-halo');
    const features = rows.map((r) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [r.lon, r.lat] },
      properties: { id: r.id, color: r.color, r: r.r, selected: r.selected ? 1 : 0, popup: r.popup || '' },
    }));
    map.addSource('stations', { type: 'geojson', data: { type: 'FeatureCollection', features } });
    map.addLayer({
      id: 'stations-halo',
      type: 'circle',
      source: 'stations',
      paint: {
        'circle-radius': ['+', ['get', 'r'], 9],
        'circle-color': ['get', 'color'],
        'circle-opacity': 0.16,
        'circle-blur': 1,
      },
    });
    map.addLayer({
      id: 'stations',
      type: 'circle',
      source: 'stations',
      paint: {
        'circle-radius': ['get', 'r'],
        'circle-color': ['get', 'color'],
        'circle-opacity': 0.92,
        'circle-stroke-color': C.paper,
        'circle-stroke-width': 1.4,
      },
    });
    map.addLayer({
      id: 'stations-selected',
      type: 'circle',
      source: 'stations',
      filter: ['==', ['get', 'selected'], 1],
      paint: {
        'circle-radius': ['+', ['get', 'r'], 6],
        'circle-color': 'rgba(0,0,0,0)',
        'circle-stroke-color': C.yellow,
        'circle-stroke-width': 2.5,
      },
    });
    map.addLayer({
      id: 'stations-hit',
      type: 'circle',
      source: 'stations',
      paint: {
        'circle-radius': ['+', ['get', 'r'], 8],
        'circle-color': '#000000',
        'circle-opacity': 0.01,
      },
    });
    map.on('click', 'stations-hit', (e) => {
      const f = e.features && e.features[0];
      if (!f) return;
      tip.hide();
      if (opts.onClick) opts.onClick(f.properties.id);
    });
    map.on('mousemove', 'stations-hit', (e) => {
      map.getCanvas().style.cursor = 'pointer';
      const f = e.features && e.features[0];
      const r = f && byId.get(f.properties.id);
      if (r) tip.show(r.tip || r.popup, e.point);
    });
    map.on('mouseleave', 'stations-hit', () => {
      map.getCanvas().style.cursor = '';
      tip.hide();
    });
    map.on('move', () => tip.hide());
    if (rows.length) {
      const b = new maplibregl.LngLatBounds();
      rows.forEach((r) => b.extend([r.lon, r.lat]));
      if (rows.length === 1) map.setCenter([rows[0].lon, rows[0].lat]);
      else map.fitBounds(b, { padding: 42, duration: 0, maxZoom: 5.2 });
    }
    if (opts.zoom !== false) addMapZoom(map);
    if (opts.labels) addStationLabels(map, rows);
    if (opts.islands !== false) addIslandLabels(map);
    if (opts.choropleth) addChoropleth(map, opts.choropleth === true ? {} : opts.choropleth);
  });
  const legend = document.getElementById(id.replace('map', 'legend'));
  if (legend) {
    legend.dataset.kind = opts.legendKind || (opts.choropleth ? 'choro' : '');
    legend.dataset.dots = rows.length ? '1' : '';
    legend.classList.toggle('is-choro', legend.dataset.kind === 'choro');
    if (opts.legend) legend.innerHTML = opts.legend;
  }
  return map;
}

export function makeMapTip(el) {
  const node = document.createElement('div');
  node.className = 'map-tip';
  node.hidden = true;
  // Portal ke body: kartu map memakai backdrop-filter, yang membuat kartu menjadi
  // containing block position:fixed -> tooltip bergeser jauh dari kursor.
  document.body.appendChild(node);
  let timer = 0;
  let point = null;
  let html = '';
  const position = () => {
    if (node.hidden || !point) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const w = node.offsetWidth;
    const h = node.offsetHeight;
    let x = rect.left + point.x + 12;
    let y = rect.top + point.y - h - 14;
    if (y < 6) y = rect.top + point.y + 18;
    x = Math.max(6, Math.min(window.innerWidth - w - 6, x));
    y = Math.max(6, Math.min(window.innerHeight - h - 6, y));
    node.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
  };
  const hide = () => {
    clearTimeout(timer);
    node.hidden = true;
    html = '';
  };
  const onScroll = () => hide();
  window.addEventListener('scroll', onScroll, true);
  return {
    show(next, nextPoint) {
      if (!next) return;
      point = nextPoint;
      if (next !== html) {
        html = next;
        node.innerHTML = next;
      }
      if (node.hidden) {
        clearTimeout(timer);
        timer = setTimeout(() => {
          node.hidden = false;
          position();
        }, 90);
      } else {
        position();
      }
    },
    hide,
    destroy() {
      window.removeEventListener('scroll', onScroll, true);
      clearTimeout(timer);
      node.remove();
    },
  };
}

export function addMapZoom(map) {
  const el = map.getContainer();
  const wrap = document.createElement('div');
  wrap.className = 'map-zoom';
  wrap.innerHTML = '<button type="button" data-zoom="in" aria-label="Perbesar peta" title="Perbesar">+</button>'
    + '<button type="button" data-zoom="out" aria-label="Perkecil peta" title="Perkecil">−</button>';
  el.appendChild(wrap);
  const btnIn = wrap.querySelector('[data-zoom="in"]');
  const btnOut = wrap.querySelector('[data-zoom="out"]');
  const sync = () => {
    const z = map.getZoom();
    btnIn.disabled = z >= 7;
    btnOut.disabled = z <= 2.8;
  };
  wrap.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const z = map.getZoom();
    const next = b.dataset.zoom === 'in' ? Math.min(7, z + 0.8) : Math.max(2.8, z - 0.8);
    map.easeTo({ zoom: next, duration: 260 });
  });
  sync();
  map.on('zoom', sync);
}

export function addStationLabels(map, rows) {
  const el = map.getContainer();
  const layer = document.createElement('div');
  layer.className = 'map-labels';
  el.appendChild(layer);
  const nodeById = new Map();
  rows.forEach((r) => {
    const n = document.createElement('span');
    n.className = 'map-label';
    n.dataset.id = r.id;
    n.hidden = true;
    layer.appendChild(n);
    nodeById.set(r.id, n);
  });

  let clusters = [];
  let placed = [];
  let frame = 0;

  const chrome = () => {
    const base = el.getBoundingClientRect();
    const out = [];
    [el, el.parentElement].filter(Boolean).forEach((scope) => {
      scope.querySelectorAll('.map-legend,.map-badge,.map-zoom').forEach((s) => {
        const b = s.getBoundingClientRect();
        if (!b.width || !b.height) return;
        out.push({ x: b.left - base.left - 2, y: b.top - base.top - 2, w: b.width + 4, h: b.height + 4 });
      });
    });
    return out;
  };

  const group = (pts, merges) => {
    const parent = pts.map((_, i) => i);
    const find = (i) => {
      let j = i;
      while (parent[j] !== j) {
        parent[j] = parent[parent[j]];
        j = parent[j];
      }
      return j;
    };
    pts.forEach((a, i) => {
      pts.forEach((b, j) => {
        if (j <= i) return;
        if (Math.hypot(a.x - b.x, a.y - b.y) >= 14) return;
        const ri = find(i);
        const rj = find(j);
        if (ri !== rj) parent[rj] = ri;
      });
    });
    const groups = new Map();
    pts.forEach((p, i) => {
      const k = find(i);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(p);
    });
    let list = [...groups.values()].map((g) => ({
      pts: g,
      rep: g.reduce((best, cur) => ((cur.r.mean || 0) > (best.r.mean || 0) ? cur : best), g[0]),
    }));
    for (let guard = 0; guard < 60; guard += 1) {
      const index = new Map(list.map((c) => [c.rep.r.id, c]));
      let acted = false;
      for (const c of list) {
        const target = merges.get(c.rep.r.id);
        if (!target) continue;
        const dst = index.get(target);
        if (!dst || dst === c) continue;
        dst.pts = dst.pts.concat(c.pts);
        merges.forEach((v, k) => {
          if (v === c.rep.r.id) merges.set(k, dst.rep.r.id);
        });
        list = list.filter((k) => k !== c);
        acted = true;
        break;
      }
      if (!acted) break;
    }
    return list.sort((a, b) => ((b.rep.r.selected ? 1e6 : 0) + (b.rep.r.mean || 0))
      - ((a.rep.r.selected ? 1e6 : 0) + (a.rep.r.mean || 0)));
  };

  const layout = (merges) => {
    const W = el.clientWidth;
    const H = el.clientHeight;
    if (!W || !H) return null;
    const pts = rows
      .map((r) => {
        const p = map.project([r.lon, r.lat]);
        return { r, x: p.x, y: p.y };
      })
      .filter((p) => p.x > -30 && p.x < W + 30 && p.y > -30 && p.y < H + 30);
    const list = group(pts, merges);
    const occupied = chrome();
    pts.forEach((p) => {
      const rad = 3;
      occupied.push({ id: p.r.id, x: p.x - rad, y: p.y - rad, w: rad * 2, h: rad * 2 });
    });
    nodeById.forEach((n) => {
      n.hidden = true;
      n.style.visibility = '';
    });
    const ok = [];
    const failed = [];
    list.forEach((c) => {
      const node = nodeById.get(c.rep.r.id);
      if (!node) return;
      node.innerHTML = esc(c.rep.r.id) + (c.pts.length > 1
        ? ` <span class="n" role="button" tabindex="0" aria-label="Zoom ke ${c.pts.length} stasiun di sekitar sini">+${c.pts.length - 1}</span>`
        : '');
      node.classList.toggle('is-sel', !!c.rep.r.selected);
      node.hidden = false;
      node.style.visibility = 'hidden';
      const lw = node.offsetWidth;
      const lh = node.offsetHeight;
      const x = c.rep.x;
      const y = c.rep.y;
      // Labels always sit ABOVE their dot (never below/side) so the eye never
      // re-scans the map. Horizontal nudge is allowed; if nothing fits the label
      // is merged into the nearest one as +n by the merge rounds in place().
      const cands = [];
      [-8, -12, -16].forEach((dy, row) => {
        const dxs = row === 0 ? [0, 4, -4, 8, -8, 12, -12, 16, -16] : [0, 4, -4, 8, -8, 12, -12];
        dxs.forEach((dx) => cands.push([x - lw / 2 + dx, y - lh + dy]));
      });
      let hit = null;
      for (const [lx, ly] of cands) {
        if (lx < 3 || ly < 3 || lx + lw > W - 3 || ly + lh > H - 3) continue;
        const box = { x: lx - 1, y: ly - 1, w: lw + 2, h: lh + 2 };
        const clash = occupied.some((o) => box.x < o.x + o.w && o.x < box.x + box.w
          && box.y < o.y + o.h && o.y < box.y + box.h);
        if (clash) continue;
        hit = [lx, ly];
        break;
      }
      if (!hit) {
        node.hidden = true;
        node.style.visibility = '';
        failed.push(c);
        return;
      }
      node.style.visibility = '';
      node.style.transform = `translate(${Math.round(hit[0])}px,${Math.round(hit[1])}px)`;
      occupied.push({ x: hit[0], y: hit[1], w: lw, h: lh });
      ok.push({ c, dx: hit[0] - x, dy: hit[1] - y, node });
    });
    return { ok, failed };
  };

  const place = () => {
    const merges = new Map();
    let res = layout(merges);
    if (!res) return;
    for (let round = 0; round < 4 && res.failed.length; round += 1) {
      if (!res.ok.length) break;
      res.failed.forEach((c) => {
        let best = null;
        res.ok.forEach((k) => {
          const d = Math.hypot(k.c.rep.x - c.rep.x, k.c.rep.y - c.rep.y);
          if (!best || d < best.d) best = { d, id: k.c.rep.r.id };
        });
        if (best) merges.set(c.rep.r.id, best.id);
      });
      const next = layout(merges);
      if (!next) break;
      res = next;
    }
    clusters = res.ok.map((k) => k.c).concat(res.failed);
    placed = res.ok.map((k) => ({ r: k.c.rep.r, dx: k.dx, dy: k.dy, node: k.node }));
  };

  const shift = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      placed.forEach((p) => {
        const q = map.project([p.r.lon, p.r.lat]);
        p.node.style.transform = `translate(${Math.round(q.x + p.dx)}px,${Math.round(q.y + p.dy)}px)`;
      });
    });
  };

  map.on('moveend', place);
  map.on('zoomend', place);
  map.on('resize', place);
  map.on('move', shift);

  layer.addEventListener('click', (e) => {
    const chip = e.target.closest('.n');
    if (!chip) return;
    e.stopPropagation();
    const host = chip.closest('.map-label');
    const c = clusters.find((k) => k.rep.r.id === (host && host.dataset.id));
    if (!c || c.pts.length < 2) return;
    const b = new maplibregl.LngLatBounds();
    c.pts.forEach((p) => b.extend([p.r.lon, p.r.lat]));
    map.fitBounds(b, { padding: 64, maxZoom: 6.4, duration: 520 });
  });
  layer.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const chip = e.target.closest('.n');
    if (!chip) return;
    e.preventDefault();
    chip.click();
  });

  place();
}

export function addIslandLabels(map) {
  const labels = [
    ['SUMATERA', 101.4, -0.6],
    ['KALIMANTAN', 113.6, -0.6],
    ['JAWA', 111.4, -8.7],
    ['SULAWESI', 122.4, -5.6],
    ['PAPUA', 138.2, -4.6],
  ];
  labels.forEach(([text, lon, lat]) => {
    const el = document.createElement('div');
    el.className = 'map-island-label';
    el.textContent = text;
    new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([lon, lat]).addTo(map);
  });
}


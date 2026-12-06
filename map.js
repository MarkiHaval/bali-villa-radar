(function () {
  const BALI_ZONES = [
    { id: 'fit', label: 'Все цели', fit: true },
    { id: 'bukit', label: 'Букит', bounds: [[-8.855, 115.075], [-8.765, 115.238]] },
    { id: 'uluwatu', label: 'Улувату · Бингин', bounds: [[-8.848, 115.082], [-8.792, 115.145]] },
    { id: 'jimbaran', label: 'Джимбаран · Нуса-Дуа', bounds: [[-8.832, 115.145], [-8.755, 115.235]] },
    { id: 'sanur', label: 'Санур', bounds: [[-8.725, 115.235], [-8.655, 115.280]] },
    { id: 'canggu', label: 'Чангу · Семиньяк', bounds: [[-8.720, 115.110], [-8.625, 115.185]] },
    { id: 'ubud', label: 'Убуд', bounds: [[-8.555, 115.215], [-8.465, 115.305]] },
    { id: 'islands', label: 'Нуса Пенида · Лембонган', bounds: [[-8.815, 115.415], [-8.655, 115.635]] },
    { id: 'bali', label: 'Весь Бали', bounds: [[-8.865, 114.95], [-8.08, 115.72]] },
  ];

  // Land-safe anchor centers [lat, lng, spreadDeg] for all Bali areas/subareas in the radar
  const AREA_ANCHORS = {
    'bingin': [-8.8085, 115.1185, 0.0052],
    'padang padang': [-8.8135, 115.1078, 0.0042],
    'padang-padang': [-8.8135, 115.1078, 0.0042],
    'nyang nyang': [-8.8330, 115.0990, 0.0045],
    'dreamland': [-8.7995, 115.1255, 0.0045],
    'balangan': [-8.7985, 115.1365, 0.0058],
    'uluwatu': [-8.8215, 115.1165, 0.0085],
    'pecatu': [-8.8265, 115.1260, 0.0085],
    'ungasan': [-8.8240, 115.1585, 0.0090],
    'melasti': [-8.8395, 115.1605, 0.0045],
    'pandawa': [-8.8385, 115.1825, 0.0055],
    'kutuh': [-8.8295, 115.1825, 0.0065],
    'jimbaran': [-8.7910, 115.1710, 0.0095],
    'puri gading': [-8.8035, 115.1665, 0.0045],
    'taman griya': [-8.7955, 115.1820, 0.0045],
    'kedonganan': [-8.7630, 115.1730, 0.0040],
    'nusa dua': [-8.7950, 115.2130, 0.0095],
    'kampial': [-8.8130, 115.1975, 0.0055],
    'sawangan': [-8.8235, 115.2135, 0.0055],
    'benoa': [-8.7645, 115.2190, 0.0032],
    'tanjung benoa': [-8.7615, 115.2200, 0.0032],
    'bukit': [-8.8140, 115.1490, 0.0110],
    'by pass ngurah rai': [-8.7485, 115.1845, 0.0055],
    'hotel in by pass ngurah rai': [-8.7485, 115.1845, 0.0055],
    'kartika plaza': [-8.7325, 115.1705, 0.0038],
    'tuban': [-8.7415, 115.1725, 0.0042],
    'kuta': [-8.7215, 115.1775, 0.0070],
    'dewi sri': [-8.7055, 115.1790, 0.0038],
    'sunset road': [-8.6980, 115.1790, 0.0048],
    'legian': [-8.7040, 115.1725, 0.0052],
    'legian city center': [-8.7065, 115.1730, 0.0042],
    'dyanapura': [-8.6925, 115.1670, 0.0036],
    'seminyak': [-8.6880, 115.1665, 0.0068],
    'laksmana': [-8.6835, 115.1615, 0.0036],
    'petitenget': [-8.6780, 115.1585, 0.0042],
    'batubelig': [-8.6725, 115.1565, 0.0045],
    'umalas': [-8.6645, 115.1595, 0.0052],
    'berawa': [-8.6590, 115.1455, 0.0052],
    'batu bolong': [-8.6515, 115.1355, 0.0052],
    'canggu': [-8.6470, 115.1410, 0.0085],
    'echo beach': [-8.6500, 115.1295, 0.0042],
    'pererenan': [-8.6410, 115.1275, 0.0052],
    'sanur': [-8.6885, 115.2570, 0.0085],
    'sanur beach': [-8.6905, 115.2595, 0.0048],
    'denpasar': [-8.6705, 115.2126, 0.0120],
    'ubud': [-8.5069, 115.2625, 0.0110],
    'sayan': [-8.5045, 115.2425, 0.0050],
    'penestanan': [-8.5020, 115.2495, 0.0045],
    'nyuh kuning': [-8.5235, 115.2580, 0.0045],
    'sidemen': [-8.4810, 115.4425, 0.0095],
    'kintamani': [-8.2420, 115.3660, 0.0115],
    'munduk': [-8.2680, 115.0800, 0.0095],
    'lovina': [-8.1655, 115.0265, 0.0065],
    'amed': [-8.3525, 115.6435, 0.0058],
    'nusa lembongan': [-8.6815, 115.4470, 0.0042],
    'nusa penida': [-8.7245, 115.5240, 0.0110],
  };

  const RADIUS_STEPS_KM = [1, 2, 3, 5, 10, 15];

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function validBaliCoord(lat, lng) {
    return (
      typeof lat === 'number' &&
      typeof lng === 'number' &&
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= -9.2 &&
      lat <= -7.8 &&
      lng >= 114.2 &&
      lng <= 116.2
    );
  }

  function findAreaAnchor(item) {
    const candidates = [item.subarea, item.area, item.title]
      .filter(Boolean)
      .map((s) => String(s).toLowerCase().trim());
    for (const text of candidates) {
      if (AREA_ANCHORS[text]) return { key: text, anchor: AREA_ANCHORS[text] };
    }
    for (const text of candidates) {
      for (const [k, anchor] of Object.entries(AREA_ANCHORS)) {
        if (text.includes(k)) return { key: k, anchor };
      }
    }
    return { key: 'bukit', anchor: AREA_ANCHORS.bukit };
  }

  const coordCache = new Map();

  function resolveCoords(item) {
    if (!item || !item.id) return { lat: -8.814, lng: 115.149, exact: false, areaLabel: 'Bukit' };
    if (coordCache.has(item.id)) return coordCache.get(item.id);
    if (validBaliCoord(item.lat, item.lng)) {
      const res = {
        lat: item.lat,
        lng: item.lng,
        exact: true,
        areaLabel: item.subarea || item.area || 'Bali',
      };
      coordCache.set(item.id, res);
      return res;
    }
    const { anchor } = findAreaAnchor(item);
    const [baseLat, baseLng, spread] = anchor;
    const h1 = hashString(`${item.id}:r`);
    const h2 = hashString(`${item.id}:a`);
    const radius = Math.sqrt(((h1 % 10000) + 1) / 10001) * spread;
    const angle = ((h2 % 36000) / 36000) * Math.PI * 2;
    const lat = baseLat + Math.sin(angle) * radius * 0.85;
    const lng = baseLng + Math.cos(angle) * radius;
    const res = {
      lat,
      lng,
      exact: false,
      areaLabel: item.subarea || item.area || 'Bali',
    };
    coordCache.set(item.id, res);
    return res;
  }

  function distanceKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function esc(v = '') {
    return String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function shortPinPrice(item) {
    const p = item.price || {};
    if (p.amount) {
      if (p.period === 'year' && item.monthlyIdr) {
        const eq = Math.round(item.monthlyIdr / 1_000_000);
        return `~${eq} млн/г`;
      }
      const cur = p.currency || 'IDR';
      if (cur === 'IDR') {
        if (p.amount >= 1_000_000) {
          const mln = p.amount / 1_000_000;
          const str = mln < 10 ? mln.toFixed(1).replace(/\.0$/, '') : String(Math.round(mln));
          return `${str} млн`;
        }
        return `${Math.round(p.amount / 1000)}k`;
      }
      if (cur === 'USD') return `$${Math.round(p.amount)}`;
      return `${Math.round(p.amount)} ${cur}`;
    }
    if (item.rating) return `★ ${Number(item.rating).toFixed(1).replace(/\.0$/, '')}`;
    if (item.kind === 'guesthouse') return 'Гест';
    if (item.kind === 'hotel') return 'Отель';
    return `★ ${Math.round(item.radarScore || 0)}`;
  }

  function pinTone(item, isFav, isCompare) {
    if (isFav) return 'is-fav';
    if (isCompare) return 'is-compare';
    if (item.kind === 'guesthouse') return 'is-guest';
    if (item.kind === 'hotel' || item.stay === 'nightly') return 'is-nightly';
    return 'is-monthly';
  }

  function createMapController(hooks) {
    let map = null;
    let rootEl = null;
    let canvasEl = null;
    let previewEl = null;
    let clusterEl = null;
    let statsEl = null;
    let movePromptEl = null;
    let radiusBarEl = null;
    let pickHintEl = null;

    let markerLayer = null;
    let radiusLayer = null;
    let radiusCenterMarker = null;
    let baseLayers = {};
    let currentStyle = 'dark';

    let selectedId = null;
    let hoveredId = null;
    let clusterPopupItems = null;
    let clusterPopupLabel = '';
    let activeZoneId = 'fit';

    let filterByBounds = false;
    let activeBounds = null;
    let onlyExactGps = false;

    let radiusModePicking = false;
    let radiusFilter = null; // { lat, lng, km }

    let programmaticUntil = 0;
    let hasInitialFit = false;
    let markerEntries = [];
    let renderScheduled = false;

    function markProgrammatic(ms = 900) {
      programmaticUntil = Math.max(programmaticUntil, Date.now() + ms);
    }

    function createTileLayer(styleKey) {
      if (styleKey === 'satellite') {
        return L.layerGroup([
          L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 19,
            attribution: '&copy; Esri',
          }),
          L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 19,
            opacity: 0.72,
          }),
          L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 19,
            opacity: 0.9,
          }),
        ]);
      }
      if (styleKey === 'light') {
        return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap',
        });
      }
      return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
      });
    }

    function setMapStyle(styleKey) {
      if (!map || !['dark', 'satellite', 'light'].includes(styleKey)) return;
      if (baseLayers[currentStyle]) map.removeLayer(baseLayers[currentStyle]);
      currentStyle = styleKey;
      if (!baseLayers[styleKey]) baseLayers[styleKey] = createTileLayer(styleKey);
      baseLayers[styleKey].addTo(map);
      if (rootEl) {
        rootEl.dataset.mapTheme = styleKey;
        rootEl.querySelectorAll('button[data-map-style]').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.mapStyle === styleKey);
        });
      }
    }

    function updateControlStates() {
      if (!rootEl) return;
      const boundsBtn = rootEl.querySelector('[data-map-action="bounds"]');
      if (boundsBtn) boundsBtn.classList.toggle('active', filterByBounds);

      const exactBtn = rootEl.querySelector('[data-map-action="exact"]');
      if (exactBtn) exactBtn.classList.toggle('active', onlyExactGps);

      const radiusBtn = rootEl.querySelector('[data-map-action="radius"]');
      if (radiusBtn) radiusBtn.classList.toggle('active', radiusModePicking || !!radiusFilter);

      const favBtn = rootEl.querySelector('[data-map-action="favorites"]');
      if (favBtn) favBtn.classList.toggle('active', !!hooks.getState().onlyFavorites);

      if (canvasEl) canvasEl.classList.toggle('is-picking-radius', radiusModePicking);
      if (pickHintEl) pickHintEl.classList.toggle('hidden', !radiusModePicking);

      rootEl.querySelectorAll('[data-map-zone]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.mapZone === activeZoneId);
      });

      if (radiusBarEl) {
        if (radiusFilter) {
          radiusBarEl.classList.remove('hidden');
          radiusBarEl.querySelectorAll('[data-radius-km]').forEach((b) => {
            b.classList.toggle('active', Number(b.dataset.radiusKm) === radiusFilter.km);
          });
          const countInRadius = hooks.getFilteredListings().length;
          const cntEl = radiusBarEl.querySelector('[data-radius-count]');
          if (cntEl) cntEl.textContent = `${countInRadius} в круге`;
        } else {
          radiusBarEl.classList.add('hidden');
        }
      }
    }

    function drawRadiusOverlay() {
      if (!map || !radiusLayer) return;
      radiusLayer.clearLayers();
      radiusCenterMarker = null;
      if (!radiusFilter) return;

      const { lat, lng, km } = radiusFilter;
      L.circle([lat, lng], {
        radius: km * 1000,
        color: '#4cffd6',
        weight: 2,
        opacity: 0.85,
        fillColor: '#4cffd6',
        fillOpacity: 0.11,
        dashArray: '6 6',
        interactive: false,
      }).addTo(radiusLayer);

      const centerIcon = L.divIcon({
        className: 'bvr-radius-center-wrap',
        html: '<div class="bvr-radius-center"><span></span></div>',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      radiusCenterMarker = L.marker([lat, lng], {
        icon: centerIcon,
        draggable: true,
        zIndexOffset: 900,
      }).addTo(radiusLayer);

      radiusCenterMarker.on('dragend', () => {
        const pos = radiusCenterMarker.getLatLng();
        radiusFilter = { ...radiusFilter, lat: pos.lat, lng: pos.lng };
        drawRadiusOverlay();
        hooks.onFiltersChanged();
      });
    }

    function setRadiusPoint(lat, lng, km = 3) {
      radiusModePicking = false;
      radiusFilter = { lat, lng, km };
      activeZoneId = '';
      drawRadiusOverlay();
      if (map) {
        const bounds = L.latLng(lat, lng).toBounds(km * 2400);
        markProgrammatic(950);
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15, animate: true });
      }
      updateControlStates();
      hooks.onFiltersChanged();
      hooks.onToast(`Радар-круг ${km} км поставлен — можно таскать центр`);
    }

    function clearRadius() {
      radiusModePicking = false;
      radiusFilter = null;
      drawRadiusOverlay();
      updateControlStates();
      hooks.onFiltersChanged();
    }

    function matchesMapFilters(item) {
      const pos = resolveCoords(item);
      if (onlyExactGps && !pos.exact) return false;
      if (radiusFilter) {
        const dist = distanceKm(radiusFilter.lat, radiusFilter.lng, pos.lat, pos.lng);
        if (dist > radiusFilter.km) return false;
      }
      if (filterByBounds && activeBounds) {
        if (!activeBounds.contains([pos.lat, pos.lng])) return false;
      }
      return true;
    }

    function getDistanceFromPin(item) {
      if (!radiusFilter) return null;
      const pos = resolveCoords(item);
      return distanceKm(radiusFilter.lat, radiusFilter.lng, pos.lat, pos.lng);
    }

    function closeClusterPopover() {
      clusterPopupItems = null;
      if (clusterEl) {
        clusterEl.classList.add('hidden');
        clusterEl.innerHTML = '';
      }
    }

    function renderPreviewCard() {
      if (!previewEl) return;
      if (!selectedId) {
        previewEl.classList.add('hidden');
        previewEl.innerHTML = '';
        return;
      }
      const item = hooks.getAllListings().find((x) => x.id === selectedId);
      if (!item) {
        selectedId = null;
        previewEl.classList.add('hidden');
        return;
      }
      const pos = resolveCoords(item);
      const isFav = hooks.isFav(item.id);
      const isCmp = hooks.isCompare(item.id);
      const dist = getDistanceFromPin(item);
      const wa = hooks.contactLink(item);
      const gmapsUrl = pos.exact
        ? `https://www.google.com/maps/search/?api=1&query=${pos.lat.toFixed(6)},${pos.lng.toFixed(6)}`
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${item.title} ${hooks.displayArea(item)} Bali`)}`;
      const imgs = item.images || [];
      const idx = hooks.getState().imageIndex.get(item.id) || 0;

      previewEl.innerHTML = `
        <article class="map-preview-card" data-preview-id="${esc(item.id)}">
          <button class="map-preview-close" type="button" data-map-close-preview title="Закрыть">&times;</button>
          <div class="map-preview-media" data-open="${esc(item.id)}">
            <img src="${esc(hooks.imageSrc(hooks.imgFor(item)))}" alt="${esc(item.title)}" data-lid="${esc(item.id)}" data-idx="${idx}" referrerpolicy="no-referrer">
            <span class="map-preview-score">${Math.round(item.radarScore || 0)}</span>
            <button type="button" class="map-preview-expand" data-lightbox-open="${esc(item.id)}" title="Открыть фото на весь экран"><svg aria-hidden="true"><use href="#i-expand"/></svg></button>
            ${imgs.length > 1 ? `<div class="map-preview-nav"><button type="button" data-map-img-prev aria-label="Предыдущее фото">&#8249;</button><button type="button" data-map-img-next aria-label="Следующее фото">&#8250;</button></div>` : ''}
            <span class="map-preview-photos">${imgs.length} фото</span>
          </div>
          <div class="map-preview-body">
            <div class="map-preview-top">
              <div class="map-preview-price">
                <strong>${esc(hooks.formatPriceFull(item))}</strong>
                <small>${esc(hooks.formatMonthly(item))}</small>
              </div>
              <span class="coord-pill ${pos.exact ? 'exact' : 'approx'}" title="${pos.exact ? 'Точные GPS-координаты от источника' : 'Ориентировочная точка внутри района (источник не отдаёт точный GPS)'}">
                ${pos.exact ? '● Точный GPS' : `~ район ${esc(pos.areaLabel)}`}
              </span>
            </div>
            <h3 class="map-preview-title" data-open="${esc(item.id)}">${esc(item.title)}</h3>
            <div class="map-preview-meta">
              <span>${esc(hooks.displayArea(item))}</span>
              <span>${item.bedrooms ? `${item.bedrooms} сп.` : 'спальни —'}</span>
              ${item.bathrooms ? `<span>${item.bathrooms} ванн.</span>` : ''}
              ${dist != null ? `<span class="dist-chip">${dist < 1 ? `${Math.round(dist * 1000)} м` : `${dist.toFixed(1)} км`}</span>` : ''}
              <span class="src-chip">${esc(item.sourceName || item.source)}</span>
            </div>
            <div class="map-preview-actions">
              <button class="action-btn primary" type="button" data-open="${esc(item.id)}">Подробнее</button>
              <a class="action-btn" href="${esc(item.url)}" target="_blank" rel="noopener">Сайт</a>
              <a class="action-btn" href="${esc(gmapsUrl)}" target="_blank" rel="noopener" title="Открыть в Google Maps">GMaps</a>
              ${wa ? `<a class="round-btn" href="${esc(wa)}" target="_blank" rel="noopener" title="WhatsApp"><svg aria-hidden="true"><use href="#i-wa"/></svg></a>` : ''}
              <button class="round-btn compare ${isCmp ? 'active' : ''}" type="button" data-map-compare="${esc(item.id)}" title="Сравнить">VS</button>
              <button class="round-btn fav ${isFav ? 'active' : ''}" type="button" data-map-fav="${esc(item.id)}" title="В избранное"><svg aria-hidden="true"><use href="#i-star"/></svg></button>
              <button class="round-btn" type="button" data-map-dismiss="${esc(item.id)}" title="Скрыть вариант"><svg aria-hidden="true"><use href="#i-eye-off"/></svg></button>
            </div>
          </div>
        </article>`;
      previewEl.classList.remove('hidden');
    }

    function openClusterPopover(items, label) {
      if (!clusterEl) return;
      clusterPopupItems = items.slice(0, 60);
      if (label !== undefined) clusterPopupLabel = label;
      const sorted = [...clusterPopupItems].sort((a, b) => (b.radarScore || 0) - (a.radarScore || 0));
      clusterEl.innerHTML = `
        <div class="cluster-pop-head">
          <div>
            <strong>${esc(clusterPopupLabel || 'Объекты в этой точке')}</strong>
            <small>${items.length} вариантов${items.length > 60 ? ' (показаны топ-60)' : ''}</small>
          </div>
          <button type="button" class="cluster-pop-close" data-close-cluster>&times;</button>
        </div>
        <div class="cluster-pop-list">
          ${sorted
            .map((item) => {
              const pos = resolveCoords(item);
              const fav = hooks.isFav(item.id);
              const cmp = hooks.isCompare(item.id);
              return `
                <div class="cluster-item ${selectedId === item.id ? 'active' : ''}" data-cluster-pick="${esc(item.id)}">
                  <img src="${esc(hooks.imageSrc(hooks.imgFor(item)))}" alt="" loading="lazy" referrerpolicy="no-referrer">
                  <div class="cluster-item-info">
                    <div class="cluster-item-price">
                      <b>${esc(hooks.formatPriceFull(item))}</b>
                      <span class="coord-dot ${pos.exact ? 'exact' : 'approx'}">${pos.exact ? 'GPS' : '~район'}</span>
                    </div>
                    <div class="cluster-item-title">${esc(item.title)}</div>
                    <div class="cluster-item-meta">${esc(hooks.displayArea(item))} · ${item.bedrooms ? `${item.bedrooms} сп.` : '—'} · score ${Math.round(item.radarScore || 0)}</div>
                  </div>
                  <div class="cluster-item-btns">
                    <button class="mini-btn fav ${fav ? 'active' : ''}" type="button" data-map-fav="${esc(item.id)}" title="В избранное">★</button>
                    <button class="mini-btn compare ${cmp ? 'active' : ''}" type="button" data-map-compare="${esc(item.id)}" title="Сравнить">VS</button>
                  </div>
                </div>`;
            })
            .join('')}
        </div>`;
      clusterEl.classList.remove('hidden');
    }

    function selectListing(id, opts = {}) {
      selectedId = id;
      closeClusterPopover();
      renderPreviewCard();
      scheduleRenderMarkers();
      hooks.onSelectListing(id, opts);
    }

    function buildClusters(items) {
      if (!map) return [];
      const zoom = map.getZoom();
      const bounds = map.getBounds().pad(0.22);
      const cellSize = zoom >= 16 ? 40 : zoom >= 14 ? 54 : zoom >= 12 ? 68 : 78;
      const buckets = new Map();
      const pinnedSolo = [];

      for (const item of items) {
        const pos = resolveCoords(item);
        if (!bounds.contains([pos.lat, pos.lng])) continue;
        const pt = map.latLngToContainerPoint([pos.lat, pos.lng]);
        if (item.id === selectedId || item.id === hoveredId) {
          pinnedSolo.push({ type: 'single', item, pos, items: [item] });
          continue;
        }
        const gx = Math.floor(pt.x / cellSize);
        const gy = Math.floor(pt.y / cellSize);
        const key = `${gx}:${gy}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = { items: [], latSum: 0, lngSum: 0, exactCount: 0, minMonthly: Infinity, favCount: 0 };
          buckets.set(key, bucket);
        }
        bucket.items.push({ item, pos });
        bucket.latSum += pos.lat;
        bucket.lngSum += pos.lng;
        if (pos.exact) bucket.exactCount += 1;
        if (item.monthlyIdr && item.monthlyIdr >= 1_000_000 && item.monthlyIdr < bucket.minMonthly) bucket.minMonthly = item.monthlyIdr;
        if (hooks.isFav(item.id)) bucket.favCount += 1;
      }

      const result = [];
      for (const bucket of buckets.values()) {
        if (bucket.items.length === 1) {
          const only = bucket.items[0];
          result.push({ type: 'single', item: only.item, pos: only.pos, items: [only.item] });
        } else {
          const n = bucket.items.length;
          result.push({
            type: 'cluster',
            lat: bucket.latSum / n,
            lng: bucket.lngSum / n,
            count: n,
            exactCount: bucket.exactCount,
            favCount: bucket.favCount,
            minMonthly: Number.isFinite(bucket.minMonthly) ? bucket.minMonthly : null,
            entries: bucket.items,
            items: bucket.items.map((e) => e.item),
          });
        }
      }
      return [...result, ...pinnedSolo];
    }

    function renderMarkersNow() {
      renderScheduled = false;
      if (!map || !markerLayer) return;
      markerLayer.clearLayers();
      markerEntries = [];

      const items = hooks.getFilteredListings();
      const clusters = buildClusters(items);
      const zoom = map.getZoom();

      for (const node of clusters) {
        if (node.type === 'single') {
          const { item, pos } = node;
          const isFav = hooks.isFav(item.id);
          const isCmp = hooks.isCompare(item.id);
          const isSel = item.id === selectedId;
          const isHov = item.id === hoveredId;
          const label = shortPinPrice(item);
          const tone = pinTone(item, isFav, isCmp);
          const classes = [
            'bvr-pin',
            tone,
            pos.exact ? 'is-exact' : 'is-approx',
            isSel ? 'is-selected' : '',
            isHov ? 'is-hovered' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const icon = L.divIcon({
            className: 'bvr-pin-wrap',
            html: `<button type="button" class="${classes}" data-pin-id="${esc(item.id)}"><span class="bvr-pin-dot"></span><span class="bvr-pin-label">${esc(label)}</span></button>`,
            iconSize: [0, 0],
            iconAnchor: [0, 0],
          });

          const marker = L.marker([pos.lat, pos.lng], {
            icon,
            zIndexOffset: isSel ? 800 : isHov ? 700 : isFav ? 500 : pos.exact ? 250 : 100,
          });

          marker.bindTooltip(
            `<div class="bvr-tip"><strong>${esc(hooks.formatPriceFull(item))}</strong><span>${esc(item.title.slice(0, 56))}</span><small>${esc(hooks.displayArea(item))} · ${pos.exact ? 'Точный GPS' : '~ ориентир района'}</small></div>`,
            { direction: 'top', offset: [0, -14], opacity: 0.98, className: 'bvr-leaflet-tip' }
          );

          marker.on('click', (ev) => {
            L.DomEvent.stopPropagation(ev);
            marker.closeTooltip();
            if (radiusModePicking) {
              setRadiusPoint(pos.lat, pos.lng, radiusFilter?.km || 3);
              return;
            }
            selectListing(item.id, { scrollCard: true });
          });

          marker.addTo(markerLayer);
          markerEntries.push({ marker, ids: new Set([item.id]) });
        } else {
          const sizeClass = node.count >= 100 ? 'xl' : node.count >= 30 ? 'lg' : node.count >= 10 ? 'md' : 'sm';
          const priceHint = node.minMonthly ? `от ${Math.round(node.minMonthly / 1e6)}м` : '';
          const hasHover = hoveredId && node.items.some((x) => x.id === hoveredId);
          const classes = [
            'bvr-cluster',
            `sz-${sizeClass}`,
            node.exactCount > 0 ? 'has-exact' : 'approx-only',
            node.favCount > 0 ? 'has-fav' : '',
            hasHover ? 'is-hovered' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const icon = L.divIcon({
            className: 'bvr-cluster-wrap',
            html: `<button type="button" class="${classes}"><strong>${node.count}</strong>${priceHint ? `<small>${esc(priceHint)}</small>` : ''}</button>`,
            iconSize: [0, 0],
            iconAnchor: [0, 0],
          });

          const marker = L.marker([node.lat, node.lng], {
            icon,
            zIndexOffset: hasHover ? 650 : 200,
          });

          const areas = [...new Set(node.items.map((x) => hooks.displayArea(x)))].slice(0, 3).join(', ');
          marker.bindTooltip(
            `<div class="bvr-tip"><strong>${node.count} объектов</strong><span>${esc(areas)}</span><small>${node.exactCount ? `${node.exactCount} точный GPS · ` : ''}клик — приблизить или выбрать</small></div>`,
            { direction: 'top', offset: [0, -18], opacity: 0.98, className: 'bvr-leaflet-tip' }
          );

          marker.on('click', (ev) => {
            L.DomEvent.stopPropagation(ev);
            if (radiusModePicking) {
              setRadiusPoint(node.lat, node.lng, radiusFilter?.km || 3);
              return;
            }
            const lats = node.entries.map((e) => e.pos.lat);
            const lngs = node.entries.map((e) => e.pos.lng);
            const latSpan = Math.max(...lats) - Math.min(...lats);
            const lngSpan = Math.max(...lngs) - Math.min(...lngs);
            if (zoom >= 15 || (latSpan < 0.0012 && lngSpan < 0.0012)) {
              openClusterPopover(node.items, areas || 'Точка на карте');
            } else {
              const clusterBounds = L.latLngBounds(node.entries.map((e) => [e.pos.lat, e.pos.lng]));
              markProgrammatic(950);
              map.fitBounds(clusterBounds, { padding: [55, 55], maxZoom: Math.min(16, zoom + 3), animate: true });
            }
          });

          marker.addTo(markerLayer);
          markerEntries.push({ marker, ids: new Set(node.items.map((x) => x.id)) });
        }
      }

      // Update map live stats
      const exactTotal = items.filter((x) => resolveCoords(x).exact).length;
      if (statsEl) {
        statsEl.innerHTML = `<span>На карте: <b>${items.length}</b></span><span class="sep">·</span><span class="exact-stat">GPS: <b>${exactTotal}</b></span>`;
      }
      const exactBtn = rootEl?.querySelector('[data-map-action="exact"] b');
      if (exactBtn) exactBtn.textContent = String(exactTotal);
      updateControlStates();
    }

    function scheduleRenderMarkers() {
      if (renderScheduled) return;
      renderScheduled = true;
      requestAnimationFrame(renderMarkersNow);
    }

    function fitFiltered(animate = true) {
      if (!map) return;
      const items = hooks.getFilteredListings();
      if (!items.length) return;
      const pts = items.map((x) => {
        const p = resolveCoords(x);
        return [p.lat, p.lng];
      });
      const b = L.latLngBounds(pts);
      markProgrammatic(950);
      map.fitBounds(b, { padding: [38, 38], maxZoom: 14, animate });
    }

    function jumpToZone(zoneId) {
      if (!map) return;
      const zone = BALI_ZONES.find((z) => z.id === zoneId);
      if (!zone) return;
      activeZoneId = zoneId;
      if (zone.fit) {
        if (filterByBounds) {
          filterByBounds = false;
          activeBounds = null;
          hooks.onFiltersChanged();
        }
        fitFiltered(true);
      } else if (zone.bounds) {
        markProgrammatic(950);
        map.fitBounds(zone.bounds, { padding: [24, 24], animate: true });
        if (filterByBounds) {
          setTimeout(() => {
            activeBounds = map.getBounds();
            hooks.onFiltersChanged();
          }, 320);
        }
      }
      if (movePromptEl) movePromptEl.classList.add('hidden');
      updateControlStates();
    }

    function focusListing(id, { openPreview = true } = {}) {
      const item = hooks.getAllListings().find((x) => x.id === id);
      if (!item || !map) return;
      const pos = resolveCoords(item);
      selectedId = id;
      closeClusterPopover();
      if (openPreview) renderPreviewCard();
      markProgrammatic(1100);
      map.flyTo([pos.lat, pos.lng], Math.max(map.getZoom(), pos.exact ? 15 : 14), { duration: 0.55 });
      setTimeout(() => scheduleRenderMarkers(), 180);
      hooks.onSelectListing(id, { scrollCard: false });
    }

    function highlightCard(id) {
      if (hoveredId === id) return;
      hoveredId = id || null;
      scheduleRenderMarkers();
    }

    function resetMapFilters(silent = false) {
      filterByBounds = false;
      activeBounds = null;
      onlyExactGps = false;
      radiusModePicking = false;
      radiusFilter = null;
      selectedId = null;
      activeZoneId = 'fit';
      closeClusterPopover();
      drawRadiusOverlay();
      if (previewEl) {
        previewEl.classList.add('hidden');
        previewEl.innerHTML = '';
      }
      if (movePromptEl) movePromptEl.classList.add('hidden');
      updateControlStates();
      if (!silent) hooks.onFiltersChanged();
    }

    function getActiveFilterSummary() {
      const pills = [];
      if (onlyExactGps) pills.push({ key: 'exact', label: 'Только точный GPS' });
      if (filterByBounds) pills.push({ key: 'bounds', label: 'В видимой зоне карты' });
      if (radiusFilter) pills.push({ key: 'radius', label: `Радиус ${radiusFilter.km} км от точки` });
      return pills;
    }

    function clearSingleMapFilter(key) {
      if (key === 'exact') onlyExactGps = false;
      if (key === 'bounds') {
        filterByBounds = false;
        activeBounds = null;
      }
      if (key === 'radius') {
        radiusFilter = null;
        radiusModePicking = false;
        drawRadiusOverlay();
      }
      updateControlStates();
      hooks.onFiltersChanged();
    }

    function handleEscape() {
      if (radiusModePicking) {
        radiusModePicking = false;
        updateControlStates();
        return true;
      }
      if (clusterPopupItems) {
        closeClusterPopover();
        return true;
      }
      if (selectedId) {
        selectedId = null;
        renderPreviewCard();
        scheduleRenderMarkers();
        hooks.onSelectListing(null, { scrollCard: false });
        return true;
      }
      return false;
    }

    function init(containerEl) {
      if (!containerEl || typeof L === 'undefined') return;
      rootEl = containerEl;
      rootEl.dataset.mapTheme = 'dark';
      rootEl.innerHTML = `
        <div class="map-toolbar">
          <div class="map-zones" role="group" aria-label="Быстрые зоны Бали">
            ${BALI_ZONES.map((z) => `<button type="button" class="map-zone-btn ${z.id === 'fit' ? 'active' : ''}" data-map-zone="${z.id}">${esc(z.label)}</button>`).join('')}
          </div>
          <div class="map-style-switch" role="group" aria-label="Стиль карты">
            <button type="button" class="active" data-map-style="dark">Тёмная</button>
            <button type="button" data-map-style="satellite">Спутник</button>
            <button type="button" data-map-style="light">Светлая</button>
          </div>
        </div>
        <div class="map-viewport">
          <div class="map-canvas" id="leafletMap"></div>
          <div class="map-controls-bar">
            <button type="button" class="map-pill" data-map-action="bounds" title="Фильтровать список по текущей области карты">
              <span class="dot"></span><span>В зоне карты</span>
            </button>
            <button type="button" class="map-pill" data-map-action="radius" title="Поставить точку на карте и искать в радиусе">
              <span class="ring-ico">◎</span><span>Радиус</span>
            </button>
            <button type="button" class="map-pill" data-map-action="exact" title="Показать только объекты с точными GPS-координатами">
              <span class="gps-dot">●</span><span>Точный GPS</span><b>0</b>
            </button>
            <button type="button" class="map-pill" data-map-action="favorites" title="Показать только избранное на карте">
              <span class="star-ico">★</span><span>Избранное</span>
            </button>
          </div>
          <button type="button" class="map-move-prompt hidden" data-map-apply-bounds>Искать в этой области</button>
          <div class="map-pick-hint hidden">Кликни в любую точку на карте, чтобы поставить радар-круг (Esc — отмена)</div>
          <div class="map-radius-bar hidden">
            <span class="radius-title">Радар-круг:</span>
            <div class="radius-steps">
              ${RADIUS_STEPS_KM.map((km) => `<button type="button" data-radius-km="${km}">${km} км</button>`).join('')}
            </div>
            <span class="radius-count" data-radius-count></span>
            <button type="button" class="radius-clear" data-radius-clear title="Сбросить круг">&times;</button>
          </div>
          <div class="map-legend-strip">
            <div class="map-stats" id="mapStats"></div>
            <div class="map-legend-keys">
              <span><i class="lg-exact"></i> точный GPS</span>
              <span><i class="lg-approx"></i> ~ район</span>
              <span><i class="lg-fav"></i> избранное</span>
            </div>
          </div>
          <div class="map-cluster-popover hidden" id="mapClusterPopover"></div>
          <div class="map-preview-dock hidden" id="mapPreviewDock"></div>
        </div>`;

      canvasEl = rootEl.querySelector('#leafletMap');
      previewEl = rootEl.querySelector('#mapPreviewDock');
      clusterEl = rootEl.querySelector('#mapClusterPopover');
      statsEl = rootEl.querySelector('#mapStats');
      movePromptEl = rootEl.querySelector('[data-map-apply-bounds]');
      radiusBarEl = rootEl.querySelector('.map-radius-bar');
      pickHintEl = rootEl.querySelector('.map-pick-hint');

      map = L.map(canvasEl, {
        center: [-8.808, 115.145],
        zoom: 12,
        zoomControl: false,
        preferCanvas: true,
        minZoom: 9,
        maxZoom: 18,
      });

      L.control.zoom({ position: 'bottomright' }).addTo(map);
      baseLayers.dark = createTileLayer('dark').addTo(map);
      radiusLayer = L.layerGroup().addTo(map);
      markerLayer = L.layerGroup().addTo(map);

      map.on('moveend zoomend', () => {
        if (Date.now() < programmaticUntil) {
          scheduleRenderMarkers();
          return;
        }
        activeZoneId = '';
        if (filterByBounds) {
          activeBounds = map.getBounds();
          hooks.onFiltersChanged();
        } else {
          if (movePromptEl) movePromptEl.classList.remove('hidden');
          scheduleRenderMarkers();
        }
        updateControlStates();
      });

      map.on('click', (ev) => {
        if (radiusModePicking) {
          setRadiusPoint(ev.latlng.lat, ev.latlng.lng, radiusFilter?.km || 3);
          return;
        }
        if (clusterPopupItems) closeClusterPopover();
      });

      // Delegated UI events inside map stage
      rootEl.addEventListener('click', (e) => {
        const zoneBtn = e.target.closest('[data-map-zone]');
        if (zoneBtn) {
          jumpToZone(zoneBtn.dataset.mapZone);
          return;
        }
        const styleBtn = e.target.closest('button[data-map-style]');
        if (styleBtn) {
          setMapStyle(styleBtn.dataset.mapStyle);
          return;
        }
        const actBtn = e.target.closest('[data-map-action]');
        if (actBtn) {
          const act = actBtn.dataset.mapAction;
          if (act === 'bounds') {
            filterByBounds = !filterByBounds;
            activeBounds = filterByBounds ? map.getBounds() : null;
            if (movePromptEl) movePromptEl.classList.add('hidden');
            updateControlStates();
            hooks.onFiltersChanged();
          } else if (act === 'exact') {
            onlyExactGps = !onlyExactGps;
            updateControlStates();
            hooks.onFiltersChanged();
            if (onlyExactGps) setTimeout(() => fitFiltered(true), 60);
          } else if (act === 'radius') {
            if (radiusFilter && !radiusModePicking) {
              clearRadius();
            } else {
              radiusModePicking = !radiusModePicking;
              updateControlStates();
            }
          } else if (act === 'favorites') {
            hooks.onToggleFavoritesOnly();
          }
          return;
        }
        if (e.target.closest('[data-map-apply-bounds]')) {
          filterByBounds = true;
          activeBounds = map.getBounds();
          if (movePromptEl) movePromptEl.classList.add('hidden');
          updateControlStates();
          hooks.onFiltersChanged();
          return;
        }
        const kmBtn = e.target.closest('[data-radius-km]');
        if (kmBtn && radiusFilter) {
          radiusFilter = { ...radiusFilter, km: Number(kmBtn.dataset.radiusKm) };
          drawRadiusOverlay();
          const bounds = L.latLng(radiusFilter.lat, radiusFilter.lng).toBounds(radiusFilter.km * 2400);
          markProgrammatic(950);
          map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15, animate: true });
          updateControlStates();
          hooks.onFiltersChanged();
          return;
        }
        if (e.target.closest('[data-radius-clear]')) {
          clearRadius();
          return;
        }
        if (e.target.closest('[data-map-close-preview]')) {
          selectedId = null;
          renderPreviewCard();
          scheduleRenderMarkers();
          hooks.onSelectListing(null, { scrollCard: false });
          return;
        }
        if (e.target.closest('[data-close-cluster]')) {
          closeClusterPopover();
          return;
        }
        const mapFav = e.target.closest('[data-map-fav]');
        if (mapFav) {
          e.stopPropagation();
          hooks.onToggleFav(mapFav.dataset.mapFav);
          renderPreviewCard();
          if (clusterPopupItems) openClusterPopover(clusterPopupItems);
          scheduleRenderMarkers();
          return;
        }
        const mapCmp = e.target.closest('[data-map-compare]');
        if (mapCmp) {
          e.stopPropagation();
          hooks.onToggleCompare(mapCmp.dataset.mapCompare);
          renderPreviewCard();
          if (clusterPopupItems) openClusterPopover(clusterPopupItems);
          scheduleRenderMarkers();
          return;
        }
        const mapDis = e.target.closest('[data-map-dismiss]');
        if (mapDis) {
          e.stopPropagation();
          const id = mapDis.dataset.mapDismiss;
          selectedId = null;
          renderPreviewCard();
          hooks.onDismiss(id);
          return;
        }
        const prevImg = e.target.closest('[data-map-img-prev]');
        const nextImg = e.target.closest('[data-map-img-next]');
        if ((prevImg || nextImg) && selectedId) {
          e.stopPropagation();
          const item = hooks.getAllListings().find((x) => x.id === selectedId);
          if (item && item.images?.length > 1) {
            const len = item.images.length;
            const cur = hooks.getState().imageIndex.get(item.id) || 0;
            hooks.getState().imageIndex.set(item.id, (cur + (nextImg ? 1 : -1) + len) % len);
            renderPreviewCard();
          }
          return;
        }
        const pickRow = e.target.closest('[data-cluster-pick]');
        if (pickRow) {
          selectListing(pickRow.dataset.clusterPick, { scrollCard: true });
          return;
        }
      });
    }

    function render() {
      if (!map) return;
      if (!hasInitialFit && hooks.getFilteredListings().length) {
        hasInitialFit = true;
        // Start focused nicely on Bukit where most exact villas live, or fit filtered if outside Bukit
        const items = hooks.getFilteredListings();
        const exactCount = items.filter((x) => resolveCoords(x).exact).length;
        if (exactCount > 10 && !hooks.getState().areas.size && hooks.getState().kind !== 'guesthouse') {
          markProgrammatic(500);
          map.fitBounds(BALI_ZONES.find((z) => z.id === 'bukit').bounds, { padding: [20, 20], animate: false });
          activeZoneId = 'bukit';
        } else {
          fitFiltered(false);
        }
      }
      if (selectedId && !hooks.getFilteredListings().some((x) => x.id === selectedId)) {
        // Keep preview open only if item still exists in all listings; otherwise close
        if (!hooks.getAllListings().some((x) => x.id === selectedId)) selectedId = null;
      }
      renderPreviewCard();
      scheduleRenderMarkers();
    }

    function invalidate() {
      if (!map) return;
      requestAnimationFrame(() => {
        map.invalidateSize({ animate: false });
        scheduleRenderMarkers();
      });
    }

    return {
      init,
      render,
      invalidate,
      focusListing,
      highlightCard,
      fitFiltered,
      jumpToZone,
      setMapStyle,
      matchesMapFilters,
      getDistanceFromPin,
      resetMapFilters,
      getActiveFilterSummary,
      clearSingleMapFilter,
      handleEscape,
      isRadiusActive: () => !!radiusFilter,
      getSelectedId: () => selectedId,
    };
  }

  window.BaliRadarMap = {
    resolveCoords,
    distanceKm,
    createMapController,
  };
})();

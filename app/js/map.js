// Interaktiivinen Leaflet-kartta ravintoloiden näyttämiseen

import {DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM} from './config.js';
import {t} from './i18n.js';
import {cleanText, formatDistance} from './utils.js';

let mapInstance = null;
let markersLayer = null;
let userMarker = null;

// Palauttaa sivulle ladatun Leaflet-kirjaston
function getLeaflet() {
  return window.L || null;
}

// Luo tyylitellyn karttamerkin ilman ulkoisia PNG-tiedostoja
function createMarkerIcon(variant) {
  const L = getLeaflet();
  let className = 'map-marker';
  let size = 16;

  if (variant === 'nearest') {
    className += ' map-marker--nearest';
    size = 22;
  } else if (variant === 'favorite') {
    className += ' map-marker--favorite';
    size = 20;
  } else if (variant === 'user') {
    className = 'map-marker--user';
    size = 16;
  }

  return L.divIcon({
    className: '',
    html: `<div class="${className}"></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

// Rakentaa karttamerkin ponnahdusikkunan sisällön turvallisesti DOM-elementein
function createPopupContent(restaurant, lang, onOpenMenu) {
  const wrapper = document.createElement('div');
  wrapper.className = 'map-popup';

  const title = document.createElement('h3');
  title.className = 'map-popup__title';
  title.textContent = cleanText(restaurant.name);

  const meta = document.createElement('p');
  meta.className = 'map-popup__meta';
  const addressParts = [
    cleanText(restaurant.address),
    cleanText(restaurant.city),
  ].filter(Boolean);
  let metaText = `${addressParts.join(', ')} (${cleanText(restaurant.company)})`;

  if (typeof restaurant.distanceKm === 'number') {
    metaText += ` - ${formatDistance(restaurant.distanceKm, lang)}`;
  }
  meta.textContent = metaText;

  const actions = document.createElement('div');
  actions.className = 'map-popup__actions';

  const todayBtn = document.createElement('button');
  todayBtn.type = 'button';
  todayBtn.className = 'map-popup__btn map-popup__btn--primary';
  todayBtn.textContent = t(lang, 'todayBtn');
  todayBtn.addEventListener('click', () => {
    onOpenMenu(restaurant._id, 'today');
  });

  const weekBtn = document.createElement('button');
  weekBtn.type = 'button';
  weekBtn.className = 'map-popup__btn';
  weekBtn.textContent = t(lang, 'weekBtn');
  weekBtn.addEventListener('click', () => {
    onOpenMenu(restaurant._id, 'week');
  });

  actions.append(todayBtn, weekBtn);
  wrapper.append(title, meta, actions);
  return wrapper;
}

// Alustaa kartan annettuun HTML-elementtiin
export function initMap(containerId) {
  const L = getLeaflet();
  if (!L) {
    return null;
  }

  if (mapInstance) {
    return mapInstance;
  }

  mapInstance = L.map(containerId).setView(DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  }).addTo(mapInstance);

  markersLayer = L.layerGroup().addTo(mapInstance);
  return mapInstance;
}

// Päivittää kartan merkit vastaamaan nykyisiä suodatettuja ravintoloita
export function updateMapMarkers({
  restaurants,
  nearestId,
  favoriteId,
  userCoords,
  lang,
  onOpenMenu,
}) {
  const L = getLeaflet();
  if (!L || !mapInstance || !markersLayer) {
    return;
  }

  markersLayer.clearLayers();

  if (userMarker) {
    mapInstance.removeLayer(userMarker);
    userMarker = null;
  }

  const boundsPoints = [];

  if (userCoords) {
    const userPoint = [userCoords.lat, userCoords.lon];
    userMarker = L.marker(userPoint, {
      icon: createMarkerIcon('user'),
      zIndexOffset: 500,
    })
      .bindPopup(t(lang, 'userLocationPopup'))
      .addTo(mapInstance);
    boundsPoints.push(userPoint);
  }

  restaurants.forEach((restaurant) => {
    const coords = restaurant.location && restaurant.location.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) {
      return;
    }

    // API palauttaa koordinaatit GeoJSON-muodossa [pituuspiiri, leveyspiiri]
    const [lon, lat] = coords;
    if (typeof lat !== 'number' || typeof lon !== 'number') {
      return;
    }

    let variant = 'default';
    let zIndexOffset = 0;

    if (restaurant._id === favoriteId) {
      variant = 'favorite';
      zIndexOffset = 300;
    }
    if (restaurant._id === nearestId) {
      variant = 'nearest';
      zIndexOffset = 400;
    }

    const marker = L.marker([lat, lon], {
      icon: createMarkerIcon(variant),
      zIndexOffset,
    });

    marker.bindPopup(() => createPopupContent(restaurant, lang, onOpenMenu));
    marker.addTo(markersLayer);
    boundsPoints.push([lat, lon]);
  });

  // Keskitetään kartta sopivasti näkyviin pisteisiin
  if (userCoords && nearestId) {
    const nearest = restaurants.find((item) => item._id === nearestId);
    if (nearest && nearest.location && nearest.location.coordinates) {
      const [nLon, nLat] = nearest.location.coordinates;
      const focusBounds = L.latLngBounds(
        [userCoords.lat, userCoords.lon],
        [nLat, nLon]
      );
      mapInstance.fitBounds(focusBounds, {padding: [50, 50], maxZoom: 15});
      return;
    }
  }

  if (boundsPoints.length === 1) {
    mapInstance.setView(boundsPoints[0], 14);
  } else if (boundsPoints.length > 1) {
    mapInstance.fitBounds(boundsPoints, {padding: [30, 30], maxZoom: 14});
  }
}

// Päivittää kartan koon kun kartta näytetään uudelleen piilotuksen jälkeen
export function refreshMapSize() {
  if (mapInstance) {
    setTimeout(() => {
      mapInstance.invalidateSize();
    }, 50);
  }
}

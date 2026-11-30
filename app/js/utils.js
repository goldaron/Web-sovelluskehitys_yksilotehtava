// Apufunktiot etäisyyksien laskemiseen sekä API-datan siistimiseen

import {UPLOADS_BASE_URL} from './config.js';

// Muuntaa asteet radiaaneiksi etäisyyslaskentaa varten
function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

// Laskee kahden koordinaattipisteen etäisyyden kilometreinä (Haversine-kaava)
export function calculateDistanceKm(lat1, lon1, lat2, lon2) {
  const earthRadiusKm = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

// Muotoilee etäisyyden helppolukuiseksi tekstiksi (esim. 350 m tai 1,4 km)
export function formatDistance(distanceKm, lang = 'fi') {
  if (typeof distanceKm !== 'number' || Number.isNaN(distanceKm)) {
    return '';
  }

  if (distanceKm < 1) {
    const meters = Math.round(distanceKm * 1000);
    return `${meters} m`;
  }

  const formatted = distanceKm.toFixed(1);
  return lang === 'fi'
    ? `${formatted.replace('.', ',')} km`
    : `${formatted} km`;
}

// Muuntaa ruokalajin ruokavaliotiedot yhtenäiseksi taulukoksi.
// Sodexo palauttaa merkkijonon ("G, L") ja Compass Group taulukon (["G", "L"]).
export function normalizeDiets(diets) {
  if (!diets) {
    return [];
  }

  const list = Array.isArray(diets) ? diets : String(diets).split(',');

  return list
    .map((item) => String(item).trim())
    .filter((item) => item.length > 0 && item !== '*');
}

// Palauttaa ruokavalion data-diet attribuutin arvon tyylitystä ja ikonia varten
export function getDietHighlightKey(diet) {
  const upper = diet.toUpperCase();
  if (upper === 'G') {
    return 'G';
  }
  if (upper === 'L') {
    return 'L';
  }
  if (upper === 'VEG' || upper === 'VEGAANI') {
    return 'VEG';
  }
  return '';
}

// Erottelee hintatekstistä ensimmäisen hinnan (opiskelijahinta) ja loppuosan
export function parsePrice(priceText) {
  const cleaned = String(priceText || '').trim();
  if (!cleaned) {
    return {primary: '', rest: ''};
  }

  const parts = cleaned
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length <= 1) {
    return {primary: cleaned, rest: ''};
  }

  return {
    primary: parts[0],
    rest: `/ ${parts.slice(1).join(' / ')}`,
  };
}

// Siistii tekstikentästä ylimääräiset rivinvaihdot ja välilyönnit
export function cleanText(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Muodostaa käyttäjän profiilikuvan täyden osoitteen
export function getAvatarUrl(avatarFilename) {
  if (!avatarFilename) {
    return '';
  }
  if (avatarFilename.startsWith('http')) {
    return avatarFilename;
  }
  return `${UPLOADS_BASE_URL}/${avatarFilename}`;
}

// Poimii viikonpäivän lyhenteen (esim. Ma, Ti) päivämäärätekstistä
export function getShortDayLabel(dateText) {
  const cleaned = cleanText(dateText);
  if (!cleaned) {
    return '-';
  }
  const firstWord = cleaned.split(' ')[0];
  return firstWord.slice(0, 2).charAt(0).toUpperCase() + firstWord.slice(1, 2);
}

// Tarkistaa vastaako viikkolistan päiväteksti kuluvaa päivää
export function isTodayDateText(dateText) {
  const cleaned = cleanText(dateText).toLowerCase();
  if (!cleaned) {
    return false;
  }

  const now = new Date();
  const dayNumber = now.getDate();
  const weekdaysFi = [
    'sunnuntai',
    'maanantai',
    'tiistai',
    'keskiviikko',
    'torstai',
    'perjantai',
    'lauantai',
  ];
  const weekdaysEn = [
    'sunday',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
  ];

  const todayFi = weekdaysFi[now.getDay()];
  const todayEn = weekdaysEn[now.getDay()];

  return (
    cleaned.includes(todayFi) ||
    cleaned.includes(todayEn) ||
    cleaned.includes(` ${dayNumber}.`)
  );
}

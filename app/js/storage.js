// Selaimen localStorage-tallennuksen apufunktiot

const STORAGE_KEYS = {
  token: 'opiskelijaravintolat_token',
  theme: 'opiskelijaravintolat_theme',
  lang: 'opiskelijaravintolat_lang',
  localFavorite: 'opiskelijaravintolat_favorite',
};

// Lukee tallennetun JWT-tunnuksen
export function getToken() {
  return localStorage.getItem(STORAGE_KEYS.token);
}

// Tallentaa tai poistaa JWT-tunnuksen
export function saveToken(token) {
  if (token) {
    localStorage.setItem(STORAGE_KEYS.token, token);
  } else {
    localStorage.removeItem(STORAGE_KEYS.token);
  }
}

// Lukee tallennetun teeman ('light', 'dark' tai null)
export function getSavedTheme() {
  return localStorage.getItem(STORAGE_KEYS.theme);
}

// Tallentaa valitun teeman
export function saveTheme(theme) {
  localStorage.setItem(STORAGE_KEYS.theme, theme);
}

// Lukee tallennetun kielen (oletuksena suomi)
export function getSavedLang() {
  const saved = localStorage.getItem(STORAGE_KEYS.lang);
  return saved === 'en' ? 'en' : 'fi';
}

// Tallentaa valitun kielen
export function saveLang(lang) {
  localStorage.setItem(STORAGE_KEYS.lang, lang);
}

// Lukee kirjautumattoman käyttäjän paikallisen suosikkiravintolan tunnisteen
export function getLocalFavorite() {
  return localStorage.getItem(STORAGE_KEYS.localFavorite) || '';
}

// Tallentaa tai poistaa paikallisen suosikkiravintolan tunnisteen
export function saveLocalFavorite(restaurantId) {
  if (restaurantId) {
    localStorage.setItem(STORAGE_KEYS.localFavorite, restaurantId);
  } else {
    localStorage.removeItem(STORAGE_KEYS.localFavorite);
  }
}

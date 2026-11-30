// Sovelluksen päämoduuli: tilanhallinta, tapahtumankuuntelijat ja alustus

import {
  checkUsernameAvailable,
  deleteUser,
  fetchCurrentUser,
  fetchDailyMenu,
  fetchRestaurants,
  fetchWeeklyMenu,
  loginUser,
  registerUser,
  updateUser,
  uploadAvatar,
} from './api.js';
import {EMPTY_OBJECT_ID} from './config.js';
import {t} from './i18n.js';
import {initMap, refreshMapSize, updateMapMarkers} from './map.js';
import {
  getLocalFavorite,
  getSavedLang,
  getSavedTheme,
  getToken,
  saveLang,
  saveLocalFavorite,
  saveTheme,
  saveToken,
} from './storage.js';
import {
  applyTranslations,
  clearFormFeedback,
  createEmptyState,
  createLoadingElement,
  fillProfileForm,
  populateFilterOptions,
  renderAuthHeader,
  renderDailyMenuPanel,
  renderInlineWeekContent,
  renderRestaurants,
  renderWeeklyMenuPanel,
  showFormFeedback,
  showToast,
} from './ui.js';
import {calculateDistanceKm, cleanText} from './utils.js';

// Sovelluksen yhteinen tila
const state = {
  restaurants: [],
  user: null,
  token: getToken(),
  lang: getSavedLang(),
  mapVisible: true,
  userCoords: null,
  activeMenuRestaurantId: null,
  activeMenuTab: 'today',
  menuCache: new Map(),
  filters: {
    search: '',
    city: '',
    company: '',
    favOnly: false,
  },
};

// Palauttaa aktiivisen suosikkiravintolan tunnisteen (käyttäjältä tai selaimesta)
function getActiveFavoriteId() {
  if (state.user) {
    const fav = state.user.favouriteRestaurant;
    return fav && fav !== EMPTY_OBJECT_ID ? fav : '';
  }
  return getLocalFavorite();
}

// Alustaa teeman tallennetun asetuksen mukaan
function initTheme() {
  const saved = getSavedTheme();
  if (saved === 'dark' || saved === 'light') {
    document.documentElement.dataset.theme = saved;
  }
}

// Vaihtaa vaalean ja tumman teeman välillä
function toggleTheme() {
  const html = document.documentElement;
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const currentTheme =
    html.dataset.theme || (prefersDark ? 'dark' : 'light');
  const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';

  html.dataset.theme = nextTheme;
  saveTheme(nextTheme);
}

// Laskee etäisyyden jokaiseen ravintolaan, kun käyttäjän sijainti on tiedossa
function updateRestaurantDistances() {
  if (!state.userCoords) {
    return;
  }

  state.restaurants.forEach((restaurant) => {
    const coords = restaurant.location && restaurant.location.coordinates;
    if (Array.isArray(coords) && coords.length >= 2) {
      const [lon, lat] = coords;
      restaurant.distanceKm = calculateDistanceKm(
        state.userCoords.lat,
        state.userCoords.lon,
        lat,
        lon
      );
    }
  });
}

// Palauttaa suodatetut ja lajitellut ravintolat nykyisten hakuehtojen mukaan
function getFilteredRestaurants() {
  const query = state.filters.search.trim().toLowerCase();
  const favoriteId = getActiveFavoriteId();

  const filtered = state.restaurants.filter((restaurant) => {
    if (state.filters.city && cleanText(restaurant.city) !== state.filters.city) {
      return false;
    }

    if (
      state.filters.company &&
      cleanText(restaurant.company) !== state.filters.company
    ) {
      return false;
    }

    if (state.filters.favOnly && restaurant._id !== favoriteId) {
      return false;
    }

    if (query) {
      const haystack = [
        restaurant.name,
        restaurant.address,
        restaurant.city,
        restaurant.postalCode,
        restaurant.company,
      ]
        .map(cleanText)
        .join(' ')
        .toLowerCase();

      if (!haystack.includes(query)) {
        return false;
      }
    }

    return true;
  });

  // Lajitellaan etäisyyden mukaan jos sijainti on haettu, muuten aakkosjärjestykseen
  if (state.userCoords) {
    filtered.sort((a, b) => {
      const distA = typeof a.distanceKm === 'number' ? a.distanceKm : Infinity;
      const distB = typeof b.distanceKm === 'number' ? b.distanceKm : Infinity;
      return distA - distB;
    });
  } else {
    filtered.sort((a, b) =>
      cleanText(a.name).localeCompare(cleanText(b.name), 'fi')
    );
  }

  return filtered;
}

// Etsii suodatetuista ravintoloista lähimmän ravintolan tunnisteen
function getNearestRestaurantId(restaurants) {
  if (!state.userCoords || restaurants.length === 0) {
    return '';
  }

  let nearest = null;
  restaurants.forEach((restaurant) => {
    if (typeof restaurant.distanceKm !== 'number') {
      return;
    }
    if (!nearest || restaurant.distanceKm < nearest.distanceKm) {
      nearest = restaurant;
    }
  });

  return nearest ? nearest._id : '';
}

// Päivittää sekä ravintolalistan että kartan näkymän
function renderAppView() {
  const container = document.getElementById('restaurants-container');
  if (!container) {
    return;
  }

  const filtered = getFilteredRestaurants();
  const nearestId = getNearestRestaurantId(filtered);
  const favoriteId = getActiveFavoriteId();

  renderRestaurants({
    container,
    restaurants: filtered,
    totalCount: state.restaurants.length,
    nearestId,
    favoriteId,
    hasLocation: Boolean(state.userCoords),
    lang: state.lang,
    onOpenMenu: openMenuDialog,
    onToggleFavorite: handleToggleFavorite,
    onToggleInlineWeek: handleInlineWeekOpen,
  });

  updateMapMarkers({
    restaurants: filtered,
    nearestId,
    favoriteId,
    userCoords: state.userCoords,
    lang: state.lang,
    onOpenMenu: openMenuDialog,
  });
}

// Hakee päivän tai viikon ruokalistan välimuistista tai API:sta
async function getMenuData(type, restaurantId) {
  const cacheKey = `${type}_${restaurantId}_${state.lang}`;
  if (state.menuCache.has(cacheKey)) {
    return state.menuCache.get(cacheKey);
  }

  const data =
    type === 'today'
      ? await fetchDailyMenu(restaurantId, state.lang)
      : await fetchWeeklyMenu(restaurantId, state.lang);

  state.menuCache.set(cacheKey, data);
  return data;
}

// Lataa kortin sisäisen viikkopikanäkymän kun haitari avataan
async function handleInlineWeekOpen(restaurantId, container) {
  const cacheKey = `week_${restaurantId}_${state.lang}`;
  if (container.dataset.loadedKey === cacheKey) {
    return;
  }

  container.replaceChildren();
  const loading = document.createElement('p');
  loading.textContent = t(state.lang, 'loadingMenu');
  container.appendChild(loading);

  try {
    const data = await getMenuData('week', restaurantId);
    renderInlineWeekContent(container, data.days, state.lang);
    container.dataset.loadedKey = cacheKey;
  } catch {
    container.replaceChildren();
    const errorMsg = document.createElement('p');
    errorMsg.textContent = t(state.lang, 'menuLoadError');
    container.appendChild(errorMsg);
  }
}

// Vaihtaa ruokalistamodaalin aktiivista välilehteä ja lataa sen sisällön
async function switchMenuTab(tabName) {
  state.activeMenuTab = tabName;

  const todayBtn = document.getElementById('tab-btn-today');
  const weekBtn = document.getElementById('tab-btn-week');
  const todayPanel = document.getElementById('panel-today');
  const weekPanel = document.getElementById('panel-week');

  const isToday = tabName === 'today';

  todayBtn.classList.toggle('is-active', isToday);
  todayBtn.setAttribute('aria-selected', String(isToday));
  weekBtn.classList.toggle('is-active', !isToday);
  weekBtn.setAttribute('aria-selected', String(!isToday));

  todayPanel.classList.toggle('is-hidden', !isToday);
  weekPanel.classList.toggle('is-hidden', isToday);

  if (!state.activeMenuRestaurantId) {
    return;
  }

  const targetPanel = isToday ? todayPanel : weekPanel;
  targetPanel.replaceChildren(
    createLoadingElement(t(state.lang, 'loadingMenu'))
  );

  try {
    const data = await getMenuData(tabName, state.activeMenuRestaurantId);
    if (isToday) {
      renderDailyMenuPanel(targetPanel, data.courses, state.lang);
    } else {
      renderWeeklyMenuPanel(targetPanel, data.days, state.lang);
    }
  } catch {
    targetPanel.replaceChildren(
      createEmptyState(t(state.lang, 'menuLoadError'))
    );
  }
}

// Avaa ruokalistamodaalin valitulle ravintolalle
function openMenuDialog(restaurantId, initialTab = 'today') {
  const restaurant = state.restaurants.find((r) => r._id === restaurantId);
  if (!restaurant) {
    return;
  }

  state.activeMenuRestaurantId = restaurantId;

  const titleEl = document.getElementById('menu-dialog-title');
  const companyEl = document.getElementById('menu-dialog-company');
  const addressEl = document.getElementById('menu-dialog-address');
  const dialog = document.getElementById('menu-dialog');

  titleEl.textContent = cleanText(restaurant.name);
  companyEl.textContent = cleanText(restaurant.company);
  addressEl.textContent = [
    cleanText(restaurant.address),
    cleanText(restaurant.city),
  ]
    .filter(Boolean)
    .join(', ');

  if (!dialog.open) {
    dialog.showModal();
  }

  switchMenuTab(initialTab);
}

// Lisää tai poistaa ravintolan suosikeista
async function handleToggleFavorite(restaurantId) {
  const currentFavorite = getActiveFavoriteId();
  const isRemoving = currentFavorite === restaurantId;
  const nextFavorite = isRemoving ? '' : restaurantId;

  if (!state.user || !state.token) {
    saveLocalFavorite(nextFavorite);
    renderAppView();
    showToast(
      t(state.lang, isRemoving ? 'favoriteRemoved' : 'favoriteSavedLocal'),
      'info'
    );
    return;
  }

  try {
    const payload = {
      favouriteRestaurant: nextFavorite || EMPTY_OBJECT_ID,
    };
    const result = await updateUser(state.token, payload);
    state.user = result.data || {
      ...state.user,
      favouriteRestaurant: payload.favouriteRestaurant,
    };
    renderAppView();
    showToast(
      t(state.lang, isRemoving ? 'favoriteRemoved' : 'favoriteUpdated'),
      'success'
    );
  } catch (error) {
    showToast(error.message, 'error');
  }
}

// Paikantaa käyttäjän selaimen Geolocation API:lla ja lajittelee listan
function handleLocateNearest() {
  if (!navigator.geolocation) {
    showToast(t(state.lang, 'locationUnsupported'), 'error');
    return;
  }

  const nearestBtn = document.getElementById('btn-nearest');
  const labelSpan = nearestBtn.querySelector('span');
  nearestBtn.disabled = true;
  if (labelSpan) {
    labelSpan.textContent = t(state.lang, 'locatingBtn');
  }

  navigator.geolocation.getCurrentPosition(
    (position) => {
      state.userCoords = {
        lat: position.coords.latitude,
        lon: position.coords.longitude,
      };
      updateRestaurantDistances();
      renderAppView();
      showToast(t(state.lang, 'locationFound'), 'success');

      nearestBtn.disabled = false;
      if (labelSpan) {
        labelSpan.textContent = t(state.lang, 'nearestBtn');
      }
    },
    () => {
      showToast(t(state.lang, 'locationDenied'), 'error');
      nearestBtn.disabled = false;
      if (labelSpan) {
        labelSpan.textContent = t(state.lang, 'nearestBtn');
      }
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
    }
  );
}

// Vaihtaa kirjautumis- ja rekisteröitymisvälilehden välillä
function switchAuthTab(tabName) {
  const loginTab = document.getElementById('auth-tab-login');
  const registerTab = document.getElementById('auth-tab-register');
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const feedback = document.getElementById('auth-feedback');

  const isLogin = tabName === 'login';

  loginTab.classList.toggle('is-active', isLogin);
  loginTab.setAttribute('aria-selected', String(isLogin));
  registerTab.classList.toggle('is-active', !isLogin);
  registerTab.setAttribute('aria-selected', String(!isLogin));

  loginForm.classList.toggle('is-hidden', !isLogin);
  registerForm.classList.toggle('is-hidden', isLogin);
  clearFormFeedback(feedback);
}

// Käsittelee kirjautumislomakkeen lähetyksen
async function handleLoginSubmit(event) {
  event.preventDefault();

  const feedback = document.getElementById('auth-feedback');
  const submitBtn = document.getElementById('btn-login-submit');
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;

  clearFormFeedback(feedback);
  submitBtn.disabled = true;

  try {
    const result = await loginUser({username, password});
    if (!result || !result.token || !result.data) {
      throw new Error(
        (result && result.message) || t(state.lang, 'loginFailed')
      );
    }

    state.token = result.token;
    state.user = result.data;
    saveToken(result.token);

    renderAuthHeader(state.user);
    renderAppView();

    document.getElementById('login-form').reset();
    document.getElementById('auth-dialog').close();
    showToast(t(state.lang, 'loginSuccess'), 'success');
  } catch (error) {
    showFormFeedback(feedback, error.message, 'error');
  } finally {
    submitBtn.disabled = false;
  }
}

// Käsittelee rekisteröitymislomakkeen lähetyksen
async function handleRegisterSubmit(event) {
  event.preventDefault();

  const feedback = document.getElementById('auth-feedback');
  const submitBtn = document.getElementById('btn-register-submit');
  const username = document.getElementById('register-username').value.trim();
  const email = document.getElementById('register-email').value.trim();
  const password = document.getElementById('register-password').value;

  clearFormFeedback(feedback);
  submitBtn.disabled = true;

  try {
    const result = await registerUser({username, email, password});
    document.getElementById('register-form').reset();
    document.getElementById('username-availability').textContent = '';

    switchAuthTab('login');
    document.getElementById('login-username').value = username;

    // Jos palvelin palauttaa aktivointilinkin, näytetään se käyttäjälle
    const needsActivation =
      result &&
      result.activationUrl &&
      result.data &&
      result.data.activated === false;

    if (needsActivation) {
      feedback.className = 'form-feedback form-feedback--success';
      feedback.replaceChildren(
        document.createTextNode(t(state.lang, 'registerActivatePrompt'))
      );
      const link = document.createElement('a');
      link.href = result.activationUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = t(state.lang, 'activateLinkText');
      feedback.appendChild(link);
    } else {
      showFormFeedback(feedback, t(state.lang, 'registerSuccess'), 'success');
    }
  } catch (error) {
    showFormFeedback(feedback, error.message, 'error');
  } finally {
    submitBtn.disabled = false;
  }
}

// Käsittelee profiilin tietojen päivityksen
async function handleProfileSubmit(event) {
  event.preventDefault();
  if (!state.token || !state.user) {
    return;
  }

  const feedback = document.getElementById('profile-feedback');
  const submitBtn = document.getElementById('btn-save-profile');
  const username = document.getElementById('profile-username').value.trim();
  const email = document.getElementById('profile-email').value.trim();
  const favouriteRestaurant = document.getElementById('profile-fav').value;
  const password = document.getElementById('profile-password').value;

  clearFormFeedback(feedback);
  submitBtn.disabled = true;

  const updates = {
    username,
    email,
  };
  if (favouriteRestaurant) {
    updates.favouriteRestaurant = favouriteRestaurant;
  } else if (getActiveFavoriteId()) {
    updates.favouriteRestaurant = EMPTY_OBJECT_ID;
  }
  if (password.trim().length > 0) {
    updates.password = password;
  }

  try {
    const result = await updateUser(state.token, updates);
    state.user = result.data || {...state.user, ...updates};
    renderAuthHeader(state.user);
    fillProfileForm(state.user, state.restaurants, state.lang);
    renderAppView();
    showFormFeedback(feedback, t(state.lang, 'profileSaved'), 'success');
    showToast(t(state.lang, 'profileSaved'), 'success');
  } catch (error) {
    showFormFeedback(feedback, error.message, 'error');
  } finally {
    submitBtn.disabled = false;
  }
}

// Käsittelee uuden profiilikuvan lähettämisen palvelimelle
async function handleAvatarUpload() {
  if (!state.token || !state.user) {
    return;
  }

  const input = document.getElementById('avatar-input');
  const feedback = document.getElementById('profile-feedback');
  const uploadBtn = document.getElementById('btn-upload-avatar');
  const file = input.files && input.files[0];

  if (!file) {
    showFormFeedback(feedback, t(state.lang, 'selectImageFirst'), 'error');
    return;
  }

  clearFormFeedback(feedback);
  uploadBtn.disabled = true;

  try {
    const result = await uploadAvatar(state.token, file);
    if (result.data && result.data.avatar) {
      state.user.avatar = result.data.avatar;
    }
    renderAuthHeader(state.user);
    fillProfileForm(state.user, state.restaurants, state.lang);
    input.value = '';
    showFormFeedback(feedback, t(state.lang, 'avatarSaved'), 'success');
    showToast(t(state.lang, 'avatarSaved'), 'success');
  } catch (error) {
    showFormFeedback(feedback, error.message, 'error');
  } finally {
    uploadBtn.disabled = false;
  }
}

// Kirjaa käyttäjän ulos ja tyhjentää istuntotiedot
function handleLogout() {
  state.token = null;
  state.user = null;
  saveToken(null);

  renderAuthHeader(null);
  document.getElementById('profile-dialog').close();
  renderAppView();
  showToast(t(state.lang, 'logoutSuccess'), 'info');
}

// Poistaa käyttäjätilin vahvistuksen jälkeen
async function handleDeleteAccount() {
  if (!state.token || !state.user) {
    return;
  }

  const confirmed = window.confirm(t(state.lang, 'deleteConfirm'));
  if (!confirmed) {
    return;
  }

  const feedback = document.getElementById('profile-feedback');

  try {
    await deleteUser(state.token);
    state.token = null;
    state.user = null;
    saveToken(null);

    renderAuthHeader(null);
    document.getElementById('profile-dialog').close();
    renderAppView();
    showToast(t(state.lang, 'accountDeleted'), 'info');
  } catch (error) {
    showFormFeedback(feedback, error.message, 'error');
  }
}

// Tarkistaa tallennetun istunnon sivun latautuessa
async function restoreUserSession() {
  if (!state.token) {
    renderAuthHeader(null);
    return;
  }

  try {
    const userData = await fetchCurrentUser(state.token);
    state.user = userData;
    renderAuthHeader(state.user);
  } catch {
    state.token = null;
    state.user = null;
    saveToken(null);
    renderAuthHeader(null);
  }
}

// Mahdollistaa dialogin sulkemisen klikkaamalla sen ulkopuolista taustaa
function enableBackdropClose(dialog) {
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      dialog.close();
    }
  });
}

// Kiinnittää kaikki käyttöliittymän tapahtumankuuntelijat
function bindEvents() {
  document
    .getElementById('theme-toggle')
    .addEventListener('click', toggleTheme);

  document.getElementById('lang-toggle').addEventListener('click', () => {
    state.lang = state.lang === 'fi' ? 'en' : 'fi';
    saveLang(state.lang);
    applyTranslations(state.lang, state.mapVisible);
    populateFilterOptions(state.restaurants, state.lang);
    renderAppView();

    const menuDialog = document.getElementById('menu-dialog');
    if (menuDialog.open && state.activeMenuRestaurantId) {
      switchMenuTab(state.activeMenuTab);
    }
  });

  // Haku- ja suodatustapahtumat
  document.getElementById('search-form').addEventListener('submit', (event) => {
    event.preventDefault();
  });

  document.getElementById('search-input').addEventListener('input', (event) => {
    state.filters.search = event.target.value;
    renderAppView();
  });

  document.getElementById('city-select').addEventListener('change', (event) => {
    state.filters.city = event.target.value;
    renderAppView();
  });

  document
    .getElementById('company-select')
    .addEventListener('change', (event) => {
      state.filters.company = event.target.value;
      renderAppView();
    });

  document.getElementById('fav-only').addEventListener('change', (event) => {
    state.filters.favOnly = event.target.checked;
    renderAppView();
  });

  document
    .getElementById('btn-nearest')
    .addEventListener('click', handleLocateNearest);

  // Karttanäkymän näyttäminen ja piilottaminen
  document.getElementById('btn-toggle-map').addEventListener('click', () => {
    state.mapVisible = !state.mapVisible;
    const mapSection = document.getElementById('map-section');
    const toggleBtn = document.getElementById('btn-toggle-map');

    mapSection.classList.toggle('is-hidden', !state.mapVisible);
    toggleBtn.setAttribute('aria-expanded', String(state.mapVisible));
    toggleBtn.textContent = t(
      state.lang,
      state.mapVisible ? 'hideMap' : 'showMap'
    );

    if (state.mapVisible) {
      refreshMapSize();
    }
  });

  // Ruokalistamodaalin välilehdet
  document.getElementById('tab-btn-today').addEventListener('click', () => {
    switchMenuTab('today');
  });

  document.getElementById('tab-btn-week').addEventListener('click', () => {
    switchMenuTab('week');
  });

  // Kirjautumis- ja profiilimodaalien avaaminen
  const authDialog = document.getElementById('auth-dialog');
  const profileDialog = document.getElementById('profile-dialog');
  const menuDialog = document.getElementById('menu-dialog');

  enableBackdropClose(authDialog);
  enableBackdropClose(profileDialog);
  enableBackdropClose(menuDialog);

  document.getElementById('btn-open-auth').addEventListener('click', () => {
    switchAuthTab('login');
    authDialog.showModal();
  });

  document.getElementById('btn-open-profile').addEventListener('click', () => {
    if (!state.user) {
      return;
    }
    clearFormFeedback(document.getElementById('profile-feedback'));
    fillProfileForm(state.user, state.restaurants, state.lang);
    profileDialog.showModal();
  });

  // Kirjautuminen ja rekisteröityminen
  document.getElementById('auth-tab-login').addEventListener('click', () => {
    switchAuthTab('login');
  });

  document.getElementById('auth-tab-register').addEventListener('click', () => {
    switchAuthTab('register');
  });

  document
    .getElementById('login-form')
    .addEventListener('submit', handleLoginSubmit);

  document
    .getElementById('register-form')
    .addEventListener('submit', handleRegisterSubmit);

  // Käyttäjätunnuksen saatavuuden tarkistus pienellä viiveellä
  let availabilityTimer = null;
  document
    .getElementById('register-username')
    .addEventListener('input', (event) => {
      const helpEl = document.getElementById('username-availability');
      const value = event.target.value.trim();

      clearTimeout(availabilityTimer);

      if (value.length < 3) {
        helpEl.textContent = '';
        helpEl.className = 'form-help';
        return;
      }

      availabilityTimer = setTimeout(async () => {
        try {
          const result = await checkUsernameAvailable(value);
          if (result.available) {
            helpEl.textContent = t(state.lang, 'usernameAvailable');
            helpEl.className = 'form-help form-help--ok';
          } else {
            helpEl.textContent = t(state.lang, 'usernameTaken');
            helpEl.className = 'form-help form-help--error';
          }
        } catch {
          helpEl.textContent = '';
          helpEl.className = 'form-help';
        }
      }, 400);
    });

  // Profiilikuvan paikallinen esikatselu ennen palvelimelle lähettämistä
  document.getElementById('avatar-input').addEventListener('change', (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) {
      return;
    }
    const avatarImg = document.getElementById('profile-avatar-img');
    const avatarFallback = document.getElementById('profile-avatar-fallback');
    avatarImg.src = URL.createObjectURL(file);
    avatarImg.classList.remove('is-hidden');
    avatarFallback.classList.add('is-hidden');
  });

  document
    .getElementById('btn-upload-avatar')
    .addEventListener('click', handleAvatarUpload);

  document
    .getElementById('profile-form')
    .addEventListener('submit', handleProfileSubmit);

  document
    .getElementById('btn-logout')
    .addEventListener('click', handleLogout);

  document
    .getElementById('btn-delete-account')
    .addEventListener('click', handleDeleteAccount);
}

// Sovelluksen käynnistysfunktio
async function initApp() {
  initTheme();
  applyTranslations(state.lang, state.mapVisible);
  initMap('restaurant-map');
  bindEvents();

  const container = document.getElementById('restaurants-container');
  container.replaceChildren(
    createLoadingElement(t(state.lang, 'loadingRestaurants'))
  );

  // Käynnistetään käyttäjäistunnon tarkistus ja ravintoloiden haku rinnakkain
  const sessionPromise = restoreUserSession();

  try {
    const restaurants = await fetchRestaurants();
    await sessionPromise;
    state.restaurants = Array.isArray(restaurants) ? restaurants : [];
    populateFilterOptions(state.restaurants, state.lang);
    renderAppView();
  } catch (error) {
    await sessionPromise;
    container.replaceChildren(
      createEmptyState(t(state.lang, 'restaurantsLoadError'), true)
    );
    showToast(error.message, 'error');
  }
}

initApp();

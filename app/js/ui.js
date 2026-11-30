// Käyttöliittymän rakentaminen ja päivittäminen DOM-rajapinnalla

import {EMPTY_OBJECT_ID} from './config.js';
import {t} from './i18n.js';
import {
  cleanText,
  formatDistance,
  getAvatarUrl,
  getDietHighlightKey,
  getShortDayLabel,
  isTodayDateText,
  normalizeDiets,
  parsePrice,
} from './utils.js';

// Muodostaa ikonikuvien polut suhteessa tähän moduuliin (toimii ilman bundlaajaa)
const getIconUrl = (filename) =>
  new URL(`../assets/icons/${filename}`, import.meta.url).href;

const fiFlagUrl = getIconUrl('finland_flag_round.svg');
const glutenFreeIconUrl = getIconUrl('gluten-free.svg');
const heartFillIconUrl = getIconUrl('heart-fill.svg');
const heartIconUrl = getIconUrl('heart.svg');
const lactoseFreeIconUrl = getIconUrl('lactose-free.svg');
const mapIconUrl = getIconUrl('map_icon.svg');
const ukFlagUrl = getIconUrl('uk_flag_round.svg');
const veganIconUrl = getIconUrl('vegan.svg');

const SVG_NS = 'http://www.w3.org/2000/svg';

// Ruokavalioiden ikonikuvat assets/icons-kansiosta
const DIET_ICON_MAP = {
  G: glutenFreeIconUrl,
  L: lactoseFreeIconUrl,
  VEG: veganIconUrl,
};

// Luo koristeellisen img-ikonin SVG-tiedostosta
function createIconImg(src, className, size) {
  const img = document.createElement('img');
  img.src = src;
  img.alt = '';
  img.className = className;
  img.width = size;
  img.height = size;
  img.setAttribute('aria-hidden', 'true');
  return img;
}

// Luo SVG-elementin, joka viittaa index.html-tiedoston symboliin
function createSvgUse(symbolId, {className = '', width, height, viewBox} = {}) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  if (className) {
    svg.setAttribute('class', className);
  }
  if (width) {
    svg.setAttribute('width', String(width));
  }
  if (height) {
    svg.setAttribute('height', String(height));
  }
  if (viewBox) {
    svg.setAttribute('viewBox', viewBox);
  }
  svg.setAttribute('aria-hidden', 'true');

  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#${symbolId}`);
  svg.appendChild(use);

  return svg;
}

// Luo latausindikaattorin annetulla tekstillä
export function createLoadingElement(message) {
  const wrapper = document.createElement('div');
  wrapper.className = 'loading-state';

  const spinner = document.createElement('div');
  spinner.className = 'spinner';
  spinner.setAttribute('aria-hidden', 'true');

  const text = document.createElement('p');
  text.textContent = message;

  wrapper.append(spinner, text);
  return wrapper;
}

// Luo tyhjän tilan viestin
export function createEmptyState(message, fullWidth = false) {
  const wrapper = document.createElement('div');
  wrapper.className = fullWidth ? 'empty-state empty-state--full' : 'empty-state';

  const text = document.createElement('p');
  text.textContent = message;

  wrapper.appendChild(text);
  return wrapper;
}

// Päivittää sivun staattiset käännöstekstit valitun kielen mukaan
export function applyTranslations(lang, mapVisible) {
  document.documentElement.lang = lang;

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    el.textContent = t(lang, key);
  });

  const searchInput = document.getElementById('search-input');
  if (searchInput) {
    searchInput.placeholder = t(lang, 'searchPlaceholder');
  }

  const newPasswordInput = document.getElementById('profile-password');
  if (newPasswordInput) {
    newPasswordInput.placeholder = t(lang, 'newPasswordPlaceholder');
  }

  // Kielipainike näyttää kohdekielen, johon klikkaamalla vaihdetaan
  const langFlag = document.getElementById('lang-flag');
  const langLabel = document.getElementById('lang-label');
  const langToggle = document.getElementById('lang-toggle');

  if (langFlag && langLabel && langToggle) {
    if (lang === 'fi') {
      langFlag.src = ukFlagUrl;
      langLabel.textContent = 'EN';
      langToggle.setAttribute('aria-label', 'Switch language to English');
    } else {
      langFlag.src = fiFlagUrl;
      langLabel.textContent = 'FI';
      langToggle.setAttribute('aria-label', 'Vaihda kieli suomeksi');
    }
  }

  const mapBtn = document.getElementById('btn-toggle-map');
  if (mapBtn) {
    mapBtn.textContent = t(lang, mapVisible ? 'hideMap' : 'showMap');
  }
}

// Täyttää kaupunki- ja ketjuvalikot API:sta saaduilla arvoilla
export function populateFilterOptions(restaurants, lang) {
  const citySelect = document.getElementById('city-select');
  const companySelect = document.getElementById('company-select');
  if (!citySelect || !companySelect) {
    return;
  }

  const currentCity = citySelect.value;
  const currentCompany = companySelect.value;

  const cities = [
    ...new Set(restaurants.map((r) => cleanText(r.city)).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, 'fi'));

  const companies = [
    ...new Set(restaurants.map((r) => cleanText(r.company)).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, 'fi'));

  citySelect.replaceChildren();
  const allCitiesOption = document.createElement('option');
  allCitiesOption.value = '';
  allCitiesOption.textContent = t(lang, 'allCities');
  citySelect.appendChild(allCitiesOption);

  cities.forEach((city) => {
    const option = document.createElement('option');
    option.value = city;
    option.textContent = city;
    citySelect.appendChild(option);
  });
  citySelect.value = cities.includes(currentCity) ? currentCity : '';

  companySelect.replaceChildren();
  const allCompaniesOption = document.createElement('option');
  allCompaniesOption.value = '';
  allCompaniesOption.textContent = t(lang, 'allCompanies');
  companySelect.appendChild(allCompaniesOption);

  companies.forEach((company) => {
    const option = document.createElement('option');
    option.value = company;
    option.textContent = company;
    companySelect.appendChild(option);
  });
  companySelect.value = companies.includes(currentCompany)
    ? currentCompany
    : '';
}

// Täyttää profiililomakkeen suosikkiravintolavalikon
export function populateProfileFavoriteSelect(restaurants, selectedId, lang) {
  const select = document.getElementById('profile-fav');
  if (!select) {
    return;
  }

  select.replaceChildren();

  const emptyOption = document.createElement('option');
  emptyOption.value = '';
  emptyOption.textContent = t(lang, 'noFavoriteOption');
  select.appendChild(emptyOption);

  const sorted = [...restaurants].sort((a, b) =>
    cleanText(a.name).localeCompare(cleanText(b.name), 'fi')
  );

  sorted.forEach((restaurant) => {
    const option = document.createElement('option');
    option.value = restaurant._id;
    const city = cleanText(restaurant.city);
    option.textContent = city
      ? `${cleanText(restaurant.name)} (${city})`
      : cleanText(restaurant.name);
    select.appendChild(option);
  });

  const normalizedSelected =
    selectedId && selectedId !== EMPTY_OBJECT_ID ? selectedId : '';
  select.value = normalizedSelected;
}

// Luo yhden ruokalajin korttielementin ruokalistamodaaliin
function createCourseItemElement(course, headingTag = 'h3') {
  const article = document.createElement('article');
  article.className = 'course-item';

  const header = document.createElement('div');
  header.className = 'course-item__header';

  const nameEl = document.createElement(headingTag);
  nameEl.className = 'course-item__name';
  nameEl.textContent = cleanText(course.name) || '-';

  header.appendChild(nameEl);

  const parsedPrice = parsePrice(course.price);
  if (parsedPrice.primary) {
    const pricesDiv = document.createElement('div');
    pricesDiv.className = 'course-item__prices';

    const studentSpan = document.createElement('span');
    studentSpan.className = 'course-item__price-student';
    studentSpan.textContent = parsedPrice.primary;
    pricesDiv.appendChild(studentSpan);

    if (parsedPrice.rest) {
      const restSpan = document.createElement('span');
      restSpan.textContent = ` ${parsedPrice.rest}`;
      pricesDiv.appendChild(restSpan);
    }

    header.appendChild(pricesDiv);
  }

  article.appendChild(header);

  const diets = normalizeDiets(course.diets);
  if (diets.length > 0) {
    const footer = document.createElement('div');
    footer.className = 'course-item__footer';

    diets.forEach((diet) => {
      const badge = document.createElement('span');
      badge.className = 'badge badge-diet';
      const highlightKey = getDietHighlightKey(diet);
      if (highlightKey) {
        badge.dataset.diet = highlightKey;
        const iconUrl = DIET_ICON_MAP[highlightKey];
        if (iconUrl) {
          badge.appendChild(createIconImg(iconUrl, 'diet-icon', 14));
        }
      }
      badge.appendChild(document.createTextNode(diet));
      footer.appendChild(badge);
    });

    article.appendChild(footer);
  }

  return article;
}

// Piirtää päivän ruokalistan paneelin sisällön
export function renderDailyMenuPanel(panel, courses, lang) {
  panel.replaceChildren();

  if (!Array.isArray(courses) || courses.length === 0) {
    panel.appendChild(createEmptyState(t(lang, 'noDailyMenu')));
    return;
  }

  const list = document.createElement('div');
  list.className = 'course-list';

  courses.forEach((course) => {
    list.appendChild(createCourseItemElement(course, 'h3'));
  });

  panel.appendChild(list);
}

// Piirtää viikon ruokalistan päiväkohtaisina haitareina
export function renderWeeklyMenuPanel(panel, days, lang) {
  panel.replaceChildren();

  if (!Array.isArray(days) || days.length === 0) {
    panel.appendChild(createEmptyState(t(lang, 'noWeeklyMenu')));
    return;
  }

  const accordionList = document.createElement('div');
  accordionList.className = 'weekly-accordion-list';

  let openedAny = false;

  days.forEach((day, index) => {
    const details = document.createElement('details');
    details.className = 'day-accordion';

    const isToday = isTodayDateText(day.date);
    if (isToday && !openedAny) {
      details.open = true;
      openedAny = true;
    } else if (index === 0 && !days.some((d) => isTodayDateText(d.date))) {
      details.open = true;
      openedAny = true;
    }

    const summary = document.createElement('summary');
    summary.className = 'day-accordion__summary';

    const dayName = document.createElement('span');
    const cleanedDate = cleanText(day.date);
    dayName.textContent = cleanedDate
      ? cleanedDate.charAt(0).toUpperCase() + cleanedDate.slice(1)
      : '-';

    const meta = document.createElement('div');
    meta.className = 'day-accordion__summary-meta';

    const courses = Array.isArray(day.courses) ? day.courses : [];
    const badge = document.createElement('span');
    if (isToday) {
      badge.className = 'badge badge-nearest';
      badge.textContent = t(lang, 'todayTag');
    } else {
      badge.className = 'badge badge-company';
      badge.textContent = t(lang, 'coursesCount', courses.length);
    }

    const chevron = createSvgUse('icon-chevron', {
      className: 'chevron-icon',
      viewBox: '0 0 24 24',
    });

    meta.append(badge, chevron);
    summary.append(dayName, meta);

    const content = document.createElement('div');
    content.className = 'day-accordion__content';

    if (courses.length === 0) {
      content.appendChild(createEmptyState(t(lang, 'noDailyMenu')));
    } else {
      const courseList = document.createElement('div');
      courseList.className = 'course-list';
      courses.forEach((course) => {
        courseList.appendChild(createCourseItemElement(course, 'h4'));
      });
      content.appendChild(courseList);
    }

    details.append(summary, content);
    accordionList.appendChild(details);
  });

  panel.appendChild(accordionList);
}

// Piirtää kortin sisäisen viikkopikanäkymän sisällön
export function renderInlineWeekContent(container, days, lang) {
  container.replaceChildren();

  if (!Array.isArray(days) || days.length === 0) {
    const empty = document.createElement('p');
    empty.textContent = t(lang, 'noWeeklyMenu');
    container.appendChild(empty);
    return;
  }

  days.forEach((day) => {
    const row = document.createElement('div');
    row.className = 'card-inline-day-row';

    const badge = document.createElement('span');
    badge.className = 'day-badge';
    badge.textContent = getShortDayLabel(day.date);

    const dish = document.createElement('span');
    dish.className = 'day-dish';
    const courses = Array.isArray(day.courses) ? day.courses : [];
    const previewNames = courses
      .slice(0, 2)
      .map((c) => cleanText(c.name))
      .filter(Boolean);

    dish.textContent =
      previewNames.length > 0 ? previewNames.join(', ') : t(lang, 'noDailyMenu');

    row.append(badge, dish);
    container.appendChild(row);
  });
}

// Luo yksittäisen ravintolakortin elementin
function createRestaurantCard({
  restaurant,
  isNearest,
  isFavorite,
  lang,
  onOpenMenu,
  onToggleFavorite,
  onToggleInlineWeek,
}) {
  const article = document.createElement('article');
  article.className = isNearest
    ? 'restaurant-card restaurant-card--nearest'
    : 'restaurant-card';

  const topGroup = document.createElement('div');

  const cardHeader = document.createElement('div');
  cardHeader.className = 'restaurant-card__header';

  const metaTop = document.createElement('div');
  metaTop.className = 'restaurant-card__meta-top';

  if (isNearest) {
    const nearestBadge = document.createElement('span');
    nearestBadge.className = 'badge badge-nearest';
    const compassIcon = createSvgUse('icon-compass', {
      width: 12,
      height: 12,
      viewBox: '0 0 24 24',
    });
    const distLabel = formatDistance(restaurant.distanceKm, lang);
    nearestBadge.append(
      compassIcon,
      document.createTextNode(
        distLabel
          ? ` ${t(lang, 'nearestBadge')} (${distLabel})`
          : ` ${t(lang, 'nearestBadge')}`
      )
    );
    metaTop.appendChild(nearestBadge);
  } else if (typeof restaurant.distanceKm === 'number') {
    const distBadge = document.createElement('span');
    distBadge.className = 'badge badge-distance';
    distBadge.textContent = formatDistance(restaurant.distanceKm, lang);
    metaTop.appendChild(distBadge);
  }

  const companyBadge = document.createElement('span');
  companyBadge.className = 'badge badge-company';
  companyBadge.textContent = cleanText(restaurant.company) || '-';
  metaTop.appendChild(companyBadge);

  const favBtn = document.createElement('button');
  favBtn.type = 'button';
  favBtn.className = isFavorite ? 'btn-fav is-favorite' : 'btn-fav';
  const favLabel = t(lang, isFavorite ? 'removeFavorite' : 'addFavorite');
  favBtn.setAttribute('aria-label', favLabel);
  favBtn.title = favLabel;
  favBtn.appendChild(
    createIconImg(
      isFavorite ? heartFillIconUrl : heartIconUrl,
      'fav-icon',
      18
    )
  );
  favBtn.addEventListener('click', () => {
    onToggleFavorite(restaurant._id);
  });

  cardHeader.append(metaTop, favBtn);

  const title = document.createElement('h2');
  title.className = 'restaurant-card__title';
  title.textContent = cleanText(restaurant.name);

  const details = document.createElement('div');
  details.className = 'restaurant-card__details';

  const addressRow = document.createElement('div');
  addressRow.className = 'restaurant-card__detail-item';
  addressRow.appendChild(
    createIconImg(mapIconUrl, 'restaurant-card__detail-icon', 14)
  );
  const addressText = document.createElement('span');
  const fullAddress = [
    cleanText(restaurant.address),
    [cleanText(restaurant.postalCode), cleanText(restaurant.city)]
      .filter(Boolean)
      .join(' '),
  ]
    .filter(Boolean)
    .join(', ');
  addressText.textContent = fullAddress || '-';
  addressRow.appendChild(addressText);

  const phoneRow = document.createElement('div');
  phoneRow.className = 'restaurant-card__detail-item';
  phoneRow.appendChild(
    createSvgUse('icon-phone', {
      className: 'restaurant-card__detail-icon',
      viewBox: '0 0 24 24',
    })
  );
  const phoneText = document.createElement('span');
  const phoneCleaned = cleanText(restaurant.phone);
  phoneText.textContent =
    phoneCleaned && phoneCleaned !== '-' ? phoneCleaned : t(lang, 'noPhone');
  phoneRow.appendChild(phoneText);

  details.append(addressRow, phoneRow);
  topGroup.append(cardHeader, title, details);

  // Toimintopainikkeet ruokalistamodaalin avaamiseen
  const actions = document.createElement('div');
  actions.className = 'restaurant-card__actions';

  const todayBtn = document.createElement('button');
  todayBtn.type = 'button';
  todayBtn.className = 'btn btn-primary btn-sm';
  todayBtn.textContent = t(lang, 'todayBtn');
  todayBtn.addEventListener('click', () => {
    onOpenMenu(restaurant._id, 'today');
  });

  const weekBtn = document.createElement('button');
  weekBtn.type = 'button';
  weekBtn.className = 'btn btn-outline btn-sm';
  weekBtn.textContent = t(lang, 'weekBtn');
  weekBtn.addEventListener('click', () => {
    onOpenMenu(restaurant._id, 'week');
  });

  actions.append(todayBtn, weekBtn);

  // Kortin sisäinen viikkoruokalistan pikanäkymä (ladataan avattaessa)
  const inlineWeek = document.createElement('details');
  inlineWeek.className = 'card-inline-week';

  const summary = document.createElement('summary');
  summary.className = 'card-inline-summary';

  const summaryText = document.createElement('span');
  summaryText.textContent = t(lang, 'quickWeekSummary');

  const chevron = createSvgUse('icon-chevron', {
    className: 'chevron-icon',
    width: 14,
    height: 14,
    viewBox: '0 0 24 24',
  });

  summary.append(summaryText, chevron);

  const inlineDays = document.createElement('div');
  inlineDays.className = 'card-inline-days';

  inlineWeek.addEventListener('toggle', () => {
    if (inlineWeek.open) {
      onToggleInlineWeek(restaurant._id, inlineDays);
    }
  });

  inlineWeek.append(summary, inlineDays);

  article.append(topGroup, actions, inlineWeek);
  return article;
}

// Piirtää koko ravintolalistan ja tuloslaskurin
export function renderRestaurants({
  container,
  restaurants,
  totalCount,
  nearestId,
  favoriteId,
  hasLocation,
  lang,
  onOpenMenu,
  onToggleFavorite,
  onToggleInlineWeek,
}) {
  const countEl = document.getElementById('results-count');
  const sortEl = document.getElementById('results-sort-info');

  if (countEl) {
    countEl.textContent = t(lang, 'resultsText', restaurants.length, totalCount);
  }
  if (sortEl) {
    sortEl.textContent = t(
      lang,
      hasLocation ? 'sortByDistance' : 'sortByName'
    );
  }

  container.replaceChildren();

  if (restaurants.length === 0) {
    container.appendChild(
      createEmptyState(t(lang, 'noRestaurantsFound'), true)
    );
    return;
  }

  const fragment = document.createDocumentFragment();

  restaurants.forEach((restaurant) => {
    const card = createRestaurantCard({
      restaurant,
      isNearest: restaurant._id === nearestId,
      isFavorite: restaurant._id === favoriteId,
      lang,
      onOpenMenu,
      onToggleFavorite,
      onToggleInlineWeek,
    });
    fragment.appendChild(card);
  });

  container.appendChild(fragment);
}

// Päivittää yläpalkin kirjautumis- ja profiilinäppäimet käyttäjän tilan mukaan
export function renderAuthHeader(user) {
  const loginBtn = document.getElementById('btn-open-auth');
  const profileBtn = document.getElementById('btn-open-profile');
  const nameEl = document.getElementById('header-user-name');
  const avatarImg = document.getElementById('header-avatar-img');
  const avatarFallback = document.getElementById('header-avatar-fallback');

  if (!loginBtn || !profileBtn) {
    return;
  }

  if (!user) {
    loginBtn.classList.remove('is-hidden');
    profileBtn.classList.add('is-hidden');
    return;
  }

  loginBtn.classList.add('is-hidden');
  profileBtn.classList.remove('is-hidden');

  if (nameEl) {
    nameEl.textContent = user.username || '';
  }

  const avatarUrl = getAvatarUrl(user.avatar);
  if (avatarUrl && avatarImg && avatarFallback) {
    avatarImg.src = avatarUrl;
    avatarImg.alt = user.username || 'Profiilikuva';
    avatarImg.classList.remove('is-hidden');
    avatarFallback.classList.add('is-hidden');
  } else if (avatarImg && avatarFallback) {
    avatarImg.classList.add('is-hidden');
    avatarFallback.classList.remove('is-hidden');
  }
}

// Täyttää profiilimodaalin kentät kirjautuneen käyttäjän tiedoilla
export function fillProfileForm(user, restaurants, lang) {
  if (!user) {
    return;
  }

  const usernameInput = document.getElementById('profile-username');
  const emailInput = document.getElementById('profile-email');
  const passwordInput = document.getElementById('profile-password');
  const avatarImg = document.getElementById('profile-avatar-img');
  const avatarFallback = document.getElementById('profile-avatar-fallback');

  if (usernameInput) {
    usernameInput.value = user.username || '';
  }
  if (emailInput) {
    emailInput.value = user.email || '';
  }
  if (passwordInput) {
    passwordInput.value = '';
  }

  populateProfileFavoriteSelect(restaurants, user.favouriteRestaurant, lang);

  const avatarUrl = getAvatarUrl(user.avatar);
  if (avatarUrl && avatarImg && avatarFallback) {
    avatarImg.src = avatarUrl;
    avatarImg.classList.remove('is-hidden');
    avatarFallback.classList.add('is-hidden');
  } else if (avatarImg && avatarFallback) {
    avatarImg.classList.add('is-hidden');
    avatarFallback.classList.remove('is-hidden');
  }
}

// Näyttää palauteviestin lomakkeen yläosassa
export function showFormFeedback(element, message, type = 'error') {
  if (!element) {
    return;
  }
  element.textContent = message;
  element.className = `form-feedback form-feedback--${type}`;
}

// Piilottaa lomakkeen palauteviestin
export function clearFormFeedback(element) {
  if (!element) {
    return;
  }
  element.textContent = '';
  element.className = 'form-feedback is-hidden';
}

// Näyttää lyhyen ilmoituksen näytön alakulmassa
export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) {
    return;
  }

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3500);
}

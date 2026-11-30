// Kaikki Metropolian opiskelijaravintola-API:n verkkopyynnöt

import {API_BASE_URL} from './config.js';

// Yhteinen apufunktio JSON-pyyntöjen lähettämiseen ja virheiden käsittelyyn
async function requestJson(endpoint, options = {}) {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, options);

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const errorMessage =
      (data && (data.message || data.error)) ||
      `Palvelinvirhe (${response.status})`;
    throw new Error(errorMessage);
  }

  return data;
}

// Hakee kaikkien ravintoloiden listan
export async function fetchRestaurants() {
  return requestJson('/restaurants');
}

// Hakee yksittäisen ravintolan päivän ruokalistan valitulla kielellä
export async function fetchDailyMenu(restaurantId, lang = 'fi') {
  return requestJson(`/restaurants/daily/${restaurantId}/${lang}`);
}

// Hakee yksittäisen ravintolan koko viikon ruokalistan valitulla kielellä
export async function fetchWeeklyMenu(restaurantId, lang = 'fi') {
  return requestJson(`/restaurants/weekly/${restaurantId}/${lang}`);
}

// Tarkistaa onko käyttäjätunnus vapaa rekisteröitymistä varten
export async function checkUsernameAvailable(username) {
  const encoded = encodeURIComponent(username);
  return requestJson(`/users/available/${encoded}`);
}

// Luo uuden käyttäjätilin
export async function registerUser({username, email, password}) {
  return requestJson('/users', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({username, email, password}),
  });
}

// Kirjaa käyttäjän sisään ja palauttaa JWT-tunnuksen sekä käyttäjätiedot
export async function loginUser({username, password}) {
  return requestJson('/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({username, password}),
  });
}

// Hakee kirjautuneen käyttäjän tiedot tallennetulla JWT-tunnuksella
export async function fetchCurrentUser(token) {
  return requestJson('/users/token', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

// Päivittää kirjautuneen käyttäjän tietoja (esim. sähköposti, suosikki, salasana)
export async function updateUser(token, updates) {
  return requestJson('/users', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(updates),
  });
}

// Lähettää uuden profiilikuvan palvelimelle FormData-muodossa
export async function uploadAvatar(token, file) {
  const formData = new FormData();
  formData.append('avatar', file);

  return requestJson('/users/avatar', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });
}

// Poistaa kirjautuneen käyttäjän tilin pysyvästi
export async function deleteUser(token) {
  return requestJson('/users', {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
}

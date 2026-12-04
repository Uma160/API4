// Получаем элементы из DOM
const input = document.querySelector("#cityInput");
const btn = document.querySelector("#searchBtn");
const locationBtn = document.querySelector("#locationBtn");
const saveFavoriteBtn = document.querySelector("#saveFavoriteBtn");
const favoritesBox = document.querySelector("#favorites");
const umbrellaTip = document.querySelector("#umbrellaTip");
const loader = document.querySelector("#loader");
const result = document.querySelector("#result");
const errorBox = document.querySelector("#error");

const elCity = document.querySelector("#cityName");
const elTemp = document.querySelector("#temperature");
const elText = document.querySelector("#weatherText");
const elEmoji = document.querySelector("#weatherEmoji");
const elWind = document.querySelector("#wind");
const elHum = document.querySelector("#humidity");
const elTZ = document.querySelector("#timezone");
const elUpd = document.querySelector("#updated");
const elForecast = document.querySelector("#forecast");

let currentPlace = null;
let favorites = JSON.parse(localStorage.getItem("weatherFavorites") || "[]");
renderFavorites();

// Словарь: код погоды → текст и эмодзи
const WEATHER = {
  0: { text: "Ясно", emoji: "☀️" },
  1: { text: "Преимущественно ясно", emoji: "🌤️" },
  2: { text: "Переменная облачность", emoji: "⛅" },
  3: { text: "Пасмурно", emoji: "☁️" },
  45: { text: "Туман", emoji: "🌫️" },
  48: { text: "Изморозь", emoji: "🌫️" },
  51: { text: "Лёгкая морось", emoji: "🌦️" },
  53: { text: "Морось", emoji: "🌦️" },
  55: { text: "Сильная морось", emoji: "🌧️" },
  61: { text: "Лёгкий дождь", emoji: "🌦️" },
  63: { text: "Дождь", emoji: "🌧️" },
  65: { text: "Ливень", emoji: "🌧️" },
  71: { text: "Снег", emoji: "🌨️" },
  73: { text: "Снегопад", emoji: "❄️" },
  75: { text: "Сильный снег", emoji: "❄️" },
  80: { text: "Ливневый дождь", emoji: "🌧️" },
  95: { text: "Гроза", emoji: "⛈️" },
};

// Геолокация: получаем координаты пользователя
locationBtn.addEventListener("click", () => {
  if (!navigator.geolocation) {
    showError("Ваш браузер не поддерживает определение местоположения");
    return;
  }

  toggleLoading(true);
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => loadByCoordinates(coords.latitude, coords.longitude),
    (error) => {
      toggleLoading(false);
      const messages = {
        1: "Разрешите доступ к местоположению в настройках браузера",
        2: "Не удалось определить местоположение",
        3: "Истекло время ожидания геолокации"
      };
      showError(messages[error.code] || "Ошибка определения местоположения");
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
});

// Добавление текущего города в избранное
saveFavoriteBtn.addEventListener("click", () => {
  if (!currentPlace) return;
  const city = currentPlace.name;
  if (!favorites.some(item => item.name.toLowerCase() === city.toLowerCase())) {
    favorites.push(currentPlace);
    localStorage.setItem("weatherFavorites", JSON.stringify(favorites));
    renderFavorites();
  }
});

// Событие: клик по кнопке
btn.addEventListener("click", () => {
  const city = input.value.trim();
  if (!city) {
    showError("Введите название города");
    return;
  }
  loadByCity(city);
});

// Событие: Enter в поле ввода
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter") btn.click();
});

// Загрузка города по названию
async function loadByCity(city) {
  try {
    toggleLoading(true);
    hideError();

    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=ru&format=json`;
    const geoRes = await fetch(geoUrl);
    if (!geoRes.ok) throw new Error("Ошибка геокодинга");

    const geoData = await geoRes.json();
    const place = geoData?.results?.[0];
    if (!place) throw new Error("Город не найден");

    await loadWeather(place.latitude, place.longitude, {
      name: place.name, country: place.country, timezone: place.timezone,
      latitude: place.latitude, longitude: place.longitude
    });
  } catch (err) {
    showError(err.message || "Что-то пошло не так");
  } finally {
    toggleLoading(false);
  }
}

// Загрузка погоды по GPS-координатам
async function loadByCoordinates(latitude, longitude) {
  try {
    hideError();
    await loadWeather(latitude, longitude, {
      name: "Моё местоположение", country: "", timezone: "Автоматически",
      latitude, longitude
    });
  } catch (err) {
    showError(err.message || "Не удалось получить погоду");
  } finally {
    toggleLoading(false);
  }
}

// Общая функция получения погоды
async function loadWeather(latitude, longitude, place) {
  const wUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum&timezone=auto`;
  const wRes = await fetch(wUrl);
  if (!wRes.ok) throw new Error("Не удалось получить погоду");

  const wData = await wRes.json();
  currentPlace = place;
  renderCurrent(place, wData.current, wData.timezone);
  renderUmbrellaAdvice(wData.daily);
  renderForecast(wData.daily);
  saveFavoriteBtn.classList.remove("hidden");
}

// Подсказка, нужен ли зонт сегодня
function renderUmbrellaAdvice(daily) {
  const code = daily?.weather_code?.[0];
  const probability = daily?.precipitation_probability_max?.[0] ?? 0;
  const amount = daily?.precipitation_sum?.[0] ?? 0;
  const rainyWeather = [51, 53, 55, 61, 63, 65, 71, 73, 75, 80, 81, 82, 95, 96, 99].includes(code);

  if (rainyWeather || probability >= 40 || amount >= 0.5) {
    umbrellaTip.className = "umbrella-tip umbrella-yes";
    umbrellaTip.textContent = `☂️ Лучше взять зонт! Вероятность осадков сегодня: ${probability}%.`;
  } else {
    umbrellaTip.className = "umbrella-tip umbrella-no";
    umbrellaTip.textContent = `☀️ Зонт, скорее всего, не понадобится. Вероятность осадков: ${probability}%.`;
  }
}

// Показ и сохранение избранных городов
function renderFavorites() {
  favoritesBox.innerHTML = "";
  if (!favorites.length) {
    favoritesBox.textContent = "Избранное пока пусто";
    favoritesBox.className = "favorites-list small";
    return;
  }

  favoritesBox.className = "favorites-list";
  favorites.forEach((place, index) => {
    const wrapper = document.createElement("span");
    wrapper.className = "favorite-item";

    const item = document.createElement("button");
    item.className = "favorite-city";
    item.textContent = `★ ${place.name}`;
    item.addEventListener("click", () => {
      if (place.latitude != null && place.longitude != null) {
        loadWeather(place.latitude, place.longitude, place).catch(err => showError(err.message));
      } else {
        loadByCity(place.name);
      }
    });

    const remove = document.createElement("button");
    remove.className = "remove-favorite";
    remove.textContent = "×";
    remove.title = "Удалить из избранного";
    remove.addEventListener("click", () => {
      favorites.splice(index, 1);
      localStorage.setItem("weatherFavorites", JSON.stringify(favorites));
      renderFavorites();
    });

    wrapper.append(item, remove);
    favoritesBox.appendChild(wrapper);
  });
}

// Отрисовка текущей погоды
function renderCurrent(place, current, tz) {
  const label = `${place.name}${place.country ? ", " + place.country : ""}`;
  const code = current?.weather_code;
  const wm = WEATHER[code] || { text: "Неизвестно", emoji: "❔" };

  elCity.textContent = label;
  saveFavoriteBtn.textContent = favorites.some(item => item.name.toLowerCase() === place.name.toLowerCase())
    ? "★ В избранном"
    : "☆ Добавить в избранное";
  elTemp.textContent =
    current?.temperature_2m != null
      ? Math.round(current.temperature_2m) + "°C"
      : "—";
  elText.textContent = wm.text;
  elEmoji.textContent = wm.emoji;
  elWind.textContent = current?.wind_speed_10m ?? "—";
  elHum.textContent = current?.relative_humidity_2m ?? "—";
  elTZ.textContent = tz ?? place?.timezone ?? "—";
  elUpd.textContent = new Date().toLocaleString();

  result.classList.remove("hidden");
}

// Отрисовка прогноза на 5 дней
function renderForecast(daily) {
  elForecast.innerHTML = "";
  if (!daily?.time?.length) return;

  const daysCount = Math.min(daily.time.length, 5);

  for (let i = 0; i < daysCount; i++) {
    const date = daily.time[i];
    const code = daily.weather_code?.[i];
    const tmax = daily.temperature_2m_max?.[i];
    const tmin = daily.temperature_2m_min?.[i];
    const wm = WEATHER[code] || { text: "—", emoji: "❔" };

    const div = document.createElement("div");
    div.className = "card-day";
    div.innerHTML = `
      <div class="date">${new Date(date).toLocaleDateString()}</div>
      <div class="emoji">${wm.emoji}</div>
      <div class="text">${wm.text}</div>
      <div class="temps">${Math.round(tmin)}° / ${Math.round(tmax)}°</div>
    `;
    elForecast.appendChild(div);
  }
}

// Показ/скрытие загрузки
function toggleLoading(v) {
  loader.classList.toggle("hidden", !v);
  if (v) result.classList.add("hidden");
}

// Показ ошибки
function showError(msg) {
  errorBox.textContent = msg;
  errorBox.classList.remove("hidden");
  result.classList.remove("hidden");
}

// Скрыть ошибку
function hideError() {
  errorBox.textContent = "";
  errorBox.classList.add("hidden");
}

// Авто-загрузка погоды для Bishkek при старте
loadByCity("Bishkek");

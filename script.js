// Weather App — data from Open-Meteo (free, no API key needed)
const form = document.getElementById("search-form");
const input = document.getElementById("city-input");
const button = document.getElementById("search-btn");
const statusEl = document.getElementById("status");
const result = document.getElementById("result");

// WMO weather codes -> [label, emoji]
const CONDITIONS = {
  0: ["Clear sky", "☀️"], 1: ["Mainly clear", "🌤️"], 2: ["Partly cloudy", "⛅"],
  3: ["Overcast", "☁️"], 45: ["Fog", "🌫️"], 48: ["Fog", "🌫️"],
  51: ["Light drizzle", "🌦️"], 53: ["Drizzle", "🌦️"], 55: ["Dense drizzle", "🌦️"],
  61: ["Light rain", "🌧️"], 63: ["Rain", "🌧️"], 65: ["Heavy rain", "🌧️"],
  71: ["Light snow", "🌨️"], 73: ["Snow", "❄️"], 75: ["Heavy snow", "❄️"],
  80: ["Rain showers", "🌦️"], 81: ["Rain showers", "🌧️"], 82: ["Violent showers", "⛈️"],
  95: ["Thunderstorm", "⛈️"], 96: ["Thunderstorm with hail", "⛈️"], 99: ["Thunderstorm with hail", "⛈️"],
};

function condition(code) {
  return CONDITIONS[code] || ["Unknown", "🌡️"];
}

function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.className = "status" + (isError ? " error" : "");
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Network error (" + response.status + ")");
  return response.json();
}

async function searchCity(city) {
  /* Ask for several matches: names like "Hyderabad" exist in more than one
     country, and taking result[0] blindly can show another city's weather.
     Among exact-name matches, pick the largest city by population
     (Hyderabad, India >> Hyderabad, Pakistan). */
  const geoUrl =
    "https://geocoding-api.open-meteo.com/v1/search?name=" +
    encodeURIComponent(city) + "&count=10&language=en&format=json";
  const geo = await fetchJson(geoUrl);
  if (!geo.results || geo.results.length === 0) {
    throw new Error('City "' + city + '" not found. Check the spelling and try again.');
  }
  const exact = geo.results.filter(
    (r) => r.name && r.name.toLowerCase() === city.toLowerCase()
  );
  const pool = exact.length ? exact : geo.results;
  return pool.slice().sort((a, b) => (b.population || 0) - (a.population || 0))[0];
}

async function fetchWeather(latitude, longitude) {
  const url =
    "https://api.open-meteo.com/v1/forecast?latitude=" + latitude +
    "&longitude=" + longitude +
    "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min" +
    /* Explicit units + the city's own timezone, so "current" temperature
       is in °C for that place, not the viewer's timezone. */
    "&temperature_unit=celsius&wind_speed_unit=kmh" +
    "&timezone=auto&forecast_days=6";
  return fetchJson(url);
}

function render(place, data) {
  const current = data.current;
  const [label, emoji] = condition(current.weather_code);

  document.getElementById("place").textContent =
    place.name +
    (place.admin1 ? ", " + place.admin1 : "") +
    (place.country ? ", " + place.country : "");
  document.getElementById("icon").textContent = emoji;
  /* Show the API value as-is (1 decimal), no rounding surprises. */
  document.getElementById("temperature").textContent =
    Number(current.temperature_2m).toFixed(1) + "°C";
  const updatedEl = document.getElementById("updated");
  if (updatedEl && current.time) {
    updatedEl.textContent =
      "Updated " + current.time.replace("T", " ") +
      (data.timezone ? " (" + data.timezone + ")" : "");
  }
  document.getElementById("condition").textContent = label;
  document.getElementById("humidity").textContent =
    current.relative_humidity_2m + "%";
  document.getElementById("wind").textContent =
    Math.round(current.wind_speed_10m) + " km/h";
  document.getElementById("feels").textContent =
    Math.round(current.apparent_temperature) + "°C";

  const forecastEl = document.getElementById("forecast");
  forecastEl.innerHTML = "";
  // Skip today (index 0), show the next 5 days
  for (let i = 1; i < data.daily.time.length; i++) {
    const day = document.createElement("div");
    day.className = "day";
    const date = new Date(data.daily.time[i] + "T00:00:00");
    const dayName = date.toLocaleDateString("en-IN", { weekday: "short" });
    const [, dayEmoji] = condition(data.daily.weather_code[i]);
    day.innerHTML =
      "<strong>" + dayName + "</strong>" +
      '<span class="d-icon">' + dayEmoji + "</span>" +
      Math.round(data.daily.temperature_2m_max[i]) + "° / " +
      Math.round(data.daily.temperature_2m_min[i]) + "°";
    forecastEl.appendChild(day);
  }

  result.classList.remove("hidden");
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const city = input.value.trim();
  if (!city) return;

  button.disabled = true;
  setStatus("Loading weather for " + city + "…");
  result.classList.add("hidden");

  try {
    const place = await searchCity(city);
    const data = await fetchWeather(place.latitude, place.longitude);
    render(place, data);
    setStatus("");
  } catch (error) {
    setStatus(error.message || "Something went wrong. Please try again.", true);
  } finally {
    button.disabled = false;
  }
});

/* --- Quick city chips --- */
document.querySelectorAll(".chip[data-city]").forEach((chip) => {
  chip.addEventListener("click", () => {
    input.value = chip.dataset.city;
    form.requestSubmit();
  });
});

/* --- PWA: install prompt + service worker --- */
let deferredInstall = null;
const installBtn = document.getElementById("installBtn");
const installHint = document.getElementById("installHint");
const installSteps = document.getElementById("installSteps");
const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
const ua = navigator.userAgent || "";
const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(ua);

/* Install button is ALWAYS visible (unless already installed).
   Chrome only fires beforeinstallprompt on Android/desktop when criteria
   are met; iPhone Chrome can never install — Safari is required there. */
function installInstructions() {
  if (isIOS) {
    return "iPhone lo Chrome nunchi install kadhu. <b>Safari</b> lo ee page open cheyyi → kinda <b>Share</b> (⬆) tap cheyyi → <b>Add to Home Screen</b> → <b>Add</b>. App icon home screen mida vastundi.";
  }
  if (isAndroid) {
    return "Chrome lo paina <b>⋮ menu</b> tap cheyyi → <b>Install app</b> leda <b>Add to Home screen</b> → <b>Install</b>. Option kanipinchakapothe page refresh chesi koncham sepu wait cheyyi.";
  }
  return "Chrome address bar right side <b>install icon</b> (⬇) click cheyyi, leda ⋮ menu → <b>Cast, save and share</b> → <b>Install page as app</b>.";
}
if (installSteps) installSteps.innerHTML = installInstructions();
if (isStandalone) {
  if (installBtn) installBtn.hidden = true;
  if (installHint) installHint.hidden = true;
} else if (installBtn) {
  installBtn.hidden = false;
}
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstall = e;
  if (installBtn) installBtn.hidden = false;
});
if (installBtn) {
  installBtn.addEventListener("click", async () => {
    if (deferredInstall) {
      deferredInstall.prompt();
      const choice = await deferredInstall.userChoice;
      deferredInstall = null;
      if (choice && choice.outcome === "accepted") installBtn.hidden = true;
    } else if (installHint) {
      installHint.hidden = false;
      installHint.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  });
}
window.addEventListener("appinstalled", () => {
  if (installBtn) installBtn.hidden = true;
  if (installHint) installHint.hidden = true;
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}

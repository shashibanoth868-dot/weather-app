// Weather App — data from Open-Meteo (free, no API key needed)
const form = document.getElementById("search-form");
const input = document.getElementById("city-input");
const button = document.getElementById("search-btn");
const locationBtn = document.getElementById("location-btn");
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
    "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,cloud_cover,precipitation,rain" +
    "&hourly=temperature_2m,weather_code,cloud_cover,precipitation_probability,precipitation" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max" +
    /* Explicit units + the city's own timezone, so "current" temperature
       is in °C for that place, not the viewer's timezone.
       past_days=7 gives last 7 days history in the same call. */
    "&temperature_unit=celsius&wind_speed_unit=kmh" +
    "&timezone=auto&past_days=7&forecast_days=6";

  const aqUrl =
    "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=" + latitude +
    "&longitude=" + longitude +
    "&current=us_aqi,european_aqi,pm2_5,pm10" +
    "&timezone=auto";

  /* Air quality is a bonus: if that API fails, weather still shows. */
  const [data, air] = await Promise.all([
    fetchJson(url),
    fetchJson(aqUrl).catch(() => null),
  ]);
  data.airQuality = air && air.current ? air.current : null;
  return data;
}

function fmtHour(iso) {
  const hour = Number(iso.slice(11, 13));
  const suffix = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return h12 + " " + suffix;
}

function fmtDay(isoDate) {
  const date = new Date(isoDate + "T00:00:00");
  return date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
}

const RAIN_CODES = [51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99];

function aqiCategory(aqi) {
  if (aqi == null) return ["Not available", ""];
  if (aqi <= 50) return ["Good 🟢", "Air is clean. Outdoor activities are fine."];
  if (aqi <= 100) return ["Moderate 🟡", "Air is okay. Sensitive people, take it easy outdoors."];
  if (aqi <= 150) return ["Unhealthy for sensitive groups 🟠", "Asthma/allergy unte mask better. Long outdoor exercise avoid cheyyi."];
  if (aqi <= 200) return ["Unhealthy 🔴", "Mask vesuko, outdoor exercise avoid cheyyi."];
  if (aqi <= 300) return ["Very unhealthy 🟣", "Bayataki velladam thagginchu, mask must."];
  return ["Hazardous ⚫", "Bayataki vellaku. Windows close chesi unchu."];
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

  /* Daily arrays include past 7 days + today + next 5 days.
     Find today's index from the current timestamp. */
  const todayStr = (current.time || "").slice(0, 10);
  let todayIdx = data.daily.time.indexOf(todayStr);
  if (todayIdx < 0) todayIdx = 7;

  const forecastEl = document.getElementById("forecast");
  forecastEl.innerHTML = "";
  for (let i = todayIdx + 1; i < Math.min(todayIdx + 6, data.daily.time.length); i++) {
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

  /* --- Last 7 days history --- */
  const historyEl = document.getElementById("history");
  historyEl.innerHTML = "";
  for (let i = todayIdx - 1; i >= Math.max(0, todayIdx - 7); i--) {
    const [dayLabel, dayEmoji] = condition(data.daily.weather_code[i]);
    const rainMm = data.daily.precipitation_sum ? data.daily.precipitation_sum[i] : null;
    const row = document.createElement("div");
    row.className = "history-row";
    row.innerHTML =
      "<span>" + dayEmoji + " <strong>" + fmtDay(data.daily.time[i]) + "</strong> · " + dayLabel + "</span>" +
      "<strong>" + Math.round(data.daily.temperature_2m_max[i]) + "° / " +
      Math.round(data.daily.temperature_2m_min[i]) + "°</strong>" +
      '<span class="rain">' + (rainMm == null ? "" : "🌧️ " + Number(rainMm).toFixed(1) + " mm") + "</span>";
    historyEl.appendChild(row);
  }

  /* --- Hourly analysis --- */
  const hourly = data.hourly || { time: [] };
  const nowIso = current.time || "";
  const nowHour = Number(nowIso.slice(11, 13)) || 0;
  const hours = hourly.time.map((time, i) => ({
    time,
    temp: hourly.temperature_2m[i],
    code: hourly.weather_code[i],
    cloud: hourly.cloud_cover ? hourly.cloud_cover[i] : null,
    rainProb: hourly.precipitation_probability ? hourly.precipitation_probability[i] : null,
    precip: hourly.precipitation ? hourly.precipitation[i] : null,
  }));
  const future = hours.filter((h) => h.time > nowIso).slice(0, 24);
  const isRainHour = (h) =>
    RAIN_CODES.includes(h.code) || (h.precip != null && h.precip >= 0.2) ||
    (h.rainProb != null && h.rainProb >= 50);
  const maybeRainHour = (h) => isRainHour(h) || (h.rainProb != null && h.rainProb >= 30);
  const isCloudyHour = (h) =>
    (h.cloud != null && h.cloud >= 60) || h.code === 2 || h.code === 3;

  /* Today morning (5 AM) to now; before 5 AM show midnight to now. */
  const startHour = nowHour >= 5 ? 5 : 0;
  const hourlyEl = document.getElementById("hourly");
  hourlyEl.innerHTML = "";
  hours
    .filter((h) => h.time.slice(0, 10) === todayStr &&
      Number(h.time.slice(11, 13)) >= startHour &&
      Number(h.time.slice(11, 13)) <= nowHour)
    .forEach((h) => {
      const [, hourEmoji] = condition(h.code);
      const el = document.createElement("div");
      el.className = "hour" + (Number(h.time.slice(11, 13)) === nowHour ? " now" : "");
      el.innerHTML =
        "<strong>" + fmtHour(h.time) + "</strong>" +
        '<span class="d-icon">' + hourEmoji + "</span>" +
        Number(h.temp).toFixed(1) + "°";
      hourlyEl.appendChild(el);
    });
  if (!hourlyEl.children.length) {
    hourlyEl.innerHTML = '<p class="section-note">Hourly data not available.</p>';
  }

  /* --- Cloudy when / rain when / umbrella --- */
  const cloudyNow = isCloudyHour({ cloud: current.cloud_cover, code: current.weather_code });
  const firstCloudy = future.find(isCloudyHour);
  const firstClearAfterCloud = cloudyNow ? future.find((h) => !isCloudyHour(h)) : null;
  document.getElementById("cloud-info").textContent = cloudyNow
    ? "Cloudy now" + (firstClearAfterCloud ? ", clear by " + fmtHour(firstClearAfterCloud.time) : "")
    : firstCloudy
      ? "Around " + fmtHour(firstCloudy.time) +
        (firstCloudy.time.slice(0, 10) !== todayStr ? " tomorrow" : "")
      : "No heavy clouds in next 24 hrs";

  const rainingNow = RAIN_CODES.includes(current.weather_code) ||
    (current.precipitation != null && current.precipitation > 0);
  const firstRain = future.find(isRainHour);
  const firstMaybeRain = future.find(maybeRainHour);
  const maxRainProb = future.reduce(
    (max, h) => Math.max(max, h.rainProb == null ? 0 : h.rainProb), 0);
  document.getElementById("rain-info").textContent = rainingNow
    ? "Raining now 🌧️"
    : firstRain
      ? "Around " + fmtHour(firstRain.time) +
        (firstRain.time.slice(0, 10) !== todayStr ? " tomorrow" : "") +
        (firstRain.rainProb != null ? " (" + firstRain.rainProb + "% chance)" : "")
      : firstMaybeRain
        ? "Small chance around " + fmtHour(firstMaybeRain.time) +
          " (" + firstMaybeRain.rainProb + "%)"
        : "No rain expected in next 24 hrs";

  const umbrellaNeeded = rainingNow || future.slice(0, 12).some(isRainHour);
  const umbrellaMaybe = !umbrellaNeeded && future.slice(0, 12).some(maybeRainHour);
  document.getElementById("umbrella-info").textContent = umbrellaNeeded
    ? "Yes, carry umbrella ☂️"
    : umbrellaMaybe
      ? "Better carry a small one"
      : "No need today ✅";

  /* --- Air quality --- */
  const air = data.airQuality;
  const [aqiLabel, aqiAdvice] = aqiCategory(air ? air.us_aqi : null);
  document.getElementById("aqi").textContent =
    air && air.us_aqi != null ? Math.round(air.us_aqi) + " · " + aqiLabel : "—";
  document.getElementById("pm25").textContent =
    air && air.pm2_5 != null ? Number(air.pm2_5).toFixed(1) + " µg/m³" : "—";
  document.getElementById("pm10").textContent =
    air && air.pm10 != null ? Number(air.pm10).toFixed(1) + " µg/m³" : "—";
  document.getElementById("aqi-note").textContent = air
    ? aqiAdvice
    : "Air quality data is not available for this place right now.";

  /* --- AI summary (smart advice generated from live data) --- */
  const feels = Math.round(current.apparent_temperature);
  const todayMax = Math.round(data.daily.temperature_2m_max[todayIdx]);
  const todayMin = Math.round(data.daily.temperature_2m_min[todayIdx]);
  const clothing =
    feels >= 34 ? "Light cotton clothes vesuko, water ekkuva tagu. Heat ekkuva undi."
    : feels >= 28 ? "Light clothes saripothayi. Bayataki velthe cap/sunscreen use cheyyi."
    : feels >= 21 ? "Normal clothes comfortable ga untayi."
    : feels >= 15 ? "Light jacket leda hoodie vesuko, koncham challaga untundi."
    : "Warm jacket must. Challaga undi, ears/ hands cover cheyyi.";

  /* Best upcoming time: comfortable temp, low rain chance. */
  const candidates = future.filter((h) => {
    const hour = Number(h.time.slice(11, 13));
    return hour >= 6 && hour <= 21;
  });
  let best = null;
  let bestScore = Infinity;
  candidates.forEach((h) => {
    const score = Math.abs(h.temp - 24) + (h.rainProb || 0) / 5 + (isRainHour(h) ? 50 : 0);
    if (score < bestScore) { bestScore = score; best = h; }
  });
  const bestTimeText = best
    ? fmtHour(best.time) + (best.time.slice(0, 10) !== todayStr ? " tomorrow" : " today") +
      " (" + Number(best.temp).toFixed(0) + "°C)"
    : "—";

  document.getElementById("summary").textContent =
    place.name + " lo ippudu " + Number(current.temperature_2m).toFixed(1) + "°C, " +
    label.toLowerCase() + ". Ee roju " + todayMin + "°–" + todayMax + "°C untundi. " +
    (rainingNow
      ? "Ippudu varsham padutundi, bayataki velthe umbrella must."
      : firstRain
        ? "Varsham " + fmtHour(firstRain.time) + " ki vache chance undi."
        : "Next 24 hours lo varsham chance takkuva (" + maxRainProb + "% max).");

  const adviceItems = [
    "☂️ Umbrella: " + (umbrellaNeeded ? "carry cheyyi, varsham chance undi."
      : umbrellaMaybe ? "small umbrella unte better."
      : "avasaram ledhu."),
    "👕 Clothing: " + clothing,
    "🕐 Best time bayataki velladaniki: " + bestTimeText + ".",
  ];
  if (air && air.us_aqi != null && air.us_aqi > 100) {
    adviceItems.push("😷 Air quality: AQI " + Math.round(air.us_aqi) + " — mask vesuko.");
  }
  if (current.wind_speed_10m >= 30) {
    adviceItems.push("💨 Wind ekkuva (" + Math.round(current.wind_speed_10m) + " km/h) — bike travel careful.");
  }
  const adviceEl = document.getElementById("advice");
  adviceEl.innerHTML = "";
  adviceItems.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    adviceEl.appendChild(li);
  });

  result.classList.remove("hidden");
}

async function reverseGeocode(latitude, longitude) {
  /* Free, no-key reverse geocoding to turn GPS coordinates into a
     readable place name. If it fails, weather still shows as
     "Current location" — the forecast only needs the coordinates. */
  try {
    const url =
      "https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=" +
      latitude + "&longitude=" + longitude + "&localityLanguage=en";
    const data = await fetchJson(url);
    return {
      name: data.city || data.locality || "Current location",
      admin1: data.principalSubdivision || "",
      country: data.countryName || "",
      latitude,
      longitude,
    };
  } catch (_) {
    return { name: "Current location", admin1: "", country: "", latitude, longitude };
  }
}

function setLoading(isLoading) {
  button.disabled = isLoading;
  if (locationBtn) locationBtn.disabled = isLoading;
}

async function loadCurrentLocation({ auto = false } = {}) {
  if (!("geolocation" in navigator)) {
    setStatus(
      "Location is not supported in this browser. Search a city instead.",
      true
    );
    if (auto) loadDefaultCity("Location is not supported in this browser.");
    return;
  }

  setLoading(true);
  setStatus("📍 Getting your current location…");
  result.classList.add("hidden");

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      try {
        const { latitude, longitude } = position.coords;
        setStatus("Loading weather for your current location…");
        const [place, data] = await Promise.all([
          reverseGeocode(latitude, longitude),
          fetchWeather(latitude, longitude),
        ]);
        render(place, data);
        setStatus("📍 Showing weather for your current location.");
      } catch (error) {
        setStatus(error.message || "Could not load your location weather. Please try again.", true);
        if (auto) loadDefaultCity(error.message || "Could not load your location weather.");
      } finally {
        setLoading(false);
      }
    },
    (error) => {
      setLoading(false);
      /* Denied / unavailable / timeout: don't block the app.
         Explain plainly and fall back to a default city on first load,
         so search and chips remain fully usable. */
      const message =
        error && error.code === error.PERMISSION_DENIED
          ? "Location permission denied. Tap 📍 My Location and allow location to see your area's weather."
          : "Could not get your current location. Tap 📍 My Location to try again.";
      setStatus(message, true);
      if (auto) loadDefaultCity(message);
    },
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
  );
}

async function loadDefaultCity(message) {
  try {
    const place = await searchCity("Hyderabad");
    const data = await fetchWeather(place.latitude, place.longitude);
    render(place, data);
    if (message) setStatus(message + " Showing Hyderabad for now — search any city above.", true);
  } catch (_) {
    /* Keep the location message already shown; search still works. */
  }
}

if (locationBtn) {
  locationBtn.addEventListener("click", () => loadCurrentLocation());
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const city = input.value.trim();
  if (!city) return;

  setLoading(true);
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
    setLoading(false);
  }
});

/* --- Quick city chips --- */
document.querySelectorAll(".chip[data-city]").forEach((chip) => {
  chip.addEventListener("click", () => {
    input.value = chip.dataset.city;
    form.requestSubmit();
  });
});

/* On first load, ask for location permission and show current
   location weather automatically. If denied, Hyderabad is shown
   as a fallback and search remains available. */
loadCurrentLocation({ auto: true });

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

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
    "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,precipitation,rain" +
    "&hourly=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,cloud_cover,precipitation_probability,precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index,soil_moisture_0_to_1cm" +
    "&minutely_15=temperature_2m,precipitation,rain,weather_code" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,sunrise,sunset,uv_index_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant" +
    /* Explicit units + the city's own timezone, so "current" temperature
       is in °C for that place, not the viewer's timezone.
       past_days=7 gives last 7 days history in the same call. */
    "&temperature_unit=celsius&wind_speed_unit=kmh" +
    "&timezone=auto&past_days=7&forecast_days=14";

  const aqUrl =
    "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=" + latitude +
    "&longitude=" + longitude +
    "&current=us_aqi,european_aqi,pm2_5,pm10,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen" +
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
  for (let i = todayIdx; i < Math.min(todayIdx + 14, data.daily.time.length); i++) {
    const [dayLabel, dayEmoji] = condition(data.daily.weather_code[i]);
    const row = document.createElement("div");
    row.className = "history-row forecast-row";
    const prob = data.daily.precipitation_probability_max ? data.daily.precipitation_probability_max[i] : null;
    const rainMm = data.daily.precipitation_sum ? data.daily.precipitation_sum[i] : null;
    row.innerHTML =
      "<span>" + dayEmoji + " <strong>" + (i===todayIdx?"Today":fmtDay(data.daily.time[i])) + "</strong> · " + dayLabel + "</span>" +
      "<strong>" + Math.round(data.daily.temperature_2m_min[i]) + "° / " + Math.round(data.daily.temperature_2m_max[i]) + "°C</strong>" +
      '<span class="rain">' + (prob==null?"":"🌧️ "+prob+"%") + (rainMm==null?"":" · "+Number(rainMm).toFixed(1)+" mm") + "</span>";
    forecastEl.appendChild(row);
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

  renderExtra(place, data, {future, hours, todayIdx, todayStr, rainingNow, umbrellaNeeded, umbrellaMaybe, firstRain, best});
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


/* ===== Extra features: rain prediction, alerts, map, saved places,
   recommendations, travel, farming, health ===== */
let currentPlace = null;
let currentOverlay = "rain";

function windDirText(deg) {
  if (deg == null || isNaN(deg)) return "—";
  const dirs = ["N","NE","E","SE","S","SW","W","NW"];
  return dirs[Math.round(deg / 45) % 8] + " (" + Math.round(deg) + "°)";
}
function uvText(uv) {
  if (uv == null || isNaN(uv)) return "—";
  const cat = uv < 3 ? "Low" : uv < 6 ? "Moderate" : uv < 8 ? "High" : uv < 11 ? "Very high" : "Extreme";
  return Number(uv).toFixed(1) + " · " + cat;
}
function fmtTime(iso) {
  if (!iso) return "—";
  const h = Number(iso.slice(11, 13)), m = iso.slice(14, 16);
  const suffix = h >= 12 ? "PM" : "AM";
  return (h % 12 === 0 ? 12 : h % 12) + ":" + m + " " + suffix;
}
function setList(id, items) {
  const el = document.getElementById(id);
  if (!el) return;
  el.innerHTML = "";
  items.forEach((t) => { const li = document.createElement("li"); li.textContent = t; el.appendChild(li); });
}

/* Pure helpers (also unit-tested with mock data) */
function rainWindows(minutely, nowIso, hourlyProb) {
  const windows = [15, 30, 60, 120];
  const times = (minutely && minutely.time) || [];
  const precip = (minutely && (minutely.precipitation || minutely.rain)) || [];
  const upcoming = times.map((t, i) => ({ t, mm: precip[i] || 0 })).filter((x) => x.t >= nowIso);
  return windows.map((mins) => {
    const n = mins / 15;
    const slice = upcoming.slice(0, n);
    const mm = slice.reduce((s, x) => s + x.mm, 0);
    let prob;
    if (slice.length) {
      prob = mm >= 2 ? 95 : mm >= 1 ? 90 : mm >= 0.5 ? 80 : mm >= 0.2 ? 65 : mm > 0 ? 45 : Math.min(hourlyProb || 0, 25);
    } else {
      prob = hourlyProb || 0; /* fallback: hourly probability */
    }
    return { mins, mm: Math.round(mm * 10) / 10, prob: Math.round(prob), hasData: slice.length > 0 };
  });
}
function buildAlerts(data, ctx) {
  const alerts = [];
  const future = ctx.future || [];
  const daily = data.daily, ti = ctx.todayIdx;
  if (future.some((h) => [95,96,99].includes(h.code)) || [95,96,99].includes(data.current.weather_code))
    alerts.push("⛈️ Thunderstorm expected in next 24 hours — bayata unte safe place ki vellu, chetla kinda nilabadaku.");
  const maxHourRain = Math.max(0, ...future.map((h) => h.precip || 0));
  const todayRain = daily.precipitation_sum ? daily.precipitation_sum[ti] : 0;
  if (maxHourRain >= 7.6 || todayRain >= 64.5)
    alerts.push("🌧️ Heavy rainfall alert — waterlogging undachu, travel careful ga cheyyi.");
  const next3Rain = [0,1,2].reduce((s,k)=>s+((daily.precipitation_sum||[])[ti+k]||0),0);
  if (todayRain >= 100 || next3Rain >= 180)
    alerts.push("🌊 Flood risk high — low-lying areas avoid cheyyi. (Estimate only, official warning kosam local news chudu.)");
  const maxTemp = daily.temperature_2m_max[ti];
  const hotDays = [0,1,2].filter((k)=>(daily.temperature_2m_max[ti+k]||0) >= 40).length;
  if (maxTemp >= 40 || hotDays >= 2)
    alerts.push("🔥 Heatwave alert — " + Math.round(maxTemp) + "°C varaku vellachu. Water ekkuva tagu, afternoon bayataki vellaku.");
  const maxGust = Math.max(data.current.wind_gusts_10m || 0, ...(future.map((h)=>h.gust||0)));
  if (maxGust >= 60 || (data.current.wind_speed_10m||0) >= 40)
    alerts.push("💨 Strong wind alert — gusts " + Math.round(maxGust) + " km/h varaku. Bike travel careful, loose items secure cheyyi.");
  return alerts;
}

function renderExtra(place, data, ctx) {
  currentPlace = place;
  const current = data.current, daily = data.daily, ti = ctx.todayIdx;
  const future = ctx.future || [];
  // enrich future with gust/uv/humidity for alerts/travel
  const hourly = data.hourly || {};
  ctx.future.forEach((h) => {
    const i = hourly.time ? hourly.time.indexOf(h.time) : -1;
    if (i >= 0) {
      h.gust = hourly.wind_gusts_10m ? hourly.wind_gusts_10m[i] : null;
      h.uv = hourly.uv_index ? hourly.uv_index[i] : null;
      h.humidity = hourly.relative_humidity_2m ? hourly.relative_humidity_2m[i] : null;
      h.wind = hourly.wind_speed_10m ? hourly.wind_speed_10m[i] : null;
      h.soil = hourly.soil_moisture_0_to_1cm ? hourly.soil_moisture_0_to_1cm[i] : null;
    }
  });

  const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
  set("minmax", Math.round(daily.temperature_2m_min[ti]) + "° / " + Math.round(daily.temperature_2m_max[ti]) + "°C");
  const todayProb = daily.precipitation_probability_max ? daily.precipitation_probability_max[ti] : null;
  set("rain-prob", todayProb == null ? "—" : todayProb + "%");
  set("wind-dir", windDirText(current.wind_direction_10m));
  set("uv", uvText(daily.uv_index_max ? daily.uv_index_max[ti] : null));
  set("sunrise", fmtTime(daily.sunrise ? daily.sunrise[ti] : null));
  set("sunset", fmtTime(daily.sunset ? daily.sunset[ti] : null));

  /* Alerts */
  const alerts = buildAlerts(data, ctx);
  const alertsBox = document.getElementById("alerts-box");
  if (alertsBox) alertsBox.classList.toggle("hidden", alerts.length === 0);
  setList("alerts", alerts);

  /* AI rain prediction 15/30/60/120 */
  const hourlyProb = future.length && future[0].rainProb != null ? future[0].rainProb : (todayProb || 0);
  const wins = rainWindows(data.minutely_15, current.time || "", hourlyProb);
  const rp = document.getElementById("rain-prediction");
  if (rp) {
    rp.innerHTML = "";
    wins.forEach((w) => {
      const d = document.createElement("div");
      d.className = "info-tile";
      const verdict = w.prob >= 60 ? "Varsham chance ekkuva 🌧️" : w.prob >= 35 ? "Chance undi 🌦️" : "Varsham chance takkuva ✅";
      d.innerHTML = "<span>Next " + w.mins + " min</span><strong>" + w.prob + "% · " + verdict + "</strong>" +
        (w.hasData ? '<span class="rain">' + w.mm + " mm expected</span>" : '<span class="rain">hourly estimate</span>');
      rp.appendChild(d);
    });
  }

  /* Hourly forecast next 24 */
  const hf = document.getElementById("hourly-forecast");
  if (hf) {
    hf.innerHTML = "";
    future.slice(0, 24).forEach((h) => {
      const [, e] = condition(h.code);
      const el = document.createElement("div");
      el.className = "hour";
      el.innerHTML = "<strong>" + fmtHour(h.time) + "</strong>" + '<span class="d-icon">' + e + "</span>" +
        Number(h.temp).toFixed(0) + "°" + '<span class="rain">🌧️ ' + (h.rainProb == null ? "—" : h.rainProb + "%") + "</span>";
      hf.appendChild(el);
    });
  }

  /* Recommendations */
  const feels = Math.round(current.apparent_temperature);
  const uv = daily.uv_index_max ? daily.uv_index_max[ti] : null;
  setList("recommendations", [
    "👕 Clothes: " + (feels >= 34 ? "light cotton, loose clothes. Water bottle carry cheyyi." : feels >= 28 ? "light clothes saripothayi." : feels >= 21 ? "normal clothes comfortable." : feels >= 15 ? "light jacket / hoodie." : "warm jacket must."),
    "☂️ Umbrella: " + (ctx.umbrellaNeeded ? "carry cheyyi." : ctx.umbrellaMaybe ? "small umbrella unte better." : "avasaram ledhu."),
    "🏃 Outdoor: " + (ctx.rainingNow ? "varsham padutundi, indoor better." : feels >= 38 ? "heat ekkuva, morning/evening matrame bayataki vellu." : "bayata activities ki okay."),
    uv != null && uv >= 6 ? "🧴 Sunscreen: UV " + Number(uv).toFixed(0) + " high — sunscreen + cap use cheyyi." : "🧴 Sunscreen: UV takkuva, avasaram lekapovachu.",
  ]);

  /* Travel planner: score next 24h */
  const scored = future.map((h) => ({
    h, score: Math.abs(h.temp - 24) + (h.rainProb || 0) / 4 + Math.max(0, (h.gust || 0) - 30) / 2 + (RAIN_CODES.includes(h.code) ? 60 : 0),
  })).sort((a, b) => a.score - b.score);
  const best3 = scored.slice(0, 3).sort((a,b)=>a.h.time.localeCompare(b.h.time));
  const worst = scored[scored.length - 1];
  setList("travel", [
    "✅ Best travel times: " + best3.map((x) => fmtHour(x.h.time) + (x.h.time.slice(0,10)!==ctx.todayStr?" tomorrow":"") + " (" + Math.round(x.h.temp) + "°C, rain " + (x.h.rainProb||0) + "%)").join(" · "),
    worst ? "⚠️ Avoid if possible: " + fmtHour(worst.h.time) + " (" + Math.round(worst.h.temp) + "°C, rain " + (worst.h.rainProb||0) + "%)" : "⚠️ No risky time in next 24 hrs.",
    (current.wind_speed_10m >= 30 ? "💨 Wind ekkuva undi — bike/highway travel careful." : "🛣️ Road weather normal ga undi."),
  ]);

  /* Farming */
  const rain7 = Array.from({length:7},(_,k)=>(daily.precipitation_sum||[])[ti+k]||0).reduce((a,b)=>a+b,0);
  const rain3 = Array.from({length:3},(_,k)=>(daily.precipitation_sum||[])[ti+k]||0).reduce((a,b)=>a+b,0);
  const soil = future.find((h)=>h.soil!=null);
  const maxT7 = Math.max(...Array.from({length:7},(_,k)=>daily.temperature_2m_max[ti+k]||0));
  setList("farming", [
    "🌧️ Next 7 days rain: " + rain7.toFixed(1) + " mm · next 3 days: " + rain3.toFixed(1) + " mm.",
    "💧 Irrigation: " + (rain3 >= 20 ? "varsham vastundi, irrigation aapu / thagginchu." : rain3 >= 5 ? "koncham varsham undi, soil moisture chusi water ivvu." : "varsham takkuva — crop ki water ivvalsina avasaram undachu."),
    soil ? "🌱 Soil moisture (top layer): " + Number(soil.soil).toFixed(2) + " m³/m³." : "🌱 Soil moisture data available ledhu ee area ki.",
    "⚠️ Crop risk: " + (rain7 >= 100 ? "heavy rain — waterlogging / disease risk, drainage check cheyyi." : maxT7 >= 40 ? "heat stress risk — morning/evening irrigation better." : current.relative_humidity_2m >= 85 ? "humidity ekkuva — fungal disease risk, crop observe cheyyi." : "pedda risk em ledhu ippatiki."),
  ]);

  /* Health */
  const air = data.airQuality;
  const pollenVals = air ? ["alder_pollen","birch_pollen","grass_pollen","mugwort_pollen","olive_pollen","ragweed_pollen"].map((k)=>air[k]).filter((v)=>v!=null) : [];
  const pollen = pollenVals.length ? Math.max(...pollenVals) : null;
  setList("health", [
    "🌫️ AQI: " + (air && air.us_aqi != null ? Math.round(air.us_aqi) + " — " + (air.us_aqi > 150 ? "bayata exercise avoid, mask must." : air.us_aqi > 100 ? "sensitive vallu mask vesukondi." : "outdoor okay.") : "data available ledhu."),
    "🔥 Heat: feels like " + feels + "°C — " + (feels >= 38 ? "heatstroke risk, shade lo undu, water tagu." : feels >= 32 ? "water ekkuva tagu." : "normal."),
    "☀️ UV: " + uvText(uv) + (uv != null && uv >= 6 ? " — sunscreen, cap, sunglasses." : "."),
    pollen != null ? "🌼 Pollen: " + pollen.toFixed(0) + " grains/m³ — " + (pollen >= 50 ? "allergy unte mask / medicine ready ga unchu." : "takkuva undi.") : "🌼 Pollen: ee area ki data available ledhu (Europe matrame Open-Meteo pollen istundi).",
  ]);

  updateMap(place);
  renderSaved();
}

function updateMap(place) {
  const lat = place.latitude, lon = place.longitude;
  const frame = document.getElementById("weather-map");
  const link = document.getElementById("map-link");
  if (lat == null || lon == null) return;
  const src = "https://embed.windy.com/embed2.html?lat=" + lat + "&lon=" + lon +
    "&detailLat=" + lat + "&detailLon=" + lon + "&width=650&height=450&zoom=7&level=surface&overlay=" +
    currentOverlay + "&product=ecmwf&menu=&message=true&marker=true&calendar=now&pressure=&type=map&location=coordinates&detail=&metricWind=km%2Fh&metricTemp=%C2%B0C&radarRange=-1";
  if (frame) frame.src = src;
  if (link) link.href = "https://www.windy.com/?" + currentOverlay + "," + lat + "," + lon + ",7";
}
document.querySelectorAll(".map-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    currentOverlay = chip.dataset.overlay;
    if (currentPlace) updateMap(currentPlace);
  });
});

/* Saved locations (localStorage) */
const SAVED_KEY = "weatherSavedLocations";
function getSaved() { try { return JSON.parse(localStorage.getItem(SAVED_KEY)) || []; } catch (_) { return []; } }
function renderSaved() {
  const box = document.getElementById("saved-locations");
  if (!box) return;
  const saved = getSaved();
  box.innerHTML = saved.length ? "" : '<span class="section-note">No saved cities yet.</span>';
  saved.forEach((s, idx) => {
    const wrap = document.createElement("span");
    wrap.className = "saved-item";
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "chip"; btn.textContent = "⭐ " + s.name;
    btn.addEventListener("click", async () => {
      setLoading(true); setStatus("Loading weather for " + s.name + "…");
      try { render(s, await fetchWeather(s.latitude, s.longitude)); setStatus(""); }
      catch (e) { setStatus(e.message || "Could not load weather.", true); }
      finally { setLoading(false); }
    });
    const del = document.createElement("button");
    del.type = "button"; del.className = "chip del-chip"; del.textContent = "✕"; del.title = "Remove " + s.name;
    del.addEventListener("click", () => {
      const list = getSaved(); list.splice(idx, 1);
      localStorage.setItem(SAVED_KEY, JSON.stringify(list)); renderSaved();
    });
    wrap.appendChild(btn); wrap.appendChild(del); box.appendChild(wrap);
  });
}
const saveBtn = document.getElementById("save-location-btn");
if (saveBtn) saveBtn.addEventListener("click", () => {
  if (!currentPlace || currentPlace.latitude == null) { setStatus("Munḍu oka city load cheyyi, tarvata save cheyyi.", true); return; }
  const list = getSaved();
  if (!list.some((s) => Math.abs(s.latitude-currentPlace.latitude)<0.01 && Math.abs(s.longitude-currentPlace.longitude)<0.01)) {
    list.push({ name: currentPlace.name, admin1: currentPlace.admin1||"", country: currentPlace.country||"", latitude: currentPlace.latitude, longitude: currentPlace.longitude });
    localStorage.setItem(SAVED_KEY, JSON.stringify(list));
  }
  renderSaved(); setStatus("⭐ " + currentPlace.name + " saved.");
});
renderSaved();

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

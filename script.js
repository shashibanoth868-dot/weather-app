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
  const geoUrl =
    "https://geocoding-api.open-meteo.com/v1/search?name=" +
    encodeURIComponent(city) + "&count=1&language=en&format=json";
  const geo = await fetchJson(geoUrl);
  if (!geo.results || geo.results.length === 0) {
    throw new Error('City "' + city + '" not found. Check the spelling and try again.');
  }
  return geo.results[0];
}

async function fetchWeather(latitude, longitude) {
  const url =
    "https://api.open-meteo.com/v1/forecast?latitude=" + latitude +
    "&longitude=" + longitude +
    "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min" +
    "&timezone=auto&forecast_days=6";
  return fetchJson(url);
}

function render(place, data) {
  const current = data.current;
  const [label, emoji] = condition(current.weather_code);

  document.getElementById("place").textContent =
    place.name + (place.country ? ", " + place.country : "");
  document.getElementById("icon").textContent = emoji;
  document.getElementById("temperature").textContent =
    Math.round(current.temperature_2m) + "°C";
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

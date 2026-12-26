# Weather App 🌤️

A simple weather app built with HTML, CSS and JavaScript. Search any city and see its live weather and a 14-day forecast.

Built by **Banoth Shashikanth** while learning web development.

## Features

- Current location weather automatically on load (asks location permission; falls back to Hyderabad if denied)
- 📍 My Location button to reload weather for where you are
- Search weather by city name
- Current temperature, weather condition, humidity, wind speed and "feels like" temperature
- 14-day forecast with daily high/low temperatures
- Last 7 days weather history (high/low, condition, rain in mm)
- Today hourly temperature, morning to now
- Air quality (US AQI, PM2.5, PM10) from Open-Meteo Air Quality API
- When it will be cloudy, when rain is expected, and umbrella advice
- 🤖 AI Summary — smart advice generated from live data (umbrella, clothing, best time to go out, mask/wind warnings)
- 🌧️ AI rain prediction for next 15 / 30 / 60 / 120 minutes (15-minute forecast data where available, hourly fallback)
- ⚠️ Smart alerts: heavy rain, thunderstorm, heatwave, strong wind, flood risk (estimates, not official warnings)
- Hourly forecast (next 24 hours) and 14-day forecast with min/max + rain probability
- Humidity, wind speed + direction, UV index, sunrise / sunset
- 🗺️ Weather map (Windy rain radar / clouds / wind / temperature)
- ⭐ Multiple saved locations (localStorage)
- 🤖 AI daily recommendations (clothes, umbrella, outdoor, sunscreen)
- 🧳 Travel planner (best / avoid travel times), 🌾 Farming assistant (rain, irrigation, soil moisture, crop risk), ❤️ Health assistant (AQI, heat, UV, pollen where available)
- Loading state while data is fetched
- Friendly error messages (city not found, network problems)
- Responsive design — works on mobile and desktop

## How to Run

1. Download or clone this repository.
2. Open `index.html` in any web browser. That's it — no build step needed.

Or host it free with **GitHub Pages**: repository **Settings → Pages → Branch: `main`** → Save. GitHub gives you a live link in a minute or two.

## API Used

Weather data comes from the free [Open-Meteo API](https://open-meteo.com/) — no API key required:

- City search: `https://geocoding-api.open-meteo.com/v1/search`
- Weather + forecast: `https://api.open-meteo.com/v1/forecast`
- Air quality: `https://air-quality-api.open-meteo.com/v1/air-quality`

## What I Practised

- Fetching data from a real API with `fetch` and `async/await`
- Handling loading and error states
- Updating the DOM from JSON data
- Responsive CSS with grid and media queries

## Install as a Mobile App (PWA)

Live: https://shashibanoth868-dot.github.io/weather-app/

- **Android (Chrome):** open the live link → tap **Install app**, or ⋮ menu → **Install app / Add to Home screen**.
- **iPhone:** Chrome on iPhone cannot install web apps. Open the link in **Safari** → **Share** → **Add to Home Screen** → **Add**. The Weather icon appears on the home screen and opens full-screen.

The app shell is cached for offline opening; live weather always needs internet (Open-Meteo API).

Regenerate PNG icons with `python3 tools/make_icons.py`.

Note: pollen data from Open-Meteo is Europe-only, so it shows as unavailable in India. Minutely (15-min) data availability varies by region/model; the app falls back to hourly rain probability. Alerts are estimates from forecast data, not official government warnings.

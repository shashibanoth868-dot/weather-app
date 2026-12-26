# Weather App 🌤️

A simple weather app built with HTML, CSS and JavaScript. Search any city and see its live weather and a 5-day forecast.

Built by **Banoth Shashikanth** while learning web development.

## Features

- Current location weather automatically on load (asks location permission; falls back to Hyderabad if denied)
- 📍 My Location button to reload weather for where you are
- Search weather by city name
- Current temperature, weather condition, humidity, wind speed and "feels like" temperature
- 5-day forecast with daily high/low temperatures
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

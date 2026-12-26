# WeatherMind AI 🌦️

Premium AI-powered weather intelligence web app — an in-place upgrade of this
repository's weather app (same repo, same live URL).

**Live:** https://shashibanoth868-dot.github.io/weather-app/

Built by **Banoth Shashikanth** while learning web development.

## Features (12 sections)

1. **Overview** — live current weather, dynamic weather background, glassmorphism
   tiles (humidity, wind + direction, pressure, visibility, UV, cloud cover,
   rain chance, sunrise/sunset), 24-hour chart, AI summary, last-7-days history
2. **AI Rain Prediction** — next 15/30/60/120 minutes with progress ring,
   expected mm, intensity, confidence and a 4-hour rain timeline chart
3. **Hourly Forecast** — next 24 hours + today morning→now
4. **14-Day Forecast** — min/max temperature chart + daily rain probability
5. **Smart Alerts** — heavy rain, thunderstorm, strong wind, heatwave, flood
   risk and extreme temperature, with severity colours, per-type toggles,
   alert history and optional browser notifications
6. **AI Recommendations** — clothes, umbrella, outdoor suitability, best time,
   sun protection, hydration
7. **Travel Planner** — from/to/date/departure/duration, route weather
   (origin, mid-route, destination), recommended + alternative departure times
8. **Farming Assistant** — crop selector (rice/wheat/maize/cotton/vegetables),
   rainfall, irrigation advice, soil-moisture estimate, crop-weather risks
9. **Health & AQI** — US AQI, PM2.5/PM10, UV, pollen (Europe-only in source),
   heat exposure, outdoor-activity advice
10. **Weather Maps** — Windy interactive map: rain radar, clouds, temperature,
    wind, pressure layers
11. **Saved Locations** — save, switch and compare live weather between cities
12. **Settings** — light/dark/auto theme, °C/°F, km/h/mph, notifications, install

Plus: collapsible sidebar, city search, current-location detection, quick
cities, fully responsive (desktop/tablet/mobile), installable PWA with
offline app shell.

## Honesty notes

- All weather shown is **live data from [Open-Meteo](https://open-meteo.com)**
  (free, no API key). No fake live data, no sample weather.
- “AI” features are **experimental rule-based estimates** computed in the
  browser from the live forecast — no trained machine-learning model is
  connected, and they are labelled as such in the UI.
- Alerts are forecast-threshold estimates, **not** official government warnings.
- Soil moisture is a forecast-model estimate, not a field sensor reading.
- Pollen data is Europe-only in the source API and labelled unavailable elsewhere.

## Tech

Vanilla HTML/CSS/JavaScript (no build step, works on GitHub Pages), canvas
charts, SVG progress ring, PWA manifest + service worker. Weather API calls
are network-only in the service worker so temperatures are never stale.

## Run locally

Open `index.html` in Chrome, or serve the folder:

```bash
python3 -m http.server 8000
# http://localhost:8000
```

## Install on phone

- **Android (Chrome):** open the live link → Install app / ⋮ → Add to Home screen
- **iPhone (Safari):** open the live link → Share → Add to Home Screen

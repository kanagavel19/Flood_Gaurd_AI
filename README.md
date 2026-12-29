# FloodGuard AI – Intelligent Flood Monitoring and Early Warning System

A responsive academic prototype with live weather forecasts and a local-only relief coordination demo.

## Features
- Live current weather, humidity and precipitation from Open-Meteo Forecast API.
- Next-24-hour rainfall chart and modelled daily river-discharge trend.
- Transparent indicative risk index and alert centre.
- City search, browser geolocation, manual refresh and automatic refresh every 10 minutes.
- Responsive dashboard for desktop, tablet and mobile.
- No-account relief demo with sample hubs and supplies, local help requests, coordinator-view assignments, stock updates and map links.

## Run locally
1. Open the `FloodGuard_AI` folder in VS Code.
2. Start `index.html` with the VS Code Live Server extension (recommended), or another local static server.
3. Internet access is required for the APIs, Google Fonts and Chart.js CDN.

## Deploy on GitHub Pages
The site is served from the repository root at https://kanagavel19.github.io/Flood_Gaurd_AI/. GitHub Pages should use the `main` branch and `/ (root)` as its publishing source. New commits to `main` trigger a Pages deployment; check the repository's Actions tab for its status.

## Local relief demo limitations
The relief section has no sign-in or backend. Switching between resident and coordinator views is only a demo control, not a permission check. Requests, added supplies and status changes are stored in this browser only; they are not shared across browsers or devices and do not notify anyone. Use **Reset demo data** to restore the fictional sample records.

Do not enter real names, personal details or emergency locations. Sample hubs and inventory are fictional and unverified; they do not represent verified safe shelters or government supplies. This app does not contact emergency services, dispatch responders or track people. In immediate danger, follow official instructions and contact local emergency services (112 in India).

## Data sources
- Forecast: https://open-meteo.com/en/docs
- Flood API: https://open-meteo.com/en/docs/flood-api
- Geocoding: https://open-meteo.com/en/docs/geocoding-api

No API key is required for the public Open-Meteo endpoints used by this prototype. API availability and geographical coverage can vary.

## Important limitations
This is an academic demonstration, not a certified or official flood-warning system. The risk index is an illustrative heuristic based on forecast rainfall and modelled river discharge. River discharge is not a local water-level sensor reading; some locations may not return river data. Follow official local-authority, IMD and disaster-management alerts; do not use this prototype as the sole basis for evacuation or emergency decisions.

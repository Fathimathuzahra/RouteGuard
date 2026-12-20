# RouteGuard 🚛🌦️

**Weather-Aware Truck Routing and Risk Assessment Platform**

RouteGuard is a full-stack web application designed to help truck drivers and fleet operators make safer travel decisions by analysing weather conditions along planned routes.

Users can create an account, generate available driving route alternatives, inspect weather conditions at checkpoints, compare route risks and save their trips for future reference.

---

## Overview

Traditional route planning mainly focuses on distance and travel time. RouteGuard adds weather-based risk analysis to help users understand potentially hazardous conditions before and during a journey.

The application combines mapping, routing, weather forecasting and risk assessment into a single platform.

### Key Features

- **User Authentication:** Register and log in using token-based authentication.
- **Trip Planning:** Enter origin, destination, departure date, time and truck load weight.
- **Alternative Routes:** Retrieve up to three available driving routes using Mapbox Directions.
- **Weather Integration:** Retrieve checkpoint weather forecasts using Open-Meteo.
- **Checkpoint Analysis:** Evaluate wind, rainfall and snowfall conditions along routes.
- **Weather Risk Assessment:** Classify checkpoints into Low, Moderate, High, Severe and No Travel risk levels.
- **Load-Aware Risk Evaluation:** Apply load-dependent wind safety rules.
- **Route Comparison:** Compare routes based on weather risk and estimated travel duration.
- **Route Recommendation:** Prioritise routes with fewer severe-risk miles, fewer high-risk miles, lower average risk and shorter duration.
- **Interactive Map:** Visualise routes, checkpoints and weather-related information.
- **Trip Management:** Save, reopen and delete trips associated with the authenticated account.
- **Retry Analysis:** Retry missing route analyses without duplicating already saved routes.
- **User Preferences:** Set default cargo weight and checkpoint interval in Settings.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Styling | CSS |
| Backend | Python, Django, Django REST Framework |
| Authentication | Django REST Framework Token Authentication |
| Database | SQLite (local development), PostgreSQL (production configuration) |
| Mapping | Mapbox GL JS |
| Routing and Geocoding | Mapbox Directions API, Mapbox Geocoding |
| Weather | Open-Meteo API |
| API Communication | REST API |
| Version Control | Git, GitHub |
| Deployment | Vercel |

---

## Application Workflow

1. A user registers or logs in.
2. The user enters the trip details, including origin, destination, departure time and cargo weight.
3. The frontend sends the trip request to the Django REST API.
4. The backend retrieves available driving route alternatives from Mapbox.
5. Weather information is collected at checkpoints along each route.
6. The risk assessment engine evaluates weather conditions and applies load-dependent wind rules.
7. The application calculates route risk summaries and compares available alternatives.
8. The recommended route and analysis results are displayed on the map.
9. Trip information and analysed route data are saved for future access.

---

## Weather Risk Assessment

RouteGuard evaluates weather conditions using defined assessment thresholds.

### Wind Speed

| Wind speed | Risk |
|---|---|
| Below 25 mph | Low |
| 25–34 mph | Moderate |
| 35–44 mph | High |
| 45–54 mph | Severe |
| 55 mph or above | No Travel |

### Rainfall

| Rainfall intensity | Risk |
|---|---|
| Below 0.10 in/hr | Low |
| 0.10–0.25 in/hr | Moderate |
| 0.25–0.50 in/hr | High |
| 0.50–1.00 in/hr | Severe |
| Above 1.00 in/hr | No Travel |

### Snowfall

| Snowfall intensity | Risk |
|---|---|
| Below 0.5 in/hr | Low |
| 0.5–1.0 in/hr | Moderate |
| 1.0–2.0 in/hr | High |
| 2.0–3.0 in/hr | Severe |
| Above 3.0 in/hr | No Travel |

### Load-Dependent Wind Rules

- Wind speed of 55 mph or above: No Travel for any load.
- Wind speed of 45–54 mph with a load above 30,000 lb: No Travel.
- Wind speed of 35–44 mph with a load above 40,000 lb: Severe risk.

### Route Recommendation

Routes are prioritised using the following order:

1. Fewest severe-risk miles.
2. Fewest high-risk miles.
3. Lowest average risk.
4. Shortest estimated travel duration.

Weather checkpoints and arrival times are estimated along the available route geometry. Weather forecasts are decision-support information and are not a replacement for official road-safety guidance.

---
Live link : https://route-guard-chi.vercel.app/
## Author

**Fathimathu Zahra**

Full Stack Developer

- GitHub: https://github.com/Fathimathuzahra
- LinkedIn: https://www.linkedin.com/in/fathimathuzahravp/

---

**RouteGuard – Making weather-aware route planning easier and safer.**

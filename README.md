# RouteGuard

Weather-aware truck routing built with React, Django REST Framework, Mapbox Directions, and Open-Meteo. Drivers can create an account, compare available route alternatives, inspect checkpoint weather and risk, and reopen or delete trips saved to their account.

## Local setup

### Backend

From the repository root, in PowerShell:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

For local development, Django uses SQLite and defaults to `http://127.0.0.1:8000`. Configure `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, and `DJANGO_ALLOWED_HOSTS` in the environment when changing from local development. Set a unique secret key and disable debug for any deployment.

### Frontend

Create `frontend/.env.local`:

```dotenv
VITE_MAPBOX_ACCESS_TOKEN=your_mapbox_public_token
VITE_API_BASE_URL=http://127.0.0.1:8000/api
```

Then, from the repository root:

```powershell
cd frontend
npm ci
npm run dev
```

Open the Vite URL printed in the terminal. The Mapbox token enables geocoding, route alternatives, and route maps. Open-Meteo supplies checkpoint weather forecasts and does not require an API key.

## Using the application

1. Register an account or sign in. Trip endpoints require token authentication and each account only sees its own trips.
2. Enter origin, destination, departure time, and cargo weight in the trip planner.
3. Review the routes returned by Mapbox (up to three), sampled weather checkpoints, risk summaries, route recommendation, and forecast heatmap.
4. Open a saved trip from the overview to compare its persisted routes and weather again.
5. If a route or weather request fails, reopen the saved trip and select **Retry analysis** to analyze missing route alternatives without duplicating already saved routes.
6. Set a default load weight and checkpoint interval in **Settings**; these preferences are stored in the current browser and prefill new trips.

Risk uses the assessment thresholds for wind, rain, and snow, including the load-dependent wind rules. Recommendations prioritize severe miles, high-risk miles, average risk, then travel duration. Forecasts are decision support, not official road-safety advice.

## Validation

```powershell
cd backend
python manage.py check
python manage.py test apps.trips
```

```powershell
cd frontend
npm run build
npm run lint
```

The current deployment setup is for local development; production hosting requires deployment-specific database, HTTPS, secret management, CORS, and authentication hardening.

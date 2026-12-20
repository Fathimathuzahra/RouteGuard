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

## Deploying on Vercel

Deploy the frontend and backend as **two Vercel projects** from this repository:

### Frontend project

1. Import `Fathimathuzahra/RouteGuard` into Vercel.
2. Set **Root Directory** to `frontend` and **Framework Preset** to **Vite**. Do not use the repository root: `index.html` is inside `frontend`, which is why a root-level Vite build fails with “Cannot resolve entry module index.html”.
3. Use `npm run build` as the build command and `dist` as the output directory.
4. Set `VITE_API_BASE_URL` to `https://<your-backend-domain>/api` and `VITE_MAPBOX_ACCESS_TOKEN` to your public, domain-restricted Mapbox token.

### Backend project

1. Import the same repository again as a second Vercel project.
2. Set **Root Directory** to `backend` and choose the **Django** framework/runtime, not Vite.
3. Configure these environment variables:
   - `DJANGO_SECRET_KEY`: a unique, private random value.
   - `DJANGO_DEBUG`: `False`.
   - `DJANGO_ALLOWED_HOSTS`: the backend's Vercel hostname (without `https://`).
   - `DJANGO_CORS_ALLOWED_ORIGINS`: the frontend's full origin (for example, `https://routeguard.vercel.app`).
   - `DATABASE_URL`: a managed PostgreSQL connection URL. SQLite is retained only as a local-development fallback; serverless local files are not durable.
4. Apply the Django migrations to that database before creating accounts or trips: `python manage.py migrate` from the `backend` directory.

Set environment variables for the Vercel Production environment (and Preview too, if using preview deployments), then redeploy both projects after changing them.

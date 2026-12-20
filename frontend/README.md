# RouteGuard frontend

This is the React + TypeScript client for RouteGuard. It uses Vite, Tailwind CSS, Mapbox for geocoding, driving routes and maps, and the Django API for accounts, saved trips and weather analysis.

## Run locally

From this directory:

```powershell
npm ci
npm run dev
```

Set `VITE_MAPBOX_ACCESS_TOKEN` and `VITE_API_BASE_URL` in `.env.local` first. See the repository [README](../README.md) for backend setup, risk behavior, and the full user workflow.

## Build

```powershell
npm run build
npm run lint
```

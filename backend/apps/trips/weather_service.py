import json
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode
from urllib.request import Request, urlopen


OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
MAX_CHECKPOINTS = 500
FORECAST_DAYS = 16
HEATMAP_HOURS = 48


def parse_datetime(value):
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def classify_wind(mph, load_lbs):
    mph = float(mph)
    load_lbs = float(load_lbs or 0)
    if mph >= 55:
        return "NO_TRAVEL"
    if mph >= 45:
        return "NO_TRAVEL" if load_lbs > 30000 else "SEVERE"
    if mph >= 35:
        return "SEVERE" if load_lbs > 40000 else "HIGH"
    if mph >= 25:
        return "MODERATE"
    return "LOW"


def classify_rain(inches_per_hour):
    rain = float(inches_per_hour)
    if rain > 1:
        return "NO_TRAVEL"
    if rain >= 0.50:
        return "SEVERE"
    if rain >= 0.25:
        return "HIGH"
    if rain >= 0.10:
        return "MODERATE"
    return "LOW"


def classify_snow(inches_per_hour):
    snow = float(inches_per_hour)
    if snow > 3:
        return "NO_TRAVEL"
    if snow >= 2:
        return "SEVERE"
    if snow >= 1:
        return "HIGH"
    if snow >= 0.5:
        return "MODERATE"
    return "LOW"


def risk_assessment(weather):
    score = 0
    factors = []

    wind_mph = float(weather.get("wind_speed_10m") or 0)
    rain_mm = float(weather.get("precipitation") or 0)
    snow_cm = float(weather.get("snowfall") or 0)
    rain_in = rain_mm / 25.4
    snow_in = snow_cm / 2.54
    load_lbs = float(weather.get("load_weight_lb") or 0)
    wind_level = classify_wind(wind_mph, load_lbs)
    rain_level = classify_rain(rain_in)
    snow_level = classify_snow(snow_in)
    visibility = float(weather.get("visibility") or 10000)
    temperature = float(weather.get("temperature_2m") or 20)
    code = int(weather.get("weather_code") or 0)

    level_rank = {
        "LOW": 1,
        "MODERATE": 2,
        "HIGH": 3,
        "SEVERE": 4,
        "NO_TRAVEL": 5,
    }

    level = max(
        (wind_level, rain_level, snow_level),
        key=lambda item: level_rank[item],
    )

    if wind_level == "NO_TRAVEL":
        score += 40
        factors.append("Wind requires No Travel")
    elif wind_level == "SEVERE":
        score += 40
        factors.append("Severe wind")
    elif wind_level == "HIGH":
        score += 30
        factors.append("High wind")
    elif wind_level == "MODERATE":
        score += 18
        factors.append("Moderate wind")
    elif wind_mph > 0:
        score += 8

    if rain_level == "NO_TRAVEL":
        score += 30
        factors.append("Rain requires No Travel")
    elif rain_level == "SEVERE":
        score += 30
        factors.append("Severe rainfall")
    elif rain_level == "HIGH":
        score += 22
        factors.append("Heavy precipitation")
    elif rain_level == "MODERATE":
        score += 12
        factors.append("Moderate precipitation")

    if snow_level == "NO_TRAVEL":
        score += 35
        factors.append("Snow requires No Travel")
    elif snow_level == "SEVERE":
        score += 35
        factors.append("Severe snowfall")
    elif snow_level == "HIGH":
        score += 25
        factors.append("Snowfall")
    elif snow_level == "MODERATE":
        score += 12
        factors.append("Light snowfall")

    if visibility < 500:
        score += 35
        factors.append("Extremely poor visibility")
    elif visibility < 1000:
        score += 25
        factors.append("Poor visibility")
    elif visibility < 3000:
        score += 12
        factors.append("Reduced visibility")

    if temperature <= -10:
        score += 15
        factors.append("Extreme cold")
    elif temperature <= 0:
        score += 8
        factors.append("Freezing temperature")
    elif temperature >= 40:
        score += 12
        factors.append("Extreme heat")

    if code in [95, 96, 99]:
        score += 35
        factors.append("Thunderstorm detected")
    elif code in [65, 67, 75, 82, 86]:
        score += 20
        factors.append("Severe precipitation or snow condition")

    score = min(score, 100)

    if level == "NO_TRAVEL":
        recommendation = "No Travel: conditions exceed the provided safety threshold."
    elif level == "SEVERE":
        recommendation = "Avoid travel through this checkpoint if possible. Review official weather warnings."
    elif level == "HIGH":
        recommendation = "Consider delaying or selecting another route."
    elif level == "MODERATE":
        recommendation = "Proceed cautiously and monitor changing conditions."
    else:
        recommendation = "No major weather risk detected in the available forecast."

    return {
        "score": score,
        "level": level,
        "factors": factors,
        "recommendation": recommendation,
    }


def fetch_checkpoint_weather(checkpoint, load_weight_lb=None):
    latitude = float(checkpoint["latitude"])
    longitude = float(checkpoint["longitude"])
    arrival = parse_datetime(checkpoint["estimated_arrival"])

    params = urlencode({
        "latitude": latitude,
        "longitude": longitude,
        "hourly": (
            "temperature_2m,precipitation,snowfall,"
            "wind_speed_10m,visibility,weather_code"
        ),
        "forecast_days": FORECAST_DAYS,
        "timezone": "UTC",
        "wind_speed_unit": "kmh",
    })

    request = Request(
        f"{OPEN_METEO_URL}?{params}",
        headers={"User-Agent": "WeatherAwareTruckRouting/1.0"},
    )

    with urlopen(request, timeout=15) as response:
        data = json.loads(response.read().decode("utf-8"))

    hourly = data.get("hourly", {})
    times = hourly.get("time", [])

    if not times:
        raise ValueError("Weather provider returned no hourly forecast.")

    forecast_times = [
        datetime.fromisoformat(item).replace(tzinfo=timezone.utc)
        for item in times
    ]

    if not forecast_times:
        raise ValueError("Weather provider returned no forecast timestamps.")

    if arrival < forecast_times[0]:
        raise ValueError(
            "The requested arrival is earlier than the available forecast."
        )

    index = min(
        range(len(forecast_times)),
        key=lambda i: abs((forecast_times[i] - arrival).total_seconds()),
    )
    target = forecast_times[index]
    if target + timedelta(hours=HEATMAP_HOURS) > forecast_times[-1]:
        raise ValueError(
            "The selected trip is outside the available 48-hour heatmap forecast window."
        )

    def value(field, default=0):
        values = hourly.get(field, [])
        result = values[index] if index < len(values) else None
        return default if result is None else result

    weather = {
        "temperature_c": value("temperature_2m"),
        "precipitation_mm": value("precipitation"),
        "snowfall_cm": value("snowfall"),
        "wind_speed_kmh": value("wind_speed_10m"),
        "visibility_m": value("visibility", 10000),
        "weather_code": value("weather_code"),
        "forecast_time": forecast_times[index].isoformat(),
    }

    # Convert km/h to mph for the application's risk model.
    weather_for_risk = {
        "temperature_2m": weather["temperature_c"],
        "precipitation": weather["precipitation_mm"],
        "snowfall": weather["snowfall_cm"],
        "wind_speed_10m": weather["wind_speed_kmh"] / 1.609344,
        "visibility": weather["visibility_m"],
        "weather_code": weather["weather_code"],
        "load_weight_lb": load_weight_lb,
    }

    forecast_hours = []
    for offset in range(HEATMAP_HOURS + 1):
        forecast_target = target + timedelta(hours=offset)
        forecast_index = min(
            range(len(forecast_times)),
            key=lambda i: abs(
                (forecast_times[i] - forecast_target).total_seconds()
            ),
        )

        def hourly_value(field, default=0, index=forecast_index):
            values = hourly.get(field, [])
            result = values[index] if index < len(values) else None
            return default if result is None else result

        wind_kmh = hourly_value("wind_speed_10m")
        rain_mm = hourly_value("precipitation")
        snow_cm = hourly_value("snowfall")
        hourly_risk = risk_assessment({
            "temperature_2m": hourly_value("temperature_2m"),
            "precipitation": rain_mm,
            "snowfall": snow_cm,
            "wind_speed_10m": wind_kmh / 1.609344,
            "visibility": hourly_value("visibility", 10000),
            "weather_code": hourly_value("weather_code"),
            "load_weight_lb": load_weight_lb,
        })
        forecast_hours.append({
            "hour": offset,
            "forecast_time": forecast_times[forecast_index].isoformat(),
            "wind_mph": round(wind_kmh / 1.609344, 2),
            "rain_in_per_hour": round(rain_mm / 25.4, 4),
            "snow_in_per_hour": round(snow_cm / 2.54, 4),
            "risk": hourly_risk,
        })

    return {
        "sequence": int(checkpoint.get("sequence", 0)),
        "distance_from_origin_miles": float(
            checkpoint.get("distance_from_origin_miles", 0)
        ),
        "latitude": latitude,
        "longitude": longitude,
        "estimated_arrival": arrival.isoformat(),
        "weather": weather,
        "risk": risk_assessment(weather_for_risk),
        "forecast_hours": forecast_hours,
        "source": "Open-Meteo",
    }


def analyze_route_weather(checkpoints, load_weight_lb=None):
    if not checkpoints or len(checkpoints) > MAX_CHECKPOINTS:
        raise ValueError(
            f"Weather analysis supports 1 to {MAX_CHECKPOINTS} checkpoints per route."
        )

    results = [None] * len(checkpoints)
    errors = []

    with ThreadPoolExecutor(max_workers=5) as executor:
        futures = {
            executor.submit(fetch_checkpoint_weather, checkpoint, load_weight_lb): index
            for index, checkpoint in enumerate(checkpoints)
        }

        for future in as_completed(futures):
            index = futures[future]
            try:
                results[index] = future.result()
            except Exception as exc:
                errors.append({
                    "sequence": checkpoints[index].get("sequence", index + 1),
                    "error": str(exc),
                })

    successful = [item for item in results if item is not None]

    scores = [item["risk"]["score"] for item in successful]
    average_score = round(sum(scores) / len(scores), 2) if scores else 0
    maximum_score = max(scores) if scores else 0

    level_rank = {
        "LOW": 1,
        "MODERATE": 2,
        "HIGH": 3,
        "SEVERE": 4,
        "NO_TRAVEL": 5,
    }
    overall_level = (
        max(
            (item["risk"]["level"] for item in successful),
            key=lambda item: level_rank[item],
        )
        if successful
        else "UNKNOWN"
    )

    return {
        "provider": "Open-Meteo",
        "overall_risk": overall_level,
        "average_risk_score": average_score,
        "maximum_risk_score": maximum_score,
        "total_checkpoints": len(checkpoints),
        "successful_checkpoints": len(successful),
        "failed_checkpoints": len(errors),
        "checkpoints": successful,
        "errors": errors,
        "disclaimer": (
            "Forecast-based decision support only. Not an official "
            "weather warning or a guarantee of road safety."
        ),
    }

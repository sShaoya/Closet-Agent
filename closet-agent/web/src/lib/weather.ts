// Today's weather for the outfit recommendation: feels-like low/high in Vancouver, BC, from Open-Meteo
// (free, no API key). Rain is not used yet. If it fails, there is no recommendation.
import type { Weather } from "@/lib/types";

export const WEATHER_PLACE = { name: "Vancouver, BC", latitude: 49.2827, longitude: -123.1207, timezone: "America/Vancouver" };
const TIMEOUT_MS = 5000;

export function weatherUrl(place = WEATHER_PLACE): string {
  const params = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    daily: "apparent_temperature_min,apparent_temperature_max",
    timezone: place.timezone,
    forecast_days: "1",
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

/** Pull today's forecast out of an Open-Meteo reply, or null if it isn't the shape we asked for. */
export function parseWeather(data: unknown, place = WEATHER_PLACE): Weather | null {
  const daily = (data as { daily?: Record<string, unknown> } | null)?.daily;
  const first = (key: string) => (Array.isArray(daily?.[key]) ? (daily[key] as unknown[])[0] : undefined);
  const date = first("time");
  const low = first("apparent_temperature_min");
  const high = first("apparent_temperature_max");
  if (typeof date !== "string" || typeof low !== "number" || typeof high !== "number") return null;
  return { place: place.name, date, feelsLikeLowC: low, feelsLikeHighC: high };
}

/** Today's weather, or null if Open-Meteo can't be reached or answers oddly (then no outfit is recommended). */
export async function todayWeather(fetchFn: typeof fetch = fetch, place = WEATHER_PLACE): Promise<Weather | null> {
  try {
    const response = await fetchFn(weatherUrl(place), { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const weather = parseWeather(await response.json(), place);
    if (!weather) throw new Error("unexpected reply shape");
    return weather;
  } catch (e) {
    console.error("Weather lookup failed:", e instanceof Error ? e.message : e);
    return null;
  }
}

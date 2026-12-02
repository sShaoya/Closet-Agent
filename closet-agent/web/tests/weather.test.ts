import { afterEach, describe, expect, it, vi } from "vitest";
import { parseWeather, todayWeather, WEATHER_PLACE, weatherUrl } from "@/lib/weather";

// A real Open-Meteo reply (Vancouver, 2026-12-01), trimmed.
const REPLY = {
  timezone: "America/Vancouver",
  daily_units: { time: "iso8601", apparent_temperature_min: "°C", apparent_temperature_max: "°C" },
  daily: { time: ["2026-12-01"], apparent_temperature_min: [2.6], apparent_temperature_max: [6.3] },
};
const TODAY = { place: "Vancouver, BC", date: "2026-12-01", feelsLikeLowC: 2.6, feelsLikeHighC: 6.3 };

afterEach(() => vi.restoreAllMocks());

describe("weatherUrl", () => {
  it("asks for today's feels-like low/high in Vancouver's time zone", () => {
    const url = new URL(weatherUrl());
    expect(url.origin + url.pathname).toBe("https://api.open-meteo.com/v1/forecast");
    expect(url.searchParams.get("latitude")).toBe(String(WEATHER_PLACE.latitude));
    expect(url.searchParams.get("longitude")).toBe(String(WEATHER_PLACE.longitude));
    expect(url.searchParams.get("daily")).toBe("apparent_temperature_min,apparent_temperature_max");
    expect(url.searchParams.get("timezone")).toBe("America/Vancouver");
    expect(url.searchParams.get("forecast_days")).toBe("1");
  });
});

describe("parseWeather", () => {
  it("reads today's forecast", () => {
    expect(parseWeather(REPLY)).toEqual(TODAY);
  });

  it("returns null for anything else", () => {
    expect(parseWeather(null)).toBeNull();
    expect(parseWeather({})).toBeNull();
    expect(parseWeather({ daily: { time: [], apparent_temperature_min: [], apparent_temperature_max: [] } })).toBeNull();
    expect(parseWeather({ daily: { ...REPLY.daily, apparent_temperature_max: [null] } })).toBeNull();
    expect(parseWeather({ error: true, reason: "Latitude must be in range" })).toBeNull();
  });
});

describe("todayWeather", () => {
  it("fetches and parses", async () => {
    const fetchFn = vi.fn(async () => Response.json(REPLY));
    expect(await todayWeather(fetchFn)).toEqual(TODAY);
    expect(fetchFn).toHaveBeenCalledWith(weatherUrl(), expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });

  it("returns null when the service fails, errors out or answers oddly", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await todayWeather(async () => new Response("down", { status: 500 }))).toBeNull();
    expect(await todayWeather(async () => Promise.reject(new Error("offline")))).toBeNull();
    expect(await todayWeather(async () => Response.json({ daily: {} }))).toBeNull();
    expect(await todayWeather(async () => new Response("not json"))).toBeNull();
  });
});

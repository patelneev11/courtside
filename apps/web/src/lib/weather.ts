import "server-only";

// Open-Meteo (free, no key) until WeatherKit is set up in the paid round.

export interface WeatherAlert {
  kind: "rain" | "wind";
  message: string;
}

export interface TodayWeather {
  tempF: number;
  windMph: number;
  rainChance: number;
  alerts: WeatherAlert[];
}

const RAIN_CHANCE = 50; // %
const WIND_MPH = 18;

/** The rest of today's daytime forecast at a point, with rain/wind alerts for outdoor play. */
export async function todayWeather(lat: number, lng: number, timezone: string): Promise<TodayWeather | null> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
    `&hourly=temperature_2m,precipitation_probability,wind_speed_10m` +
    `&temperature_unit=fahrenheit&wind_speed_unit=mph&forecast_days=1&timezone=${encodeURIComponent(timezone)}`;
  try {
    const res = await fetch(url, { next: { revalidate: 1800 } });
    if (!res.ok) return null;
    const { hourly } = (await res.json()) as {
      hourly: { time: string[]; temperature_2m: number[]; precipitation_probability: number[]; wind_speed_10m: number[] };
    };
    const nowHour = Number(
      new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "numeric", hourCycle: "h23" }).format(new Date()),
    );
    // From now until 9 PM local.
    const hours = hourly.time.map((t, i) => ({ hour: Number(t.slice(11, 13)), i })).filter((h) => h.hour >= nowHour && h.hour <= 21);
    if (hours.length === 0) return null;
    const rainChance = Math.max(...hours.map((h) => hourly.precipitation_probability[h.i] ?? 0));
    const windMph = Math.max(...hours.map((h) => hourly.wind_speed_10m[h.i] ?? 0));
    const alerts: WeatherAlert[] = [];
    if (rainChance >= RAIN_CHANCE) alerts.push({ kind: "rain", message: `${rainChance}% chance of rain later today.` });
    if (windMph >= WIND_MPH) alerts.push({ kind: "wind", message: `Wind up to ${Math.round(windMph)} mph today.` });
    return { tempF: Math.round(hourly.temperature_2m[hours[0].i]), windMph: Math.round(windMph), rainChance, alerts };
  } catch (e) {
    console.error("[weather]", e);
    return null;
  }
}

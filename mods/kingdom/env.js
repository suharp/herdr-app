// Time-of-day + weather look for the kingdom. Pure functions, no host calls.
// phase: dawn | day | dusk | night · wx: clear | cloudy | fog | rain | storm | snow

export const PHASES = ["dawn", "day", "dusk", "night"];
export const WEATHERS = ["clear", "cloudy", "fog", "rain", "storm", "snow"];

const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export function mix(a, b, k) {
  const A = rgb(a), B = rgb(b);
  return "#" + ((1 << 24) | (A.map((v, i) => Math.round(v + (B[i] - v) * k)).reduce((s, v) => (s << 8) | v, 0))).toString(16).slice(1);
}

// WMO weather code (Open-Meteo) -> our class
export function weatherClass(code) {
  if (code == null) return "clear";
  if (code <= 1) return "clear";
  if (code <= 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 95) return "storm";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  return "cloudy";
}

// sun: { rise, set } in ms since epoch (today, local). Falls back to 06:00 / 18:00.
export function phaseAt(now, sun) {
  const d = new Date(now);
  const rise = sun?.rise ?? new Date(d.getFullYear(), d.getMonth(), d.getDate(), 6, 0).getTime();
  const set = sun?.set ?? new Date(d.getFullYear(), d.getMonth(), d.getDate(), 18, 0).getTime();
  const W = 50 * 60000;
  if (now >= rise - W && now < rise + W) return "dawn";
  if (now >= rise + W && now < set - W) return "day";
  if (now >= set - W && now < set + W) return "dusk";
  return "night";
}

const BASE = {
  dawn: { sky: ["#8aa0e8", "#ffc8b0", "#fff0d8"], grass: "#a6d878", tint: ["#ffb070", 0.07], sun: { x: 0.2, y: 190, c: "#ffb36b", g: "#ffd2a0" } },
  day: { sky: ["#7cc8f8", "#d4efff", "#f4fbff"], grass: "#9be07a", tint: ["#ffffff", 0], sun: { x: 0.82, y: 70, c: "#fff3a6", g: "#fff6c8" } },
  dusk: { sky: ["#5a5aa8", "#f08a9a", "#ffd0a0"], grass: "#8cc070", tint: ["#ff7a50", 0.1], sun: { x: 0.8, y: 200, c: "#ff9a5a", g: "#ffb890" } },
  night: { sky: ["#0f1840", "#27377a", "#4a5c9c"], grass: "#5aa070", tint: ["#0e1038", 0.4], moon: { x: 0.8, y: 80 }, stars: true },
};

export function envTheme(env) {
  const phase = env?.phase ?? "day", wx = env?.wx ?? "clear";
  const b = BASE[phase];
  const night = phase === "night";
  const grey = night ? "#1d2440" : phase === "day" ? "#8e9ab0" : "#7a7a92";
  const k = { clear: 0, cloudy: 0.3, fog: 0.35, rain: 0.55, storm: 0.7, snow: 0.4 }[wx] ?? 0;
  const sky = b.sky.map((c) => mix(c, grey, k));
  const wet = wx === "rain" || wx === "storm";
  return {
    key: `${phase}-${wx}`,
    phase, wx,
    sky,
    grass: mix(b.grass, grey, wet ? 0.18 : wx === "snow" ? 0.1 : 0),
    // dark overlay on the whole world (alpha is 0..1)
    tint: [wet ? mix(b.tint[0], "#243050", 0.6) : b.tint[0], Math.min(0.55, b.tint[1] + (wet ? (night ? 0.06 : 0.14) : wx === "cloudy" ? 0.04 : 0))],
    sun: b.sun && k < 0.5 ? { ...b.sun, dim: k } : null,
    moon: b.moon && k < 0.5 ? { ...b.moon, dim: k } : null,
    stars: !!b.stars && k < 0.45,
    clouds: { n: { clear: 1, cloudy: 2.2, fog: 2, rain: 3, storm: 3.4, snow: 2.6 }[wx] ?? 1, fill: night ? mix("#59639a", grey, k) : mix(phase === "day" ? "#ffffff" : "#ffe6dc", grey, k * 1.1), stroke: night ? "#3a4478" : mix("#e4f1fb", grey, k) },
    veil: wx === "fog" ? [night ? "#3a4670" : "#e8eef2", 0.45] : null,
    river: night ? ["#3a6ab0", "#244a8c"] : wet ? ["#7fb0cc", "#4a82b0"] : ["#8fdcff", "#4fb3f0"],
    rain: wet ? (wx === "storm" ? 90 : 60) : 0,
    snow: wx === "snow" ? 45 : 0,
    flash: wx === "storm",
  };
}

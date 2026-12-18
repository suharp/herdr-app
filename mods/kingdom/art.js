// Pure illustration generators: data in, SVG string out. No business logic, no host calls.
// Everything is derived from a theme (colors) and a seed (small variations), so the same
// space or agent always draws the same.

import { envTheme } from "./env.js";

export const INK = "#5a3d5c";

// ---------- determinism ----------
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- palette ----------
// roof/roofD: roof light/dark · wall/wallD: stone · door: door wood tint · flag: pennants · accent: trim
export const PALETTE = [
  { key: "amethyst", name: "Amethyst", roof: "#a468e8", roofD: "#7a3fc4", wall: "#f4e6f4", wallD: "#dcc4e4", door: "#b98af2", flag: "#ff8ac4", accent: "#ffd35c" },
  { key: "meadow", name: "Meadow", roof: "#7ccf4f", roofD: "#4c9a2c", wall: "#f6efd8", wallD: "#e0d3a8", door: "#9bdc6a", flag: "#ffb347", accent: "#fff09a" },
  { key: "ember", name: "Ember", roof: "#ffa43c", roofD: "#e07a12", wall: "#fbeed8", wallD: "#ecd0a4", door: "#ffbf6a", flag: "#ff6b57", accent: "#fff0a0" },
  { key: "lagoon", name: "Lagoon", roof: "#4fb3f0", roofD: "#2a82c8", wall: "#e8f2fa", wallD: "#c4d9ec", door: "#74c8f6", flag: "#ffd35c", accent: "#fff3b0" },
  { key: "blossom", name: "Blossom", roof: "#ff8fb8", roofD: "#e0588c", wall: "#fdeef2", wallD: "#f0cad8", door: "#ffa8c8", flag: "#9b6bf0", accent: "#ffe27a" },
  { key: "mint", name: "Mint", roof: "#43cfb0", roofD: "#1fa088", wall: "#eaf8f0", wallD: "#c6e6d6", door: "#6fe0c6", flag: "#ff8a6b", accent: "#fff2a6" },
  { key: "sunny", name: "Sunny", roof: "#ffd23f", roofD: "#e0a800", wall: "#fff6dc", wallD: "#efddA4", door: "#ffe070", flag: "#f0607a", accent: "#fffbd0" },
  { key: "cherry", name: "Cherry", roof: "#f0605e", roofD: "#c63a3c", wall: "#fbece8", wallD: "#ebc8c0", door: "#ff8884", flag: "#4fb3f0", accent: "#ffe27a" },
  { key: "sky", name: "Cloud", roof: "#8aa8ff", roofD: "#5a78dc", wall: "#eef0fb", wallD: "#ccd2ee", door: "#a8bfff", flag: "#ff9ec0", accent: "#ffe58a" },
  { key: "lime", name: "Lime", roof: "#b6dd3c", roofD: "#86ae14", wall: "#f5f4dc", wallD: "#dcdaa8", door: "#ccec68", flag: "#a468e8", accent: "#fff4a0" },
  { key: "lilac", name: "Lilac", roof: "#c4a0ee", roofD: "#9876cc", wall: "#f7f0fa", wallD: "#e0d0ec", door: "#d8bcf6", flag: "#43cfb0", accent: "#ffe58a" },
  { key: "coral", name: "Coral", roof: "#ff8a70", roofD: "#e05e48", wall: "#fdf0e8", wallD: "#f0d0c0", door: "#ffa890", flag: "#7ccf4f", accent: "#fff0a0" },
];

// Same name -> same preferred color. Collisions probe to the next free entry, in a stable
// order (by hash, then name) so a reload gives the same result. Past the palette's size,
// colors are reused with a `round` that shifts the trim so neighbours still differ.
export function assignThemes(names) {
  const list = [...new Set(names)].sort((a, b) => hash(a) - hash(b) || (a < b ? -1 : 1));
  const used = new Map();
  const out = new Map();
  for (const n of list) {
    let i = hash(n) % PALETTE.length;
    let round = 0;
    for (;;) {
      let tries = 0;
      while (used.has(round * 100 + i) && tries < PALETTE.length) { i = (i + 1) % PALETTE.length; tries++; }
      if (!used.has(round * 100 + i)) break;
      round++;
    }
    used.set(round * 100 + i, n);
    out.set(n, { ...PALETTE[i], index: i, round });
  }
  return out;
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const svgDoc = (w, h, body, defs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>`;
const st = (w = 3) => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v + (amt < 0 ? v * amt : (255 - v) * amt))));
  const r = f(n >> 16), g = f((n >> 8) & 255), b = f(n & 255);
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
export { shade };

// ---------- emblems (shared by buildings, banners, badges) ----------
export const EMBLEMS = ["star", "crown", "leaf", "paw", "heart", "gem", "bolt", "flower"];
export function emblem(kind, cx, cy, s, fill, stroke = INK) {
  const k = s / 10;
  const g = (inner) => `<g transform="translate(${cx} ${cy}) scale(${k})" fill="${fill}" stroke="${stroke}" stroke-width="${1.6}" stroke-linejoin="round" stroke-linecap="round">${inner}</g>`;
  switch (kind) {
    case "crown": return g(`<path d="M-9 6 L-10 -5 L-4 0 L0 -8 L4 0 L10 -5 L9 6 Z"/><circle cx="0" cy="-8" r="1.5"/>`);
    case "leaf": return g(`<path d="M-8 7 C-9 -4 0 -10 9 -9 C10 0 4 8 -8 7 Z"/><path d="M-8 7 L4 -4" fill="none"/>`);
    case "paw": return g(`<ellipse cx="0" cy="3.5" rx="5.5" ry="4.5"/><ellipse cx="-7" cy="-2" rx="2.4" ry="3"/><ellipse cx="-2.6" cy="-6" rx="2.4" ry="3"/><ellipse cx="2.6" cy="-6" rx="2.4" ry="3"/><ellipse cx="7" cy="-2" rx="2.4" ry="3"/>`);
    case "heart": return g(`<path d="M0 8 C-12 -1 -8 -9 -3 -8 C-1 -7.5 0 -6 0 -5 C0 -6 1 -7.5 3 -8 C8 -9 12 -1 0 8 Z"/>`);
    case "gem": return g(`<path d="M-8 -3 L-4 -8 L4 -8 L8 -3 L0 8 Z"/><path d="M-8 -3 H8 M-4 -8 L-1.5 -3 L0 8 M4 -8 L1.5 -3 L0 8" fill="none"/>`);
    case "bolt": return g(`<path d="M2 -9 L-6 2 H-1 L-3 9 L7 -2 H1 Z"/>`);
    case "flower": return g(`<circle cx="0" cy="-5" r="3.6"/><circle cx="5" cy="-1.5" r="3.6"/><circle cx="3" cy="4.5" r="3.6"/><circle cx="-3" cy="4.5" r="3.6"/><circle cx="-5" cy="-1.5" r="3.6"/><circle cx="0" cy="0" r="3" fill="#ffe27a"/>`);
    default: return g(`<path d="M0 -9 L2.6 -3 L9 -2.6 L4 1.6 L5.8 8 L0 4.4 L-5.8 8 L-4 1.6 L-9 -2.6 L-2.6 -3 Z"/>`);
  }
}

// ---------- building ----------
// 320 x 330. `seed` only changes small things (emblem, window count, flag shape, extras).
export function buildingSVG(theme, seed = 0) {
  const r = rng(seed);
  const em = EMBLEMS[Math.floor(r() * EMBLEMS.length)];
  const flagStyle = Math.floor(r() * 3);
  const twin = r() > 0.5;
  const chimney = r() > 0.55;
  const bannerEm = EMBLEMS[Math.floor(r() * EMBLEMS.length)];
  const t = theme;
  const roofHi = shade(t.roof, 0.28);
  const defs = `
    <linearGradient id="roof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${roofHi}"/><stop offset=".55" stop-color="${t.roof}"/><stop offset="1" stop-color="${t.roofD}"/></linearGradient>
    <linearGradient id="roof2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.roof}"/><stop offset="1" stop-color="${t.roofD}"/></linearGradient>
    <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.wall}"/><stop offset="1" stop-color="${t.wallD}"/></linearGradient>
    <radialGradient id="glow" cx=".5" cy=".6" r=".7"><stop offset="0" stop-color="#fffbe0"/><stop offset=".5" stop-color="#ffd96a"/><stop offset="1" stop-color="#ff9e3d"/></radialGradient>
    <radialGradient id="halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".9"/><stop offset="1" stop-color="#ffe9a0" stop-opacity="0"/></radialGradient>
    <linearGradient id="wood" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${shade(t.door, -0.12)}"/><stop offset="1" stop-color="${shade(t.door, -0.32)}"/></linearGradient>`;

  const brick = (x0, x1, y0, y1) => {
    let s = "";
    for (let y = y0, row = 0; y < y1; y += 14, row++) {
      s += `<path d="M${x0} ${y}H${x1}" stroke="${t.wallD}" stroke-width="1.4" opacity=".8"/>`;
      for (let x = x0 + (row % 2 ? 10 : 0); x < x1; x += 20) s += `<path d="M${x} ${y}v14" stroke="${t.wallD}" stroke-width="1.2" opacity=".7"/>`;
    }
    return s;
  };
  const scallops = (cx, yTop, yBot, wTop, wBot, rows) => {
    let s = "";
    for (let i = 0; i < rows; i++) {
      const y = yTop + ((yBot - yTop) * (i + 1)) / (rows + 1);
      const w = wTop + ((wBot - wTop) * (i + 1)) / (rows + 1);
      const n = Math.max(2, Math.round(w / 16));
      const step = w / n;
      let d = `M${cx - w / 2} ${y}`;
      for (let k = 0; k < n; k++) d += ` q${step / 2} ${step * 0.55} ${step} 0`;
      s += `<path d="${d}" fill="none" stroke="${t.roofD}" stroke-width="1.8" opacity=".55" stroke-linecap="round"/>`;
    }
    return s;
  };
  const flag = (x, y, dir = 1, c = t.flag) => {
    const body = flagStyle === 0
      ? `M${x} ${y} q${14 * dir} -4 ${28 * dir} 2 q${-6 * dir} 7 0 14 q${-14 * dir} -6 ${-28 * dir} -2 Z`
      : flagStyle === 1
        ? `M${x} ${y} L${x + 30 * dir} ${y + 4} L${x} ${y + 14} Z`
        : `M${x} ${y} h${26 * dir} l${-7 * dir} 8 l${7 * dir} 8 h${-26 * dir} Z`;
    return `<path d="M${x} ${y + 40} V${y - 4}" ${st(3)}/><circle cx="${x}" cy="${y - 5}" r="3" fill="${t.accent}" ${st(2)}/><path d="${body}" fill="${c}" ${st(2.6)}/>`;
  };
  const cone = (cx, base, apex, w, id = "roof") =>
    `<path d="M${cx - w / 2 - 8} ${base} C${cx - w / 2 + 4} ${base - (base - apex) * 0.45} ${cx - 8} ${apex + 22} ${cx} ${apex} C${cx + 8} ${apex + 22} ${cx + w / 2 - 4} ${base - (base - apex) * 0.45} ${cx + w / 2 + 8} ${base} Q${cx} ${base + 12} ${cx - w / 2 - 8} ${base} Z" fill="url(#${id})" ${st(3)}/>
     <path d="M${cx - w / 2 + 6} ${base - 6} C${cx - w / 4} ${base - (base - apex) * 0.5} ${cx - 6} ${apex + 28} ${cx - 2} ${apex + 8}" fill="none" stroke="#fff" stroke-width="3" opacity=".35" stroke-linecap="round"/>
     ${scallops(cx, apex, base, w * 0.28, w + 6, Math.max(2, Math.round((base - apex) / 22)))}`;
  const arch = (x, y, w, h, fill = "url(#glow)") =>
    `<path d="M${x - w / 2} ${y + h} V${y + w / 2} A${w / 2} ${w / 2} 0 0 1 ${x + w / 2} ${y + w / 2} V${y + h} Z" fill="${fill}" ${st(2.6)}/>
     <path d="M${x} ${y + 2} V${y + h} M${x - w / 2} ${y + h * 0.55} H${x + w / 2}" stroke="${INK}" stroke-width="1.6" opacity=".55"/>`;
  const banner = (x, y, w, h, kind) =>
    `<path d="M${x - w / 2} ${y} H${x + w / 2} V${y + h} L${x} ${y + h - 11} L${x - w / 2} ${y + h} Z" fill="${t.roof}" ${st(2.6)}/>
     <path d="M${x - w / 2 + 3} ${y + 4} H${x + w / 2 - 3}" stroke="${t.accent}" stroke-width="3" stroke-linecap="round"/>
     ${emblem(kind, x, y + h * 0.5, w * 0.5, t.accent)}`;

  const W = 320;
  let b = `<g transform="translate(0 28)">`;
  // soft ground shadow + steps
  b += `<ellipse cx="160" cy="288" rx="150" ry="13" fill="#5a3d5c" opacity=".16"/>`;
  b += `<path d="M96 276 H224 V290 H96 Z" fill="#efe0d0" ${st(2.6)}/><path d="M106 262 H214 V276 H106 Z" fill="#f6e9da" ${st(2.6)}/><path d="M118 250 H202 V262 H118 Z" fill="#fbf1e4" ${st(2.6)}/>`;
  // back turret (variant)
  if (twin) {
    b += `<rect x="212" y="120" width="44" height="80" rx="4" fill="url(#wall)" ${st(3)}/>${cone(234, 124, 48, 44, "roof2")}`;
    b += `<rect x="64" y="120" width="44" height="80" rx="4" fill="url(#wall)" ${st(3)}/>${cone(86, 124, 48, 44, "roof2")}`;
  }
  // side wings
  for (const side of [-1, 1]) {
    const cx = 160 + side * 112;
    const x0 = cx - 46;
    b += `<rect x="${x0}" y="168" width="92" height="104" rx="6" fill="url(#wall)" ${st(3)}/>`;
    b += brick(x0 + 3, x0 + 89, 178, 270);
    b += `<path d="M${x0 - 6} 168 H${x0 + 98} V180 H${x0 - 6} Z" fill="${t.roofD}" ${st(2.6)}/>`;
    b += cone(cx, 168, 92, 76, "roof2");
    b += `<g transform="translate(${cx} 0)">${flag(0, 52, side, t.flag)}</g>`.replace('translate(' + cx + ' 0)', `translate(${cx} 28)`);
    b += arch(cx, 196, 26, 40);
    b += `<path d="M${cx - 17} 236 H${cx + 17}" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><rect x="${cx - 19}" y="236" width="38" height="9" rx="3" fill="${t.door}" ${st(2.2)}/>`;
    b += `<circle cx="${cx - 11}" cy="241" r="3" fill="${t.flag}"/><circle cx="${cx}" cy="241" r="3" fill="${t.accent}"/><circle cx="${cx + 11}" cy="241" r="3" fill="${t.flag}"/>`;
    b += banner(cx + side * 30, 176, 20, 46, bannerEm);
  }
  // center hall
  b += `<rect x="94" y="132" width="132" height="142" rx="8" fill="url(#wall)" ${st(3.2)}/>`;
  b += brick(97, 223, 142, 272);
  b += `<path d="M86 132 H234 V146 H86 Z" fill="${t.roofD}" ${st(2.8)}/>`;
  for (let x = 96; x < 232; x += 18) b += `<path d="M${x} 146 q9 8 18 0" fill="${t.roof}" ${st(2)}/>`;
  // main roof + lantern tower
  b += `<rect x="140" y="26" width="40" height="40" rx="3" fill="url(#wall)" ${st(3)}/>`;
  b += arch(160, 38, 16, 24);
  b += cone(160, 136, 6, 130, "roof");
  if (chimney) b += `<rect x="208" y="58" width="16" height="30" rx="3" fill="${t.wallD}" ${st(2.6)}/><path d="M205 58 H227" ${st(3)}/>`;
  b += `<g transform="translate(160 -2)">${flag(0, -10, 1, t.flag)}</g>`.replace("translate(160 -2)", "translate(160 12)");
  // door with glow
  b += `<ellipse cx="160" cy="222" rx="58" ry="52" fill="url(#halo)"/>`;
  b += `<path d="M132 274 V214 Q132 178 160 178 Q188 178 188 214 V274 Z" fill="${t.roof}" ${st(3.2)}/>`;
  b += `<path d="M138 274 V216 Q138 186 160 186 Q182 186 182 216 V274 Z" fill="url(#glow)" ${st(2.6)}/>`;
  b += `<path d="M160 186 V274 M138 232 H182" stroke="${INK}" stroke-width="2" opacity=".5"/>`;
  b += `<path d="M138 274 V240 Q150 236 160 238 V274 Z" fill="url(#wood)" opacity=".0"/>`;
  b += `<circle cx="160" cy="214" r="12" fill="${t.accent}" ${st(2.2)}/>${emblem(em, 160, 214, 14, t.roof)}`;
  // upper windows
  for (const x of [120, 200]) b += arch(x, 150, 20, 30);
  // lanterns by the door
  for (const x of [118, 202]) {
    b += `<path d="M${x} 204 V212" ${st(2.4)}/><circle cx="${x}" cy="226" r="14" fill="url(#halo)"/><rect x="${x - 5}" y="212" width="10" height="16" rx="4" fill="#ffd96a" ${st(2.4)}/><path d="M${x - 6} 212 H${x + 6}" ${st(2.6)}/>`;
  }
  b += banner(104, 178, 22, 52, bannerEm) + banner(216, 178, 22, 52, bannerEm);
  b += `</g>`;
  return svgDoc(W, 330, b, defs);
}

// ---------- characters ----------
// 120 x 150. Face is shared; headwear, outfit, accessory and prop vary by seed.
export const HEADWEAR = ["hood", "catears", "dino", "helmet", "fairy", "crown", "beanie", "robot"];
export function characterSVG(look) {
  // look: { seed, primary, secondary, skin, status: working|idle|waiting|failed, done }
  const r = rng(look.seed);
  const head = HEADWEAR[look.headwear ?? Math.floor(r() * HEADWEAR.length)];
  const P = look.primary, S = look.secondary || shade(P, 0.4), D = shade(P, -0.25), L = shade(P, 0.35);
  const fur = look.skin || "#fffaf6";
  const prop = look.prop ?? Math.floor(r() * 4);
  const cape = r() > 0.5, scarf = r() > 0.55, pack = r() > 0.6;
  const status = look.status || "idle";
  const defs = `
    <radialGradient id="face" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${fur}"/></radialGradient>
    <linearGradient id="cloth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${L}"/><stop offset="1" stop-color="${P}"/></linearGradient>
    <linearGradient id="hat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${L}"/><stop offset="1" stop-color="${D}"/></linearGradient>
    <linearGradient id="wing" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e4f8ff" stop-opacity=".95"/><stop offset=".55" stop-color="#f3e2ff" stop-opacity=".9"/><stop offset="1" stop-color="#ffd6ec" stop-opacity=".9"/></linearGradient>`;
  let b = "";
  b += `<ellipse cx="60" cy="140" rx="30" ry="6" fill="#5a3d5c" opacity=".22"/>`;
  // back items
  if (head === "fairy") {
    const wing = `<path d="M44 90 C22 90 -2 68 6 40 C12 24 38 36 46 70 Z" fill="url(#wing)" ${st(2.6)}/><path d="M44 98 C28 100 12 112 18 126 C32 130 46 114 48 102 Z" fill="url(#wing)" ${st(2.6)}/><path d="M42 86 C28 78 16 62 12 46 M42 100 C32 106 24 114 22 122" fill="none" stroke="#ffffff" stroke-width="2" opacity=".85" stroke-linecap="round"/>`;
    b += wing + `<g transform="translate(120 0) scale(-1 1)">${wing}</g>`;
    b += `<path d="M8 22 l2.4 6 l6 2.4 l-6 2.4 l-2.4 6 l-2.4 -6 l-6 -2.4 l6 -2.4 Z M112 96 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2 Z" fill="#fff3a6" ${st(1.4)}/>`;
  }
  if (cape && head !== "fairy") b += `<path d="M36 78 Q18 112 28 136 Q60 128 92 136 Q102 112 84 78 Z" fill="${D}" ${st(2.8)}/>`;
  if (pack && head !== "fairy") b += `<rect x="78" y="86" width="20" height="28" rx="7" fill="${S}" ${st(2.6)}/>`;
  if (head === "dino" || head === "hood") b += "";
  // legs
  b += `<path d="M44 118 v14 q0 6 6 6 h8 q4 0 4 -5 v-15 Z" fill="${S}" ${st(2.6)}/><path d="M62 118 v14 q0 6 6 6 h8 q6 0 6 -6 v-14 Z" fill="${S}" ${st(2.6)}/>`;
  // body
  b += `<path d="M38 82 Q60 74 82 82 L90 124 Q60 134 30 124 Z" fill="url(#cloth)" ${st(3)}/>`;
  b += `<path d="M34 112 Q60 122 86 112" fill="none" stroke="${INK}" stroke-width="2" opacity=".35"/>`;
  b += `<rect x="40" y="106" width="40" height="7" rx="3.5" fill="${S}" ${st(2)}/><rect x="55" y="104.5" width="10" height="10" rx="2.5" fill="#ffd35c" ${st(2)}/>`;
  if (scarf) b += `<path d="M38 82 Q60 92 82 82 L84 92 Q60 102 36 92 Z" fill="${S}" ${st(2.6)}/><path d="M76 90 L84 112 L74 110 Z" fill="${S}" ${st(2.4)}/>`;
  // arms + prop
  const hand = (x, y) => `<circle cx="${x}" cy="${y}" r="7" fill="${fur}" ${st(2.6)}/>`;
  if (status === "working") {
    if (prop === 0) { // laptop, seen from behind
      b += `<path d="M30 98 L44 90 H78 L90 98 Z" fill="#7d8aa6" ${st(2.4)}/>`;
      b += `<rect x="28" y="92" width="64" height="30" rx="6" fill="#56637f" ${st(2.8)}/><rect x="31" y="95" width="58" height="8" rx="4" fill="#7d8aa6" opacity=".5"/>`;
      b += emblem("star", 60, 110, 11, "#ffd35c");
      b += hand(32, 112) + hand(88, 112);
    } else if (prop === 1) { // document
      b += `<rect x="40" y="82" width="42" height="40" rx="4" fill="#fffdf6" ${st(2.6)}/><path d="M47 93 H75 M47 101 H75 M47 109 H66" stroke="#b8a8c4" stroke-width="2.4" stroke-linecap="round"/><path d="M70 82 V96 L75 91 L80 96 V82" fill="${P}" ${st(1.8)}/>`;
      b += hand(40, 112) + hand(84, 112);
    } else if (prop === 2) { // wrench
      b += `<path d="M78 70 L56 112" stroke="${INK}" stroke-width="11" stroke-linecap="round"/><path d="M78 70 L56 112" stroke="#c8d0e0" stroke-width="6.5" stroke-linecap="round"/>`;
      b += `<circle cx="80" cy="66" r="9" fill="#c8d0e0" ${st(2.6)}/><path d="M80 66 L84 58" stroke="#fffaf6" stroke-width="7" stroke-linecap="round"/><circle cx="80" cy="66" r="9" fill="none" ${st(2.6)}/>`;
      b += hand(50, 106) + hand(70, 90);
    } else { // parcel
      b += `<rect x="36" y="92" width="48" height="34" rx="5" fill="#d8a066" ${st(2.8)}/><path d="M60 92 V126 M36 106 H84" stroke="#a8743c" stroke-width="3"/><path d="M52 92 Q60 82 68 92" fill="none" ${st(2.6)}/>`;
      b += emblem("star", 72, 116, 8, "#ffe27a");
      b += hand(34, 112) + hand(86, 112);
    }
  } else if (status === "waiting") {
    b += `<path d="M36 88 Q22 96 24 112" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M36 88 Q22 96 24 112" fill="none" stroke="${P}" stroke-width="7" stroke-linecap="round"/>${hand(24, 114)}`;
    b += `<path d="M84 88 Q94 80 86 66" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M84 88 Q94 80 86 66" fill="none" stroke="${P}" stroke-width="7" stroke-linecap="round"/>${hand(86, 64)}`;
  } else if (status === "failed") {
    b += `<path d="M36 90 Q18 80 20 64" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M36 90 Q18 80 20 64" fill="none" stroke="${P}" stroke-width="7" stroke-linecap="round"/>${hand(20, 62)}`;
    b += `<path d="M84 90 Q102 80 100 64" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M84 90 Q102 80 100 64" fill="none" stroke="${P}" stroke-width="7" stroke-linecap="round"/>${hand(100, 62)}`;
  } else { // idle / done: arms relaxed, one with a little mug on some
    b += `<path d="M36 90 Q26 102 30 114" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M36 90 Q26 102 30 114" fill="none" stroke="${P}" stroke-width="7" stroke-linecap="round"/>${hand(30, 116)}`;
    if (prop % 2 === 0) b += `<path d="M84 90 Q94 100 86 108" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M84 90 Q94 100 86 108" fill="none" stroke="${P}" stroke-width="7" stroke-linecap="round"/><rect x="78" y="100" width="16" height="16" rx="4" fill="#fff" ${st(2.4)}/><path d="M94 104 q7 1 0 8" fill="none" ${st(2.2)}/>${hand(84, 110)}<path d="M82 96 q3 -5 0 -8 M88 96 q3 -5 0 -8" fill="none" stroke="#fff" stroke-width="2" opacity=".8" stroke-linecap="round"/>`;
    else b += `<path d="M84 90 Q96 104 90 114" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M84 90 Q96 104 90 114" fill="none" stroke="${P}" stroke-width="7" stroke-linecap="round"/>${hand(90, 116)}`;
  }
  // ----- head -----
  const eyes = () => {
    if (status === "failed") return `<path d="M44 58 l10 10 M54 58 l-10 10 M70 58 l10 10 M80 58 l-10 10" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/><path d="M50 82 q10 -7 20 0" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><path d="M92 50 q6 8 0 12 q-6 -4 0 -12 Z" fill="#8ad8ff" ${st(1.8)}/>`;
    if (status === "waiting") return `<ellipse cx="50" cy="62" rx="5.2" ry="7" fill="${INK}"/><ellipse cx="74" cy="62" rx="5.2" ry="7" fill="${INK}"/><circle cx="52" cy="59" r="2.2" fill="#fff"/><circle cx="76" cy="59" r="2.2" fill="#fff"/><path d="M54 80 h12" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
    const happy = status === "working";
    return `<ellipse cx="48" cy="62" rx="5" ry="${happy ? 6.5 : 6}" fill="${INK}"/><ellipse cx="72" cy="62" rx="5" ry="${happy ? 6.5 : 6}" fill="${INK}"/><circle cx="46.2" cy="59.5" r="2" fill="#fff"/><circle cx="70.2" cy="59.5" r="2" fill="#fff"/>
      <path d="${happy ? "M52 77 q8 8 16 0" : "M54 77 q6 5 12 0"}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  };
  const blush = `<ellipse cx="38" cy="72" rx="6" ry="3.6" fill="#ff9eb0" opacity=".7"/><ellipse cx="82" cy="72" rx="6" ry="3.6" fill="#ff9eb0" opacity=".7"/>`;
  const faceBase = `<circle cx="60" cy="60" r="34" fill="url(#face)" ${st(3)}/>`;
  const earsCat = `<path d="M30 40 L28 14 L50 28 Z" fill="${fur}" ${st(3)}/><path d="M90 40 L92 14 L70 28 Z" fill="${fur}" ${st(3)}/><path d="M33 33 L32 21 L43 28 Z" fill="#ffb4c4"/><path d="M87 33 L88 21 L77 28 Z" fill="#ffb4c4"/>`;
  if (head === "robot") {
    b += `<path d="M60 22 V10" ${st(3)}/><circle cx="60" cy="8" r="5" fill="${S}" ${st(2.6)}/>`;
    b += `<rect x="24" y="24" width="72" height="62" rx="26" fill="#f4f7ff" ${st(3)}/><rect x="14" y="48" width="12" height="20" rx="5" fill="${P}" ${st(2.6)}/><rect x="94" y="48" width="12" height="20" rx="5" fill="${P}" ${st(2.6)}/>`;
    b += `<rect x="32" y="38" width="56" height="38" rx="16" fill="#27324f" ${st(2.8)}/>`;
    const eye = status === "failed" ? `<path d="M42 50 l9 9 M51 50 l-9 9 M69 50 l9 9 M78 50 l-9 9" stroke="#ff7b7b" stroke-width="3.4" stroke-linecap="round"/>`
      : status === "waiting" ? `<circle cx="48" cy="56" r="5.5" fill="#8ad8ff"/><circle cx="72" cy="56" r="5.5" fill="#8ad8ff"/><path d="M54 68 h12" stroke="#8ad8ff" stroke-width="3" stroke-linecap="round"/>`
        : `<ellipse cx="48" cy="55" rx="5" ry="6.5" fill="#6ee0ff"/><ellipse cx="72" cy="55" rx="5" ry="6.5" fill="#6ee0ff"/><path d="M52 67 q8 7 16 0" fill="none" stroke="#6ee0ff" stroke-width="3" stroke-linecap="round"/>`;
    b += eye + `<circle cx="46" cy="52" r="1.8" fill="#fff"/><circle cx="70" cy="52" r="1.8" fill="#fff"/>`;
  } else {
    if (head === "hood") b += `<path d="M22 62 C20 24 44 12 60 12 C78 12 100 26 98 62 C96 86 80 98 60 98 C40 98 24 86 22 62 Z" fill="url(#hat)" ${st(3)}/><path d="M32 22 L26 4 L46 16 Z M88 22 L94 4 L74 16 Z" fill="${P}" ${st(2.8)}/>`;
    if (head === "dino") b += `<path d="M20 64 C18 26 42 12 60 12 C80 12 102 28 100 64 C98 90 80 100 60 100 C40 100 22 90 20 64 Z" fill="${P}" ${st(3)}/><path d="M44 14 L50 2 L56 13 M58 12 L64 0 L70 12 M72 14 L78 4 L82 18" fill="${L}" ${st(2.4)}/><circle cx="38" cy="22" r="8" fill="${fur}" ${st(2.4)}/><circle cx="82" cy="22" r="8" fill="${fur}" ${st(2.4)}/><circle cx="38" cy="22" r="3.4" fill="${INK}"/><circle cx="82" cy="22" r="3.4" fill="${INK}"/>`;
    if (head === "catears") b += earsCat;
    if (head === "fairy") {
      const hair = look.hair || shade(P, -0.08);
      b += `<path d="M28 56 L9 46 L27 76 Z M92 56 L111 46 L93 76 Z" fill="${fur}" ${st(2.6)}/>`;
      b += `<path d="M24 64 C20 26 44 14 60 14 C78 14 100 26 96 64 C98 84 92 98 84 100 L74 90 L46 90 L36 100 C28 98 22 84 24 64 Z" fill="${hair}" ${st(3)}/>`;
      b += `<circle cx="60" cy="13" r="10" fill="${hair}" ${st(3)}/><path d="M53 10 q7 -6 13 0" fill="none" stroke="#fff" stroke-width="2.6" opacity=".45" stroke-linecap="round"/>`;
    }
    if (head === "helmet") b += `<rect x="12" y="46" width="14" height="28" rx="7" fill="${P}" ${st(2.8)}/><rect x="94" y="46" width="14" height="28" rx="7" fill="${P}" ${st(2.8)}/>`;
    b += faceBase;
    if (head === "hood") b += `<path d="M24 60 C24 34 42 24 60 24 C78 24 96 34 96 60 C86 44 70 40 60 40 C48 40 34 44 24 60 Z" fill="url(#hat)" ${st(3)}/>`;
    if (head === "dino") b += `<path d="M26 58 C28 38 44 28 60 28 C76 28 92 38 94 58 C84 46 72 44 60 44 C48 44 36 46 26 58 Z" fill="${P}" ${st(3)}/>`;
    if (head === "catears") b += `<path d="M38 24 Q60 14 82 24 Q86 34 82 38 Q60 30 38 38 Q34 34 38 24 Z" fill="${P}" ${st(2.4)}/><path d="M60 22 l-10 -8 l0 14 Z M60 22 l10 -8 l0 14 Z" fill="${S}" ${st(2.2)}/><circle cx="60" cy="22" r="3.6" fill="${S}" ${st(2)}/>`;
    if (head === "helmet") b += `<path d="M26 56 C26 26 42 16 60 16 C78 16 94 26 94 56 C80 42 40 42 26 56 Z" fill="url(#hat)" ${st(3)}/><path d="M42 24 C48 20 56 19 62 19" stroke="#fff" stroke-width="3.4" opacity=".5" stroke-linecap="round" fill="none"/><circle cx="60" cy="22" r="4" fill="${S}" ${st(2)}/>`;
    if (head === "fairy") {
      const hair = look.hair || shade(P, -0.08);
      b += `<path d="M26 60 C28 34 44 24 60 24 C76 24 92 34 94 60 C88 50 80 38 68 36 C62 46 48 44 40 38 C34 44 28 52 26 60 Z" fill="${hair}" ${st(3)}/>`;
      b += `<path d="M44 30 Q52 26 60 27" fill="none" stroke="#fff" stroke-width="3" opacity=".4" stroke-linecap="round"/>`;
      b += emblem("flower", 40, 32, 9, "#ffffff") + emblem("flower", 60, 24, 10, "#ffd1e3") + emblem("flower", 80, 32, 9, "#ffffff");
      b += emblem("star", 60, 13, 8, "#ffe27a");
      b += `<path d="M94 78 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2 Z" fill="#fff3a6" ${st(1.2)}/>`;
    }
    if (head === "wizard") b += `<ellipse cx="60" cy="34" rx="44" ry="11" fill="${D}" ${st(3)}/><path d="M34 34 C40 16 52 6 74 -6 C70 8 82 20 86 34 Q60 42 34 34 Z" fill="url(#hat)" ${st(3)}/><path d="M36 30 Q60 38 84 30" fill="none" stroke="${S}" stroke-width="6" stroke-linecap="round"/>${emblem("star", 62, 14, 8, "#ffe27a")}`;
    if (head === "crown") b += "";
    if (head === "crown") b += `<path d="M36 34 L34 14 L46 24 L60 8 L74 24 L86 14 L84 34 Q60 42 36 34 Z" fill="#ffd35c" ${st(3)}/><circle cx="60" cy="14" r="3.4" fill="${P}" ${st(2)}/><circle cx="40" cy="22" r="2.6" fill="${P}" ${st(1.8)}/><circle cx="80" cy="22" r="2.6" fill="${P}" ${st(1.8)}/>`;
    if (head === "beanie") b += `<path d="M26 44 C26 18 42 10 60 10 C78 10 94 18 94 44 Q60 36 26 44 Z" fill="url(#hat)" ${st(3)}/><rect x="24" y="38" width="72" height="12" rx="6" fill="${S}" ${st(2.8)}/><circle cx="60" cy="7" r="7" fill="#fff" ${st(2.6)}/>`;
    b += eyes() + blush;
    if (status !== "failed") b += `<ellipse cx="60" cy="69" rx="3.4" ry="2.6" fill="#ffb0b8" ${st(1.6)}/>`;
  }
  if (status === "failed") b += `<path d="M96 34 l-3 -9 M104 42 l9 -3" stroke="#ffb703" stroke-width="3" stroke-linecap="round"/>`;
  return svgDoc(120, 150, b, defs);
}

// ---------- scenery ----------
export function treeSVG(kind = 0, tint = "#5ec45a") {
  const dk = shade(tint, -0.22), lt = shade(tint, 0.3);
  const defs = `<radialGradient id="g" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="${lt}"/><stop offset="1" stop-color="${dk}"/></radialGradient>`;
  let b = `<ellipse cx="60" cy="152" rx="34" ry="7" fill="#3d5a3a" opacity=".22"/><path d="M52 150 L54 106 H66 L68 150 Z" fill="#a8704c" ${st(3)}/><path d="M58 140 V112" stroke="#7a4a30" stroke-width="2.4" stroke-linecap="round"/>`;
  if (kind === 1) { // pine
    b += `<path d="M60 8 L92 60 H76 L100 104 H20 L44 60 H28 Z" fill="url(#g)" ${st(3.2)}/><path d="M42 98 H78 M46 66 H72" stroke="${lt}" stroke-width="3" opacity=".5" stroke-linecap="round"/>`;
  } else if (kind === 2) { // round with blossoms
    b += `<circle cx="60" cy="62" r="42" fill="url(#g)" ${st(3.2)}/><circle cx="34" cy="76" r="22" fill="url(#g)" ${st(3)}/><circle cx="88" cy="74" r="22" fill="url(#g)" ${st(3)}/>`;
    b += `<circle cx="46" cy="44" r="4" fill="#ffd1e3"/><circle cx="74" cy="52" r="4" fill="#ffd1e3"/><circle cx="60" cy="76" r="4" fill="#ffd1e3"/><circle cx="30" cy="74" r="3.4" fill="#ffd1e3"/><circle cx="92" cy="72" r="3.4" fill="#ffd1e3"/>`;
  } else { // fluffy
    b += `<circle cx="60" cy="48" r="32" fill="url(#g)" ${st(3.2)}/><circle cx="36" cy="72" r="26" fill="url(#g)" ${st(3)}/><circle cx="84" cy="72" r="26" fill="url(#g)" ${st(3)}/><circle cx="60" cy="84" r="24" fill="url(#g)" ${st(3)}/>`;
    b += `<path d="M44 34 Q52 26 62 28" stroke="#fff" stroke-width="4" opacity=".4" fill="none" stroke-linecap="round"/>`;
  }
  return svgDoc(120, 160, b, defs);
}
export function bushSVG(tint = "#6fcf62", flower = "#ffd1e3") {
  const dk = shade(tint, -0.2), lt = shade(tint, 0.3);
  const defs = `<radialGradient id="g" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="${lt}"/><stop offset="1" stop-color="${dk}"/></radialGradient>`;
  return svgDoc(90, 52, `<ellipse cx="45" cy="46" rx="38" ry="5" fill="#3d5a3a" opacity=".2"/><circle cx="26" cy="32" r="18" fill="url(#g)" ${st(2.8)}/><circle cx="62" cy="32" r="18" fill="url(#g)" ${st(2.8)}/><circle cx="44" cy="24" r="20" fill="url(#g)" ${st(2.8)}/><circle cx="36" cy="22" r="3" fill="${flower}"/><circle cx="56" cy="28" r="3" fill="${flower}"/><circle cx="22" cy="34" r="2.6" fill="${flower}"/>`, defs);
}
export function lampSVG() {
  const defs = `<radialGradient id="h" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".85"/><stop offset="1" stop-color="#ffe9a0" stop-opacity="0"/></radialGradient>`;
  return svgDoc(60, 150, `<circle cx="30" cy="26" r="26" fill="url(#h)"/><ellipse cx="30" cy="144" rx="16" ry="4" fill="#3d3550" opacity=".2"/><path d="M26 140 L28 44 H32 L34 140 Z" fill="#6a5a78" ${st(2.6)}/><rect x="22" y="132" width="16" height="10" rx="3" fill="#7d6b8c" ${st(2.4)}/><path d="M18 14 L30 4 L42 14 Z" fill="#6a5a78" ${st(2.6)}/><rect x="20" y="14" width="20" height="26" rx="6" fill="#ffd96a" ${st(2.6)}/><path d="M24 18 V36" stroke="#fff6c8" stroke-width="3" stroke-linecap="round"/><rect x="18" y="38" width="24" height="6" rx="3" fill="#6a5a78" ${st(2.4)}/>`, defs);
}
export function cratesSVG() {
  return svgDoc(100, 60, `<ellipse cx="50" cy="55" rx="44" ry="5" fill="#3d3550" opacity=".18"/><rect x="6" y="26" width="38" height="28" rx="3" fill="#d29a5e" ${st(2.6)}/><path d="M6 40 H44 M25 26 V54" stroke="#a8703a" stroke-width="2.6"/><rect x="48" y="20" width="44" height="34" rx="3" fill="#e0aa6c" ${st(2.6)}/><path d="M48 31 H92 M70 20 V54 M48 42 H92" stroke="#a8703a" stroke-width="2.4"/><rect x="22" y="6" width="32" height="22" rx="3" fill="#c88c52" ${st(2.6)}/><path d="M22 17 H54" stroke="#a8703a" stroke-width="2.4"/>`);
}
export function signpostSVG() {
  return svgDoc(110, 130, `<ellipse cx="42" cy="124" rx="24" ry="5" fill="#3d3550" opacity=".2"/><rect x="34" y="14" width="14" height="110" rx="3" fill="#b27a4c" ${st(2.8)}/><path d="M44 28 H100 L108 40 L100 52 H44 Z" fill="#d49a62" ${st(2.8)}/><path d="M6 60 H34 V82 H6 L0 71 Z" fill="#d49a62" ${st(2.8)}/><path d="M50 36 H92 M10 71 H28" stroke="#a8703a" stroke-width="2.4" stroke-linecap="round"/>`);
}
export function flowersSVG(c1 = "#ffd1e3", c2 = "#fff3a6") {
  const f = (x, y, c) => `<circle cx="${x}" cy="${y}" r="5" fill="${c}" ${st(1.6)}/><circle cx="${x}" cy="${y}" r="1.8" fill="#ffb347"/>`;
  return svgDoc(70, 30, `<path d="M10 26 q4 -10 0 -16 M30 26 q-2 -12 4 -20 M52 26 q3 -8 -1 -14" stroke="#4c9a2c" stroke-width="2.4" fill="none" stroke-linecap="round"/>${f(10, 9, c1)}${f(34, 5, c2)}${f(51, 11, c1)}`);
}
export function rockSVG() {
  return svgDoc(70, 40, `<ellipse cx="35" cy="36" rx="30" ry="4" fill="#3d3550" opacity=".18"/><path d="M6 34 Q4 16 22 12 Q34 4 48 12 Q66 16 64 34 Z" fill="#cfc8d8" ${st(2.8)}/><path d="M18 22 Q26 16 34 18" stroke="#fff" stroke-width="3" opacity=".6" fill="none" stroke-linecap="round"/>`);
}
export function fountainSVG() {
  const defs = `<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a8e4ff"/><stop offset="1" stop-color="#4fb3f0"/></linearGradient>`;
  return svgDoc(300, 190, `
    <ellipse cx="150" cy="140" rx="140" ry="40" fill="#7ccf4f" ${st(3)}/><ellipse cx="150" cy="140" rx="120" ry="32" fill="#8fdc5e"/>
    <ellipse cx="150" cy="126" rx="96" ry="26" fill="#d9c8b4" ${st(3)}/><ellipse cx="150" cy="122" rx="86" ry="21" fill="url(#w)" ${st(2.6)}/>
    <path d="M70 120 Q150 150 230 120" fill="none" stroke="#fff" stroke-width="3" opacity=".35" stroke-linecap="round"/>
    <path d="M126 122 V66 H174 V122 Z" fill="#e9dccb" ${st(3)}/><ellipse cx="150" cy="66" rx="40" ry="11" fill="#d9c8b4" ${st(2.8)}/><ellipse cx="150" cy="64" rx="32" ry="8" fill="url(#w)" ${st(2.2)}/>
    <path d="M140 66 V30 H160 V66 Z" fill="#e9dccb" ${st(2.8)}/><ellipse cx="150" cy="30" rx="22" ry="7" fill="#d9c8b4" ${st(2.6)}/><ellipse cx="150" cy="28" rx="16" ry="4.6" fill="url(#w)" ${st(2)}/>
    <path d="M150 28 Q150 6 150 0" stroke="#a8e4ff" stroke-width="7" stroke-linecap="round" fill="none"/>
    <path d="M150 12 Q132 10 124 36 M150 12 Q168 10 176 36" stroke="#a8e4ff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".9"/>
    <circle cx="114" cy="124" r="3" fill="#fff" opacity=".8"/><circle cx="188" cy="120" r="3" fill="#fff" opacity=".8"/>`, defs);
}
export function mascotSVG() {
  return characterSVG({ seed: 7, primary: "#ff8fb8", secondary: "#fff09a", hair: "#a468e8", status: "idle", headwear: 4, prop: 1 });
}

export function buildingEmblem(seed) { const r = rng(seed); return EMBLEMS[Math.floor(r() * EMBLEMS.length)]; }
export function emblemSVG(kind, fill) { return svgDoc(40, 40, emblem(kind, 20, 20, 30, fill)); }

// ---------- world layers (sized to the world, regenerated per width bucket) ----------
export function backdropSVG(w, h, env) {
  const T = envTheme(env);
  const r = rng(w * 31 + h);
  const defs = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.sky[0]}"/><stop offset=".7" stop-color="${T.sky[1]}"/><stop offset="1" stop-color="${T.sky[2]}"/></linearGradient>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.grass}" stop-opacity="0"/><stop offset="1" stop-color="${T.grass}"/></linearGradient>
    <linearGradient id="mt1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c4cffa"/><stop offset="1" stop-color="#dfe6fc"/></linearGradient>
    <linearGradient id="mt2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a8dca4"/><stop offset="1" stop-color="#c8ecc0"/></linearGradient>`;
  let b = `<rect width="${w}" height="${h}" fill="url(#sky)"/>`;
  if (T.stars) for (let i = 0; i < w / 14; i++) { const x = r() * w, y = r() * h * 0.5, z = 0.8 + r() * 1.8; b += `<circle cx="${x}" cy="${y}" r="${z}" fill="#fff" opacity="${0.5 + r() * 0.5}"/>`; }
  if (T.sun) { const { x, y, c, g, dim } = T.sun; b += `<circle cx="${w * x}" cy="${y}" r="46" fill="${g}" opacity="${0.75 * (1 - dim)}"/><circle cx="${w * x}" cy="${y}" r="30" fill="${c}" opacity="${1 - dim}"/>`; }
  if (T.moon) { const { x, y, dim } = T.moon; b += `<circle cx="${w * x}" cy="${y}" r="50" fill="#cfd8ff" opacity="${0.18 * (1 - dim)}"/><circle cx="${w * x}" cy="${y}" r="28" fill="#fff8dc" opacity="${1 - dim}"/><circle cx="${w * x - 9}" cy="${y - 6}" r="5" fill="#e8dfb8" opacity="${1 - dim}"/><circle cx="${w * x + 8}" cy="${y + 8}" r="3.4" fill="#e8dfb8" opacity="${1 - dim}"/>`; }
  const cloud = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${T.clouds.fill}" stroke="${T.clouds.stroke}" stroke-width="2"><ellipse cx="0" cy="0" rx="46" ry="16"/><circle cx="-18" cy="-12" r="16"/><circle cx="6" cy="-20" r="21"/><circle cx="28" cy="-9" r="14"/></g>`;
  const step = 260 / T.clouds.n;
  for (let x = 40; x < w; x += step + r() * step * 0.55) b += cloud(x, 40 + r() * 90, 0.8 + r() * 0.7);
  // mountains
  let m1 = `M0 ${h * 0.62}`;
  for (let x = 0; x <= w; x += 140) m1 += ` L${x + 70} ${h * (0.24 + r() * 0.2)} L${x + 140} ${h * 0.62}`;
  b += `<path d="${m1} V${h} H0 Z" fill="url(#mt1)" ${st(2)} opacity=".9"/>`;
  let m2 = `M0 ${h * 0.72}`;
  for (let x = -40; x <= w; x += 180) m2 += ` Q${x + 90} ${h * (0.3 + r() * 0.12)} ${x + 180} ${h * 0.72}`;
  b += `<path d="${m2} V${h} H0 Z" fill="url(#mt2)" ${st(2)}/>`;
  // far castle: walls + towers across the width, a big keep in the middle
  const wallY = h * 0.6;
  const tower = (x, ty, tw, th, roof) =>
    `<rect x="${x - tw / 2}" y="${ty}" width="${tw}" height="${th}" fill="#efe3f2" ${st(2.4)}/><path d="M${x - tw / 2 - 5} ${ty} L${x} ${ty - tw * 1.3} L${x + tw / 2 + 5} ${ty} Z" fill="${roof}" ${st(2.4)}/><path d="M${x - 5} ${ty + 14} v14 a5 5 0 0 1 10 0 v-14 a5 5 0 0 0 -10 0" fill="#ffd96a" opacity=".9"/>`;
  b += `<rect x="0" y="${wallY}" width="${w}" height="${h - wallY}" fill="#e9dcee" ${st(2.4)}/>`;
  for (let x = 0; x < w; x += 22) b += `<rect x="${x + 3}" y="${wallY - 9}" width="12" height="10" fill="#e9dcee" ${st(2)}/>`;
  const roofs = ["#6a78d8", "#8b6fd8", "#5aa0e8"];
  for (let x = 90 + r() * 60, i = 0; x < w; x += 190 + r() * 120, i++) b += tower(x, wallY - 70 - r() * 30, 34, 120, roofs[i % 3]);
  const cx = w / 2;
  b += `<rect x="${cx - 120}" y="${h * 0.3}" width="240" height="${h * 0.34}" fill="#f2e8f4" ${st(2.8)}/>`;
  for (const dx of [-120, -60, 0, 60, 120]) b += tower(cx + dx, h * 0.3 + (dx === 0 ? -50 : 6), dx === 0 ? 52 : 36, dx === 0 ? 130 : 70, roofs[(Math.abs(dx) / 60) % 3 | 0]);
  b += `<path d="M${cx} ${h * 0.3 - 50 - 52 * 1.3} V${h * 0.3 - 50 - 52 * 1.3 - 32}" ${st(3)}/><path d="M${cx} ${h * 0.3 - 50 - 52 * 1.3 - 32} l26 6 l-26 8 Z" fill="#ff8a6b" ${st(2.2)}/>`;
  // tree line
  for (let x = -20; x < w + 40; x += 38 + r() * 20) {
    const y = h - 22 - r() * 26, rad = 24 + r() * 14;
    b += `<circle cx="${x}" cy="${y}" r="${rad}" fill="${r() > 0.5 ? "#6cc860" : "#58b64e"}" ${st(2.4)}/>`;
  }
  b += `<rect y="${h - 70}" width="${w}" height="70" fill="url(#fade)"/>`;
  if (T.veil) b += `<rect width="${w}" height="${h}" fill="${T.veil[0]}" opacity="${T.veil[1]}"/>`;
  return svgDoc(w, h, b, defs);
}

export function groundSVG(w, h, bands) {
  const r = rng(w * 7 + h);
  let b = "";
  for (let i = 0; i < w * h / 9000; i++) {
    const x = r() * w, y = r() * h;
    b += r() > 0.5 ? `<path d="M${x} ${y} q-3 -9 -6 -11 M${x} ${y} q2 -10 3 -13 M${x} ${y} q4 -8 8 -10" stroke="#6cc060" stroke-width="2.4" fill="none" stroke-linecap="round"/>`
      : `<circle cx="${x}" cy="${y}" r="3.6" fill="${["#fff", "#ffd1e3", "#fff3a6"][Math.floor(r() * 3)]}" opacity=".9"/><circle cx="${x}" cy="${y}" r="1.3" fill="#ffb347"/>`;
  }
  for (const { y, h: bh } of bands) {
    b += `<path d="M-20 ${y} Q${w * 0.2} ${y - 18} ${w * 0.5} ${y} T${w + 20} ${y} V${y + bh} Q${w * 0.8} ${y + bh + 16} ${w * 0.5} ${y + bh} T-20 ${y + bh} Z" fill="#f2dcc6" ${st(3)}/>`;
    b += `<path d="M-20 ${y + 8} Q${w * 0.2} ${y - 10} ${w * 0.5} ${y + 8} T${w + 20} ${y + 8}" fill="none" stroke="#fff3e4" stroke-width="3" opacity=".7"/>`;
    for (let k = 0; k < w / 38; k++) {
      const x = r() * w, yy = y + 14 + r() * (bh - 26);
      b += `<ellipse cx="${x}" cy="${yy}" rx="${10 + r() * 8}" ry="${5 + r() * 3}" fill="#ead0b6" opacity=".8"/>`;
    }
  }
  return svgDoc(w, h, b);
}

export function footerSVG(w, h, env) {
  const T = envTheme(env);
  const r = rng(w * 13 + h);
  const defs = `<linearGradient id="riv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.river[0]}"/><stop offset="1" stop-color="${T.river[1]}"/></linearGradient>`;
  const ry = h * 0.5;
  let b = `<path d="M0 ${ry} Q${w * 0.25} ${ry - 12} ${w * 0.5} ${ry} T${w} ${ry} V${h} H0 Z" fill="#cdbfae" ${st(3)}/>`;
  for (let x = 0; x < w; x += 46) b += `<path d="M${x} ${ry + 2} v14" stroke="#b09c88" stroke-width="2" opacity=".8"/>`;
  b += `<path d="M0 ${ry + 16} Q${w * 0.25} ${ry + 4} ${w * 0.5} ${ry + 16} T${w} ${ry + 16} V${h} H0 Z" fill="url(#riv)" ${st(3)}/>`;
  for (let i = 0; i < w / 60; i++) { const x = r() * w, y = ry + 36 + r() * (h - ry - 50); b += `<path d="M${x} ${y} q12 -7 24 0 q12 7 24 0" fill="none" stroke="#fff" stroke-width="3" opacity=".6" stroke-linecap="round"/>`; }
  // bridge (front view) in the middle
  const cx = w / 2;
  b += `<path d="M${cx - 150} ${ry + 4} Q${cx} ${ry - 56} ${cx + 150} ${ry + 4} V${ry + 70} H${cx - 150} Z" fill="#d9a07a" ${st(3.2)}/>`;
  b += `<path d="M${cx - 96} ${ry + 70} V${ry + 30} A96 62 0 0 1 ${cx + 96} ${ry + 30} V${ry + 70} Z" fill="#6bbfee" ${st(3)}/>`;
  for (let k = -5; k <= 5; k++) b += `<path d="M${cx + k * 28} ${ry - 30 + Math.abs(k) * 6} v16" stroke="#b97d58" stroke-width="2.4" opacity=".7"/>`;
  b += `<path d="M${cx - 150} ${ry + 4} Q${cx} ${ry - 56} ${cx + 150} ${ry + 4}" fill="none" stroke="#f0c4a0" stroke-width="7" stroke-linecap="round"/>`;
  b += `<rect x="${cx - 168}" y="${ry - 20}" width="26" height="52" rx="6" fill="#d9a07a" ${st(3)}/><rect x="${cx + 142}" y="${ry - 20}" width="26" height="52" rx="6" fill="#d9a07a" ${st(3)}/>`;
  return svgDoc(w, h, b, defs);
}

// A little horse-drawn carriage, facing right (it drives left to right). Wheels are separate so
// the app can spin them; here they are drawn static. roof/accent come from the space's theme.
export function carriageSVG(roof = "#a468e8", accent = "#ffd23f") {
  const dark = shade(roof, -0.22), light = shade(roof, 0.35);
  const wheel = (cx) => `<circle cx="${cx}" cy="124" r="25" fill="#c98f5c" ${st(3.2)}/><circle cx="${cx}" cy="124" r="17" fill="#f3d3a8" ${st(2)}/>` +
    [0, 45, 90, 135].map((a) => `<path d="M${cx - 17 * Math.cos((a * Math.PI) / 180)} ${124 - 17 * Math.sin((a * Math.PI) / 180)} L${cx + 17 * Math.cos((a * Math.PI) / 180)} ${124 + 17 * Math.sin((a * Math.PI) / 180)}" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`).join("") +
    `<circle cx="${cx}" cy="124" r="5.5" fill="${accent}" ${st(2.2)}/>`;
  const leg = (x, y) => `<rect x="${x - 2}" y="${y}" width="13" height="34" rx="6" fill="#fffdf8" ${st(2.6)}/><rect x="${x - 3}" y="${y + 27}" width="15" height="9" rx="4" fill="${dark}" ${st(2.2)}/>`;
  const body = [
    `<ellipse cx="160" cy="146" rx="150" ry="7" fill="#3d3550" opacity=".18"/>`,
    // far legs, then body, then near legs
    leg(250, 104), leg(292, 104),
    // shaft + harness
    `<path d="M168 104 L262 98" stroke="#b27a4c" stroke-width="6" stroke-linecap="round"/><path d="M168 104 L262 98" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" opacity=".5"/>`,
    // horse body, tail, neck, head
    `<path d="M236 78 q-26 -6 -30 16 q-2 14 8 20 q-14 4 -18 -10 q-4 -26 20 -34 z" fill="${accent}" ${st(2.6)}/>`,
    `<ellipse cx="268" cy="92" rx="40" ry="26" fill="#fffdf8" ${st(3)}/>`,
    `<path d="M292 84 q14 -34 36 -44 q16 -6 22 6 q4 14 -8 24 q-10 8 -22 8 q-6 22 -20 34 z" fill="#fffdf8" ${st(3)}/>`,
    `<path d="M298 66 q-2 -28 22 -40 q-4 16 4 26 z" fill="${accent}" ${st(2.4)}/>`,
    `<path d="M322 34 l4 -18 l10 16 z" fill="#fffdf8" ${st(2.4)}/><path d="M326 32 l1 -10 l5 9 z" fill="#ffb8c9"/>`,
    `<ellipse cx="326" cy="52" rx="26" ry="21" fill="#fffdf8" ${st(3)}/><ellipse cx="344" cy="62" rx="15" ry="11" fill="#fffdf8" ${st(2.6)}/><circle cx="349" cy="60" r="2.2" fill="${INK}"/>`,
    `<circle cx="332" cy="46" r="4" fill="${INK}"/><circle cx="333.3" cy="44.6" r="1.4" fill="#fff"/><ellipse cx="326" cy="58" rx="5" ry="3.4" fill="#ffb8c9" opacity=".85"/>`,
    `<path d="M342 69 q4 3 8 0" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    // harness band + bell
    `<path d="M252 70 q22 22 4 52" stroke="${roof}" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M252 70 q22 22 4 52" stroke="${INK}" stroke-width="1.4" fill="none" opacity=".5"/>`,
    `<circle cx="296" cy="76" r="5.6" fill="${accent}" ${st(2)}/>`,
    leg(232, 108), leg(274, 108),
    // cab
    `<rect x="18" y="52" width="150" height="66" rx="14" fill="${roof}" ${st(3.4)}/>`,
    `<path d="M18 96 H168" stroke="${dark}" stroke-width="3"/><rect x="18" y="52" width="150" height="14" rx="7" fill="${light}" opacity=".55"/>`,
    `<path d="M8 56 Q93 -2 178 56 Z" fill="${dark}" ${st(3.4)}/><path d="M22 52 Q93 10 164 52" stroke="${light}" stroke-width="4" fill="none" stroke-linecap="round" opacity=".7"/>`,
    `<circle cx="93" cy="14" r="6" fill="${accent}" ${st(2.4)}/>`,
    `<rect x="34" y="64" width="40" height="38" rx="10" fill="#d8f0ff" ${st(2.8)}/><path d="M42 72 l10 -2 M42 82 l6 -1" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
    `<rect x="98" y="64" width="40" height="38" rx="10" fill="#d8f0ff" ${st(2.8)}/><path d="M106 72 l10 -2 M106 82 l6 -1" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
    `<path d="M86 60 V112" stroke="${INK}" stroke-width="2.4"/><circle cx="80" cy="90" r="2.6" fill="${accent}" ${st(1.6)}/>`,
    `<rect x="150" y="88" width="14" height="10" rx="4" fill="#ffe9a0" ${st(2)}/>`,
    wheel(52), wheel(138),
  ];
  return svgDoc(372, 152, body.join(""));
}

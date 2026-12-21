import { shared, setShared } from "herdr";
// Tactical formation. x = fraction of the stage width where the character's feet are. h = sprite height (art x3).
export const ROLES = [
  { id: "warrior", name: "Aric",   title: "Warrior", x: 0.68,  depth: 0, w: 72, h: 115, color: "#b8c2d6" },
  { id: "rogue",   name: "Shade",  title: "Rogue",   x: 0.585, depth: 1, w: 94, h: 100, color: "#9a5cc8" },
  { id: "mage",    name: "Lyra",   title: "Mage",    x: 0.49,  depth: 0, w: 70, h: 120, color: "#5b7cf0" },
  { id: "cleric",  name: "Selene", title: "Cleric",  x: 0.395, depth: 1, w: 60, h: 118, color: "#f1d27a" },
  { id: "ranger",  name: "Darin",  title: "Ranger",  x: 0.30,  depth: 0, w: 74, h: 112, color: "#4fb37a" },
];
export const ENEMY_X = 0.88;
export const ART = "mods/guild-banner/art";
const BY = Object.fromEntries(ROLES.map((r) => [r.id, r]));
const hash = (s) => { let h = 5381; for (const c of String(s)) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return h; };

// Every real agent gets one class, chosen pseudo-randomly from its address and kept for as long as the agent lives.
// Classes are handed out without repeats until all five are taken. Only the banner writes the map; others read it.
export function syncAssign(list) {
  const prev = shared("guild.assign") ?? {};
  const next = {}, taken = new Set();
  for (const a of list) if (BY[prev[a.address]]) { next[a.address] = prev[a.address]; taken.add(prev[a.address]); }
  for (const a of list) {
    if (next[a.address]) continue;
    if (taken.size >= ROLES.length) taken.clear();
    const start = hash(a.address) % ROLES.length;
    let id = ROLES[start].id;
    for (let k = 0; k < ROLES.length; k++) { const c = ROLES[(start + k) % ROLES.length].id; if (!taken.has(c)) { id = c; break; } }
    next[a.address] = id; taken.add(id);
  }
  if (JSON.stringify(next) !== JSON.stringify(prev)) setShared("guild.assign", next);
  return next;
}
export function roleFor(address) {
  const m = shared("guild.assign") ?? {};
  return BY[m[address]] ?? ROLES[hash(address) % ROLES.length];
}

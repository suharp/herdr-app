import { View, div, image } from "gpui-kit";
import { agents, window, shared } from "herdr";
import { ROLES, ENEMY_X, ART, syncAssign, roleFor } from "./roles.js";
import { SPR } from "./sprites.js";
import { clickAgent } from "./actions.js";
const IDLE_H = { warrior: 116, rogue: 100, mage: 116, ranger: 116, cleric: 116 };   // head height of the idle pose, for labels and click areas

const BANNER_H = 220, BG_W = Math.round(BANNER_H * 1890 / 380);   // the scene tile keeps its 1890:380 shape
const ALERT = 350, MOVE = 700;            // ms: "quest received" beat, then walk to position
const clamp = (v) => Math.max(0, Math.min(1, v));
const ease = (u) => u * u * (3 - 2 * u);
const COLOR = { working: "#f1b84a", blocked: "#ff6a5a", done: "#6ad28a", idle: "#8f94ab" };
// Per-class action loop. Frames 4..7 of each sheet play during the first 60% of the period;
// `hit` is when the blow lands (ms into the period), null = no blow (support class).
const ACT = { warrior: { P: 1100, hit: 400 }, rogue: { P: 900, hit: 430 }, mage: { P: 1500, hit: 760 }, ranger: { P: 1400, hit: 760 }, cleric: { P: 2800, hit: null } };

const timeOfDay = () => { const h = new Date().getHours(); return h < 5 || h >= 19 ? "night" : h < 7 || h >= 17 ? "dusk" : "day"; };
const sessionName = (a) => a.pane_name || a.title || a.tab_name || a.space_name || "session";

export default class GuildBanner extends View {
  init(_props, cx) {
    this.size = { width: 1200, height: BANNER_H };
    this.actors = {};
    this.enemy = { st: "none", since: 0 };
    this.lastNotify = 0;
    this.ghosts = []; this.notices = []; this.booted = false;
    // One cheap timer drives everything. It only redraws while something moves (fast) or when the idle
    // sprite frame flips (slower), and never while the window is hidden. Rain/snow use native loops instead.
    cx.timer.every(80, (cx2) => {
      if (window()?.visible === false) return;
      const now = Date.now();
      this.step(now);
      if (this.busy() || now - this.lastNotify > 220) { this.lastNotify = now; cx2.notify(); }
    });
  }

  slots(list) {
    const seen = {};
    return list.slice(0, 8).map((a) => {
      const role = roleFor(a.address);
      const dup = (seen[role.id] = (seen[role.id] ?? -1) + 1);
      return { a, role, dup };
    });
  }
  home(role, dup = 0) { return role.x * this.size.width - dup * 60; }
  // Melee fighters line up in front of the enemy, a fixed distance apart, so they never stand on top of each other.
  target(role, dup, slots, addr) {
    if (role.id !== "warrior" && role.id !== "rogue") return this.home(role, dup);
    const melee = slots.filter((x) => x.role.id === "warrior" || x.role.id === "rogue")
      .sort((p, q) => (p.role.id === q.role.id ? p.dup - q.dup : p.role.id === "warrior" ? -1 : 1));
    const rank = Math.max(0, melee.findIndex((x) => x.a.address === addr));
    return ENEMY_X * this.size.width - 170 - rank * 125;
  }
  posX(ac, now) {
    if (ac.st === "working") return ac.from + (ac.to - ac.from) * ease(clamp((now - ac.since - ALERT) / MOVE));
    if (ac.st === "return") return ac.from + (ac.to - ac.from) * ease(clamp((now - ac.since) / MOVE));
    if (ac.st === "idle") return ac.home;
    return ac.from;
  }
  busy() {
    const now = Date.now();
    return Object.values(this.actors).some((a) => a.st !== "idle" || (a.joinAt && now - a.joinAt < 1500)) || this.enemy.st !== "none" || this.ghosts.length > 0 || this.notices.length > 0;
  }
  notice(text, color, now) { this.notices.push({ text, color, until: now + 2800, at: now }); if (this.notices.length > 3) this.notices.shift(); }

  // Real agent status changes -> visual state. Nothing is invented: only the four statuses Herdr reports.
  step(now) {
    const list = agents();
    syncAssign(list);
    const slots = this.slots(list);
    const alive = new Set(slots.map((s) => s.a.address));
    for (const k of Object.keys(this.actors)) if (!alive.has(k)) {          // an adventurer leaves: keep a ghost to play the farewell
      const gone = this.actors[k];
      this.ghosts.push({ role: gone.role, x: this.posX(gone, now), name: gone.name, since: now, depth: gone.role.depth });
      this.notice(`${gone.name} left the guild`, "#a9a3b8", now);
      delete this.actors[k];
    }
    this.ghosts = this.ghosts.filter((g) => now - g.since < 1600);
    this.notices = this.notices.filter((n) => n.until > now);
    slots.forEach(({ a, role, dup }) => {
      const home = this.home(role, dup);
      let ac = this.actors[a.address];
      if (!ac) {                                                            // an adventurer arrives (not for the ones already here at start)
        ac = this.actors[a.address] = { st: "idle", since: now, from: home, to: home, home, status: "idle", joinAt: this.booted ? now : 0 };
        if (this.booted) this.notice(`✦ ${sessionName(a)} joined the guild`, "#ffd36a", now);
      }
      ac.home = home; ac.role = role; ac.name = sessionName(a);
      const cur = this.posX(ac, now);
      const s = a.status;
      if (s !== ac.status) {
        const prev = ac.status; ac.status = s; ac.from = cur; ac.since = now;
        if (s === "working") { ac.st = "working"; ac.to = this.target(role, dup, slots, a.address); }
        else if (s === "blocked") { ac.st = "blocked"; ac.to = cur; }
        else if (s === "done" && prev === "working") { ac.st = "victory"; ac.to = cur; }
        else { ac.st = Math.abs(cur - home) > 2 ? "return" : "idle"; ac.to = home; }
      }
      if (ac.st === "victory" && now - ac.since > 1500) { ac.st = "return"; ac.since = now; ac.from = cur; ac.to = home; }
      if (ac.st === "return" && now - ac.since > MOVE) { ac.st = "idle"; ac.since = now; }
    });
    this.booted = true;
    const open = list.some((a) => a.status === "working" || a.status === "blocked");
    const e = this.enemy;
    if (open) { if (e.st !== "alive") this.enemy = { st: "alive", since: now }; }
    else if (e.st === "alive") this.enemy = list.some((a) => a.status === "done") ? { st: "defeated", since: now } : { st: "none", since: now };
    else if (e.st === "defeated" && now - e.since > 2600) this.enemy = { st: "none", since: now };
  }

  weatherLayer(width) {
    const w = (shared("guild.weather")?.text ?? "").toLowerCase();
    const rain = /rain|drizzle|shower|thunder|storm/.test(w), snow = /snow|sleet|blizzard/.test(w);
    const gloom = /overcast|cloud|fog|mist|haze/.test(w) ? 0.18 : 0;
    const out = [];
    if (rain || snow || gloom) out.push(div().absolute().left(0).top(0).w(width).h(BANNER_H).bg(rain ? "#0b1230" : "#10162a").opacity(rain ? 0.32 : snow ? 0.2 : gloom));
    const n = rain ? 34 : snow ? 22 : 0;
    for (let k = 0; k < n; k++) {
      const x = (k * 193 + 37) % Math.max(width, 1), period = rain ? 520 + (k * 71) % 380 : 2600 + (k * 131) % 1800;
      out.push((rain ? div().w(1).h(14).bg("#bcd0ff") : div().w(3).h(3).rounded_full().bg("#ffffff")).absolute().left(x)
        .loop("top", { from: -20 - (k % 7) * 12, to: BANNER_H, period }).opacity(rain ? 0.55 : 0.8));
    }
    return out;
  }

  render() {
    const now = Date.now();
    const { width } = this.size;
    const list = agents();
    const ground = 10;
    const tod = timeOfDay();
    const tiles = Math.ceil(width / BG_W) + 1;
    const ex = ENEMY_X * width;
    const els = [];
    let enemyHit = false;
    const labels = [];

    this.slots(list).forEach(({ a, role, dup }, i) => {
      const home = this.home(role, dup);
      const ac = this.actors[a.address] ?? { st: "idle", since: now, from: home, to: home, home };
      const x = this.posX(ac, now);
      const bottom = role.depth ? 24 : ground;
      const acting = ac.st === "working" && now - ac.since > ALERT + MOVE;
      const ta = acting ? now - ac.since - ALERT - MOVE : 0;
      const cfg = ACT[role.id], ph = acting ? ta % cfg.P : 0;
      let dx = 0, dy = 0;
      if (acting && role.id === "warrior" && ph < 600) dx = Math.round(26 * Math.sin((ph / 600) * Math.PI));
      if (ac.st === "victory") dy = Math.round(16 * Math.abs(Math.sin((now - ac.since) / 230)));
      if (ac.st === "blocked") dx = Math.round(2 * Math.sin(now / 60));
      if (acting && cfg.hit != null && ph >= cfg.hit && ph < cfg.hit + 180) enemyHit = true;
      // arrival: a beam of light, a summoning ring, the adventurer descends and fades in
      const ja = ac.joinAt ? now - ac.joinAt : 99999, joining = ja < 1400;
      let alpha = 1;
      if (joining) {
        const u = clamp((ja - 250) / 750); alpha = ease(u); dy += Math.round((1 - ease(u)) * 46);
        const sx0 = Math.round(x), bb = role.depth ? 24 : ground;
        const beamOp = ja < 250 ? ja / 250 : clamp(1 - (ja - 250) / 1000), r = clamp(ja / 900), span = 30 + r * 120;
        els.push(div().absolute().left(sx0 - 28).bottom(bb - 4).w(56).h(160).bg("#ffe9a0").opacity(0.26 * beamOp));
        els.push(div().absolute().left(sx0 - 7).bottom(bb - 4).w(14).h(160).bg("#fffbe0").opacity(0.6 * beamOp));
        els.push(div().absolute().left(Math.round(sx0 - span / 2)).bottom(Math.round(bb - span * 0.11 + 2)).w(Math.round(span)).h(Math.round(span * 0.22)).rounded_full().bg("#ffd36a").opacity(0.3 * (1 - r)));
        for (let k = 0; k < 6; k++) els.push(div().absolute().left(sx0 + ((k * 37) % 90) - 45).bottom(bb + 10 + Math.round(clamp(ja / 1400) * (60 + k * 9))).text_size(11 + (k % 3) * 3).text_color("#ffe08a").opacity(1 - ja / 1400).child("✦"));
      }

      // frame: 0-3 idle loop, 4-7 attack/cast sequence (first 60% of each action period)
      let fi = (Math.floor(now / 230) + i) % 4;
      if (acting && ph < cfg.P * 0.6) fi = 4 + Math.min(3, Math.floor(ph / (cfg.P * 0.15)));
      const spr = SPR[role.id];
      const left = Math.round(x - spr.w / 2) + dx;
      const sx = Math.round(x);

      if (acting && role.id === "ranger" && ph > 420 && ph < cfg.hit) {      // the arrow leaves the bow on the release frame and flies to the target
        const u = (ph - 420) / (cfg.hit - 420), x0 = sx + 50, x1 = ex - 50;
        els.push(image(`${ART}/arrow.png`).absolute().left(Math.round(x0 + (x1 - x0) * u * u * (3 - 2 * u * 0.0) )).bottom(bottom + 72).w(47).h(10));
      }
      if (acting && role.id === "mage" && ph > cfg.hit && ph < cfg.hit + 420) {
        const u = (ph - cfg.hit) / 420;
        els.push(div().absolute().left(Math.round(sx + 60 + (ex - 70 - (sx + 60)) * u)).bottom(bottom + 60).w(18).h(18).rounded_full().bg("#f0c8ff").border(3).border_color("#a45cff"));
      }
      if (acting && role.id === "cleric" && ph > 450 && ph < 2400) {
        // a soft wave of light from the cleric, then a column of light and rising sparks on every ally
        const u = clamp((ph - 450) / 1950), wave = ease(clamp(u * 1.4)), fade = 1 - u, span = 60 + wave * width * 0.5;
        els.push(div().absolute().left(Math.round(sx - span / 2)).bottom(Math.round(bottom - span * 0.08)).w(Math.round(span)).h(Math.round(span * 0.16)).rounded_full().bg("#ffd36a").opacity(0.14 * fade));
        els.push(div().absolute().left(Math.round(sx - span * 0.35)).bottom(Math.round(bottom - span * 0.05)).w(Math.round(span * 0.7)).h(Math.round(span * 0.1)).rounded_full().bg("#fff2b0").opacity(0.16 * fade));
        const pulse = Math.sin(Math.PI * clamp((ph - 700) / 1500));
        if (pulse > 0) this.slots(list).forEach(({ a: a2, role: r2, dup: d2 }, n) => {
          const ax = Math.round(this.posX(this.actors[a2.address] ?? { st: "idle", home: this.home(r2, d2) }, now)), ab = r2.depth ? 24 : ground, hh = IDLE_H[r2.id] + 34;
          els.push(div().absolute().left(ax - 26).bottom(ab).w(52).h(hh).bg("#ffe9a0").opacity(0.12 * pulse));
          els.push(div().absolute().left(ax - 14).bottom(ab).w(28).h(hh).bg("#fff4c8").opacity(0.14 * pulse));
          els.push(div().absolute().left(ax - 34).bottom(ab - 5).w(68).h(14).rounded_full().bg("#ffd36a").opacity(0.4 * pulse));
          for (let k = 0; k < 6; k++) {
            const rise = clamp((ph - 700 - k * 90) / 1300);
            els.push(div().absolute().left(ax + ((k * 29 + n * 11) % 56) - 28).bottom(ab + 8 + Math.round(rise * (60 + k * 8))).text_size(k % 2 ? 14 : 11).font_bold()
              .text_color(k % 2 ? "#ffe68a" : "#fff7d0").opacity(Math.sin(Math.PI * rise) * 0.95).child(k % 2 ? "+" : "✦"));
          }
        });
      }
      const name = sessionName(a);
      els.push(div().absolute().left(Math.round(x - (role.id === "rogue" ? 36 : 28)) + dx).bottom(bottom - 4).w(role.id === "rogue" ? 72 : 56).h(10).rounded_full().bg("#000000").opacity(0.38 * alpha));
      els.push(div().id(`slot-${a.address}`).absolute().left(left).bottom(bottom + dy).w(spr.w).h(spr.h)
        .child(image(`${ART}/${role.id}-${fi}.png`).absolute().left(0).bottom(0).w(spr.w).h(spr.h).opacity(alpha)));
      // clickable area around the body (not the whole canvas, which is wide because of the effects)
      els.push(div().id(`hit-${a.address}`).absolute().left(Math.round(x - 36) + dx).bottom(bottom + dy).w(72).h(IDLE_H[role.id]).cursor_pointer()
        .tooltip(`${name} · click: terminal · double-click: profile`)
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((e) => clickAgent(a, e)));
      // label above the head: session name (+ "!" when it needs attention)
      const tag = ac.st === "blocked" || (ac.st === "working" && now - ac.since < ALERT);
      labels.push({ x: Math.round(x) + dx, base: bottom + dy + IDLE_H[role.id] + 6, make: (b) => div().absolute().left(Math.round(x - 90) + dx).bottom(b).w(180).flex().justify_center()
        .when(alpha > 0.6, (el) => el.child(div().px(7).py(1).rounded(8).bg(tag ? (ac.st === "blocked" ? "#ff6a5a" : "#f1b84a") : "#0b0d1acc").border(1).border_color(COLOR[a.status])
          .text_size(10).text_color(tag ? "#14121c" : COLOR[a.status]).font_semibold().max_w(150).truncate().child(tag ? `! ${name}` : name))) });
    });
    // names that would sit on top of each other are stacked on separate rows
    const placed = [];
    labels.sort((p, q) => p.x - q.x).forEach((l) => {
      let lvl = 0; while (placed.some((o) => o.lvl === lvl && Math.abs(o.x - l.x) < 170)) lvl++;
      placed.push({ x: l.x, lvl }); els.push(l.make(l.base + lvl * 24));
    });

    // farewell: the adventurer dissolves into light and drifts upward
    this.ghosts.forEach((gh) => {
      const a = now - gh.since, u = clamp(a / 1100), spr = SPR[gh.role.id], bb = gh.depth ? 24 : ground, sx0 = Math.round(gh.x);
      const beamOp = a < 300 ? a / 300 : clamp(1 - (a - 300) / 1100), span = 150 - u * 110;
      els.push(div().absolute().left(Math.round(sx0 - span / 2)).bottom(Math.round(bb - span * 0.11 + 2)).w(Math.round(span)).h(Math.round(span * 0.22)).rounded_full().bg("#bfc8ff").opacity(0.3 * (1 - u)));
      els.push(div().absolute().left(sx0 - 22).bottom(bb - 4).w(44).h(150).bg("#cfd6ff").opacity(0.2 * beamOp));
      els.push(image(`${ART}/${gh.role.id}-${Math.floor(now / 230) % 4}.png`).absolute().left(Math.round(gh.x - spr.w / 2)).bottom(bb + Math.round(ease(u) * 50)).w(spr.w).h(spr.h).opacity(1 - ease(u)));
      for (let k = 0; k < 6; k++) els.push(div().absolute().left(sx0 + ((k * 41) % 80) - 40).bottom(bb + 20 + Math.round(clamp(a / 1500) * (50 + k * 14))).text_size(10 + (k % 3) * 3).text_color("#cfd6ff").opacity(1 - a / 1500).child("✦"));
    });

    const e = this.enemy;
    if (e.st !== "none") {
      const g = SPR.goblin, age = now - e.since;
      const u = e.st === "defeated" ? clamp((age - 900) / 1700) : 0;
      let fi = Math.floor(now / 240) % 4;
      if (e.st === "alive" && enemyHit) fi = 6;
      if (e.st === "defeated") fi = age < 280 ? 6 : 7;
      const rise = e.st === "alive" ? clamp(age / 400) : 1;
      els.push(div().absolute().left(Math.round(ex - 34)).bottom(ground - 5).w(68).h(11).rounded_full().bg("#000000").opacity(0.38 * Math.min(rise, 1 - u)));
      els.push(image(`${ART}/goblin-${fi}.png`).absolute().left(Math.round(ex - g.w / 2 + (enemyHit && e.st === "alive" ? 6 : 0))).bottom(ground).w(g.w).h(g.h).opacity(Math.min(rise, 1 - u)));
    }

    const quest = list.find((a) => a.status === "working");
    return div().id("guild-banner").size_full().relative().overflow_hidden().bg("#0b0f2a")
      .on_size_change((s, cx2) => { if (s.width !== this.size.width) { this.size = { width: s.width, height: BANNER_H }; cx2.notify(); } })
      .children(Array.from({ length: tiles }, (_, k) => image(`${ART}/scene-${tod}${k % 2}.png`).absolute().left(k * BG_W).top(0).w(BG_W).h(BANNER_H)))
      .children(this.weatherLayer(width))
      .children(els)
      .children(this.notices.map((n, i) => div().absolute().left(Math.round(width / 2 - 150)).top(12 + i * 30).w(300).flex().justify_center()
        .opacity(Math.min(1, (n.until - now) / 400, (now - n.at) / 200 + 0.2))
        .child(div().px(14).py(4).rounded(12).bg("#0b0d1aee").border(1).border_color(n.color).text_size(12).font_semibold().text_color(n.color).child(n.text))))
      .child(div().absolute().left(14).top(12).px(12).py(8).rounded(4).bg("#0b0d1ae6").border(2).border_color("#a8812f").flex().flex_col().gap(3).min_w(190)
        .child(div().text_size(10).font_bold().text_color("#f1d27a").child(quest ? "ACTIVE QUEST" : "GUILD HALL"))
        .child(div().text_size(13).font_semibold().text_color("#f3ecd8").truncate().max_w(260).child(quest ? sessionName(quest) : "No active quest"))
        .child(div().text_size(10).text_color("#a9a3b8").child(quest ? `${quest.program.name} · in progress` : "The guild rests")));
  }
}

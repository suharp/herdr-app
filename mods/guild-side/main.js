import { View, div, image } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { agents, spaces, run, setAgentOrder, props, exec, setShared, appHome, readTextFile } from "herdr";
import { ROLES, ART, roleFor } from "./roles.js";
import { clickAgent, openProfile, openSpace, openUsage, openParty, dbl } from "./actions.js";

const GOLD = "#e0b24a", GOLD_D = "#a8812f", INK = "#14121c", PANEL = "#1c1926", TEXT = "#f3ecd8", MUTED = "#a9a3b8";
const STATUS = { working: "#f1b84a", blocked: "#ff6a5a", done: "#6ad28a", idle: "#8f94ab" };
const VERB = { working: "On a quest", blocked: "Needs you", done: "Quest done", idle: "Resting" };

const REF = "mods/guild-banner/ref";
const PORT = { warrior: "aric", mage: "lyra", rogue: "shade", ranger: "darin", cleric: "selene" };
const tok = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + "B" : n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : n >= 1e3 ? Math.round(n / 1e3) + "K" : String(n));
const sum = (u) => u.input + u.output + u.cache_write;
const until = (t) => { const m = Math.max(0, Math.round((t * 1000 - Date.now()) / 60000)); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
// Plan limits as Claude Code itself reports them (what /usage shows). Its status line stores them; we only read the file.
async function limits() {
  try {
    const t = await readTextFile(`${appHome()}/kingdom-cache/usage.json`);
    const d = t && JSON.parse(t);
    return d?.rate_limits ? { at: d.at, five_hour: d.rate_limits.five_hour, seven_day: d.rate_limits.seven_day } : null;
  } catch (_e) { return null; }
}
const pctColor = (p) => (p >= 85 ? "#ff6a5a" : p >= 60 ? "#f1b84a" : "#6ad28a");
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ago = (ms) => {
  if (!ms) return "";
  const m = Math.floor((Date.now() - ms) / 60000);
  return m < 1 ? "<1m" : m < 60 ? `${m}m` : `${Math.floor(m / 60)}h`;
};

export default class GuildSide extends View {
  init(_p, cx) {
    this.scroll = ScrollHandle.new();
    this.prev = null; this.born = {}; this.ghosts = []; this.usage = null;
    // Claude Code usage comes from its local session logs. Refreshed once a minute.
    const load = async () => { try { const r = await exec("python3", ["-I", `${appHome()}/mods/guild-side/usage.py`], { timeout: 20000 }); this.usage = JSON.parse(r.stdout); this.usage.limits = this.keepLimits(await limits()); setShared("guild.usage", this.usage); cx.notify(); } catch (_e) { /* keep the last numbers */ } };
    load(); cx.timer.every(60000, load);
    // Only ticks while a join/leave animation is playing.
    cx.timer.every(120, (cx2) => { const now = Date.now(); if (this.ghosts.length || Object.values(this.born).some((t) => now - t < 2400)) cx2.notify(); });
  }

  heading(icon, label, right) {
    return h_flex().items_center().justify_between().px(14).pt(14).pb(6)
      .child(h_flex().items_center().gap(7).child(div().text_size(12).text_color(GOLD).child(icon)).child(div().text_size(12).font_bold().text_color(GOLD).child(label)))
      .when(!!right, (el) => el.child(right));
  }

  // Small icon button inside a row. Presses are stopped so they don't also select the row or drag the window.
  tool(id, glyph, tip, fn, danger) {
    return div().id(id).w(20).h(20).flex_none().flex().items_center().justify_center().rounded(4).cursor_pointer()
      .text_size(12).text_color(MUTED).tooltip(tip).hover((e) => e.bg(danger ? "#4a1f26" : "#33304a").text_color(danger ? "#ff8a7a" : TEXT))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((e, cx) => { cx.stop_propagation(); fn(); }).child(glyph);
  }

  // Claude Code sometimes leaves a window out when it refreshes its status line. Keep the last good value until that window resets.
  keepLimits(lim) {
    this.lastLim ??= {};
    const out = { at: lim?.at ?? 0, five_hour: lim?.five_hour ?? null, seven_day: lim?.seven_day ?? null };
    for (const k of ["five_hour", "seven_day"]) {
      const x = out[k];
      if (typeof x?.used_percentage === "number") this.lastLim[k] = x;
      else if (this.lastLim[k] && this.lastLim[k].resets_at * 1000 > Date.now()) out[k] = { ...this.lastLim[k], kept: true };
      else out[k] = null;
    }
    return out;
  }

  usageCard() {
    const u = this.usage;
    const row = (l, v, c) => h_flex().justify_between().child(div().text_size(11).text_color(MUTED).child(l)).child(div().text_size(11).text_color(c ?? TEXT).child(v));
    if (!u) return v_flex().mx(8).mb(8).px(12).py(8).rounded(5).bg(PANEL).border(1).border_color("#2a2536").child(div().text_size(11).font_bold().text_color(GOLD).child("Claude Code usage")).child(div().text_size(11).text_color(MUTED).child("Reading session logs…"));
    const max = Math.max(1, ...u.days), win = sum(u.window);
    const lim = u.limits;
    const meter = (label, x) => !x || typeof x.used_percentage !== "number" ? v_flex().gap(2).child(h_flex().justify_between().child(div().text_size(11).text_color(MUTED).child(label)).child(div().text_size(12).text_color(MUTED).child("—"))).child(div().text_size(9).text_color("#6e6985").child("no window active · starts with your next message")) : v_flex().gap(2)
      .child(h_flex().justify_between().child(div().text_size(11).text_color(MUTED).child(label))
        .child(div().text_size(12).font_bold().text_color(pctColor(x.used_percentage)).child(`${Math.round(x.used_percentage)}%`)))
      .child(div().h(6).rounded(3).bg("#2a2536").overflow_hidden().child(div().h(6).rounded(3).bg(pctColor(x.used_percentage)).w(Math.max(3, Math.round(2.0 * Math.min(100, x.used_percentage))))))
      .child(div().text_size(9).text_color("#6e6985").child(x.resets_at ? `resets in ${until(x.resets_at)}` : "window not started"));
    return v_flex().id("gs-usage").cursor_pointer().tooltip("Click for the full breakdown").hover((e) => e.bg("#241f30")).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => openUsage()).mx(8).mb(8).px(12).py(8).gap(4).rounded(5).bg(PANEL).border(1).border_color("#2a2536")
      .child(h_flex().justify_between().child(div().text_size(11).font_bold().text_color(GOLD).child("Claude Code usage"))
        .child(div().text_size(10).text_color(MUTED).child(u.window_reset ? `resets in ${until(u.window_reset)}` : "no active window")))
      .when(!!lim, (el) => el.child(meter("Session (5h limit)", lim.five_hour)).child(meter("Weekly limit", lim.seven_day)))
      .child(h_flex().justify_between().child(div().text_size(11).text_color(MUTED).child(`Today ${tok(sum(u.today))}`)).child(div().text_size(11).text_color(MUTED).child(`7 days ${tok(sum(u.week))}`)))
      .child(div().text_size(9).text_color("#6e6985").child("click for the full breakdown"));
  }

  render() {
    const art = props()?.style === "art";
    const sp = spaces();
    const list = agents();
    setAgentOrder(list.map((a) => a.address));
    const now = Date.now();
    if (this.prev) {                                   // who came and who left since the last draw
      const cur = new Set(list.map((a) => a.address));
      for (const a of list) if (!this.prev.has(a.address)) this.born[a.address] = now;
      for (const [addr, a] of this.prev) if (!cur.has(addr)) this.ghosts.push({ a, at: now });
    }
    this.prev = new Map(list.map((a) => [a.address, a]));
    this.ghosts = this.ghosts.filter((g) => now - g.at < 1300);
    const online = list.length, working = list.filter((a) => a.status === "working").length;
    const blocked = list.filter((a) => a.status === "blocked").length;

    const space = (s) => h_flex().id(`sp-${s.id}`).mx(8).px(8).py(6).gap(9).items_center().rounded(5).cursor_pointer()
      .bg(s.active ? "#2a2536" : INK).border(1).border_color(s.active ? GOLD_D : INK)
      .hover((e) => e.bg("#241f30"))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .tooltip("Click: enter · Double-click: details")
      .on_click((e) => { if (dbl("sp" + s.id) || (e?.click_count ?? 1) >= 2) return openSpace("detail", s); run("space.select", { id: s.id }); })
      .child(art ? image(`${REF}/territory${(s.index % 4) + 1}.png`).w(26).h(26).flex_none() : image(`${ART}/terr${s.index % 4}.png`).w(24).h(24).flex_none())
      .child(div().flex_1().min_w(0).truncate().text_size(13).text_color(TEXT).child(s.name))
      .child(div().text_size(10).text_color(s.active ? GOLD : MUTED).child(s.active ? "Active" : (s.status === "working" ? "Quest" : "Idle")))
      .child(this.tool(`rn-${s.id}`, "ⓘ", "Territory details", () => openSpace("detail", s), false))
      .child(this.tool(`rm-${s.id}`, "✕", "Delete territory", () => openSpace("delete", s), true));

    const member = (a) => {
      const role = roleFor(a.address);
      const bar = a.status === "working" ? "#f1b84a" : a.status === "blocked" ? "#ff6a5a" : a.status === "done" ? "#6ad28a" : "#3a3550";
      const age = now - (this.born[a.address] ?? 0), fresh = age < 2400;
      return h_flex().id(`pm-${a.address}`).mx(8).px(8).py(6).gap(10).items_center().rounded(5)
        .opacity(fresh ? Math.min(1, age / 450) : 1)
        .bg(fresh ? "#2f2a1a" : PANEL).border(fresh ? 2 : 1).border_color(fresh ? GOLD : a.focused ? GOLD_D : "#2a2536").cursor_pointer().hover((e) => e.bg("#241f30"))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .tooltip("Click: go to terminal · Double-click: profile").on_click((e) => clickAgent(a, e))
        .child(div().relative().w(46).h(43).flex_none().rounded(4).bg("#0b0d1a").border(1).border_color(STATUS[a.status])
          .child(image(`${ART}/${role.id}-face.png`).absolute().left(0).top(0).w(44).h(41)))
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(h_flex().items_center().justify_between()
            .child(div().flex_1().min_w(0).truncate().text_size(13).font_semibold().text_color(TEXT).child(a.pane_name || a.title || a.tab_name || a.space_name))
            .child(this.tool(`pi-${a.address}`, "ⓘ", "Profile", () => openProfile(a), false))
            .child(div().w(8).h(8).rounded_full().bg(STATUS[a.status])))
          .child(div().text_size(10).text_color(role.color).child(`${role.title} · ${a.program.name}`))
          .child(div().truncate().text_size(10).text_color(MUTED).child(`${a.space_name} · ${VERB[a.status]} ${ago(a.since)}`))
          .child(div().h(4).rounded(2).bg("#2a2536").overflow_hidden().child(
            div().h(4).rounded(2).bg(bar).w(a.status === "idle" ? 0 : a.status === "working" ? 90 : 160)
              .when(a.status === "working", (el) => el.loop("opacity", { from: 0.35, to: 1, period: 1200 })))));
    };

    const ghost = ({ a, at }) => {
      const role = roleFor(a.address), u = clamp01((now - at) / 1200);
      return h_flex().mx(8).px(8).py(6).gap(10).items_center().rounded(5).bg(PANEL).border(1).border_color("#2a2536").opacity(1 - u)
        .child(div().relative().w(46).h(43).flex_none().rounded(4).bg("#0b0d1a").child(image(`${ART}/${role.id}-face.png`).absolute().left(0).top(0).w(44).h(41)))
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(div().truncate().text_size(13).font_semibold().text_color(MUTED).child(a.pane_name || a.title || a.tab_name || a.space_name))
          .child(div().text_size(10).text_color(MUTED).child("Left the guild")));
    };

    return v_flex().id("guild-side").size_full().bg(INK).border_r(2).border_color("#3a2a14").overflow_hidden()
      .child(div().h(10).flex_none())
      .child(art
        ? v_flex().items_center().pb(4).child(image(`${REF}/crest.png`).w(232).h(140))
        : v_flex().items_center().pb(8).border_b(1).border_color("#2a2536")
          .child(image(`${ART}/crest.png`).w(84).h(84))
          .child(div().text_size(20).font_bold().text_color(GOLD).child("HERDR"))
          .child(div().text_size(10).text_color(MUTED).child("Adventurer's Guild")))
      .child(v_flex().id("gs-scroll").flex_1().min_h(0).overflow_y_scrollbar().mode("hover").track_scroll(this.scroll)
      .child(this.heading("♜", "Guild Territories",
        div().id("sp-new").px(6).text_size(16).text_color(GOLD).cursor_pointer().child("+")
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).tooltip("Found a new territory").on_click(() => openSpace("new"))))
      .child(v_flex().gap(3).children(sp.map(space)))
      .child(this.heading("⚔", `Guild Party (${online})`,
        div().px(6).text_size(10).text_color(MUTED).child("grouped view ⤢")).id("gs-party-h").cursor_pointer().tooltip("Show the whole party, grouped by territory")
        .hover((e) => e.opacity(0.85)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => openParty()))
      .child(v_flex().gap(4).pb(6).children(list.length || this.ghosts.length ? [...list.slice(0, 12).map(member), ...this.ghosts.map(ghost)] : [div().px(16).py(8).text_size(11).text_color(MUTED).child("No adventurers yet. Start an agent to recruit one.")])))
      .child(this.usageCard())
      .child(v_flex().mx(8).mb(8).px(12).py(8).gap(4).rounded(5).bg(PANEL).border(1).border_color("#2a2536")
        .child(div().text_size(11).font_bold().text_color(GOLD).child("Guild Status"))
        .child(h_flex().justify_between().child(div().text_size(12).text_color(MUTED).child("Agents online")).child(div().text_size(12).text_color(TEXT).child(`${online}`)))
        .child(h_flex().justify_between().child(div().text_size(12).text_color(MUTED).child("Active quests")).child(div().text_size(12).text_color(TEXT).child(`${working}`)))
        .when(blocked > 0, (el) => el.child(h_flex().justify_between().child(div().text_size(12).text_color("#ff6a5a").child("Waiting for you")).child(div().text_size(12).text_color("#ff6a5a").child(`${blocked}`)))))
      .child(h_flex().id("gs-settings").px(14).pb(10).items_center().gap(6).cursor_pointer().text_size(11).text_color(MUTED)
        .hover((e) => e.text_color(TEXT)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => run("app.settings"))
        .child("⚙  Settings"));
  }
}

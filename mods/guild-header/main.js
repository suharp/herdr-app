import { View, div, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { machines, run, setShared, shared, openOverlay } from "herdr";

const GOLD = "#e0b24a";
export default class GuildHeader extends View {
  init(_p, cx) {
    this.weather = "";
    cx.timer.every(20000, (cx2) => cx2.notify());
    // Weather from wttr.in. The request carries no coordinates or names: the service only sees this machine's IP, like any web request.
    const load = (cx2) => cx2.spawn(async (cx3) => {
      try {
        const r = await fetch("https://wttr.in/?format=%25t|%25C");
        const [t, c] = (await r.text()).trim().split("|");
        if (t && c && t.length < 12) { this.weather = `${t.replace("+", "")} ${c}`; setShared("guild.weather", { text: c, temp: t }); cx3.notify(); }
      } catch (_e) { /* offline: show no weather */ }
    });
    load(cx);
    cx.timer.every(900000, (cx2) => load(cx2));
  }
  icon() {
    const w = this.weather.toLowerCase();
    return /thunder|storm/.test(w) ? "⚡" : /rain|drizzle|shower/.test(w) ? "☂" : /snow|sleet/.test(w) ? "❄" : /cloud|overcast|fog|mist/.test(w) ? "☁" : "☀";
  }
  render() {
    const online = machines().every((m) => m.layout === "ready");
    const time = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    return h_flex().id("guild-header").size_full().bg("#0e0c14").border_b(1).border_color("#2a2536").items_center().justify_between().pl(84).pr(14)
      .child(h_flex().items_center().gap(8)
        .child(image("mods/guild-banner/art/crest.png").w(22).h(22))
        .child(div().text_size(13).font_semibold().text_color("#f3ecd8").child("HERDR"))
        .child(div().text_size(13).text_color("#a9a3b8").child("– Dynamic Living Adventurer's Guild")))
      .child(h_flex().items_center().gap(18)
        .when(!!this.weather, (el) => el.child(div().text_size(12).text_color("#a9a3b8").child(`${this.icon()} ${this.weather}`)))
        .when(!!shared("guild.usage"), (el) => { const u = shared("guild.usage"), t = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + "M" : Math.round(n / 1e3) + "K");
          return el.child(div().id("gh-usage").cursor_pointer().on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => openOverlay({ mod: "guild-usage", kind: "dialog", width: 560, height: 660 })).text_size(12).text_color("#f1b84a").tooltip("Claude Code limits used (same as /usage) · click for details").child(typeof u.limits?.five_hour?.used_percentage === "number" || typeof u.limits?.seven_day?.used_percentage === "number" ? "⚡ " + [["Session", u.limits.five_hour], ["Week", u.limits.seven_day]].filter(([, x]) => typeof x?.used_percentage === "number").map(([l, x]) => `${l} ${Math.round(x.used_percentage)}%`).join(" · ") : `⚡ ${t(u.window.input + u.window.output + u.window.cache_write)} (5h) · ${t(u.today.input + u.today.output + u.today.cache_write)} today`)); })
        .child(div().text_size(12).text_color("#f3ecd8").child(time))
        .child(div().text_size(12).text_color("#a9a3b8").child("Guild Master"))
        .child(h_flex().items_center().gap(6)
          .child(div().w(8).h(8).rounded_full().bg(online ? "#6ad28a" : "#ff6a5a"))
          .child(div().text_size(12).text_color("#f3ecd8").child(online ? "Online" : "Offline")))
        .child(div().id("gh-settings").text_size(14).text_color("#a9a3b8").cursor_pointer().hover((e) => e.text_color(GOLD))
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => run("app.settings")).child("⚙")));
  }
}

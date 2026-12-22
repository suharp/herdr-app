import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { shared, props, closeOverlay } from "herdr";
import { tok, total, span } from "./usage.js";

const GOLD = "#e0b24a", GOLD_D = "#a8812f", INK = "#14121c", PANEL = "#1c1926", LINE = "#2a2536", TEXT = "#f3ecd8", MUTED = "#a9a3b8";
const until = (t) => { if (!t) return "—"; const m = Math.max(0, Math.round((t * 1000 - Date.now()) / 60000)); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
const base = (p) => (p || "—").split("/").filter(Boolean).pop() || "/";

export default class GuildUsage extends View {
  init(_p, cx) { cx.timer.every(5000, (c) => c.notify()); }
  head(t) { return div().pt(6).text_size(11).font_bold().text_color(GOLD).child(t); }
  stat(label, value, sub, color) {
    return v_flex().flex_1().gap(2).p(10).rounded(5).bg(PANEL).border(1).border_color(LINE)
      .child(div().text_size(10).text_color(MUTED).child(label))
      .child(div().text_size(20).font_bold().text_color(color ?? TEXT).child(value))
      .child(div().text_size(10).text_color(MUTED).child(sub));
  }

  render() {
    const u = shared("guild.usage");
    const frame = (body) => v_flex().id("guild-usage").size_full().bg(INK).border(2).border_color(GOLD_D).p(18).gap(10)
      .on_key_down((e, cx) => { if (e.key === "escape") { closeOverlay(props()?.overlay); cx.stop_propagation(); } })
      .child(h_flex().items_center().child(div().flex_1().text_size(16).font_bold().text_color(GOLD).child("⚡ Claude Code usage"))
        .child(div().id("gu-x").px(10).py(4).rounded(5).cursor_pointer().text_size(12).text_color(MUTED).hover((e) => e.bg(PANEL)).on_click(() => closeOverlay(props()?.overlay)).child("Close")))
      .child(div().h(1).bg(LINE)).child(body);
    if (!u) return frame(div().text_color(MUTED).child("Reading session logs…"));

    const w = u.window, t = u.today, wk = u.week, lim = u.limits;
    const col = (p) => (p >= 85 ? "#ff6a5a" : p >= 60 ? "#f1b84a" : "#6ad28a");
    const bar = (label, x) => v_flex().flex_1().gap(5).p(12).rounded(5).bg(PANEL).border(1).border_color(LINE)
      .child(div().text_size(10).text_color(MUTED).child(label))
      .child(div().text_size(26).font_bold().text_color(col(x.used_percentage)).child(`${Math.round(x.used_percentage)}%`))
      .child(div().h(8).rounded(4).bg("#2a2536").overflow_hidden().child(div().h(8).rounded(4).bg(col(x.used_percentage)).w(Math.max(4, Math.round(2.3 * Math.min(100, x.used_percentage))))))
      .child(div().text_size(10).text_color(MUTED).child(`resets in ${until(x.resets_at)}`));
    const parts = (x) => `${tok(x.input)} in · ${tok(x.output)} out · ${tok(x.cache_write)} cache`;
    const max = Math.max(1, ...u.days), day0 = new Date(); day0.setHours(0, 0, 0, 0);
    const byCwd = {};
    (u.sessions ?? []).forEach((s) => { const k = s.cwd || "unknown"; (byCwd[k] ??= { cwd: k, tokens: 0, msgs: 0 }); byCwd[k].tokens += s.tokens; byCwd[k].msgs += s.msgs; });
    const folders = Object.values(byCwd).sort((a, b) => b.tokens - a.tokens).slice(0, 4);
    const row = (a, b, c) => h_flex().gap(8).items_center()
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(TEXT).child(a))
      .child(div().text_size(11).text_color(MUTED).child(b))
      .child(div().w(70).flex().justify_end().text_size(12).text_color(TEXT).child(c));

    return frame(v_flex().flex_1().min_h(0).gap(9)
      .when(!!lim && [lim.five_hour, lim.seven_day].some((x) => typeof x?.used_percentage === "number"), (el) => el.child(h_flex().gap(8).children([["SESSION LIMIT (5 HOURS)", lim.five_hour], ["WEEKLY LIMIT", lim.seven_day]].map(([l, x]) => typeof x?.used_percentage === "number" ? bar(l, x) : v_flex().flex_1().gap(5).p(12).rounded(5).bg(PANEL).border(1).border_color(LINE).child(div().text_size(10).text_color(MUTED).child(l)).child(div().text_size(26).font_bold().text_color(MUTED).child("—")).child(div().text_size(10).text_color(MUTED).child("no window active yet")))))
        .child(div().text_size(9).text_color("#6e6985").child(`Same numbers as /usage. Updated ${span(lim.at, Date.now() / 1000)} ago, each time Claude Code refreshes its status line.`)))
      .child(h_flex().gap(8)
        .child(this.stat("5-HOUR WINDOW", w.msgs ? tok(total(w)) : "0", u.window_reset ? `resets in ${until(u.window_reset)}` : "no active window", "#f1b84a"))
        .child(this.stat("TODAY", tok(total(t)), `${t.msgs} messages`))
        .child(this.stat("LAST 7 DAYS", tok(total(wk)), `${wk.msgs} messages`)))
      .child(this.head("BREAKDOWN"))
      .child(row("5-hour window", "", parts(w)))
      .child(row("Today", "", parts(t)))
      .child(row("7 days", "", parts(wk)))
      .child(div().text_size(10).text_color("#6e6985").child(`Cache reads (not counted above): ${tok(w.cache_read)} in the window, ${tok(wk.cache_read)} this week.`))
      .child(this.head("BY DAY"))
      .child(h_flex().gap(6).items_end().h(64).children(u.days.map((d, i) => {
        const dt = new Date(day0.getTime() - (6 - i) * 86400000);
        return v_flex().flex_1().items_center().justify_end().gap(3)
          .child(div().text_size(9).text_color(MUTED).child(d ? tok(d) : ""))
          .child(div().w_full().h(Math.max(2, Math.round(36 * d / max))).rounded(2).bg(i === 6 ? GOLD : "#4a4260"))
          .child(div().text_size(9).text_color(MUTED).child(["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][dt.getDay()]));
      })))
      .child(this.head("BY MODEL (7 DAYS)"))
      .child(v_flex().gap(3).children((u.models ?? []).map((m) => row(m.model, `${m.msgs} msgs`, tok(m.tokens)))))
      .child(this.head("BY FOLDER (7 DAYS)"))
      .child(v_flex().gap(3).children(folders.map((f) => row(base(f.cwd), `${f.msgs} msgs`, tok(f.tokens)))))
      .child(div().flex_1())
      .child(div().text_size(10).text_color("#6e6985").child("Counted from Claude Code's session logs on this computer. Limit percentages come from Claude Code's own status line.")));
  }
}

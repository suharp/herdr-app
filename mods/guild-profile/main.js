import { View, div, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, panes, spaces, props, closeOverlay, run, shared } from "herdr";
import { roleFor, ART } from "./roles.js";
import { SPR } from "./sprites.js";
import { goTo } from "./actions.js";
import { tok, agentUsage, span } from "./usage.js";

const GOLD = "#e0b24a", GOLD_D = "#a8812f", INK = "#14121c", PANEL = "#1c1926", TEXT = "#f3ecd8", MUTED = "#a9a3b8";
const STATUS = { working: "#f1b84a", blocked: "#ff6a5a", done: "#6ad28a", idle: "#8f94ab" };
const LABEL = { working: "On a quest", blocked: "Waiting for you", done: "Quest complete", idle: "Resting" };

const dur = (ms) => {
  if (!ms) return "unknown";
  const s = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
};

export default class GuildProfile extends View {
  init(_p, cx) { cx.timer.every(230, (cx2) => cx2.notify()); }   // idle animation + live "time on quest"

  row(label, value) {
    return h_flex().gap(10).items_start()
      .child(div().w(92).flex_none().text_size(11).text_color(MUTED).child(label))
      .child(div().flex_1().min_w(0).text_size(12).text_color(TEXT).child(value ?? "—"));
  }

  usageRows(u) {
    if (!u) return [this.row("Tokens", "Reading logs…")];
    if (u.none) return [div().text_size(11).text_color(MUTED).child(u.none)];
    const x = u.session;
    return [this.row("This session", `${tok(x.tokens)} tokens · ${tok(x.output)} output`),
      this.row("Messages", `${x.msgs} over ${span(x.first, x.last)}`),
      this.row("Today", `${tok(x.today)} tokens`),
      this.row("Model", x.model || "—")];
  }

  btn(id, label, onClick, primary) {
    return div().id(id).px(14).py(7).rounded(5).cursor_pointer().text_size(12).font_semibold()
      .bg(primary ? GOLD : PANEL).text_color(primary ? INK : TEXT).border(1).border_color(primary ? GOLD : "#2a2536")
      .hover((e) => e.bg(primary ? "#f3c35c" : "#241f30")).on_click(onClick).child(label);
  }

  render() {
    const a = agents().find((x) => x.address === props().address);
    if (!a) return v_flex().size_full().bg(INK).items_center().justify_center().text_color(MUTED).child("This adventurer has left the guild.");
    const role = roleFor(a.address), spr = SPR[role.id];
    const pane = panes().find((p) => p.pane === a.pane);
    const space = spaces().find((s) => s.id === a.space);
    const name = a.pane_name || a.title || a.tab_name || a.space_name;
    const scale = Math.min(1, 170 / spr.h, 200 / spr.w);
    const fi = Math.floor(Date.now() / 230) % 4;

    return v_flex().size_full().bg(INK).border(2).border_color(GOLD_D).p(16).gap(14)
      .child(h_flex().flex_1().min_h(0).gap(16)
        .child(v_flex().w(210).flex_none().items_center().justify_end().rounded(6).bg("#0b0d1a").border(1).border_color("#2a2536").pb(10)
          .child(image(`${ART}/${role.id}-${fi}.png`).w(Math.round(spr.w * scale)).h(Math.round(spr.h * scale)))
          .child(div().mt(6).text_size(12).font_bold().text_color(role.color).child(role.title)))
        .child(v_flex().flex_1().min_w(0).gap(9)
          .child(div().text_size(18).font_bold().text_color(TEXT).truncate().child(name))
          .child(h_flex().items_center().gap(8)
            .child(div().w(10).h(10).rounded_full().bg(STATUS[a.status]))
            .child(div().text_size(13).text_color(STATUS[a.status]).font_semibold().child(`${LABEL[a.status]} · ${dur(a.since)}`)))
          .child(div().h(1).bg("#2a2536"))
          .child(this.row("Program", a.program?.name))
          .child(this.row("Workspace", space?.name ?? a.space_name))
          .child(this.row("Tab", a.tab_name))
          .child(this.row("Folder", pane?.cwd))
          .child(this.row("Branch", pane?.branch))
          .child(this.row("Terminal", a.address))
          .child(div().h(1).bg("#2a2536"))
          .child(div().text_size(11).font_bold().text_color(GOLD).child("CLAUDE CODE USAGE"))
          .children(this.usageRows(agentUsage(shared("guild.usage"), a, pane)))))
      .child(h_flex().gap(10).justify_end()
        .child(this.btn("pf-rename", "Rename", () => { closeOverlay(props().overlay); run("pane.rename", { pane: a.pane }); }))
        .child(this.btn("pf-go", "Go to terminal", () => { goTo(a); closeOverlay(props().overlay); }, true))
        .child(this.btn("pf-close", "Close", () => closeOverlay(props().overlay))));
  }
}

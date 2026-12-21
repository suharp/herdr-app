import { View, div, image } from "gpui-kit";
import { h_flex, v_flex, InputState, Input } from "gpui-base";
import { agents, spaces, panes, props, closeOverlay, run, pickFolder, home, shared } from "herdr";
import { roleFor, ART } from "./roles.js";
import { SPR } from "./sprites.js";
import { goTo, openProfile } from "./actions.js";
import { tok, spaceUsage } from "./usage.js";

const GOLD = "#e0b24a", GOLD_D = "#a8812f", INK = "#14121c", PANEL = "#1c1926", LINE = "#2a2536", TEXT = "#f3ecd8", MUTED = "#a9a3b8";
const STATUS = { working: "#f1b84a", blocked: "#ff6a5a", done: "#6ad28a", idle: "#8f94ab" };
const LABEL = { working: "On a quest", blocked: "Needs you", done: "Quest done", idle: "Resting" };

export default class GuildSpace extends View {
  init(_p, cx) {
    const p = props() ?? {}, sp = spaces().find((s) => s.id === p.space);
    this.mode = p.mode ?? "new"; this.confirm = false; this.error = "";
    this.name = sp?.named ? sp.name : sp?.name ?? "";
    this.folder = sp?.folder || (p.mode === "new" ? home() : "");
    this.nameIn = InputState.new({ value: this.name, placeholder: "Territory name" });
    this.folderIn = InputState.new({ value: this.folder, placeholder: "Folder the terminals start in" });
    this.nameIn.on("change", (_e, c) => { this.name = this.nameIn.value(); c.notify(); });
    this.folderIn.on("change", (_e, c) => { this.folder = this.folderIn.value(); c.notify(); });
    this.nameIn.on("submit", () => this.submit());
    this.folderIn.on("submit", () => this.submit());
    this.focus = { name: false, folder: false };
    for (const k of ["name", "folder"]) {
      this[k + "In"].on("focus", (_e, c) => { this.focus[k] = true; c.notify(); });
      this[k + "In"].on("blur", (_e, c) => { this.focus[k] = false; c.notify(); });
    }
    this.nameIn.focus(); cx.timer.after(500, () => this.nameIn.focus());
    cx.timer.every(1000, (c) => c.notify());
    this.handle = cx.focus_handle();
  }

  close() { closeOverlay(props()?.overlay); }

  submit() {
    const p = props() ?? {}, name = this.name.trim(), folder = this.folder.trim();
    if (this.mode === "new") {
      if (!name) { this.error = "Give the territory a name."; return; }
      this.close();
      run("space.new", { name, ...(folder ? { folder } : {}) });
    } else {
      if (!name) { this.error = "The name can't be empty."; return; }
      run("space.rename", { id: p.space, name }); this.mode = "detail"; this.error = "";
    }
  }

  async browse(cx) {
    const dir = await pickFolder({ prompt: "Where should this territory live?" });
    if (dir) { this.folder = dir; this.folderIn.set_value?.(dir); this.folderIn.set_selected_range?.({ start: dir.length, end: dir.length }); cx.notify(); }
  }

  usage(sp) {
    const tabs = new Set(sp.tabs.map((t) => t.id));
    const u = spaceUsage(shared("guild.usage"), sp, panes().filter((p) => tabs.has(p.tab)).map((p) => p.cwd));
    if (!u) return div().text_size(11).text_color(MUTED).child("Reading logs…");
    if (!u.sessions) return div().text_size(11).text_color(MUTED).child("No Claude Code sessions in this territory's folders (last 7 days).");
    return h_flex().gap(8)
      .child(this.stat("Today", tok(u.today)))
      .child(this.stat("7 days", tok(u.week)))
      .child(this.stat("Sessions", `${u.sessions}`))
      .child(this.stat("Messages", `${u.msgs}`));
  }
  stat(l, v) { return v_flex().flex_1().gap(1).px(9).py(6).rounded(5).bg(PANEL).border(1).border_color(LINE).child(div().text_size(10).text_color(MUTED).child(l)).child(div().text_size(15).font_bold().text_color(TEXT).child(v)); }

  btn(id, label, onClick, kind) {
    const primary = kind === "primary", danger = kind === "danger";
    return div().id(id).px(14).py(7).rounded(5).cursor_pointer().text_size(12).font_semibold()
      .bg(primary ? GOLD : danger ? "#ff6a5a" : PANEL).text_color(primary || danger ? INK : TEXT).border(1).border_color(primary ? GOLD : danger ? "#ff6a5a" : LINE)
      .hover((e) => e.opacity(0.88)).on_click(onClick).child(label);
  }
  field(label, input, key, extra) {
    return v_flex().gap(5)
      .child(div().text_size(11).text_color(MUTED).child(label))
      .child(h_flex().gap(8)
        .child(Input.new(input).flex_1().min_w(0).h(34).px(10).rounded(6).border(1).border_color(this.focus[key] ? GOLD : LINE).bg("#0b0d1a").text_size(13).text_color(TEXT))
        .when(!!extra, (el) => el.child(extra)));
  }
  row(label, value) {
    return h_flex().gap(10).items_start()
      .child(div().w(80).flex_none().text_size(11).text_color(MUTED).child(label))
      .child(div().flex_1().min_w(0).text_size(12).text_color(TEXT).child(value || "—"));
  }

  render() {
    const p = props() ?? { mode: "new" }, sp = spaces().find((s) => s.id === p.space);
    const shell = (title, body, foot) => v_flex().id("guild-space").track_focus(this.handle)
      .on_key_down((e, cx) => { if (e.key === "escape") { this.close(); cx.stop_propagation(); } })
      .size_full().bg(INK).border(2).border_color(GOLD_D).p(18).gap(14)
      .child(h_flex().items_center().gap(8).child(div().text_size(15).text_color(GOLD).child("♜")).child(div().flex_1().text_size(16).font_bold().text_color(GOLD).child(title))
        .child(div().text_size(11).text_color(MUTED).child("Esc")))
      .child(div().h(1).bg(LINE)).child(body.flex_1().min_h(0)).child(foot);

    if (this.mode === "new") {
      const body = v_flex().gap(14)
        .child(div().text_size(12).text_color(MUTED).child("A territory is a workspace: its own tabs and terminals, all starting in one folder."))
        .child(this.field("Name", this.nameIn, "name"))
        .child(this.field("Folder", this.folderIn, "folder", this.btn("gs-browse", "Browse…", (_e, cx) => this.browse(cx))))
        .when(!!this.error, (el) => el.child(div().text_size(12).text_color("#ff8a7a").child(this.error)));
      return shell("Found a new territory", body, h_flex().gap(10).justify_end()
        .child(this.btn("gs-cancel", "Cancel", () => this.close()))
        .child(this.btn("gs-ok", "Create territory", () => this.submit(), "primary")));
    }

    if (!sp) return shell("Territory", v_flex().items_center().justify_center().child(div().text_color(MUTED).child("This territory no longer exists.")), h_flex().justify_end().child(this.btn("gs-x", "Close", () => this.close())));

    const party = agents().filter((a) => a.space === sp.id);
    const sel = (t) => { run("space.select", { id: sp.id }); run("tab.select", { id: t.id }); this.close(); };
    const body = v_flex().gap(12)
      .child(this.mode === "rename"
        ? v_flex().gap(8).child(this.field("Rename territory", this.nameIn, "name", this.btn("gs-save", "Save", () => this.submit(), "primary")))
          .when(!!this.error, (el) => el.child(div().text_size(12).text_color("#ff8a7a").child(this.error)))
        : h_flex().items_center().gap(10).child(div().flex_1().min_w(0).truncate().text_size(20).font_bold().text_color(TEXT).child(sp.name))
          .child(this.btn("gs-rn", "Rename", () => { this.mode = "rename"; this.nameIn.focus(); }))
          )
      .child(v_flex().gap(7)
        .child(this.row("Folder", sp.folder || "Home"))
        .child(this.row("Branch", sp.branch))
        .child(this.row("Machine", sp.machine ?? "This computer"))
        .child(this.row("Status", sp.status ? LABEL[sp.status] : "Quiet")))
      .child(div().text_size(11).font_bold().text_color(GOLD).child("CLAUDE CODE USAGE"))
      .child(this.usage(sp))
      .child(div().text_size(11).font_bold().text_color(GOLD).child(`TABS (${sp.tabs.length})`))
      .child(v_flex().gap(4).children(sp.tabs.map((t) => h_flex().id(`gt-${t.id}`).px(9).py(5).gap(8).items_center().rounded(5).bg(PANEL).border(1).border_color(t.active ? GOLD_D : LINE)
        .cursor_pointer().hover((e) => e.bg("#241f30")).on_click(() => sel(t))
        .child(div().w(8).h(8).rounded_full().bg(t.status ? STATUS[t.status] : "#3a3550"))
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(TEXT).child(t.name))
        .child(div().text_size(10).text_color(MUTED).child(`${t.panes} pane${t.panes === 1 ? "" : "s"}`)))))
      .child(div().text_size(11).font_bold().text_color(GOLD).child(`PARTY (${party.length})`))
      .child(v_flex().gap(4).children(party.length ? party.map((a) => {
        const role = roleFor(a.address);
        return h_flex().id(`ga-${a.address}`).px(9).py(5).gap(8).items_center().rounded(5).bg(PANEL).border(1).border_color(LINE).cursor_pointer()
          .hover((e) => e.bg("#241f30")).on_click(() => { this.close(); openProfile(a); })
          .child(image(`${ART}/${role.id}-face.png`).w(24).h(24))
          .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(TEXT).child(a.pane_name || a.title || a.tab_name))
          .child(div().text_size(10).text_color(STATUS[a.status]).child(`${role.title} · ${LABEL[a.status]}`));
      }) : [div().text_size(12).text_color(MUTED).child("No adventurers here yet.")]));

    const foot = this.confirm
      ? h_flex().gap(10).items_center().justify_end()
        .child(div().flex_1().text_size(12).text_color("#ff8a7a").child(`Delete “${sp.name}” and close its ${sp.tabs.length} tab${sp.tabs.length === 1 ? "" : "s"}?`))
        .child(this.btn("gs-no", "Keep it", () => { this.confirm = false; }))
        .child(this.btn("gs-yes", "Delete", () => { this.close(); run("space.close", { id: sp.id }); }, "danger"))
      : h_flex().gap(10).justify_end()
        .child(this.btn("gs-del", "Delete territory", () => { this.confirm = true; }))
        .child(this.btn("gs-go", "Enter territory", () => { run("space.select", { id: sp.id }); this.close(); }, "primary"));
    if (this.mode === "delete" && !this.confirm && !this._asked) { this._asked = true; this.confirm = true; }
    return shell("Territory", body, foot);
  }
}

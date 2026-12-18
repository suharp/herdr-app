// Title bar for terminal windows opened from the Kingdom: name on the left, close on the right.
// Dragging the bar moves the window (any press the mod doesn't stop does).
import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { props, closeOverlay } from "herdr";

export default class KingdomTitlebar extends View {
  render() {
    const p = props() ?? {};
    return h_flex().size_full().px(12).items_center().justify_between().bg("#fff8ef").border_b(2).border_color("#f0dfc8")
      .child(div().text_size(13).font_semibold().text_color("#5a3d5c").truncate().child(p.title ?? "Terminal"))
      .child(h_flex().id("kt-close").w(22).h(22).rounded_full().bg("#f3e8fb").items_center().justify_center().cursor_pointer().text_size(11).font_bold().text_color("#8a5cc8")
        .hover((e) => e.bg("#e6d4f8")).child("✕")
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click(() => closeOverlay(props().overlay)));
  }
}

# HerdR Kingdom

A cartoon kingdom dashboard for [HerdR](https://github.com/): every space is a building, every agent a little character.
Built as a HerdR mod (`mods/kingdom`) plus a title bar mod for terminal windows (`mods/kingdom-titlebar`) and a layout (`layouts/kingdom.json`).

## Install
Copy `mods/kingdom`, `mods/kingdom-titlebar` and `layouts/kingdom.json` into `~/.config/herdr-app/`, then:

    herdr-app do layout.switch --name kingdom

Settings has a button to go back to the classic layout (`layout.switch --name main`).

## Claude usage bars (optional)
The Session / Weekly bars read `~/.config/herdr-app/kingdom-cache/usage.json`, which Claude Code's status line can write.
`mods/kingdom/statusline-tee.sh` does that and then runs your previous status line. To use it, save your current
`statusLine.command` from `~/.claude/settings.json` to `~/.config/herdr-app/kingdom-cache/statusline-orig-cmd.txt`, copy the script to
`~/.config/herdr-app/kingdom-cache/statusline-tee.sh`, and point `statusLine.command` at it. Nothing is sent over the network.

## Notes
- All art is generated in code (`art.js`); nothing is hand drawn.
- `demo.js` is fake data for the Settings → demo toggle only.

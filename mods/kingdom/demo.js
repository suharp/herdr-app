// DEMO DATA ONLY. Shown when "Demo kingdom" is switched on in Settings, to preview many
// spaces and agents. Same shape as HerdR's spaces()/agents(); the renderer never special-cases it.
const NAMES = ["Amartha", "Faunary", "Games", "Atlas", "Harbor", "Lumen", "Nimbus", "Orchard"];
const ROLES = ["sync", "worker", "api", "builder", "indexer", "reviewer"];
const STATES = ["working", "working", "idle", "blocked", "working", "done", "idle", "working"];
export function demoRaw(count = 8) {
  const now = Date.now();
  const spaces = [], agents = [];
  for (let i = 0; i < count; i++) {
    const name = NAMES[i % NAMES.length] + (i >= NAMES.length ? ` ${Math.floor(i / NAMES.length) + 1}` : "");
    const id = `demo-sp-${i}`;
    spaces.push({ id, index: i + 1, name, folder: `/demo/${name.toLowerCase()}`, machine: null, branch: i % 2 ? "main" : "feature/kingdom", tabs: [{}, {}] });
    const n = [4, 3, 5, 2, 6, 1, 3, 4][i % 8];
    for (let k = 0; k < n; k++) {
      const role = ROLES[(i + k) % ROLES.length];
      agents.push({
        address: `demo-t${i}-${k}`, pane: `p${i}${k}`, space: id, space_name: name, tab: `tb${i}${k}`, tab_index: k + 1,
        tab_name: `${name.toLowerCase()}-${role}`, status: STATES[(i * 3 + k) % STATES.length], since: now - (k + 1) * 97000 * (i + 1),
        app: "claude-code", program: { name: "Claude Code" }, title: ["Syncing records", "Refactoring auth", "Deploying update", "Reviewing PR #42", "Indexing files"][(i + k) % 5],
        pane_name: null, seq: 0, pinned: false, focused: false,
      });
    }
  }
  return { spaces, agents, terminals: [] };
}

import type { AppState, TreeNode, GraphLink } from "../shared/types";
import { AGENT_ICON_REF, AGENT_ICON_EXTENSION_NAME as key } from "../shared/record_model/agent_icon";
import { formatOrreryDisplayTime, isOrreryActorWorking, orreryMessageText } from "../shared/orrery_observation";
import type { OrreryActor, OrrerySnapshot, OrreryTransportEvidence as Message } from "../shared/orrery_seam_interface";

const portraits = [
  new URL("../labs/ot/upstream/portraits_64/Curie.png?inline", import.meta.url).href,
  new URL("../labs/ot/upstream/portraits_64/Turing.png?inline", import.meta.url).href,
  new URL("../labs/ot/upstream/portraits_64/Lovelace.png?inline", import.meta.url).href,
];
const text = (m: Message) => orreryMessageText(m.body ?? "") || m.subject || "本文のない通信";
function nameOf(actor: OrreryActor, index: number): string {
  const name = actor.name.split("@")[0].trim().replace(/[-_]\d{8}T\d{4,6}Z?(-.*)?$/i, "");
  return !name || /^\d+$|[\da-f]{8}-[\da-f]{4}-|[a-f\d]{16}|^(?:observed-|codex-|agmsg:|pid[: -]|thread-|session-)/i.test(name)
    ? `${actor.kind === "human" ? "参加者" : "担当"} ${index + 1}` : name;
}

// Runtime records belong to this Viewer only. Never write them to the open document.
export class NetworkProjection {
  private previous?: OrrerySnapshot;
  private slots = new Map<string, number>();
  private history = new Map<string, string[]>();
  private latest = "";
  readonly pulses = new Map<string, number>();

  describe(id: string): string { return this.history.get(id)?.[0] || this.latest; }
  entries(id: string): string[] { return this.history.get(id) ?? []; }

  update(state: AppState, snapshot: OrrerySnapshot | null, connected: boolean,
    create: (id: string, parent: string, label: string) => TreeNode) {
    const before = this.previous;
    this.previous = connected && snapshot ? snapshot : undefined;
    if (!snapshot || !connected) {
      this.pulses.clear();
      return "接続が切れました";
    }
    const available = snapshot.sources.filter(s => s.state === "connected");
    if (!available.length) return snapshot.sources.every(s => s.state === "disabled") ? "観測元が未設定です" : "観測できません";
    const messages = [...snapshot.evidence].reverse().sort((a,b) => Date.parse(b.sentAt) - Date.parse(a.sentAt));
    const participants = new Set(messages.flatMap(m => [m.sourceActorId, m.targetActorId]));
    const actors = snapshot.actors.filter(a => !participants.size || participants.has(a.id));
    for (const a of actors) if (!this.slots.has(a.id)) this.slots.set(a.id, this.slots.size);
    actors.sort((a, b) => this.slots.get(a.id)! - this.slots.get(b.id)!);
    const root = state.nodes[state.rootId]!;
    const nodes: AppState["nodes"] = { [root.id]: root };
    const links: Record<string, GraphLink> = {};
    const known = new Set(before?.evidence.map(m => m.id));
    const names = new Map<string, number>();
    this.history.clear();
    this.latest = "";
    for (const a of actors) {
      const i = this.slots.get(a.id)!;
      const name = nameOf(a, i);
      const n = (names.get(name) ?? 0) + 1;
      names.set(name, n);
      const node = create(a.id, root.id, n === 1 ? name : name + " (" + n + ")");
      node.extensions = [AGENT_ICON_REF];
      const activity = isOrreryActorWorking(a) ? "working" : a.lifecycleState === "idle" ? "waiting" :
        a.lifecycleState === "awaiting-user" ? "ask" : undefined;
      const attrs: Record<string,string> = {
        [key + "/avatar"]: portraits[i % portraits.length]!,
        [key + "/role"]: a.backend,
        [key + "/lastActive"]: a.lastActiveAt,
      };
      if (activity) attrs[key + "/activity"] = activity;
      if (a.model) attrs[key + "/model"] = a.model;
      node.attributes = attrs;
      nodes[a.id] = node;
    }
    for (const m of messages) {
      const from = nodes[m.sourceActorId], to = nodes[m.targetActorId];
      if (!from || !to || from === to) continue;
      const id = JSON.stringify([from.id, to.id].sort());
      const line = formatOrreryDisplayTime(m.sentAt) + "  " + from.text + " → " + to.text + "  " + text(m);
      const newest = !this.latest;
      if (newest) this.latest = line;
      if (!links[id]) {
        links[id] = { id, sourceNodeId: from.id, targetNodeId: to.id, direction: "forward",
          label: newest ? Array.from(text(m)).slice(0, 28).join("") : undefined };
      }
      for (const k of [id, from.id, to.id]) {
        const lines = this.history.get(k) ?? [];
        lines.push(line);
        this.history.set(k, lines);
      }
      if (before && !known.has(m.id) && before.sources.some(s => s.id === m.provenance.sourceId &&
          s.hostId === m.provenance.hostId && s.state === "connected")) this.pulses.set(id, 0);
    }
    root.children = actors.map(a => a.id);
    state.nodes = nodes;
    state.links = links;
    return this.latest || "通信待ち";
  }
}

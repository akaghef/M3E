import type { AppState, TreeNode, GraphLink } from "../shared/types";
import { AGENT_ICON_REF, AGENT_ICON_EXTENSION_NAME as key } from "../shared/record_model/agent_icon";
import { formatOrreryDisplayTime, isOrreryActorWorking, orreryMessageText, selectOrreryRequestDisplay } from "../shared/orrery_observation";
import type { OrreryActor, OrrerySnapshot, OrreryTransportEvidence as Message } from "../shared/orrery_seam_interface";

const portraits = [
  new URL("../labs/ot/upstream/portraits_64/Curie.png?inline", import.meta.url).href,
  new URL("../labs/ot/upstream/portraits_64/Turing.png?inline", import.meta.url).href,
  new URL("../labs/ot/upstream/portraits_64/Lovelace.png?inline", import.meta.url).href,
];
// Keep the original evidence intact. The live view displays a human-readable excerpt.
export function networkExcerpt(value: string): string {
  return value.replace(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/ig, "参照先")
    .replace(/\b(?=[a-f0-9]*[a-f])[a-f0-9]{7,64}\b/ig, "変更")
    .replace(/(?:\/(?:Users|home)\/[^/\s]+\/|[a-z]:[\\/]Users[\\/][^\\/\s]+[\\/])(?:[^\s　]+[\\/])?([^\s　\\/]+)/ig, "$1")
    .replace(/\b(?:codex|observed|thread|session|pid)[-:][a-z0-9_.:-]+/ig, "担当");
}
const text = (m: Message) => networkExcerpt(orreryMessageText(m.body ?? "") || m.subject || "本文のない通信");
const disconnectedStatus = "接続が切れました";
const lastRecordPrefix = "最終記録　";
function short(value: string, limit: number) {
  const chars = Array.from(value.replace(/\s+/g, " ").trim());
  return chars.length > limit ? chars.slice(0, limit - 1).join("") + "…" : chars.join("");
}
function nameOf(actor: OrreryActor, index: number): string {
  const name = actor.name.split("@")[0].trim().replace(/[-_]\d{8}T\d{4,6}Z?(-.*)?$/i, "");
  // A runtime name is the same for every session. Its title tells the sessions apart.
  if (actor.title && /^(?:claude code|codex)$/i.test(name)) return short(networkExcerpt(actor.title), 22);
  return !name || /^\d+$|[\da-f]{8}-[\da-f]{4}-|[a-f\d]{16}|^(?:observed-|codex-|agmsg:|pid[: -]|thread-|session-)/i.test(name)
    ? `${actor.kind === "human" ? "参加者" : "担当"} ${index + 1}` : name;
}

// Runtime records belong to this Viewer only. Never write them to the open document.
export class NetworkProjection {
  private previous?: OrrerySnapshot;
  private focus?: {source: string; members: Set<string>};
  setFocus(next: {source: string; members: string[]} | null): boolean {
    if (!next && !this.focus) return false;
    if (next && this.focus?.source === next.source && this.focus.members.size === next.members.length &&
        next.members.every(name => this.focus!.members.has(name))) return false;
    this.focus = next ? {source: next.source, members: new Set(next.members)} : undefined;
    this.slots.clear();
    this.pulses.clear();
    return true;
  }
  private observationLoss?: string;
  private slots = new Map<string, number>();
  private history = new Map<string, string[]>();
  private names = new Map<string, string>();
  private newest = new Map<string, string>();
  private whole = new Map<string, { newest: string; lines: string[] | null }>();
  /** Reads whole messages when a selection asks for them. The live stream carries excerpts. */
  constructor(private readonly read?: (actorId: string, peerId?: string) => Promise<Message[]>, private readonly changed = () => {}) {}
  private latest = "";
  private latestPrefix = "";
  private latestCaption = "";
  readonly pulses = new Map<string, number>();

  get caption(): string {
    return this.observationLoss && this.latestCaption
      ? short(lastRecordPrefix + this.observationLoss + " · " + this.latestCaption, 34)
      : this.latestCaption;
  }

  observation(): OrrerySnapshot | undefined { return this.previous; }
  describe(id: string): string {
    const line = this.history.get(id)?.[0];
    if (!this.observationLoss) return line ?? (this.latestPrefix + this.latest);
    const record = line ?? this.latest;
    return record ? this.observationLoss + "　" + lastRecordPrefix + record : this.observationLoss;
  }

  private line(m: Message): string {
    return formatOrreryDisplayTime(m.sentAt) + "  " + (this.names.get(m.sourceActorId) ?? "担当") + " → " + (this.names.get(m.targetActorId) ?? "担当") + "  " + text(m);
  }

  /** Lines of the selected participant or edge. Called for a selection only, so nothing is read ahead. */
  entries(id: string): string[] {
    const newest = this.newest.get(id);
    const held = this.whole.get(id);
    if (this.read && newest && held?.newest !== newest) {
      this.whole.set(id, { newest, lines: held?.lines ?? [] });
      const settle = (lines: string[] | null) => {
        if (this.whole.get(id)?.newest !== newest) return;
        this.whole.set(id, { newest, lines });
        this.changed();
      };
      const [actorId, peerId] = id.startsWith("[") ? JSON.parse(id) as [string, string] : [id];
      this.read(actorId, peerId).then(messages => settle(messages.map(m => this.line(m))), () => settle(null));
    }
    const whole = this.whole.get(id)?.lines;
    const excerpts = this.history.get(id) ?? [];
    const lines = whole?.length ? whole : whole === null ? ["全文を読めません。表示は抜粋です", ...excerpts] : excerpts;
    return this.observationLoss ? lines.map(line => lastRecordPrefix + line) : lines;
  }

  update(state: AppState, snapshot: OrrerySnapshot | null, connected: boolean,
    create: (id: string, parent: string, label: string) => TreeNode) {
    const before = this.previous;
    this.previous = connected && snapshot ? snapshot : undefined;
    if (!snapshot || !connected) {
      this.pulses.clear();
      this.observationLoss = disconnectedStatus;
      return this.observationLoss;
    }
    const available = snapshot.sources.filter(s => s.state === "connected");
    if (!available.length && !snapshot.evidence.length) {
      this.pulses.clear();
      this.observationLoss = snapshot.sources.every(s => s.state === "disabled") ? "観測元が未設定です" : "観測できません";
      return this.observationLoss;
    }
    this.observationLoss = undefined;
    // A local action may select the participants of one source. Never group by
    // display name, and never filter other sources or the underlying observation.
    const focus = this.focus;
    const visible = focus ? snapshot.actors.filter(a =>
      a.provenance.sourceId !== focus.source || focus.members.has(a.externalId)) : snapshot.actors;
    const allowed = new Set(visible.map(a => a.id));
    const messages = snapshot.evidence.filter(m => allowed.has(m.sourceActorId) && allowed.has(m.targetActorId)).reverse().sort((a,b) => Date.parse(b.sentAt) - Date.parse(a.sentAt));
    const participants = new Set(messages.flatMap(m => [m.sourceActorId, m.targetActorId]));
    const attention = new Set([
      ...snapshot.attention.filter(r => r.state==="open").map(r => r.actorId),
      ...selectOrreryRequestDisplay(snapshot).shown.map(r => r.screenActorId),
    ]);
    const actors = visible.filter(a => !participants.size || participants.has(a.id) || attention.has(a.id));
    for (const a of actors) if (!this.slots.has(a.id)) this.slots.set(a.id, this.slots.size);
    actors.sort((a, b) => this.slots.get(a.id)! - this.slots.get(b.id)!);
    const root = state.nodes[state.rootId]!;
    const nodes: AppState["nodes"] = { [root.id]: root };
    const links: Record<string, GraphLink> = {};
    const known = new Set(before?.evidence.map(m => m.id));
    const names = new Map<string, number>();
    this.history.clear();
    this.names.clear();
    this.newest.clear();
    this.latest = "";
    this.latestPrefix = "";
    this.latestCaption = "";
    for (const a of actors) {
      const i = this.slots.get(a.id)!;
      const name = nameOf(a, i);
      const n = (names.get(name) ?? 0) + 1;
      names.set(name, n);
      const node = create(a.id, root.id, n === 1 ? name : name + " (" + n + ")");
      this.names.set(a.id, node.text);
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
      const line = this.line(m);
      const newest = !this.latest;
      let label: string | undefined;
      if (newest) {
        const original = m.replyToId && messages.find(candidate => candidate.id === m.replyToId &&
          candidate.sourceActorId === to.id && candidate.targetActorId === from.id);
        const caption = networkExcerpt(m.caption?.trim() ?? "");
        const sources = snapshot.sources.filter(s => s.id === m.provenance.sourceId);
        const missing = new Set(sources.filter(s => s.state !== "connected").map(s => s.hostId));
        const partial = missing.size > 0 && missing.size < sources.length;
        const affected = partial ? actors.filter(a => a.provenance.sourceId === m.provenance.sourceId &&
          missing.has(a.provenance.hostId)).map(a => nodes[a.id]!.text) : [];
        const warning = partial ? "一部観測中断 · " : missing.size ? "観測中断 · " : "";
        const route = from.text + " → " + to.text;
        const context = caption || (original ? "返信元 " + text(original) : route);
        this.latestCaption = short(warning + context, 34);
        // An explicit reply can carry the context of the original while the
        // status line and history still show the exact latest transmission.
        label = short(caption && original ? text(original) : text(m), 28);
        this.latest = line;
        this.latestPrefix = (affected.length ? affected.join("、") + " の観測中断　" : "") +
          (missing.has(m.provenance.hostId) ? lastRecordPrefix : "");
      }
      if (!links[id]) {
        links[id] = { id, sourceNodeId: from.id, targetNodeId: to.id, direction: "forward", label };
      }
      for (const k of [id, from.id, to.id]) {
        const lines = this.history.get(k) ?? [];
        if (!lines.length) this.newest.set(k, m.id);
        lines.push(line);
        this.history.set(k, lines);
      }
      if (before && !known.has(m.id) && before.sources.some(s => s.id === m.provenance.sourceId &&
          s.hostId === m.provenance.hostId && s.state === "connected")) this.pulses.set(id, 0);
    }
    root.children = actors.map(a => a.id);
    state.nodes = nodes;
    state.links = links;
    return this.latest ? this.latestPrefix + this.latest : "通信待ち";
  }
}

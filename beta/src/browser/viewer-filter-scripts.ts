import type { CompiledRule, RuleKind } from "./viewer-filter-script-vm";

interface Entry { name: string; kind: RuleKind; source: string; enabled: boolean }
export const ruleId = (rule: Pick<Entry, "name" | "kind">) => rule.kind + ":" + rule.name;
interface Snapshot { entries: Entry[]; error: string; active: CompiledRule[] }
const load = async (source: string) => (await import("./viewer-filter-script-vm")).compileRule(source);

/** Local Viewer preferences, isolated by origin, workspace and map. The map document is never edited. */
class DisplayScripts {
  private prefix = "";
  private compiled = new Map<string, CompiledRule>();
  private entries = new Map<string, Entry>();
  private listeners = new Set<() => void>();
  private state: Snapshot = { entries: [], error: "", active: [] };
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  getSnapshot = () => this.state;
  private publish(error = "") {
    const entries = [...this.entries.values()].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    const active = entries.flatMap(entry => entry.enabled && this.compiled.has(ruleId(entry)) ? [this.compiled.get(ruleId(entry))!] : []);
    const same = active.length === this.state.active.length && active.every((rule, i) => rule === this.state.active[i]);
    this.state = { entries, error, active: same ? this.state.active : active };
    this.listeners.forEach(listener => listener());
  }
  report = (error: unknown) => this.publish(error instanceof Error ? error.message : String(error));
  enter(workspace: string, map: string) {
    const prefix = "m3e:display-script:" + [workspace, map].map(encodeURIComponent).join("/") + "/";
    if (this.prefix === prefix) return;
    for (const rule of this.compiled.values()) rule.dispose();
    this.entries.clear(); this.compiled.clear(); this.prefix = prefix; this.publish();
    try {
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(prefix)) continue;
        const raw = localStorage.getItem(key);
        if (raw) void this.restore(key, raw);
      }
    } catch (error) { this.report(error); }
  }
  private async restore(key: string, raw: string) {
    try {
      const {source, enabled} = JSON.parse(raw);
      if (typeof source !== "string" || typeof enabled !== "boolean") throw Error("保存したスクリプトを読めません。");
      const rule = await load(source), id = ruleId(rule);
      if (key !== this.prefix + id || localStorage.getItem(key) !== raw) { rule.dispose(); return; }
      this.entries.set(id, {name:rule.name, kind:rule.kind, source, enabled});
      this.compiled.get(id)?.dispose(); this.compiled.set(id, rule); this.publish();
    } catch (error) { this.report(error); }
  }
  async add(source: string) {
    const prefix = this.prefix;
    const rule = await load(source);
    if (!prefix || this.prefix !== prefix) { rule.dispose(); throw Error("対象のマップを開いてください。"); }
    const id = ruleId(rule);
    const entry = { name: rule.name, kind: rule.kind, source, enabled: this.entries.get(id)?.enabled ?? false };
    try { localStorage.setItem(prefix + id, JSON.stringify(entry)); } catch (error) { rule.dispose(); throw error; }
    this.compiled.get(id)?.dispose(); this.compiled.set(id, rule); this.entries.set(id, entry); this.publish();
  }
  enable(id: string, enabled: boolean) {
    const prior = this.entries.get(id);
    if (!prior) return;
    try {
      const entry = { ...prior, enabled };
      localStorage.setItem(this.prefix + id, JSON.stringify(entry));
      this.entries.set(id, entry); this.publish();
    } catch (error) { this.report(error); }
  }
  remove(id: string) {
    try {
      localStorage.removeItem(this.prefix + id);
      this.entries.delete(id); this.compiled.get(id)?.dispose(); this.compiled.delete(id); this.publish();
    } catch (error) { this.report(error); }
  }
  sync = (event: StorageEvent) => {
    if (!this.prefix || !event.key?.startsWith(this.prefix) || event.storageArea !== localStorage) return;
    if (event.newValue) void this.restore(event.key, event.newValue);
    else {
      const id = event.key.slice(this.prefix.length);
      this.entries.delete(id); this.compiled.get(id)?.dispose(); this.compiled.delete(id); this.publish();
    }
  };
}
export const displayScripts = new DisplayScripts();

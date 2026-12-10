/// <reference types="vite/client" />
import styles from "./agent_pane.css?inline";

export interface AgentPaneEntry {
  key: string;
  actorId?: string;
  parent?: string | null;
  runtimeOnly?: boolean;
  title?: string;
  workTitle?: string;
  name: string;
  state: string;
  assignments: readonly string[];
  focus?: string;
  lastActiveAt?: string;
  backend?: string;
}

const lastActiveFormatter = new Intl.DateTimeFormat("ja-JP", {
  month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit",
});

export class AgentPane {
  private readonly workspace: HTMLElement | null;
  private readonly pane = document.createElement("aside");
  private readonly toggle = document.createElement("button");
  private readonly entries = document.createElement("div");
  private structure = "";
  private readonly cards = new Map<string, { signature: string; element: HTMLElement }>();
  private readonly collapsed = new Set<string>();
  private readonly foldButtons = new Map<string, HTMLButtonElement>();

  constructor(private readonly board: HTMLElement, toolbar: HTMLElement | null) {
    this.workspace = board.closest(".workspace");
    if (!this.workspace) return;

    const style = document.createElement("style");
    style.textContent = styles;
    document.head.append(style);

    this.pane.id = "agent-pane";
    this.pane.hidden = true;
    this.pane.setAttribute("aria-labelledby", "agent-pane-title");
    this.entries.className = "agent-pane-entries";

    const header = document.createElement("header");
    const title = document.createElement("h2");
    title.id = "agent-pane-title";
    title.textContent = "Agent Pane";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "wb-icon-btn";
    close.setAttribute("aria-label", "Agent Pane を閉じる");
    close.textContent = "×";
    close.addEventListener("click", () => this.close());
    header.append(title, close);
    this.pane.append(header, this.entries);
    this.pane.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      this.close();
    });
    this.workspace.append(this.pane);

    this.toggle.id = "agent-pane-toggle";
    this.toggle.type = "button";
    this.toggle.className = "wb-pill";
    this.toggle.textContent = "Agent Pane";
    this.toggle.setAttribute("aria-controls", this.pane.id);
    this.toggle.setAttribute("aria-expanded", "false");
    this.toggle.addEventListener("click", () => this.setOpen(this.pane.hidden));
    const mountToggle = (): void => {
      const slot = document.getElementById("orrery-network-control-slot");
      (slot ?? toolbar)?.append(this.toggle);
    };
    window.addEventListener("m3e:orrery-control-slot-ready", mountToggle);
    mountToggle();
    this.setAgents([]);
    if (new URLSearchParams(window.location.search).get("agentPane") === "1") this.setOpen(true);
  }

  setAgents(entries: readonly AgentPaneEntry[]): void {
    const structure = JSON.stringify(entries.map(entry => [entry.key, entry.actorId, entry.parent, entry.name]));
    if (structure === this.structure) {
      for (const entry of entries) {
        const card = this.cards.get(entry.key)!;
        const signature = JSON.stringify(entry);
        if (card.signature !== signature) {
          const element = this.makeEntry(entry);
          card.element.replaceWith(element);
          this.cards.set(entry.key, { signature, element });
        }
      }
      return;
    }
    this.structure = structure;
    this.cards.clear();
    const focused = [...this.foldButtons].find(([, button]) => button === document.activeElement)?.[0];
    this.foldButtons.clear();
    const liveKeys = new Set(entries.map(entry => entry.key));
    for (const key of this.collapsed) if (!liveKeys.has(key)) this.collapsed.delete(key);
    if (!entries.length) {
      const empty = document.createElement("p");
      empty.className = "agent-pane-empty";
      empty.textContent = "このマップに担当 AI agent が登録されていません。";
      this.entries.replaceChildren(empty);
      return;
    }
    const items = new Map<AgentPaneEntry, HTMLLIElement>();
    const parents = new Map<string, AgentPaneEntry>();
    const counts = new Map<string, number>();
    for (const entry of entries) {
      const item = document.createElement("li");
      const element = this.makeEntry(entry);
      this.cards.set(entry.key, { signature: JSON.stringify(entry), element });
      item.append(element);
      items.set(entry, item);
      if (entry.actorId && !parents.has(entry.actorId)) parents.set(entry.actorId, entry);
      if (entry.parent) counts.set(entry.parent, 1 + (counts.get(entry.parent) ?? 0));
    }

    const tree = document.createElement("ul");
    tree.className = "agent-pane-tree";
    tree.setAttribute("aria-label", "委任の階層");
    const groups = new Map<AgentPaneEntry, HTMLUListElement>();
    for (const [actorId, count] of counts) {
      const parent = parents.get(actorId);
      if (!parent) continue;
      const list = document.createElement("ul");
      list.setAttribute("aria-label", parent.name + " の委任先");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "agent-pane-fold";
      button.textContent = "委任先 " + count + "人";
      button.setAttribute("aria-label", parent.name + " の委任先 " + count + "人");
      const setFolded = (folded: boolean): void => {
        button.setAttribute("aria-expanded", String(!folded));
        list.hidden = folded;
      };
      setFolded(this.collapsed.has(parent.key));
      button.addEventListener("click", () => {
        if (list.hidden) this.collapsed.delete(parent.key);
        else this.collapsed.add(parent.key);
        setFolded(this.collapsed.has(parent.key));
      });
      this.foldButtons.set(parent.key, button);
      items.get(parent)!.append(button, list);
      groups.set(parent, list);
    }
    for (const [entry, item] of items) {
      const parent = entry.parent ? parents.get(entry.parent) : undefined;
      (parent ? groups.get(parent)! : tree).append(item);
    }
    const heading = document.createElement("h3");
    heading.className = "agent-pane-hierarchy-title";
    heading.textContent = "委任の階層";
    if (groups.size) {
      this.entries.replaceChildren(heading, tree);
    } else {
      const status = document.createElement("p");
      status.className = "agent-pane-empty";
      status.textContent = "観測された親子関係はありません。";
      this.entries.replaceChildren(heading, status, tree);
    }
    if (focused) this.foldButtons.get(focused)?.focus({ preventScroll: true });
  }

  private close(): void {
    this.setOpen(false);
    this.toggle.focus();
  }

  private setOpen(open: boolean): void {
    this.workspace?.classList.toggle("agent-pane-open", open);
    this.pane.hidden = !open;
    this.toggle.classList.toggle("is-active", open);
    this.toggle.setAttribute("aria-expanded", String(open));
    this.board.dispatchEvent(new Event("m3e:agent-pane-layout-changed"));
  }

  private makeEntry(entry: AgentPaneEntry): HTMLElement {
    const section = document.createElement("section");
    section.className = "agent-pane-entry";
    const identity = document.createElement("div");
    identity.className = "agent-pane-identity";
    const name = document.createElement("h3");
    name.textContent = entry.name;
    const state = document.createElement("span");
    state.className = "agent-pane-state";
    state.dataset.field = "state";
    state.textContent = entry.state;
    identity.append(name, state);
    if (entry.title) {
      const title = document.createElement("span");
      title.className = "agent-pane-role";
      title.textContent = entry.title;
      name.append(" ", title);
    }

    const fields = document.createElement("dl");
    if (entry.workTitle) this.addField(fields, "work", "作業", entry.workTitle);
    const assignment = document.createElement("ul");
    for (const title of entry.assignments) {
      const item = document.createElement("li");
      item.textContent = title;
      assignment.append(item);
    }
    if (!entry.runtimeOnly || entry.assignments.length) {
      this.addField(fields, "assignments", "担当", entry.assignments.length ? assignment : "—");
    }
    if (!entry.runtimeOnly || entry.focus) this.addField(fields, "focus", "主選択", entry.focus || "—");
    if (entry.backend) this.addField(fields, "backend", "実行環境", entry.backend);
    const lastActive = Date.parse(entry.lastActiveAt ?? "");
    if (Number.isFinite(lastActive)) {
      const time = document.createElement("time");
      time.dateTime = new Date(lastActive).toISOString();
      time.textContent = lastActiveFormatter.format(lastActive);
      this.addField(fields, "last-active", "最終活動", time);
    }
    section.append(identity, fields);
    return section;
  }

  private addField(fields: HTMLDListElement, key: string, title: string, content: string | HTMLElement): void {
    const term = document.createElement("dt");
    term.textContent = title;
    const value = document.createElement("dd");
    value.dataset.field = key;
    value.append(content);
    fields.append(term, value);
  }
}

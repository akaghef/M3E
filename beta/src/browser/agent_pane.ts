/// <reference types="vite/client" />
import styles from "./agent_pane.css?inline";

export interface AgentPaneEntry {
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
  private signature = "";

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
  }

  setAgents(entries: readonly AgentPaneEntry[]): void {
    const signature = JSON.stringify(entries);
    if (signature === this.signature) return;
    this.signature = signature;
    if (!entries.length) {
      const empty = document.createElement("p");
      empty.className = "agent-pane-empty";
      empty.textContent = "このマップに担当 AI agent が登録されていません。";
      this.entries.replaceChildren(empty);
      return;
    }
    this.entries.replaceChildren(...entries.map(entry => this.makeEntry(entry)));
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

    const fields = document.createElement("dl");
    const assignment = document.createElement("ul");
    for (const title of entry.assignments) {
      const item = document.createElement("li");
      item.textContent = title;
      assignment.append(item);
    }
    this.addField(fields, "assignments", "担当", entry.assignments.length ? assignment : "—");
    this.addField(fields, "focus", "主選択", entry.focus || "—");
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

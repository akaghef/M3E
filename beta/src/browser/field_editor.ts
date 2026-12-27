// One field editor over the painted card. It tracks the camera and writes nothing itself.
// Enter commits, except during IME composition. Escape cancels. A pointer outside commits.

import { enterConfirms, NAMELESS, type FieldEditorKind } from "../rendering/node_fields";

export interface FieldEditTarget {
  nodeId: string;
  key: string;
  editor: FieldEditorKind;
  control: string;
  options?: string[];
  optionLabels?: Record<string, string>;
  choices?: Array<{ id: string; name: string }>;
  anchor: { x: number; y: number; w: number; h: number };
}

export interface FieldEditor {
  open(target: FieldEditTarget): void;
  close(): void;
  commit(): void;
  current(): { nodeId: string; key: string } | null;
  reposition(): void;
}

export interface FieldEditorHooks {
  worldToClient(point: { x: number; y: number }): { x: number; y: number };
  onCommit(nodeId: string, key: string, control: string): void;
  onCancel(): void;
  onToggle(): void;
  readOnly(): boolean;
}

interface Session extends FieldEditTarget {
  read(): string;
  letterTypes: boolean;
}

export function createFieldEditor(host: HTMLElement, hooks: FieldEditorHooks): FieldEditor {
  let session: Session | null = null;
  let root: HTMLElement | null = null;

  const onPointerDown = (event: PointerEvent): void => {
    if (!root || root.contains(event.target as Node | null)) return;
    commit();
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!session) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      cancel();
      return;
    }
    if (enterConfirms({ key: event.key, isComposing: event.isComposing, keyCode: event.keyCode })) {
      event.preventDefault();
      event.stopPropagation();
      commit();
      return;
    }
    if (session.letterTypes) return;
    if (event.key.toLowerCase() !== "b" || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    event.stopPropagation();
    hooks.onToggle();
  };

  function close(): void {
    document.removeEventListener("pointerdown", onPointerDown, true);
    root?.remove();
    root = null;
    session = null;
  }

  function cancel(): void {
    close();
    hooks.onCancel();
  }

  function commit(): void {
    if (!session) return;
    const { nodeId, key, read } = session;
    const control = read();
    close();
    hooks.onCommit(nodeId, key, control);
  }

  function reposition(): void {
    if (!root || !session) return;
    const origin = hooks.worldToClient({ x: session.anchor.x, y: session.anchor.y });
    const far = hooks.worldToClient({ x: session.anchor.x + session.anchor.w, y: session.anchor.y + session.anchor.h });
    root.style.left = `${origin.x}px`;
    root.style.top = `${origin.y}px`;
    root.style.width = `${Math.max(session.editor === "nodeRef" || session.editor === "nodeRefList" ? 180 : 96, far.x - origin.x)}px`;
    const font = Math.max(12, Math.min(18, (far.y - origin.y) * 0.72));
    root.style.fontSize = `${font}px`;
  }

  function open(target: FieldEditTarget): void {
    if (hooks.readOnly()) return;
    close();
    const element = document.createElement("div");
    element.className = "m3e-field-editor";
    Object.assign(element.style, {
      position: "fixed",
      zIndex: "80",
      boxSizing: "border-box",
      background: "#ffffff",
      border: "1px solid #7a35ff",
      borderRadius: "6px",
      padding: "2px",
      boxShadow: "0 6px 18px rgba(0,0,0,0.16)",
      fontFamily: "\"Segoe UI\", \"Yu Gothic UI\", sans-serif",
    });
    const built = buildControl(element, target, commit);
    session = { ...target, read: built.read, letterTypes: built.letterTypes };
    root = element;
    host.appendChild(element);
    reposition();
    document.addEventListener("pointerdown", onPointerDown, true);
    element.addEventListener("keydown", onKeyDown);
    built.focus();
  }

  return {
    open,
    close,
    commit,
    current: () => (session ? { nodeId: session.nodeId, key: session.key } : null),
    reposition,
  };
}

function buildControl(root: HTMLElement, target: FieldEditTarget, commit: () => void): { read(): string; focus(): void; letterTypes: boolean } {
  if (target.editor === "enum") {
    const select = document.createElement("select");
    select.style.width = "100%";
    for (const option of target.options ?? []) {
      const item = document.createElement("option");
      item.value = option;
      item.textContent = target.optionLabels?.[option] || option;
      if (option === target.control) item.selected = true;
      select.appendChild(item);
    }
    root.appendChild(select);
    select.addEventListener("change", commit);
    return {
      read: () => select.value,
      focus: () => {
        select.focus();
        // Open the list at once. Browsers refuse without a user gesture; the closed list still works.
        try { select.showPicker?.(); } catch { /* keep the focused select */ }
      },
      letterTypes: false,
    };
  }
  if (target.editor === "nodeRef" || target.editor === "nodeRefList") {
    const selected = new Set(parseControlIds(target.control));
    const choices = [...(target.choices ?? [])];
    for (const id of selected) {
      if (!choices.some((choice) => choice.id === id)) choices.push({ id, name: NAMELESS });
    }
    const list = document.createElement("div");
    list.style.maxHeight = "180px";
    list.style.overflow = "auto";
    const boxes: Array<{ id: string; box: HTMLInputElement }> = [];
    for (const choice of choices) {
      const label = document.createElement("label");
      label.style.display = "flex";
      label.style.gap = "6px";
      label.style.alignItems = "center";
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = selected.has(choice.id);
      if (target.editor === "nodeRef") {
        box.addEventListener("change", () => {
          if (!box.checked) return;
          for (const other of boxes) if (other.box !== box) other.box.checked = false;
        });
      }
      const name = document.createElement("span");
      name.textContent = choice.name.trim() || NAMELESS;
      label.append(box, name);
      list.appendChild(label);
      boxes.push({ id: choice.id, box });
    }
    if (choices.length === 0) {
      const empty = document.createElement("div");
      empty.textContent = NAMELESS;
      list.appendChild(empty);
    }
    root.appendChild(list);
    return {
      read: () => JSON.stringify(boxes.filter((item) => item.box.checked).map((item) => item.id)),
      focus: () => (boxes[0]?.box ?? list).focus(),
      letterTypes: false,
    };
  }
  const input = document.createElement("input");
  input.style.width = "100%";
  input.style.boxSizing = "border-box";
  input.autocomplete = "off";
  if (target.editor === "time") {
    input.type = "date";
    input.value = /^\d{4}-\d{2}-\d{2}$/.test(target.control) ? target.control : "";
  } else if (target.editor === "int" || target.editor === "float") {
    input.type = "number";
    input.step = target.editor === "int" ? "1" : "any";
    input.value = target.control;
  } else {
    input.type = "text";
    input.value = target.control;
  }
  root.appendChild(input);
  return { read: () => input.value, focus: () => { input.focus(); input.select(); }, letterTypes: target.editor !== "time" };
}

function parseControlIds(control: string): string[] {
  if (!control.trim()) return [];
  try {
    const parsed = JSON.parse(control) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string" && item.length > 0);
  } catch {
    return [];
  }
}

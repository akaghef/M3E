// One field editor over the painted card. It tracks the camera and writes nothing itself.
// Enter commits, except during IME composition. Escape cancels. A pointer outside commits.

import { enterConfirms, NAMELESS, type FieldEditorKind } from "../rendering/node_fields";

/** The field that is being edited. */
export interface FieldEditTarget {
  nodeId: string;
  key: string;
  /** The node in whose box the field stands, when that is another node. */
  owner?: string;
}

export interface FieldEditSession extends FieldEditTarget {
  editor: FieldEditorKind;
  control: string;
  options?: string[];
  optionLabels?: Record<string, string>;
  choices?: Array<{ id: string; name: string }>;
  /** Said when there are no choices. */
  noChoice?: string;
  anchor: { x: number; y: number; w: number; h: number };
  /** Size of the painted text under the editor, before zoom. */
  fontSize: number;
}

export interface FieldEditor {
  open(session: FieldEditSession): void;
  close(): void;
  commit(): void;
  current(): FieldEditTarget | null;
  reposition(): void;
}

export interface FieldEditorHooks {
  worldToClient(point: { x: number; y: number }): { x: number; y: number };
  onCommit(target: FieldEditTarget, control: string): void;
  onCancel(): void;
  onToggle(): void;
  readOnly(): boolean;
}

interface OpenSession extends FieldEditSession {
  read(): string;
  letterTypes: boolean;
}

/** Text of the control on the screen. Smaller cannot be read, and larger does not fit beside its neighbours. */
const FONT_MIN = 13;
const FONT_MAX = 40;

export function createFieldEditor(host: HTMLElement, hooks: FieldEditorHooks): FieldEditor {
  let session: OpenSession | null = null;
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
    const { nodeId, key, owner, read } = session;
    const control = read();
    close();
    hooks.onCommit({ nodeId, key, owner }, control);
  }

  function reposition(): void {
    if (!root || !session) return;
    const { anchor, editor, fontSize } = session;
    const origin = hooks.worldToClient({ x: anchor.x, y: anchor.y });
    const far = hooks.worldToClient({ x: anchor.x + anchor.w, y: anchor.y + anchor.h });
    const font = Math.max(FONT_MIN, Math.min(FONT_MAX, fontSize * (far.y - origin.y) / anchor.h));
    const least = editor === "nodeRef" || editor === "nodeRefList" ? 11 : editor === "time" ? 9 : 6;
    root.style.fontSize = `${font}px`;
    root.style.width = `${Math.max(font * least, far.x - origin.x)}px`;
    root.style.left = `${origin.x}px`;
    // A list of names hangs from the field. Everything else covers it.
    const slack = editor === "nodeRef" || editor === "nodeRefList" ? 0 : (far.y - origin.y - root.offsetHeight) / 2;
    root.style.top = `${origin.y + Math.min(0, slack)}px`;
    // Near the edge of the window the editor moves in, so that all of it can be used.
    const box = root.getBoundingClientRect();
    if (box.right > window.innerWidth - 8) root.style.left = `${Math.max(8, window.innerWidth - 8 - box.width)}px`;
    if (box.bottom > window.innerHeight - 8) root.style.top = `${Math.max(8, window.innerHeight - 8 - box.height)}px`;
  }

  function open(target: FieldEditSession): void {
    if (hooks.readOnly()) return;
    close();
    const element = document.createElement("div");
    element.className = "m3e-field-editor";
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
    current: () => (session ? { nodeId: session.nodeId, key: session.key, owner: session.owner } : null),
    reposition,
  };
}

function buildControl(root: HTMLElement, target: FieldEditSession, commit: () => void): { read(): string; focus(): void; letterTypes: boolean } {
  if (target.editor === "enum") {
    const select = document.createElement("select");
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
    list.className = "m3e-field-choices";
    const boxes: Array<{ id: string; box: HTMLInputElement }> = [];
    for (const choice of choices) {
      const label = document.createElement("label");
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
      const empty = document.createElement("p");
      empty.textContent = target.noChoice ?? "この map に選べる node がありません";
      list.appendChild(empty);
    }
    list.tabIndex = -1;
    root.appendChild(list);
    return {
      read: () => JSON.stringify(boxes.filter((item) => item.box.checked).map((item) => item.id)),
      focus: () => (boxes.find((item) => item.box.checked)?.box ?? boxes[0]?.box ?? list).focus(),
      letterTypes: false,
    };
  }
  const input = document.createElement("input");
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
  return {
    read: () => input.value,
    focus: () => {
      input.focus();
      input.select();
      // Selecting everything scrolls to the end. A long text starts at its beginning.
      input.scrollLeft = 0;
    },
    letterTypes: target.editor !== "time",
  };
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

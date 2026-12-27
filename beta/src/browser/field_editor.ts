// One field editor over the painted card. It follows the camera and its field, and writes nothing itself.
// A value that nobody touched is not handed over, so an open editor cannot overwrite a newer one.

import { NAMELESS, type FieldEditorKind } from "../rendering/node_fields";

/** The field that is being edited. */
export interface FieldEditTarget {
  nodeId: string;
  key: string;
  /** The node in whose box the field stands, when that is another node. */
  owner?: string;
  editor: FieldEditorKind;
}

/** Where a field is drawn, in map coordinates. */
export interface FieldPlace {
  anchor: { x: number; y: number; w: number; h: number };
  /** Size of the painted text under the editor, before zoom. */
  fontSize: number;
}

export interface FieldEditSession extends FieldEditTarget, FieldPlace {
  control: string;
  options?: string[];
  optionLabels?: Record<string, string>;
  choices?: Array<{ id: string; name: string }>;
  /** Said when there are no choices. */
  noChoice?: string;
  /** Escape ends the edit and keeps the draft, as it does for the text of a node in the tree. */
  escapeKeeps?: boolean;
}

export interface FieldEditor {
  open(session: FieldEditSession): void;
  close(): void;
  commit(): void;
  current(): FieldEditTarget | null;
  /** The field stands somewhere else now. */
  follow(place: FieldPlace): void;
  reposition(): void;
}

export interface FieldEditorHooks {
  worldToClient(point: { x: number; y: number }): { x: number; y: number };
  onCommit(target: FieldEditTarget, control: string): void;
  /** What stands in the control is no value yet, such as a date without its day. It is not handed over. */
  onUnreadable(target: FieldEditTarget): void;
  onToggle(): void;
  /** An edit began or ended. */
  onOpenChange(): void;
  readOnly(): boolean;
}

interface OpenSession extends FieldEditSession {
  /** Null while the control holds something that is no value yet. */
  read(): string | null;
  /** What `read` gave before anybody touched the control. */
  untouched: string | null;
}

const TYPES_LETTERS: readonly FieldEditorKind[] = ["string", "int", "float"];

/** What a key does in the editor. Undefined leaves it to the control, and every key of an IME composition to the IME. */
export function fieldEditAction(
  event: Pick<KeyboardEvent, "key"> & Partial<Pick<KeyboardEvent, "isComposing" | "keyCode" | "shiftKey" | "ctrlKey" | "metaKey" | "altKey">>,
  { editor, escapeKeeps }: Pick<FieldEditSession, "editor" | "escapeKeeps">,
): "commit" | "cancel" | "toggle" | undefined {
  if (event.isComposing || event.keyCode === 229) return undefined;
  if (event.key === "Escape") return escapeKeeps ? "commit" : "cancel";
  if (event.key === "Enter") return event.shiftKey && editor === "string" ? undefined : "commit";
  const letters = TYPES_LETTERS.includes(editor);
  // A date and a list of names have more than one stop of their own.
  if (event.key === "Tab") return letters || editor === "enum" ? "commit" : undefined;
  const plain = !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey;
  return event.key.toLowerCase() === "b" && plain && !letters ? "toggle" : undefined;
}

/** Text of the control on the screen. Smaller cannot be read, and larger does not fit beside its neighbours. */
const FONT_MIN = 13;
const FONT_MAX = 40;
/** In widths of its text. A field can be narrower than what has to be typed into it. */
const LEAST_WIDTH: Record<FieldEditorKind, number> = { string: 18, nodeRef: 11, nodeRefList: 11, time: 9, enum: 6, int: 6, float: 6 };
/** Kept free between the editor and the rim of the window. */
const EDGE = 8;

export function createFieldEditor(host: HTMLElement, hooks: FieldEditorHooks): FieldEditor {
  let session: OpenSession | null = null;
  let root: HTMLElement | null = null;
  // The editor is the last thing on the page. With one more stop behind it, Tab always leaves it to the page.
  const behind = document.createElement("span");
  behind.tabIndex = 0;
  behind.style.position = "fixed";

  /** A press outside ends the edit after that press has been judged: the edit can move what was pressed. */
  const onPointerDown = (event: PointerEvent): void => {
    const edited = session;
    if (!edited || root!.contains(event.target as Node | null)) return;
    setTimeout(() => { if (session === edited) commit(); });
  };

  /** So does focus that goes elsewhere on the page. Leaving the window ends nothing. */
  const onFocusOut = (event: FocusEvent): void => {
    const next = event.relatedTarget as Node | null;
    if (next && !root?.contains(next)) commit();
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    // Every key here belongs to the edit, also one that does nothing. None reaches the map.
    event.stopPropagation();
    const action = session && fieldEditAction(event, session);
    if (!action) return;
    event.preventDefault();
    if (action === "cancel") close();
    else if (action === "toggle") hooks.onToggle();
    // An unfinished date stays open, so that it can be finished.
    else if (event.key === "Enter" && session!.read() === null) hooks.onUnreadable(targetOf(session!));
    else commit();
  };

  function close(): void {
    if (!session) return;
    const element = root!;
    document.removeEventListener("pointerdown", onPointerDown, true);
    root = null;
    session = null;
    // Removing the focused control sends focusout at once, so the session has ended before it.
    element.remove();
    behind.remove();
    hooks.onOpenChange();
  }

  function commit(): void {
    if (!session) return;
    const target = targetOf(session), { untouched } = session, control = session.read();
    close();
    if (control === untouched) return;
    if (control === null) hooks.onUnreadable(target);
    else hooks.onCommit(target, control);
  }

  function reposition(): void {
    if (!root || !session) return;
    const { anchor, editor, fontSize } = session;
    const names = editor === "nodeRef" || editor === "nodeRefList";
    const text = root.querySelector("textarea");
    const origin = hooks.worldToClient({ x: anchor.x, y: anchor.y });
    const far = hooks.worldToClient({ x: anchor.x + anchor.w, y: anchor.y + anchor.h });
    const font = Math.max(FONT_MIN, Math.min(FONT_MAX, fontSize * (far.y - origin.y) / anchor.h));
    const width = Math.max(font * LEAST_WIDTH[editor], far.x - origin.x);
    root.style.fontSize = `${font}px`;
    root.style.width = `${width}px`;
    if (text) text.style.height = "auto";
    // A list of names hangs from the field. Everything else covers it, a text with its first line.
    const top = origin.y + (names ? 0 : (far.y - origin.y - root.offsetHeight) / 2);
    if (text) showWhole(text);
    // Near the edge of the window the editor moves in, so that all of it can be used.
    root.style.left = `${Math.max(EDGE, Math.min(origin.x, window.innerWidth - EDGE - width))}px`;
    root.style.top = `${Math.max(EDGE, Math.min(top, window.innerHeight - EDGE - root.offsetHeight))}px`;
  }

  function open(target: FieldEditSession): void {
    if (hooks.readOnly()) return;
    commit();
    const element = document.createElement("div");
    element.className = "m3e-field-editor";
    // A press on its rim keeps the focus, and with it the keys, inside.
    element.tabIndex = -1;
    const built = buildControl(element, target, commit);
    session = { ...target, read: built.read, untouched: built.read() };
    root = element;
    host.append(element, behind);
    reposition();
    document.addEventListener("pointerdown", onPointerDown, true);
    element.addEventListener("keydown", onKeyDown);
    element.addEventListener("focusout", onFocusOut);
    element.addEventListener("input", reposition);
    built.focus();
    hooks.onOpenChange();
  }

  return {
    open,
    close,
    commit,
    current: () => session && targetOf(session),
    follow(place) {
      if (!session) return;
      session.anchor = place.anchor;
      session.fontSize = place.fontSize;
      reposition();
    },
    reposition,
  };
}

function targetOf({ nodeId, key, owner, editor }: FieldEditTarget): FieldEditTarget {
  return { nodeId, key, owner, editor };
}

/** A text is shown whole, from one line up to half of the window. */
function showWhole(text: HTMLTextAreaElement): void {
  const whole = text.scrollHeight + 1, most = window.innerHeight / 2;
  text.style.height = `${Math.min(whole, most)}px`;
  text.style.overflowY = whole > most ? "auto" : "hidden";
}

function buildControl(root: HTMLElement, target: FieldEditSession, commit: () => void): { read(): string | null; focus(): void } {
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
    };
  }
  if (target.editor === "nodeRef" || target.editor === "nodeRefList") {
    const stored = parseControlIds(target.control);
    const choices = [...(target.choices ?? [])];
    for (const id of stored) {
      if (!choices.some((choice) => choice.id === id)) choices.push({ id, name: NAMELESS });
    }
    const list = document.createElement("div");
    list.className = "m3e-field-choices";
    const boxes: Array<{ id: string; box: HTMLInputElement }> = [];
    for (const choice of choices) {
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = stored.includes(choice.id);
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
      // Those that stay checked keep the order in which they are stored. New ones come after them.
      read: () => {
        const checked = boxes.filter((item) => item.box.checked).map((item) => item.id);
        return JSON.stringify([...stored.filter((id) => checked.includes(id)), ...checked.filter((id) => !stored.includes(id))]);
      },
      focus: () => (boxes.find((item) => item.box.checked)?.box ?? boxes[0]?.box ?? list).focus(),
    };
  }
  if (target.editor === "string") {
    // Not a one-line input: that takes the line breaks out of a text by only showing it.
    const text = document.createElement("textarea");
    text.rows = 1;
    text.value = target.control;
    root.appendChild(text);
    return {
      read: () => text.value,
      focus: () => {
        text.focus();
        text.select();
        text.scrollTop = 0;
      },
    };
  }
  const input = document.createElement("input");
  input.autocomplete = "off";
  if (target.editor === "time") {
    input.type = "date";
    // A year that is still being typed passes through the years before these.
    input.min = "1000-01-01";
    input.max = "9999-12-31";
    input.value = /^\d{4}-\d{2}-\d{2}$/.test(target.control) ? target.control : "";
  } else {
    input.type = "number";
    input.step = target.editor === "int" ? "1" : "any";
    input.value = target.control;
  }
  root.appendChild(input);
  return {
    // An unfinished date and a cleared one both read as empty. Only the second one is valid, and says that there is no date.
    read: () => (input.validity.valid ? input.value : null),
    focus: () => {
      input.focus();
      input.select();
    },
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

// Field values of the node types that the store does not check yet (Database_Spec 10.2): the browser
// writes attribute values as text, while the check of 10.7 reads JSON types. MCP reads the text by the
// field's type and stores it in the browser's form (docs/03_Spec/Task_Node.md 6).

import type { ExtensionDefRecord, ExtensionField } from "../shared/record_model/types";
import { TASK_EXTENSION_DEF, dueFromLocalDate, serializeAssignee } from "../shared/task_node";
import { TASK_LIST_EXTENSION_DEF } from "../shared/task_order";

const DEFS: readonly ExtensionDefRecord[] = [TASK_EXTENSION_DEF, TASK_LIST_EXTENSION_DEF];

/** By `name@version`: the defaults that attaching one of these types fills in. */
export const TEXT_FIELD_DEFS: ReadonlyMap<string, ExtensionDefRecord> = new Map(DEFS.map((def) => [`${def.name}@${def.version}`, def]));

const FIELDS: ReadonlyMap<string, ExtensionField> = new Map(
  DEFS.flatMap((def) => def.fields.map((field) => [`${def.name}/${field.name}`, field] as const)),
);

/** The field that an attribute key names, when its type is one of the above. */
export function textField(key: string): ExtensionField | undefined {
  return FIELDS.get(key);
}

const INSTANT = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

function instantText(text: string): string | undefined {
  // `Date.parse` moves February 30 into March, so the day is checked by itself.
  const day = INSTANT.exec(text)?.[1];
  const ms = day && dueFromLocalDate(day) ? Date.parse(text) : Number.NaN;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
}

/** A JSON array of references, or one reference written as it is. */
function referencesIn(text: string): string[] | undefined {
  if (!text.startsWith("[")) return text ? [text] : [];
  try {
    const list = JSON.parse(text) as unknown;
    return Array.isArray(list) && list.every((item) => typeof item === "string" && item) ? list as string[] : undefined;
  } catch {
    return undefined;
  }
}

/** The text to store (none removes the value), or what the field takes when the given text does not fit. */
export type FieldText = { text: string | undefined } | { takes: string };

/** `nodeId` turns a reference to a node into its id, and refuses one that the field cannot hold. */
export function fieldText(field: ExtensionField, given: string, nodeId: (reference: string) => string): FieldText {
  const text = given.trim();
  switch (field.type) {
    case "enum":
      return field.values?.includes(text) ? { text } : { takes: `one of ${(field.values ?? []).join(", ")}` };
    case "int":
      return /^[+-]?\d+$/.test(text) && Number.isSafeInteger(Number(text)) ? { text: String(Number(text)) } : { takes: "an integer" };
    case "time": {
      const time = dueFromLocalDate(text) ?? instantText(text);
      return time ? { text: time } : { takes: "a date such as 2027-01-10, which means the end of that day, or an instant with its offset such as 2027-01-10T18:00:00+09:00" };
    }
    case "list<nodeRef>": {
      const references = referencesIn(text);
      return references ? { text: serializeAssignee([...new Set(references.map(nodeId))]) } : { takes: "a node URI or a JSON array of node URIs" };
    }
    default:
      return { text: given };
  }
}

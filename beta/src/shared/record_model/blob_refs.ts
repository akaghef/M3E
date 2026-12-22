// Blob references a Command introduces. The field's type decides, not its name: any version of
// the extension named before the slash counts, whether or not that extension is attached.

import { isBlobRef, type BlobRef } from "../blob_ref";
import type { RecordChange } from "../map_changes";
import type { ExtensionDefRecord } from "./types";

type FieldMode = "scalar" | "list" | "either";

function definitionOf(value: unknown): { name: string; fields: readonly { name?: unknown; type?: unknown }[] } | undefined {
  if (value === null || typeof value !== "object") return undefined;
  const record = value as { kind?: unknown; name?: unknown; fields?: unknown };
  if (record.kind !== undefined && record.kind !== "extensionDef") return undefined;
  if (typeof record.name !== "string" || !Array.isArray(record.fields)) return undefined;
  return { name: record.name, fields: record.fields as readonly { name?: unknown; type?: unknown }[] };
}

function fieldMode(defs: readonly { name: string; fields: readonly { name?: unknown; type?: unknown }[] }[], attributeKey: string): FieldMode | undefined {
  const slash = attributeKey.indexOf("/");
  if (slash <= 0) return undefined;
  const name = attributeKey.slice(0, slash);
  const field = attributeKey.slice(slash + 1);
  let scalar = false;
  let list = false;
  for (const def of defs) {
    if (def.name !== name) continue;
    for (const item of def.fields) {
      if (item?.name !== field) continue;
      if (item.type === "blobRef") scalar = true;
      else if (item.type === "list<blobRef>") list = true;
    }
  }
  if (scalar && list) return "either";
  if (scalar) return "scalar";
  if (list) return "list";
  return undefined;
}

/** Each reference once, in the order the changes mention it. */
export function blobRefsOfChanges(changes: readonly RecordChange[], defs: Iterable<ExtensionDefRecord>): BlobRef[] {
  const known: { name: string; fields: readonly { name?: unknown; type?: unknown }[] }[] = [];
  for (const def of defs) {
    const parsed = definitionOf(def);
    if (parsed) known.push(parsed);
  }
  for (const change of changes) {
    if (change.kind !== "map-field" || change.key[0] !== "extensionDefs" || change.op === "delete") continue;
    const value = change.after?.value;
    if (!Array.isArray(value)) continue;
    for (const item of value) {
      const parsed = definitionOf(item);
      if (parsed) known.push(parsed);
    }
  }

  const out: BlobRef[] = [];
  const seen = new Set<string>();
  const push = (value: unknown, mode: FieldMode): void => {
    if ((mode === "scalar" || mode === "either") && isBlobRef(value)) {
      if (!seen.has(value)) {
        seen.add(value);
        out.push(value);
      }
      return;
    }
    if ((mode === "list" || mode === "either") && Array.isArray(value)) {
      for (const item of value) {
        if (!isBlobRef(item) || seen.has(item)) continue;
        seen.add(item);
        out.push(item);
      }
    }
  };
  const take = (attributeKey: string, value: unknown): void => {
    const mode = fieldMode(known, attributeKey);
    if (mode) push(value, mode);
  };

  const takeAll = (attributes: unknown): void => {
    if (attributes === null || typeof attributes !== "object" || Array.isArray(attributes)) return;
    for (const [attributeKey, value] of Object.entries(attributes)) take(attributeKey, value);
  };

  for (const change of changes) {
    if (change.op !== "create" && change.op !== "update") continue;
    if (change.kind === "attribute") {
      const attributeKey = change.key[2];
      if (typeof attributeKey === "string") take(attributeKey, change.after?.value);
      continue;
    }
    if (change.kind !== "node" && change.kind !== "graph-link") continue;
    // The viewer and MCP send each attribute as its own change, but a Command may carry them
    // inside the owner's body, and applying it stores them.
    takeAll(change.after?.attributes);
    if (change.kind === "node") takeAll(change.after?.edgeAttributes);
  }
  return out;
}

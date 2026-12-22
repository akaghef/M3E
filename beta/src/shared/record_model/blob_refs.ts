// The blobs that Commands and records refer to. The type of the field decides, not its name: any
// version of the extension named before the slash counts, attached or not, because a Command may
// write the field before the extension. Values that look like a reference are gathered first, so
// that changes without one never read the definitions.

import { isBlobRef, type BlobRef } from "../blob_ref";
import type { RecordChange } from "../map_changes";
import type { ExtensionDefRecord, SnapshotRecord } from "./types";

type BlobField = "blobRef" | "list<blobRef>";
interface Candidate { attribute: string; type: BlobField; refs: BlobRef[] }

function gather(attributes: unknown, into: Candidate[]): void {
  if (attributes === null || typeof attributes !== "object") return;
  for (const [attribute, value] of Object.entries(attributes)) {
    if (isBlobRef(value)) into.push({ attribute, type: "blobRef", refs: [value] });
    else if (Array.isArray(value)) {
      const refs = value.filter(isBlobRef);
      if (refs.length > 0) into.push({ attribute, type: "list<blobRef>", refs });
    }
  }
}

/** Each reference once, in the order of the candidates. `defs` may come from an unchecked Command. */
function referred(candidates: readonly Candidate[], defs: readonly Iterable<unknown>[]): BlobRef[] {
  if (candidates.length === 0) return [];
  const fields = new Set<string>();
  for (const group of defs) for (const def of group) {
    const { name, fields: declared } = (def ?? {}) as Partial<ExtensionDefRecord>;
    if (typeof name !== "string" || !Array.isArray(declared)) continue;
    for (const field of declared) {
      if (field?.type === "blobRef" || field?.type === "list<blobRef>") fields.add(`${name}/${field.name} ${field.type}`);
    }
  }
  const refs = new Set<BlobRef>();
  for (const candidate of candidates) {
    if (fields.has(`${candidate.attribute} ${candidate.type}`)) for (const ref of candidate.refs) refs.add(ref);
  }
  return [...refs];
}

/** What a Command newly refers to, by `defs` and the definitions the Command itself adds. */
export function blobRefsOfChanges(changes: readonly RecordChange[], defs: Iterable<ExtensionDefRecord>): BlobRef[] {
  const candidates: Candidate[] = [];
  const added: unknown[] = [];
  for (const { kind, key, op, after } of changes) {
    if (op === "delete") continue;
    if (kind === "attribute") gather({ [String(key[2])]: after?.value }, candidates);
    // The viewer and MCP send each attribute as its own change, but a Command may carry them
    // inside the owner's body, and applying it stores them.
    else if (kind === "node" || kind === "graph-link") {
      gather(after?.attributes, candidates);
      gather(after?.edgeAttributes, candidates);
    } else if (kind === "map-field" && key[0] === "extensionDefs" && Array.isArray(after?.value)) added.push(...after.value);
  }
  return referred(candidates, [defs, added]);
}

/** What these records refer to, by `defs` and the definitions among the records. */
export function blobRefsOfRecords(records: readonly SnapshotRecord[], defs: Iterable<ExtensionDefRecord>): BlobRef[] {
  const candidates: Candidate[] = [];
  for (const record of records) if ("attributes" in record) gather(record.attributes, candidates);
  return referred(candidates, [defs, records.filter((record) => record.kind === "extensionDef")]);
}

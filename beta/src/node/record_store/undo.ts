import { invertChanges, type RecordChange } from "../../shared/map_changes";

type Effect = { issuer: string; changes: RecordChange[] };
type Fields = Map<string | null, string>;

// Proof is local to the current store epoch. Losing it refuses an Undo.
// Whole-record writes overlap every field. Position is a single parent/ord pair.
function slots(c: RecordChange): (string | null)[] {
  return c.op !== "update" || c.kind === "edge" ? [null]
    : [...new Set([...Object.keys(c.before ?? {}), ...Object.keys(c.after ?? {})])];
}

function record(c: RecordChange): string {
  return JSON.stringify([c.kind, ...c.key]);
}

/** A later write invalidates the complete original Command, even across ABA.
 * Only visit the current write set and displaced owners, never replay the journal. */
export class UndoEvidence {
  private readonly effects = new Map<string, Effect>();
  private readonly owners = new Map<string, Fields>();

  remember(id: string, issuer: string, changes: RecordChange[]): void {
    if (!changes.length) return;
    // Lose the old proof in O(1), even when a single edit displaced a large
    // selection. Untouched slots keep only the old Command ID, never its delta.
    for (const c of changes) {
      const key = record(c);
      const fields = this.owners.get(key);
      if (!fields) continue;
      const whole = fields.get(null);
      if (whole !== undefined) {
        this.effects.delete(whole);
        fields.delete(null);
      }
      for (const slot of slots(c)) {
        if (slot === null) {
          for (const owner of fields.values()) this.effects.delete(owner);
          fields.clear();
        } else {
          const owner = fields.get(slot);
          if (owner !== undefined) this.effects.delete(owner);
        }
      }
    }
    this.effects.set(id, { issuer, changes });
    for (const c of changes) {
      const key = record(c);
      let fields = this.owners.get(key);
      if (!fields) this.owners.set(key, fields = new Map());
      for (const slot of slots(c)) fields.set(slot, id);
    }
  }

  referencedIds(id: string, issuer: string): string[] {
    const effect = this.effects.get(id);
    return effect?.issuer === issuer ? effect.changes.flatMap(c => c.key) : [];
  }

  inverse(id: string, issuer: string): RecordChange[] | undefined {
    const effect = this.effects.get(id);
    if (!effect || effect.issuer !== issuer) return;
    return invertChanges(effect.changes);
  }
}

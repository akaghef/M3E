// Offline operator report. It reads a manifest and optional clone files. It does not
// open Neo4j and it does not change the backup command's arguments.

import { retireRemote, promoteRemote } from "./fence";
import { neo4jConnectionFromEnv } from "../record_store/neo4j_durability";
import fs from "node:fs";
import path from "node:path";
import { parseSnapshot } from "../../shared/record_model/jsonl";
import { assessRecovery, type RecoveryCommand, type RecoveryCopy, type RecoveryInput, type RecoveryReport } from "./recovery";

interface ManifestCopy {
  source?: unknown;
  file?: unknown;
  scopes?: unknown;
  admin?: unknown;
  commands?: unknown;
}

function numberList(value: unknown, label: string): number[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error(`${label} must be a list of sequence numbers.`);
  return value.map((item) => {
    if (typeof item !== "number" || !Number.isSafeInteger(item) || item < 0) {
      throw new Error(`${label} has a sequence that is not a non-negative integer.`);
    }
    return item;
  });
}

function scopeMap(value: unknown, label: string): Record<string, number[]> {
  if (value === undefined) return {};
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(`${label} must name sequences by scope.`);
  const scopes: Record<string, number[]> = {};
  for (const [scope, seqs] of Object.entries(value)) {
    if (scope === "") throw new Error(`${label} has a scope with no name.`);
    scopes[scope] = numberList(seqs, `${label} ${scope}`);
  }
  return scopes;
}

function commandsOf(value: unknown, label: string): RecoveryCommand[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new Error(`${label} commands must be a list.`);
  return value.map((item) => {
    const command = item as { id?: unknown; result?: unknown };
    if (typeof command.id !== "string" || command.id === "") throw new Error(`${label} names a Command without an id.`);
    if (command.result !== undefined && command.result !== "retained" && command.result !== "unknown") {
      throw new Error(`${label} has an unknown Command result for ${command.id}.`);
    }
    return { id: command.id, ...(command.result === undefined ? {} : { result: command.result }) };
  });
}

function snapshotOf(file: string) {
  const records = parseSnapshot(fs.readFileSync(file, "utf8"));
  const header = records[0];
  if (!header || header.kind !== "snapshot" || typeof header.seq !== "number" || !Number.isSafeInteger(header.seq) || header.seq < 0) {
    throw new Error(`${file} has no snapshot sequence.`);
  }
  return header;
}

/** Reads the manifest. A clone file contributes its header sequence only, never scope coverage. */
export function loadRecoveryManifest(file: string): RecoveryInput {
  const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as {
    requiredScopes?: unknown;
    trustedHead?: unknown;
    copies?: unknown;
  };
  if (!Array.isArray(parsed.requiredScopes)) throw new Error("requiredScopes must be a list.");
  const requiredScopes = parsed.requiredScopes.map((scope) => {
    if (typeof scope !== "string" || scope === "") throw new Error("A required scope has no name.");
    return scope;
  });
  if (parsed.trustedHead !== undefined && parsed.trustedHead !== null
    && (typeof parsed.trustedHead !== "number" || !Number.isSafeInteger(parsed.trustedHead) || parsed.trustedHead < 0)) {
    throw new Error("trustedHead must be a non-negative integer or null.");
  }
  if (!Array.isArray(parsed.copies)) throw new Error("copies must be a list.");
  const directory = path.dirname(path.resolve(file));
  let identity: string | undefined;
  const copies: RecoveryCopy[] = parsed.copies.map((item) => {
    const copy = item as ManifestCopy;
    if (typeof copy.source !== "string" || copy.source === "") throw new Error("A copy has no source name.");
    const scopes = scopeMap(copy.scopes, copy.source);
    const admin = numberList(copy.admin, `${copy.source} admin`);
    let snapshotSeq: number | undefined;
    if (copy.file !== undefined) {
      if (typeof copy.file !== "string" || copy.file === "") throw new Error(`${copy.source} has no clone file.`);
      const resolved = path.resolve(directory, copy.file);
      const header = snapshotOf(resolved);
      const tuple = JSON.stringify([header.workspaceId, header.historyId, header.epoch]);
      if (!header.historyId || !header.epoch || (identity !== undefined && identity !== tuple))
        throw new Error("Recovery copies must share a verified workspace, history and epoch.");
      identity = tuple;
      snapshotSeq = header.seq;
      const claimed = [...admin, ...Object.values(scopes).flat()];
      if (claimed.some((seq) => seq > snapshotSeq!)) {
        throw new Error(`${copy.source} claims a sequence past its clone header (${snapshotSeq}).`);
      }
    }
    return {
      source: copy.source,
      scopes,
      admin,
      ...(commandsOf(copy.commands, copy.source) ? { commands: commandsOf(copy.commands, copy.source) } : {}),
      ...(snapshotSeq === undefined ? {} : { snapshotSeq }),
    };
  });
  return {
    requiredScopes,
    trustedHead: parsed.trustedHead === undefined ? null : parsed.trustedHead as number | null,
    copies,
  };
}

export function reportRecoveryFile(file: string): RecoveryReport {
  return assessRecovery(loadRecoveryManifest(file));
}

async function main(args: string[]): Promise<void> {
  const [command, file] = args;
  if (file && ((command === "retire" && args.length === 2) || (command === "promote" && args.length === 3))) {
    const connection = neo4jConnectionFromEnv();
    if (!connection) throw new Error("M3E_NEO4J_BOLT is required.");
    const result = command === "retire" ? await retireRemote(connection, file) : await promoteRemote(connection, file, args[2]!);
    process.stdout.write(JSON.stringify(result) + "\n");
    return;
  }
  if (command !== "report" || !file || args.length !== 2) {
    throw new Error("Usage: remote_recovery_cli.js report <manifest.json> | retire <old> | promote <old> <new>");
  }
  process.stdout.write(`${JSON.stringify(reportRecoveryFile(file))}\n`);
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

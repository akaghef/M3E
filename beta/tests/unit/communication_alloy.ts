// Use the existing Alloy runner, receipt checks and XML reader in tree_edits_alloy.test.ts.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { Assessment, type Member } from "../../src/node/sync/cohort";
import { assessRecovery } from "../../src/node/sync/recovery";

type Fields = (name: string) => string[][];
type Cases = [checks: string[], examples: string[], negativeControls: string[]];
const cases: Record<string, Cases> = {
  communication_address: [
    ["SameAddressUnique", "RoleMustMatch", "NoDoubleOwner", "OldGenerationFenced", "UniqueRequest",
      "NoReplyToSuccessor", "OnlyGroupNotices", "NoInferredRole", "NoGuessedSession"],
    ["twoRealms", "sameNameHandover", "resumeReply", "sharedRole", "unboundDelivery", "explicitRole",
      "roleMismatch", "groupNotification", "provenanceWins"],
    ["TeamNameIsAddress", "LatestIsEvidence", "AddressImpliesRole"],
  ],
  communication_people: [
    ["MissingModelIsUnknown", "NoStaleTarget", "NoReaderEdit"],
    ["sameName", "sharedHost", "knownDeployment"],
    ["NameIsIdentity"],
  ],
  communication_routes: [
    ["LocalTransportStaysLocal", "FeedbackNeedsArrival"],
    ["duplex", "fanout"],
    ["ContactMeansRead"],
  ],
  communication_mail: [
    ["NoDuplicateStore", "RestrictedCannotLaunch"],
    ["partialRecipients", "lostThenConfirmed"],
    ["PostTimeoutMeansNoDelivery", "ResponseMeansRead"],
  ],
  communication_team: [
    ["NoGapCredit", "OneMessageOnePosition"],
    ["manifestMatrix", "sparseRead", "localDaemon", "retainedAfterDeletion"],
    ["StoredMeansNotified", "CliCanAlwaysMonitor"],
  ],
  communication_observation: [
    ["ProvenOnce", "NoResurrection"],
    ["laggingScreen", "lateVersion", "safeWinner"],
    ["WinnerAloneSuffices", "DisplayImpliesAcceptance"],
  ],
  communication_sync: [
    ["ReaderCannotCommit", "ExpiredCannotCommit", "OtherContentCannotRecover", "ReadOnlyLookup", "NoWrongHistory", "EveryRequiredRange"],
    ["mismatchedLookup", "frozenTail", "confirmedNoChange", "reachedButUnsent", "partialCoverage", "sameNameReenrolled", "scopedRead"],
    ["SelectionMeansStarted", "HighestReportSuffices"],
  ],
  communication_recovery: [
    ["NoOldWriter", "FullPrefix", "UnknownMailNotResent"],
    ["partitionCut", "joinedCopies", "lostAndLookedUp"],
    ["StoppedMeansRetired", "SnapshotIsProof"],
  ],
  communication: [
    ["NoInvisibleSuccess", "CannotIgnoreOneUnseen", "FeedCannotWrite", "NoBlindReplay"],
    ["localToRemote", "allCriteria", "twoDisplays", "joined", "threeReports", "feedOnly", "racingDecisions"],
    ["SuccessIsTransitive"],
  ],
};

// Keep the original inventory independent of the model and of the navigable index.
const inventory = `
model model_version provider device os environment agent_kind
runtime client terminal shell execution_unit display_unit account
role work_context actor_key actor_name session_reference incarnation parent_actor
focus participation registration authority capabilities lifecycle observation
participant_pair endpoint_kind endpoint_role cardinality direction interaction placement
topology system component interface transport network_path address
authentication access_policy protocol_version relation payload_kind payload correlation
time ordering unit mail_address peer_access mail_route mail_deduplication
mail_delivery recipient_progress display_target sticker_identity agent_driver terminal_driver storage_driver
delivery_mode notification_path team_identity team_storage message_identity team_progress retention
replica_role sync_identity data_scope sync_operation map_operation molecule command
local_data storage outbox push_result lookup_result remote_state assessment
device_report coverage unknown_reason source_format source_state provenance notice
effect resolution delivery acceptance termination verification application
once external_command fault concurrency retry reconnection integrity
failover write_authority recovery_evidence recovery_result completion
`.trim().split(/\s+/);

function traceInventory(models: string) {
  const source = new Map(Object.keys(cases).map(name => [name + ".als",
    readFileSync(join(models, name + ".als"), "utf8").replace(/\/\/[^\n]*/g, "")]));
  const index = readFileSync(join(models, "communication.md"), "utf8");
  const links = [...index.matchAll(/^\| `([a-z_]+)` \| \[`(\w+)`\]\((communication\w*\.als)#L(\d+)\)/gm)];
  expect(new Set(inventory).size).toBe(110);
  expect(links.map(row => row[1])).toEqual(inventory);
  const joined = [...source.values()].join("\n");
  for (const [, key, field, file, line] of links) {
    expect(field).toBe(key === "once" ? "at_most_once" : key);
    const decl = source.get(file)!.split("\n")[Number(line) - 1];
    expect(decl, key).toMatch(new RegExp("\\b(" + field + "\\s*:|(?:pred|fun) " + field + "\\b)"));
    expect(joined.match(new RegExp("\\b" + field + "\\b", "g"))!.length, key).toBeGreaterThan(1);
  }
}

// Source: fujibee/agmsg 25ad5170 scripts/drivers/types/*/type.conf, delivery_modes.
// Daemon registration is an independent gate, not a manifest edit.
function checkModes(field: Fields) {
  const modes: Record<string, string> = {
    AppDriver: "Off", AG: "Monitor OnTurn Off", Addon: "Off", CC: "Monitor OnTurn Both Off",
    CX: "Monitor OnTurn Off", CP: "OnTurn Off", CU: "OnTurn Off", DV: "Off", ExternalTool: "Off",
    GM: "OnTurn Off", GB: "OnTurn Monitor Agmsgd Off", HE: "Off", OC: "Monitor OnTurn Off",
  };
  const expected = Object.entries(modes).flatMap(([d, list]) => list.split(" ").map(m => d + "/" + m));
  expect(field("modes").map(([, driver, mode]) => driver + "/" + mode).sort()).toEqual(expected.sort());
}

// Replay all recoveries from each solution. Preserve holes, empty sets and missing trusted heads.
function checkRecovery(field: Fields, complete: boolean) {
  const values = (name: string, id: string) => field(name).filter(([k]) => k === id).map(([, value]) => value);
  const single = (name: string, id: string) => values(name, id).map(Number)[0] ?? null;
  let witnessed = false;
  for (const [id] of field("belongs")) {
    const requiredScopes = values("need", id);
    const trustedHead = single("trustedHead", id);
    const copies = values("recovery_evidence", id).map(source => ({
      source, admin: values("admin", source).map(Number),
      snapshotSeq: single("header", source) ?? undefined,
      scopes: Object.fromEntries(requiredScopes.map(scope => [scope,
        field("pieces").filter(([copy, range]) => copy === source && range === scope).map(row => Number(row[2]))])),
    }));
    const report = assessRecovery({ requiredScopes, trustedHead, copies });
    const point = single("point", id);
    expect(report.point).toBe(point);
    expect(report.complete).toBe(point === trustedHead ? point : null);
    witnessed ||= complete
      ? report.complete === 2 && copies.every(c => [0, 1, 2].some(seq => !c.admin.includes(seq)))
      : trustedHead !== null && copies.some(c => c.snapshotSeq === trustedHead) && report.complete === null;
  }
  expect(witnessed).toBe(true);
}

// The solution is a single assessment. Obtain real nonces from Beta, and replay only the reports
// present in the solution. All three initial registrations remain active during this run.
function checkAssessment(field: Fields) {
  const identity = { workspaceId: "w", historyId: "h", epoch: 1 };
  const value = (key: string, id: string) => Number(field(key).find(([k]) => k === id)![1]);
  const [[id, goal]] = field("goal");
  const members: Member[] = field("rosterAtStart").map(([, name]) => ({
    name, device: name, generation: 1, role: "editor", tokenHash: name,
    required: field("required").filter(([, g]) => g === name).map(([, , k]) => k),
  }));
  const roster = { ...identity, members };
  const a = new Assessment(identity, Number(goal), roster, 0);
  for (const [, reading] of field("device_report")) {
    const key = field("signedBy").find(([k]) => k === reading)![1];
    const member = members.find(m => m.name === key)!;
    const through = Object.fromEntries(field("through").filter(([k]) => k === reading)
      .map(([, scope, seq]) => [scope, Number(seq)]));
    a.record(member, {
      ...a.challenge(member, 0), confirmedSeq: value("confirmed", reading), through,
      unsent: value("unsent", reading), outcomeUnknown: value("uncertain", reading), conflicts: value("conflicts", reading),
    }, value("head", id), 0);
  }
  const view = a.view(roster, 0);
  expect(view.state).toBe("unknown");
  expect(view.devices.map(d => d.state).sort()).toEqual(["reached", "reached", "unknown"]);
  expect(view.devices.find(d => d.state === "unknown")).toMatchObject({ reason: "missing" });
}

// DC16 / DC17 and Agent Orrery are separate inputs. An inventory checked only
// against itself cannot detect a missing destination or a missing Role contract.
function traceRequirements(models: string) {
  const spec = readFileSync(join(models, "../agent-orrery-map/requirements.md"), "utf8");
  const index = readFileSync(join(models, "communication.md"), "utf8");
  const model = readFileSync(join(models, "communication_address.als"), "utf8");
  const blocks = spec.split(/^### Requirement /m).slice(1);
  const required = blocks.filter(block => /^(2|6|14):/.test(block));
  expect(required).toHaveLength(3);
  const entries = required.flatMap(block => Array.from(block.matchAll(/^(\d+)\. /gm),
    match => block.split(":")[0] + "." + match[1]));
  const traced = [...index.matchAll(/^\| AC(\d+\.\d+) \| (検査|部分|範囲外) \| (.+?) \|/gm)];
  expect(traced.map(row => row[1])).toEqual(entries);
  const commands = new Set(cases.communication_address.flat());
  for (const [, criterion, status, evidence] of traced) {
    if (status === "範囲外") continue;
    expect(commands.has(evidence), criterion).toBe(true);
  }
  const tuple = required[1].match(/\x60\((\w+, \w+, \w+)\)\x60/)![1].split(", ");
  const destination = model.match(/sig Destination\s*\{([^}]+)\}/)![1];
  expect([...destination.matchAll(/(\w+)\s*:\s*one /g)].map(m => m[1])).toEqual(tuple);
  expect(required[0]).toContain("callable-ref");
  expect(model).toMatch(/sig Role\s*\{[^}]*callableRef:\s*one CallableRef/);
}

function checkRouting(example: (scenario: string) => Fields) {
  const realms = example("twoRealms");
  const boxes = realms("box").map(([, box]) => box);
  expect(new Set(boxes).size).toBe(2);
  for (const key of ["realm", "team", "agent"]) {
    const values = realms(key).filter(([box]) => boxes.includes(box)).map(([, value]) => value);
    expect(values).toHaveLength(2);
    expect(new Set(values).size, key).toBe(key === "realm" ? 2 : 1);
  }
  const roles = example("sharedRole");
  expect(new Set(roles("performer").map(([, performer]) => performer)).size).toBe(2);
  expect(new Set(roles("targetRole").map(([, target]) => target)).size).toBe(1);
  expect(roles("callableRef")).toHaveLength(1);
  const changed = example("sameNameHandover");
  expect(changed("successor")).toHaveLength(1);
  expect(new Set(changed("conversation").map(([, value]) => value)).size).toBe(2);
}

export function communicationTests(models: string, properties: (model: string, ...cases: Cases) => void,
  example: (model: string, scenario: string) => Fields) {
  test("Alloy communication: account for Agent Orrery requirements independently", () => traceRequirements(models));
  test("Alloy communication: trace each input key to a used relation", () => traceInventory(models));
  for (const [model, checks] of Object.entries(cases)) {
    test("Alloy communication: " + model, () => {
      properties(model, ...checks);
      if (model === "communication_address") checkRouting(name => example(model, name));
      if (model === "communication_team") checkModes(example(model, "manifestMatrix"));
      if (model === "communication_recovery") {
        checkRecovery(example(model, "joinedCopies"), true);
        checkRecovery(example(model, "SnapshotIsProof"), false);
      }
      if (model === "communication") checkAssessment(example(model, "threeReports"));
    }, 180_000);
  }
}

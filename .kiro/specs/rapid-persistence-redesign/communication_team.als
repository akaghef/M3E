module communication_team
open communication_routes

// fujibee/agmsg 25ad5170. Driver manifest and daemon registration are different gates.
abstract sig Driver {}
one sig CC, CX, GM, AG, CP, OC, GB, CU, DV, HE, AppDriver, ExternalTool, Addon extends Driver {}
abstract sig Mode {}
one sig Monitor, OnTurn, Both, Off, Agmsgd extends Mode {}
abstract sig Notification {}
one sig TurnHook, Stream, DaemonNotice, Slack, Jev extends Notification {}
abstract sig Partitioning {}
one sig PerTeam, SharedFile extends Partitioning {}
abstract sig StorageDriver {}
one sig SQLite, JsonLines, SQLiteSync extends StorageDriver {}

fun handles: Driver -> Runtime {
  CC->ClaudeCode + CX->Codex + GM->GeminiCLI + AG->Antigravity + CP->Copilot +
  OC->OpenCode + GB->GrokBuild + CU->Cursor + DV->Devin + HE->Hermes
}
fun declared: Driver -> Mode {
  Driver->Off + (CC+CX+AG+OC+GB)->Monitor + CC->Both + GB->Agmsgd +
  (CC+CX+AG+OC+GB+GM+CP+CU)->OnTurn
}
// Expose the relation in the solution for comparison with upstream type.conf.
one sig Manifest { modes: Driver -> Mode }
fact ManifestModes { Manifest.modes=declared }
one sig PostgreSQL {}
sig Seat {
  member: one Actor, team_identity: one Team, agent_driver: one Driver,
  terminal_driver: lone Terminal, storage_driver: one StorageDriver,
  delivery_mode: one Mode, notification_path: set Notification,
  team_storage: one Partitioning, connectedTo: lone Endpoint
}
fact DriverContract {
  all s: Seat | let a=s.member, x=a.execution_unit, d=s.agent_driver, m=s.delivery_mode | {
    a.work_context.team = s.team_identity
    s.terminal_driver=x.process.terminal
    some d.handles implies (x.runtime=d.handles and some s.terminal_driver)
    some d.handles implies x.client in Desktop+CLI
    d=AppDriver implies x.client in Desktop+Browser+MobileApp
    s.terminal_driver=CodexApp implies d in CX+Addon
    s.terminal_driver=ClaudeDesktop implies d in CC+Addon
    d->m in Manifest.modes or (m=Agmsgd and d in CC+CX)
    d=ExternalTool implies one s.notification_path and s.notification_path in Slack+Jev
    d!=ExternalTool implies {
      TurnHook in s.notification_path iff m in OnTurn+Both
      Stream in s.notification_path iff m in Monitor+Both
      DaemonNotice in s.notification_path iff m=Agmsgd
      no (s.notification_path & (Slack+Jev))
    }
    some s.connectedTo implies s.connectedTo.component=SyncServer
  }
}
// The server order is a dense prefix starting at 1 in the inspected window.
// A tombstone still occupies its ordinal and retains a content witness.
sig TeamRow {
  team: one Team, server: one Endpoint, message_identity: one MessageKey,
  author: one Seat, content: one Payload, ordinal: one Int
}
sig Ledger {
  server: one Endpoint, team: one Team, backend: one PostgreSQL, retention: set TeamRow,
  tombstones: set TeamRow
}
fun rows[l: Ledger]: set TeamRow { { r: TeamRow | r.team=l.team and r.server=l.server } }
sig CursorState {
  seat: one Seat, ledger: one Ledger, fetched: set TeamRow, acknowledged: set TeamRow,
  through: one Int, readThrough: one Int, extraRead: set TeamRow
}
fun team_progress[c: CursorState]: set TeamRow {
  { r: c.fetched | r.ordinal <= c.readThrough } + c.extraRead
}
pred needsResync[c: CursorState] {
  some r: rows[c.ledger] - c.ledger.retention | r.ordinal > c.through
}
fact TeamOrder {
  all r: TeamRow | {
    r.team=r.author.team_identity and r.server=r.author.connectedTo
    r.ordinal>0 and r.content.payload_kind in Message+Answer
    some l: Ledger | r in rows[l]
    r.ordinal>1 implies some p: TeamRow | p.server=r.server and p.team=r.team and p.ordinal=r.ordinal.minus[1]
  }
  all disj p,q: TeamRow | p.team=q.team and p.server=q.server implies
    (p.ordinal!=q.ordinal and p.message_identity!=q.message_identity)
  all disj a,b: Ledger | a.server!=b.server or a.team!=b.team
  all l: Ledger | {
    l.backend=PostgreSQL
    l.server.component=SyncServer
    l.tombstones in l.retention and l.retention in rows[l]
    all r: l.retention, s: rows[l] | s.ordinal>r.ordinal implies s in l.retention
  }
  all c: CursorState | {
    c.seat.team_identity=c.ledger.team and c.seat.connectedTo=c.ledger.server
    c.through>=0 and c.readThrough>=0 and c.readThrough<=c.through
    c.fetched in rows[c.ledger]
    c.acknowledged in { r: rows[c.ledger] | r.author=c.seat }
    c.through>0 implies some r: c.fetched | r.ordinal=c.through
    all r: rows[c.ledger] | r.ordinal<=c.through implies r in c.fetched
    c.extraRead in c.fetched - c.ledger.tombstones
    all r: c.extraRead | r.ordinal>c.readThrough
  }
}
sig TeamTransfer {
  delivery: one Delivery, writer, listener: one Seat,
  acceptedRow: lone TeamRow, notified: set Notification
}
fact TeamTransfers {
  all x: TeamTransfer | let d=x.delivery, a=x.writer, b=x.listener | {
    d.flow.system=Agmsg
    d.sender=a.member and d.receiver=b.member and a.team_identity=b.team_identity
    d.payload.payload_kind in Message+Answer
    x.notified in b.notification_path
    some x.notified and d.route=ViaServer implies some x.acceptedRow
    some x.notified implies some d.time.arrived and accepts[d]
    d.unit in Single+Batch
    some d.time.readAt implies some d.time.imported
    some d.time.imported implies accepts[d]
    d.route=Shared implies {
      a.team_storage=b.team_storage and a.storage_driver=b.storage_driver
      machine[d.sender]=machine[d.receiver]
      d.channel.src.runs.host=machine[a.member]
      d.channel.transport=LocalFile and no x.acceptedRow
    }
    d.route=ViaServer implies {
      some a.connectedTo and a.connectedTo=b.connectedTo
      a.connectedTo in d.channel.dst + d.channel.src + endpoints[d,Relay]
      d.channel.transport in HTTP+HTTPS
      some x.acceptedRow iff some d.time.committedAt
      some d.time.imported implies some x.acceptedRow and d.time.committedAt<=d.time.imported and
        (some c: CursorState | c.seat=b and x.acceptedRow in c.fetched and
          (some d.time.readAt implies x.acceptedRow in team_progress[c]))
      some x.acceptedRow implies {
        x.acceptedRow.author=a and x.acceptedRow.message_identity=d.correlation.message
        x.acceptedRow.content=d.payload and accepts[d]
      }
    }
  }
}
assert NoGapCredit {
  all c: CursorState, r: rows[c.ledger] | r.ordinal<=c.readThrough implies r in team_progress[c]
}
assert OneMessageOnePosition {
  all a,b: TeamTransfer | some a.acceptedRow and some b.acceptedRow and
    a.writer=b.writer and a.delivery.correlation.message=b.delivery.correlation.message implies
      a.acceptedRow=b.acceptedRow and a.delivery.payload=b.delivery.payload
}
assert StoredMeansNotified { all x: TeamTransfer | some x.acceptedRow implies some x.notified }
assert CliCanAlwaysMonitor { all s: Seat | some s.agent_driver.handles implies s.agent_driver->Monitor in declared }
manifestMatrix: run { some Manifest.modes } for 1 but 4 Int expect 1
sparseRead: run {
  some c: CursorState | c.through=2 and c.readThrough=0 and c.extraRead.ordinal=2
} for 2 but 4 Int expect 1
localDaemon: run {
  some x: TeamTransfer | x.delivery.flow.topology=Shared and DaemonNotice in x.notified and
   x.listener.agent_driver=CX and x.writer.agent_driver=CC
} for 2 but 4 Int expect 1
retainedAfterDeletion: run {
  some c: CursorState | needsResync[c] and some c.ledger.tombstones and c.through=0
} for 2 but 4 Int expect 1
check NoGapCredit for 2 but 4 Int expect 0
check OneMessageOnePosition for 2 but 4 Int expect 0
check StoredMeansNotified for 2 but 4 Int expect 1
check CliCanAlwaysMonitor for 2 but 4 Int expect 1

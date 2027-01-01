module communication
open communication_observation
open communication_team
open communication_recovery

// Product composition. A logical exchange may use multiple physical hops.
// Specialize every represented delivery; a feed never creates a map edit.
sig FeedItem { transmission: one Delivery, report: one ScreenReport }
sig LocalAccess { localPath: one Delivery, localStore: one Replica, staged: lone Pending }
fact LocalOperations {
  all l: LocalAccess | let d=l.localPath, c=d.channel | {
    d.flow.system=M3E and d.route=Shared and l.localStore.replica_role=EditingLocal
    c.src.component in Viewer+MCPClient+MCPServer+Local
    c.dst=l.localStore.site and c.dst.component=Local
    c.src.runs.host=machine[d.sender]
    c.interface in GUI+MCP+DbAPI+CommandLine
    c.src.component=MCPClient implies c.interface=MCP
    d.payload.payload_kind in CommandData+Snapshot+Delta+Blob
    d.unit in Single+Batch+Incremental+Whole
    some l.staged iff d.payload.payload_kind=CommandData and some d.time.committedAt
    some l.staged implies {
      l.staged.home=l.localStore and l.staged.item.operator=d.sender
      l.staged.item.createdOn=c.src.runs.host
      some l.staged.selectionAt implies d.time.committedAt<=l.staged.selectionAt
      some d.sender.registration implies permitted[d.sender,Edit,admissionTime[d]]
    }
    some d.time.committedAt implies some l.staged
  }
}
fact Binding {
  all d: Delivery | {
    one (d.~attempt + d.~delivery + d.~path + d.~transmission + d.~localPath)
    d.route=Feed iff some d.~transmission
    d.flow.system=Agmsg iff some d.~delivery
    d.flow.system=M3E and d.route=ViaServer iff some d.~path
    d.flow.system=M3E and d.route=Shared iff some d.~localPath
  }
  all i: FeedItem | let d=i.transmission, r=i.report | {
    d.flow.system in OT+M3E
    d.channel.dst.component=Viewer and d.channel.dst.screen=r.display
    d.receiver=r.who and d.time.observed=r.provenance.observedAt
    some d.time.arrived and accepts[d]
    r.application=Shown implies some d.time.painted and d.time.painted<=r.provenance.observedAt
    d.channel.src.runs.host=r.provenance.via.host
    d.payload.payload_kind in ObservationEvent+Report+Snapshot
    no d.time.committedAt
  }
  all x: TeamTransfer | {
    x.delivery.channel.src.component in SyncClient+SyncServer
    x.delivery.channel.dst.component in SyncClient+SyncServer
    x.delivery.route=ViaServer implies
      (x.writer.storage_driver=SQLiteSync and x.listener.storage_driver=SQLiteSync)
  }
  all x: Transfer | {
    x.sync_operation=Push and some x.path.time.sent implies
      (some p: Pending | p.home=x.replica and p.item=x.command and
        some p.startAt and p.startAt<=x.path.time.sent)
    some x.path.time.committedAt and ReplyLost in x.path.fault implies
      (some p: Pending | p.home=x.replica and p.item=x.command and
        (p.outbox=Uncertain or (some p.proof and p.resultAt>=x.path.time.committedAt)))
  }
  all p: Retry | p.firstAttempt.flow.system=OT and p.retry=QueryOnly implies
    (p.followup.payload.payload_kind=Request and p.firstAttempt.deliveryKey!=p.followup.deliveryKey)
}

abstract sig Race {}
one sig EditEdit, EditDelete, UndoInterference, ReplyReply, ReplyDismiss, OldAndNew extends Race {}
// Concurrent intentions, not simultaneous durable commits. A snapshot may
// contain two proposals that share the same base or compete for one version.
fun concurrency: set Race {
  { r: Race |
    (some disj a,b: EditCommand | a.target=b.target and a.base=b.base and
      a.lineage=b.lineage and a.operator!=b.operator and
        ((r=EditEdit and no a.undoOf+b.undoOf and
           DeleteMap not in a.map_operation+b.map_operation and Delete not in a.molecule+b.molecule) or
         (r=EditDelete and (a.map_operation=DeleteMap or a.molecule=Delete) and
           b.map_operation!=DeleteMap and b.molecule!=Delete) or
         (r=UndoInterference and some a.undoOf))) or
    (some disj a,b: Action | a.subject=b.subject and a.by!=b.by and a.effect=Respond and
        ((r=ReplyReply and b.effect=Respond) or (r=ReplyDismiss and b.effect=Dismiss))) or
    (r=OldAndNew and (some h: Handover | h.oldServer+h.newServer in h.live))
  }
}

abstract sig Criterion {}
one sig ReceiptConfirmed, MembersRead, ResultVerified, Saved, Drawn, AllReached extends Criterion {}
// Per-viewer observations may lag and may differ on the same device.
sig ViewTarget {
  editor: one Grant, view: one Display, map: one MapObject, report: lone Reading
}
sig Goal {
  needMail: set Envelope, needReads: CursorState -> set TeamRow,
  needAction: set Action, assessmentGoal: lone Assessment,
  views: set ViewTarget, criteria: some Criterion
}
fact ExplicitTargets {
  all g: Goal | {
    some g.needMail iff ReceiptConfirmed in g.criteria
    some g.needReads iff MembersRead in g.criteria
    some g.needAction iff ResultVerified in g.criteria
    some g.assessmentGoal iff some (g.criteria & (Saved+Drawn+AllReached))
    some g.views iff Drawn in g.criteria
    g.views.map.workspace in g.assessmentGoal.history.workspace
    all v: g.views | {
      v.editor in targets[g.assessmentGoal]
      v.editor.registered=v.view.session.process.host
      some v.report implies {
        v.report.signedBy=v.editor and v.report.assessment=g.assessmentGoal
        v.report.viewer=v.map and v.report.about=g.assessmentGoal.history
        v.report.confirmed<=g.assessmentGoal.head
      }
    }
    all c: CursorState | c.(g.needReads) in rows[c.ledger]
  }
}
fun completion[g: Goal]: set Criterion {
  let a=g.assessmentGoal |
    { k: g.criteria |
      (k=ReceiptConfirmed and g.needMail.mail_delivery=Confirmed) or
      (k=MembersRead and (all c: CursorState | c.(g.needReads) in team_progress[c])) or
      (k=ResultVerified and g.needAction.external_command=Checked) or
      (k=AllReached and coverage[a]=Reached) or
      (k=Saved and some targets[a] and (all t: targets[a] |
        no unknown_reason[a,t] and evidenceFor[a,t].confirmed>=a.goal)) or
      (k=Drawn and some g.views and (all v: g.views |
        no unknown_reason[a,v.editor] and some v.report and v.report.freshUntil>=a.now and
        some v.report.drawn and v.report.drawn>=a.goal and
        v.report.drawn<=evidenceFor[a,v.editor].confirmed))
    }
}
pred finished[g: Goal] { completion[g]=g.criteria }

// One concrete joined query. Task and actors cross products; an OT delivery
// key, an agmsg ordinal and an M3E sequence number are deliberately unrelated.
pred threeSystems {
  some disj a,b,c: Actor, m: Envelope, q: TeamTransfer, x: Transfer, g: Goal | {
    machine[a].device=Mac and machine[b].device=Mini and machine[c].device=Win
    machine[a].os=MacOS and machine[b].os=MacOS and machine[c].os=Windows
    (a+b+c).execution_unit.process.environment=Native
    (a+b+c).execution_unit.client=CLI
    (a+b+c).execution_unit.process.terminal=Plain
    (a+b+c).observation=Observed and (a+b+c).lifecycle=RunningTool
    a.execution_unit.runtime=Codex and a.execution_unit.model=GPT
    b.execution_unit.runtime=ClaudeCode and b.execution_unit.model=Claude
    c.execution_unit.runtime=GrokBuild and c.execution_unit.model=Grok
    a.execution_unit.provider=OpenAI and b.execution_unit.provider=Anthropic and c.execution_unit.provider=XAI
    one (a+b+c).work_context.task
    some a.work_context.task and a.work_context.task=b.work_context.task and b.work_context.task=c.work_context.task
    m.attempt.sender=a and m.attempt.receiver=b and m.attempt.relation=Assignment
    m.attempt.payload.payload_kind=Request and m.mail_delivery=Confirmed
    m.attempt.channel.network_path=Tailscale
    HasRead in recipient_progress[m]
    q.writer.member=b and q.listener.member=c and q.delivery.relation=Handoff
    q.writer.agent_driver=CC and q.listener.agent_driver=GB
    q.delivery.channel.src.runs.host=machine[b] and q.delivery.channel.dst.runs.host=machine[c]
    q.delivery.channel.network_path=LAN and some q.acceptedRow and some q.notified
    m.attempt.time.readAt<q.delivery.time.created
    q.delivery.time.committedAt<x.path.time.created
    no (m.attempt+q.delivery+x.path).fault
    x.path.sender=c and x.path.receiver=a and x.path.channel.network_path=Tunnel
    x.server.site.runs.host=machine[a] and x.command.operator=c and x.command.createdOn=machine[c]
    x.path.unit=Single and x.path.payload.payload_kind=CommandData
    x.push_result=Committed and x.command.molecule=Reparent
    g.criteria=ReceiptConfirmed+MembersRead+Saved+AllReached+Drawn
    g.needMail=m and g.needReads.TeamRow.seat=q.listener and CursorState.(g.needReads)=q.acceptedRow
    g.assessmentGoal.history=x.server.sync_identity and g.assessmentGoal.goal=matches[x].position
    g.views.map=x.command.target.within and g.views.editor=c.registration
    g.views.view.session=c.execution_unit and c.registration in targets[g.assessmentGoal]
    g.assessmentGoal.head=x.server.saved
    g.needReads.TeamRow.fetched=q.acceptedRow and some q.delivery.time.imported
    g.needReads.TeamRow.through=q.acceptedRow.ordinal
    q.delivery.time.imported<x.path.time.created
    ReceiptConfirmed+Saved+AllReached in completion[g]
    Drawn not in completion[g] and MembersRead not in completion[g]
  }
}
localToRemote: run {
  some l: LocalAccess, x: Transfer | l.staged.item=x.command and l.localStore=x.replica and
    l.localPath.channel.interface=MCP and x.push_result=Committed and
    l.localPath.time.committedAt<x.path.time.sent and l.staged.proof in matches[x] and
    some l.staged.proof and l.staged.resultAt>=x.path.time.responded
} for 2 but 4 Int, 3 Endpoint expect 1
assert NoInvisibleSuccess {
  all g: Goal | Drawn in completion[g] implies (all v: g.views | some v.report.drawn)
}
allCriteria: run {
  some g: Goal | g.criteria=Criterion and finished[g] and g.assessmentGoal.goal>0
} for 1 but 4 Int, 2 Endpoint, 2 Payload expect 1
twoDisplays: run {
  some g: Goal | #g.views=2 and #g.views.view=2 and one g.views.editor and
    Saved+AllReached in completion[g] and Drawn in g.criteria and Drawn not in completion[g] and
    (some v: g.views | v.report.drawn>=g.assessmentGoal.goal) and
    (some v: g.views | no v.report)
} for 1 but 4 Int, 2 Display, 2 ViewTarget expect 1
check NoInvisibleSuccess for 2 but 4 Int expect 0
assert SuccessIsTransitive {
  all g: Goal | ReceiptConfirmed in completion[g] implies finished[g]
}
assert CannotIgnoreOneUnseen {
  all g: Goal | AllReached in completion[g] implies
    (all t: targets[g.assessmentGoal] | one evidenceFor[g.assessmentGoal,t])
}
assert FeedCannotWrite { no i: FeedItem | some i.transmission.~path }
assert NoBlindReplay {
  all p: Retry | p.firstAttempt.flow.system=M3E and p.retry=QueryOnly implies
    no p.followup.time.committedAt
}
joined: run threeSystems for 1 but 4 Int, exactly 3 Actor, exactly 3 Host, 3 Process,
  3 Session, 3 Identity, 7 Endpoint, 3 Delivery, 3 Flow, 3 Channel, 3 Payload,
  3 Timing, 3 Address, 3 Correlation, 3 MessageKey, 3 Grant, 3 External, exactly 2 Replica, exactly 2 Seat expect 1
threeReports: run {
  some a: Assessment | #targets[a]=3 and #reached[a]=2 and coverage[a]=Unknown and
    a.active=targets[a] and a.goal>0 and #a.device_report=2 and no a.device_report.previous and
    (some g: targets[a] | unknown_reason[a,g]=NoReport)
} for 1 but 4 Int, 3 Host, 3 Grant, 3 Reading expect 1
feedOnly: run {
  some i: FeedItem | visible[i.report] and i.transmission.channel.transport=SSE
} for 2 but 4 Int expect 1
racingDecisions: run {
  ReplyDismiss in concurrency and some v: RequestVersion | at_most_once[v] and some v.winner.executed
} for 2 but 4 Int expect 1
check SuccessIsTransitive for 2 but 4 Int expect 1
check CannotIgnoreOneUnseen for 2 but 4 Int expect 0
check FeedCannotWrite for 2 but 4 Int expect 0
check NoBlindReplay for 2 but 4 Int expect 0

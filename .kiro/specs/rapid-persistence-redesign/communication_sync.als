module communication_sync
open communication_routes
open operation_molecules as mol

abstract sig ReplicaRole {}
one sig EditingLocal, Authoritative, Projection extends ReplicaRole {}
abstract sig ScopeKind {}
one sig WholeWorkspace, WholeMap, Subtree, OneNode, Edge, Attribute, Binary extends ScopeKind {}
abstract sig SyncOp {}
one sig Clone, Push, Pull, Lookup, Reconcile, Reclone, ReadScopes, Assess, ReportDevice, ReportDisplay extends SyncOp {}
abstract sig MapOp {}
one sig NewMap, DeleteMap, RenameMap, Columns extends MapOp {}
abstract sig LocalPart {}
one sig ConfirmedData, Working, OutboxData, Conflicts extends LocalPart {}
abstract sig Storage {}
one sig Neo4j, Journal, Checkpoint, Receipts, BlobStore extends Storage {}
abstract sig OutboxState {}
one sig Queued, Frozen, Started, Uncertain, Waiting, Recorded, Cleared extends OutboxState {}
abstract sig Status {}
one sig Committed, NoChange, AlreadyKnown, Conflict, Denied, UnknownResult extends Status {}
abstract sig Connectivity {}
one sig Online, Offline, AccessDenied extends Connectivity {}
abstract sig Coverage {}
one sig Empty, Unknown, Behind, Reached extends Coverage {}
abstract sig Reason {}
one sig InvalidGrant, NoReport, TooOld, Regressed extends Reason {}

sig Lineage { workspace: one Workspace, history: one History, epoch: one Epoch }
sig Replica {
  replica_role: one ReplicaRole, site: one Endpoint, sync_identity: one Lineage,
  local_data: set LocalPart, storage: set Storage, saved: one Int
}
sig Target {
  data_scope: one ScopeKind, workspace: one Workspace,
  within: lone MapObject, subtree: lone Range, node: lone Node
}
sig CommandKey {}
sig EditCommand {
  key: one CommandKey, lineage: one Lineage, issuer: one Principal,
  operator: one Actor, createdOn: one Host, base: one Int,
  target: one Target, map_operation: lone MapOp, molecule: lone mol/Molecule,
  prior, intended: one Text, depends: set EditCommand, undoOf: lone EditCommand
}
sig Transfer {
  path: one Delivery, replica, server: one Replica,
  remote_state: one Connectivity, sync_operation: one SyncOp, ranges: set Range,
  command: lone EditCommand, push_result: lone Status, lookup_result: lone Status
}
sig Record {
  origin: one EditCommand, remote: one Replica, outcome: one Status, position: lone Int
}
sig Pending {
  home: one Replica, item: one EditCommand, outbox: one OutboxState,
  selectionAt, startAt, resultAt: lone Int, proof: lone Record
}
pred sameCommand[c,b: EditCommand] {
  c.lineage=b.lineage and c.key=b.key and c.issuer=b.issuer and
  c.operator=b.operator and c.createdOn=b.createdOn and c.base=b.base and
  c.target=b.target and c.map_operation=b.map_operation and c.molecule=b.molecule and
  c.prior=b.prior and c.intended=b.intended and c.depends=b.depends and c.undoOf=b.undoOf
}
fun matches[x: Transfer]: set Record {
  { r: Record | r.remote=x.server and some x.command and sameCommand[r.origin,x.command] }
}
pred authorized[x: Transfer] {
  let d=x.path, a=d.sender, g=a.registration, t=admissionTime[d] | {
    x.remote_state=Online and accepts[d]
    some g and g in usable[t] and g.participation!=MailOnly
    x.replica.sync_identity=x.server.sync_identity
    some g.allowed iff x.sync_operation=ReadScopes
    x.sync_operation=ReadScopes implies (x.ranges=g.allowed and x.replica.replica_role=Projection)
    x.sync_operation not in ReadScopes+Clone+Pull implies
      (g.participation=Editor and permitted[a,Edit,t] and x.replica.replica_role=EditingLocal)
    x.sync_operation in ReadScopes+Clone+Pull implies permitted[a,Read,t]
    some x.command implies x.command.lineage=x.server.sync_identity
  }
}
fact Replication {
  all disj x,y: Lineage | x.workspace!=y.workspace or x.history!=y.history or x.epoch!=y.epoch
  all r: Replica | {
    r.saved>=0
    r.replica_role=Authoritative iff r.site.component=Remote
    r.replica_role=EditingLocal implies r.site.component=Local and r.local_data=LocalPart
    r.replica_role!=EditingLocal implies no r.local_data
    r.replica_role!=Projection implies Neo4j+Journal+Receipts in r.storage
    r.replica_role=Projection implies no (r.storage & (Journal+Receipts))
  }
  all t: Target | {
    some t.within iff t.data_scope!=WholeWorkspace
    some t.within implies t.within.workspace=t.workspace
    some t.subtree iff t.data_scope=Subtree
    some t.subtree implies t.subtree.root.map=t.within
    some t.node iff t.data_scope in OneNode+Attribute
    some t.node implies t.node.map=t.within
  }
  all c: EditCommand | {
    c.target.workspace=c.lineage.workspace and c.base>=0
    one (c.map_operation+c.molecule)
    some c.map_operation implies c.target.data_scope=WholeMap
    some c.molecule implies {
      some c.molecule.(mol/expansion) and some c.target.within
      c.target.data_scope!=Binary
      c.target.data_scope=Attribute implies c.molecule=mol/SetField
      c.target.data_scope=Edge implies c.molecule in mol/SetField+mol/Link+mol/Unlink+mol/Relink
      c.molecule in mol/Link+mol/Unlink+mol/Relink implies c.target.data_scope in Edge+WholeMap+Subtree
    }
    c not in c.^(depends+undoOf)
    all b: c.depends+c.undoOf | b.lineage=c.lineage and b.key!=c.key
    some c.undoOf implies c.undoOf.operator=c.operator and c.undoOf.target=c.target and
      c.undoOf.issuer=c.issuer
  }
  all r: Record | {
    r.remote.replica_role=Authoritative
    r.origin.lineage=r.remote.sync_identity
    r.outcome in Committed+NoChange+Conflict+Denied
    some r.position iff r.outcome in Committed+NoChange
    some r.position implies r.origin.base<=r.position and r.position<=r.remote.saved
    r.outcome=Committed implies r.position>r.origin.base
  }
  all disj r,s: Record | {
    r.remote=s.remote implies r.origin.key!=s.origin.key
    r.remote=s.remote and r.outcome=Committed and s.outcome=Committed implies r.position!=s.position
  }
  all x: Transfer | let d=x.path, op=x.sync_operation | {
    d.flow.system=M3E and d.route=ViaServer
    op in Push+Lookup+Reconcile implies d.unit in Batch+Single
    op in Clone+Reclone implies d.unit=Whole
    op in ReportDevice+ReportDisplay+Assess implies d.unit=Single
    op=ReadScopes implies d.unit in Whole+Single
    op=Pull implies d.unit in Page+Incremental+Whole
    op in Clone+Reclone and some d.time.imported implies Checkpoint in x.server.storage
    d.payload.payload_kind=Blob implies BlobStore in x.server.storage
    x.server.replica_role=Authoritative and x.replica.replica_role!=Authoritative
    d.channel.src=x.replica.site and d.channel.dst=x.server.site
    d.channel.dst.endpoint_kind=Service and d.channel.src.endpoint_kind in App+Service
    machine[d.sender]=x.replica.site.runs.host
    d.channel.interface=WebAPI and d.channel.transport in HTTP+HTTPS
    DeviceToken in d.channel.authentication
    some x.command iff op in Push+Lookup+Reconcile
    some x.command implies {
      d.payload.payload_kind=CommandData
      endpoints[d,Creator].runs.host=x.command.createdOn
      endpoints[d,Issuer].onBehalf=x.command.operator
    }
    op in Clone+Reclone+ReadScopes implies d.payload.payload_kind=Snapshot
    op=Pull implies d.payload.payload_kind in Delta+Blob+Snapshot
    op in ReportDevice+ReportDisplay+Assess implies d.payload.payload_kind=Report
    some x.ranges iff op=ReadScopes
    some x.ranges implies x.ranges.root.map.workspace=x.server.sync_identity.workspace
    some d.time.imported implies op in Clone+Reclone+Pull+ReadScopes+Reconcile
    x.remote_state=Offline implies no d.time.arrived
    some d.time.committedAt and some d.time.responded implies d.time.committedAt<=d.time.responded
    some d.time.responded implies x.remote_state!=Offline
    some d.time.imported implies authorized[x] and Integrity in d.integrity
    some x.push_result iff (op=Push and some d.time.responded and authorized[x])
    some x.lookup_result iff (op in Lookup+Reconcile and some d.time.responded and authorized[x])
    some d.time.committedAt implies op=Push and authorized[x] and matches[x].outcome=Committed
    some x.lookup_result implies
      x.lookup_result=(some matches[x] => matches[x].outcome else UnknownResult)
    some x.push_result implies {
      some matches[x] implies x.push_result in matches[x].outcome+AlreadyKnown
      x.push_result in Committed+NoChange+AlreadyKnown+Conflict+Denied
      x.push_result=AlreadyKnown implies matches[x].outcome=Committed and no d.time.committedAt
      x.push_result=Committed iff some d.time.committedAt
      x.push_result in NoChange+Conflict implies matches[x].outcome=x.push_result
      no matches[x] implies x.push_result=Denied
    }
  }
}
fact OutboxProtocol {
  all p: Pending | {
    p.home.replica_role=EditingLocal and p.item.lineage=p.home.sync_identity
    some p.selectionAt implies p.selectionAt>=0
    some p.selectionAt iff p.outbox in Frozen+Started+Uncertain+Recorded+Cleared
    some p.startAt iff p.outbox in Started+Uncertain+Recorded+Cleared
    some p.resultAt iff p.outbox in Recorded+Cleared
    some p.proof iff some p.resultAt
    ordered[p.selectionAt,p.startAt] and ordered[p.startAt,p.resultAt]
    some p.proof implies sameCommand[p.item,p.proof.origin]
    p.outbox=Waiting implies some q: Pending | q.home=p.home and q.item in p.item.^depends and q.outbox=Uncertain
    some p.startAt implies no q: Pending | q.home=p.home and q.item in p.item.^depends and q.outbox=Uncertain
  }
  all disj p,q: Pending | p.home=q.home implies p.item.key!=q.item.key
}

// Required scope names are frozen per editor. Freshness is an input from a monotonic
// clock, not an assumption that all clocks agree. A report with the wrong binding
// is present on the wire but contributes no evidence.
sig Assessment {
  history: one Lineage, goal: one Int, head: one Int, now: one Int,
  rosterAtStart, active: set Grant, required: Grant -> set Range,
  device_report: set Reading
}
sig Reading {
  signedBy: one Grant, assessment: one Assessment, about: one Lineage,
  confirmed: one Int, through: Range -> lone Int, freshUntil: one Int,
  previous: lone Reading, unsent, uncertain, conflicts: one Int,
  viewer: lone MapObject, drawn: lone Int
}
fun targets[a: Assessment]: set Grant { a.rosterAtStart & participation.Editor }
fun evidenceFor[a: Assessment,g: Grant]: set Reading {
  { r: a.device_report | r.signedBy=g and r.assessment=a and r.about=a.history and
    r.through.Int=g.(a.required) and r.confirmed<=a.head }
}
fun unknown_reason[a: Assessment,g: Grant]: lone Reason {
  let rs=evidenceFor[a,g] |
    g not in (a.active & usable[a.now]) => InvalidGrant else
    not one rs => NoReport else
    rs.freshUntil<a.now => TooOld else
    ((some rs.previous and rs.previous.confirmed>rs.confirmed) or
      (some s: g.(a.required) | some s.(rs.previous.through) and s.(rs.previous.through)>s.(rs.through))) => Regressed else none
}
fun reached[a: Assessment]: set Grant {
  { g: targets[a] | no unknown_reason[a,g] and
    (all s: g.(a.required) | s.(evidenceFor[a,g].through)>=a.goal) }
}
fun coverage[a: Assessment]: one Coverage {
  no targets[a] => Empty else
    (some g: targets[a] | some unknown_reason[a,g]) => Unknown else
    reached[a]!=targets[a] => Behind else Reached
}
fact ReportBounds {
  all a: Assessment | {
    a.now>=0 and a.goal>=0 and a.goal<=a.head
    a.required.Range=targets[a]
    Grant.(a.required).root.map.workspace in a.history.workspace
    all disj g,h: targets[a] | g.registered!=h.registered
    all disj g,h: a.active | g.registered!=h.registered
  }
  all r: Reading | {
    r.confirmed>=0 and r.unsent>=0 and r.uncertain>=0 and r.uncertain<=r.unsent and r.conflicts>=0
    all k: Range.(r.through) | k>=0 and k<=r.confirmed
    some r.drawn iff some r.viewer
    some r.drawn implies r.drawn>=0 and r.drawn<=r.confirmed and r.viewer.workspace=r.about.workspace
    r not in r.^previous
    some r.previous implies (r.previous.signedBy=r.signedBy and r.previous.assessment=r.assessment)
  }
}
assert ReaderCannotCommit {
  no x: Transfer | x.path.sender.registration.participation=Reader and some x.path.time.committedAt
}
assert ExpiredCannotCommit {
  no x: Transfer | some x.path.time.committedAt and some x.path.sender.registration.expires and
    x.path.sender.registration.expires<=x.path.time.committedAt
}
assert OtherContentCannotRecover {
  all x: Transfer,r: Record | some x.lookup_result and x.server=r.remote and
    x.command.key=r.origin.key and x.command.intended!=r.origin.intended implies x.lookup_result=UnknownResult
}
mismatchedLookup: run {
  some x: Transfer,r: Record | x.lookup_result=UnknownResult and x.server=r.remote and
    x.command.key=r.origin.key and x.command.intended!=r.origin.intended
} for 2 but 4 Int expect 1
check ReaderCannotCommit for 2 but 4 Int expect 0
check ExpiredCannotCommit for 2 but 4 Int expect 0
check OtherContentCannotRecover for 2 but 4 Int expect 0
assert SelectionMeansStarted { all p: Pending | some p.selectionAt implies some p.startAt }
assert ReadOnlyLookup { no x: Transfer | x.sync_operation in Lookup+Reconcile and some x.path.time.committedAt }
assert NoWrongHistory {
  all x: Transfer | some (x.push_result+x.lookup_result+x.path.time.imported) implies
    x.replica.sync_identity=x.server.sync_identity
}
assert HighestReportSuffices {
  all a: Assessment | (some r: a.device_report | r.confirmed>=a.goal) implies coverage[a]=Reached
}
assert EveryRequiredRange {
  all a: Assessment | coverage[a]=Reached implies some targets[a] and
    (all g: targets[a] | g in a.active and
      (all s: g.(a.required) | some r: a.device_report |
        r.signedBy=g and r.assessment=a and r.about=a.history and s.(r.through)>=a.goal))
}
frozenTail: run {
  some disj p,q: Pending | p.home=q.home and p.outbox=Uncertain and q.outbox=Frozen
} for 2 but 4 Int expect 1
confirmedNoChange: run {
  some x: Transfer | x.lookup_result=NoChange and x.command.molecule=mol/Reparent
} for 2 but 4 Int expect 1
reachedButUnsent: run {
  some a: Assessment | coverage[a]=Reached and
    (some g: targets[a] | evidenceFor[a,g].unsent>0 and evidenceFor[a,g].drawn<a.goal)
} for 2 but 4 Int expect 1
partialCoverage: run {
  some a: Assessment, g: targets[a], disj i,j: g.(a.required) |
    coverage[a]=Behind and i.(evidenceFor[a,g].through)>=a.goal and j.(evidenceFor[a,g].through)<a.goal
} for 2 but 4 Int expect 1
sameNameReenrolled: run {
  some a: Assessment, g: targets[a], h: a.active |
    g.registered=h.registered and g.label=h.label and g.generation!=h.generation and
    some r: a.device_report | r.signedBy=h and r.confirmed>=a.goal and unknown_reason[a,g]=InvalidGrant
} for 2 but 4 Int expect 1
scopedRead: run {
  some x: Transfer | authorized[x] and x.sync_operation=ReadScopes and some x.path.time.imported
} for 2 but 4 Int expect 1
check SelectionMeansStarted for 2 but 4 Int expect 1
check ReadOnlyLookup for 2 but 4 Int expect 0
check NoWrongHistory for 2 but 4 Int expect 0
check HighestReportSuffices for 2 but 4 Int expect 1
check EveryRequiredRange for 2 but 4 Int expect 0

module communication_recovery
open communication_sync

abstract sig Cutover {}
one sig Planned, Partitioned extends Cutover {}
abstract sig Guard {}
one sig WriterLease, Retirement, Promotion, FencingToken extends Guard {}
abstract sig RecoveryAction {}
one sig Reauthenticate, RegisterAgain, CheckEpoch, FetchDelta, AskResult, PaintAgain extends RecoveryAction {}
abstract sig RetryKind {}
one sig BeforeSend, ManualRetry, QueryOnly extends RetryKind {}

sig Handover {
  oldServer, newServer: one Replica, failover: one Cutover, write_authority: set Guard,
  stopped, live: set Replica, tookOver: lone Replica
}
pred canPromote[c: Handover] {
  c.failover=Planned implies (c.oldServer in c.stopped and Retirement in c.write_authority)
  c.failover=Partitioned implies FencingToken in c.write_authority
  Promotion in c.write_authority
  c.oldServer.saved=c.newServer.saved
}
fun writers[c: Handover]: set Replica {
  let active = (some c.tookOver => c.newServer else
                (some (c.write_authority & (Retirement+FencingToken)) => none else c.oldServer)) |
    (WriterLease in c.write_authority => c.live & active else none)
}
fact CutoverPolicy {
  all c: Handover | {
    c.oldServer!=c.newServer
    (c.oldServer+c.newServer).replica_role=Authoritative
    c.oldServer.sync_identity.workspace=c.newServer.sync_identity.workspace
    c.oldServer.sync_identity.history=c.newServer.sync_identity.history
    c.oldServer.sync_identity.epoch!=c.newServer.sync_identity.epoch
    c.live+c.stopped in c.oldServer+c.newServer
    some c.tookOver implies c.tookOver=c.newServer and canPromote[c]
    // live is the current observation. stopped records a past stop, even after reboot.
    all x: Transfer | x.server in c.oldServer+c.newServer and some x.path.time.committedAt
      implies x.server in writers[c]
  }
}

sig Retry {
  firstAttempt, followup: one Delivery, retry: one RetryKind,
  timeout, deadline, number: one Int, reconnection: set RecoveryAction
}
fact RetryPolicy {
  all p: Retry | let a=p.firstAttempt, b=p.followup | {
    a!=b and a.flow.system=b.flow.system
    a.sender=b.sender and a.receiver=b.receiver
    p.number>0 and p.timeout>0 and p.deadline>=a.time.created
    b.time.created>a.time.created
    some a.time.sent implies b.time.created>=a.time.sent
    some a.time.sent and no a.time.responded and no (a.fault & (Cut+Crash)) implies
      b.time.created.minus[a.time.sent]>=p.timeout
    p.retry!=QueryOnly implies {
      b.time.created<=p.deadline
      b.correlation=a.correlation and b.payload=a.payload
      a.flow.system=OT implies b.deliveryKey=a.deliveryKey
    }
    p.retry=BeforeSend implies no a.time.sent
    p.retry=ManualRetry implies some a.time.sent and no a.time.responded
    a.flow.system=OT and p.retry!=QueryOnly implies p.retry=BeforeSend and p.number=1
    some (a.fault & (Crash+Cut+Partition)) implies Reauthenticate in p.reconnection
    PermissionLost in a.fault implies RegisterAgain in p.reconnection
    PaintAgain in p.reconnection implies FetchDelta in p.reconnection
    p.retry=QueryOnly iff AskResult in p.reconnection
    a.flow.system=M3E implies {
      CheckEpoch in p.reconnection
      one x: path.a, y: path.b | {
        some x.command and some y.command and sameCommand[x.command,y.command]
        x.sync_operation=Push
        y.sync_operation in Lookup+Reconcile iff p.retry=QueryOnly
        p.retry!=QueryOnly implies y.sync_operation=Push
      }
    }
  }
  no d: Delivery | d in d.^(~firstAttempt.followup)
}

// Each copy supplies exact sequence numbers, not just a maximum. Numbers are
// small ordinal positions. A missing zero means that even the baseline is missing.
sig Copy {
  fromReplica: one Replica, admin: set Int, pieces: Range -> set Int,
  retained: set Record, header: lone Int
}
sig Recovery {
  belongs: one Lineage, recovery_evidence: set Copy, need: some Range,
  trustedHead: lone Int, investigate: set EditCommand, point: lone Int
}
fact RecoveryInput {
  all c: Copy | {
    all n: c.admin+c.header+Range.(c.pieces) | n>=0
    c.pieces.Int.root.map.workspace in c.fromReplica.sync_identity.workspace
    c.retained.remote.sync_identity in c.fromReplica.sync_identity
  }
  all s: Recovery | {
    s.point=recovery_result[s]
    s.recovery_evidence.fromReplica.sync_identity in s.belongs
    s.investigate.lineage in s.belongs
    s.need.root.map.workspace=s.belongs.workspace
    some s.trustedHead implies s.trustedHead>=0
  }
}
fun commonPrefix[s: Recovery]: set Int {
  { n: Int | n>=0 and (all k: Int | k>=0 and k<=n implies
    (k in s.recovery_evidence.admin and
     (all r: s.need | k in r.(s.recovery_evidence.pieces)))) }
}
fun recovery_result[s: Recovery]: lone Int {
  { n: commonPrefix[s] | no k: commonPrefix[s] | k>n }
}
fun gaps[s: Recovery]: set Range {
  { r: s.need | some n: Int | n>=0 and n<=s.trustedHead and n not in r.(s.recovery_evidence.pieces) }
}
fun unresolved[s: Recovery]: set EditCommand {
  { c: s.investigate | no r: s.recovery_evidence.retained | sameCommand[c,r.origin] }
}
pred completeCopy[s: Recovery] {
  some s.trustedHead and recovery_result[s]=s.trustedHead
}
assert StoppedMeansRetired {
  all c: Handover | c.oldServer in c.stopped implies c.oldServer not in writers[c]
}
assert NoOldWriter {
  all c: Handover | some c.tookOver implies writers[c] in c.newServer and
    (no x: Transfer | x.server=c.oldServer and some x.path.time.committedAt)
}
assert SnapshotIsProof {
  all s: Recovery | some s.trustedHead and s.trustedHead in s.recovery_evidence.header implies completeCopy[s]
}
assert FullPrefix {
  all s: Recovery | completeCopy[s] implies no gaps[s] and
    (all k: Int | k>=0 and k<=s.trustedHead implies k in s.recovery_evidence.admin)
}
assert UnknownMailNotResent {
  no p: Retry | p.firstAttempt.flow.system=OT and ReplyLost in p.firstAttempt.fault and p.retry!=QueryOnly
}
partitionCut: run {
  some c: Handover | c.failover=Partitioned and c.live=c.oldServer+c.newServer and
    some c.tookOver and writers[c]=c.newServer
} for 2 but 4 Int expect 1
joinedCopies: run {
  some s: Recovery | s.trustedHead=2 and completeCopy[s] and some unresolved[s] and
    (all c: s.recovery_evidence | some k: Int | k>=0 and k<=2 and k not in c.admin)
} for 2 but 4 Int expect 1
lostAndLookedUp: run {
  some p: Retry | p.retry=QueryOnly and ReplyLost in p.firstAttempt.fault and
    some p.firstAttempt.time.committedAt and p.followup.~path.lookup_result=Committed
} for 2 but 4 Int expect 1
check StoppedMeansRetired for 2 but 4 Int expect 1
check NoOldWriter for 2 but 4 Int expect 0
check SnapshotIsProof for 2 but 4 Int expect 1
check FullPrefix for 2 but 4 Int expect 0
check UnknownMailNotResent for 2 but 4 Int expect 0

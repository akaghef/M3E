module communication_observation
open communication_mail

abstract sig Surface {}
one sig DashboardUI, MobileUI, ReaderUI, Cockpit extends Surface {}
abstract sig Format {}
one sig CodexAppV1, OrreryV1, OrreryMail extends Format {}
abstract sig Health {}
one sig Connected, Stale, Invisible, DisabledSource extends Health {}
abstract sig Notice {}
one sig StatusReport, InitialSnapshot, Reconnect extends Notice {}
abstract sig Effect {}
one sig Respond, Dismiss, Show, Close, UnknownEffect, Unsupported extends Effect {}
abstract sig Resolution {}
one sig Unresolved, Resolved, UnknownResolution extends Resolution {}
abstract sig Receipt {}
one sig Undelivered, Delivered, UnknownDelivery extends Receipt {}
abstract sig Acceptance {}
one sig Unaccepted, Accepted, Rejected, UnknownAcceptance extends Acceptance {}
abstract sig Termination {}
one sig Open, Closed, UnknownTermination extends Termination {}
abstract sig Verification {}
one sig Unverified, Verified, UnknownVerification extends Verification {}
abstract sig Application {}
one sig Shown, Hidden, UnknownApplication extends Application {}
abstract sig CommandState {}
one sig Requested, Admitted, Submitted, ObservedFinished, Checked,
        CommandRejected, CommandFailed, UnknownOutcome extends CommandState {}
sig Source {
  source: one SourceName, host: one Host,
  source_format: one Format, source_state: one Health
}
sig Evidence { via: one Source, record: one External, revision: one Int, observedAt: one Int }
sig RequestKey, OperationKey {}
sig RequestVersion {
  home: one Actor, requestKey: one RequestKey, version: one Int,
  original: lone Envelope, winner: lone Action
}
sig Action {
  subject: one RequestVersion, operation: one OperationKey, by: one Actor,
  effect: one Effect, external_command: one CommandState,
  reserves: lone RequestVersion, deduplicates: lone OperationKey,
  executed: lone Endpoint, input: one Payload, result: lone Evidence
}
sig ScreenReport {
  sticker_identity: one RequestVersion, display_target: one Surface,
  display: one Display, who: one Actor, generation: one Generation,
  provenance: one Evidence, notice: one Notice, seenAction: lone Action,
  resolution: one Resolution, delivery: one Receipt, acceptance: one Acceptance,
  termination: one Termination, verification: one Verification, application: one Application
}
pred newer[v,w: RequestVersion] {
  v.home=w.home and v.requestKey=w.requestKey and v.version>w.version
}
pred terminalReport[r: ScreenReport] { r.resolution=Resolved or r.termination=Closed }
pred eligible[r: ScreenReport] {
  let a=r.who, g=a.registration, p=r.provenance, k=a.actor_key | {
    p.via.source_state=Connected
    k.source=p.via.source and k.host=p.via.host and k.external=p.record
    one actor_key.k
    g.generation=r.generation and g.participation=Editor
    addressable[a,k,a.incarnation,p.observedAt]
  }
}
// Fold a finite set of notices. A closure on another screen takes effect at
// reconciliation. An older version must never win merely because it arrived later.
pred visible[r: ScreenReport] {
  eligible[r]
  r.application=Shown and r.resolution=Unresolved and r.termination!=Closed
  no other: ScreenReport | newer[other.sticker_identity,r.sticker_identity]
  no other: ScreenReport | other.sticker_identity=r.sticker_identity and
    terminalReport[other] and (other.display=r.display or
      r.notice in Reconnect+InitialSnapshot or
      (some k: ScreenReport | k.display=r.display and k.sticker_identity=r.sticker_identity and
        k.notice=Reconnect and k.provenance.observedAt>=other.provenance.observedAt))
}
// Sufficient evidence for an at-most-once claim. Neither winning a decision
// nor obtaining a receipt alone suppresses duplicate external effects.
pred at_most_once[v: RequestVersion] {
  some v.winner
  v.winner.effect in Respond+Dismiss and v.winner.reserves=v
  all a: subject.v | a.effect in Respond+Dismiss implies
    (a.reserves=v and a.deduplicates=a.operation)
}
fact Screens {
  all p: Evidence | p.revision>=0 and p.observedAt>=0
  all v: RequestVersion | {
    v.version>0
    some v.original implies (v.original.attempt.sender=v.home and v.original.attempt.payload.payload_kind=Sticker)
    some v.winner implies (v.winner.subject=v and v.winner.effect in Respond+Dismiss)
  }
  all disj v,w: RequestVersion | v.home!=w.home or v.requestKey!=w.requestKey or v.version!=w.version
  all r: ScreenReport | {
    r.who.execution_unit=r.display.session
    r.display_target=MobileUI implies r.display.session.client in MobileApp+Browser
    r.display_target=DashboardUI implies r.display.session.client in Desktop+Browser
    some r.seenAction implies r.seenAction.subject=r.sticker_identity
    terminalReport[r] implies r.application=Hidden
    some r.seenAction and r.seenAction.effect in UnknownEffect+Unsupported implies r.verification!=Verified
    r.verification=Verified implies some r.seenAction and r.seenAction.external_command=Checked
    r.acceptance=Accepted implies r.delivery!=Undelivered
    r.delivery=Undelivered implies r.verification!=Verified
    r.seenAction.external_command=CommandRejected implies r.acceptance!=Accepted
    r.provenance.via.source_state in Stale+Invisible+DisabledSource implies r.notice!=StatusReport
    r.provenance.via.source_format!=OrreryV1 implies r.verification=UnknownVerification
  }
  all a: Action | {
    some a.reserves implies a.reserves=a.subject
    some a.deduplicates implies a.deduplicates=a.operation
    some a.executed implies a.effect not in UnknownEffect+Unsupported and
      a.external_command in Submitted+ObservedFinished+Checked+UnknownOutcome
    a.external_command=Checked implies some a.result and some a.executed
    a.external_command=ObservedFinished implies some a.result
    some a.executed and a.effect=Respond implies some a.by.mailbox
    some a.reserves and some a.executed implies a.subject.winner.operation=a.operation
    a.effect in UnknownEffect+Unsupported implies a.external_command in CommandRejected+UnknownOutcome
  }
  // Repeated requests can share an operation key. Only a matching retry
  // at an idempotent destination may refer to the original execution.
  all disj a,b: Action | a.subject=b.subject and a.operation=b.operation implies {
    (some a.deduplicates and some b.deduplicates) implies lone ((a+b) & executed.Endpoint)
    (a.input!=b.input or a.effect!=b.effect or a.by!=b.by) implies
      (a.external_command=CommandRejected or b.external_command=CommandRejected)
  }
}
assert WinnerAloneSuffices {
  all v: RequestVersion | some v.winner implies lone { a: subject.v | a.effect in Respond+Dismiss and some a.executed }
}
assert ProvenOnce {
  all v: RequestVersion | at_most_once[v] implies lone { a: subject.v | a.effect in Respond+Dismiss and some a.executed }
}
assert NoResurrection {
  all r,k: ScreenReport | terminalReport[k] and
    (newer[k.sticker_identity,r.sticker_identity] or
     (k.sticker_identity=r.sticker_identity and (k.display=r.display or r.notice=Reconnect)))
    implies not visible[r]
}
assert DisplayImpliesAcceptance { all r: ScreenReport | visible[r] implies r.acceptance=Accepted }
laggingScreen: run {
  some disj a,b: ScreenReport | a.sticker_identity=b.sticker_identity and a.display!=b.display
    and terminalReport[a] and b.notice=StatusReport and visible[b] and b.delivery=Delivered
} for 2 but 4 Int expect 1
lateVersion: run {
  some disj a,b: ScreenReport | newer[a.sticker_identity,b.sticker_identity] and terminalReport[a] and
    eligible[b] and b.provenance.observedAt>a.provenance.observedAt and
    b.application=Shown and b.resolution=Unresolved and not visible[b]
} for 2 but 4 Int expect 1
safeWinner: run {
  some v: RequestVersion | at_most_once[v] and some v.winner.executed and
    some loser: subject.v - v.winner | loser.effect=Dismiss and loser.operation!=v.winner.operation
} for 2 but 4 Int expect 1
check WinnerAloneSuffices for 2 but 4 Int expect 1
check ProvenOnce for 2 but 4 Int expect 0
check NoResurrection for 2 but 4 Int expect 0
check DisplayImpliesAcceptance for 2 but 4 Int expect 1

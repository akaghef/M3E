module device_observation
open util/ordering[Seq] as rev

// One workspace at an observation cut. A binding includes authenticated
// device identity and registration generation. Display names are not unique.
// Versions for the same workspace in another history are incomparable.
sig Host {}
sig Name {}
sig Seq {}
sig History {}
sig Scope {}
abstract sig Kind {}
one sig Editor, Reader, MailOnly extends Kind {}
sig Binding { host: one Host, label: one Name, kind: one Kind }
sig Report {
  source: one Binding, history: one History,
  // Highest durably verified contiguous prefix, if known, for each scope.
  through: Scope -> lone Seq
}
one sig View {
  live: set Binding, targets: some Binding,
  fresh, verified, connected: set Report,
  authorized: set Binding,
  wanted: some Scope, lineage: one History, goal: one Seq
}
fact Registration {
  all h: Host | lone h.~host & View.live
  View.targets.kind in Editor
  all h: Host | lone h.~host & View.targets
  View.authorized in View.live
}
fun current: set Report {
  (View.fresh & View.verified & View.connected) &
    (View.live & View.authorized).~source & View.lineage.~history
}
// A conflicting second current report must be reconciled before relying on it.
fun usable: set Binding {
  { b: View.targets | one b.~source & current }
}
fun reached: set Binding {
  { b: usable | all sc: View.wanted |
    some sc.((b.~source & current).through) & (View.goal + rev/nexts[View.goal]) }
}
fun unknown: set Binding { View.targets - usable }
fun behind: set Binding { usable - reached }
pred complete { View.targets = reached }
pred visibleOnly { some usable and usable = reached }
pred labelOnly[b: Binding] { some r: current | r.source.label = b.label }

assert VisibleIsEnough { visibleOnly implies complete }
assert SameNameIsEnough {
  all b: View.targets | labelOnly[b] implies b in current.source
}
assert SoundCoverage {
  no unknown & behind and no unknown & reached and no behind & reached
  unknown + behind + reached = View.targets
  complete implies all b: View.targets | some r: Report {
    r.source = b
    r in View.verified & View.fresh & View.connected
    r.history = View.lineage
    all sc: View.wanted | some n: sc.(r.through) | rev/gte[n,View.goal]
  }
}
assert NoSubstitution {
  reached in View.live & View.authorized & kind.Editor
  no b: reached | some disj r,q: current | r.source = b and q.source = b
  all b: View.targets - View.live | b in unknown
}
missingPeer: run { #View.targets = 3 and #reached = 2 and one unknown and
  no unknown.~source } for 4
rotatedKey: run { some b: View.targets - View.live, n: current.source |
  b.host = n.host and b.label = n.label and n.kind = Editor and b in unknown } for 4
partialScope: run { #View.wanted = 2 and some b: behind, r: current |
  r.source = b and View.goal in View.wanted.(r.through) and some View.wanted - (r.through).Seq } for 4
staleAndDenied: run { some disj a,b,c: View.targets |
  a in reached and b in unknown and c in unknown and
  some b.~source - View.fresh and c not in View.authorized and some c.~source & View.connected } for 4
sameNames: run { complete and #View.targets = 3 and one View.targets.label and
  Reader + MailOnly in View.live.kind } for 5
check VisibleIsEnough for 4 expect 1
check SameNameIsEnough for 4 expect 1
check SoundCoverage for 5
check NoSubstitution for 5

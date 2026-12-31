module history_recovery
open util/ordering[Step] as tick
open util/ordering[Seq] as ord

// FC7 retained Command evidence against compaction, an expired retry and
// re-clone. FC8 longest verified contiguous coverage after remote media loss.
// FC9 crash before result durability, after durability but before outbox
// cleanup, and after both, then restart.
//
// Abstracted away: one workspace and one history; one original Command (its
// text, dependencies and batch mates are not atoms); two positions on the
// journal (baseline, then the next commit — the 100/101 case); two scopes;
// two locals and one backup; administrative records are one chain of seq
// markers, not the separate permission, conflict, epoch, revocation and
// erasure records. Expiry is an event, not a clock. A second effect is a
// flag, not another journal row. No viewer and no network reordering.

sig Seq {}
sig Scope {}
sig Local {}
one sig Author extends Local {}
one sig Mark {}
abstract sig Event {}
one sig Init, Commit, Verify, Seal, Export, Tear, Compact, Expire, Reclone,
        Durable, Cleanup, Crash, Restart, Lose, Reconstruct extends Event {}
abstract sig Rule {}
one sig TrustMax, AbsentUnprocessed, CleanupFirst, Retain extends Rule {}
// Optional independent evidence of the last commit, valid only upon loss.
// Without it, even the best surviving prefix is only a lower bound.
one sig Protocol { rule: one Rule, finalPoint: lone Seq }
abstract sig Mode {}
one sig Live, Halted extends Mode {}

sig Step {
  event: one Event,
  who: lone Local,
  scope: lone Scope,
  mode: one Mode,
  // head is the pre-loss journal head and survives Lose as a ghost.
  // media/journal/recloned/rebuilt are presence bits.
  head: one Seq,
  media, journal, recloned, rebuilt: lone Mark,
  retry, retained: lone Seq,
  outbox, receipt, applied, reissued, doubled: set Local,
  seen: Local -> Scope -> Seq,
  backup: Scope -> Seq,
  localAdmin: Local -> Seq,
  backupAdmin: set Seq,
  // The recovery decision cannot read the ghost head.
  point, complete: lone Seq
}

fun have[s: Step, L: Local, sc: Scope]: set Seq { sc.(L.(s.seen)) }
fun unionSeen[s: Step, sc: Scope]: set Seq { sc.(Local.(s.seen)) + sc.(s.backup) }
fun adminSeen[s: Step]: set Seq { Local.(s.localAdmin) + s.backupAdmin }
fun everySeq[s: Step]: set Seq { Scope.(Local.(s.seen)) + Scope.(s.backup) + adminSeen[s] }
// Highest seq whose every predecessor is present. A bare tip is not a prefix.
fun contigEnd[have: set Seq]: lone Seq {
  let ok = { n: have | ord/prevs[n] in have } |
    { n: ok | no ord/nexts[n] & ok }
}
fun rawMax[have: set Seq]: lone Seq { { n: have | no ord/nexts[n] & have } }
fun scopeEnd[s: Step, sc: Scope]: lone Seq { contigEnd[unionSeen[s, sc]] }
fun nextGap[have: set Seq, limit: Seq]: lone Seq {
  ord/min[{ q: Seq | q not in have and ord/prevs[q] in have and ord/lte[q, limit] }]
}
// Longest seq every scope and the admin chain cover contiguously.
fun safePoint[s: Step]: lone Seq {
  let fit = { n: Seq |
    (all sc: Scope | some e: scopeEnd[s, sc] | ord/lte[n, e]) and
    (some a: contigEnd[adminSeen[s]] | ord/lte[n, a]) } |
    { n: fit | no ord/nexts[n] & fit }
}
// Oracle: copies reach the pre-loss head on every scope and on admin.
pred covered[s: Step] {
  all sc: Scope | some e: scopeEnd[s, sc] | ord/lte[s.head, e]
  some a: contigEnd[adminSeen[s]] | ord/lte[s.head, a]
}
// Absence of a result is not evidence the Command never ran.
pred replayed[s: Step] {
  Protocol.rule = AbsentUnprocessed
  Author in s.applied and no s.retained and Author not in s.receipt + s.reissued
}
// Outbox removed before a durable result: restart loses the id and applies again.
pred lostIntent[s: Step] {
  Protocol.rule = CleanupFirst
  Author in s.applied and Author not in s.outbox + s.receipt + s.doubled
}

pred live[s, t: Step] { s.mode = Live and t.mode = Live }
pred quiet[t: Step] { no t.who and no t.scope and no t.point and no t.complete }
pred sameHead[s, t: Step] { t.head = s.head and t.media = s.media }
pred sameCmd[s, t: Step] {
  t.retry = s.retry and t.retained = s.retained
  t.outbox = s.outbox and t.receipt = s.receipt
  t.applied = s.applied and t.reissued = s.reissued and t.doubled = s.doubled
}
pred sameCopies[s, t: Step] {
  t.seen = s.seen and t.backup = s.backup
  t.localAdmin = s.localAdmin and t.backupAdmin = s.backupAdmin
}
pred sameFlags[s, t: Step] {
  t.journal = s.journal and t.recloned = s.recloned and t.rebuilt = s.rebuilt
}
pred keep[s, t: Step] {
  t.outbox = s.outbox and t.receipt = s.receipt and t.applied = s.applied
  t.reissued = s.reissued and t.doubled = s.doubled
}
// Mint a new Command id and record a second effect. Caller decides when.
pred mint[s, t: Step] {
  t.outbox = s.outbox - Author
  t.receipt = s.receipt
  t.applied = s.applied
  t.reissued = s.reissued + Author
  t.doubled = s.doubled + Author
}

pred commit[s, t: Step] {
  live[s, t] and quiet[t] and sameCopies[s, t] and sameFlags[s, t]
  some s.media and some ord/next[s.head] and Author not in s.applied
  t.head = ord/next[s.head] and t.media = Mark
  t.retry = t.head and t.retained = t.head
  t.outbox = s.outbox and t.receipt = s.receipt
  t.applied = s.applied + Author
  t.reissued = s.reissued and t.doubled = s.doubled
}
pred verify[s, t: Step] {
  live[s, t] and sameHead[s, t] and sameCmd[s, t] and sameFlags[s, t]
  no t.point and no t.complete
  one t.who and one t.scope
  let n = nextGap[have[s, t.who, t.scope], s.head] {
    some n
    t.seen = s.seen + (t.who -> t.scope -> n)
  }
  t.backup = s.backup and t.localAdmin = s.localAdmin and t.backupAdmin = s.backupAdmin
}
// Admin marker for the head, only once every scope's verified prefix reaches it.
pred seal[s, t: Step] {
  live[s, t] and quiet[t] and sameHead[s, t] and sameCmd[s, t] and sameFlags[s, t]
  all sc: Scope | some e: scopeEnd[s, sc] | ord/lte[s.head, e]
  s.head not in s.backupAdmin
  t.seen = s.seen and t.backup = s.backup and t.localAdmin = s.localAdmin + (Local -> s.head)
  t.backupAdmin = s.backupAdmin + s.head
}
pred export[s, t: Step] {
  live[s, t] and quiet[t] and sameHead[s, t] and sameCmd[s, t] and sameFlags[s, t]
  t.seen = s.seen and t.localAdmin = s.localAdmin
  t.backup = { sc: Scope, q: Seq | some L: Local | q in have[s, L, sc] }
  t.backupAdmin = adminSeen[s]
  t.backup != s.backup or t.backupAdmin != s.backupAdmin
}
// Drop the baseline under a surviving tip, or drop the admin baseline.
pred tear[s, t: Step] {
  live[s, t] and sameHead[s, t] and sameCmd[s, t] and sameFlags[s, t]
  no t.who and no t.point and no t.complete
  (one t.scope and ord/first in unionSeen[s, t.scope] and ord/last in unionSeen[s, t.scope] and
    t.seen = s.seen - (Local -> t.scope -> ord/first) and
    t.backup = s.backup - (t.scope -> ord/first) and
    t.localAdmin = s.localAdmin and t.backupAdmin = s.backupAdmin)
  or
  (live[s, t] and sameHead[s, t] and sameCmd[s, t] and sameFlags[s, t] and
    no t.who and no t.point and no t.complete and no t.scope and
    ord/first in adminSeen[s] and t.seen = s.seen and t.backup = s.backup and
    t.localAdmin = s.localAdmin - (Local -> ord/first) and
    t.backupAdmin = s.backupAdmin - ord/first)
}
pred compact[s, t: Step] {
  live[s, t] and quiet[t] and sameHead[s, t] and sameCopies[s, t]
  t.recloned = s.recloned and t.rebuilt = s.rebuilt
  some s.journal and no t.journal
  t.retry = s.retry
  // Weak: drop result evidence while the retry window is still open.
  t.retained = (Protocol.rule = AbsentUnprocessed implies none else s.retained)
  keep[s, t]
}
pred expire[s, t: Step] {
  live[s, t] and quiet[t] and sameHead[s, t] and sameCopies[s, t]
  t.journal = s.journal and t.recloned = s.recloned and t.rebuilt = s.rebuilt
  some s.retry and no t.retry and no t.retained
  replayed[s] implies mint[s, t] else keep[s, t]
}
pred reclone[s, t: Step] {
  live[s, t] and quiet[t] and sameHead[s, t]
  no s.recloned and t.recloned = Mark and t.journal = s.journal and t.rebuilt = s.rebuilt
  all L: Local, sc: Scope | have[t, L, sc] = sc.(s.backup)
  t.backup = s.backup and t.backupAdmin = s.backupAdmin
  t.localAdmin = { L: Local, q: Seq | q in s.backupAdmin }
  t.retry = s.retry and t.retained = s.retained
  // Confirmed prefixes follow the backup. The outbox is not rebuilt from it.
  replayed[s] implies mint[s, t] else keep[s, t]
}
pred durable[s, t: Step] {
  some s.retained and some s.media
  live[s, t] and quiet[t] and sameHead[s, t] and sameCopies[s, t] and sameFlags[s, t]
  Author in s.applied and Author not in s.receipt
  t.retry = s.retry and t.retained = s.retained
  t.outbox = s.outbox and t.receipt = s.receipt + Author and t.applied = s.applied
  t.reissued = s.reissued and t.doubled = s.doubled
}
pred cleanup[s, t: Step] {
  live[s, t] and quiet[t] and sameHead[s, t] and sameCopies[s, t] and sameFlags[s, t]
  Author in (s.outbox & s.applied)
  Protocol.rule = CleanupFirst or Author in s.receipt
  t.retry = s.retry and t.retained = s.retained
  t.outbox = s.outbox - Author and t.receipt = s.receipt and t.applied = s.applied
  t.reissued = s.reissued and t.doubled = s.doubled
}
pred crash[s, t: Step] {
  s.mode = Live and t.mode = Halted
  quiet[t] and sameHead[s, t] and sameCmd[s, t] and sameCopies[s, t] and sameFlags[s, t]
}
pred restart[s, t: Step] {
  s.mode = Halted and t.mode = Live
  no t.who and no t.scope and no t.point and no t.complete
  sameHead[s, t] and sameCopies[s, t] and sameFlags[s, t]
  (replayed[s] or lostIntent[s]) implies
    (mint[s, t] and t.retry = s.retry and t.retained = s.retained)
    else sameCmd[s, t]
}
pred lose[s, t: Step] {
  Protocol.finalPoint in s.head
  live[s, t] and quiet[t] and sameCmd[s, t] and sameCopies[s, t] and sameFlags[s, t]
  some s.media and no t.media and t.head = s.head
}
pred reconstruct[s, t: Step] {
  live[s, t] and no t.who and no t.scope
  sameCmd[s, t] and sameCopies[s, t]
  t.journal = s.journal and t.recloned = s.recloned and no s.rebuilt and t.rebuilt = Mark
  no s.media and no t.media and t.head = s.head
  t.point = (Protocol.rule = TrustMax implies rawMax[everySeq[s]] else safePoint[s])
  t.complete = (Protocol.rule = TrustMax implies rawMax[everySeq[s]]
    else (Protocol.finalPoint & t.point))
}

pred transition[s, t: Step] {
  t.event != Init
  no s.media implies t.event not in Verify + Seal + Compact + Durable
  t.event = Commit implies commit[s, t]
  t.event = Verify implies verify[s, t]
  t.event = Seal implies seal[s, t]
  t.event = Export implies export[s, t]
  t.event = Tear implies tear[s, t]
  t.event = Compact implies compact[s, t]
  t.event = Expire implies expire[s, t]
  t.event = Reclone implies reclone[s, t]
  t.event = Durable implies durable[s, t]
  t.event = Cleanup implies cleanup[s, t]
  t.event = Crash implies crash[s, t]
  t.event = Restart implies restart[s, t]
  t.event = Lose implies lose[s, t]
  t.event = Reconstruct implies reconstruct[s, t]
}

fact Trace {
  let s0 = tick/first {
    s0.event = Init and s0.mode = Live and no s0.who and no s0.scope
    s0.head = ord/first and s0.media = Mark and s0.journal = Mark
    no s0.retry and no s0.retained and no s0.recloned and no s0.rebuilt
    s0.outbox = Author and no (s0.receipt + s0.applied + s0.reissued + s0.doubled)
    s0.seen = Local -> Scope -> ord/first
    s0.backup = Scope -> ord/first
    s0.localAdmin = Local -> ord/first and s0.backupAdmin = ord/first
    no s0.point and no s0.complete
  }
  all t: Step - tick/first | transition[tick/prev[t], t]
}

assert AbsenceIsNotUnprocessed {
  Protocol.rule = AbsentUnprocessed implies all s: Step | no (s.reissued + s.doubled)
}
assert CleanupBeforeEvidence {
  Protocol.rule = CleanupFirst implies all s: Step {
    no (s.doubled + s.reissued)
    Author in (s.outbox + s.receipt)
  }
}
assert MaxSeqIsCoverage {
  Protocol.rule = TrustMax implies all s: Step |
    some s.complete implies covered[s] and s.complete = s.head
}
assert SafeCommand {
  Protocol.rule = Retain implies all s: Step {
    no (s.reissued + s.doubled)
    Author in (s.outbox + s.receipt)
    // Inside the retry window, compaction must leave the result queryable.
    Author in s.applied and some s.retry implies some s.retained
    s.event = Reclone implies (Author in tick/prev[s].outbox implies Author in s.outbox)
  }
}
assert SafeCoverage {
  Protocol.rule = Retain implies all s: Step {
    some s.complete implies covered[s] and s.complete = s.head
    s.event = Reconstruct implies {
      let fit = { n: Seq |
        (all sc: Scope | some e: scopeEnd[s, sc] | ord/lte[n, e]) and
        (some a: contigEnd[adminSeen[s]] | ord/lte[n, a]) } {
        (some s.point implies s.point in fit and no ord/nexts[s.point] & fit)
        (no s.point implies no fit)
      }
      (covered[s] and some Protocol.finalPoint) iff s.complete = s.head
      no Protocol.finalPoint implies no s.complete
      // Independent of the implementation's highest-prefix function.
      all q: Seq | q in s.point + ord/prevs[s.point] iff
        (q + ord/prevs[q] in adminSeen[s] and
          all sc: Scope | q + ord/prevs[q] in unionSeen[s, sc])
    }
  }
}

pred keptAfterReclone {
  Protocol.rule = Retain
  let a = tick/next[tick/first], b = tick/next[a], c = tick/next[b],
      d = tick/next[c], e = tick/next[d], f = tick/next[e] {
    f = tick/last
    a.event = Commit and b.event = Compact and c.event = Expire
    d.event = Reclone and e.event = Crash and f.event = Restart
  }
  // Bodies gone, result still held, window still open: compaction kept evidence.
  some s: Step | no s.journal and some s.retained and some s.retry
  no tick/last.retained and Author in tick/last.outbox and no (tick/last.reissued + tick/last.doubled)
}
pred reissuedUnknown {
  Protocol.rule = AbsentUnprocessed
  let a = tick/next[tick/first], b = tick/next[a], c = tick/next[b],
      d = tick/next[c], e = tick/next[d], f = tick/next[e] {
    f = tick/last
    a.event = Commit and b.event = Compact and c.event = Expire
    d.event = Reclone and e.event = Crash and f.event = Restart
  }
  some s: Step | no s.journal and no s.retained and some s.retry
  Author in (tick/last.reissued & tick/last.doubled) and Author not in tick/last.outbox
}
pred crashBeforeDurable {
  Protocol.rule = Retain
  let a = tick/next[tick/first], b = tick/next[a], c = tick/next[b] {
    c = tick/last
    a.event = Commit and b.event = Crash and c.event = Restart
  }
  Author in (tick/last.outbox & tick/last.applied) and Author not in tick/last.receipt
  some tick/last.retained and some tick/last.retry and no (tick/last.doubled + tick/last.reissued)
}
pred crashAfterDurable {
  Protocol.rule = Retain
  let a = tick/next[tick/first], b = tick/next[a], c = tick/next[b], d = tick/next[c] {
    d = tick/last
    a.event = Commit and b.event = Durable and c.event = Crash and d.event = Restart
  }
  Author in (tick/last.outbox & tick/last.receipt & tick/last.applied)
  some tick/last.retained and no tick/last.doubled
}
pred crashAfterCleanup {
  Protocol.rule = Retain
  let a = tick/next[tick/first], b = tick/next[a], c = tick/next[b],
      d = tick/next[c], e = tick/next[d] {
    e = tick/last
    a.event = Commit and b.event = Durable and c.event = Cleanup
    d.event = Crash and e.event = Restart
  }
  Author in (tick/last.receipt & tick/last.applied) and Author not in tick/last.outbox
  no (tick/last.doubled + tick/last.reissued)
}
pred earlyCleanup {
  Protocol.rule = CleanupFirst
  let a = tick/next[tick/first], b = tick/next[a], c = tick/next[b], d = tick/next[c] {
    d = tick/last
    a.event = Commit and b.event = Cleanup and c.event = Crash and d.event = Restart
  }
  Author in (tick/last.applied & tick/last.doubled & tick/last.reissued)
  Author not in (tick/last.outbox + tick/last.receipt)
}
pred coveredUnion {
  Protocol.rule = Retain
  let a = tick/next[tick/first], b = tick/next[a], c = tick/next[b],
      d = tick/next[c], e = tick/next[d], f = tick/next[e] {
    f = tick/last
    a.event = Commit and b.event = Verify and c.event = Verify and d.event = Seal
    e.event = Lose and f.event = Reconstruct
    one b.who and one c.who and b.who != c.who
    one b.scope and one c.scope and b.scope != c.scope
  }
  covered[tick/last] and tick/last.complete = tick/last.head and tick/last.point = tick/last.head
}
pred missingFragment {
  Protocol.rule = Retain
  let a = tick/next[tick/first], b = tick/next[a], c = tick/next[b],
      d = tick/next[c], e = tick/next[d] {
    e = tick/last
    a.event = Commit and b.event = Verify and c.event = Export
    d.event = Lose and e.event = Reconstruct
    one b.scope
  }
  not covered[tick/last] and no tick/last.complete and tick/last.point = ord/first
  rawMax[everySeq[tick/last]] = ord/last
}
pred gappedFragment {
  Protocol.rule = Retain
  let a = tick/next[tick/first], b = tick/next[a], c = tick/next[b],
      d = tick/next[c], e = tick/next[d] {
    e = tick/last
    a.event = Commit and b.event = Verify and c.event = Tear
    d.event = Lose and e.event = Reconstruct
    one b.scope and c.scope = b.scope
  }
  no tick/last.point and no tick/last.complete and rawMax[everySeq[tick/last]] = ord/last
}
pred maxSeqClaim {
  Protocol.rule = TrustMax
  let a = tick/next[tick/first], b = tick/next[a], c = tick/next[b],
      d = tick/next[c], e = tick/next[d] {
    e = tick/last
    a.event = Commit and b.event = Verify and c.event = Export
    d.event = Lose and e.event = Reconstruct
    one b.scope
  }
  tick/last.complete = ord/last and tick/last.head = ord/last and not covered[tick/last]
}

unprovenHead: run {
  Protocol.rule = Retain and no Protocol.finalPoint
  let s = tick/last | s.event = Reconstruct and s.point = ord/last and no s.complete
} for exactly 2 Local, exactly 2 Scope, exactly 2 Seq, exactly 7 Step
missingAdmin: run {
  Protocol.rule = Retain and some Protocol.finalPoint
  let s = tick/last | s.event = Reconstruct and s.head = ord/last and
    (all sc: Scope | Seq in unionSeen[s, sc]) and s.head not in adminSeen[s] and
    s.point = ord/first and no s.complete
} for exactly 2 Local, exactly 2 Scope, exactly 2 Seq, exactly 6 Step
run keptAfterReclone for exactly 2 Local, exactly 2 Scope, exactly 2 Seq, exactly 7 Step
run reissuedUnknown for exactly 2 Local, exactly 2 Scope, exactly 2 Seq, exactly 7 Step
run crashBeforeDurable for exactly 2 Local, exactly 2 Scope, exactly 2 Seq, exactly 4 Step
run crashAfterDurable for exactly 2 Local, exactly 2 Scope, exactly 2 Seq, exactly 5 Step
run crashAfterCleanup for exactly 2 Local, exactly 2 Scope, exactly 2 Seq, exactly 6 Step
run earlyCleanup for exactly 2 Local, exactly 2 Scope, exactly 2 Seq, exactly 5 Step
run coveredUnion for exactly 2 Local, exactly 2 Scope, exactly 2 Seq, exactly 7 Step
run missingFragment for exactly 2 Local, exactly 2 Scope, exactly 2 Seq, exactly 6 Step
run gappedFragment for exactly 2 Local, exactly 2 Scope, exactly 2 Seq, exactly 6 Step
run maxSeqClaim for exactly 2 Local, exactly 2 Scope, exactly 2 Seq, exactly 6 Step
check AbsenceIsNotUnprocessed for exactly 2 Local, exactly 2 Scope, exactly 2 Seq, exactly 7 Step expect 1
check CleanupBeforeEvidence for exactly 2 Local, exactly 2 Scope, exactly 2 Seq, exactly 7 Step expect 1
check MaxSeqIsCoverage for exactly 2 Local, exactly 2 Scope, exactly 2 Seq, exactly 6 Step expect 1
check SafeCommand for exactly 2 Local, exactly 2 Scope, exactly 2 Seq, exactly 7 Step
check SafeCoverage for exactly 2 Local, exactly 2 Scope, exactly 2 Seq, exactly 7 Step

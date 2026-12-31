module membership_sync
open util/ordering[Step] as tick

// FC4–FC6 for one workspace and one history. A Registration is a host,
// a display name and a generation; the name is not identity (UB4, R9.4).
// The cohort is the editor set frozen at Init. Join, loss and same-name
// replacement do not rewrite it (UB1). Offline keeps the registration.
// One Change is one remote commit. Its authorized projection is Scope
// (two scopes in every command): each Deliver carries one scope fragment
// (R6.5–R6.7). Grant is the current read/write permission on those scopes.
//
// Abstracted away: bytes and hash chains, clocks and report expiry, nested
// scopes, command ids and dependencies, conflicts, viewer drawing, log
// compaction, and remote fencing (FC7–FC12). Two eras stand for "before
// this commit" and "this commit", not a long prefix. Snap is the grant
// captured at Offline, not a stored certificate. Repeated fragments are a
// set, so a second delivery adds no second effect.

sig Host {}
sig Name {}
sig Gen {}
abstract sig Role {}
one sig Editor, Reader extends Role {}
sig Scope {}
one sig Change { parts: set Scope }
sig Registration {
  host: one Host,
  label: one Name,
  gen: one Gen,
  role: one Role,
  projection: some Scope
}

abstract sig Era {}
one sig Past, Now extends Era {}
abstract sig Event {}
one sig Init, Join, Offline, Lose, Replace, Rejoin, Revoke, Advance, Deliver, Commit extends Event {}
abstract sig Rule {}
// NameCredit: a live same-name registration inherits the other's report.
// OldGrant: reconnect authorizes from the grant captured at disconnect.
// OnePiece: one incorporated fragment publishes the change.
one sig NameCredit, OldGrant, OnePiece, MixEras, Proposed extends Rule {}
one sig Protocol { rule: one Rule }

sig Step {
  event: one Event,
  who: lone Registration,
  piece: lone Scope,
  era: one Era,
  live: set Registration,
  link: set Registration,
  grant: Registration -> set Scope,
  snap: Registration -> set Scope,
  got: Registration -> set Scope,
  seen: Registration -> lone Era,
  box: set Registration,
  committed: set Registration,
  published: set Registration
}

fact Identity {
  Change.parts = Scope
  some disj a, b: Scope | a != b
  all disj r, q: Registration | r.host != q.host or r.gen != q.gen
  all s: Step | s.link in s.live
  all s: Step, h: Host | lone host.h & s.live
}

fun cohort: set Registration { tick/first.live }

// Coverage of the frozen cohort. NameCredit is the weak reading: a live
// registration is reached when any same-name registration holds a fresh
// complete report. Proposed requires this registration, current grant,
// and publication of every fragment.
fun reached[s: Step]: set Registration {
  { r: s.live |
    r in s.link and s.era = Now and
    (Protocol.rule = NameCredit =>
      (some q: Registration | q.label = r.label and q.(s.seen) = Now and Change.parts in q.(s.got))
    else
      (r in cohort and r in s.published and r.(s.seen) = Now and
        r.projection in r.(s.got) and r.projection in r.(s.grant))) }
}

fact Steps {
  let s0 = tick/first {
    s0.event = Init
    no s0.who and no s0.piece
    s0.era = Past
    some s0.live and s0.live.role = Editor
    s0.link = s0.live
    s0.grant = s0.live <: projection
    no s0.snap and no s0.got and no s0.seen
    no s0.box and no s0.committed and no s0.published
  }
  all t: Step - tick/first | let s = tick/prev[t] {
    t.event != Init
    t.event = Advance iff no t.who
    t.event = Deliver iff some t.piece
    t.event = Advance implies {
      s.era = Past and t.era = Now
      t.live = s.live and t.link = s.link
      t.grant = s.grant and t.snap = s.snap
      // Preserve the previous report but never pool fragments across versions.
      t.got = (Protocol.rule = MixEras => s.got else none -> none)
      t.seen = s.seen
      t.box = s.box and t.committed = s.committed and t.published = s.published
    }
    t.event != Advance implies let r = t.who {
      one r
      t.event = Join implies {
        r not in cohort and r not in s.live and r.role in Editor + Reader
        no p: tick/prevs[t] | p.who = r
        no q: s.live | q.host = r.host
        t.live = s.live + r and t.link = s.link + r
        t.grant = s.grant + (r -> r.projection)
        t.era = s.era and t.snap = s.snap and t.got = s.got and t.seen = s.seen
        t.box = s.box and t.committed = s.committed and t.published = s.published
      }
      t.event = Offline implies {
        r in s.link
        t.link = s.link - r
        t.snap = s.snap ++ (r -> r.(s.grant))
        t.era = s.era and t.live = s.live and t.grant = s.grant
        t.got = s.got and t.seen = s.seen
        t.box = s.box and t.committed = s.committed and t.published = s.published
      }
      t.event = Lose implies {
        r in s.live
        t.live = s.live - r and t.link = s.link - r
        t.published = s.published - r
        t.era = s.era and t.grant = s.grant and t.snap = s.snap
        t.got = s.got and t.seen = s.seen
        t.box = s.box and t.committed = s.committed
      }
      t.event = Replace implies one old: Registration - r {
        old in cohort and old not in s.live
        old.label = r.label and old.host != r.host and old.gen != r.gen
        Change.parts in old.(s.got)
        r not in cohort and r.role = Editor
        no p: tick/prevs[t] | p.who = r
        no q: s.live | q.host = r.host
        t.live = s.live + r and t.link = s.link + r
        t.grant = s.grant + (r -> r.projection)
        t.era = s.era and t.snap = s.snap and t.box = s.box and t.committed = s.committed
        // The weak rule copies the lost registration's report onto the new one.
        t.got = (Protocol.rule = NameCredit => s.got + (r -> old.(s.got)) else s.got)
        t.seen = (Protocol.rule = NameCredit and some old.(s.seen) =>
          s.seen ++ (r -> old.(s.seen)) else s.seen)
        t.published = (Protocol.rule = NameCredit and old in s.published =>
          s.published + r else s.published)
      }
      t.event = Rejoin implies {
        r in s.live and r not in s.link
        t.link = s.link + r
        t.era = s.era and t.live = s.live and t.grant = s.grant and t.snap = s.snap
        t.got = s.got and t.seen = s.seen
        t.box = s.box and t.committed = s.committed and t.published = s.published
      }
      t.event = Revoke implies {
        r in s.live
        t.grant = s.grant - (r -> Scope)
        t.era = s.era and t.live = s.live and t.link = s.link and t.snap = s.snap
        t.got = s.got and t.seen = s.seen
        t.box = s.box and t.committed = s.committed and t.published = s.published
      }
      t.event = Deliver implies {
        r in s.link and t.piece in Scope
        t.era = s.era and t.live = s.live and t.link = s.link
        t.grant = s.grant and t.snap = s.snap
        t.box = s.box and t.committed = s.committed
        let ok = (Protocol.rule = OldGrant =>
              t.piece in r.(s.snap) + r.(s.grant) else t.piece in r.(s.grant)),
            held = r.(s.got) + (ok => t.piece else none),
            stamp = ok and (Protocol.rule = OnePiece => some held else r.projection in held) {
          t.got = (ok => s.got + (r -> t.piece) else s.got)
          t.seen = (stamp => s.seen ++ (r -> t.era) else s.seen)
          // Publication is per registration. OnePiece does it from the first
          // fragment; Proposed waits until every scope of the change is held,
          // and only in the current era, so a Past report is not progress.
          t.published = (stamp and t.era = Now => s.published + r else s.published)
        }
      }
      t.event = Commit implies {
        r.role = Editor and r in s.live
        t.era = s.era and t.live = s.live and t.link = s.link
        t.grant = s.grant and t.snap = s.snap
        t.got = s.got and t.seen = s.seen and t.published = s.published
        let ok = (Protocol.rule = OldGrant =>
              Change.parts in (r.(s.snap) + r.(s.grant))
            else Change.parts in r.(s.grant)) {
          // Offline appends a local outbox entry and does not commit (R3.5).
          // A linked attempt uses the current grant (R3.1), unless OldGrant
          // still trusts the snapshot taken at Offline.
          t.committed = (r in s.link and ok => s.committed + r else s.committed)
          t.box = (r in s.link => s.box else s.box + r)
        }
      }
    }
  }
}

// --- Weak rules. Each is a safety claim the weak rule does not meet. ---

assert StaleBinding {
  // A same-name registration is not reached on another registration's report.
  Protocol.rule = NameCredit implies all s: Step, r: reached[s], x: r.projection |
    some t: tick/prevs[s] + s | t.event = Deliver and t.who = r and t.piece = x
}
assert StalePermission {
  Protocol.rule = OldGrant implies all t: Step - tick/first |
    let s = tick/prev[t], r = t.who |
      (t.event = Deliver and not (t.piece in r.(s.grant)) implies
        no r.(t.got) - r.(s.got)) and
      (t.event = Commit and some r and r in s.link and not (Change.parts in r.(s.grant)) implies
        r not in t.committed - s.committed)
}
assert PartialPublication {
  Protocol.rule = OnePiece implies all s: Step, r: s.published |
    r.projection in r.(s.got)
}

// --- Proposed rule. ---

assert FrozenCohort {
  Protocol.rule = Proposed implies all s: Step {
    no role.Reader & cohort
    all r: cohort | r not in s.live implies
      some t: tick/prevs[s] + s | t.event = Lose and t.who = r
    all t: tick/prevs[s] + s {
      t.event = Offline implies t.who in t.live
      t.event in Join + Replace implies t.who not in cohort
    }
    all r: cohort - s.live | r not in reached[s]
  }
}
assert OwnReport {
  Protocol.rule = Proposed implies all s: Step, r: Registration, x: r.(s.got) |
    some t: tick/prevs[s] + s | t.event = Deliver and t.who = r and t.piece = x
}
assert NoFalseCredit {
  Protocol.rule = Proposed implies all s: Step, r: reached[s] |
    r in cohort and all x: r.projection | some t: tick/prevs[s] + s |
      t.event = Deliver and t.who = r and t.piece = x and t.era = s.era
}
assert RevocationHolds {
  Protocol.rule = Proposed implies all t: Step - tick/first |
    let s = tick/prev[t], r = t.who {
      s.box in t.box
      t.event = Revoke and some r implies no r.(t.grant)
      t.event = Deliver and not (t.piece in r.(s.grant)) implies no r.(t.got) - r.(s.got)
      t.event = Commit and some r and r in s.link and not (Change.parts in r.(s.grant)) implies
        r not in t.committed - s.committed
    }
}
assert LocalNotRemote {
  Protocol.rule = Proposed implies all t: Step - tick/first |
    let s = tick/prev[t], r = t.who |
      t.event = Commit and r not in s.link implies
        t.committed = s.committed and some r and r in t.box
}
pred oneVersion {
  all s: Step, r: s.published, x: r.projection |
    some t: tick/prevs[s] + s | t.event = Deliver and t.era = s.era and t.who = r and t.piece = x
}
assert CrossVersion { Protocol.rule = MixEras implies oneVersion }
assert CurrentProjection { Protocol.rule = Proposed implies oneVersion }
assert AtomicPublish {
  Protocol.rule = Proposed implies all s: Step, r: s.published |
    r in s.live and r.(s.seen) = Now and s.era = Now and r.projection in r.(s.got)
}
assert NoFalseProgress {
  Protocol.rule = Proposed implies all s: Step {
    s.era = Past implies no s.published
    all r: s.published | r.(s.seen) = Now
    all r: Registration | r.(s.seen) = Past implies r not in s.published and r not in reached[s]
  }
}
assert IdempotentFragment {
  Protocol.rule = Proposed implies all t: Step - tick/first |
    let s = tick/prev[t], r = t.who |
      t.event = Deliver and t.piece in r.(s.got) implies r.(t.got) = r.(s.got)
}
assert ReaderNotTarget {
  Protocol.rule = Proposed implies {
    no role.Reader & cohort
    no role.Reader & Step.committed
    all s: Step, r: role.Reader | r not in reached[s]
  }
}

// Normal: both scopes arrive, then a remote commit by the same registration.
bothScopes: run {
  Protocol.rule = Proposed and one cohort
  some r: cohort, a, b, c: Step {
    a.event = Deliver and b.event = Deliver and c.event = Commit
    a.who = r and b.who = r and c.who = r and a.piece != b.piece
    tick/lt[a, b] and tick/lt[b, c]
    r in b.published and r in c.committed and r in reached[tick/last]
  }
} for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 5 Step

// Same registration drops the link and returns. Offline is not loss.
rejoinSame: run {
  Protocol.rule = Proposed
  some r: cohort, off, back: Step {
    off.event = Offline and off.who = r and back.event = Rejoin and back.who = r
    tick/lt[off, back]
    r in reached[tick/last] and r in tick/last.live and r in tick/last.link
  }
} for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step

// Lost editor, same-name replacement. The frozen cohort does not count it.
sameNameReplacement: run {
  Protocol.rule = Proposed and one cohort
  some r: tick/last.live - cohort, q: cohort, t: Step {
    t.event = Replace and t.who = r and r.role = Editor
    r.label = q.label and r.host != q.host and r.gen != q.gen
    q not in tick/last.live
    Change.parts in q.(tick/last.got) and q.(tick/last.seen) = Now
    no r.(tick/last.got) and r not in tick/last.published and r not in reached[tick/last]
    q not in reached[tick/last]
  }
} for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step

// Revoke while offline. Reconnect neither fetches nor commits; the outbox stays.
revokedReconnect: run {
  Protocol.rule = Proposed
  some r: cohort, off, loc, rev, back, pull, rem: Step {
    off.event = Offline and off.who = r
    loc.event = Commit and loc.who = r and tick/lt[off, loc] and r not in tick/prev[loc].link
    r in loc.box and r not in loc.committed
    rev.event = Revoke and rev.who = r and tick/lt[loc, rev] and no r.(rev.grant)
    back.event = Rejoin and back.who = r and tick/lt[rev, back]
    pull.event = Deliver and pull.who = r and tick/lt[back, pull] and pull.piece not in r.(pull.got)
    rem.event = Commit and rem.who = r and tick/lt[pull, rem]
    r in tick/prev[rem].link and r not in rem.committed and r in rem.box
  }
} for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 7 Step

// One scope is not publication. The other scope completes it. A repeat does not add a fragment.
fragmentThenWhole: run {
  Protocol.rule = Proposed and one cohort
  some r: cohort, a, b: Step {
    a.event = Deliver and b.event = Deliver and a.who = r and b.who = r and tick/lt[a, b]
    a.piece != b.piece
    one r.(a.got) and r not in a.published
    Change.parts in r.(b.got) and r in b.published and r in reached[tick/last]
    some t: Step - a - b | t.event = Deliver and t.who = r and t.piece = a.piece and r.(t.got) = r.(b.got)
  }
} for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 5 Step

// A complete report stamped Past is not progress after the era advances.
staleReport: run {
  Protocol.rule = Proposed and one cohort
  some r: cohort {
    r in tick/last.link
    Change.parts in r.(tick/prev[tick/last].got) and r.(tick/last.seen) = Past
    tick/last.era = Now and r not in tick/last.published and r not in reached[tick/last]
  }
} for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 4 Step

// A reader can hold both fragments and is not a cohort target.
readerJoined: run {
  Protocol.rule = Proposed
  some r: role.Reader {
    r in tick/last.live and r.(tick/last.seen) = Now
    Change.parts in r.(tick/last.got) and r not in cohort
    r not in reached[tick/last] and r not in tick/last.committed
  }
} for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step

restrictedScope: run {
  Protocol.rule = Proposed
  some r: cohort | one r.projection and r in reached[tick/last] and
    r.(tick/last.got) = r.projection and
    some t: Step | t.event = Deliver and t.who = r and t.piece not in r.projection
} for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step
check CrossVersion for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step expect 1
check CurrentProjection for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step
check StaleBinding for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step expect 1
check StalePermission for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step expect 1
check PartialPublication for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step expect 1
check FrozenCohort for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step
check OwnReport for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step
check NoFalseCredit for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step
check RevocationHolds for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step
check LocalNotRemote for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step
check AtomicPublish for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step
check NoFalseProgress for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step
check IdempotentFragment for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step
check ReaderNotTarget for exactly 2 Registration, exactly 2 Scope, exactly 2 Host, exactly 2 Name, exactly 2 Gen, exactly 6 Step

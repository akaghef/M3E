module multi_device
open operation_molecules
open util/ordering[Step] as ticks

// One workspace and history. One OPA1 text edit per local at most.
// A Local identifies a device, not a human. Immutable proposals serve as IDs
// via their originating Local, even if two proposals have equal values.
abstract sig Value {}
one sig Initial, X, Y extends Value {}
sig Local { op: one Molecule, proposed: one Value }
fact TextOnly { Local.op = SetField }
abstract sig Event {}
one sig Start, Edit, Miss, Interrupt, Lose, Push, Pull, Restart extends Event {}
abstract sig Receipt {}
one sig Wrote, NoOp, Rejected extends Receipt {}
abstract sig Phase {}
one sig Idle, Waiting, Unknown, Held, Accepted, Done, Conflict extends Phase {}
abstract sig Policy {}
one sig ReplayFirst, ResolveFirst extends Policy {}
one sig Protocol { policy: one Policy }

sig Step {
  event: one Event, who: lone Local,
  // Only a new Wrote changes head. book includes no-op and rejection.
  head: one Value, book: Local -> lone Receipt,
  // seen stores the prefix endpoint, not the local working store's revision.
  seen: Local -> one Step, phase: Local -> one Phase, base: Local -> lone Value
}

fun confirmed[s: Step, d: Local]: one Value { d.(s.seen).head }
fun queued[s: Step]: set Local { (s.phase).(Waiting + Unknown + Held) }
fun working[s: Step, d: Local]: one Value {
  let v = confirmed[s,d] |
    (d.(s.phase) in Waiting + Accepted or
      (d.(s.phase) = Unknown and v = d.(s.base))) => d.proposed else v
}
fun journal[s: Step]: set Step {
  { k: ticks/prevs[s] + s - ticks/first | k.head != (ticks/prev[k]).head }
}
fun written[s: Step]: set Local { journal[s].who }
fun resolve[s: Step,d: Local]: one Receipt {
  some d.(s.book) => d.(s.book) else
  (s.head = d.(s.base) => Wrote else (s.head = d.proposed => NoOp else Rejected))
}

pred transition[s,t: Step, d: Local] {
  t.who = d
  t.event != Start
  t.event = Edit implies {
    d.(s.phase) = Idle
    d.proposed != confirmed[s,d]
  }
  t.event in Push + Miss + Interrupt + Lose implies d in queued[s]
  // Miss is failure before sending. Lose is response loss after the remote transaction.
  // Interrupt has the same local symptom as Lose, without reaching the sequencer.
  // Restart retains durable state. No step sends on behalf of another device.
  let sent = t.event in Push + Lose, r = resolve[s,d] {
    t.book = (sent => s.book ++ (d -> r) else s.book)
    t.head = ((sent and no d.(s.book) and r = Wrote) => d.proposed else s.head)
    t.base = (t.event = Edit => s.base + (d -> confirmed[s,d]) else s.base)
    t.seen = (t.event = Pull => s.seen ++ (d -> s) else s.seen)
    let old = d.(s.phase),
        bad = s.head not in (d.(s.base) + d.proposed),
        // Existing replay may declare a conflict before the receipt arrives.
        fail = (old = Waiting or (old = Unknown and Protocol.policy = ReplayFirst)) and bad,
        // Held is still unresolved, displayed separately from the new prefix.
        onPull = (fail => Conflict else (old = Accepted => Done else
          (old = Unknown and Protocol.policy = ResolveFirst => Held else old))),
        onAck = (r = Rejected => Conflict else Accepted) |
      t.phase = s.phase ++ (d ->
        (t.event = Edit => Waiting else
         t.event in Lose + Interrupt => (old = Held => Held else Unknown) else
         t.event = Push => onAck else
         t.event = Pull => onPull else old))
  }
}
fact ProtocolSteps {
  let s = ticks/first {
    s.event = Start
    no s.who and no s.base and no s.book
    s.head = Initial
    s.phase = Local -> Idle
    s.seen = Local -> s
  }
  all t: Step - ticks/first | some d: Local | transition[ticks/prev[t],t,d]
}

// A pull does not reveal a no-op receipt. Preserve the original Command even
// if replay against the newer value would fail. No inference from value equality.
pred truthful {
  all s: Step, d: Local {
    d.(s.phase) = Conflict implies no d.(s.book) & (Wrote + NoOp)
    d.(s.phase) in Accepted + Done implies some d.(s.book) & (Wrote + NoOp)
    d.(s.phase) in Unknown + Held implies {
      some d.(s.base)
      some p: ticks/prevs[s] + s | p.who = d and p.event in Lose + Interrupt
    }
  }
}
assert LegacyReceipt { Protocol.policy = ReplayFirst implies truthful }
assert SafeReceipt {
  Protocol.policy = ResolveFirst implies {
    truthful
    all t: Step - ticks/first, d: Local |
      let s = ticks/prev[t] |
        d.(s.phase) in Unknown + Held and (t.who != d or t.event != Push)
        implies d.(t.phase) in Unknown + Held and d.(t.base) = d.(s.base)
  }
}
// ABA: a later edit restores the old value. Do not present the lost
// Command again as if it had happened after the later edit.
pred noEcho {
  all t: Step - ticks/first | let s = ticks/prev[t], d = t.who |
    t.event = Pull and d.(s.phase) in Unknown + Held and
      some d.(s.book) & (Wrote + NoOp) implies working[t,d] = s.head
}
assert LegacyEcho { Protocol.policy = ReplayFirst implies noEcho }
assert SafeEcho { Protocol.policy = ResolveFirst implies noEcho }
assert SingleCommit {
  all s: Step {
    (s.book).Wrote = written[s]
    all disj i,j: journal[s] | i.who != j.who
    all p: ticks/prevs[s] | p.book in s.book
  }
}
assert Prefix {
  all s: Step, d: Local {
    journal[d.(s.seen)] in journal[s]
    all p: ticks/prevs[s] | journal[d.(p.seen)] in journal[d.(s.seen)]
    d.(s.phase) = Done and d.(s.book) = Wrote implies d in written[d.(s.seen)]
  }
}
// Freeze edits. After the last manual push of every outstanding Command
// suppose each device pulls at least once. No unconditional delivery assumption.
pred drained {
  some cut: Step {
    no queued[cut]
    all t: ticks/nexts[cut] | t.event in Pull + Restart
    all d: Local | some t: ticks/nexts[cut] | t.who = d and t.event = Pull
  }
}
assert CatchUp {
  drained implies all d: Local | let s = ticks/last {
    journal[d.(s.seen)] = journal[s]
    working[s,d] = s.head
    d.(s.phase) in Idle + Done + Conflict
  }
}

// Diagnostic inputs are discovery queries. Keep the faulty policy explicit.
pred lostThenAdvanced[r: Receipt] {
  some d: Local, t: Step {
    t.event = Lose and t.who = d and d.(t.book) = r
    some k: ticks/nexts[t] | k.event = Pull and k.who = d and
      k.head not in (d.(k.base) + d.proposed) and d.((ticks/prev[k]).phase) = Unknown
  }
}
legacyWrite: run { Protocol.policy = ReplayFirst and lostThenAdvanced[Wrote] and not truthful } for exactly 3 Local, exactly 7 Step
legacyNoOp: run { Protocol.policy = ReplayFirst and lostThenAdvanced[NoOp] and not truthful } for exactly 3 Local, exactly 9 Step
retryAfterChange: run { Protocol.policy = ResolveFirst and lostThenAdvanced[Wrote] and
  some d: Local | d.(ticks/last.phase) = Accepted and some t: Step | t.who = d and t.event = Lose } for exactly 3 Local, exactly 8 Step
threeWriters: run { Protocol.policy = ResolveFirst and drained and
  (ticks/last.book)[Local] = Receipt and Miss in Step.event and Restart in Step.event } for exactly 3 Local, exactly 12 Step
disconnected: run { Protocol.policy = ResolveFirst and no queued[ticks/last] and Accepted not in Local.(ticks/last.phase) and
  some d: Local | working[ticks/last,d] != ticks/last.head } for exactly 3 Local, exactly 5 Step
safelyRefused: run { Protocol.policy = ResolveFirst and
  some d: Local | d.(ticks/last.book) = Rejected and d.(ticks/last.phase) = Conflict and
  some t: Step | t.who = d and t.event = Interrupt } for exactly 3 Local, exactly 7 Step
safeNoOp: run { Protocol.policy = ResolveFirst and lostThenAdvanced[NoOp] and
  some d: Local | d.(ticks/last.book) = NoOp and d.(ticks/last.phase) = Accepted } for exactly 3 Local, exactly 10 Step
restored: run { Protocol.policy = ResolveFirst and
  some d: Local | d.(ticks/last.phase) = Held and d.(ticks/last.book) = Wrote and
    confirmed[ticks/last,d] = d.(ticks/last.base) and noEcho } for exactly 3 Local, exactly 7 Step
check LegacyEcho for exactly 3 Local, exactly 7 Step expect 1
check SafeEcho for 3 Local, exactly 9 Step
check LegacyReceipt for exactly 3 Local, exactly 7 Step expect 1
check SafeReceipt for 3 Local, exactly 9 Step
check SingleCommit for 3 Local, exactly 8 Step
check Prefix for 3 Local, exactly 8 Step
check CatchUp for 3 Local, exactly 11 Step

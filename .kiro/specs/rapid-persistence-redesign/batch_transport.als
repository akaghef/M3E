module batch_transport
open util/ordering[Tick] as time
open util/ordering[Cmd] as queue
open operation_molecules

// FC1, FC3, FC12. One workspace. Each origin starts with a durable batch.
// Cmd is an immutable identity + payload, not the value being edited.
// A send/arrival pair can model repeated packets. The remote applies a
// Command atomically; its edit rule is abstracted by the proposed outcome.
// Each arrival is one item in a batch. There is no atomic batch commit.
sig Device {}
abstract sig Result {}
one sig WriteOK, NoChange, Denied extends Result {}
sig Cmd { by: one Device, kind: one Molecule, outcome: one Result, needs: set Cmd }
fact Origins {
  all c: Cmd | c.needs in queue/prevs[c] & c.by.~by
}
abstract sig Event {}
one sig Init, Send, Arrive, Ack, LoseReply, Offline, Resume, Revoke, Promote, Lookup extends Event {}
abstract sig Rule {}
one sig Retain, AssumeBatch, NoDedup, ForgetFence, TrustOldGrant extends Rule {}
one sig Policy { rule: one Rule }
sig Tick {
  event: one Event, device: lone Device, item: lone Cmd,
  up, permitted: set Device,
  // No migration of an old in-flight request to a new history.
  // The switch retires old grants. A transferred receipt can only be read.
  switched: set Device,
  sent, known, inflight, replies, transferred: set Cmd,
  executed: set Tick
}
fun book[s: Tick]: set Cmd { s.executed.item }
fun pending[s: Tick]: set Cmd { Cmd - s.known }
fun unknown[s: Tick]: set Cmd { s.sent - s.known }
fun ready[s: Tick]: set Cmd {
  { c: pending[s] | c.needs in s.known - outcome.Denied }
}
pred nextTick[s,t: Tick] {
  t.event != Init
  t.event in Send + Arrive + Ack + LoseReply + Lookup iff one t.item
  t.event != Promote iff one t.device
  some t.item implies t.device = t.item.by
  let c = t.item, d = t.device, e = t.event {
    e = Offline implies d in s.up
    e = Resume implies d not in s.up
    e = Revoke implies d in s.permitted
    e = Promote implies no s.switched
    e = Send implies c in ready[s] and d in s.up & s.permitted and no s.switched
    e = Arrive implies c in s.inflight
    e in Ack + LoseReply implies c in s.replies
    e = Ack implies d in s.up
    e = Lookup implies c in unknown[s] and d in s.up
    t.up = (e = Offline => s.up - d else e = Resume => s.up + d else s.up)
    t.permitted = (e = Revoke => s.permitted - d else s.permitted)
    t.switched = (e = Promote => Device else s.switched)
    e = Promote implies t.transferred in book[s]
    e != Promote implies t.transferred = s.transferred
    t.sent = (e = Send => s.sent + c else s.sent)
    // A duplicate of the same packet may still be in flight after reception.
    e = Arrive implies (t.inflight = s.inflight or t.inflight = s.inflight - c)
    e != Arrive implies t.inflight = (e = Send => s.inflight + c else s.inflight)
    let valid = (no s.switched or Policy.rule = ForgetFence) and
          (d in s.permitted or Policy.rule = TrustOldGrant),
        respond = e = Arrive and valid,
        first = (c not in book[s] or Policy.rule = NoDedup or
          (Policy.rule = ForgetFence and some s.switched and c not in s.transferred)),
        confirmed = (e = Ack and no s.switched and d in s.permitted) or
          (e = Lookup and d in s.permitted and
           (no s.switched => c in book[s] else c in s.transferred)) {
      t.executed = (respond and first => s.executed + t else s.executed)
      // One observed copy does not exclude another reply in transit.
      e = Ack implies (t.replies = s.replies or t.replies = s.replies - c)
      e != Ack implies t.replies = (respond => s.replies + c else
        e = LoseReply => s.replies - c else s.replies)
      t.known = (confirmed => s.known + (Policy.rule = AssumeBatch => d.~by else c) else s.known)
    }
  }
}
fact Trace {
  let s = time/first {
    s.event = Init
    no s.item + s.device + s.sent + s.known + s.executed + s.switched + s.replies + s.inflight + s.transferred
    s.up = Device
    s.permitted = Device
  }
  all t: Tick - time/first | nextTick[time/prev[t],t]
}
pred unique { all disj a,b: time/last.executed | a.item != b.item }
pred evidence { all s: Tick | s.known in book[s] }
pred eligible {
  all t: time/last.executed | let s = time/prev[t] |
    no s.switched and t.device in s.permitted
}
assert BatchAck { Policy.rule = AssumeBatch implies evidence }
assert WithoutDedup { Policy.rule = NoDedup implies unique }
assert OldPacket { Policy.rule = ForgetFence implies eligible }
assert OldPermission { Policy.rule = TrustOldGrant implies eligible }
assert SafeTransport {
  Policy.rule = Retain implies {
    unique and evidence and eligible
    all t: Tick - time/first | let s = time/prev[t] {
      s.known in t.known
      t.known - s.known in t.item
      t.event = Send implies t.item.needs in book[s] - outcome.Denied
      t.event = Lookup implies t.executed = s.executed
      some s.switched implies t.known - s.known in s.transferred
      t.device not in s.permitted implies t.known = s.known
    }
  }
}
partialBatch: run { Policy.rule = Retain and
  some s: Tick, disj a,b,c: Cmd | {
    a.by = b.by and b.by = c.by
    a in s.known and b in unknown[s] & book[s] and c not in s.sent
    b in c.needs and c not in ready[s]
    a.outcome = WriteOK and b.outcome = WriteOK
    some (ready[s] - s.sent - c) & a.by.~by
    LoseReply in (time/prevs[s]+s).event
  }
} for exactly 1 Device, exactly 4 Cmd, exactly 7 Tick
dependentReleased: run { Policy.rule = Retain and
  some disj a,b: Cmd, i,j,k: Tick {
    a in b.needs and a.outcome = NoChange
    i.event = LoseReply and i.item = a and b not in ready[i]
    j.event = Lookup and a in j.known
    k.event = Send and k.item = b
    time/lt[i,j] and time/lt[j,k]
  }
} for exactly 1 Device, exactly 2 Cmd, exactly 6 Tick
lostRevokedAndSwitched: run { Policy.rule = Retain and
  some c: Cmd, i,j,k,l,m: Tick {
    i.event = LoseReply and i.item = c and c.outcome = WriteOK
    j.event = Revoke and j.device = c.by
    k.event = Promote and c in k.transferred
    l.event = Arrive and l.item = c
    m.event = Lookup and m.item = c and c in unknown[m]
    time/lt[i,j] and time/lt[j,k] and time/lt[k,l] and time/lt[l,m]
  }
} for exactly 2 Device, exactly 2 Cmd, exactly 8 Tick
duplicateReply: run { Policy.rule = Retain and
  some disj a,b: Cmd, i,j,k: Tick {
    a.kind = Group and b.kind = Dissolve and a in b.needs
    a.outcome = WriteOK and b.outcome = WriteOK
    i.event = Ack and i.item = a
    j.event = Ack and j.item = b
    k.event = Ack and k.item = a
    time/lt[i,j] and time/lt[j,k]
    j.known = k.known and j.executed = k.executed
  }
} for exactly 1 Device, exactly 2 Cmd, exactly 8 Tick
reordered: run { Policy.rule = Retain and
  some disj a,b: Cmd, i,j,k,l: Tick {
    i.item = a and j.item = b and i.device = j.device
    k.item = b and l.item = a
    i.event = Send and j.event = Send and k.event = Ack and l.event = Ack
    time/lt[i,j] and time/lt[j,k] and time/lt[k,l]
  }
} for exactly 1 Device, exactly 2 Cmd, exactly 7 Tick
lostAcrossSwitch: run { Policy.rule = Retain and
  some c: Cmd | c in unknown[time/last] & book[time/last] and
    c.outcome = WriteOK and c not in time/last.transferred and
    some i,j,k,l: Tick {
      i.event = LoseReply and j.event = Promote and k.event = Arrive and l.event = Lookup
      i.item = c and k.item = c and l.item = c
      time/lt[i,j] and time/lt[j,k] and time/lt[k,l]
    }
} for exactly 2 Device, exactly 2 Cmd, exactly 7 Tick
otherDeviceProgress: run { Policy.rule = Retain and
  some disj a,b: Cmd, i,j,k,l: Tick {
    a.by != b.by
    i.event = Offline and i.device = a.by and a in unknown[i]
    j.event = Revoke and j.device = i.device
    k.event = Resume and k.device = i.device
    l.event = Arrive and l.item = a and a not in book[l]
    b in k.known - i.known and b.outcome = WriteOK
    time/lt[i,j] and time/lt[j,k] and time/lt[k,l]
  }
} for exactly 2 Device, exactly 2 Cmd, exactly 9 Tick
recoveredProof: run { Policy.rule = Retain and some time/last.switched and
  time/last.event = Lookup and some time/last.known - time/prev[time/last].known
} for exactly 2 Device, exactly 2 Cmd, exactly 6 Tick
check BatchAck for 2 Device, exactly 3 Cmd, exactly 4 Tick expect 1
check WithoutDedup for 2 Device, exactly 2 Cmd, exactly 4 Tick expect 1
check OldPacket for 2 Device, exactly 2 Cmd, exactly 4 Tick expect 1
check OldPermission for 2 Device, exactly 2 Cmd, exactly 4 Tick expect 1
check SafeTransport for 3 Device, exactly 3 Cmd, exactly 8 Tick

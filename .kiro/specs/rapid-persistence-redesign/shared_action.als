module shared_action
open util/ordering[Step] as tick

// One displayed request, one original version; a terminal decision consumes it.
// Each screen can submit one distinct reply. Delivery is outside the ledger.
// Compare the observed split with a proposal for effects that require uniqueness.
sig Screen {}
abstract sig Mode {}
one sig DeliverFirst, ReserveFirst extends Mode {}
one sig Protocol { mode: one Mode }
abstract sig Event {}
one sig Init, Send, Decide, Snapshot, Arrive, Close, Reconnect extends Event {}
sig Step {
  event: one Event, who: lone Screen,
  winner: lone Screen, sent: set Screen,
  // A pending snapshot can be in flight when a close is processed.
  inFlight, visible, closed: set Screen
}
fact Steps {
  let s = tick/first {
    s.event = Init
    no s.who + s.winner + s.sent + s.inFlight + s.closed
    s.visible = Screen
  }
  all t: Step - tick/first | let s = tick/prev[t], d = t.who {
    one d and t.event != Init
    t.event = Snapshot implies no s.winner
    t.event = Arrive implies d in s.inFlight
    t.event = Close implies some s.winner
    t.event = Send implies {
      d not in s.sent
      Protocol.mode = DeliverFirst implies d in s.visible
      Protocol.mode = ReserveFirst implies s.winner = d
    }
    t.event = Decide implies {
      Protocol.mode = DeliverFirst implies d in s.sent
      Protocol.mode = ReserveFirst implies d in s.visible
    }
    // Compare-and-set the original version. Retries and losing attempts
    // leave the first outcome intact. Close/refresh do not send anything.
    t.winner = (t.event = Decide and no s.winner => d else s.winner)
    t.sent = (t.event = Send => s.sent + d else s.sent)
    t.inFlight = (t.event = Snapshot => s.inFlight + d else
      t.event = Arrive => s.inFlight - d else s.inFlight)
    let terminal = t.event = Close or (t.event = Reconnect and some s.winner) {
      t.closed = (terminal => s.closed + d else s.closed)
      t.visible = (terminal => s.visible - d else
        t.event = Arrive and d not in s.closed => s.visible + d else s.visible)
    }
  }
}
assert LedgerAlone { Protocol.mode = DeliverFirst implies all s: Step | lone s.sent }
assert ReservedEffect { Protocol.mode = ReserveFirst implies all s: Step | s.sent in s.winner }
assert Finality {
  all s: Step, t: tick/nexts[s] {
    s.winner in t.winner
    no s.closed & t.visible
    t.event = Reconnect and some s.winner implies t.who not in t.visible
  }
}
twoReplies: run { Protocol.mode = DeliverFirst and some tick/last.winner and
  #tick/last.sent = 2 and #Decide.~event = 2 } for exactly 3 Screen, exactly 5 Step
laggingDisplay: run { Protocol.mode = ReserveFirst and one tick/last.sent and
  some tick/last.closed and some tick/last.visible } for exactly 3 Screen, exactly 5 Step
lateSnapshot: run { some t: Step | t.event = Arrive and t.who in tick/prev[t].closed } for exactly 3 Screen, exactly 6 Step
check LedgerAlone for 3 Screen, exactly 5 Step expect 1
check ReservedEffect for 4 Screen, exactly 8 Step
check Finality for 4 Screen, exactly 8 Step

module remote_fence
open util/ordering[Step] as tick

// Two generations of one workspace. A partition may leave the old remote
// reachable by old locals. Reboot restores a process, not a revoked grant.
abstract sig Generation {}
one sig Old, New extends Generation {}
sig Local { bound: one Generation }
abstract sig Event {}
one sig Init, Stop, Boot, Fence, Promote, Request extends Event {}
abstract sig Rule {}
one sig TupleOnly, StoppedOnce, DurableFence, RetiredStorage extends Rule {}
one sig Switch { rule: one Rule }
sig Step {
  event: one Event, live, granted: set Generation,
  sender: lone Local, destination: lone Generation, committed: lone Generation
}

fact Steps {
  let s = tick/first {
    s.event = Init
    s.live = Old
    s.granted = Old
    no s.sender + s.destination + s.committed
  }
  all t: Step - tick/first | let s = tick/prev[t] {
    t.event != Init
    t.event = Stop implies Old in s.live
    t.event = Boot implies Old not in s.live
    // Alternative for a planned transfer: irrevocably detach the old
    // writer from its storage while stopped. This is stronger than a stop.
    Switch.rule = RetiredStorage implies {
      t.event = Fence implies Old not in s.live
      t.event = Boot implies Old in s.granted
    }
    // Fence abstracts an independently enforced, durable loss of write
    // authority at the commit boundary. It is not a timeout or an observation.
    t.event = Fence implies Old in s.granted
    t.event = Promote implies {
      New not in s.granted
      Switch.rule = StoppedOnce implies Old not in s.live
      Switch.rule in DurableFence + RetiredStorage implies Old not in s.granted
    }
    t.live = (t.event = Stop => s.live - Old else
      t.event = Boot => s.live + Old else
      t.event = Promote => s.live + New else s.live)
    t.granted = (t.event = Fence => s.granted - Old else
      t.event = Promote => s.granted + New else s.granted)
    t.event = Request iff some t.sender
    t.event = Request iff some t.destination
    t.committed = t.sender.bound & t.destination & s.live & s.granted
  }
}
pred exclusive {
  all s: Step | New in s.granted implies no (tick/nexts[s]).committed & Old
}
assert MatchingTuple { Switch.rule = TupleOnly implies exclusive }
assert OneStop { Switch.rule = StoppedOnce implies exclusive }
assert NoOldWriter {
  Switch.rule = DurableFence implies {
    exclusive
    all s: Step | lone s.granted
  }
}
assert RetiredCannotReturn {
  Switch.rule = RetiredStorage implies {
    exclusive
    all s: Step | New in s.granted implies Old not in s.live
  }
}
retireThenPromote: run { Switch.rule = RetiredStorage and
  some s: Step | s.event = Promote and Old in (tick/prevs[s]).committed and
    New in (tick/nexts[s]).committed
} for exactly 3 Local, exactly 6 Step
check RetiredCannotReturn for 4 Local, exactly 8 Step
assert Misrouted {
  all s: Step | s.event = Request and s.destination != s.sender.bound implies no s.committed
}
splitBrain: run { Switch.rule = TupleOnly and
  some s: Step | s.event = Promote and (tick/nexts[s]).committed = Generation } for exactly 3 Local, exactly 4 Step
restartAfterFence: run { Switch.rule = DurableFence and
  some s: Step | s.event = Promote and Boot in (tick/nexts[s]).event and
    New in (tick/nexts[s]).committed and
    some t: tick/nexts[s] | t.destination = Old and t.sender.bound = Old and Old in t.live and no t.committed } for exactly 3 Local, exactly 7 Step
check MatchingTuple for 3 Local, exactly 4 Step expect 1
check OneStop for 3 Local, exactly 5 Step expect 1
check NoOldWriter for 4 Local, exactly 8 Step
check Misrouted for 4 Local, exactly 8 Step

module operation_sync
open molecule_examples
open selection
open util/ordering[Step] as ticks

// FC2: deliver, redeliver and Undo one gallery molecule across one remote.
// operation_molecules / molecule_examples supply the 14 kinds, their atoms
// and the before/after cell footprints. selection supplies admission:
// structural kinds commit top-level roots, one Command for the whole set.
// undo.als is not opened: it declares its own Cell and Value. The evidence
// rule below is that module's authorized/AllOrNothing rule on gallery cells.
//
// Abstracted: one home Command and one peer interference per trace (a longer
// push is FC1). AtMoved/AtDeleted record that one hot cell of the footprint
// was moved or removed; the other cells stay at the pre-interference gallery
// image. Aba is the end of b→c→b, not the middle value. One scope, no clock,
// no sibling-key renumbering, no second remote. Node identity is only the
// selection tree; the payload is the gallery footprint of the admitted kind.

abstract sig Device {}
one sig Home, Peer extends Device {}
abstract sig Outcome {}
one sig Wrote, NoOp, Rejected extends Outcome {}
abstract sig Event {}
one sig Start, Deliver, Redeliver, Interfere, DoUndo extends Event {}
abstract sig Phase {}
one sig AtPrior, AtMine, AtMoved, AtDeleted extends Phase {}
abstract sig Interference {}
one sig Move, DeleteNode, PeerFirst, Aba, Disjoint extends Interference {}
abstract sig Policy {}
one sig Naive, Safe extends Policy {}
one sig Protocol { policy: one Policy }
one sig Remote { act: one Interference, cell: one Cell, value: lone Value }
one sig Gallery { prior, post: Cell -> lone Value, atoms: Int -> Atom }

sig Step {
  event: one Event,
  who: lone Device,
  book: lone Outcome,
  phase: one Phase,
  evidence: lone Device,
  undone: set Cell
}

fun kind: one Molecule { Request.op }
// Cells whose gallery pair actually changes. Absence is part of the pair.
fun touched[m: Molecule]: set Cell {
  ((m.observed) - expected[m] + (expected[m] - m.observed)).Value
}

fact GalleryImage {
  Gallery.prior = kind.observed
  Gallery.post = expected[kind]
  Gallery.atoms = kind.expansion
}
fact RemoteShape {
  Remote.act in Move + DeleteNode + PeerFirst + Aba implies Remote.cell in touched[kind]
  Remote.act = Disjoint implies Remote.cell not in touched[kind]
  Remote.act = Move implies {
    one Remote.value
    not Remote.value in Remote.cell.(kind.observed + expected[kind])
  } else no Remote.value
}

pred unchanged[p, s: Step] {
  s.book = p.book and s.phase = p.phase and s.evidence = p.evidence and no s.undone
}
// First evaluation only. A stored receipt is never an input (R7.1, R4.5).
pred casDeliver[p, s: Step] {
  no s.undone
  (
    no Request.accepted and
    s.book = Rejected and s.phase = p.phase and s.evidence = p.evidence
  ) or (
    some Request.accepted and p.phase = AtPrior and
    s.book = Wrote and s.phase = AtMine and s.evidence = Home
  ) or (
    some Request.accepted and p.phase = AtMine and p.evidence = Peer and
    s.book = NoOp and s.phase = AtMine and s.evidence = Peer
  ) or (
    some Request.accepted and p.phase in AtMoved + AtDeleted and
    s.book = Rejected and s.phase = p.phase and no s.evidence
  )
}
pred interfere[p, s: Step] {
  s.book = p.book and no s.undone
  (
    Remote.act = Disjoint and s.phase = p.phase and s.evidence = p.evidence
  ) or (
    Remote.act = PeerFirst and p.phase = AtPrior and no p.evidence and
    s.phase = AtMine and s.evidence = Peer
  ) or (
    Remote.act = Aba and p.book = Wrote and p.evidence = Home and p.phase = AtMine and
    s.phase = AtMine and s.evidence = Peer
  ) or (
    Remote.act = Move and p.phase in AtPrior + AtMine and
    s.phase = AtMoved and no s.evidence
  ) or (
    Remote.act = DeleteNode and p.phase in AtPrior + AtMine and
    s.phase = AtDeleted and no s.evidence
  )
}
// Undo restores kind.observed on the touched cells only when Home still
// owns the after image. A peer move, deletion, ABA end state or no-op does not.
pred safeUndo[p, s: Step] {
  s.book = p.book
  (p.book = Wrote and p.evidence = Home and p.phase = AtMine)
    implies (s.phase = AtPrior and no s.evidence and s.undone = touched[kind])
    else (s.phase = p.phase and s.evidence = p.evidence and no s.undone)
}
// Deliberately weak: a matching after image, or any stored Wrote, restores
// the prior footprint and drops the peer's move or deletion with it.
pred blindUndo[p, s: Step] {
  s.book = p.book
  (p.phase = AtMine or (p.book = Wrote and p.phase != AtPrior))
    implies (s.phase = AtPrior and no s.evidence and s.undone = touched[kind])
    else unchanged[p, s]
}
pred transition[p, s: Step] {
  s.event in Deliver + Redeliver + DoUndo implies s.who = Home
  s.event = Interfere implies s.who = Peer
  s.event = Deliver implies casDeliver[p, s]
  s.event = Redeliver implies some p.book and (
    (Protocol.policy = Safe and unchanged[p, s]) or
    (Protocol.policy = Naive and casDeliver[p, s]))
  s.event = Interfere implies interfere[p, s]
  s.event = DoUndo implies some p.book and (
    (Protocol.policy = Safe and safeUndo[p, s]) or
    (Protocol.policy = Naive and blindUndo[p, s]))
}
fact Skeleton {
  let s0 = ticks/first {
    s0.event = Start
    no s0.who and no s0.book and no s0.evidence and no s0.undone
    s0.phase = AtPrior
  }
  all s: Step - ticks/first | transition[ticks/prev[s], s]
  all e: Event - Start | one event.e
}

pred admitted[m: Molecule] {
  Protocol.policy = Safe and Remote.act = Disjoint and kind = m and some Request.accepted
  some s: Step | s.event = Deliver and s.book = Wrote and s.phase = AtMine and s.evidence = Home
  some Gallery.atoms and some (Gallery.prior - Gallery.post) + (Gallery.post - Gallery.prior)
}

// --- witnesses: every kind, then interference / undo / no-op ----------------
reachSetField: run { admitted[SetField] } for exactly 5 Step, exactly 3 Node, 4 Int
reachCreate: run { admitted[Create] } for exactly 5 Step, exactly 3 Node, 4 Int
reachDelete: run { admitted[Delete] and #Request.accepted = 2 } for exactly 5 Step, exactly 3 Node, 4 Int
reachReorder: run { admitted[Reorder] and #Request.accepted = 2 } for exactly 5 Step, exactly 3 Node, 4 Int
reachReparent: run { admitted[Reparent] and #Request.accepted = 2 } for exactly 5 Step, exactly 3 Node, 4 Int
reachGroup: run { admitted[Group] and #Request.accepted = 2 } for exactly 5 Step, exactly 3 Node, 4 Int
reachDissolve: run { admitted[Dissolve] } for exactly 5 Step, exactly 3 Node, 4 Int
reachSplit: run { admitted[Split] and #Request.accepted = 2 } for exactly 5 Step, exactly 3 Node, 4 Int
reachJoin: run { admitted[Join] } for exactly 5 Step, exactly 3 Node, 4 Int
reachScopen: run { admitted[Scopen] and one Request.picked } for exactly 5 Step, exactly 3 Node, 4 Int
reachUnscopen: run { admitted[Unscopen] and one Request.picked } for exactly 5 Step, exactly 3 Node, 4 Int
reachLink: run { admitted[Link] } for exactly 5 Step, exactly 3 Node, 4 Int
reachUnlink: run { admitted[Unlink] } for exactly 5 Step, exactly 3 Node, 4 Int
reachRelink: run { admitted[Relink] } for exactly 5 Step, exactly 3 Node, 4 Int

validUndo: run {
  admitted[Create]
  some u: Step {
    u.event = DoUndo and u.phase = AtPrior and u.book = Wrote and u.undone = touched[kind]
    (ticks/prev[u]).evidence = Home and (ticks/prev[u]).phase = AtMine
  }
} for exactly 5 Step, exactly 3 Node, 4 Int

competingMove: run {
  Protocol.policy = Safe and Remote.act = Move and kind = Reparent and some Request.accepted
  some d: Step | d.event = Deliver and d.book = Rejected and d.phase = AtMoved and no d.undone
} for exactly 5 Step, exactly 3 Node, 4 Int

undoAfterMove: run {
  Protocol.policy = Safe and Remote.act = Move and kind = Reorder and #Request.accepted = 2
  some u: Step | u.event = DoUndo and u.book = Wrote and u.phase = AtMoved and no u.undone
  some r: Step | r.event = Redeliver and r.book = Wrote and r.phase = AtMoved
} for exactly 5 Step, exactly 3 Node, 4 Int

redeliverAfterDelete: run {
  Protocol.policy = Safe and Remote.act = DeleteNode and kind = Delete and #Request.accepted = 2
  some u: Step | u.event = DoUndo and u.book = Wrote and u.phase = AtDeleted and no u.undone
  some r: Step | r.event = Redeliver and r.book = Wrote and r.phase = AtDeleted
} for exactly 5 Step, exactly 3 Node, 4 Int

peerNoOp: run {
  Protocol.policy = Safe and Remote.act = PeerFirst and kind = SetField and some Request.accepted
  some d: Step | d.event = Deliver and d.book = NoOp and d.evidence = Peer and d.phase = AtMine
  some u: Step | u.event = DoUndo and u.book = NoOp and u.phase = AtMine and no u.undone
} for exactly 5 Step, exactly 3 Node, 4 Int

abaRefusesUndo: run {
  Protocol.policy = Safe and Remote.act = Aba and kind = Relink and some Request.accepted
  some u: Step | u.event = DoUndo and u.book = Wrote and u.phase = AtMine and u.evidence = Peer and no u.undone
} for exactly 5 Step, exactly 3 Node, 4 Int

// --- safe: no counterexample. Weak rules are marked expect 1. ---------------
assert SafeReceipt {
  Protocol.policy = Safe implies {
    all s: Step | s.event = Redeliver implies
      s.book = (ticks/prev[s]).book and s.phase = (ticks/prev[s]).phase and
      s.evidence = (ticks/prev[s]).evidence
    all s: Step - ticks/first | (ticks/prev[s]).book in s.book
  }
}
assert SafeUndo {
  Protocol.policy = Safe implies {
    all s: Step | s.event = DoUndo and s.phase != (ticks/prev[s]).phase implies {
      (ticks/prev[s]).book = Wrote
      (ticks/prev[s]).evidence = Home
      (ticks/prev[s]).phase = AtMine
      s.phase = AtPrior and no s.evidence and s.undone = touched[kind]
    }
    all s: Step | s.event = DoUndo and (ticks/prev[s]).book = NoOp implies
      s.phase = (ticks/prev[s]).phase and s.evidence = (ticks/prev[s]).evidence and no s.undone
    all s: Step | let p = ticks/prev[s] |
      s.event = DoUndo and (p.phase in AtMoved + AtDeleted or p.evidence = Peer)
      implies s.phase = p.phase and no s.undone
    lone s: Step | s.evidence = Home and s.phase = AtMine and (ticks/prev[s]).phase = AtPrior
  }
}
assert WholeCommandConflict {
  Protocol.policy = Safe implies all s: Step |
    s.event = Deliver and some Request.accepted and
    (ticks/prev[s]).phase in AtMoved + AtDeleted implies
      s.book = Rejected and s.phase = (ticks/prev[s]).phase
}
// The step that enters the after image under Wrote publishes every atom of
// the gallery expansion and no proper prefix (R4.3). One receipt covers the
// admitted roots from selection.als; later steps may still store that receipt.
assert GroupedAtomicity {
  all s: Step - ticks/first |
    (s.book = Wrote and s.phase = AtMine and (ticks/prev[s]).phase != AtMine) implies {
      some Request.accepted and some kind.expansion
      Gallery.post = prefix[kind, #(kind.expansion)]
      all i: Int | (0 <= i and i < #(kind.expansion)) implies prefix[kind, i] != Gallery.post
      kind in structural implies Request.accepted = top[Request.picked]
    }
}
// Naive redelivery evaluates CAS again: a later move becomes a false
// conflict, and Undo then redelivery applies the same delta twice.
assert NaiveReplay {
  Protocol.policy = Naive implies {
    all s: Step | s.event = Redeliver implies
      s.book = (ticks/prev[s]).book and s.phase = (ticks/prev[s]).phase
    all s: Step - ticks/first | (ticks/prev[s]).book in s.book
  }
}
// Blind Undo rolls a peer move, deletion or no-op/ABA image back to prior.
assert BlindUndo {
  Protocol.policy = Naive implies all s: Step |
    let p = ticks/prev[s] |
      s.event = DoUndo and (p.evidence = Peer or p.phase in AtMoved + AtDeleted)
      implies s.phase = p.phase and no s.undone
}

check SafeReceipt for exactly 5 Step, exactly 3 Node, 4 Int
check SafeUndo for exactly 5 Step, exactly 3 Node, 4 Int
check WholeCommandConflict for exactly 5 Step, exactly 3 Node, 4 Int
check GroupedAtomicity for exactly 5 Step, exactly 3 Node, 4 Int
check NaiveReplay for exactly 5 Step, exactly 3 Node, 4 Int expect 1
check BlindUndo for exactly 5 Step, exactly 3 Node, 4 Int expect 1

module tree_edits
open operation_molecules

sig Node {}
one sig Root extends Node {}
// OPA1, OPA2, OPA6 (one leaf), OPA8 (one parent edge).

abstract sig Actor {
  op: one Molecule,
  target: one Node,
  dest: lone Node
}
one sig Human, AI extends Actor {}

abstract sig State {
  live: set Node,
  parent: Node -> lone Node,
  text: Node -> lone Actor
}
one sig Base, Mid, End extends State {}

pred tree[s: State] {
  Root in s.live
  s.parent in (s.live - Root) -> s.live
  all n: s.live - Root | one n.(s.parent) and Root in n.^(s.parent)
  s.text in s.live -> Actor
}

// An ordinary move reads the current ancestry, not just the initial tree.
pred enabled[s: State, a: Actor] {
  let x = a.target, d = a.dest {
    a.op = Create implies (x not in s.live and d in s.live)
    a.op = Delete implies (x in s.live - Root and no (s.parent).x
      and x.(s.parent) = x.(Base.parent) and x.(s.text) = x.(Base.text))
    a.op = Reparent implies (x in s.live - Root and d in s.live and x not in d.*(s.parent))
    a.op = SetField implies (x in s.live and x.(s.text) = x.(Base.text))
  }
}

pred applyEdit[s, t: State, a: Actor] {
  let x = a.target {
    t.live = (a.op = Create => s.live + x else
              a.op = Delete => s.live - x else s.live)
    t.parent = (a.op = SetField => s.parent else (s.parent - x->Node) + x->a.dest)
    t.text = (a.op = SetField => s.text ++ x->a else s.text - (Node - t.live)->Actor)
  }
}

fact Concurrent {
  tree[Base]
  no Base.text
  all a: Actor {
    a.op in SetField + Create + Delete + Reparent
    (a.op in Create + Reparent) iff one a.dest
    a.op = Reparent implies a.dest != a.target.(Base.parent)
    enabled[Base, a]
  }
  // Two different commands, without identifier collisions or duplicate moves.
  Human.op = AI.op and Human.target = AI.target implies
    (Human.op = SetField or (Human.op = Reparent and Human.dest != AI.dest))
  applyEdit[Base, Mid, Human]
  enabled[Mid, AI] => applyEdit[Mid, End, AI] else {
    End.live = Mid.live
    End.parent = Mid.parent
    End.text = Mid.text
  }
}

pred moves { Human.op = Reparent and AI.op = Reparent }
pred cycle { moves and not enabled[Mid, AI] }
pred overwrite { moves and Human.target = AI.target }
pred race { Human.op = SetField and AI.op = SetField and Human.target = AI.target }

directCycle: run { cycle and Human.target = AI.dest and AI.target = Human.dest } for 3
indirectCycle: run { cycle and Human.target != AI.dest and AI.target != Human.dest } for 5
lastMove: run { overwrite } for 4
parallelMoves: run { moves and Human.target != AI.target and enabled[Mid, AI] } for 4
editConflict: run { race } for 3
moveAndEdit: run { Human.op = Reparent and AI.op = SetField and Human.target = AI.target } for 3
deleteThenInsert: run { Human.op = Delete and AI.op = Create and Human.target = AI.dest } for 3
insertThenDelete: run { Human.op = Create and AI.op = Delete and Human.dest = AI.target } for 3
moveThenDelete: run { Human.op = Reparent and AI.op = Delete and Human.target = AI.target } for 3
editThenDelete: run { Human.op = SetField and AI.op = Delete and Human.target = AI.target } for 3
twoDeletes: run { Human.op = Delete and AI.op = Delete } for 3
twoInserts: run { Human.op = Create and AI.op = Create and Human.dest != AI.dest } for 4
insertAndMove: run { Human.op = Create and AI.op = Reparent and Human.dest = AI.target } for 4
insertAndEdit: run { Human.op = Create and AI.op = SetField and Human.dest = AI.target } for 3

deleteThenMove: run { Human.op = Delete and AI.op = Reparent and Human.target = AI.target } for 3
deleteThenEdit: run { Human.op = Delete and AI.op = SetField and Human.target = AI.target } for 3
editThenMove: run { Human.op = SetField and AI.op = Reparent and Human.target = AI.target } for 3
moveThenInsert: run { Human.op = Reparent and AI.op = Create and AI.dest = Human.target } for 4
editThenInsert: run { Human.op = SetField and AI.op = Create and AI.dest = Human.target } for 3
sharedParent: run { Human.op = Create and AI.op = Create and Human.dest = AI.dest } for 3

assert TreePreserved { tree[Mid] and tree[End] }
assert LastValidMoveWins { overwrite implies AI.target.(End.parent) = AI.dest }
assert TextProtected { race implies AI.target.(End.text) = Human }
check TreePreserved for 5
check LastValidMoveWins for 5
check TextProtected for 5

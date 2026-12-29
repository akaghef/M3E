module selection
open operation_molecules
open util/ordering[Node] as ord

// A single visible scope. ord is map preorder, independent of click order.
// The children of a subtree form a contiguous interval.
sig Node { parent: lone Node }
one sig Request {
  op: one Molecule,
  picked: some Node,
  dest: one Node,
  roots: set Node,
  accepted: set Node
}
fun root: Node { ord/first }
fact Preorder {
  no root.parent
  all n: Node - root | one n.parent and ord/lt[n.parent,n]
  all n, x, y: Node | n in y.^parent and ord/lt[n,x] and ord/lt[x,y] implies n in x.^parent
}

fun structural: set Molecule { Group + Delete + Reorder + Reparent + Split }
fun top[p: set Node]: set Node { { n: p | no n.^parent & p } }
pred legal {
  let m = Request.op, p = Request.picked, r = Request.roots {
    m in Scopen + Unscopen implies one p
    m in Delete + Group + Reorder + Reparent implies root not in p
    m in Group + Reorder implies one r.parent
    m = Group implies #r >= 2
    m = Reparent implies no Request.dest.*parent & r
  }
}

fact Select {
  Request.roots = (Request.op in structural => top[Request.picked] else Request.picked)
  Request.accepted = (legal => Request.roots else none)
}
assert CoverExactlyOnce {
  Request.op in structural implies {
    all n: Request.picked | one n.*parent & Request.roots
    no Request.roots & Request.roots.^parent
    Request.roots.*~parent = Request.picked.*~parent
  }
}
assert OneCommand {
  let p = Request.picked, kept = Request.accepted, m = Request.op {
    some kept implies {
      m in Group + Reorder implies all a,b: kept | a.parent = b.parent
      m = Reparent implies Request.dest not in p.*~parent
      m in Scopen + Unscopen implies one kept
      m not in structural implies kept = p
    }
    no kept or kept = Request.roots
  }
}

// The selected sequence uses the restriction of preorder to the top-level roots.
fun nextPicked: Node -> Node {
  {a,b: Request.accepted | ord/lt[a,b] and no n: Request.accepted | ord/lt[a,n] and ord/lt[n,b]}
}
assert StableBlock {
  all a: Request.accepted | lone a.nextPicked and lone nextPicked.a
  all a,b: Request.accepted | ord/lt[a,b] iff b in a.^nextPicked
}

nestedSelection: run { Request.op = Reparent and #Request.picked = 3 and
  #Request.accepted = 2 and some n: Request.picked |
    n.parent not in Request.picked and some n.parent.parent & Request.picked } for 6
twoRoots: run { Request.op = Group and #Request.accepted = 2 } for 6
mixedParents: run { Request.op = Group and #Request.roots = 2 and
  root not in Request.picked and #Request.roots.parent = 2 } for 6
wouldCycle: run { Request.op = Reparent and #Request.roots = 2 and
  root not in Request.picked and Request.dest not in Request.picked and
  some Request.dest.^parent & Request.roots } for 6
selectAllFields: run { Request.op = SetField and some Request.picked & Request.picked.^parent } for 6
multiScope: run { Request.op = Scopen and #Request.picked = 2 } for 6
check CoverExactlyOnce for 6
check OneCommand for 6
check StableBlock for 6

module operation_molecules

// M3E 操作の分子：Before / After 一覧 (2026-12-26).
// Each column of expansion is an example from the gallery, not a maximum arity.
// set is a keyword in Alloy. "SetField" includes text, position and endpoints.
abstract sig Molecule {}
one sig SetField, Create, Delete, Reorder, Reparent, Group, Dissolve,
        Split, Join, Scopen, Unscopen, Link, Unlink, Relink extends Molecule {}
abstract sig Atom {}
one sig Write, AddNode, DropLeaf, OpenScope, CloseScope, AddLink, DropLink extends Atom {}

// Inverse operation kinds. Undo restores the recorded delta, not just this kind.
fun opposite: Molecule -> Molecule {
  let pairs = Create->Delete + Group->Dissolve + Split->Join +
              Scopen->Unscopen + Link->Unlink |
    pairs + ~pairs + ((SetField + Reorder + Reparent + Relink) <: iden)
}

fun invert: Atom -> Atom {
  let pairs = AddNode->DropLeaf + OpenScope->CloseScope + AddLink->DropLink |
    pairs + ~pairs + Write->Write
}

// ATB1..ATB7. Selection sizes match the gallery. OPA6 deletes two
// branches of two nodes, without incident links. OPA9 splits four items.
fun expansion: Molecule -> Int -> Atom {
    SetField->0->Write
  + Create->0->AddNode
  + Delete->(0 + 1 + 2 + 3)->DropLeaf
  + (Reorder + Reparent)->(0 + 1)->Write
  + Group->0->AddNode + Group->(1 + 2)->Write
  + Dissolve->(0 + 1)->Write + Dissolve->2->DropLeaf
  + Split->0->Write + Split->(1 + 2 + 3 + 4)->AddNode
  + Join->(0 + 1 + 2 + 3)->DropLeaf + Join->4->Write
  + Scopen->0->OpenScope + Unscopen->0->CloseScope
  + Link->0->AddLink + Unlink->0->DropLink + Relink->0->Write
}

// OPA2 and OPA6 have different sizes. Compare their inverse for the same
// payload: a single leaf, or four nodes in parent-first creation order.
fun sequenceFor[m: Molecule, n: Int]: Int -> Atom {
  m in Create + Delete =>
    ({i: Int | i >= 0 and i < n} -> (m = Create => AddNode else DropLeaf))
    else m.expansion
}

pred gallery {
  all m: Molecule | some m.expansion
  all a: Atom | some expansion.a
}

assert TotalInverses {
  all m: Molecule | one m.opposite and m.opposite.opposite = m
  all a: Atom | one a.invert and a.invert.invert = a
}

assert ReverseExpansion {
  all m: Molecule | let n = #(m.expansion), reverse = sequenceFor[m.opposite, n] | {
    #reverse = n
    all i: Int | (0 <= i and i < n) implies {
      one i.(m.expansion)
      i.(m.expansion).invert = (n.minus[1].minus[i]).reverse
    }
  }
}

galleryExamples: run gallery for 4 Int
check TotalInverses for 4 Int
check ReverseExpansion for 4 Int

module molecule_examples
open operation_molecules

// Finite projections of the gallery. A cell is a particular node's incoming
// position, a body, a scope boundary or a link endpoint. Position values
// encode the parent AND the slot; the unaffected siblings keep their slots.
abstract sig Cell {}
one sig A, B, C, D, A1, A2, A3, B1, G, X, Y, Z, W, Body, Boundary, Source, Target extends Cell {}
abstract sig Value {}
one sig R0, R1, R2, R3, R4, R5, A_1, A_2, A_3, A_4, B_1, B_2, G_1, G_2,
        OldText, NewText, ListText, NoList, Plane, FromA, ToB, ToC extends Value {}

// Independent before/after observations. OPA2 is one creation, OPA6
// removes two branches. Dotted elements of the drawing have been removed.
fun observed: Molecule -> Cell -> Value {
    SetField->(A->R2 + Body->OldText)
  + Create->(A->R2 + A1->A_1)
  + Delete->(A->R2 + A1->A_1 + B->R3 + B1->B_1 + C->R4)
  + Reorder->(A->R2 + B->R3 + C->R4 + D->R5)
  + Reparent->(A->R2 + A1->A_1 + A2->A_2 + A3->A_3 + B->R3)
  + Group->(A->R2 + B->R3 + C->R4)
  + Dissolve->(G->R2 + A->G_1 + B->G_2 + C->R4)
  + Split->(A->R2 + Body->ListText)
  + Join->(A->R2 + Body->NoList + X->A_1 + Y->A_2 + Z->A_3 + W->A_4)
  + Scopen->(A->R2 + B->R3 + A1->A_1)
  + Unscopen->(A->R2 + B->R3 + A1->A_1 + Boundary->Plane)
  + Link->(A->R2 + B->R3)
  + Unlink->(A->R2 + B->R3 + Source->FromA + Target->ToB)
  + Relink->(A->R2 + B->R3 + C->R4 + Source->FromA + Target->ToB)
}

fun expected[m: Molecule]: Cell -> Value {
  m = SetField => A->R2 + Body->NewText else
  m = Create => A->R2 + A1->A_1 + X->A_2 else
  m = Delete => C->R4 else
  m = Reorder => B->R0 + D->R1 + A->R2 + C->R4 else
  m = Reparent => A->R2 + A2->A_2 + B->R3 + A1->B_1 + A3->B_2 else
  m = Relink => A->R2 + B->R3 + C->R4 + Source->FromA + Target->ToC else
  m.opposite.observed
}

// Payload for each numbered atom, in tree order. Deletion has no replacement.
fun writes: Molecule -> Int -> Cell -> Value {
    SetField->0->Body->NewText + Create->0->X->A_2
  + Reorder->(0->B->R0 + 1->D->R1)
  + Reparent->(0->A1->B_1 + 1->A3->B_2)
  + Group->(0->G->R2 + 1->A->G_1 + 2->B->G_2)
  + Dissolve->(0->A->R2 + 1->B->R3)
  + Split->(0->Body->NoList + 1->X->A_1 + 2->Y->A_2 + 3->Z->A_3 + 4->W->A_4)
  + Join->4->Body->ListText
  + Scopen->0->Boundary->Plane
  + Link->0->(Source->FromA + Target->ToB)
  + Relink->0->Target->ToC
}

fun erases: Molecule -> Int -> Cell {
    Delete->(0->A1 + 1->A + 2->B1 + 3->B)
  + Dissolve->2->G
  + Join->(0->X + 1->Y + 2->Z + 3->W)
  + Unscopen->0->Boundary + Unlink->0->(Source + Target)
}

fun applyOne[m: Molecule, i: Int, s: Cell -> Value]: Cell -> Value {
  (s - (i.(m.erases))->Value) ++ i.(m.writes)
}

fun prefix[m: Molecule, n: Int]: Cell -> Value {
  let earlier = { i: Int | 0 <= i and i < n } |
    (m.observed - earlier.(m.erases)->Value) ++ earlier.(m.writes)
}

pred validAtom[m: Molecule, i: Int] {
  let k = i.(m.expansion), s = prefix[m,i], w = i.(m.writes), d = i.(m.erases) | {
    one k
    k = Write implies (one w and w.Value in s.Value and no d)
    k = AddNode implies (one w and no (w.Value & s.Value) and no d)
    k = DropLeaf implies {
      one d and d in s.Value and no w
      A in d implies no s.(A_1 + A_2 + A_3 + A_4)
      B in d implies no s.(B_1 + B_2)
      G in d implies no s.(G_1 + G_2)
    }
    k = OpenScope implies (no Boundary.s and w = Boundary->Plane and no d)
    k = CloseScope implies (some Boundary.s and d = Boundary and no w)
    k = AddLink implies (w.Value = Source + Target and no (w.Value & s.Value) and no d)
    k = DropLink implies (d = Source + Target and d in s.Value and no w)
    applyOne[m,i,s] = prefix[m,i.plus[1]]
  }
}

assert GalleryTransitions {
  all m: Molecule | {
    let n = #(m.expansion) | {
      all i: Int | (0 <= i and i < n) implies validAtom[m,i]
      prefix[m,n] = expected[m]
      let touched = Int.(m.writes).Value + Int.(m.erases), prior = m.observed, result = prefix[m,n] | {
        (prior - result + (result - prior)).Value = touched
        // Restore the committed preimage, including absence, on just those cells.
        (result - touched->Value) + (touched <: prior) = prior
      }
    }
  }
}

check GalleryTransitions for 4 Int
allExamples: run { gallery and (all m: Molecule | some m.observed and some expected[m]) } for 4 Int

module undo
open operation_molecules

// A field can be a record's existence, parent + order, text, or another value.
// Resolve a molecule to its actual delta before keeping evidence (R3.21-23).
abstract sig Value {}
one sig Original, Mine, Other, Absent extends Value {}
abstract sig Cell {}
one sig First, Second, Detail extends Cell {}
abstract sig Command { proposal: Cell -> lone Value }
one sig Human, AI, Again extends Command {}
one sig Undo {
  kind: one Molecule,
  lost: set Cell,
  invalid: set Cell,
  result: Cell -> one Value
}

fun base: Cell -> Value { Cell -> Original }
fun applied: Cell -> Value { base ++ Human.proposal }
fun middle: Cell -> Value { applied ++ AI.proposal }
fun current: Cell -> Value { middle ++ Again.proposal }
fun delta[s,t: Cell -> Value]: set Cell { (s - t).Value }
fun changed: set Cell { delta[base,applied] }

// Provenance changes only when a value actually changes. A later no-op
// cannot claim another writer's value. Missing proof is not ownership.
fun owner: Cell -> Command {
  ((changed -> Human) ++ (delta[applied,middle] -> AI)
    ++ (delta[middle,current] -> Again)) - Undo.lost->Command
}
pred authorized {
  some changed
  changed in owner.Human
  no (changed & Undo.invalid)
}
fact Restore {
  Undo.result = (authorized => current ++ (changed <: base) else current)
}

assert ActualEffect {
  all f: Cell - changed | f.(Undo.result) = f.current
  no changed implies not authorized
}
assert AllOrNothing {
  (some f: changed | f.applied != f.middle or f.middle != f.current or
    f in Undo.lost + Undo.invalid) implies (not authorized and Undo.result = current)
}
assert DisjointEditsSurvive {
  (some changed and no (changed & (Undo.lost + Undo.invalid))
    and (all f: changed | f.applied = f.middle and f.middle = f.current))
  implies (authorized and (all f: changed | f.(Undo.result) = f.base))
}

pred pair {
  Undo.kind = SetField
  Human.proposal = (First + Second)->Mine
  no Undo.invalid
}
pred complete { no Undo.lost }
undoBoth: run { pair and complete and no AI.proposal and no Again.proposal }
undoOtherField: run { pair and complete and AI.proposal = Detail->Other and no Again.proposal }
undoPartialConflict: run { pair and complete and AI.proposal = First->Other and no Again.proposal }
undoABA: run { pair and complete and AI.proposal = First->Other and Again.proposal = First->Mine }
undoNoEvidence: run { pair and Undo.lost = Cell and no AI.proposal and no Again.proposal }
undoSameValue: run { pair and complete and AI.proposal = First->Mine and no Again.proposal }
undoPartialNoOp: run { complete and no Undo.invalid and Undo.kind = SetField and
  Human.proposal = First->Original + Second->Mine and AI.proposal = First->Other and no Again.proposal }
undoDeletion: run { complete and no Undo.invalid and Undo.kind = Delete and
  Human.proposal = (First + Second)->Absent and no AI.proposal and no Again.proposal }
undoInvalidTree: run { complete and Undo.invalid = First and Undo.kind = Reparent and
  Human.proposal = (First + Second)->Mine and no AI.proposal and no Again.proposal }
check ActualEffect
check AllOrNothing
check DisjointEditsSurvive

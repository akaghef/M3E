module communication_address
open communication_team

// Managed routing is an extension of the transport model. It is not a claim
// that upstream team storage provides one independent inbox per device.
// References: agent-orrery-map requirements 2, 6 and 14, and DC16 / DC17.
abstract sig Realm {}
one sig Here, PersonalGroup, TeamGroup extends Realm {}
sig DeviceRealm extends Realm { deviceHost: one Host }
sig Destination { realm: one Realm, team: one Team, agent: one Name }
fun localRealm[h: Host]: set DeviceRealm { h.~deviceHost }
fun resolved[d: Destination, h: Host]: set Realm {
  d.realm=Here => localRealm[h] else d.realm
}
pred sameAddress[d,e: Destination] {
  d.realm=e.realm and d.team=e.team and d.agent=e.agent
}
fact Directory {
  all disj d,e: Destination | not sameAddress[d,e]
  all disj r,s: DeviceRealm | r.deviceHost!=s.deviceHost
}

// The five task duties on Actor are independent of this authoring-map entity.
// A binding is an explicit edge in the map, never derived from transport data.
sig Contract, CallableRef {}
sig Role {
  definitionScope: one Range, entity: one Node, contract: one Contract,
  callableRef: one CallableRef
}
sig RoleAlias {
  performer: one Actor, agentNode: one Node, aliasNode: one Node, targetRole: one Role
}
fun boundRoles[a: Actor]: set Role { a.~performer.targetRole }
fact ExplicitBinding {
  all r: Role | r.entity.map=r.definitionScope.root.map
  all disj r,s: Role | r.entity!=s.entity
  no RoleAlias.aliasNode & (Role.entity + RoleAlias.agentNode)
  no RoleAlias.agentNode & Role.entity
  all b: RoleAlias | b.aliasNode.map=b.agentNode.map and b.agentNode.map=b.targetRole.entity.map
  all disj b,c: RoleAlias | {
    b.aliasNode!=c.aliasNode
    b.agentNode=c.agentNode iff b.performer=c.performer
    b.performer!=c.performer or b.targetRole!=c.targetRole
  }
}

// A physical mailbox and an authenticated conversation are separate objects.
// The same conversation may renew its lease. A late event carries the old lease.
sig Lease {
  box: one Destination, holder: one Seat, conversation: one NativeRef,
  generation: one Generation, successor: lone Lease
}
fun current[d: Destination]: set Lease { { l: box.d | no l.successor } }
pred mayConsume[l: Lease, s: Seat, sessionId: NativeRef, gen: Generation] {
  l in current[l.box] and l.holder=s and l.conversation=sessionId and l.generation=gen
}
fact MailboxOwnership {
  all l: Lease | {
    l.box.realm in DeviceRealm
    l.box.realm.deviceHost=machine[l.holder.member]
    l.box.team=l.holder.team_identity
    l.conversation=l.holder.member.session_reference
    l not in l.^successor
    some l.successor implies l.successor.box=l.box
  }
  all disj l,m: Lease | l.box=m.box implies {
    l.generation!=m.generation
    l in m.^successor or m in l.^successor
  }
  // Runtime references have meaning only within an actor's identity namespace.
  all disj l,m: Lease | l.holder.member.actor_key=m.holder.member.actor_key and
    l.conversation=m.conversation implies l.holder.member.execution_unit=m.holder.member.execution_unit
}

abstract sig MailKind {}
one sig IndividualRequest, ConversationReply, GroupNotice, OrdinaryMessage extends MailKind {}
sig Dispatch {
  destination: one Destination, origin: one Seat, kindOfMail: one MailKind,
  replyLease: lone Lease, requiresRole: lone Role, transfer: lone TeamTransfer
}
pred routeAllowed[r: Realm, k: MailKind] {
  r in DeviceRealm or k=GroupNotice or (r=Here and k=OrdinaryMessage)
}
fun recipients[x: Dispatch]: set Lease {
  { l: Lease | let d=x.destination | {
    routeAllowed[d.realm,x.kindOfMail]
    l.box.realm in resolved[d,machine[x.origin.member]]
    l.box.team=d.team and l.box.agent=d.agent
    l in current[l.box]
    some x.requiresRole implies x.requiresRole in boundRoles[l.holder.member]
    some x.replyLease implies {
      l.box=x.replyLease.box
      l.conversation=x.replyLease.conversation
      l.holder.member.actor_key=x.replyLease.holder.member.actor_key
    }
  }}
}
fact DispatchEvidence {
  all x: Dispatch | {
    x.origin.team_identity=x.destination.team
    some x.requiresRole implies x.kindOfMail=IndividualRequest
    some x.replyLease iff x.kindOfMail=ConversationReply
    some x.replyLease implies x.replyLease.box=x.destination
    some x.transfer implies {
      x.transfer.writer=x.origin
      routeAllowed[x.destination.realm,x.kindOfMail]
      x.transfer.listener.team_identity=x.destination.team
      x.destination.realm in PersonalGroup+TeamGroup implies x.kindOfMail=GroupNotice
      x.destination.realm not in PersonalGroup+TeamGroup implies {
        one recipients[x]
        x.transfer.listener=recipients[x].holder
      }
      x.kindOfMail=ConversationReply implies x.transfer.delivery.payload.payload_kind=Answer
    }
  }
}

// A read-only observer may have transport evidence without a sender session.
// An immutable sidecar ties one source record to one specific session.
sig Attestation {
  sourceRow: one TeamRow, attributedTo: one NativeRef, observedBy: one SourceName
}
abstract sig TransportState {}
one sig Enqueued, Received, MemberRead, Handled, DeliveryFailed extends TransportState {}
sig ObservationRow {
  observedRow: one TeamRow, authorAddress: one Destination, recipientAddress: one Destination,
  observedSource: one SourceName, observedThread: lone ThreadKey,
  transportState: one TransportState, observedTime: one Int, latest: lone NativeRef, proof: lone Attestation
}
fun attributedSession[o: ObservationRow]: lone NativeRef {
  o.proof.sourceRow=o.observedRow and o.proof.observedBy=o.observedSource
    => o.proof.attributedTo else none
}
fact ObservationBoundary {
  all o: ObservationRow | o.observedTime>=0 and o.authorAddress.team=o.observedRow.team and
    o.recipientAddress.team=o.observedRow.team
  all disj a,b: Attestation | a.sourceRow!=b.sourceRow or a.observedBy!=b.observedBy
}

assert RoleMustMatch {
  no x: Dispatch | some x.transfer and some x.requiresRole and
    x.requiresRole not in boundRoles[x.transfer.listener.member]
}
assert SameAddressUnique {
  all a,b: Destination | sameAddress[a,b] implies a=b
}
assert NoDoubleOwner {
  all a,b: Lease | sameAddress[a.box,b.box] and a in current[a.box] and b in current[b.box] implies a=b
}
assert OldGenerationFenced {
  no l: Lease | some l.successor and mayConsume[l,l.holder,l.conversation,l.generation]
}
assert UniqueRequest {
  all x: Dispatch | x.kindOfMail=IndividualRequest implies lone recipients[x] and
    (all l: recipients[x] | l.box=x.destination)
}
assert NoReplyToSuccessor {
  all x: Dispatch | x.kindOfMail=ConversationReply implies
    (all l: recipients[x] | l.conversation=x.replyLease.conversation and
      l.holder.member.actor_key=x.replyLease.holder.member.actor_key)
}
assert OnlyGroupNotices {
  all x: Dispatch | some x.transfer and x.destination.realm in PersonalGroup+TeamGroup implies
    x.kindOfMail=GroupNotice
}
assert NoInferredRole {
  all a: Actor | no a.~performer implies no boundRoles[a]
}
assert NoGuessedSession {
  all o: ObservationRow | some attributedSession[o] implies
    (some o.proof and o.proof.sourceRow=o.observedRow and o.proof.observedBy=o.observedSource)
}
assert TeamNameIsAddress {
  all a,b: Lease | a.box.team=b.box.team and a.box.agent=b.box.agent implies a.box=b.box
}
assert LatestIsEvidence {
  all o: ObservationRow | some o.latest implies attributedSession[o]=o.latest
}
assert AddressImpliesRole {
  all l: Lease | some boundRoles[l.holder.member]
}
roleMismatch: run {
  some x: Dispatch, l: Lease | x.kindOfMail=IndividualRequest and
    x.destination=l.box and l in current[l.box] and some x.requiresRole and
    no boundRoles[l.holder.member] and no recipients[x]
} for 1 but 4 Int, 4 Realm expect 1
resumeReply: run {
  some disj a,b: Lease, x: Dispatch | a.successor=b and x.replyLease=a and
    recipients[x]=b and a.holder=b.holder and not mayConsume[b,b.holder,b.conversation,a.generation]
} for 2 but 4 Int, 5 Realm expect 1
twoRealms: run {
  some disj a,b: Lease | a.box.agent=b.box.agent and a.box.team=b.box.team and
    a.box.realm!=b.box.realm and a in current[a.box] and b in current[b.box]
} for 2 but 4 Int, 5 Realm expect 1
sameNameHandover: run {
  some disj a,b: Lease, x,y: Dispatch | {
    a.successor=b and a.holder.member.actor_name=b.holder.member.actor_name
    a.conversation!=b.conversation and x.replyLease=a and no recipients[x]
    y.destination=a.box and y.kindOfMail=IndividualRequest and recipients[y]=b
    mayConsume[b,b.holder,b.conversation,b.generation]
  }
} for 2 but 4 Int, 5 Realm expect 1
sharedRole: run {
  some disj a,b: Actor | a.agent_kind=AI and b.agent_kind=Human and
    one boundRoles[a] and boundRoles[a]=boundRoles[b] and no b.execution_unit.runtime
} for 2 but 4 Int, 5 Realm, 5 Node expect 1
unboundDelivery: run {
  some x: Dispatch | x.kindOfMail=IndividualRequest and some x.transfer and
    no boundRoles[x.transfer.listener.member] and some x.transfer.notified
} for 1 but 4 Int, 4 Realm expect 1
explicitRole: run {
  some x: Dispatch | some x.requiresRole and x.kindOfMail=IndividualRequest and some x.transfer
} for 1 but 4 Int, 4 Realm, 3 Node expect 1
groupNotification: run {
  some x: Dispatch | x.destination.realm=TeamGroup and some x.transfer and x.kindOfMail=GroupNotice
} for 1 but 4 Int, 4 Realm expect 1
provenanceWins: run {
  some o: ObservationRow | some o.latest and some attributedSession[o] and o.latest!=attributedSession[o]
} for 1 but 4 Int, 4 Realm, 2 NativeRef expect 1
check SameAddressUnique for 2 but 4 Int, 5 Realm expect 0
check RoleMustMatch for 2 but 4 Int, 5 Realm, 3 Node expect 0
check NoDoubleOwner for 3 but 4 Int, 6 Realm expect 0
check OldGenerationFenced for 3 but 4 Int, 6 Realm expect 0
check UniqueRequest for 2 but 4 Int, 5 Realm expect 0
check NoReplyToSuccessor for 2 but 4 Int, 5 Realm expect 0
check OnlyGroupNotices for 2 but 4 Int, 5 Realm expect 0
check NoInferredRole for 2 but 4 Int, 5 Realm, 3 Node expect 0
check NoGuessedSession for 2 but 4 Int, 5 Realm expect 0
check TeamNameIsAddress for 2 but 4 Int, 5 Realm expect 1
check LatestIsEvidence for 1 but 4 Int, 4 Realm expect 1
check AddressImpliesRole for 1 but 4 Int, 4 Realm expect 1

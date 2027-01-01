module communication_mail
open communication_routes

abstract sig MailAddress {}
one sig ByName, AtPeer, AtProject extends MailAddress {}
abstract sig AccessMode {}
one sig Disabled, MailAccess, FullAccess extends AccessMode {}
abstract sig RouteKind {}
one sig LocalRoute, PeerRoute, Mixed, Broadcast, ToOriginal extends RouteKind {}
abstract sig DeliveryState {}
one sig Unsent, Unreachable, OutcomeUnknown, Refused, Confirmed extends DeliveryState {}
abstract sig Progress {}
one sig InInbox, HasRead, Acknowledged, Replied extends Progress {}
sig PeerPair { origin, destination: one Host, peer_access: one AccessMode }
sig InboxEntry {
  receivedBy: one Host, authenticated: one Host, key: one DeliveryKey,
  addressedTo: one Actor, stored: one Payload
}
sig Envelope {
  attempt: one Delivery, mail_address: one MailAddress, pair: lone PeerPair,
  entry: lone InboxEntry, mail_delivery: one DeliveryState
}
pred mayRelay[p: PeerPair, op: Capability] {
  p.peer_access=FullAccess or (p.peer_access=MailAccess and op in Send+Reply)
}
pred mail_deduplication[e,f: InboxEntry] {
  e.receivedBy=f.receivedBy and e.authenticated=f.authenticated and e.key=f.key
}
fun mail_route[f: Flow]: set RouteKind {
  let es=legs[f].~attempt |
    ((some e: es | no e.pair) => LocalRoute else none) +
    (some es.pair => PeerRoute else none) +
    ((some es.pair and (some e: es | no e.pair)) => Mixed else none) +
    ((some disj d,b: legs[f] | d.correlation=b.correlation and d.receiver!=b.receiver) => Broadcast else none) +
    (some legs[f].correlation.replyTo => ToOriginal else none)
}
fun recipient_progress[e: Envelope]: set Progress {
  let d=e.attempt, answers={ b: Delivery | b.correlation.replyTo=d.correlation and
     b.sender=d.receiver and b.receiver=d.sender and some b.time.sent } |
    (some e.entry => InInbox else none) +
    (some d.time.readAt => HasRead else none) +
    (Ack in answers.payload.payload_kind => Acknowledged else none) +
    (Answer in answers.payload.payload_kind => Replied else none)
}
fact PerDestination {
  all p: PeerPair | p.origin!=p.destination
  all disj p,q: PeerPair | p.origin!=q.origin or p.destination!=q.destination
  all disj a,b: InboxEntry | not mail_deduplication[a,b]
  all e: Envelope | let d=e.attempt, c=d.channel | {
    d.flow.system=OT and d.route in Shared+Direct
    d.payload.payload_kind in Message+Request+Sticker+Answer+Ack
    d.unit in Single+PerRecipient
    c.src.component in Mail+Peer and c.dst.component in Mail+Peer
    c.src.runs.host=machine[d.sender] and c.dst.runs.host=machine[d.receiver]
    d.payload.payload_kind=Answer implies some d.sender.mailbox
    some d.correlation.replyTo implies
      (some prev: Envelope | prev.attempt.correlation=d.correlation.replyTo and
        prev.attempt.receiver=d.sender and some prev.entry and prev.attempt.time.committedAt<=d.time.created)
    some e.pair and some e.entry and some d.correlation.replyTo implies mayRelay[e.pair,Reply]
    e.mail_address=AtPeer iff some e.pair
    some e.pair iff placement[c]=CrossMachine
    some e.pair implies {
      e.pair.origin=c.src.runs.host and e.pair.destination=c.dst.runs.host
      c.transport=HTTPS and MutualTLS in c.authentication and PairGrant in c.access_policy
      some e.entry implies mayRelay[e.pair,Send]
    }
    e.mail_address=AtProject implies some d.receiver.work_context.project
    some e.entry iff some d.time.committedAt
    some e.entry implies {
      accepts[d] and e.entry.stored=d.payload
      e.entry.receivedBy=c.dst.runs.host and e.entry.authenticated=c.src.runs.host
      e.entry.key=d.deliveryKey and e.entry.addressedTo=d.receiver
      some d.time.responded implies d.time.committedAt<=d.time.responded
    }
    some d.time.readAt implies some e.entry and d.time.committedAt<=d.time.readAt
    e.mail_delivery=Unreachable iff NotConnected in d.fault
    e.mail_delivery=Unsent iff no d.time.sent and NotConnected not in d.fault
    e.mail_delivery=OutcomeUnknown iff some d.time.sent and no d.time.responded
    e.mail_delivery=Confirmed iff some d.time.responded and some e.entry
    e.mail_delivery=Refused iff some d.time.responded and no e.entry
  }
  all disj e,f: Envelope | e.attempt!=f.attempt
  all d: Delivery | d.flow.system=OT and d.route!=Feed implies one d.~attempt
}
assert PostTimeoutMeansNoDelivery {
  all e: Envelope | e.mail_delivery=OutcomeUnknown implies no e.entry
}
assert ResponseMeansRead { all e: Envelope | e.mail_delivery=Confirmed implies HasRead in recipient_progress[e] }
assert NoDuplicateStore {
  all e,f: Envelope | some e.entry and some f.entry and e.pair=f.pair and some e.pair
    and e.attempt.deliveryKey=f.attempt.deliveryKey implies e.entry=f.entry
}
assert RestrictedCannotLaunch { no p: PeerPair | p.peer_access=MailAccess and mayRelay[p,Launch] }
partialRecipients: run {
  some f: Flow | Mixed+Broadcast in mail_route[f] and
    Confirmed+OutcomeUnknown in legs[f].~attempt.mail_delivery
} for 2 but 4 Int, 3 Actor, 3 Endpoint, 3 Identity, 3 External expect 1
lostThenConfirmed: run {
  some disj a,b: Envelope | some a.pair and a.pair=b.pair and some a.entry and a.entry=b.entry
    and ReplyLost in a.attempt.fault and b.mail_delivery=Confirmed and a.attempt.time.sent<b.attempt.time.sent
} for 2 but 4 Int expect 1
check PostTimeoutMeansNoDelivery for 2 but 4 Int expect 1
check ResponseMeansRead for 2 but 4 Int expect 1
check NoDuplicateStore for 2 but 4 Int expect 0
check RestrictedCannotLaunch for 2 but 4 Int expect 0

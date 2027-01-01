module communication_routes
open communication_people

// One directed delivery to one endpoint. A flow groups fan-out, replies and resends.
// The endpoints of a transport hop need not be the humans or AI agents in its payload.
abstract sig System {}
one sig M3E, OT, Agmsg extends System {}
abstract sig Component {}
one sig Viewer, MCPClient, MCPServer, Local, Remote, Mail, Peer, SyncClient,
        SyncServer, Dashboard extends Component {}
abstract sig EndpointKind {}
one sig Participant, App, Service, Database, DisplaySink extends EndpointKind {}
abstract sig EndpointRole {}
one sig Issuer, Creator, Sender, SendingHost, Relay, ReceivingHost,
        Recipient, ExecutionSite, Judge, Watcher extends EndpointRole {}
abstract sig Pair {}
one sig HH, HA, AH, AA extends Pair {}
abstract sig Shape {}
one sig OneOne, OneMany, ManyOne, ManyMany extends Shape {}
abstract sig Direction {}
one sig OneWay, TwoWay extends Direction {}
abstract sig Placement {}
one sig SameProcess, SameMachine, CrossMachine extends Placement {}
abstract sig Interaction {}
one sig Call, AsyncMessage, RequestResponse, Notify, Subscribe, Periodic extends Interaction {}
abstract sig Topology {}
one sig Shared, Direct, ViaServer, Feed extends Topology {}
abstract sig Interface {}
one sig GUI, CommandLine, MCP, WebAPI, Hook, FileIO, DbAPI extends Interface {}
abstract sig Transport {}
one sig Stdio, LocalFile, HTTP, HTTPS, SSE, Bolt extends Transport {}
abstract sig Network {}
one sig Loopback, LAN, Tailscale, Tunnel extends Network {}
abstract sig Auth {}
one sig UserLogin, DeviceToken, RegistrationToken, MutualTLS, ServerCertificate extends Auth {}
abstract sig Access {}
one sig PairGrant, RoleGrant, Registered, Scoped, Expiration, Revocation extends Access {}
abstract sig Compatibility {}
one sig Compatible, Partial, Incompatible extends Compatibility {}
abstract sig Relation {}
one sig Conversation, Handoff, Assignment, Attention, Spawn, ResourceUse extends Relation {}
abstract sig PayloadKind {}
one sig Message, Request, Sticker, Answer, Ack, CommandData, Delta,
        Snapshot, Blob, Report, ObservationEvent extends PayloadKind {}
abstract sig Unit {}
one sig Single, PerRecipient, Batch, Page, Incremental, Whole extends Unit {}
abstract sig Fault {}
one sig NotConnected, Cut, Delay, Partition, Missing, Duplicate, Reordered, ReplyLost,
        TooLarge, Expired, PermissionLost, Crash, MediaLoss extends Fault {}
abstract sig Integrity {}
one sig MatchingContent, Checksum, NoGap, Continuous, SameLineage extends Integrity {}
abstract sig OrderKind {}
one sig CausalOrder, SentOrder, ArrivalOrder, CommitOrder, ImportOrder, DisplayOrder extends OrderKind {}

sig Port, Resource, APIVersion, SchemaVersion, Text, Attachment, MessageKey, ThreadKey, DeliveryKey {}
sig Endpoint {
  endpoint_kind: one EndpointKind, component: one Component, runs: one Process,
  onBehalf: lone Actor, screen: lone Display
}
sig Address { host: one Host, port: lone Port, url, apiPath, filePath: lone Resource }
sig Protocol {
  api: one APIVersion, schema: one SchemaVersion,
  sourceApi: one APIVersion, sourceSchema: one SchemaVersion,
  supported: set PayloadKind, compatibility: one Compatibility
}
sig Channel {
  src, dst: one Endpoint, interface: one Interface, transport: one Transport,
  network_path: lone Network, address: one Address, authentication: set Auth,
  access_policy: set Access, protocol_version: one Protocol
}
sig Flow { system: one System, topology: some Topology, interaction: one Interaction }
sig Payload {
  payload_kind: one PayloadKind, subject, body, caption, arguments: lone Text,
  attachment: lone Attachment, bytes: one Int
}
sig Correlation {
  message: one MessageKey, threadKey: one ThreadKey, replyTo: lone Correlation
}
sig Timing {
  created: one Int, sent, arrived, readAt, responded, observed, committedAt, imported, painted: lone Int
}
sig Delivery {
  flow: one Flow, route: one Topology, channel: one Channel, sender, receiver: one Actor,
  endpoint_role: EndpointRole -> set Endpoint,
  relation: one Relation, payload: one Payload, correlation: one Correlation,
  deliveryKey: one DeliveryKey, time: one Timing, unit: one Unit,
  fault: set Fault, integrity: set Integrity
}
fun participant_pair[d: Delivery]: one Pair {
  (d.sender.agent_kind = Human =>
    (d.receiver.agent_kind = Human => HH else HA)
    else (d.receiver.agent_kind = Human => AH else AA))
}
fun legs[f: Flow]: set Delivery { f.~flow }
fun cardinality[f: Flow]: one Shape {
  one legs[f].sender => (one legs[f].receiver => OneOne else OneMany)
    else (one legs[f].receiver => ManyOne else ManyMany)
}
fun direction[f: Flow]: one Direction {
  (some disj a,b: legs[f] | a.sender=b.receiver and a.receiver=b.sender)
    => TwoWay else OneWay
}
fun placement[c: Channel]: one Placement {
  c.src.runs=c.dst.runs => SameProcess else
    (c.src.runs.host=c.dst.runs.host => SameMachine else CrossMachine)
}
fun endpoints[d: Delivery,r: EndpointRole]: set Endpoint { r.(d.endpoint_role) }
fun at[d: Delivery,k: OrderKind]: lone Int {
  k=SentOrder => d.time.sent else
  k=ArrivalOrder => d.time.arrived else
  k=CommitOrder => d.time.committedAt else
  k=ImportOrder => d.time.imported else d.time.painted
}
fun ordering[f: Flow,k: OrderKind]: Delivery -> Delivery {
  k=CausalOrder =>
    ^{ a,b: legs[f] | a.correlation=b.correlation.replyTo and a.receiver=b.sender and a.sender=b.receiver }
    else { a,b: legs[f] | some at[a,k] and some at[b,k] and at[a,k] < at[b,k] }
}
pred ordered[x,y: lone Int] { some y implies (some x and x <= y) }
fun admissionTime[d: Delivery]: one Int {
  some d.time.committedAt => d.time.committedAt else
    (some d.time.arrived => d.time.arrived else d.time.created)
}
pred accepts[d: Delivery] {
  d.channel.protocol_version.compatibility != Incompatible
  d.payload.payload_kind in d.channel.protocol_version.supported
  no (d.fault & (Expired + PermissionLost + TooLarge))
  let c=d.channel, a=d.sender | {
    Registered in c.access_policy implies some a.registration
    some (c.access_policy & (Registered+Expiration+Revocation+Scoped)) implies
      (some a.registration and a.registration in usable[admissionTime[d]])
    RoleGrant in c.access_policy implies some a.role
    Scoped in c.access_policy implies some a.registration.allowed
    PairGrant in c.access_policy implies MutualTLS in c.authentication
  }
}
fact PhysicalPaths {
  all p: Protocol | p.compatibility=Compatible implies
    p.api=p.sourceApi and p.schema=p.sourceSchema
  all e: Endpoint | {
    e.endpoint_kind=Participant implies one e.onBehalf
    e.endpoint_kind=DisplaySink implies e.component in Viewer+Dashboard
    e.component in Peer+SyncClient implies e.endpoint_kind in App+Service
    e.component=Local implies e.endpoint_kind in App+Service+Database
    some e.onBehalf implies e.runs.host=machine[e.onBehalf]
    e.endpoint_kind=DisplaySink iff some e.screen
    some e.screen implies e.screen.session.process=e.runs
    e.component=Viewer implies e.endpoint_kind in App+DisplaySink
    e.component=MCPServer implies e.endpoint_kind=Service
    e.component in Remote+SyncServer implies e.endpoint_kind in Service+Database
    e.endpoint_kind=Database implies e.component in Local+Remote+Mail+SyncServer+SyncClient
  }
  all c: Channel | {
    c.address.host=c.dst.runs.host
    UserLogin in c.authentication implies Login in c.src.runs.account.kind
    RegistrationToken in c.authentication implies some c.src.onBehalf.mailbox
    c.transport=LocalFile implies no c.authentication
    some c.address.apiPath implies some c.address.url
    c.transport in LocalFile+Stdio iff no c.network_path
    (no c.network_path or c.network_path=Loopback) implies placement[c]!=CrossMachine
    c.transport=LocalFile iff some c.address.filePath
    some c.network_path iff some c.address.port
    c.transport in HTTP+HTTPS+SSE iff some c.address.url
    c.interface=WebAPI implies c.transport in HTTP+HTTPS+SSE and some c.address.apiPath
    c.interface=FileIO implies c.transport=LocalFile
    c.interface=DbAPI implies c.transport in LocalFile+Bolt
    c.interface=MCP implies c.transport in Stdio+HTTP+HTTPS+SSE
    c.transport=Bolt implies c.interface=DbAPI
    c.transport=Stdio implies c.interface in CommandLine+MCP+Hook
    some (c.authentication & (MutualTLS+ServerCertificate)) implies c.transport in HTTPS+SSE+Bolt
    DeviceToken in c.authentication implies
       c.transport=HTTPS or (c.transport=HTTP and c.network_path in Loopback+Tunnel)
    c.src.component=MCPClient and c.dst.component=MCPServer implies c.interface=MCP
    c.protocol_version.compatibility=Incompatible implies no c.protocol_version.supported
    c.protocol_version.compatibility=Compatible implies c.protocol_version.supported=PayloadKind
    c.protocol_version.compatibility=Partial implies some c.protocol_version.supported and c.protocol_version.supported!=PayloadKind
  }
}
fact Conversations {
  all f: Flow | {
    some legs[f]
    f.topology = legs[f].route
    (f.system!=OT or Feed in f.topology) implies one f.topology
    f.system=OT implies f.topology in Shared+Direct+Feed
    f.system=Agmsg implies f.topology in Shared+ViaServer
    f.system=M3E implies f.topology in Shared+ViaServer+Feed
    f.topology=Feed implies f.interaction in Notify+Subscribe+Periodic
  }
  all d: Delivery | let c=d.channel, k=d.payload.payload_kind | {
    endpoints[d,SendingHost]=c.src
    endpoints[d,ReceivingHost]=c.dst
    some endpoints[d,Issuer] implies some endpoints[d,Issuer].onBehalf
    some endpoints[d,ExecutionSite] implies endpoints[d,ExecutionSite].endpoint_kind in Participant+Service+App
    some endpoints[d,Creator] implies some endpoints[d,Creator].onBehalf
    some endpoints[d,Sender] and endpoints[d,Sender].onBehalf=d.sender
    some endpoints[d,Recipient] and endpoints[d,Recipient].onBehalf=d.receiver
    all r: EndpointRole - Relay | lone endpoints[d,r]
    some endpoints[d,Relay] implies endpoints[d,Relay].endpoint_kind in App+Service
    some endpoints[d,Watcher] implies Observer in endpoints[d,Watcher].onBehalf.role
    some endpoints[d,Judge] implies some endpoints[d,Judge].onBehalf or endpoints[d,Judge].endpoint_kind=Service
    d.route=Shared implies placement[c]!=CrossMachine
    d.route=Direct implies placement[c]=CrossMachine
    d.route=Feed implies k in ObservationEvent+Report+Snapshot
    c.transport=SSE implies d.flow.interaction in Notify+Subscribe
    d.unit=Page implies d.flow.interaction in Periodic+RequestResponse
    d.unit=Incremental implies k in Delta+Report+ObservationEvent
    d.unit=Whole implies k in Blob+Snapshot
    d.relation=Spawn implies d.receiver.parent_actor=d.sender
    d.relation=Assignment implies some d.receiver.work_context.task
    d.relation=Attention implies k in Request+Sticker
    d.relation=ResourceUse implies some d.receiver.focus or some d.payload.attachment
    k=CommandData implies some d.payload.arguments
    k=Blob implies some d.payload.attachment
    k in Message+Answer+Sticker implies some d.payload.body
    k in Answer+Ack implies some d.correlation.replyTo
    some d.correlation.replyTo implies
      (some prior: Delivery | prior.correlation=d.correlation.replyTo and
        prior.flow.system=d.flow.system and accepts[prior] and
        prior.sender=d.receiver and prior.receiver=d.sender and
        some prior.time.arrived and prior.time.arrived<=d.time.created)
    some d.time.arrived implies accepts[d] or no (d.time.readAt+d.time.committedAt+d.time.imported+d.time.painted)
    some (d.fault & (NotConnected+TooLarge)) implies no d.time.sent
    some (d.fault & (Missing+Partition)) implies no d.time.arrived
    Cut in d.fault implies no d.time.responded
    some (d.fault & (Crash+MediaLoss)) implies no d.time.painted
    MediaLoss in d.fault implies no d.time.imported
    ReplyLost in d.fault implies some d.time.sent and no d.time.responded
    Delay in d.fault and some d.time.arrived implies d.time.sent < d.time.arrived
    Duplicate in d.fault implies some other: Delivery-d |
      other.deliveryKey=d.deliveryKey and other.sender=d.sender and other.receiver=d.receiver and some other.time.sent
    Reordered in d.fault implies some other: legs[d.flow] |
      d->other in ordering[d.flow,SentOrder] and other->d in ordering[d.flow,ArrivalOrder]
  }
  all disj a,b: Delivery | a.correlation=b.correlation implies
    (a.sender=b.sender and a.payload=b.payload)
  all p: Payload | {
    p.bytes>=0
    some (p.body+p.subject+p.caption+p.arguments+p.attachment) implies p.bytes>0
  }
  all d: Delivery | some d.time.observed and some d.time.arrived implies d.time.observed>=d.time.arrived
  all x: Correlation | {
    x not in x.^replyTo
    some x.replyTo implies x.threadKey=x.replyTo.threadKey and x.message!=x.replyTo.message
  }
  all t: Timing | {
    t.created>=0
    ordered[t.created,t.sent] and ordered[t.sent,t.arrived]
    ordered[t.arrived,t.readAt] and ordered[t.arrived,t.responded]
    ordered[t.arrived,t.committedAt] and ordered[t.arrived,t.imported]
    ordered[t.imported,t.painted] and ordered[t.created,t.observed]
  }
}
assert LocalTransportStaysLocal {
  all c: Channel | placement[c]=CrossMachine implies some c.network_path and c.network_path!=Loopback
}
assert FeedbackNeedsArrival {
  all d: Delivery | some d.time.readAt implies some d.time.sent and accepts[d]
}
assert ContactMeansRead { all d: Delivery | some d.time.responded implies some d.time.readAt }
duplex: run {
  some f: Flow | direction[f]=TwoWay and cardinality[f]=ManyMany and
    some d: legs[f] | participant_pair[d]=HA and d.payload.payload_kind=Answer
} for 2 but 4 Int expect 1
fanout: run {
  some f: Flow | cardinality[f]=OneMany and direction[f]=OneWay and
    some d: legs[f] | Reordered in d.fault
} for 2 but 4 Int expect 1
check LocalTransportStaysLocal for 2 but 4 Int expect 0
check FeedbackNeedsArrival for 2 but 4 Int expect 0
check ContactMeansRead for 2 but 4 Int expect 1

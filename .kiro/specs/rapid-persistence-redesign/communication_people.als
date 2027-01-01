module communication_people

// One observation slice. Names are neither identities nor authentication.
abstract sig DeviceKind {}
one sig Mac, Win, Mini, Phone, Tablet, Server extends DeviceKind {}
abstract sig OS {}
one sig MacOS, Windows, Linux, IOS, Android extends OS {}
abstract sig Environment {}
one sig Native, WSL, VM, Container, RemoteEnvironment extends Environment {}
abstract sig Kind {}
one sig Human, AI extends Kind {}
abstract sig Family {}
one sig GPT, Claude, Gemini, Grok, OtherFamily, UnknownFamily extends Family {}
abstract sig Provider {}
one sig OpenAI, Anthropic, Google, XAI, LocalInference, OtherProvider extends Provider {}
abstract sig Runtime {}
one sig Codex, ClaudeCode, GeminiCLI, Antigravity, GrokBuild, Hermes, OpenCode,
        Copilot, Cursor, Devin, Dsh, OtherRuntime extends Runtime {}
abstract sig Client {}
one sig Desktop, Browser, CLI, MobileApp, Daemon extends Client {}
abstract sig Terminal {}
one sig Herdr, Tmux, Plain, Orca, ClaudeDesktop, CodexApp extends Terminal {}
abstract sig Shell {}
one sig Zsh, Bash, PowerShell, CmdExe extends Shell {}
abstract sig AccountKind {}
one sig OSUser, ServiceAccount, Login extends AccountKind {}
abstract sig DisplayKind {}
one sig Screen, Window, Tab, Pane extends DisplayKind {}
abstract sig Role {}
one sig Requester, Coordinator, Executor, Reviewer, Observer extends Role {}
abstract sig Participation {}
one sig Editor, Reader, MailOnly extends Participation {}
abstract sig Authority {}
one sig Current, Revoked, UnknownAuthority extends Authority {}
abstract sig Capability {}
one sig Read, Edit, Send, Reply, Launch, Control extends Capability {}
abstract sig Life {}
one sig Starting, Thinking, RunningTool, WaitingUser, Blocked, Idle, Completed,
        Failed, Disconnected, Unobservable extends Life {}
abstract sig Observation {}
one sig Observed, Unseen extends Observation {}

sig Host { device: one DeviceKind, os: one OS }
sig Account { kind: one AccountKind }
sig Process {
  host: one Host, environment: one Environment, guest: one OS,
  account: some Account, terminal: lone Terminal, shell: lone Shell
}
sig Version { family: one Family }
sig Session {
  process: one Process, client: one Client, runtime: lone Runtime,
  model: lone Family, model_version: lone Version, provider: lone Provider
}
sig Thread { session: one Session }
sig Turn { thread: one Thread }
sig Display { session: one Session, display_unit: one DisplayKind }
sig Project, Team, Task, Repository, Directory {}
sig Context {
  project: lone Project, team: lone Team, task: lone Task,
  repository: lone Repository, directory: lone Directory
}
sig Workspace, History, Epoch {}
sig MapObject { workspace: one Workspace }
sig Node { map: one MapObject }
sig Range { root: one Node }
sig SourceName, External, Name, Generation, NativeRef, Principal {}
sig Identity { source: one SourceName, host: one Host, external: one External }
sig Grant {
  label: one Name, registered: one Host, generation: one Generation,
  participation: one Participation, allowed: set Range,
  authority: one Authority, capabilities: set Capability, expires: lone Int
}
sig Actor {
  actor_key: one Identity, actor_name: one Name, agent_kind: one Kind,
  execution_unit: one Session, currentThread: lone Thread, currentTurn: lone Turn, session_reference: lone NativeRef, mailbox: lone Principal,
  incarnation: one Generation, parent_actor: lone Actor,
  role: set Role, work_context: one Context, focus: lone Node,
  registration: lone Grant, lifecycle: one Life, observation: one Observation,
  lastActive: one Int
}
fun machine[a: Actor]: one Host { a.execution_unit.process.host }
fun usable[atTime: Int]: set Grant {
  { g: Grant | g.authority = Current and (no g.expires or atTime < g.expires) }
}
pred permitted[a: Actor, c: Capability, t: Int] {
  some a.registration
  a.registration in usable[t]
  c in a.registration.capabilities
}

fact Execution {
  // Device names are examples, not a hardware compatibility list.
  all p: Process | {
    one (p.account & kind.OSUser)
    p.environment = WSL implies (p.host.os = Windows and p.guest = Linux)
    p.environment = Native implies p.guest = p.host.os
    p.shell = CmdExe implies p.guest = Windows
  }
  all s: Session | {
    some s.model iff some s.runtime
    some s.provider implies some s.model
    some s.model_version implies (s.model = s.model_version.family and s.model != UnknownFamily)
    s.process.terminal = ClaudeDesktop implies s.client = Desktop
    s.process.terminal = CodexApp implies s.client = Desktop
    s.client = CLI implies some s.process.terminal
    s.client = MobileApp implies s.process.guest in IOS+Android
    s.client = Daemon implies no s.process.terminal
  }
  all d: Display | {
    d.session.client != Daemon
    d.display_unit = Pane implies some d.session.process.terminal
  }
  all x: Context | some (x.project + x.team + x.task + x.repository + x.directory)
}
fact IdentityBinding {
  all disj i,j: Identity | i.source != j.source or i.host != j.host or i.external != j.external
  all disj a,b: Actor |
    a.actor_key != b.actor_key or a.incarnation != b.incarnation
  all a: Actor | {
    a.actor_key.host = machine[a]
    some a.currentThread implies a.currentThread.session=a.execution_unit
    some a.currentTurn implies a.currentTurn.thread=a.currentThread
    a.agent_kind = AI iff some a.execution_unit.runtime
    some a.registration implies a.registration.registered = machine[a]
    a.lifecycle = Unobservable implies a.observation = Unseen
    a.lastActive >= 0
  }
  all disj a,b: Actor | some a.session_reference and a.actor_key=b.actor_key and
    a.execution_unit=b.execution_unit and some b.session_reference implies
      a.session_reference=b.session_reference
  no a: Actor | a in a.^parent_actor
  all g: Grant | {
    g.participation = Reader implies g.capabilities in Read
    g.participation = MailOnly implies g.capabilities in Send + Reply
    Edit in g.capabilities implies g.participation = Editor
    some g.allowed implies g.participation = Reader
    some g.expires implies g.expires >= 0
  }
}
pred addressable[a: Actor, k: Identity, gen: Generation, t: Int] {
  a.actor_key = k
  a.incarnation = gen
  a.observation = Observed
  a.lifecycle not in Disconnected + Unobservable
  some a.registration
  a.registration in usable[t]
  one { b: Actor | b.actor_key = k and b.observation = Observed and
    b.lifecycle not in Disconnected + Unobservable and some b.registration and b.registration in usable[t] }
}
// Closed only when a deployment supplies an allow-list. Without a list the
// combination is unspecified, not certified as available on a particular PC.
sig Profile {
  hostOS: DeviceKind -> OS, installs: Host -> Runtime,
  serving: Provider -> Family, models: Runtime -> Family
}
pred compatibleWith[p: Profile,a: Actor] {
  let h=machine[a], s=a.execution_unit | {
    h.device->h.os in p.hostOS
    a.agent_kind=AI implies {
      h->s.runtime in p.installs
      s.model!=UnknownFamily and some s.provider
      s.provider->s.model in p.serving
      s.runtime->s.model in p.models
    }
  }
}
assert MissingModelIsUnknown {
  all p: Profile,a: Actor | a.execution_unit.model=UnknownFamily implies not compatibleWith[p,a]
}
assert NameIsIdentity {
  all a,b: Actor | a.actor_name = b.actor_name implies machine[a] = machine[b]
}
assert NoStaleTarget {
  all a,b: Actor, t: Int | addressable[a,b.actor_key,b.incarnation,t] implies a=b
}
assert NoReaderEdit {
  no a: Actor, t: Int | a.registration.participation = Reader and permitted[a,Edit,t]
}
sameName: run {
  some disj a,b: Actor | a.actor_name=b.actor_name and a.agent_kind=AI and b.agent_kind=AI
    and machine[a]!=machine[b] and a.execution_unit.model=b.execution_unit.model
    and some a.session_reference and some a.mailbox and addressable[a,a.actor_key,a.incarnation,1]
} for 2 but 4 Int expect 1
sharedHost: run {
  some disj a,b: Actor | a.execution_unit!=b.execution_unit and machine[a]=machine[b]
    and a.agent_kind=Human and b.agent_kind=AI and b.execution_unit.model=UnknownFamily
    and b.parent_actor=a and some b.focus and some b.currentTurn
} for 2 but 4 Int expect 1
knownDeployment: run {
  some p: Profile,a: Actor | compatibleWith[p,a] and a.execution_unit.model=GPT
    and a.execution_unit.runtime=Codex and machine[a].device=Win and
    a.execution_unit.provider=OpenAI and a.execution_unit.process.environment=WSL and some a.execution_unit.model_version
} for 1 but 4 Int expect 1
check MissingModelIsUnknown for 1 but 4 Int expect 0
check NameIsIdentity for 2 but 4 Int expect 1
check NoStaleTarget for 3 but 4 Int expect 0
check NoReaderEdit for 3 but 4 Int expect 0

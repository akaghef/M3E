import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronRight, Maximize, Minus, Plus, Radio, Waypoints } from "lucide-react";
import {
  Background, BaseEdge, getBezierPath, Handle, MarkerType, Position, ReactFlow,
  ReactFlowProvider, useNodesInitialized, useReactFlow, useStore, type Edge, type EdgeProps, type Node, type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "./orrery_live_view.css";
import { isOrreryActorWorking, orreryMessageText } from "../shared/orrery_observation";
import type { OrreryActor, OrrerySnapshot, OrreryTransportEvidence as Message } from "../shared/orrery_seam_interface";

const clock = new Intl.DateTimeFormat("ja-JP", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const cardSize = { width: 210, height: 74 };
const colors = ["#087e78", "#6057bf", "#b25a2a", "#3474af", "#a24571", "#63782f"];
const text = (m: Message) => orreryMessageText(m.body ?? "") || m.subject || "本文のない通信";
function nameOf(actor: OrreryActor, index: number): string {
  const name = actor.name.split("@")[0].trim().replace(/[-_]\d{8}T\d{4,6}Z?(-.*)?$/i, "");
  return !name || /^\d+$|[\da-f]{8}-[\da-f]{4}-|[a-f\d]{16}|^(?:observed-|codex-|agmsg:|pid[: -]|thread-|session-)/i.test(name)
    ? `${actor.kind === "human" ? "参加者" : "担当"} ${index + 1}` : name;
}
function stateOf(actor: OrreryActor): string {
  if (actor.observationState === "unobservable") return "観測できません";
  if (isOrreryActorWorking(actor)) return actor.lifecycleState === "tool-running" ? "ツール実行中" : "作業中";
  const states = { idle: "待機中", completed: "完了", failed: "失敗", blocked: "停止中", starting: "起動中",
    "awaiting-user": "入力待ち", disconnected: "切断", unobservable: "観測できません" };
  return states[actor.lifecycleState as keyof typeof states] ?? actor.backend;
}

type Person = Node<{ name: string; color: string; status: string; caption?: string; role?: string; below: boolean }, "person">;
type Route = Edge<{ pulses: string[] }, "route">;
const sides = [Position.Left, Position.Top, Position.Right, Position.Bottom];
function Participant({ data }: NodeProps<Person>) {
  return <div className="an-person" data-role={data.role} data-below={data.below} style={{ "--person": data.color } as React.CSSProperties}>
    {sides.map(side => <React.Fragment key={side}>
      <Handle position={side} type="source" id={side} />
      <Handle position={side} type="target" id={side} />
    </React.Fragment>)}
    <span className="an-avatar">{Array.from(data.name)[0]}</span>
    <div><strong>{data.name}</strong><small>{data.status}</small></div>
    {data.role && <span className="an-role">{data.role}</span>}
    {data.caption && <span className="an-speech">{data.caption}</span>}
  </div>;
}
function RouteEdge(props: EdgeProps<Route>) {
  // Separate the two directions at both ends, including opposite traffic on one pair.
  const horizontal = props.sourcePosition === Position.Left || props.sourcePosition === Position.Right;
  const dx = horizontal ? 0 : props.sourceY < props.targetY ? 10 : -10;
  const dy = !horizontal ? 0 : props.sourceX < props.targetX ? 6 : -6;
  const [path] = getBezierPath({
    ...props, sourceX: props.sourceX + dx, targetX: props.targetX + dx,
    sourceY: props.sourceY + dy, targetY: props.targetY + dy,
  });
  return <>
    <BaseEdge path={path} markerEnd={props.markerEnd} style={props.style} />
    {props.data?.pulses.map(id => <g className="an-packet" key={id} style={{ offsetPath: `path("${path}")` }}>
      <circle r="12" opacity=".18" /><circle r="6" stroke="white" strokeWidth={2} />
    </g>)}
  </>;
}
const nodeTypes = { person: Participant };
const edgeTypes = { route: RouteEdge };

function NetworkControls({ members }: { members: string }) {
  const { fitView, zoomIn, zoomOut } = useReactFlow();
  const ready = useNodesInitialized();
  const width = useStore(s => s.width);
  const height = useStore(s => s.height);
  const fit = () => fitView({ padding: { top: "22%", bottom: "22%", left: "7%", right: "7%" }, maxZoom: 1.25 });
  useLayoutEffect(() => {
    if (ready && width && height) void fit();
  }, [members, ready, width, height]);
  return <div className="an-controls">
    <button title="縮小" onClick={() => void zoomOut()}><Minus /></button>
    <button title="全体を表示" onClick={() => void fit()}><Maximize /></button>
    <button title="拡大" onClick={() => void zoomIn()}><Plus /></button>
  </div>;
}

function useObservations() {
  const [snapshot, setSnapshot] = useState<OrrerySnapshot | null>(null);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    const controller = new AbortController();
    let previous: OrrerySnapshot | null = null;
    const timers = new Set<number>();
    function render(next: OrrerySnapshot | null, live: boolean) {
      setConnected(live);
      if (!live || !next) {
        previous = null;
        setFresh(new Set());
        return;
      }
      if (previous) {
        const { evidence, sources } = previous;
        const known = new Set(evidence.map(m => m.id));
        const added = next.evidence.filter(m => !known.has(m.id) && sources.some(s =>
          s.state === "connected" && s.id === m.provenance.sourceId && s.hostId === m.provenance.hostId));
        if (added.length) {
          setFresh(current => new Set([...current, ...added.map(m => m.id)]));
          const timer = window.setTimeout(() => {
            setFresh(current => {
              const remaining = new Set(current);
              for (const m of added) remaining.delete(m.id);
              return remaining;
            });
            timers.delete(timer);
          }, 1500);
          timers.add(timer);
        }
      }
      previous = next;
      setSnapshot(next);
    }
    window.dispatchEvent(new CustomEvent("m3e:observe-network", { detail: { render, signal: controller.signal } }));
    return () => { controller.abort(); timers.forEach(clearTimeout); };
  }, []);
  return { snapshot, connected, fresh };
}

function Network({ close }: { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { snapshot, connected, fresh } = useObservations();
  const [chosen, choose] = useState<string | null>(null);
  const history = useRef<HTMLDivElement>(null);
  const [showAll, setShowAll] = useState(false);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const messages = useMemo(() => [...(snapshot?.evidence ?? [])].reverse()
    .sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt)), [snapshot]);
  const selected = messages.find(m => m.id === chosen);
  const current = selected ?? messages[0];
  // A single send may have one delivery record per recipient. Highlight all
  // routes of the newest send, but allow inspection of an individual route.
  const group = selected ? [selected] : !current ? [] : messages.filter(m =>
    m.sourceActorId === current.sourceActorId && m.sentAt === current.sentAt &&
    m.provenance.sourceRecordId === current.provenance.sourceRecordId);
  const destinations = new Set(group.map(m => m.targetActorId));
  const highlighted = new Set(group.map(m => m.id));
  useLayoutEffect(() => {
    if (!selected) history.current?.scrollTo(0, 0);
  }, [current?.id, selected?.id]);
  const participants = new Set(messages.flatMap(m => [m.sourceActorId, m.targetActorId]));
  const all = [...(snapshot?.actors ?? [])].sort((a, b) => a.id.localeCompare(b.id));
  const actors = showAll || !participants.size ? all : all.filter(a => participants.has(a.id));
  const labels = actors.map(nameOf);
  const seen = new Map<string, number>();
  const names = new Map(actors.map((a, i) => {
    const label = labels[i];
    const count = (seen.get(label) ?? 0) + 1;
    seen.set(label, count);
    return [a.id, count > 1 ? `${label} (${count})` : label];
  }));
  const nodes: Person[] = actors.map((actor, index) => {
    const theta = 2 * Math.PI * index / actors.length - (actors.length === 2 ? Math.PI : Math.PI / 2);
    const radius = Math.max(225, actors.length * 55);
    const sending = current?.sourceActorId === actor.id;
    const receiving = destinations.has(actor.id);
    return {
      id: actor.id, type: "person", ...cardSize, measured: cardSize,
      position: { x: Math.round(radius * Math.cos(theta)), y: Math.round(radius * .8 * Math.sin(theta)) },
      data: { name: names.get(actor.id)!, color: colors[index % colors.length], status: stateOf(actor), below: Math.sin(theta) > .001,
        role: sending ? "送信元" : receiving ? "宛先" : undefined, caption: sending ? text(current) : undefined },
    };
  });
  const byId = new Map(nodes.map(node => [node.id, node.position]));
  const routes: Route[] = [];
  for (const link of snapshot?.relations ?? []) {
    const source = link.sourceActorId, target = link.targetActorId;
    const a = byId.get(source), b = byId.get(target);
    if (!a || !b) continue;
    const horizontal = Math.abs(b.x - a.x) > 1.2 * Math.abs(b.y - a.y);
    const active = link.evidenceIds.some(id => highlighted.has(id));
    const pulses = selected ? [] : link.evidenceIds.filter(id => fresh.has(id));
    const color = active || pulses.length ? "var(--an-accent)" : "var(--an-line)";
    routes.push({
      id: link.id, type: "route", source, target, data: { pulses },
      sourceHandle: horizontal ? (b.x > a.x ? Position.Right : Position.Left) : (b.y > a.y ? Position.Bottom : Position.Top),
      targetHandle: horizontal ? (b.x > a.x ? Position.Left : Position.Right) : (b.y > a.y ? Position.Top : Position.Bottom),
      style: { stroke: color, strokeWidth: active ? 2.6 : 1.5 },
      markerEnd: { type: MarkerType.ArrowClosed, color, width: 8, height: 8 }, zIndex: active ? 1 : 0,
    });
  }
  const sources = snapshot?.sources ?? [];
  const available = sources.filter(s => s.state === "connected").length;
  const status = connected === false ? "接続が切れました" : !snapshot ? "接続中" :
    !sources.length || sources.every(s => s.state === "disabled") ? "観測元が未設定です" :
    !available ? "観測できません" : available < sources.length ? "一部の観測元が停止中" : "LIVE";
  return <dialog className="an-view" ref={ref} aria-label="Agent Network" onCancel={close}
    onKeyDown={e => e.stopPropagation()} onKeyUp={e => e.stopPropagation()}
    onCopy={e => e.stopPropagation()} onCut={e => e.stopPropagation()} onPaste={e => e.stopPropagation()}>
    <header className="an-header">
      <button onClick={close} aria-label="マップに戻る"><ArrowLeft /><span>マップに戻る</span></button>
      <h1><Waypoints /> Agent Network</h1>
      <span role="status" title="観測ストリームの接続状態" className="an-state" data-live={status === "LIVE"}><Radio />{status}</span>
    </header>
    <section className="an-map" aria-label="通信の経路">
      <div className="an-legend">
        <span>参加者 {nodes.length}人</span>
        {participants.size > 0 && participants.size < all.length &&
          <button onClick={() => setShowAll(!showAll)}>{showAll ? "通信した人のみ" : "全員を表示"}</button>}
      </div>
      <ReactFlow<Person, Route> nodes={nodes} edges={routes} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} deleteKeyCode={null}
        nodesFocusable={false} edgesFocusable={false} minZoom={0.05} maxZoom={2} fitView fitViewOptions={{ padding: .24, maxZoom: 1.25 }}>
        <Background gap={22} size={1.1} color="var(--an-dot)" />
        <NetworkControls members={JSON.stringify([...names.keys()])} />
      </ReactFlow>
      {!nodes.length && <div className="an-empty"><Waypoints /><strong>{available ? "最初の通信を待っています" : status}</strong>
        {connected && !available && <span>ローカルの観測元の設定と接続を確認してください。</span>}</div>}
    </section>
    <aside className="an-feed" aria-label="通信履歴">
      <header><h2>通信履歴</h2>
        {selected ? <button onClick={() => choose(null)}>最新に戻る<ChevronRight /></button> : <small>新しい順</small>}
      </header>
      <div className="an-list" ref={history}>
        {!messages.length && <p>{available ? "送信があると、ここに本文と宛先が表示されます。" : "表示できる通信はありません。"}</p>}
        {messages.slice(0, 200).map(m =>
          <button key={m.id} className="an-message" aria-pressed={highlighted.has(m.id)} onClick={() => choose(m === selected ? null : m.id)}>
            <span className="an-route"><strong>{names.get(m.sourceActorId)}</strong><ArrowRight /><strong>{names.get(m.targetActorId)}</strong>
              <time dateTime={m.sentAt}>{clock.format(Date.parse(m.sentAt))}</time></span>
            <span>{text(m)}</span>
          </button>)}
      </div>
    </aside>
  </dialog>;
}

export default React.memo(function AgentNetworkView(props: { close: () => void }) {
  return <ReactFlowProvider><Network {...props} /></ReactFlowProvider>;
});

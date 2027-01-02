import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { NodeDetails, NodePresentation } from "../rendering/node_presentation";
import { RAW_ID } from "./node_attribution_view";

const embeddedId = /\b(?:acct|sess|scope|thread|run|node|map|cmd|n|s|c|v|a)_[a-z0-9_-]+\b|\b[0-9a-f]{20,}\b/i;
// A generated session suffix is a single opaque token. Keep versioned model names readable.
const sessionId = /\b(?:observed|session|thread|run|node|map)-[a-z0-9_-]{6,}\b|\b(?:codex|claude)-(?=[a-z0-9]*\d)[a-z0-9]{6,}(?![a-z0-9-])/i;

export function NodeDetailsCard({ info, hidden }: { info: NodeDetails; hidden: string[] }) {
  const readable = (value: string) => !hidden.includes(value) && !RAW_ID.test(value)
    && !embeddedId.test(value) && !sessionId.test(value);
  return <>
    <strong>{readable(info.title) && info.title || "Agent"}</strong>
    <dl className="wb-node-fields">
      {info.fields.filter(([, value]) => readable(value)).map(([name, value]) =>
        <React.Fragment key={name}><dt>{name}</dt><dd>{value}</dd></React.Fragment>)}
      {info.messages?.map((line, i) =>
        <React.Fragment key={`message-${i}`}><dt>{i === 0 ? "最新" : `履歴 ${i}`}</dt><dd>{line}</dd></React.Fragment>)}
    </dl>
  </>;
}

type Hover = { nodeId: string; x: number; y: number };

export function NodeOverlay({ presentation, hidden }: { presentation: NodePresentation; hidden: string[] }) {
  const { legend, detailsFor } = presentation;
  const [hover, setHover] = useState<Hover | null>(null);
  const tip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const board = document.getElementById("board");
    const update = (event: Event) => setHover((event as CustomEvent<Hover | null>).detail);
    board?.addEventListener("m3e:node-hover", update);
    return () => board?.removeEventListener("m3e:node-hover", update);
  }, []);
  const info = hover && detailsFor(hover.nodeId);
  useLayoutEffect(() => {
    const el = tip.current;
    if (!hover || !el) return;
    const { x, y } = hover;
    el.style.left = Math.max(8, x + 24 + el.offsetWidth > innerWidth ? x - el.offsetWidth - 16 : x + 16) + "px";
    el.style.top = Math.max(8, Math.min(y + 16, innerHeight - el.offsetHeight - 8)) + "px";
  }, [hover, info]);
  return <>
    <details className="wb-node-legend" data-testid="agent-legend">
      <summary>{legend.title}</summary>
      <div>
        <strong>系統の輪</strong>
        <div className="wb-lineage">{legend.rings.map(({ label, color }) =>
          <span key={label}><i style={{ borderColor: color }} />{label}</span>)}</div>
        <p>稼働中・完了は通常表示。不在・引退は肖像を薄く表示します。</p>
        <div className="wb-activities">{legend.activities.map(({ label, glyph, color }) =>
          <span key={label}><b style={{ background: color }}>{glyph}</b>{label}</span>)}</div>
        <p><strong style={{ color: legend.contextColor }}>作業メモリ残量</strong>を円弧の長さで示します。100% で 270°、<strong style={{ color: legend.warningColor }}>20% 未満は赤</strong>、0% で消えます。</p>
        <span>右下の頭文字はモデルの提供元です。</span>
      </div>
    </details>
    {hover && info && <div ref={tip} role="tooltip" className="wb-node-tooltip">
      <NodeDetailsCard info={info} hidden={[...hidden, hover.nodeId]} />
    </div>}
  </>;
}

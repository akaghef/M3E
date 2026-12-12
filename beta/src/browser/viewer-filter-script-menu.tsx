import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { displayScripts, ruleId } from "./viewer-filter-scripts";
import assignedBranches from "./display-scripts/assigned-branches.mjs?raw";
import byAssignee from "./display-scripts/by-assignee.mjs?raw";

const examples = [
  {kind: "filter", name: "担当のある枝を強調", source: assignedBranches},
  {kind: "palette", name: "担当ごとの色分け", source: byAssignee},
] as const;

export function DisplayScriptMenu() {
  const state = useSyncExternalStore(displayScripts.subscribe, displayScripts.getSnapshot);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const add = async (source: string) => { try { await displayScripts.add(source); } catch (error) { displayScripts.report(error); } };
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return <div ref={root} className="viewer-filter-axis script-menu" onKeyDown={event => {
    if (event.key === "Escape" && open) { event.stopPropagation(); setOpen(false); trigger.current?.focus(); }
  }}>
    <button ref={trigger} type="button" aria-expanded={open} onClick={() => setOpen(!open)}
      className={state.active.length ? "is-active" : ""}>表示規則{state.active.length > 0 && <strong>{state.active.length}</strong>}</button>
    {open && <div className="viewer-filter-menu script-options" role="group" aria-label="このマップの表示規則">
      {examples.map(example => <fieldset key={example.kind}><legend>{example.kind === "filter" ? "フィルタ" : "パレット"}</legend>
        {state.entries.filter(entry => entry.kind === example.kind).map(entry => <div className="script-row" key={ruleId(entry)}>
          <label><input type="checkbox" checked={entry.enabled} onChange={e => displayScripts.enable(ruleId(entry), e.target.checked)} />{entry.name}</label>
          <button type="button" aria-label={entry.name + "をマップから外す"} title="マップから外す" onClick={() => displayScripts.remove(ruleId(entry))}>外す</button>
        </div>)}
        {!state.entries.some(e => ruleId(e) === ruleId(example)) && <button type="button" onClick={() => void add(example.source)}>
          ＋ {example.name}を追加</button>}
      </fieldset>)}
      <button type="button" onClick={() => input.current?.click()}>スクリプトを読み込む…</button>
      <input type="file" ref={input} hidden accept=".js,.mjs" multiple aria-label="表示規則のファイル" onChange={async event => {
        const files = Array.from(event.target.files || []); event.target.value = "";
        for (const file of files) {
          try {
            if (file.size > 262144) throw Error("スクリプトが大きすぎます。");
            await add(await file.text());
          } catch (error) { displayScripts.report(error); }
        }
      }}/>
    </div>}
    {state.error && <small role="alert">{state.error}</small>}
  </div>;
}

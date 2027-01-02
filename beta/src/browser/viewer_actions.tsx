import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { browserUrlPath } from "../shared/m3e_url";

type Catalog = { label: string; focus?: { source: string; members: string[] }; actions: Array<{key: string; label: string; hint: string; input: boolean; submit: string}> };
const url = browserUrlPath("/api/viewer-actions");
const headers = { "X-M3E-Action": "viewer" };

export function ViewerActions() {
  const [catalog, setCatalog] = useState<Catalog>();
  const [choice, setChoice] = useState("");
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  const busy = useRef(false);
  const load = async () => {
    try {
      const response = await fetch(url, {headers, cache:"no-store"});
      if (!response.ok) throw Error();
      const data: Catalog = await response.json();
      setCatalog(data);
      window.dispatchEvent(new CustomEvent("m3e:network-focus", { detail: data.focus ?? null }));
      setChoice(current => current || data.actions[0]?.key || "");
    } catch { setMessage("操作を取得できません"); }
  };
  useEffect(() => { void load(); }, []);
  const action = catalog?.actions.find(a => a.key === choice);
  if (!catalog?.actions.length) return null;
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!action || busy.current) return;
    busy.current = true;
    setPending(true);
    setMessage("");
    try {
      const response = await fetch(url, {method:"POST", headers:{...headers,"Content-Type":"application/json"},
        body:JSON.stringify({key:action.key, text:action.input ? text : ""})});
      const result = await response.json();
      setMessage(result.message || "実行結果を確認できません。履歴を確認してください");
      if (response.ok && result.ok) { setText(""); setChoice(""); }
      await load();
    } catch { setMessage("実行結果を確認できません。履歴を確認してください"); }
    finally { busy.current = false; setPending(false); }
  }
  return <>
    <button type="button" onClick={() => { void load(); modal.current?.showModal(); }}>{catalog.label}</button>
    {createPortal(<dialog className="wb-modal wb-viewer-actions" aria-label={catalog.label} ref={modal}>
      <form onSubmit={submit}>
        <header><h2>{catalog.label}</h2><button type="button" aria-label="閉じる" onClick={() => modal.current?.close()}>×</button></header>
        <select aria-label="操作" value={action?.key ?? ""} disabled={pending} onChange={e => {setChoice(e.target.value); setMessage(""); setText("");}}>
          {!action && <option value="" disabled>操作を選び直してください</option>}
          {catalog.actions.map(a => <option key={a.key} value={a.key}>{a.label}</option>)}
        </select>
        <p>{action?.hint}</p>
        {action?.input && <textarea aria-label="依頼内容" placeholder="依頼内容" rows={5} value={text} maxLength={4000}
          disabled={pending} onChange={e => setText(e.target.value)} />}
        <p role="status">{pending ? "処理中…" : message}</p>
        <div className="wb-modal-actions">
          <button type="submit" disabled={pending || !action || (action.input && !text.trim())}>{action?.submit ?? "実行"}</button>
        </div>
      </form>
    </dialog>,document.body)}
  </>;
}

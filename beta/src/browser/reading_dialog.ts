import { analyse, compareReadings, ends, slice, type Reading, type Card } from "../shared/graph_reading";
import type { Theme } from "../shared/design_tokens";
import { importGraph } from "../shared/graph_input";
import { caption, diagram, exportDiagram, label, relationStyle, saveFile, type Arrangement } from "./reading_output";

interface Actions {
  current: Reading;
  focus: string;
  theme: Theme;
  selection: Set<string>;
  reveal(id: string): void;
  revealEdge(id: string): void;
  apply?: (card: Card, title: string) => boolean;
  surface?: (view: Reading) => string;
  diagnostics: string;
  sameTitle?: (title:string)=>Promise<string>;
  create?: (view: Reading, file: string) => Promise<string>;
  trail: { name: string; enter: () => void }[];
  enter(id: string): (() => void) | undefined;
}
const sessions: Reading[] = [];
const clock = (time: string) => (Number.isFinite(Date.parse(time)) ? new Date(time).toLocaleString("ja-JP") : "時刻不明");
const duration = (start: string, end?: string) => {
  const ms = Date.parse(end || "") - Date.parse(start);
  return ms >= 0 ? Math.round(ms / 1000) + " 秒" : "不明";
};
function options(items: string[]) {
  return items.map((v, i) => '<option value="' + i + '">' + label(v) + "</option>").join("");
}
function button(text: string, action: () => void) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = caption(text);
  b.onclick = action;
  return b;
}

export function openReading(actions: Actions) {
  if (document.querySelector("dialog.reading")) return;
  const { current, theme } = actions;
  if (sessions[0]?.origin !== current.origin) sessions.length = 0;
  sessions.push(current);
  if (sessions.length > 12) sessions.shift();
  const versions = [...sessions],
    names = versions.map((v, i) => (v === current ? "現在の表示" : "記録 " + (i + 1)) + " · " + clock(v.time));
  let reading = current,
    focus = actions.focus,
    layout: Arrangement = "rank",
    page = 0;
  const dialog = document.createElement("dialog");
  dialog.className = "reading";
  dialog.setAttribute("aria-label", "関係と履歴");
  dialog.innerHTML = `
  <header><strong>関係と履歴</strong>
    <select aria-label="表示する記録" class="versions"></select>
    <button class="open-file">ファイルを開く</button><input hidden type="file" accept=".canvas,.json" multiple>
    <button class="create" hidden>別マップに取り込む</button>
    <select aria-label="書き出し形式" class="format">${options(["HTML", "SVG", "PNG", "サムネイル", "JSON・注釈付き"])}</select>
    <button class="save">書き出す</button><button class="close">閉じる</button>
  </header>
  <nav>
    <select aria-label="表示" class="mode">${options(["依存関係の表", "図", "グループ", "引き継ぎ", "履歴と比較"])}</select>
    <input type="search" placeholder="名前・本文・出典" aria-label="表示を絞る">
    <select aria-label="範囲" class="radius">${options(["全体", "1 本先まで", "2 本先まで", "選択だけ"])}</select>
    <select aria-label="配置" class="layout">${options(["依存の段", "元の位置", "グループ別"])}</select>
    <label><input class="inferred" type="checkbox">推定も表示</label>
    <label><input class="only-ask" type="checkbox">判断待ち</label>
  </nav>
  <div class="summary" role="status"></div>
  <section><div class="results"></div><aside><div class="inspected"></div>
    <label class="memo">選択への注釈<textarea rows="3" placeholder="直したい点を記入して JSON に添付"></textarea></label>
    <details><summary>描画の計測</summary><p class="diagnostics"></p></details>
  </aside></section>`;
  const el = <T extends HTMLElement = HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
  const select = (selector: string) => el<HTMLSelectElement>(selector);
  const output = el(".results"),
    detail = el(".inspected"),
    notice = el(".summary");
  const version = select(".versions"),
    mode = select(".mode"),
    radius = select(".radius"),
    query = el<HTMLInputElement>('[type="search"]');
  const memo = el<HTMLTextAreaElement>("textarea");
  const external = new Map<Reading, string>();
  const notes = new Map<Reading, Map<string, string>>();
  const inferred = el<HTMLInputElement>(".inferred");
  const onlyAsk = el<HTMLInputElement>(".only-ask");
  const layoutList = select(".layout");
  let baseline = versions.length > 1 ? versions.length - 2 : 0;
  let graph = analyse(reading),
    shown = reading,
    projection = graph;
  let group: string | undefined,
    timer = 0;
  const isCurrent = () => reading === current;
  const source = () => isCurrent() && actions.surface && layout === "source";
  const title = (id: string) => graph.nodes.get(id)?.title || "無題";
  const change = (next: Reading) => {
    const same = next.origin === reading.origin;
    reading = next;
    graph = analyse(reading);
    focus = same && graph.nodes.has(focus) ? focus : reading.nodes[0]?.id || "";
    group = undefined;
    page = 0;
    version.selectedIndex = versions.indexOf(reading);
    if (!same) {
      query.value = "";
      radius.selectedIndex = 0;
      onlyAsk.checked = false;
    }
    show();
  };
  const noteIndex = () => {
    if (!notes.has(reading)) notes.set(reading, new Map());
    return notes.get(reading)!;
  };
  function inspect(id: string, preview = false) {
    const item = projection.nodes.get(id);
    detail.replaceChildren();
    el("aside").scrollTop = 0;
    if (!preview) {
      memo.value = noteIndex().get(id) || "";
      memo.disabled = !item;
      el(".memo").firstChild!.textContent = "選択への注釈";
    }
    if (!item) return;
    const head = document.createElement("h3");
    head.textContent = caption(item.title);
    detail.append(head);
    if (isCurrent()) {
      detail.append(
        button("マップで開く", () => {
          dialog.close();
          actions.reveal(id);
        }),
      );
      if (!preview && actions.sameTitle) {
        const check = button("保存済みの同名ノードを数える", async () => {
          check.disabled = true;
          try {
            check.textContent = await actions.sameTitle!(item.title);
          } catch {
            check.textContent = "Neo4j を利用できません";
          } finally { check.disabled = false; }
        });
        detail.append(check);
      }
      const enter = actions.enter(id);
      if (enter)
        detail.append(
          button("スコープに入る", () => {
            dialog.close();
            enter();
          }),
        );
    }
    const text = (s: string) => {
      const p = document.createElement("p");
      p.textContent = caption(s);
      detail.append(p);
    };
    if (item.group) text(item.group);
    if (item.state) text(item.state);
    if (item.attention) text("判断待ち · " + item.attention);
    if (item.body) {
      const summary = document.createElement("summary");
      summary.textContent = "本文";
      const body = document.createElement("details");
      body.open = true;
      const p = document.createElement("p");
      p.textContent = caption(item.body);
      body.append(summary, p);
      detail.append(body);
    }
    if (item.source) {
      text(item.source);
      if (item.kind === "file" && !/^(?:\/|[a-z]+:)|(?:^|\/)\.\.(?:\/|$)/i.test(item.source)) {
        const a = document.createElement("a");
        a.href = "obsidian://open?file=" + encodeURIComponent(item.source);
        a.textContent = "Obsidian で開く";
        detail.append(a);
      }
    }
    const edges = projection.incident.get(id) ?? [];
    if (preview) return;
    text("接続 " + edges.length + " 本 · 到達可能な後続 " + projection.dag.successorCount.get(id) + " 件");
    for (const e of edges) {
      if (e.inferred && !inferred.checked) continue;
      const other = e.from === id ? e.to : e.from,
        style = relationStyle(e, theme);
      const line = document.createElement("div");
      line.className = "connection";
      line.style.borderColor = style.color;
      line.append(button(title(e.from) + " " + style.arrow + " " + title(e.to), () => choose(other)));
      const evidence = document.createElement("small");
      evidence.textContent = caption(
        [style.name, projection.dag.cyclicLinkIds.has(e.id) ? "閉路" : "", e.inferred ? "推定" : "", e.evidence]
          .filter(Boolean)
          .join(" · "),
      );
      line.append(evidence);
      if (isCurrent() && !e.parent && !e.inferred)
        line.append(
          button("線へ", () => {
            dialog.close();
            actions.revealEdge(e.id);
          }),
        );
      detail.append(line);
    }
  }
  function choose(id: string) {
    focus = id;
    if (radius.selectedIndex || group !== undefined || inferred.checked) {
      group = undefined;
      page = 0;
      show();
      return;
    }
    mark(id);
    inspect(id);
  }
  function mark(id: string) {
    const near = projection.around(id, 1);
    for (const element of output.querySelectorAll<HTMLElement>("[data-card]")) {
      const key = shown.nodes[Number(element.dataset.card)]?.id;
      element.classList.toggle("chosen", key === id);
      element.classList.toggle("near", near.has(key) && key !== id);
    }
    for (const path of output.querySelectorAll<SVGElement>("[data-line]")) {
      const e = shown.edges[Number(path.dataset.line)];
      path.classList.toggle("connected", !!e && (e.from === id || e.to === id));
    }
  }
  function bind() {
    for (const element of output.querySelectorAll<HTMLElement>("[data-card]")) {
      const id = shown.nodes[Number(element.dataset.card)].id;
      element.tabIndex = 0;
      element.onclick = () => choose(id);
      element.onkeydown = (e) => {
        if (e.key === "Enter") choose(id);
      };
      element.onpointerenter = () => {
        mark(id);
        if (focus !== id) inspect(id, true);
      };
      element.onpointerleave = () => {
        mark(focus);
        if (focus !== id) inspect(focus);
      };
    }
    mark(focus);
  }
  function legend() {
    const line = document.createElement("div");
    line.className = "legend";
    const seen = new Set<string>();
    for (const e of shown.edges) {
      const style = relationStyle(e, theme),
        name = style.arrow + " " + style.name + (e.inferred ? " · 推定" : "");
      if (seen.has(name)) continue;
      seen.add(name);
      const item = document.createElement("span");
      item.textContent = caption(name);
      item.style.borderBottom = "3px " + (e.inferred ? "dashed " : "solid ") + style.color;
      line.append(item);
    }
    output.append(line);
  }
  function renderTable() {
    const rows = shown.nodes.slice(page, page + 150).map((n, i) => {
      const incident = projection.incident.get(n.id) || [];
      const pre: string[] = [],
        post: string[] = [];
      for (const edge of incident) {
        const pair = ends(edge);
        if (!pair || edge.inferred) continue;
        if (pair[1] === n.id) pre.push(title(pair[0]));
        if (pair[0] === n.id) post.push(title(pair[1]));
      }
      const cycle = incident.some((e) => projection.dag.cyclicLinkIds.has(e.id));
      return (
        '<tr data-card="' +
        (page + i) +
        '"><th>' +
        label(n.title) +
        "<small>" +
        label(n.state || n.group) +
        "</small></th><td>" +
        projection.dag.rank.get(n.id) +
        (cycle ? " · 閉路" : "") +
        "</td><td>" +
        label(pre.join("、")) +
        "</td><td>" +
        label(post.join("、")) +
        "</td><td>" +
        label(n.attention || n.source || incident.find((e) => e.evidence)?.evidence || "") +
        "</td></tr>"
      );
    });
    output.innerHTML =
      "<table><thead><tr><th>項目</th><th>段</th><th>前提</th><th>後続</th><th>根拠・出典</th></tr></thead><tbody>" +
      rows.join("") +
      "</tbody></table>";
    if (page)
      output.append(
        button("前へ", () => {
          page -= 150;
          show();
        }),
      );
    if (page + 150 < shown.nodes.length)
      output.append(
        button("次へ", () => {
          page += 150;
          show();
        }),
      );
  }
  function renderGroups() {
    const groups = new Map<string, { size: number; degree: number }>();
    for (const n of shown.nodes) {
      const g = groups.get(n.group) || { size: 0, degree: 0 };
      g.size++;
      g.degree += projection.incident.get(n.id)?.length ?? 0;
      groups.set(n.group, g);
    }
    for (const [name, g] of [...groups].sort((a, b) => b[1].size - a[1].size)) {
      const row = document.createElement("div");
      const meter = document.createElement("meter");
      meter.max = shown.nodes.length;
      meter.value = g.size;
      row.append(
        button((name || "所属なし") + " · " + g.size + " 件 · 平均次数 " + (g.degree / g.size).toFixed(1), () => {
          group = name;
          mode.selectedIndex = 0;
          page = 0;
          show();
        }),
        meter,
      );
      output.append(row);
    }
  }
  function timeline() {
    const lanes = new Map<string, Card[]>();
    for (const n of shown.nodes) {
      if (n.kind !== "タスク") continue;
      const key = n.group || "担当未登録",
        list = lanes.get(key) ?? [];
      list.push(n);
      lanes.set(key, list);
    }
    if (lanes.size) {
      const table = document.createElement("table");
      const phases = ["未着手", "進行中", "停止", "完了", "取り下げ"];
      const header = table.createTHead().insertRow();
      for (const text of ["担当・所属", ...phases]) {
        const cell = document.createElement("th");
        cell.textContent = text;
        header.append(cell);
      }
      const body = table.createTBody();
      for (const [name, items] of lanes) {
        const tr = body.insertRow();
        tr.insertCell().textContent = caption(name);
        for (const phase of phases) {
          const cell = tr.insertCell();
          for (const item of items.filter((n) => n.state === phase)) cell.append(button(item.title, () => choose(item.id)));
        }
      }
      output.append(table);
    }
    for (const n of shown.nodes) {
      if (n.kind !== "タスク" && (n.state || n.attention))
        output.append(button([n.title, n.state, n.attention].filter(Boolean).join(" · "), () => choose(n.id)));
    }
    if (!shown.transfers.length) {
      output.append("この範囲に記録された通信はありません。");
      return;
    }
    const transfers = shown.transfers.map(
      (t) =>
        "<tr><td>" +
        label(clock(t.sent)) +
        "</td><td>" +
        label(title(t.from)) +
        " → " +
        label(title(t.to)) +
        "</td><td>" +
        label(t.state) +
        "</td><td>" +
        duration(t.sent, t.received) +
        "</td><td>" +
        duration(t.received || "", t.read) +
        "</td><td>" +
        label(t.body) +
        "</td></tr>",
    );
    output.insertAdjacentHTML(
      "beforeend",
      "<table><thead><tr><th>送信</th><th>引き継ぎ</th><th>状態</th><th>受領まで</th><th>受領から既読</th><th>本文</th></tr></thead><tbody>" +
        transfers.join("") +
        "</tbody></table>",
    );
  }
  function comparison() {
    const compatible = versions.filter((v) => v.origin === reading.origin);
    if (compatible.length < 2) {
      output.append("編集後に再度開くか、同じ出典の JSON を開いてください。記録はこのタブで直近 12 回分を保持します。");
      return;
    }
    if (versions[baseline]?.origin !== reading.origin) baseline = versions.indexOf(compatible[0]);
    const before = versions[baseline],
      picker = document.createElement("select");
    picker.setAttribute("aria-label", "基準の記録");
    picker.innerHTML = options(compatible.map((v) => names[versions.indexOf(v)]));
    picker.selectedIndex = compatible.indexOf(before);
    picker.onchange = () => {
      baseline = versions.indexOf(compatible[picker.selectedIndex]);
      show();
    };
    output.append(
      "基準 ",
      picker,
      button(timer ? "停止" : "時系列で再生", () => {
        if (timer) {
          stop();
          show();
          return;
        }
        let index = 0;
        change(compatible[index]);
        timer = window.setInterval(() => {
          index++;
          if (index === compatible.length - 1) stop();
          change(compatible[index]);
        }, 1200);
        show();
      }),
    );
    const diff = compareReadings(before, reading);
    const old = new Map(before.nodes.map((n) => [n.id, n]));
    const list = document.createElement("table");
    list.innerHTML = "<thead><tr><th>差分</th><th>基準</th><th>表示中</th></tr></thead>";
    const changedNodes: Card[] = [];
    for (const [id, what] of diff) {
      const a = old.get(id),
        b = graph.nodes.get(id);
      const n = b ?? a!;
      if (!n || !matches(n)) continue;
      changedNodes.push(n);
      const tr = document.createElement("tr");
      tr.insertCell().textContent = what;
      tr.insertCell().textContent = a ? caption([a.title, a.body].join("\n")) : "";
      tr.insertCell().textContent = b ? caption([b.title, b.body].join("\n")) : "";
      if (b) tr.cells[2].append(button("選択", () => choose(id)));
      if (actions.apply && a && b && a.title !== b.title && before === current && reading !== current)
        tr.cells[2].append(
          button("名前を採用", () => {
            if (actions.apply!(a, b.title)) dialog.close();
            else notice.textContent = "元の値または編集条件が変わりました。マップを確認してください。";
          }),
        );
      list.append(tr);
    }
    if (!changedNodes.length) {
      output.append(" 差分なし");
      return;
    }
    output.append(list);
    const keys = new Set(changedNodes.map((n) => n.id));
    const changes = { ...slice(reading, keys), nodes: changedNodes };
    output.insertAdjacentHTML("beforeend", diagram(changes, theme, "rank", analyse(changes), diff));
  }
  function stop() {
    clearInterval(timer);
    timer = 0;
  }
  function matches(n: Card) {
    const search = query.value.trim().toLowerCase();
    return (
      (group === undefined || n.group === group) &&
      (!onlyAsk.checked || n.attention || n.state === "判断待ち") &&
      (!search || [n.title, n.body, n.source, n.group].join("\n").toLowerCase().includes(search))
    );
  }
  function show() {
    const base =
      !radius.selectedIndex || inferred.checked || !reading.edges.some((e) => e.inferred)
        ? graph
        : analyse(slice(reading, new Set(graph.nodes.keys()), false));
    const scope =
      radius.selectedIndex === 3
        ? isCurrent()
          ? actions.selection
          : new Set([focus])
        : radius.selectedIndex
          ? base.around(focus, radius.selectedIndex)
          : undefined;
    const ids = new Set(reading.nodes.filter((n) => (!scope || scope.has(n.id)) && matches(n)).map((n) => n.id));
    shown = slice(reading, ids, inferred.checked);
    // Rebuild derived edges from visible witnesses, including after a JSON round trip.
    if (inferred.checked)
      shown.edges = shown.edges.filter(e => !(e.inferred && e.type === "間接依存" && e.id.startsWith('["via",')));
    projection = shown.nodes.length === reading.nodes.length && shown.edges.length === reading.edges.length
      ? graph : analyse(shown);
    if (inferred.checked && ids.has(focus)) {
      const derived = projection.infer(focus);
      if (derived.length) {
        shown.edges.push(...derived);
        projection = analyse(shown);
      }
    }
    el(".create").hidden = !actions.create || !external.has(reading) || !shown.nodes.length;
    output.replaceChildren();
    output.classList.remove("animate", "fit");
    output.scrollTop = 0;
    notice.textContent =
      (shown.nodes.length === reading.nodes.length ? "" : "全 " + reading.nodes.length + " 件のうち ") +
      shown.nodes.length + " 件 · " + shown.edges.length + " 本 · 閉路内 " + projection.dag.cyclicLinkIds.size + " 本";
    if (isCurrent() && actions.trail.length > 1)
      for (const entry of actions.trail) {
        notice.append(
          button("› " + entry.name, () => {
            dialog.close();
            entry.enter();
          }),
        );
      }
    if (group !== undefined)
      notice.append(
        button("全体 › " + (group || "所属なし") + " ×", () => {
          group = undefined;
          show();
        }),
      );
    try {
      if (mode.selectedIndex === 4) comparison();
      else if (!shown.nodes.length) output.append("条件に合う項目がありません。");
      else if (mode.selectedIndex === 0) {
        renderTable();
        legend();
        bind();
      } else if (mode.selectedIndex === 1) {
        legend();
        if (source()) output.insertAdjacentHTML("beforeend", actions.surface!(shown));
        else {
          const play = button("向きの例を再生", () => {
            play.textContent = output.classList.toggle("animate") ? "再生を停止" : "向きの例を再生";
          });
          const fit = button("全体を表示", () => {
            fit.textContent = output.classList.toggle("fit") ? "実寸に戻す" : "全体を表示";
          });
          output.append(play, fit);
          output.insertAdjacentHTML("beforeend", diagram(shown, theme, layout, projection));
          bind();
        }
      } else if (mode.selectedIndex === 2) renderGroups();
      else timeline();
    } catch (error) {
      notice.textContent = String(error);
    }
    inspect(focus);
  }
  version.innerHTML = options(names);
  version.selectedIndex = versions.length - 1;
  version.onchange = () => {
    stop();
    change(versions[version.selectedIndex]);
  };
  memo.oninput = () => {
    if (memo.value) noteIndex().set(focus, memo.value);
    else noteIndex().delete(focus);
  };
  el(".diagnostics").textContent = actions.diagnostics;
  for (const element of [mode, radius, layoutList, inferred, onlyAsk, query]) {
    element.oninput = () => {
      stop();
      page = 0;
      layout = (["rank", "source", "group"] as const)[layoutList.selectedIndex];
      show();
    };
  }
  el(".close").onclick = () => dialog.close();
  const input = el<HTMLInputElement>('[type="file"]');
  el(".open-file").onclick = () => input.click();
  input.onchange = async () => {
    stop();
    try {
      const files = Array.from(input.files ?? []);
      const added = await Promise.all(
        files.map(async (f) => {
          const data = JSON.parse(await f.text());
          const record = importGraph(data, f.name);
          if (data.format !== "M3E.reading.v1") external.set(record, f.name);
          if (data.annotations && typeof data.annotations === "object")
            notes.set(
              record,
              new Map<string, string>(
                Object.entries(data.annotations).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
              ),
            );
          return record;
        }),
      );
      for (const [i, view] of added.entries()) {
        versions.push(view);
        names.push(files[i].name + " · " + clock(view.time));
      }
      version.innerHTML = options(names);
      if (added.length) {
        baseline = versions.indexOf(current);
        mode.selectedIndex = 0;
        change(added[added.length - 1]);
      }
    } catch (error) {
      notice.textContent = error instanceof SyntaxError ? "JSON を読み取れません。" : String(error);
    }
    input.value = "";
  };
  const create = el<HTMLButtonElement>(".create");
  create.onclick = async () => {
    const file = external.get(reading);
    if (!file || !actions.create || create.disabled) return;
    create.disabled = true;
    try {
      const url = await actions.create(shown, file);
      notice.textContent = "推定した線を除いて新規マップに取り込みました。";
      const a = document.createElement("a");
      a.href = url;
      a.textContent = "開く";
      notice.append(a);
    } catch (error) {
      notice.textContent = String(error);
    } finally {
      create.disabled = false;
    }
  };
  el(".save").onclick = async () => {
    try {
      const kind = ["html", "svg", "png", "thumb", "json"][select(".format").selectedIndex];
      if (!shown.nodes.length) throw new Error("出力対象がありません。");
      if (kind === "json") {
        const annotations = Object.fromEntries([...noteIndex()].filter(([id]) => projection.nodes.has(id)));
        saveFile(
          new Blob([JSON.stringify({ ...shown, annotations }, null, 2)], { type: "application/json" }),
          "M3E-reading.json",
        );
      } else {
        const svg = source() ? actions.surface!(shown) : diagram(shown, theme, layout, projection);
        await exportDiagram(kind, svg, shown, projection, theme);
      }
    } catch (error) {
      notice.textContent = String(error);
    }
  };
  dialog.addEventListener("keydown", (e) => e.stopPropagation());
  dialog.onclose = () => {
    stop();
    dialog.remove();
  };
  document.body.append(dialog);
  dialog.showModal();
  show();
}

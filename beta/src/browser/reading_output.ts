import { FileText, Link, BookOpen, ListChecks, FolderOpen, Code, UserRound, type IconNode } from "lucide";
import { buildDirectScene, type DirectSceneRequest } from "../rendering/direct_scene";
import { ellipsize } from "../rendering/node_fields";
import { paintSvg } from "../rendering/paint_svg";
import { pictureForTile } from "../rendering/image_bitmaps";
import { branchColor, type Theme } from "../shared/design_tokens";
import { analyse, type Reading, type Connection } from "../shared/graph_reading";

export const escapeText = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const caption = (s: string) =>
  s.replace(
    /\b(?:[a-f\d]{8}-(?:[a-f\d-]{27,}|[a-f\d]{4}-[a-f\d-]+)|[a-f\d]{24,}|(?:n_|map_|observed-|codex-|agmsg:|thread-|session-|pid:)[\w:.-]+)\b/gi,
    "項目",
  );
export const label = (s: string) => escapeText(caption(s));
const icons = new Map<string, IconNode>([
  ["file", FileText],
  ["group", FolderOpen],
  ["link", Link],
  ["タスク", ListChecks],
  ["theorem", BookOpen],
  ["lemma", BookOpen],
  ["def", Code],
  ["definition", Code],
  ["code", Code],
  ["担当", UserRound],
]);
function symbol(kind: string, color: string) {
  const icon = icons.get(kind);
  if (!icon) return "";
  // Only static library primitives reach this serializer.
  const parts = icon
    .map(
      ([tag, props]) =>
        "<" +
        tag +
        " " +
        Object.entries(props)
          .map(([name, v]) => name + '="' + v + '"')
          .join(" ") +
        "/>",
    )
    .join("");
  return '<g transform="translate(-80 5) scale(.6)" fill="none" stroke="' + color + '" stroke-width="2">' + parts + "</g>";
}
export type Arrangement = "rank" | "source" | "group";
const terms = new Map([
  ["imports_from", "インポート"], ["inherits", "継承"], ["calls", "呼び出し"],
  ["uses", "使用"], ["contains", "包含"],
]);
// Reserve distinct palette positions for common dependency types, independently of filtering.
const branchByType = new Map([...terms.keys()].map((key, i) => [key, i]));
const leanRelation = /^(theorem|definition)_(type|value)_to_(theorem|definition)$/;
function relationName(type: string, match = leanRelation.exec(type)) {
  if (!match) return terms.get(type) ?? type;
  const owner = match[1] === "theorem" ? "定理" : "定義";
  const part = match[2] === "type" ? "型" : match[1] === "theorem" ? "証明" : "本体";
  return owner + "の" + part + "が" + (match[3] === "theorem" ? "定理" : "定義") + "を参照";
}
export function relationStyle(e: Connection, theme: Theme) {
  let hash = 0;
  for (const ch of e.type) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  const lean = leanRelation.exec(e.type);
  const index = lean ? (lean[2] === "type" ? 0 : 2) + (lean[3] === "definition" ? 0 : 1)
    : branchByType.get(e.type) ?? hash;
  return {
    name: relationName(e.type, lean),
    color: e.parent ? theme.groupLine : branchColor(theme, index),
    dash: e.inferred ? "5 5" : e.parent ? "2 3" : "none",
    arrow: e.direction === "forward" ? "→" : e.direction === "backward" ? "←" : e.direction === "both" ? "↔" : "—",
  };
}
function sheet(x: number, y: number, w: number, h: number, background: string, contents: string) {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
    [x, y, w, h].join(" ") +
    '" width="' +
    w +
    '" height="' +
    h +
    '" font-family="system-ui,sans-serif">' +
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" fill="' +
    background +
    '"/>' +
    contents +
    "</svg>"
  );
}

/** Snapshot only owned commands. Remove selection and navigation without changing the live scene. */
export function surfaceSvg(request: DirectSceneRequest, view: Reading) {
  const ids = new Set(view.nodes.map((n) => n.id)),
    links = new Set(view.edges.map((e) => e.id));
  const { snapshot } = buildDirectScene({
    ...request,
    fields: [],
    toggles: [],
    extraCommands: [],
    guide: null,
    nodes: request.nodes
      .filter((n) => ids.has(n.id))
      .map((n) => ({
        ...n,
        selected: false,
        primary: false,
        overview: false,
        neighbour: false,
        relationEndpoint: false,
        navigationTarget: false,
        dropTarget: false,
        opacity: 1,
        zoom: 1,
      })),
    groups: request.groups.filter((g) => ids.has(g.id)).map((g) => ({ ...g, selected: false })),
    annotations: ids.size === request.nodes.length ? request.annotations : [],
    edges: request.edges
      .filter((e) => ids.has(e.sourceNodeId) && ids.has(e.targetNodeId) && (e.kind === "edge" || links.has(e.id)))
      .map((e) => ({ ...e, selected: false, emphasized: false, progress: undefined })),
  });
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  const output: string[] = [];
  for (const c of snapshot.paintScene!.commands) {
    left = Math.min(left, c.bounds.x);
    top = Math.min(top, c.bounds.y);
    right = Math.max(right, c.bounds.x + c.bounds.width);
    bottom = Math.max(bottom, c.bounds.y + c.bounds.height);
    if (c.kind !== "image") {
      output.push(paintSvg([c]));
      continue;
    }
    const picture = pictureForTile(c.imageKey!);
    if (!picture?.image) {
      if (!c.missing?.length) throw new Error("画像の取得が完了していません。");
      output.push(paintSvg(c.missing));
      continue;
    }
    const canvas = document.createElement("canvas");
    const w = (canvas.width = Math.min(4096, Math.ceil((c.imageW || 1) * 2)));
    const h = (canvas.height = Math.min(4096, Math.ceil((c.imageH || 1) * 2)));
    const ctx = canvas.getContext("2d")!;
    if (c.clip === "circle") {
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, 2 * Math.PI);
      ctx.clip();
    }
    const sw = c.sourceW ?? picture.width,
      sh = c.sourceH ?? picture.height;
    const scale = c.fit === "contain" ? Math.min(w / sw, h / sh) : Math.max(w / sw, h / sh);
    const dw = c.fit ? sw * scale : w,
      dh = c.fit ? sh * scale : h;
    ctx.drawImage(picture.image, c.sourceX ?? 0, c.sourceY ?? 0, sw, sh, (w - dw) / 2, (h - dh) / 2, dw, dh);
    output.push(
      '<image transform="matrix(' +
        c.matrix.join(" ") +
        ')" x="' +
        c.x +
        '" y="' +
        c.y +
        '" width="' +
        c.imageW +
        '" height="' +
        c.imageH +
        '" href="' +
        canvas.toDataURL() +
        '"/>',
    );
  }
  if (!Number.isFinite(left)) throw new Error("出力する要素がありません。");
  return sheet(left - 20, top - 20, right - left + 40, bottom - top + 40, request.theme.ground, output.join(""));
}

export function diagram(view: Reading, theme: Theme, layout: Arrangement, graph: ReturnType<typeof analyse>, changes = new Map<string, string>()) {
  const { dag, incident } = graph;
  const columns = new Map<string, number>(),
    sizes = new Map<number, number>();
  // With no directed constraints the native parent tree supplies columns.
  const depths = new Map<string, number>();
  if (!dag.maxRank) {
    const children = new Map<string, string[]>(),
      owned = new Set<string>();
    for (const e of view.edges)
      if (e.parent) {
        const list = children.get(e.from) ?? [];
        list.push(e.to);
        children.set(e.from, list);
        owned.add(e.to);
      }
    const queue = view.nodes.filter((n) => !owned.has(n.id)).map((n) => n.id);
    for (const id of queue)
      for (const next of children.get(id) ?? []) {
        if (!depths.has(next)) {
          depths.set(next, (depths.get(id) ?? 0) + 1);
          queue.push(next);
        }
      }
  }
  const points = view.nodes.map((n) => {
    if (layout === "source" && n.x != null && n.y != null) return { x: n.x, y: n.y };
    if (!columns.has(n.group)) columns.set(n.group, columns.size);
    const col = layout === "group" ? columns.get(n.group)! : (depths.get(n.id) ?? dag.rank.get(n.id)!);
    const index = sizes.get(col) || 0;
    sizes.set(col, index + 1);
    return { x: col * 270, y: index * 98 };
  });
  const byKey = new Map(view.nodes.map((n, i) => [n.id, i]));
  const links = view.edges.map((e, i) => {
    const s = byKey.get(e.from)!,
      t = byKey.get(e.to)!;
    const a = points[s],
      b = points[t],
      style = relationStyle(e, theme);
    const color = dag.cyclicLinkIds.has(e.id) ? theme.states.error.line : style.color;
    const sign = a.x < b.x ? 1 : -1;
    const start = a.x + sign * 98,
      end = b.x - sign * 98;
    const mid = (a.x + b.x) / 2;
    let path: string;
    if (a.x === b.x) {
      path = `M ${a.x+98} ${a.y} c 65 -46 65 ${b.y-a.y+46} 0 ${b.y-a.y}`;
    } else if (layout !== "source" && Math.abs(a.x-b.x)>270) {
      // A skip across ranks must go through the gaps, not behind the intermediate cards.
      const row = a.y + (b.y > a.y ? 1 : -1) * (43 + (i%4)*4);
      const lead = start + sign*26, tail = end - sign*26;
      path = `M ${start} ${a.y} H ${lead} V ${row} H ${tail} V ${b.y} H ${end}`;
    } else {
      path = `M ${start} ${a.y} C ${mid} ${a.y} ${mid} ${b.y} ${end} ${b.y}`;
    }
    return (
      '<path data-line="' +
      i +
      '" data-flow="' +
      e.direction +
      '" d="' +
      path +
      '" fill="none" stroke="' +
      color +
      '" stroke-width="2" stroke-dasharray="' +
      style.dash +
      '" ' +
      (["backward", "both"].includes(e.direction) ? 'marker-start="url(#tip)" ' : "") +
      (["forward", "both"].includes(e.direction) ? 'marker-end="url(#tip)" ' : "") +
      "><title>" +
      label(style.name + " " + style.arrow + " " + e.evidence) +
      "</title></path>"
    );
  });
  const cards = view.nodes.map((n, i) => {
    const { x, y } = points[i],
      degree = incident.get(n.id)!.length,
      change = changes.get(n.id);
    const state = change === "削除" ? "error" : change === "追加" ? "done" : change || n.attention ? "awaiting" : n.tone;
    const tone = state && theme.states[state];
    const shape =
      n.kind === "theorem" || n.kind === "lemma"
        ? '<path d="M-99 0 -82 -31 H82 L99 0 82 31 H-82Z"'
        : '<rect x="-98" y="-31" width="196" height="62" rx="' + (n.kind === "group" ? 0 : n.kind === "file" ? 4 : 16) + '"';
    const summary = [change, n.attention ? "判断待ち" : n.state || n.kind, degree + " 本"].filter(Boolean).join(" · ");
    const full = caption(n.title);
    const text = ellipsize(full, 13, 156);
    const declaration = ["definition", "def", "lemma", "theorem"].includes(n.kind);
    const dot = declaration && text !== full ? full.lastIndexOf(".") : -1;
    const prefix = dot > 0
      ? `<text y="-13" fill="${theme.inkSoft}" text-anchor="middle" font-size="11">${escapeText(ellipsize(full.slice(0, dot), 11, 150))}</text>`
      : "";
    const visible = prefix ? ellipsize(full.slice(dot + 1), 13, 156) : text;
    return (
      '<g data-card="' +
      i +
      '" transform="translate(' +
      x +
      " " +
      y +
      ')"><title>' +
      label(n.title) +
      "</title>" +
      shape +
      ' fill="' +
      (tone?.soft || theme.surface) +
      '" stroke="' +
      (tone?.line || theme.nodeLine) +
      '" stroke-width="' +
      (degree >= 5 ? 3 : 1.5) +
      '"/>' +
      prefix +
      '<text y="' + (prefix ? 2 : -4) + '" fill="' +
      theme.ink +
      '" text-anchor="middle" font-size="13">' +
      escapeText(visible) +
      "</text>" +
      symbol(n.kind, theme.inkSoft) +
      '<text y="17" fill="' +
      (tone?.ink || theme.inkSoft) +
      '" text-anchor="middle" font-size="11">' +
      escapeText(ellipsize(caption(summary), 11, 120)) +
      "</text></g>"
    );
  });
  let l = points[0]?.x ?? 0,
    r = l,
    t = points[0]?.y ?? 0,
    b = t;
  for (const p of points) {
    l = Math.min(l, p.x);
    r = Math.max(r, p.x);
    t = Math.min(t, p.y);
    b = Math.max(b, p.y);
  }
  return sheet(
    l - 126,
    t - 64,
    r - l + 304,
    b - t + 128,
    theme.ground,
    '<defs><marker id="tip" orient="auto-start-reverse" markerWidth="7" markerHeight="7" refX="6" refY="3"><path d="M0 0L6 3L0 6z" fill="' +
      theme.inkSoft +
      '"/></marker></defs>' +
      links.join("") +
      cards.join(""),
  );
}

export function saveFile(blob: Blob, file: string) {
  const anchor = document.createElement("a");
  anchor.download = file;
  anchor.href = URL.createObjectURL(blob);
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
}

export async function exportDiagram(kind: string, svg: string, view: Reading, graph: ReturnType<typeof analyse>, theme: Theme) {
  if (kind === "html") {
    const { nodes, incident } = graph;
    const rows = view.nodes.map(n => {
      const relations = (incident.get(n.id) ?? []).map(edge => {
        const pair = edge.from === n.id;
        const other = nodes.get(pair ? edge.to : edge.from);
        const arrow = edge.direction === "both" ? "↔" : edge.direction === "none" ? "—"
          : pair === (edge.direction === "forward") ? "→" : "←";
        const context = [relationName(edge.type), edge.inferred && "推定", edge.evidence].filter(Boolean).join(" · ");
        return "<li>" + arrow + " " + label(other?.title || "無題") + "<small>" + label(context) + "</small></li>";
      });
      const location = n.source && !n.source.includes("://") ? n.source : "";
      const info = [n.state, location !== n.group && !location.startsWith(n.group + " · ") && n.group, location]
        .filter(Boolean).join(" · ");
      return "<tr><th scope='row'>" + label(n.title) + "<small>" + label(info) + "</small></th><td>" +
        label(n.body) + "</td><td><ul>" + relations.join("") + "</ul></td></tr>";
    }).join("");
    const html = `<!doctype html><html lang="ja"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>M3E · 関係と履歴</title>
<style>
body{max-width:76rem;margin:2em auto;padding:0 4%;font:15px/1.6 system-ui;color:${theme.ink};background:${theme.surface}}
h1{font-size:1.4em;margin-bottom:0}svg{max-width:100%;height:auto;display:block;margin:1.5em auto}
table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{text-align:left;vertical-align:top;overflow-wrap:anywhere;
padding:.85em;border-bottom:1px solid ${theme.nodeLine};white-space:pre-wrap}
thead{background:${theme.ground}}small{display:block;font-weight:400;color:${theme.inkSoft}}ul{list-style:none;margin:0;padding:0}
li+li{margin-top:.65em}@media(max-width:600px){thead{display:none}td,th{display:block;border:none}tr{display:block;border-top:1px solid ${theme.nodeLine}}}
</style><h1>M3E · 関係と履歴</h1>
<p>表示範囲に ${view.nodes.length} 件の項目と ${view.edges.length} 本の線があります。</p>${svg}
<table><thead><tr><th>項目と出典</th><th>本文</th><th>つながりと根拠</th></tr></thead><tbody>${rows}</tbody></table></html>`;
    saveFile(new Blob([html], { type: "text/html" }), "M3E.html");
    return;
  }
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  if (kind === "svg") {
    saveFile(blob, "M3E.svg");
    return;
  }
  const img = new Image();
  img.src = URL.createObjectURL(blob);
  try {
    await img.decode();
    const canvas = document.createElement("canvas");
    const scale = Math.min(2, (kind === "thumb" ? 384 : 4096) / Math.max(img.width, img.height));
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
    if (!png) throw new Error("画像に変換できません。");
    saveFile(png, kind === "thumb" ? "M3E-thumb.png" : "M3E.png");
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

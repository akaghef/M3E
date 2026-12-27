// Fictional tasks at different depths below one node that lists them (docs/03_Spec/Task_Node.md).
// Dates are local days. Tests fix the clock at NOW, so that 期限切れ and あと n日 do not move.

const TASK = "m3e:nodeType:task";
const LIST = "m3e:nodeType:taskList";
const NOW = "2026-12-27T03:00:00.000Z";

/** The stored due: the end of that local day. */
const due = (date) => new Date(`${date}T23:59:59.999`).toISOString();

const TITLES = {
  house: "新居の候補を二つに絞る", address: "住所変更の届けを出す", talk: "発表の題を決める", figure: "図の描き方をそろえる",
  contract: "契約の更新条件を選ぶ", cancelled: "旧い契約を解約する", order: "一覧の並び順を決める",
};
/** The two orders on 2026-12-27, worked out by hand from the values below. */
const DUE_ORDER = ["house", "order", "talk", "contract", "address", "figure"];
const PRIORITY_ORDER = ["house", "talk", "figure", "address", "order", "contract"];

function taskState() {
  const nodes = {};
  const add = (id, parentId, text, more = {}) => {
    nodes[id] = { id, parentId, children: [], text, collapsed: false, details: "", note: "", attributes: {}, link: "", nodeType: "text", ...more };
    if (parentId) nodes[parentId].children.push(id);
  };
  const task = (id, parentId, { date, ...fields } = {}) => {
    const values = { status: "open", ...fields, ...(date ? { due: due(date) } : {}) };
    add(id, parentId, TITLES[id], {
      extensions: [`${TASK}@1`], attributes: Object.fromEntries(Object.entries(values).map(([name, value]) => [`${TASK}/${name}`, value])),
    });
  };
  add("root", null, "受け箱（架空）", { extensions: [`${LIST}@1`], attributes: { [`${LIST}/order`]: "due" } });
  add("people", "root", "担当");
  add("aoki", "people", "あおき", { extensions: ["m3e:nodeType:agent-icon@1"] });
  add("ito", "people", "いとう", { extensions: ["m3e:nodeType:agent@1"] });
  add("home", "root", "家庭");
  add("moving", "home", "引っ越し");
  task("house", "moving", { date: "2026-12-25", priority: "0", assignee: '["aoki"]' });
  task("address", "moving", { date: "2027-01-16", priority: "2" });
  add("research", "root", "研究");
  add("slides", "research", "発表");
  task("talk", "slides", { date: "2026-12-28", priority: "1", assignee: '["ito"]' });
  task("figure", "slides", { priority: "1", status: "blocked" });
  add("work", "root", "仕事");
  task("contract", "work", { date: "2027-01-08" });
  task("cancelled", "work", { date: "2026-12-01", status: "done", priority: "0" });
  task("order", "root", { date: "2026-12-27", priority: "3", status: "in_progress" });
  return { rootId: "root", nodes, links: {} };
}

module.exports = { TASK, LIST, NOW, TITLES, DUE_ORDER, PRIORITY_ORDER, due, taskState };

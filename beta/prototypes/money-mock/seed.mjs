#!/usr/bin/env node
// Builds the money node mock: Swingby's workshop move and incorporation, about 100 nodes.
// Frame: the team map "Swingby将来" (expense brainstorm for the Tetra workshop move).
// Figures: meeting minutes 2026-09 to 2026-12 as collected in the budget review; guesses are marked 試算/不明.
// Money nodes carry the extension m3e:nodeType:money@1 and keep fields in m3e:nodeType:money/<field>
// (Database_Spec 10.9, 10.3). No totals are written: they are Σ values (9.1) computed by readers.
// Output: JSON for m3e_create kind import_structure, on stdout.
import { MONEY_EXTENSION, MONEY_EXTENSION_REF } from "../../dist/shared/money_card.js";

const MAN = 10000;
let seq = 0;
const nodes = [];
const byId = new Map();

function add(parent, title, money, extra = {}) {
  const id = `m${++seq}`;
  const node = { id, title, parent: parent ? parent.id : null, children: [], attributes: {} };
  if (money) {
    node.extensions = [MONEY_EXTENSION_REF];
    for (const [k, v] of Object.entries(money)) if (v !== undefined && v !== "") node.attributes[`${MONEY_EXTENSION}/${k}`] = String(v);
  }
  Object.assign(node, extra);
  if (parent) parent.children.push(id);
  nodes.push(node);
  byId.set(id, node);
  return node;
}
const cat = (p, title, flow, more = {}) => add(p, title, { kind: "区分", flow, ...more });
const sum = (p, title, flow, more = {}) => add(p, title, { kind: "集計", flow, ...more });
// item(parent, title, [min, max] in 万円 or null, freq, wallet, status, owner, source, flow)
const item = (p, title, range, freq, wallet, status, owner = "", source = "", flow = "出金") => add(p, title, {
  kind: "明細", flow, freq,
  min: range ? Math.round(range[0] * MAN) : undefined,
  max: range ? Math.round((range[1] ?? range[0]) * MAN) : undefined,
  wallet, status, owner, source,
});

const root = add(null, "Swingby 資金モック — 作業場移転と法人化");

// ── 入金 ──────────────────────────────────────────────
const income = cat(root, "入金", "入金");
const fee = cat(income, "部費", "入金");
item(fee, "部費 月5,000円×24人", [12], "月", "部", "試算", "ととめ", "12/03 不動産mtg", "入金");
item(fee, "現行の部費（年2万円か月2,000円）", [0.2, 2], "年", "部", "不明", "", "9/23 原文・11/07", "入金");
item(fee, "既存の部費残高", [30, 40], "一回", "部", "不明", "大石", "11/07・11/15 説明会", "入金");
const rentShare = cat(income, "家賃の負担", "入金");
item(rentShare, "テトラの家賃補助", [6], "月", "外部", "見込み", "ナバえもん", "12/03 不動産mtg", "入金");
item(rentShare, "個人負担（ナバえもんか、ぴるくるか）", [8], "月", "個人", "不明", "", "12/03 不動産mtg", "入金");
const capital = cat(income, "出資・資本", "入金");
item(capital, "ナバえもんの出資（現金）", [50], "一回", "個人", "試算", "ナバえもん", "11/03 法人化mtg", "入金");
item(capital, "手元キャッシュ", [267], "一回", "法人", "不明", "", "12/03 不動産mtg", "入金");
item(capital, "他の出資者", null, "一回", "個人", "不明", "", "11/15 説明会", "入金");
const biz = cat(income, "事業・協賛", "入金");
item(biz, "Aixeed 協賛", [300], "一回", "外部", "見込み", "あかげふ", "12/09 定例会", "入金");
item(biz, "カーボン製品受託（0〜2件）", [0, 100], "年", "法人", "試算", "こぶし21歳", "事業計画書", "入金");
item(biz, "ピッチ採択", [10], "一回", "外部", "試算", "", "11/09 ピッチ", "入金");
item(biz, "JISDA 支援契約", null, "一回", "法人", "見込み", "こぶし21歳", "12/09 定例会", "入金");
item(biz, "Store（Tシャツ・めるぽくん）", null, "年", "法人", "不明", "ぴるくる", "11/05 Store", "入金");

// ── 出金 ──────────────────────────────────────────────
const out = cat(root, "出金", "出金");

const init = sum(out, "作業場 初期費用", "出金", { freq: "一回", stated: 60 * MAN, source: "12/03 不動産mtg「約60万円」" });
const deposit = sum(init, "敷金・礼金・仲介手数料・初月賃料", "出金", { freq: "一回", stated: 52 * MAN, source: "敷金・礼金で52万円" });
item(deposit, "敷金（1か月）", [26], "一回", "法人", "見込み", "ぴるくる", "12/03 不動産mtg");
item(deposit, "礼金（1か月）", [26], "一回", "法人", "見込み", "ぴるくる", "12/03 不動産mtg");
item(deposit, "仲介手数料", [0, 28.6], "一回", "法人", "不明");
item(deposit, "前家賃・日割り賃料", [0, 26], "一回", "法人", "試算");
item(deposit, "保証会社・鍵交換", [2, 5], "一回", "法人", "試算");
const restore = sum(init, "旧作業場の原状回復・清掃・廃材処分", "出金");
item(restore, "什器・残置物の撤去", [3, 10], "一回", "部", "試算");
item(restore, "一般ごみ・産廃の分別処分", [3, 8], "一回", "部", "試算");
item(restore, "清掃・補修・立会い", [1, 3], "一回", "部", "試算");
const move = sum(init, "工具・機材・材料の運搬", "出金");
item(move, "トラック・レンタカー", [3, 6], "一回", "部", "試算", "ハム");
item(move, "梱包資材・養生", [1, 2], "一回", "部", "試算");
item(move, "大型機材の吊上げ・フォークリフト", [0, 10], "一回", "部", "不明");
item(move, "燃料・高速・駐車料金", [1, 2], "一回", "部", "試算");
const fitout = sum(init, "新拠点の作業台・収納・照明・換気・電源", "出金");
item(fitout, "作業台・固定治具", [5, 10], "一回", "法人", "試算");
item(fitout, "棚・ラック・材料保管", [5, 8], "一回", "法人", "試算");
item(fitout, "照明", [2, 4], "一回", "法人", "試算");
item(fitout, "局所排気・換気設備", [5, 15], "一回", "法人", "試算");
item(fitout, "専用回路・配線工事", [5, 20], "一回", "法人", "不明");
const safety = sum(init, "安全・防犯設備", "出金");
item(safety, "消火器・火災報知器", [1, 3], "一回", "法人", "試算");
item(safety, "救急箱・保護具", [1, 2], "一回", "部", "試算");
item(safety, "溶剤・接着剤の保管庫", [3, 6], "一回", "法人", "試算");
item(safety, "鍵交換・スマートロック", [1, 4], "一回", "法人", "試算");
const net = sum(init, "ネット回線・契約・保険の手続き", "出金");
item(net, "回線工事・開通手数料", [1, 3], "一回", "法人", "試算");
item(net, "ルーター・アクセスポイント", [1, 3], "一回", "法人", "試算", "あかげふ");
item(net, "契約書の印紙・保険の新規加入", [2, 5], "一回", "法人", "試算");

const fixed = sum(out, "作業場 固定費", "出金", { freq: "月", stated: 26 * MAN, source: "12/03 不動産mtg「家賃26万円」" });
item(fixed, "家賃（法人名義）", [26], "月", "法人", "確定", "ぴるくる", "12/03 不動産mtg（決定）");
item(fixed, "共益費・管理費", [0, 2], "月", "法人", "不明");
item(fixed, "電気（工作機械・空調）", [2, 5], "月", "法人", "試算");
item(fixed, "水道・ガス", [0.5, 1], "月", "法人", "試算");
item(fixed, "インターネット回線", [0.5], "月", "法人", "見込み", "あかげふ");
item(fixed, "ごみ回収・産廃処理", [1, 2], "月", "法人", "試算");
item(fixed, "消耗品の定期補充", [1, 3], "月", "部", "試算");
item(fixed, "火災・賠償・動産保険", [3, 6], "年", "法人", "試算");
item(fixed, "設備点検（消火器・電気・換気）", [2, 4], "年", "法人", "試算");

const corp = sum(out, "法人の設立と維持", "出金", { freq: "一回", stated: 10 * MAN, source: "法人化資料「最低6万円、余裕を見て10万円」" });
item(corp, "登録免許税（特定創業支援で6→3万円）", [3, 6], "一回", "法人", "試算", "ととめ", "11/05 Store");
item(corp, "官報公告（6万円か3.2万円）", [3.2, 6], "一回", "法人", "不明", "", "11/03 法人化mtg");
item(corp, "定款・印鑑・証明書", [1, 2], "一回", "法人", "試算", "ととめ");
item(corp, "業務執行社員の変更登記", [1, 6], "一回", "法人", "不明", "", "11/15 説明会");
item(corp, "年間の維持費", [8, 13], "年", "法人", "見込み", "", "法人化資料");
item(corp, "税理士", null, "年", "法人", "不明");

const activity = cat(out, "活動費", "出金");
const tf = sum(activity, "TF（試験飛行）の移動費", "出金", { freq: "年", stated: 100 * MAN, source: "1回約5万円×年20回" });
item(tf, "燃料・高速", [40], "年", "部", "試算");
item(tf, "レンタカー・トラック", [30], "年", "部", "試算");
item(tf, "宿泊", [15], "年", "個人", "試算");
item(tf, "駐車・その他", [6.6], "年", "部", "試算");
item(activity, "鳥人間コンテスト", [14.5], "年", "部", "見込み", "", "10/06 収益化会議");
item(activity, "交流会", [9], "年", "部", "見込み", "", "10/06 収益化会議");
item(activity, "部品展示会・作業場見学会", null, "年", "部", "不明");

const gear = cat(out, "設備・製作", "出金");
item(gear, "CNC", [30], "一回", "法人", "見込み", "ナバえもん");
item(gear, "熱線NC（12万円か10万円強）", [10, 12], "一回", "部", "不明", "", "10/19 熱線NCミーティング");
item(gear, "足場", null, "一回", "部", "不明");
item(gear, "FRP・樹脂・発泡材などの材料", [20, 40], "年", "部", "試算");
item(gear, "刃物・ビット・研磨材", [5, 10], "年", "部", "試算");
item(gear, "社用車の購入", null, "一回", "法人", "不明");
item(gear, "車の維持費", [20, 40], "年", "法人", "試算");

const tools = cat(out, "ソフト・ツール", "出金");
item(tools, "AI 利用費（年50万円か36万円）", [36, 50], "年", "法人", "試算", "あかげふ", "法人化資料・移転マップ");
item(tools, "Google AI Pro（年1万円か3.48万円）", [1, 3.48], "年", "法人", "不明");
item(tools, "Web サイト・ドメイン", [1], "年", "法人", "見込み");
item(tools, "GROWI・データ保存", null, "年", "法人", "不明");

const future = cat(out, "長期目標", "出金");
item(future, "世界記録挑戦（数千万円か、飛行調整だけで1,000万円）", [1000, 3000], "一回", "法人", "不明", "ナバえもん", "9/23 原文・法人化資料");

const check = add(root, "要確認（数字の食い違い）");
add(check, "家賃：月15〜25万円（10/06）、戸田は40万円（11/08）、新物件は26万円（12/03）");
add(check, "初期費用：約150万円（10/06・11/03）と約60万円（12/03）。物件が違う可能性");
add(check, "手元キャッシュ267万円に出資の払込が含まれるかが不明");

for (const n of nodes) if (Object.keys(n.attributes).length === 0) delete n.attributes;

const find = (title) => nodes.find((n) => n.title === title).id;
const links = [
  { source: find("個人負担（ナバえもんか、ぴるくるか）"), target: find("家賃（法人名義）"), label: "家賃26万円の一部", relation_type: "misc:funds", direction: "forward" },
  { source: find("テトラの家賃補助"), target: find("家賃（法人名義）"), label: "家賃26万円の一部", relation_type: "misc:funds", direction: "forward" },
  { source: find("部費 月5,000円×24人"), target: find("家賃（法人名義）"), label: "12万円を充てる案", relation_type: "misc:funds", direction: "forward" },
];

process.stdout.write(JSON.stringify({ structure: { roots: [root.id], nodes, links }, count: nodes.length }));

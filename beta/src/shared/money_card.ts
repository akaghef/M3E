// The money extension `m3e:nodeType:money` (Database_Spec 10.9) and its card.
// Field values live in attributes `m3e:nodeType:money/<field>` (10.3). Totals are Σ values
// (9.1): the card receives them already computed and never reads another node (10.6).

import type { SigmaDef, SigmaTypeDef, SigmaValue } from "./derived_values";
import { TASK_EXTENSION_DEF } from "./task_node";

export const MONEY_EXTENSION = "m3e:nodeType:money";
export const MONEY_EXTENSION_REF = `${MONEY_EXTENSION}@1`;

const key = (field: string) => `${MONEY_EXTENSION}/${field}`;
export const MONEY_ATTR = {
  kind: key("kind"),
  flow: key("flow"),
  min: key("min"),
  max: key("max"),
  freq: key("freq"),
  wallet: key("wallet"),
  status: key("status"),
  owner: key("owner"),
  source: key("source"),
  stated: key("stated"),
} as const;

export const MONEY_SIGMA = { min: "m3e:derived:moneyMin", max: "m3e:derived:moneyMax" } as const;

export type MoneyKind = "区分" | "明細" | "集計";
export const MONEY_FREQS = ["一回", "月", "年"] as const;
export type MoneyFreq = typeof MONEY_FREQS[number];
export type MoneyRange = [number, number];

const sigmaOver = (name: string, field: string[]): SigmaDef => ({
  name,
  over: "descendants",
  on: { [MONEY_ATTR.kind]: ["区分", "集計"] },
  where: { $extension: MONEY_EXTENSION, [MONEY_ATTR.kind]: "明細", [MONEY_ATTR.flow]: { $this: MONEY_ATTR.flow } },
  fn: "sum",
  field,
  by: MONEY_ATTR.freq,
  nested: "stop",
});

/**
 * The extensionDef of 10.9 with `derived` (10.8). The workspace has no route to register it yet
 * (MCP cannot write extensionDefs), so readers use this constant. Registering it is a gap.
 */
export const MONEY_EXTENSION_DEF: SigmaTypeDef & Record<string, unknown> = {
  kind: "extensionDef",
  name: MONEY_EXTENSION,
  version: 1,
  target: "node",
  label: "お金",
  fields: [
    { name: "kind", type: "enum", values: ["区分", "明細", "集計"], required: true, default: "明細" },
    { name: "flow", type: "enum", values: ["出金", "入金"], required: true, default: "出金" },
    { name: "min", type: "int" },
    { name: "max", type: "int" },
    { name: "freq", type: "enum", values: ["一回", "月", "年"], required: true, default: "一回" },
    { name: "wallet", type: "enum", values: ["部", "法人", "個人", "外部"] },
    { name: "status", type: "enum", values: ["確定", "見込み", "試算", "不明"] },
    { name: "owner", type: "list<nodeRef>" },
    { name: "source", type: "string" },
    { name: "stated", type: "int" },
  ],
  render: { attributes: Object.values(MONEY_ATTR), size: "attribute" },
  derived: [
    sigmaOver(MONEY_SIGMA.min, [MONEY_ATTR.min, MONEY_ATTR.max]),
    sigmaOver(MONEY_SIGMA.max, [MONEY_ATTR.max, MONEY_ATTR.min]),
  ],
};

/** Readers' built-in type definitions until the workspace can hold them. */
export const BUILTIN_SIGMA_TYPES: readonly SigmaTypeDef[] = [MONEY_EXTENSION_DEF, TASK_EXTENSION_DEF];

export interface MoneyCardContent {
  kind: "money";
  moneyKind: MoneyKind;
  flow: string;
  status: string;
  wallet: string;
  amount: string;
  totals: string[];
  stated: string;
  gap: "" | "match" | "over" | "under";
  footer: string;
}

export const MONEY_CARD_SIZE: Record<MoneyKind, { w: number; h: number }> = {
  明細: { w: 300, h: 50 },
  集計: { w: 460, h: 50 },
  区分: { w: 460, h: 50 },
};

type Attrs = Record<string, string | undefined>;

export function isMoneyNode(node: { extensions?: string[] } | undefined): boolean {
  return Boolean(node?.extensions?.some((entry) => entry === MONEY_EXTENSION_REF || entry.startsWith(`${MONEY_EXTENSION}@`)));
}

export function moneyKindOf(attrs: Attrs): MoneyKind {
  const raw = attrs[MONEY_ATTR.kind];
  return raw === "区分" || raw === "集計" ? raw : "明細";
}

function yen(raw: string | undefined): number | undefined {
  if (raw === undefined || raw.trim() === "") return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

/** 300000 -> "30万円", 15000 -> "1.5万円", 8000 -> "8,000円"; 100万円 and above drop the decimal. */
export function formatYen(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 10000) {
    const man = abs >= 1_000_000 ? Math.round(value / 10000) : Math.round(value / 1000) / 10;
    return `${man.toLocaleString("ja-JP")}万円`;
  }
  return `${Math.round(value).toLocaleString("ja-JP")}円`;
}

export function formatRange(range: MoneyRange): string {
  const [min, max] = range;
  if (min === max) return formatYen(min);
  const b = formatYen(max);
  if (!b.endsWith("万円")) return `${formatYen(min)}〜${b}`;
  // Write both ends in 万円 when the upper end is, so a range never mixes units.
  const man = Math.abs(max) >= 1_000_000 ? Math.round(min / 10000) : Math.round(min / 1000) / 10;
  return `${man.toLocaleString("ja-JP")}〜${b}`;
}

function itemRange(attrs: Attrs): MoneyRange | undefined {
  const min = yen(attrs[MONEY_ATTR.min]);
  const max = yen(attrs[MONEY_ATTR.max]);
  if (min === undefined && max === undefined) return undefined;
  return [min ?? max!, max ?? min!];
}

function freqOf(attrs: Attrs): MoneyFreq {
  const raw = attrs[MONEY_ATTR.freq];
  return raw === "月" || raw === "年" ? raw : "一回";
}

function freqSuffix(freq: MoneyFreq): string {
  return freq === "一回" ? "（一回）" : `／${freq}`;
}

function groupValue(value: SigmaValue | undefined, freq: MoneyFreq): number | undefined {
  const v = value?.value;
  return v && typeof v === "object" ? v[freq] : undefined;
}

/** The card's content from its own attributes and its own Σ values. */
export function moneyCardContent(attrs: Attrs, sigma: Record<`${string}:derived:${string}`, SigmaValue> = {}): MoneyCardContent {
  const moneyKind = moneyKindOf(attrs);
  const freq = freqOf(attrs);
  const lo = sigma[MONEY_SIGMA.min];
  const hi = sigma[MONEY_SIGMA.max];
  const totals = MONEY_FREQS.flatMap((f) => {
    const a = groupValue(lo, f), b = groupValue(hi, f);
    return a === undefined || b === undefined ? [] : [{ f, range: [a, b] as MoneyRange }];
  });
  const stated = yen(attrs[MONEY_ATTR.stated]);
  let gap: MoneyCardContent["gap"] = "";
  let statedText = "";
  if (stated !== undefined && moneyKind !== "明細") {
    statedText = `言われた${formatYen(stated)}`;
    const sum = totals.find((t) => t.f === freq)?.range;
    if (sum) {
      if (stated >= sum[0] && stated <= sum[1]) gap = "match";
      else {
        const diff = stated < sum[0] ? stated - sum[0] : stated - sum[1];
        gap = diff > 0 ? "over" : "under";
        statedText += `（差 ${diff > 0 ? "+" : "−"}${formatYen(Math.abs(diff))}）`;
      }
    }
  }
  const count = lo ? `明細 ${lo.n}件${lo.missing ? `・未定 ${lo.missing}件` : ""}` : "";
  const footer = [count, attrs[MONEY_ATTR.owner] || "", attrs[MONEY_ATTR.source] || ""].filter(Boolean).join(" · ");
  const range = itemRange(attrs);
  return {
    kind: "money",
    moneyKind,
    flow: attrs[MONEY_ATTR.flow] === "入金" ? "入金" : "出金",
    status: attrs[MONEY_ATTR.status] || "",
    wallet: attrs[MONEY_ATTR.wallet] || "",
    amount: moneyKind === "明細" ? (range ? `${formatRange(range)}${freqSuffix(freq)}` : "金額未定") : "",
    totals: moneyKind === "明細" ? [] : (totals.length ? totals.map((t) => `${t.f} ${formatRange(t.range)}`) : ["内訳なし"]),
    stated: statedText,
    gap,
    footer,
  };
}

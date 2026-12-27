import type { ExtensionDefRecord, ExtensionField } from "./types";

export const AGENT_ICON_EXTENSION_NAME = "m3e:nodeType:agent-icon";
export const AGENT_ICON_REF = `${AGENT_ICON_EXTENSION_NAME}@1`;
export const AGENT_ICON_AVATAR_KEY = `${AGENT_ICON_EXTENSION_NAME}/avatar`;
export const states = ["running", "finished", "gone", "retired"] as const;
export const activities = ["working", "waiting", "ask", "question"] as const;

const fields: ExtensionField[] = [
  { name: "avatar", type: "string", required: false },
  { name: "state", type: "enum", values: [...states] },
  { name: "activity", type: "enum", values: [...activities] },
  { name: "contextRemaining", type: "int" },
  { name: "provider", type: "string" },
  { name: "model", type: "string" },
  { name: "role", type: "string" },
  { name: "task", type: "string" },
  { name: "lastActive", type: "time" },
];

export const agentIconAttributes = fields.map(field => `${AGENT_ICON_EXTENSION_NAME}/${field.name}`);
export const AGENT_ICON_EXTENSION_DEF: ExtensionDefRecord = {
  kind: "extensionDef", name: AGENT_ICON_EXTENSION_NAME, version: 1, target: "node",
  label: "Agent icon", description: "A circular avatar and a label beside it.",
  fields, render: { attributes: agentIconAttributes, size: "fixed" }, rev: 1,
};

export function isContextRemaining(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100;
}

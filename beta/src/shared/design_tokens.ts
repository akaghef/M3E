/**
 * Every colour value of M3E. No other file under src/browser, src/rendering, src/shared or viewer.css
 * may hold one (tests/unit/design_tokens.test.ts rejects it): they name a role from this file.
 *
 *   palette   the Swingby design system, blue-red set. Nothing outside this file reads it.
 *   roles     what a colour is for. One value per theme, so a theme is one table.
 *   states    the seven state colours of .kiro/steering/color_semantics.md, by meaning.
 *   data      colours stored in maps or naming an outside party. They do not follow the theme.
 *
 * The idea behind the roles, from the design system:
 *   navy     is the text and the structure (ink, scope outline). In the dark theme the ground is black and white takes this part
 *   magenta  is the one thing the user is operating on now (accent: selection, active control, action)
 *   cyan     is a connection or a destination (line, target). A line or a face, never text
 *   beige    supports without speaking (ground, rule, scope face, group)
 *   states   are said by the state colours only, and a state colour says nothing else
 *
 * viewer.css and workbench-ui.css read `var(--ink-soft)`; the Canvas and WebGL painters read `theme.inkSoft`.
 */

const palette = {
  navy: "#193855",
  magenta: "#cb0e55",
  cyan: "#3fbee0",
  beige: "#e9dac4",
  tableTint: "#f7f3ed",
  muted: "#6b7882",
  placeholder: "#b2babf",
  white: "#ffffff",
} as const;

const light = {
  // Ground: what lies behind everything.
  ground: palette.tableTint,
  grid: "#efe4d4",
  veil: "rgba(255, 255, 255, 0.33)",
  scrim: "rgba(25, 56, 85, 0.4)",
  // Faces: what things stand on.
  surface: palette.white,
  panel: "rgba(255, 255, 255, 0.96)",
  tint: palette.tableTint,
  inverse: palette.navy,
  /** A short message over the map. */
  notice: palette.navy,
  onNotice: palette.white,
  onInverse: palette.white,
  rule: palette.beige,
  shadow: "rgba(25, 56, 85, 0.16)",
  // Text.
  ink: palette.navy,
  inkSoft: "#4a6076",
  muted: palette.muted,
  faint: palette.placeholder,
  halo: palette.white,
  // Nodes and scopes.
  node: palette.white,
  nodeLine: "#8092a2",
  scope: palette.beige,
  scopeLine: palette.navy,
  group: "rgba(233, 218, 196, 0.28)",
  groupLine: "#8092a2",
  disc: palette.cyan,
  discLine: palette.navy,
  // Connections: edges, links, and where a move would land.
  line: palette.cyan,
  lineSoft: "#e8f7fb",
  lineLabel: "#4a6076",
  guide: "rgba(63, 190, 224, 0.4)",
  focus: "rgba(63, 190, 224, 0.4)",
  target: palette.cyan,
  targetSoft: "#e8f7fb",
  // The current operation.
  // `accent` is a line, a dot or a fill. Letters use `accentInk`.
  accent: palette.magenta,
  accentInk: palette.magenta,
  accentLine: "rgba(203, 14, 85, 0.5)",
  accentSoft: "#fae7ee",
  accentWash: "rgba(203, 14, 85, 0.06)",
  accentFill: palette.magenta,
  onAccent: palette.white,
  // Destructive actions and broken things.
  danger: "#d4380d",
  dangerSoft: "#fbebe7",
};

export type ColorRole = keyof typeof light;

/**
 * Black, not a dark navy: on black the magenta, cyan and beige of the palette can stay as they are.
 * Text on or beside magenta is white here (accentInk), because magenta letters sink into a dark face.
 */
const dark: Record<ColorRole, string> = {
  ground: "#0a0a0a",
  grid: "rgba(233, 218, 196, 0.055)",
  veil: "rgba(0, 0, 0, 0.2)",
  scrim: "rgba(0, 0, 0, 0.65)",
  surface: "#171717",
  panel: "rgba(20, 20, 20, 0.97)",
  tint: "rgba(255, 255, 255, 0.08)",
  inverse: palette.white,
  notice: palette.white,
  onNotice: "#0a0a0a",
  onInverse: "#0a0a0a",
  rule: "rgba(233, 218, 196, 0.2)",
  shadow: "rgba(0, 0, 0, 0.6)",
  ink: palette.white,
  inkSoft: "#d4d4d4",
  muted: "#a3a3a3",
  faint: "#757575",
  halo: "rgba(10, 10, 10, 0.8)",
  node: "#171717",
  nodeLine: "rgba(233, 218, 196, 0.6)",
  scope: "#2b2723",
  scopeLine: palette.beige,
  group: "rgba(233, 218, 196, 0.06)",
  groupLine: "rgba(233, 218, 196, 0.5)",
  disc: palette.cyan,
  discLine: palette.white,
  line: palette.cyan,
  lineSoft: "rgba(63, 190, 224, 0.16)",
  lineLabel: "#d4d4d4",
  guide: "rgba(63, 190, 224, 0.45)",
  focus: "rgba(63, 190, 224, 0.45)",
  target: palette.cyan,
  targetSoft: "rgba(63, 190, 224, 0.18)",
  accent: palette.magenta,
  accentInk: palette.white,
  accentLine: "rgba(203, 14, 85, 0.75)",
  accentSoft: "rgba(203, 14, 85, 0.45)",
  accentWash: "rgba(203, 14, 85, 0.16)",
  accentFill: palette.magenta,
  onAccent: palette.white,
  danger: "#ff8a66",
  dangerSoft: "rgba(255, 138, 102, 0.16)",
};

/** A state as a line or dot, as text, and as the face behind that text. */
export interface StateColor { line: string; ink: string; soft: string }
export type StateName = "normal" | "awaiting" | "stalled" | "done" | "error" | "archived" | "unset";

const lightStates: Record<StateName, StateColor> = {
  normal: { line: "#3978d4", ink: "#245ca8", soft: "#e8f0fb" },
  awaiting: { line: "#e5b91f", ink: "#8a6a00", soft: "#fff6d6" },
  stalled: { line: "#df7b24", ink: "#a34f0b", soft: "#fff3e2" },
  done: { line: "#34935c", ink: "#247444", soft: "#e6f4ec" },
  error: { line: "#c94747", ink: "#a52f2f", soft: "#fdecea" },
  archived: { line: "#7d8797", ink: "#586171", soft: "#eef1f5" },
  // White is the colour of `unset`: a white face, with a line only so that it can be seen.
  unset: { line: "#687181", ink: "#687181", soft: "#ffffff" },
};

const darkStates: Record<StateName, StateColor> = {
  normal: { line: "#3978d4", ink: "#93c5fd", soft: "rgba(57, 120, 212, 0.2)" },
  awaiting: { line: "#e5b91f", ink: "#fde68a", soft: "rgba(229, 185, 31, 0.2)" },
  stalled: { line: "#df7b24", ink: "#fdba74", soft: "rgba(223, 123, 36, 0.2)" },
  done: { line: "#34935c", ink: "#86efac", soft: "rgba(52, 147, 92, 0.2)" },
  error: { line: "#c94747", ink: "#fca5a5", soft: "rgba(201, 71, 71, 0.2)" },
  archived: { line: "#7d8797", ink: "#cbd5e1", soft: "rgba(125, 135, 151, 0.2)" },
  unset: { line: dark.inkSoft, ink: dark.inkSoft, soft: dark.surface },
};

export type ThemeName = "light" | "dark";

export type Theme = Record<ColorRole, string> & {
  name: ThemeName;
  states: Record<StateName, StateColor>;
  /** Parent edges take these in turn, so that neighbouring branches can be told apart. */
  branch: readonly string[];
};

const BRANCH = [palette.cyan, "#6f93ad", "#2ba5c9", "#8fa9bb", "#58c9e6"];

export const THEMES: Record<ThemeName, Theme> = {
  light: { name: "light", ...light, states: lightStates, branch: BRANCH },
  dark: { name: "dark", ...dark, states: darkStates, branch: BRANCH },
};

export function branchColor(theme: Pick<Theme, "branch">, index: number): string {
  return theme.branch[Math.abs(Math.round(index)) % theme.branch.length]!;
}

/** The state each node status stands for. The dash of the outline tells statuses of one colour apart. */
export const NODE_STATUS_STATE = {
  placeholder: "unset",
  confirmed: "done",
  contested: "error",
  frozen: "archived",
  active: "normal",
  review: "awaiting",
} as const satisfies Record<string, StateName>;

export type NodeStatus = keyof typeof NODE_STATUS_STATE;

export function nodeStatusColor(theme: Pick<Theme, "states">, status: NodeStatus): StateColor {
  return theme.states[NODE_STATUS_STATE[status]];
}

/** Certainty from 0 (red) through 0.5 (yellow) to 1 (green). A measure, not a state. */
export function certaintyColor(certainty: number): string {
  const v = Math.max(0, Math.min(1, certainty));
  if (v <= 0.5) return `rgb(220,${Math.round(60 + v * 2 * 160)},40)`;
  return `rgb(${Math.round(220 - (v - 0.5) * 2 * 180)},${Math.round(180 + (v - 0.5) * 2 * 40)},40)`;
}

/** Stored in maps when the user draws, colours or reviews. Changing one changes only what is made from then on. */
export const AUTHORED_COLORS = {
  pen: "#242424",
  pens: ["#242424", "#7c3cff", "#e64980", "#2f9e44"],
  highlighter: "#ffd43b",
  relationEdge: "#2f7d6d",
  accepted: { fill: "#d4edda", border: "#2d8c4e" },
  rejected: { fill: "#f8d7da", border: "#d94040" },
  /** Neutral, four steps of urgency, four steps of importance. */
  nodeSwatches: [
    { label: "Clear", color: "" },
    { label: "White", color: "#ffffff" },
    { label: "Urgent low", color: "#ffe5b4" },
    { label: "Urgent mid", color: "#ffb074" },
    { label: "Urgent high", color: "#ff6b4a" },
    { label: "Urgent top", color: "#ff0000" },
    { label: "Important low", color: "#e1ecff" },
    { label: "Important mid", color: "#9ec5ff" },
    { label: "Important high", color: "#5a8dff" },
    { label: "Important top", color: "#0000ff" },
  ],
} as const;

/** The marks on an Agent icon. */
export const AGENT_ICON_COLORS = {
  lineage: { parent: "#ff9d2e", child: "#9d7bff", both: "#3fd6a0" },
  activity: { working: "#087a53", waiting: "#526079", ask: "#c63a20", question: "#235dcc" },
  context: "#087e92",
  contextLow: "#dc3a25",
  providers: { anthropic: "#ac482b", openai: "#087363", google: "#225cca", local: "#56576b" } as Record<string, string>,
  otherProvider: "#6947aa",
  mark: "#ffffff",
} as const;

const kebab = (name: string): string => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

function declarations(theme: Theme): string {
  const lines = (Object.keys(light) as ColorRole[]).map((role) => `  --${kebab(role)}: ${theme[role]};`);
  for (const [name, state] of Object.entries(theme.states)) {
    lines.push(`  --state-${name}: ${state.line};`, `  --state-${name}-ink: ${state.ink};`, `  --state-${name}-soft: ${state.soft};`);
  }
  // Two heights only: a panel floats, a card rests.
  lines.push("  --shadow-high: 0 12px 30px var(--shadow);", "  --shadow-low: 0 2px 8px var(--shadow);");
  return lines.join("\n");
}

/**
 * The same tables as CSS custom properties. vite.config.mjs writes it to dist/browser/theme.css.
 * `.paper` is a card that stays light in every theme (meeting, money and image cards).
 */
export function themeCss(): string {
  return [
    "/* Generated from src/shared/design_tokens.ts by vite.config.mjs. */",
    `:root,\n.paper {\n  color-scheme: light;\n${declarations(THEMES.light)}\n}`,
    `:root[data-theme="dark"] {\n  color-scheme: dark;\n${declarations(THEMES.dark)}\n}`,
    "",
  ].join("\n\n");
}

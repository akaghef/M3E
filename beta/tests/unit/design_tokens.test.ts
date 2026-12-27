import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { NODE_STATUS_STATE, themeCss, THEMES } from "../../src/shared/design_tokens";

const beta = path.resolve(__dirname, "../..");
const TOKENS = "src/shared/design_tokens.ts";
/** A map for the layout tests. Its stored link colour is data, and the golden files hold it. */
const FIXTURE = "src/node/layout_capture.ts";
const withoutComments = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");

/** Display scripts (`.mjs`) are left out: a script the user runs brings its own colours. */
function files(dir: string): string[] {
  return readdirSync(path.join(beta, dir), { withFileTypes: true }).flatMap((entry) => {
    const name = `${dir}/${entry.name}`;
    return entry.isDirectory() ? files(name) : /\.(css|tsx?)$/.test(name) ? [name] : [];
  });
}

const painted = ["viewer.css", ...["src/browser", "src/rendering", "src/shared", "src/node"].flatMap(files)]
  .filter((name) => name !== TOKENS && name !== FIXTURE);

const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi;
const FUNCTION = /\b(?:rgba?|hsla?|oklch|lab)\(\s*[\d.]/gi;
const NAMED = /(?:color|background|fill|stroke|border|shadow)[\w-]*\s*[:=]\s*["'`]?[^;,"'`\n]*(?<![\w-])(?:white|black|red|green|blue|gr[ae]y|orange|purple|yellow)(?![\w-])/gi;

function literals(text: string): string[] {
  // Comments speak of colours, and `&#039;` is a character. A selector such as "#add" is not a colour value.
  const code = withoutComments(text).replace(/&#\d+;/g, "");
  return [...code.matchAll(HEX), ...code.matchAll(FUNCTION), ...code.matchAll(NAMED)].map((match) => match[0]);
}

describe("design tokens", () => {
  test("no file but the token table holds a colour value", () => {
    const found = painted.flatMap((name) => literals(readFileSync(path.join(beta, name), "utf8")).map((value) => `${name}: ${value}`));
    expect(found).toEqual([]);
  });

  test("the search finds each way to write a colour", () => {
    expect(literals("a { color: #cb0e55; }")).toHaveLength(1);
    expect(literals("a { fill: rgba(25, 56, 85, 0.4); }")).toHaveLength(1);
    expect(literals("a { background: white; }")).toHaveLength(1);
    expect(literals('paintStyle({ fill: "#fff" })')).toHaveLength(1);
    expect(literals("a { white-space: nowrap; color: var(--ink); }")).toEqual([]);
  });

  test("every role a stylesheet names is defined in both themes", () => {
    const css = themeCss();
    const [light, dark] = css.split(':root[data-theme="dark"]');
    const defined = (block: string) => new Set([...block.matchAll(/^\s*(--[\w-]+):/gm)].map((match) => match[1]!));
    expect([...defined(dark!)].sort()).toEqual([...defined(light!)].sort());

    const own = new Set<string>();
    const used = new Map<string, string>();
    for (const name of painted) {
      const text = withoutComments(readFileSync(path.join(beta, name), "utf8"));
      for (const match of text.matchAll(/(--[\w-]+)["']?\s*:/g)) own.add(match[1]!);
      for (const match of text.matchAll(/setProperty\(\s*["'](--[\w-]+)/g)) own.add(match[1]!);
      // A name built in a template (`--state-${state}`) or with a fallback value needs no definition here.
      for (const match of text.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)) used.set(match[1]!, name);
    }
    const missing = [...used].filter(([role]) => !defined(light!).has(role) && !own.has(role)).map(([role, name]) => `${name}: ${role}`);
    expect(missing).toEqual([]);
  });

  test("the seven state colours are the ones of the convention, and each node status is one of them", () => {
    const names = ["normal", "awaiting", "stalled", "done", "error", "archived", "unset"];
    for (const theme of Object.values(THEMES)) expect(Object.keys(theme.states)).toEqual(names);
    expect(Object.values(NODE_STATUS_STATE).every((state) => names.includes(state))).toBe(true);
  });

  test("text is readable on the faces it stands on in the light theme", () => {
    const { light } = THEMES;
    const luminance = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
        .map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: string, b: string) => {
      const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
      return (high + 0.05) / (low + 0.05);
    };
    const pairs: Array<[string, string]> = [
      [light.ink, light.ground], [light.ink, light.scope], [light.ink, light.disc], [light.inkSoft, light.ground],
      [light.accentInk, light.accentSoft], [light.onAccent, light.accentFill], [light.onInverse, light.inverse],
      ...Object.values(light.states).map((state): [string, string] => [state.ink, state.soft]),
    ];
    for (const [text, face] of pairs) expect(contrast(text, face), `${text} on ${face}`).toBeGreaterThanOrEqual(4.5);
    // Small secondary text on white. On the beige ground it is a little lower, as in the design system.
    expect(contrast(light.muted, light.surface)).toBeGreaterThanOrEqual(4.5);
  });
});

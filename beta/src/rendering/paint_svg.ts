import type { PaintCommand } from "./webgl_scene_tiles";

// Paint commands as SVG markup: what a painter of an extension draws, on the surfaces whose scene is
// still SVG, and later in an exported file. The colours and lengths go into `style`, because a class
// rule of the page wins over a presentation attribute.

function fmt(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(3).replace(/\.?0+$/, "");
}

function escape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Class and matrix of the outermost element of a command. `editor-body` is what an open label editor covers. */
function outer(command: PaintCommand, name = ""): string {
  const classes = [name, command.editorBody === false ? "" : "editor-body"].filter(Boolean).join(" ");
  const moved = command.matrix.some((value, index) => value !== (index === 0 || index === 3 ? 1 : 0));
  return `${classes ? ` class="${classes}"` : ""}${moved ? ` transform="matrix(${command.matrix.map(fmt).join(" ")})"` : ""}`;
}

function paint(command: PaintCommand): string[] {
  const s = command.style;
  const css = [`fill:${s.fill}`];
  if (s.opacity * s.fillOpacity !== 1) css.push(`fill-opacity:${fmt(s.opacity * s.fillOpacity)}`);
  if (s.fillRule !== "nonzero") css.push(`fill-rule:${s.fillRule}`);
  if (s.stroke === "none" || s.width <= 0) return [...css, "stroke:none"];
  css.push(`stroke:${s.stroke}`, `stroke-width:${fmt(s.width)}px`, `stroke-linecap:${s.cap}`, `stroke-linejoin:${s.join}`);
  if (s.join === "miter") css.push("stroke-miterlimit:10");
  if (s.opacity * s.strokeOpacity !== 1) css.push(`stroke-opacity:${fmt(s.opacity * s.strokeOpacity)}`);
  if (s.dash.length) css.push(`stroke-dasharray:${s.dash.map(fmt).join(" ")}`, `stroke-dashoffset:${fmt(s.dashOffset)}`);
  if (s.strokeFirst) css.push("paint-order:stroke");
  return css;
}

function textSvg(command: PaintCommand): string {
  const css = [...paint(command), `font:${command.font}`, "white-space:pre"];
  if (command.decoration && command.decoration !== "none") css.push(`text-decoration:${command.decoration}`);
  if (command.letterSpacing && command.letterSpacing !== "normal") css.push(`letter-spacing:${command.letterSpacing}`);
  return `<text${outer(command)} x="${fmt(command.x!)}" y="${fmt(command.y!)}" style="${escape(css.join(";"))}">${escape(command.text!)}</text>`;
}

/**
 * A picture and what stands for it while it loads or when it is missing. `data-state` says which of the
 * three shows; `SvgPictures` sets it, and the address, for the pictures that are on the screen.
 * A source rectangle is not carried over: only sprites have one, and no extension draws sprites.
 */
function pictureSvg(command: PaintCommand): string {
  const { imageKey, fullKey, fit, clip, x = 0, y = 0, imageW = 0, imageH = 0, style } = command;
  const css = [clip === "circle" ? "clip-path:circle(closest-side)" : "", style.opacity === 1 ? "" : `opacity:${fmt(style.opacity)}`].filter(Boolean);
  const aspect = fit ? `xMidYMid ${fit === "cover" ? "slice" : "meet"}` : "none";
  return `<g${outer(command, "painted-picture")} data-picture="${escape(imageKey!)}"${fullKey ? ` data-full="${escape(fullKey)}"` : ""} data-state="loading">`
    + `<g class="picture-pending">${paintSvg(command.pending ?? [])}</g><g class="picture-missing">${paintSvg(command.missing ?? [])}</g>`
    + `<image x="${fmt(x)}" y="${fmt(y)}" width="${fmt(imageW)}" height="${fmt(imageH)}" preserveAspectRatio="${aspect}"${css.length ? ` style="${css.join(";")}"` : ""} /></g>`;
}

export function paintSvg(commands: readonly PaintCommand[]): string {
  return commands.map((command) => command.kind === "image" ? pictureSvg(command)
    : command.kind === "text" ? textSvg(command)
    : `<path${outer(command)} d="${escape(command.path!)}" style="${escape(paint(command).join(";"))}" />`).join("");
}

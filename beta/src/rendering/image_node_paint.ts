import { blobUrl } from "../shared/blob_ref";
import { IMAGE_EXTENSION, IMAGE_EXTENSION_DEF, imageFrame, readImage, type ImageMeta } from "../shared/image_node";
import type { PaintBounds, PaintCommand } from "./webgl_scene_tiles";
import { boxCommand, confidenceCommand, scatterDisc, statusCommands } from "./builtin_node_draw";
import {
  circlePath, DEFAULT_THEME, fontCss, imageCommand, labelWidth, paintStyle, pathCommand, placeCommands, roundRectPath, textCommand, wrapText,
} from "./paint_factory";
import { registerNodePainter, type NodePaintInput } from "./node_draw_registry";

// An image node (Database_Spec 10.10). A card: the picture, and its name below. On Disperse the shared
// disc with the picture in it. The size comes from the stored pixel size, the name and the font, so it
// does not change when the picture arrives or turns out to be missing.
const PAD = 8;
const GAP = 6;
/** Tree leaves one pixel between siblings. This keeps the borders of two cards apart. */
const MARGIN = 6;
/**
 * Labels are 44 px on Tree. At this size the name is readable whenever the picture is. Where labels are
 * smaller than this, the whole card is smaller by the same ratio.
 */
const NAME_SIZE = 26;
const NAME_LINES = 4;
/** The name of a narrow picture still gets this many characters in a line. */
const NAME_CHARS = 9;
const EMPTY = "#eef1f5";
/** The words that stand where a picture is missing. */
const WORD_SIZE = 20;

function cardOf(input: NodePaintInput) {
  const image = readImage(input);
  const size = Math.min(NAME_SIZE, input.fontSize);
  const ratio = size / NAME_SIZE;
  const { w, h } = imageFrame(image?.width ?? 0, image?.height ?? 0);
  const frame = { w: w * ratio, h: h * ratio };
  const pad = PAD * ratio;
  const lineHeight = Math.ceil(size * 1.2);
  const nameWidth = Math.max(frame.w, size * NAME_CHARS);
  const name = input.text.trim();
  const lines = name ? wrapText(name, nameWidth, size, NAME_LINES) : [];
  const nameTop = pad + frame.h + GAP * ratio;
  return {
    image, frame, size, ratio, pad, margin: MARGIN * ratio, lineHeight, nameWidth, lines, nameTop,
    w: pad * 2 + Math.max(frame.w, ...lines.map((line) => labelWidth(line, size))),
    h: pad + (lines.length ? nameTop + lines.length * lineHeight : pad + frame.h),
  };
}

/** The picture in `box`. While it loads the box is empty, and without a picture it says so. */
function pictureCommands(
  input: NodePaintInput, image: ImageMeta | null, box: PaintBounds, empty: PaintCommand, words: string[], wordSize: number,
  place: (image: ImageMeta) => PaintCommand,
): PaintCommand[] {
  const size = Math.min(wordSize, box.width / (Math.max(...words.map((word) => word.length)) * 1.2));
  const font = fontCss(size, 450, false, input.theme.fontFamily);
  const missing = [empty, ...words.map((word, index) => textCommand(
    word,
    box.x + (box.width - labelWidth(word, size)) / 2,
    box.y + box.height / 2 + (index - (words.length - 1) / 2) * size * 1.2 + size * 0.35,
    size, paintStyle({ fill: input.theme.muted }), { font },
  ))];
  if (!image) return missing;
  return [{
    ...place(image),
    fullKey: image.thumb && blobUrl(image.blob),
    pending: [empty],
    missing,
    bounds: box,
  }];
}

function pictureKey(image: ImageMeta): string {
  return blobUrl(image.thumb ?? image.blob);
}

function drawDisc(input: NodePaintInput): PaintCommand[] {
  return scatterDisc(input, (box) => {
    const r = box.width / 2;
    const empty = pathCommand(circlePath(box.x + r, box.y + r, r), paintStyle({ fill: EMPTY }), box);
    return pictureCommands(input, readImage(input), box, empty, ["画像", "なし"], WORD_SIZE, (image) => ({
      ...imageCommand(pictureKey(image), box.x, box.y, box.width, box.height, "circle"), fit: "cover",
    }));
  });
}

function drawCard(node: NodePaintInput): PaintCommand[] {
  const { image, frame, size, ratio, pad, margin, lineHeight, lines, nameTop, w: width, h: height } = cardOf(node);
  const input: NodePaintInput = {
    ...node, width, height, attributes: { ...node.attributes, "m3e:shape": undefined },
    // The card is light in every colour theme, so the name on it is dark in every one.
    theme: { ...node.theme, label: DEFAULT_THEME.label, accentSoft: DEFAULT_THEME.accentSoft },
  };
  const box = { x: (width - frame.w) / 2, y: pad, width: frame.w, height: frame.h };
  const empty = pathCommand(roundRectPath(box.x, box.y, frame.w, frame.h, 4), paintStyle({ fill: EMPTY }), box);
  const picture = pictureCommands(input, image, box, empty, ["画像なし"], WORD_SIZE * ratio, (meta) => {
    // A picture smaller than the smallest frame keeps its size.
    const w = Math.min(frame.w, meta.width * ratio), h = Math.min(frame.h, meta.height * ratio);
    return { ...imageCommand(pictureKey(meta), box.x + (frame.w - w) / 2, box.y + (frame.h - h) / 2, w, h, "rect"), fit: "contain" };
  });
  const fill = input.attributes["m3e:color"] || (input.selected ? "#6f39ff" : input.theme.label);
  return placeCommands([
    // These two stay while the name is being edited.
    ...[boxCommand(input, "#ffffff", "#cfd8e3", 1, 8), ...picture].map((command) => ({ ...command, editorBody: false })),
    ...lines.map((line, index) => textCommand(
      line, (width - labelWidth(line, size)) / 2, nameTop + index * lineHeight + size * 0.95, size, paintStyle({ fill }), {
        font: fontCss(size, 450, false, input.theme.fontFamily),
        decoration: input.primary ? "underline" : "none",
      },
    )),
    ...statusCommands(input), ...confidenceCommand(input),
  ], 0, margin);
}

registerNodePainter({
  key: IMAGE_EXTENSION,
  attributes: IMAGE_EXTENSION_DEF.render!.attributes!,
  layout: "own-in-box",
  measure: (input) => {
    const { w, h, margin } = cardOf(input);
    return { w, h: h + margin * 2 };
  },
  labelBox: (input) => {
    const { w, size, margin, lineHeight, nameWidth, nameTop } = cardOf(input);
    return { x: (w - nameWidth) / 2, y: margin + nameTop, w: nameWidth, fontSize: size, lineHeight };
  },
  draw: (input) => input.surface === "scatter" ? drawDisc(input) : drawCard(input),
});

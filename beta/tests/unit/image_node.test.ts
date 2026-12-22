import { describe, expect, it } from "vitest";
import {
  IMAGE_EXTENSION,
  IMAGE_EXTENSION_DEF,
  IMAGE_EXTENSION_REF,
  THUMB_SIDE,
  imageDetail,
  imageFrame,
  readImage,
  writeImage,
  type ImageMeta,
} from "../../src/shared/image_node";

const HEX = "0123456789abcdef".repeat(4);
const REF = `sha256:${HEX}` as const;
const THUMB = `sha256:${"ab".repeat(32)}` as const;
const key = (field: string) => `${IMAGE_EXTENSION}/${field}`;

function carrier(more: { extensions?: string[]; attributes?: Record<string, unknown>; nodeType?: string; text?: string } = {}) {
  return {
    nodeType: more.nodeType ?? "text",
    text: more.text ?? "kept",
    extensions: more.extensions,
    attributes: { ...(more.attributes ?? {}) } as Record<string, string>,
  };
}

const meta: ImageMeta = { blob: REF, width: 320, height: 180, mime: "image/png", thumb: THUMB };

describe("image definition", () => {
  it("lists the five fields in table order and renders them as attributes", () => {
    expect(IMAGE_EXTENSION_DEF.fields.map((field) => field.name)).toEqual(["blob", "width", "height", "mime", "thumb"]);
    expect(IMAGE_EXTENSION_DEF.fields.map((field) => field.type)).toEqual(["blobRef", "int", "int", "enum", "blobRef"]);
    expect(IMAGE_EXTENSION_DEF.fields.map((field) => field.required)).toEqual([true, true, true, true, undefined]);
    expect(IMAGE_EXTENSION_DEF.fields.find((field) => field.name === "mime")?.values).toEqual(["image/png", "image/jpeg", "image/webp"]);
    expect(IMAGE_EXTENSION_DEF.render).toEqual({
      attributes: ["blob", "width", "height", "mime", "thumb"].map(key),
      size: "attribute",
    });
    expect(IMAGE_EXTENSION_DEF.fields.every((field) => field.default === undefined)).toBe(true);
  });
});

describe("readImage and writeImage", () => {
  it("round-trips the five fields and leaves everything else", () => {
    const node = carrier({ attributes: { "m3e:note": "stay" }, extensions: ["z:nodeType:tail@1"], text: "name" });
    writeImage(node, meta);
    expect(node.nodeType).toBe("image");
    expect(node.text).toBe("name");
    expect(node.extensions).toEqual([IMAGE_EXTENSION_REF, "z:nodeType:tail@1"]);
    expect(node.attributes[key("width")]).toBe(320);
    expect(node.attributes[key("height")]).toBe(180);
    expect(typeof node.attributes[key("width")]).toBe("number");
    expect(node.attributes["m3e:note"]).toBe("stay");
    expect(readImage(node)).toEqual(meta);
  });

  it("inserts the extension in string order and does not add a second version", () => {
    const node = carrier({ extensions: ["a:nodeType:a@1", "z:nodeType:z@2"] });
    writeImage(node, { blob: REF, width: 1, height: Number.MAX_SAFE_INTEGER, mime: "image/webp" });
    expect(node.extensions).toEqual(["a:nodeType:a@1", IMAGE_EXTENSION_REF, "z:nodeType:z@2"]);
    node.extensions = ["m3e:nodeType:image@2"];
    writeImage(node, { blob: REF, width: 0, height: -1, mime: "image/jpeg" });
    expect(node.extensions).toEqual(["m3e:nodeType:image@2"]);
    expect(readImage(node)).toEqual({ blob: REF, width: 0, height: -1, mime: "image/jpeg" });
  });

  it("drops thumb when the meta has none, and rejects a present thumb that is not a reference", () => {
    const node = carrier();
    writeImage(node, meta);
    writeImage(node, { blob: REF, width: 40, height: 30, mime: "image/png" });
    expect(node.attributes[key("thumb")]).toBeUndefined();
    expect(readImage(node)).toEqual({ blob: REF, width: 40, height: 30, mime: "image/png" });
    node.attributes[key("thumb")] = `sha256:${"c".repeat(63)}`;
    expect(readImage(node)).toBeNull();
  });

  it("returns null unless the extension is carried and blob, width, height and mime are valid", () => {
    const valid = carrier({
      extensions: [IMAGE_EXTENSION_REF],
      attributes: { [key("blob")]: REF, [key("width")]: 8, [key("height")]: 8, [key("mime")]: "image/jpeg" },
    });
    expect(readImage(valid)).toEqual({ blob: REF, width: 8, height: 8, mime: "image/jpeg" });
    expect(readImage({ ...valid, extensions: undefined })).toBeNull();
    expect(readImage({ ...valid, extensions: ["m3e:nodeType:image"] })).toBeNull();
    expect(readImage({ attributes: valid.attributes })).toBeNull();
    const drop = (field: string) => {
      const attributes = { ...valid.attributes };
      delete attributes[key(field)];
      return readImage({ extensions: valid.extensions, attributes });
    };
    expect(drop("blob")).toBeNull();
    expect(drop("width")).toBeNull();
    expect(drop("height")).toBeNull();
    expect(drop("mime")).toBeNull();
    expect(readImage({ extensions: valid.extensions, attributes: { ...valid.attributes, [key("width")]: "8" } })).toBeNull();
    expect(readImage({ extensions: valid.extensions, attributes: { ...valid.attributes, [key("width")]: 1.5 } })).toBeNull();
    expect(readImage({ extensions: valid.extensions, attributes: { ...valid.attributes, [key("width")]: Number.MAX_SAFE_INTEGER + 1 } })).toBeNull();
    expect(readImage({ extensions: valid.extensions, attributes: { ...valid.attributes, [key("mime")]: "image/gif" } })).toBeNull();
    expect(readImage({ extensions: valid.extensions, attributes: { ...valid.attributes, [key("blob")]: `sha256:${HEX.toUpperCase()}` } })).toBeNull();
    expect(readImage({ extensions: valid.extensions, attributes: { ...valid.attributes, [key("blob")]: `sha256:${"a".repeat(63)}` } })).toBeNull();
  });
});

describe("imageFrame and imageDetail", () => {
  it("fits inside 240 by 180, never enlarges, then raises each side to 40 by 30", () => {
    expect(imageFrame(240, 180)).toEqual({ w: 240, h: 180 });
    expect(imageFrame(1000, 500)).toEqual({ w: 240, h: 120 });
    expect(imageFrame(1000, 1000)).toEqual({ w: 180, h: 180 });
    expect(imageFrame(480, 360)).toEqual({ w: 240, h: 180 });
    expect(imageFrame(100, 100)).toEqual({ w: 100, h: 100 });
    expect(imageFrame(10, 10)).toEqual({ w: 40, h: 30 });
    expect(imageFrame(1, 1)).toEqual({ w: 40, h: 30 });
    expect(imageFrame(20, 180)).toEqual({ w: 40, h: 180 });
    expect(imageFrame(240, 10)).toEqual({ w: 240, h: 30 });
    expect(imageFrame(39, 29)).toEqual({ w: 40, h: 30 });
    expect(imageFrame(39, 100)).toEqual({ w: 40, h: 100 });
    for (const [width, height] of [[0, 100], [-5, 10], [Number.NaN, 10], [Number.POSITIVE_INFINITY, 10], [10, Number.NEGATIVE_INFINITY]] as const) {
      expect(imageFrame(width, height)).toEqual({ w: 40, h: 30 });
    }
    expect(imageFrame("10" as unknown as number, 10)).toEqual({ w: 40, h: 30 });
  });

  it("picks original only when the longest side times zoom times 2 is above the thumbnail side", () => {
    expect(THUMB_SIDE).toBe(480);
    expect(imageDetail({ w: 240, h: 180 }, 1)).toBe("thumb");
    expect(imageDetail({ w: 240, h: 180 }, 1.001)).toBe("original");
    expect(imageDetail({ w: 240, h: 180 }, 0.999)).toBe("thumb");
    expect(imageDetail({ w: 40, h: 30 }, 6)).toBe("thumb");
    expect(imageDetail({ w: 40, h: 30 }, 6.001)).toBe("original");
    expect(imageDetail({ w: 40, h: 180 }, 4 / 3)).toBe("thumb");
    expect(imageDetail({ w: 40, h: 180 }, 4 / 3 + 0.001)).toBe("original");
    expect(imageDetail({ w: 240, h: 180 }, 0)).toBe("thumb");
    expect(imageDetail({ w: 240, h: 180 }, -1)).toBe("thumb");
    expect(imageDetail({ w: 240, h: 180 }, Number.POSITIVE_INFINITY)).toBe("original");
    expect(imageDetail({ w: 240, h: 180 }, Number.NaN)).toBe("thumb");
  });
});

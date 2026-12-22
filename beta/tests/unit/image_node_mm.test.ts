import { describe, expect, it } from "vitest";
import { writeImage, IMAGE_EXTENSION } from "../../src/shared/image_node";
import { treeToMm } from "../../src/shared/mm_exporter";
import type { TreeNode } from "../../src/shared/types";

const REF = `sha256:${"ab".repeat(32)}`;

function node(id: string, text: string, children: string[] = [], more: Partial<TreeNode> = {}): TreeNode {
  return {
    id,
    parentId: id === "root" ? null : "root",
    children,
    text,
    collapsed: false,
    details: "",
    note: "",
    attributes: {},
    link: "",
    ...more,
  };
}

describe("mm export of an image node", () => {
  it("writes numbers as text and objects as JSON, and keeps a string byte for byte", () => {
    const image = node("img", "shot", [], { attributes: { keep: "a & <b>" } });
    writeImage(image, { blob: REF, width: 800, height: 600, mime: "image/png" });
    image.attributes.meta = { zoom: 2, label: "a" } as unknown as string;
    image.attributes.tags = ["x", "y"] as unknown as string;
    image.attributes.flag = false as unknown as string;
    const root = node("root", "Root", ["img", "plain"]);
    const plain = node("plain", "plain", [], { attributes: { note: "a & <b> \"c\"" } });
    const xml = treeToMm({ rootId: "root", nodes: { root, img: image, plain } });

    expect(xml).toContain(`<attribute NAME="${IMAGE_EXTENSION}/width" VALUE="800"/>`);
    expect(xml).toContain(`<attribute NAME="${IMAGE_EXTENSION}/height" VALUE="600"/>`);
    expect(xml).toContain(`<attribute NAME="${IMAGE_EXTENSION}/blob" VALUE="${REF}"/>`);
    expect(xml).toContain(`<attribute NAME="${IMAGE_EXTENSION}/mime" VALUE="image/png"/>`);
    expect(xml).toContain('<attribute NAME="keep" VALUE="a &amp; &lt;b&gt;"/>');
    expect(xml).toContain('<attribute NAME="note" VALUE="a &amp; &lt;b&gt; &quot;c&quot;"/>');
    expect(xml).toContain('<attribute NAME="meta" VALUE="{&quot;zoom&quot;:2,&quot;label&quot;:&quot;a&quot;}"/>');
    expect(xml).toContain('<attribute NAME="tags" VALUE="[&quot;x&quot;,&quot;y&quot;]"/>');
    expect(xml).toContain('<attribute NAME="flag" VALUE="false"/>');
    expect(xml).not.toContain(`${IMAGE_EXTENSION}/thumb`);
  });
});

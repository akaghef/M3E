const { test, expect } = require("@playwright/test");

async function fitViewer(page) {
  const fitButton = page.locator("#fit-all");
  if ((await fitButton.count()) > 0 && await fitButton.first().isVisible()) {
    await fitButton.first().click();
    return;
  }
  if (!(await page.locator("#board").isVisible())) {
    return;
  }
  await page.locator("#board").focus();
  await page.keyboard.press("Alt+v");
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(page.locator("#board")).not.toHaveAttribute("data-camera-moving", "true");
}

async function loadAndStabilize(page, buttonId) {
  const isolatedDocId = `rapid-visual-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
  const qs = `testRun=${encodeURIComponent(isolatedDocId)}&renderer=svg`;
  await page.goto(`/viewer.html?${qs}`);
  const sample = buttonId === "#load-default" ? "rapid-sample.json" : "aircraft.mm";
  let buffer;
  if (sample === "aircraft.mm") {
    // Original sample restored from 67b7cc9^ after production data cleanup.
    buffer = require("node:fs").readFileSync(require("node:path").join(__dirname, "../fixtures/aircraft.mm"));
  } else {
    const response = await page.request.get(`/data/${sample}`);
    expect(response.ok()).toBeTruthy();
    buffer = await response.body();
  }
  await page.setInputFiles("#file-input", {
    name: sample, mimeType: "application/octet-stream", buffer,
  });
  await expect(page.locator("#meta")).toContainText("nodes:");
  await fitViewer(page);
  await page.waitForTimeout(300);
}

async function getNodeCount(page) {
  const metaText = await page.locator("#meta").textContent();
  const match = (metaText || "").match(/nodes:\s*(\d+)/);
  if (!match) {
    throw new Error(`Unable to parse node count from meta: ${metaText}`);
  }
  return Number(match[1]);
}

async function getSelectedCount(page) {
  const metaText = await page.locator("#meta").textContent();
  const match = (metaText || "").match(/selected:\s*.+\((\d+)\)/);
  if (!match) {
    throw new Error(`Unable to parse selected count from meta: ${metaText}`);
  }
  return Number(match[1]);
}

async function getLinkCount(page) {
  const metaText = await page.locator("#meta").textContent();
  const match = (metaText || "").match(/links:\s*(\d+)/);
  if (!match) {
    throw new Error(`Unable to parse link count from meta: ${metaText}`);
  }
  return Number(match[1]);
}

async function loadJsonDoc(page, map) {
  const isolatedDocId = `rapid-visual-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
  const qs = `testRun=${encodeURIComponent(isolatedDocId)}&renderer=svg`;
  await page.goto(`/viewer.html?${qs}`);
  await page.setInputFiles("#file-input", {
    name: "reorder-regression.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(map), "utf8"),
  });
  await expect(page.locator("#meta")).toContainText("nodes:");
  await fitViewer(page);
  await page.waitForTimeout(300);
}

async function dragNodeLabel(page, sourceText, targetText) {
  const source = page.locator("text.label-node", { hasText: sourceText }).first();
  const target = page.locator("text.label-root", { hasText: targetText }).first();

  await expect(source).toBeVisible();
  await expect(target).toBeVisible();

  const sourceId = await source.getAttribute("data-node-id"), targetId = await target.getAttribute("data-node-id");
  const sourceBox = await page.locator(`.node-hit[data-node-id="${sourceId}"]`).boundingBox();
  const targetBox = await page.locator(`.node-hit[data-node-id="${targetId}"]`).boundingBox();
  if (!sourceBox || !targetBox) {
    throw new Error("Failed to get source/target bounds for drag operation.");
  }

  const sourceX = sourceBox.x + sourceBox.width / 2;
  const sourceY = sourceBox.y + sourceBox.height / 2;
  const targetX = targetBox.x + targetBox.width / 2;
  const targetY = targetBox.y + targetBox.height / 2;

  await page.mouse.move(sourceX, sourceY);
  await page.mouse.down();
  await page.mouse.move(targetX, targetY, { steps: 12 });
  await page.mouse.up();
}

async function dragNodeToNode(page, sourceText, targetText) {
  const source = page.locator("text.label-node", { hasText: sourceText }).first();
  const target = page.locator("text.label-node", { hasText: targetText }).first();

  await expect(source).toBeVisible();
  await expect(target).toBeVisible();

  let sourceBox, targetBox;
  // Selection redraw replaces the SVG; obtain both hit regions after it settles.
  await expect.poll(async () => {
    const sourceId = await source.getAttribute("data-node-id");
    const targetId = await target.getAttribute("data-node-id");
    sourceBox = await page.locator(`.node-hit[data-node-id="${sourceId}"]`).boundingBox();
    targetBox = await page.locator(`.node-hit[data-node-id="${targetId}"]`).boundingBox();
    return Boolean(sourceBox && targetBox);
  }).toBe(true);

  const sourceX = sourceBox.x + sourceBox.width / 2;
  const sourceY = sourceBox.y + sourceBox.height / 2;
  const targetX = targetBox.x + targetBox.width / 2;
  const targetY = targetBox.y + targetBox.height / 2;

  await page.mouse.move(sourceX, sourceY);
  await page.mouse.down();
  await page.mouse.move(targetX, targetY, { steps: 12 });
  await page.mouse.up();
}

async function nameSelectedNode(page, text) {
  const editor = page.locator("textarea.inline-node-editor");
  await expect(editor).toBeVisible();
  await editor.fill(text);
  await page.keyboard.press("Escape");
  await expect(page.locator("#meta")).toContainText(`selected: ${text}`);
}

// 目的: デフォルトサンプルを全体表示した状態で、描画の見た目が崩れていないかを比較する。
test("default sample visual baseline", async ({ page }) => {
  await loadAndStabilize(page, "#load-default");
  await expect(page.locator("#board")).toHaveScreenshot("default-sample.png");
});

// 目的: aircraft.mm 読み込み後に Body 周辺へフォーカスし、主要ラベルと枝の見た目を比較する。
test("aircraft mm visual baseline", async ({ page }) => {
  await loadAndStabilize(page, "#load-aircraft-mm");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#meta")).toContainText("selected: Body");
  await page.locator("#board").focus();
  await page.keyboard.press("Alt+v");
  await page.waitForTimeout(300);
  await expect(page.locator("#board")).toHaveScreenshot("aircraft-mm-body-focus.png");
});

// 目的: viewer UI で Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y が期待通りに undo/redo できることを検証する。
for (const platform of ["MacIntel", "Win32"]) test(`viewer keyboard undo redo ${platform}`, async ({ page }) => {
  await page.addInitScript(platform => Object.defineProperty(navigator, "platform", { get: () => platform }), platform);
  const modifier = platform === "MacIntel" ? "Meta" : "Control";
  await loadAndStabilize(page, "#load-default");
  await page.locator("#board").focus();

  const initialCount = await getNodeCount(page);

  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  await expect(page.locator("#meta")).toContainText(`nodes: ${initialCount + 1}`);

  await page.keyboard.press(`${modifier}+z`);
  await expect(page.locator("#meta")).toContainText(`nodes: ${initialCount}`);

  await page.keyboard.press(`${modifier}+Shift+z`);
  await expect(page.locator("#meta")).toContainText(`nodes: ${initialCount + 1}`);

  await page.keyboard.press(`${modifier}+z`);
  await expect(page.locator("#meta")).toContainText(`nodes: ${initialCount}`);

  await page.keyboard.press(platform === "MacIntel" ? "Meta+Shift+z" : "Control+y");
  await expect(page.locator("#meta")).toContainText(`nodes: ${initialCount + 1}`);
});

// 目的: drag reparent で root ノードをターゲットにできることを再現確認する。
test("viewer drag reparent to root", async ({ page }) => {
  await loadAndStabilize(page, "#load-default");

  await dragNodeLabel(page, "Background", "Research Root");
  await expect(page.locator("#status")).toContainText("Moved \"Background\" under \"Research Root\".");

  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#meta")).toContainText("selected: Research Root");
});

// 目的: Shift範囲選択 -> Ctrl+M(マーク) -> target選択 -> p(一括reparent) が成立することを確認する。
test("viewer range select multi reparent", async ({ page }) => {
  await loadAndStabilize(page, "#load-default");
  await page.locator("#board").focus();

  // Ensure root is selected, then create a dedicated target node under root.
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#meta")).toContainText("selected: Research Root");
  await page.keyboard.press("Tab");
  await nameSelectedNode(page, "Target Node");

  // Range-select from Question to Hypothesis.
  const question = page.locator("text.label-node", { hasText: "Question" }).first();
  const hypothesis = page.locator("text.label-node", { hasText: "Hypothesis v2" }).first();
  await question.click({ force: true });
  await hypothesis.click({ modifiers: ["Shift"], force: true });

  // Mark selected roots.
  await page.keyboard.press("ControlOrMeta+m");

  // Select target node and apply multi reparent.
  const target = page.locator("text.label-node", { hasText: "Target Node" }).first();
  await target.click({ force: true });
  await expect(page.locator("#meta")).toContainText("selected: Target Node");
  await page.keyboard.press("p");

  await expect(page.locator("#status")).toContainText("Moved 2 node(s).");
  await expect(page.locator("#meta")).toContainText("selected: Target Node");

  // Validate depth navigation into the newly moved subtree.
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#meta")).toContainText("selected: Question");
});

// 目的: 複数選択状態でドラッグした場合に、選択 root 全体が reparent されることを確認する。
test("viewer multi drag reparent", async ({ page }) => {
  await loadAndStabilize(page, "#load-default");
  await page.locator("#board").focus();

  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#meta")).toContainText("selected: Research Root");
  await page.keyboard.press("Tab");
  await nameSelectedNode(page, "Target Node");

  const question = page.locator("text.label-node", { hasText: "Question" }).first();
  const hypothesis = page.locator("text.label-node", { hasText: "Hypothesis v2" }).first();
  await question.click({ force: true });
  await hypothesis.click({ modifiers: ["ControlOrMeta"], force: true });

  await dragNodeToNode(page, "Question", "Target Node");

  await expect(page.locator("#status")).toContainText("Moved 2 node(s).");
  await expect(page.locator("#meta")).toContainText("selected: Target Node");
});

// 目的: root を含む選択を reparent ソースにマークしても、非 root ノードは一括 reparent できることを確認する。
test("viewer multi reparent ignores root in marked sources", async ({ page }) => {
  await loadAndStabilize(page, "#load-default");
  await page.locator("#board").focus();

  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#meta")).toContainText("selected: Research Root");
  await page.keyboard.press("Tab");
  await nameSelectedNode(page, "Target Node");

  const question = page.locator("text.label-node", { hasText: "Question" }).first();
  const hypothesis = page.locator("text.label-node", { hasText: "Hypothesis v2" }).first();
  const root = page.locator("text.label-root", { hasText: "Research Root" }).first();
  const target = page.locator("text.label-node", { hasText: "Target Node" }).first();

  await question.click({ force: true });
  await hypothesis.click({ modifiers: ["ControlOrMeta"], force: true });
  await root.click({ modifiers: ["ControlOrMeta"], force: true });

  await page.keyboard.press("ControlOrMeta+m");
  await target.click({ force: true });
  await page.keyboard.press("p");

  await expect(page.locator("#status")).toContainText("Moved 2 node(s).");
  await expect(page.locator("#meta")).toContainText("selected: Target Node");
});

// 目的: link source をマークして別ノードへ適用すると、graph link が作成され描画されることを確認する。
test("viewer add graph link by toolbar flow", async ({ page }) => {
  await loadAndStabilize(page, "#load-default");

  const question = page.locator("text.label-node", { hasText: "Question" }).first();
  const hypothesis = page.locator("text.label-node", { hasText: "Hypothesis v2" }).first();

  await question.click({ force: true });
  await page.keyboard.press("l");
  await expect(page.locator("#meta")).toContainText("link-source: Question");

  await hypothesis.click({ force: true });
  await page.keyboard.press("Shift+l");

  expect(await getLinkCount(page)).toBe(1);
  await expect(page.locator("#status")).toContainText("Linked Question -> Hypothesis v2.");
  await expect(page.locator("path.graph-link")).toHaveCount(1);
});

// 目的: 保存済み links を含む JSON を読み込んだとき、graph link が描画されることを確認する。
test("viewer renders persisted graph link", async ({ page }) => {
  const map = {
    version: 1,
    savedAt: "2026-04-08T00:00:00.000Z",
    state: {
      rootId: "root",
      nodes: {
        root: { id: "root", parentId: null, children: ["a", "b"], nodeType: "text", text: "Root", collapsed: false, details: "", note: "", attributes: {}, link: "" },
        a: { id: "a", parentId: "root", children: [], nodeType: "text", text: "A", collapsed: false, details: "", note: "", attributes: {}, link: "" },
        b: { id: "b", parentId: "root", children: [], nodeType: "text", text: "B", collapsed: false, details: "", note: "", attributes: {}, link: "" },
      },
      links: {
        link_1: {
          id: "link_1",
          sourceNodeId: "a",
          targetNodeId: "b",
          direction: "forward",
          style: "default",
        },
      },
    },
  };

  await loadJsonDoc(page, map);

  expect(await getLinkCount(page)).toBe(1);
  await expect(page.locator("path.graph-link[data-link-id='link_1']")).toHaveCount(1);
});

test("viewer renders tabular registered component and selects backing row", async ({ page }) => {
  const map = {
    version: 1,
    savedAt: "2026-06-05T00:00:00.000Z",
    state: {
      rootId: "root",
      nodes: {
        root: { id: "root", parentId: null, children: ["table"], nodeType: "text", text: "Root", collapsed: false, details: "", note: "", attributes: {}, link: "" },
        table: {
          id: "table",
          parentId: "root",
          children: ["row1", "row2"],
          nodeType: "text",
          text: "Component table",
          collapsed: false,
          details: "",
          note: "",
          attributes: {
            "m3e:component": JSON.stringify({
              version: 1,
              kind: "tabular",
              props: { density: "regular", columns: "auto", maxHeight: "medium" },
            }),
          },
          link: "",
        },
        row1: { id: "row1", parentId: "table", children: [], nodeType: "text", text: "Row Alpha", collapsed: false, details: "Alpha detail", note: "", attributes: { owner: "akaghef", priority: "P1" }, link: "" },
        row2: { id: "row2", parentId: "table", children: [], nodeType: "text", text: "<script>bad()</script>", collapsed: false, details: "", note: "", attributes: { owner: "<script>bad()</script>" }, link: "" },
      },
    },
  };

  await loadJsonDoc(page, map);

  await expect(page.locator("foreignObject[data-component-kind='tabular']")).toHaveCount(1);
  await expect(page.locator(".m3e-table-view")).toContainText("Row Alpha");
  await expect(page.locator(".m3e-table-view")).toContainText("<script>bad()</script>");
  await expect(page.locator(".m3e-table-view script")).toHaveCount(0);
  await expect(page.locator("text.label-node", { hasText: "Row Alpha" })).toHaveCount(0);

  await page.locator(".m3e-table-view td[data-node-id='row1']").first().click();
  await expect(page.locator("#meta")).toContainText("selected: Row Alpha");
});

test("viewer renders tabular legacy view type and falls back on invalid component spec", async ({ page }) => {
  const map = {
    version: 1,
    savedAt: "2026-06-05T00:00:00.000Z",
    state: {
      rootId: "root",
      nodes: {
        root: { id: "root", parentId: null, children: ["legacy", "invalid"], nodeType: "text", text: "Root", collapsed: false, details: "", note: "", attributes: {}, link: "" },
        legacy: { id: "legacy", parentId: "root", children: ["legacy_row"], nodeType: "text", text: "Legacy table", collapsed: false, details: "", note: "", attributes: { "m3e:view-type": "table" }, link: "" },
        legacy_row: { id: "legacy_row", parentId: "legacy", children: [], nodeType: "text", text: "Legacy Row", collapsed: false, details: "", note: "", attributes: { status: "kept" }, link: "" },
        invalid: { id: "invalid", parentId: "root", children: ["invalid_child"], nodeType: "text", text: "Invalid component", collapsed: false, details: "", note: "", attributes: { "m3e:component": "{bad json" }, link: "" },
        invalid_child: { id: "invalid_child", parentId: "invalid", children: [], nodeType: "text", text: "Normal Child", collapsed: false, details: "", note: "", attributes: {}, link: "" },
      },
    },
  };

  await loadJsonDoc(page, map);

  await expect(page.locator("foreignObject[data-component-kind='tabular']")).toHaveCount(1);
  await expect(page.locator(".m3e-table-view")).toContainText("Legacy Row");
  await expect(page.locator("text.label-node", { hasText: "Normal Child" })).toBeVisible();
});

test("viewer tabular toggle writes canonical component behavior", async ({ page }) => {
  const map = {
    version: 1,
    savedAt: "2026-06-05T00:00:00.000Z",
    state: {
      rootId: "root",
      nodes: {
        root: { id: "root", parentId: null, children: ["plain"], nodeType: "text", text: "Root", collapsed: false, details: "", note: "", attributes: {}, link: "" },
        plain: { id: "plain", parentId: "root", children: ["plain_row"], nodeType: "text", text: "Plain parent", collapsed: false, details: "", note: "", attributes: {}, link: "" },
        plain_row: { id: "plain_row", parentId: "plain", children: [], nodeType: "text", text: "Plain Row", collapsed: false, details: "", note: "", attributes: { owner: "visual" }, link: "" },
      },
    },
  };

  await loadJsonDoc(page, map);
  await expect(page.locator(".m3e-table-view")).toHaveCount(0);

  await page.locator("#board").focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#meta")).toContainText("selected: Plain parent");
  await page.dispatchEvent("#component-tabular-toggle", "click");

  await expect(page.locator("foreignObject[data-component-kind='tabular']")).toHaveCount(1);
  await expect(page.locator(".m3e-table-view")).toContainText("Plain Row");
  await expect(page.locator("text.label-node", { hasText: "Plain Row" })).toHaveCount(0);
  await expect(page.locator("#component-tabular-toggle")).toHaveAttribute("aria-pressed", "true");
});

// 目的: Shift+ArrowUp/Down で可視順に選択が拡張されることを確認する。
test("viewer shift arrow expands selection", async ({ page }) => {
  await loadAndStabilize(page, "#load-default");
  await page.locator("#board").focus();

  await expect(page.locator("#meta")).toContainText("selected: Research Root (1)");
  const selectedBefore = await getSelectedCount(page);
  await page.keyboard.press("Shift+ArrowDown");
  await expect.poll(() => getSelectedCount(page)).toBeGreaterThan(selectedBefore);
  const selectedAfterOneStep = await getSelectedCount(page);
  expect(selectedAfterOneStep).toBeGreaterThan(selectedBefore);

  await page.keyboard.press("Shift+ArrowDown");
  await expect.poll(() => getSelectedCount(page)).toBeGreaterThan(selectedAfterOneStep);
  const selectedAfterTwoSteps = await getSelectedCount(page);
  expect(selectedAfterTwoSteps).toBeGreaterThan(selectedAfterOneStep);
});

// 目的: 子ノードを兄弟の上側レーンへ移動したとき、親ノード外では reparent せず同一親内 reorder を優先する。
test("viewer drag reorder above sibling keeps same parent", async ({ page }) => {
  const map = {
    version: 1,
    savedAt: "2026-04-07T00:00:00.000Z",
    state: {
      rootId: "root",
      nodes: {
        root: { id: "root", parentId: null, children: ["p1", "p2"], nodeType: "text", text: "おばあさん", collapsed: false, details: "", note: "", attributes: {}, link: "" },
        p1: { id: "p1", parentId: "root", children: ["c1_1", "c1_2", "c1_3"], nodeType: "text", text: "P1", collapsed: false, details: "", note: "", attributes: {}, link: "" },
        c1_1: { id: "c1_1", parentId: "p1", children: [], nodeType: "text", text: "C1-1", collapsed: false, details: "", note: "", attributes: {}, link: "" },
        c1_2: { id: "c1_2", parentId: "p1", children: [], nodeType: "text", text: "C1-2", collapsed: false, details: "", note: "", attributes: {}, link: "" },
        c1_3: { id: "c1_3", parentId: "p1", children: [], nodeType: "text", text: "C1-3", collapsed: false, details: "", note: "", attributes: {}, link: "" },
        p2: { id: "p2", parentId: "root", children: ["c2_1", "c2_2", "c2_3"], nodeType: "text", text: "P2", collapsed: false, details: "", note: "", attributes: {}, link: "" },
        c2_1: { id: "c2_1", parentId: "p2", children: [], nodeType: "text", text: "C2-1", collapsed: false, details: "", note: "", attributes: {}, link: "" },
        c2_2: { id: "c2_2", parentId: "p2", children: [], nodeType: "text", text: "C2-2", collapsed: false, details: "", note: "", attributes: {}, link: "" },
        c2_3: { id: "c2_3", parentId: "p2", children: [], nodeType: "text", text: "C2-3", collapsed: false, details: "", note: "", attributes: {}, link: "" },
      },
    },
  };

  await loadJsonDoc(page, map);

  const source = page.locator("text.label-node", { hasText: "C2-2" }).first();
  const target = page.locator("text.label-node", { hasText: "C2-1" }).first();

  await expect(source).toBeVisible();
  await expect(target).toBeVisible();

  const sourceBox = await source.boundingBox();
  const targetBox = await target.boundingBox();
  if (!sourceBox || !targetBox) {
    throw new Error("Failed to get source/target bounds for reorder regression.");
  }

  const sourceX = sourceBox.x + sourceBox.width / 2;
  const sourceY = sourceBox.y + sourceBox.height / 2;
  const targetX = targetBox.x - 24;
  const targetY = targetBox.y + 4;

  await page.mouse.move(sourceX, sourceY);
  await page.mouse.down();
  await page.mouse.move(targetX, targetY, { steps: 12 });
  await page.mouse.up();

  await expect(page.locator("#status")).toContainText("Reordered \"C2-2\" in \"P2\".");
  await expect(page.locator("#meta")).toContainText("selected: C2-2");
});

// 目的: LaTeX ノードが正しく描画されること、また部分一致は plain text のままであることを視覚的に確認する。
test("latex rendering visual baseline", async ({ page }) => {
  const map = {
    version: 1,
    savedAt: new Date().toISOString(),
    state: {
      rootId: "root",
      nodes: {
        root: { id: "root", parentId: null, children: ["n1", "n2", "n3", "n4"], text: "LaTeX test", collapsed: false, details: "", note: "", attributes: {}, link: "" },
        n1:   { id: "n1",   parentId: "root", children: [], text: "$a^2$",                  collapsed: false, details: "", note: "", attributes: {}, link: "" },
        n2:   { id: "n2",   parentId: "root", children: [], text: "$$b^2$$",                collapsed: false, details: "", note: "", attributes: {}, link: "" },
        n3:   { id: "n3",   parentId: "root", children: [], text: "not accepted $c^3$",     collapsed: false, details: "", note: "", attributes: {}, link: "" },
        n4:   { id: "n4",   parentId: "root", children: [], text: "$d^3$ not accepted",     collapsed: false, details: "", note: "", attributes: {}, link: "" },
      },
    },
  };

  await loadJsonDoc(page, map);

  // n1 and n2 are rendered as LaTeX (foreignObject), n3 and n4 stay as plain text labels.
  await expect(page.locator("foreignObject[data-node-id='n1']")).toBeVisible();
  await expect(page.locator("foreignObject[data-node-id='n2']")).toBeVisible();
  await expect(page.locator("text.label-node[data-node-id='n3']")).toBeVisible();
  await expect(page.locator("text.label-node[data-node-id='n4']")).toBeVisible();

  await expect(page.locator("#board")).toHaveScreenshot("latex-rendering.png");
});

test("meeting card renders escaped fields and retains ordinary child nodes", async ({ page }) => {
  const node = (id, parentId, text, children) => ({ id, parentId, text, children, attributes: {} });
  const card = node("agenda", "root", "次回の判断", ["option"]);
  card.nodeType = "meeting-card";
  card.attributes = { "m3e:meeting-kind": "判断", "m3e:meeting-status": "未決", "m3e:meeting-summary": "<em>比較中</em>" };
  await loadJsonDoc(page, { version: 1, state: { rootId: "root", nodes: {
    root: node("root", null, "会議", ["agenda"]), agenda: card, option: node("option", "agenda", "選択肢", []),
  } } });
  const face = page.locator('[data-component-kind="meeting-card"]');
  await expect(face).toContainText("次回の判断");
  await expect(face).toContainText("<em>比較中</em>");
  await expect(face.locator("em")).toHaveCount(0);
  await expect(page.locator("text.label-node", { hasText: "選択肢" })).toBeVisible();
  await page.locator('.meeting-card-hit').click();
  const toggle = page.getByTestId("workbench-right-panel").getByRole("button", { name: "会議カード" });
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await toggle.click();
  await expect(face).toHaveCount(0);
  await toggle.click();
  await expect(face).toContainText("未決");
});

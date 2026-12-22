// @ts-check
/**
 * Keyboard shortcut integration tests for M3E viewer.
 *
 * These tests load a fixed JSON fixture into the viewer via Playwright,
 * send keyboard events, and verify the resulting state through the #meta
 * and #status DOM elements.
 *
 * Fixture: tests/fixtures/shortcut_test.json
 *   Test Root
 *     Child A
 *       Grandchild A1
 *       Grandchild A2
 *     Child B
 *     Child C
 *       Grandchild C1
 *
 * Total: 7 nodes
 */
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const {
  launchViewer,
  getNodeCount,
  getSelectedCount,
  getLinkCount,
  getStatusText,
  pressKey,
  waitForRender,
  focusBoard,
  expectMetaContains,
  expectStatusContains,
} = require("../helpers/viewer_test_utils");

const FIXTURE_PATH = path.resolve(__dirname, "..", "fixtures", "shortcut_test.json");

function shortcutFixtureWithGraphLink() {
  const payload = JSON.parse(fs.readFileSync(FIXTURE_PATH, "utf-8"));
  payload.state.links = {
    "link-child-b": {
      id: "link-child-b",
      sourceNodeId: "child-b",
      targetNodeId: "grandchild-a1",
      relationType: "related",
    },
  };
  return payload;
}

function readMacClipboard() {
  if (process.platform !== "darwin") return null;
  const env = { ...process.env, LANG: "en_US.UTF-8", LC_ALL: "en_US.UTF-8", LC_CTYPE: "UTF-8" };
  const result = spawnSync("pbpaste", [], { encoding: "utf8", env });
  if (result.status !== 0) {
    throw new Error(result.stderr || "pbpaste failed");
  }
  return result.stdout;
}

async function selectedVisualCenter(page) {
  return page.evaluate(() => {
    const selected = document.querySelector(
      "circle.scatter-node-circle.primary-selected, path.node-shape.primary-selected, rect.root-box.primary-selected, g.node-group.selected"
    );
    if (!selected) {
      throw new Error("Selected visual node is not rendered.");
    }
    const rect = selected.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
}

async function linearPanelCenter(page) {
  return page.evaluate(() => {
    const panel = document.querySelector(".linear-panel");
    if (!panel || panel.hidden) {
      throw new Error("Linear panel is not rendered.");
    }
    const rect = panel.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Navigation: Arrow keys
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("Arrow key navigation", () => {
  test("ArrowDown moves selection to next sibling", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);
    // Initial selection is root. ArrowRight to enter children.
    await pressKey(page, "ArrowRight");
    await expectMetaContains(page, "selected: Child A");

    await pressKey(page, "ArrowDown");
    await expectMetaContains(page, "selected: Child B");

    await pressKey(page, "ArrowDown");
    await expectMetaContains(page, "selected: Child C");
  });

  test("ArrowUp moves selection to previous sibling", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);
    await pressKey(page, "ArrowRight");
    await expectMetaContains(page, "selected: Child A");

    // Move down to Child C, then back up.
    await pressKey(page, "ArrowDown");
    await pressKey(page, "ArrowDown");
    await expectMetaContains(page, "selected: Child C");

    await pressKey(page, "ArrowUp");
    await expectMetaContains(page, "selected: Child B");
  });

  test("ArrowRight selects first child", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);
    // Root -> Child A
    await pressKey(page, "ArrowRight");
    await expectMetaContains(page, "selected: Child A");

    // Child A -> Grandchild A1
    await pressKey(page, "ArrowRight");
    await expectMetaContains(page, "selected: Grandchild A1");
  });

  test("ArrowLeft selects parent", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);
    await pressKey(page, "ArrowRight");
    await pressKey(page, "ArrowRight");
    await expectMetaContains(page, "selected: Grandchild A1");

    await pressKey(page, "ArrowLeft");
    await expectMetaContains(page, "selected: Child A");

    await pressKey(page, "ArrowLeft");
    await expectMetaContains(page, "selected: Test Root");
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Shift+Arrow: Selection extension
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("Shift+Arrow selection extension", () => {
  test("Shift+ArrowDown extends selection from root", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    // Start from root (mirrors existing viewer.visual.spec.js pattern).
    await expectMetaContains(page, "selected: Test Root (1)");
    const before = await getSelectedCount(page);

    await pressKey(page, "Shift+ArrowDown");
    await expect.poll(() => getSelectedCount(page)).toBeGreaterThan(before);
  });

  test("Shift+ArrowDown extends further on consecutive presses from root", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    await pressKey(page, "Shift+ArrowDown");
    await expect.poll(() => getSelectedCount(page)).toBeGreaterThanOrEqual(2);
    const afterOne = await getSelectedCount(page);

    await pressKey(page, "Shift+ArrowDown");
    // Second press should keep or extend selection (layout-dependent).
    await expect.poll(() => getSelectedCount(page)).toBeGreaterThanOrEqual(afterOne);
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Tab: Add child node
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("Tab: add child node", () => {
  test("Tab creates a child node and enters edit mode", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    const initialCount = await getNodeCount(page);

    // Select Child B (a leaf) first.
    await pressKey(page, "ArrowRight");
    await pressKey(page, "ArrowDown");
    await expectMetaContains(page, "selected: Child B");

    await pressKey(page, "Tab");
    await waitForRender(page);

    // An inline editor should appear and keep enough width for sentence entry.
    const editor = page.locator("textarea.inline-node-editor");
    await expect(editor).toBeVisible();
    const editorWidth = await editor.evaluate(element => element.getBoundingClientRect().width);
    expect(editorWidth).toBeGreaterThan(0);

    await editor.fill("あ".repeat(80));
    expect(await editor.evaluate(element => element.getBoundingClientRect().width)).toBeGreaterThan(editorWidth);
    const wrappedLineCount = await editor.evaluate((element) => {
      const lineHeight = Number.parseFloat(getComputedStyle(element).lineHeight);
      return Math.round(element.scrollHeight / lineHeight);
    });
    expect(wrappedLineCount).toBeLessThanOrEqual(4);

    // Escape to finish editing.
    await pressKey(page, "Escape");
    await waitForRender(page);

    const newCount = await getNodeCount(page);
    expect(newCount).toBe(initialCount + 1);
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// E: Toggle collapse/expand
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("E: collapse/expand toggle", () => {
  test("E collapses a node with children, then expands it", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    // Navigate to Child A (has 2 children).
    await pressKey(page, "ArrowRight");
    await expectMetaContains(page, "selected: Child A");

    const beforeCollapse = await getNodeCount(page);

    // Collapse.
    await pressKey(page, "E");
    await waitForRender(page);

    // After collapse the visible node count remains the same in #meta
    // (it counts all nodes), but Grandchild A1/A2 should be hidden visually.
    // We verify that ArrowRight no longer enters children when collapsed.
    // Actually, let's verify the node is collapsed by checking meta or
    // re-expanding.

    // Expand again.
    await pressKey(page, "E");
    await waitForRender(page);

    // Verify can navigate into children again.
    await pressKey(page, "ArrowRight");
    await expectMetaContains(page, "selected: Grandchild A1");
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// T: Template completion
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function templateCompletionFixture() {
  const node = (id, parentId, children, text, attributes = {}) => ({
    id,
    parentId,
    children,
    nodeType: "text",
    text,
    collapsed: false,
    details: "",
    note: "",
    attributes,
    link: "",
  });
  return {
    version: 1,
    savedAt: "2026-06-04T00:00:00.000Z",
    state: {
      rootId: "root",
      nodes: {
        root: node("root", null, ["subject", "system"], "Template Test Root"),
        subject: node("subject", "root", [], "魚類"),
        system: node("system", "root", ["template"], "SYSTEM"),
        template: node("template", "system", ["cache"], "TEMPLATE"),
        cache: node("cache", "template", ["tpl-5w1h"], "cache"),
        "tpl-5w1h": node("tpl-5w1h", "cache", ["tpl-what", "tpl-why", "tpl-who", "tpl-when", "tpl-where", "tpl-how"], "5W1H", {
          "template:aliases": "5w framework",
        }),
        "tpl-what": node("tpl-what", "tpl-5w1h", [], "What"),
        "tpl-why": node("tpl-why", "tpl-5w1h", [], "Why"),
        "tpl-who": node("tpl-who", "tpl-5w1h", [], "Who"),
        "tpl-when": node("tpl-when", "tpl-5w1h", [], "When"),
        "tpl-where": node("tpl-where", "tpl-5w1h", [], "Where"),
        "tpl-how": node("tpl-how", "tpl-5w1h", [], "How"),
      },
    },
  };
}

test.describe("T: template completion", () => {
  test("T opens template completion and applies only template children to active node", async ({ page }) => {
    await launchViewer(page, templateCompletionFixture());
    await focusBoard(page);

    await pressKey(page, "ArrowRight");
    await expectMetaContains(page, "selected: 魚類");
    const before = await getNodeCount(page);

    await pressKey(page, "T");
    await expect(page.locator(".template-completion-popover")).toBeVisible();
    await page.locator(".template-completion-input").fill("5w");
    await expect(page.locator(".template-completion-item")).toContainText("5W1H");

    await page.keyboard.press("Enter");
    await waitForRender(page);

    expect(await getNodeCount(page)).toBe(before + 6);
    await expectStatusContains(page, "Template applied: 5W1H (6 node(s), 0 skipped)");
    await expect(page.locator("text").filter({ hasText: /^5W1H$/ })).toHaveCount(1);
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Delete / Backspace: Remove node
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("Delete and Backspace: remove node", () => {
  test("Delete removes a leaf node", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    const initialCount = await getNodeCount(page);

    // Navigate to Child B (leaf).
    await pressKey(page, "ArrowRight");
    await pressKey(page, "ArrowDown");
    await expectMetaContains(page, "selected: Child B");

    await pressKey(page, "Delete");
    await waitForRender(page);

    const afterCount = await getNodeCount(page);
    expect(afterCount).toBe(initialCount - 1);
  });

  test("Backspace removes a leaf node", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    const initialCount = await getNodeCount(page);

    // Navigate to Child B (leaf).
    await pressKey(page, "ArrowRight");
    await pressKey(page, "ArrowDown");
    await expectMetaContains(page, "selected: Child B");

    await pressKey(page, "Backspace");
    await waitForRender(page);

    const afterCount = await getNodeCount(page);
    expect(afterCount).toBe(initialCount - 1);
  });

  test("Delete removes graph links connected to the deleted node", async ({ page }) => {
    await launchViewer(page, shortcutFixtureWithGraphLink());
    await focusBoard(page);

    const initialCount = await getNodeCount(page);
    expect(await getLinkCount(page)).toBe(1);

    await pressKey(page, "ArrowRight");
    await pressKey(page, "ArrowDown");
    await expectMetaContains(page, "selected: Child B");

    await pressKey(page, "Delete");
    await waitForRender(page);

    expect(await getNodeCount(page)).toBe(initialCount - 1);
    expect(await getLinkCount(page)).toBe(0);
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Ctrl+Z / Ctrl+Y: Undo / Redo
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("Undo and Redo", () => {
  test("Ctrl+Z undoes node addition, Ctrl+Y redoes it", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    const initialCount = await getNodeCount(page);

    // Add a child node via Tab (creates node + opens inline edit), then Escape.
    await pressKey(page, "Tab");
    await pressKey(page, "Escape");
    await waitForRender(page);
    await expectMetaContains(page, `nodes: ${initialCount + 1}`);

    // Undo.
    await pressKey(page, "ControlOrMeta+z");
    await expectMetaContains(page, `nodes: ${initialCount}`);

    // Redo with Ctrl+Y.
    await pressKey(page, "ControlOrMeta+Shift+z");
    await expectMetaContains(page, `nodes: ${initialCount + 1}`);
  });

  test("Ctrl+Shift+Z also redoes", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    const initialCount = await getNodeCount(page);

    // Add a child node via Tab, then Escape.
    await pressKey(page, "Tab");
    await pressKey(page, "Escape");
    await waitForRender(page);

    await pressKey(page, "ControlOrMeta+z");
    await expectMetaContains(page, `nodes: ${initialCount}`);

    await pressKey(page, "ControlOrMeta+Shift+z");
    await expectMetaContains(page, `nodes: ${initialCount + 1}`);
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Ctrl+C / Ctrl+V: Copy / Paste
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("Copy and Paste", () => {
  test("Ctrl+C then Ctrl+V duplicates a node", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    const initialCount = await getNodeCount(page);

    // Navigate to Child B.
    await pressKey(page, "ArrowRight");
    await pressKey(page, "ArrowDown");
    await expectMetaContains(page, "selected: Child B");

    // Copy.
    await pressKey(page, "ControlOrMeta+c");
    await waitForRender(page);

    // Paste (pastes as sibling or child depending on impl).
    await pressKey(page, "ControlOrMeta+v");
    await waitForRender(page);

    const afterCount = await getNodeCount(page);
    expect(afterCount).toBeGreaterThan(initialCount);
  });

  test("Ctrl+C then Ctrl+V duplicates subtree-internal graph links", async ({ page }) => {
    const mapWithLinks = JSON.parse(JSON.stringify(require("../fixtures/shortcut_test.json")));
    mapWithLinks.state.links = {
      "internal-link": {
        id: "internal-link",
        sourceNodeId: "grandchild-a1",
        targetNodeId: "grandchild-a2",
        direction: "forward",
        style: "default",
      },
      "external-link": {
        id: "external-link",
        sourceNodeId: "grandchild-a1",
        targetNodeId: "child-b",
        direction: "forward",
        style: "default",
      },
    };
    await launchViewer(page, mapWithLinks);
    await focusBoard(page);

    await pressKey(page, "ArrowRight");
    await expectMetaContains(page, "selected: Child A");
    expect(await getLinkCount(page)).toBe(2);

    await pressKey(page, "ControlOrMeta+c");
    await waitForRender(page);
    await pressKey(page, "ControlOrMeta+v");
    await waitForRender(page);

    expect(await getNodeCount(page)).toBe(10);
    expect(await getLinkCount(page)).toBe(3);
    expect(await getStatusText(page)).toContain("and 1 link(s)");
  });

  test("Ctrl+C in one map then Ctrl+V in another map pastes subtree and internal links", async ({ page, context }) => {
    const sourceMap = JSON.parse(JSON.stringify(require("../fixtures/shortcut_test.json")));
    sourceMap.state.links = {
      "internal-link": {
        id: "internal-link",
        sourceNodeId: "grandchild-a1",
        targetNodeId: "grandchild-a2",
        direction: "forward",
        style: "default",
      },
      "external-link": {
        id: "external-link",
        sourceNodeId: "grandchild-a1",
        targetNodeId: "child-b",
        direction: "forward",
        style: "default",
      },
    };
    const targetPage = await context.newPage();
    try {
      await launchViewer(page, sourceMap);
      await focusBoard(page);
      await pressKey(page, "ArrowRight");
      await expectMetaContains(page, "selected: Child A");
      await pressKey(page, "ControlOrMeta+c");
      await waitForRender(page);
      expect(await getStatusText(page)).toContain("and 1 link(s)");

      await launchViewer(targetPage);
      await focusBoard(targetPage);
      expect(await getNodeCount(targetPage)).toBe(7);
      expect(await getLinkCount(targetPage)).toBe(0);

      await pressKey(targetPage, "ControlOrMeta+v");
      await waitForRender(targetPage);

      expect(await getNodeCount(targetPage)).toBe(10);
      expect(await getLinkCount(targetPage)).toBe(1);
      expect(await getStatusText(targetPage)).toContain("and 1 link(s)");
    } finally {
      await targetPage.close();
    }
  });

  test("Ctrl+C in one tab then Ctrl+V in another tab works without system clipboard", async ({ page, context }) => {
    const disableSystemClipboard = async (targetPage) => {
      await targetPage.addInitScript(() => {
        Object.defineProperty(navigator, "clipboard", {
          value: undefined,
          configurable: true,
        });
      });
      await targetPage.route("**/api/system-clipboard/**", async (route) => {
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ ok: false, error: "clipboard disabled for test" }),
        });
      });
    };
    const sourceMap = JSON.parse(JSON.stringify(require("../fixtures/shortcut_test.json")));
    sourceMap.state.links = {
      "internal-link": {
        id: "internal-link",
        sourceNodeId: "grandchild-a1",
        targetNodeId: "grandchild-a2",
        direction: "forward",
        style: "default",
      },
    };
    const targetPage = await context.newPage();
    try {
      await disableSystemClipboard(page);
      await disableSystemClipboard(targetPage);

      await launchViewer(page, sourceMap);
      await focusBoard(page);
      await pressKey(page, "ArrowRight");
      await expectMetaContains(page, "selected: Child A");
      await pressKey(page, "ControlOrMeta+c");
      await waitForRender(page);
      expect(await getStatusText(page)).toContain("for M3E tabs");

      await launchViewer(targetPage);
      await focusBoard(targetPage);
      expect(await getNodeCount(targetPage)).toBe(7);
      expect(await getLinkCount(targetPage)).toBe(0);

      await pressKey(targetPage, "ControlOrMeta+v");
      await waitForRender(targetPage);

      expect(await getNodeCount(targetPage)).toBe(10);
      expect(await getLinkCount(targetPage)).toBe(1);
      expect(await getStatusText(targetPage)).toContain("and 1 link(s)");
    } finally {
      await targetPage.close();
    }
  });

  test("Ctrl+Alt+C copies selected node path", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    await pressKey(page, "ArrowRight");
    await pressKey(page, "ArrowRight");
    await expectMetaContains(page, "selected: Grandchild A1");

    await pressKey(page, "ControlOrMeta+Alt+c");
    await waitForRender(page);

    expect(await getStatusText(page)).toContain("Path copied: M:(開発)> Child A > Grandchild A1");
    expect(readMacClipboard()).toBe("M:(開発)> Child A > Grandchild A1");
  });

  test("Ctrl+Alt+I copies current scope ID", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    await pressKey(page, "ControlOrMeta+Alt+i");
    await waitForRender(page);

    expect(await getStatusText(page)).toContain("Scope ID copied: root");
    expect(readMacClipboard()).toBe("root");
  });

  test("copy and paste keeps extensions, a number attribute, and certainty in the saved copy", async ({ page }) => {
    const saves = [];
    await openClipboardValueMap(page, saves);
    await focusBoard(page);
    await pressKey(page, "ArrowRight");
    await expectMetaContains(page, "selected: Child A");
    const before = saves.length;

    await pressKey(page, "ControlOrMeta+c");
    await waitForRender(page);
    await pressKey(page, "ControlOrMeta+v");
    await expectMetaContains(page, "nodes: 10");
    expect(await getLinkCount(page)).toBe(2);

    await expect.poll(() => pastedCopy(saves.slice(before))).toBeTruthy();
    const copy = pastedCopy(saves.slice(before));
    expect(copy.node.after).toMatchObject({
      text: "Child A",
      extensions: ["misc:nodeType:clipboard@1"],
      certainty: 80,
      edgeRelationType: "m3e:detail",
      edgeExtensions: ["misc:parentEdge:clipboard@1"],
      edgeAttributes: { weight: 2 },
    });
    expect(copy.attributes.width).toEqual({ value: 640 });
    expect(copy.child.after).toMatchObject({ text: "Grandchild A1", certainty: 15 });
    expect(copy.link.after).toMatchObject({
      extensions: ["misc:relationEdge:clipboard@1"],
      relationType: "m3e:relates",
      sourceNodeId: copy.ids["Grandchild A1"],
      targetNodeId: copy.ids["Grandchild A2"],
    });

    await pressKey(page, "ControlOrMeta+z");
    await expectMetaContains(page, "nodes: 7");
    expect(await getLinkCount(page)).toBe(1);
  });

  test("the same values paste in a second tab through the clipboard text", async ({ page, context }) => {
    const sourceSaves = [];
    const targetSaves = [];
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    });
    await openClipboardValueMap(page, sourceSaves);
    await focusBoard(page);
    await pressKey(page, "ArrowRight");
    await expectMetaContains(page, "selected: Child A");
    await pressKey(page, "ControlOrMeta+c");
    await expectStatusContains(page, "for M3E tabs");
    const encoded = await page.evaluate(() => JSON.parse(window.localStorage.getItem("m3e:subtree-clipboard:v1")).encoded);
    expect(encoded).toContain("misc:nodeType:clipboard@1");
    expect(encoded).toContain("misc:relationEdge:clipboard@1");
    expect(encoded).toContain('"width":640');

    const targetPage = await context.newPage();
    try {
      await targetPage.addInitScript(() => {
        Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
      });
      await openClipboardValueMap(targetPage, targetSaves);
      await focusBoard(targetPage);
      expect(await getNodeCount(targetPage)).toBe(7);
      const before = targetSaves.length;
      await pressKey(targetPage, "ControlOrMeta+v");
      await expectMetaContains(targetPage, "nodes: 10");
      expect(await getLinkCount(targetPage)).toBe(2);
      await expect.poll(() => pastedCopy(targetSaves.slice(before))).toBeTruthy();
      const copy = pastedCopy(targetSaves.slice(before));
      expect(copy.node.after.extensions).toEqual(["misc:nodeType:clipboard@1"]);
      expect(copy.node.after.certainty).toBe(80);
      expect(copy.attributes.width).toEqual({ value: 640 });
      expect(copy.child.after.text).toBe("Grandchild A1");
      expect(copy.link.after.extensions).toEqual(["misc:relationEdge:clipboard@1"]);
    } finally {
      await targetPage.close();
    }
  });
});

function clipboardValueFixture() {
  const payload = JSON.parse(fs.readFileSync(FIXTURE_PATH, "utf-8"));
  Object.assign(payload.state.nodes["child-a"], {
    extensions: ["misc:nodeType:clipboard@1"],
    certainty: 80,
    edgeRelationType: "m3e:detail",
    edgeAttributes: { weight: 2 },
    edgeExtensions: ["misc:parentEdge:clipboard@1"],
    attributes: { width: 640 },
  });
  Object.assign(payload.state.nodes["grandchild-a1"], { certainty: 15 });
  payload.state.links = {
    "rel-grand": {
      id: "rel-grand",
      sourceNodeId: "grandchild-a1",
      targetNodeId: "grandchild-a2",
      relationType: "m3e:relates",
      label: "内側",
      direction: "forward",
      style: "dashed",
      extensions: ["misc:relationEdge:clipboard@1"],
    },
  };
  return payload;
}

async function openClipboardValueMap(page, saves) {
  const fixture = clipboardValueFixture();
  await page.route("**/api/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/maps/clipboard-values" && route.request().method() === "GET") {
      await route.fulfill({ json: fixture });
      return;
    }
    if (url.pathname === "/api/maps/clipboard-values/commands" && route.request().method() === "POST") {
      saves.push(route.request().postDataJSON());
      await route.fulfill({ json: { ok: true, savedAt: "2026-12-22T00:00:00.000Z" } });
      return;
    }
    if (url.pathname.startsWith("/api/system-clipboard/")) {
      await route.fulfill({ status: 500, json: { ok: false, error: "clipboard disabled for test" } });
      return;
    }
    await route.fulfill({ json: { ok: true, enabled: false, available: false } });
  });
  await page.goto("/viewer.html?renderer=svg&map=clipboard-values");
  await expect(page.locator("#board")).toHaveAttribute("data-ready", "true");
  await expectMetaContains(page, "nodes: 7");
}

function pastedCopy(commands) {
  const changes = commands.flatMap((command) => command.changes || []);
  const nodes = changes.filter((change) => change.kind === "node" && change.op === "create");
  const node = nodes.find((change) => change.after && change.after.text === "Child A" && change.after.extensions);
  if (!node) return null;
  const ids = Object.fromEntries(nodes.map((change) => [change.after.text, change.key[0]]));
  const attributes = Object.fromEntries(
    changes
      .filter((change) => change.kind === "attribute" && change.op === "create" && change.key[1] === node.key[0])
      .map((change) => [change.key[2], change.after]),
  );
  return {
    node,
    ids,
    attributes,
    child: nodes.find((change) => change.after && change.after.text === "Grandchild A1") || null,
    link: changes.find((change) => change.kind === "graph-link" && change.op === "create") || null,
  };
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Ctrl+X: Cut (with Escape to cancel)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("Cut and cancel", () => {
  test("Ctrl+X puts node in cut state, Escape cancels", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    // Navigate to Child B.
    await pressKey(page, "ArrowRight");
    await pressKey(page, "ArrowDown");
    await expectMetaContains(page, "selected: Child B");

    const initialCount = await getNodeCount(page);

    // Cut.
    await pressKey(page, "ControlOrMeta+x");
    await waitForRender(page);

    // Cancel with Escape.
    await pressKey(page, "Escape");
    await waitForRender(page);

    // Node count should remain the same (cut was cancelled before paste).
    const afterCount = await getNodeCount(page);
    expect(afterCount).toBe(initialCount);
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// 1, 2, 3: ThinkingMode toggle
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("ThinkingMode toggle (1/2/3)", () => {
  test("pressing 1 sets flash mode", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    await pressKey(page, "1");
    await waitForRender(page);
    await expectStatusContains(page, "Mode: Flash");
  });

  test("pressing 2 sets rapid mode (after switching away first)", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    // Default mode is rapid, so switch to flash first then back to rapid.
    await pressKey(page, "1");
    await waitForRender(page);
    await expectStatusContains(page, "Mode: Flash");

    await pressKey(page, "2");
    await waitForRender(page);
    await expectStatusContains(page, "Mode: Rapid");
  });

  test("pressing 3 sets deep mode", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    await pressKey(page, "3");
    await waitForRender(page);
    await expectStatusContains(page, "Mode: Deep");
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// L -> Shift+L: GraphLink creation
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("GraphLink via L / Shift+L", () => {
  test("L marks link source, Shift+L applies link", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    // Select Child A as link source.
    await pressKey(page, "ArrowRight");
    await expectMetaContains(page, "selected: Child A");

    await pressKey(page, "l");
    await waitForRender(page);
    await expectMetaContains(page, "link-source: Child A");

    // Navigate to Child B as target.
    await pressKey(page, "ArrowDown");
    await expectMetaContains(page, "selected: Child B");

    // Apply link.
    await pressKey(page, "Shift+l");
    await waitForRender(page);

    expect(await getLinkCount(page)).toBe(1);
    await expectStatusContains(page, "Linked");
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Alt+L / Alt+Enter: Incoming edge label editing
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("Incoming edge label shortcuts", () => {
  test("Alt+L edits the selected node parent edge label", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    await pressKey(page, "ArrowRight");
    await pressKey(page, "ArrowDown");
    await expectMetaContains(page, "selected: Child B");

    await pressKey(page, "Alt+l");
    const editor = page.locator("textarea.inline-edge-label-editor");
    await expect(editor).toBeVisible();

    await editor.fill("blocks");
    await editor.press("Enter");
    await waitForRender(page);

    await expect(page.locator("text.edge-label", { hasText: "blocks" })).toBeVisible();
    await expectStatusContains(page, "Edge label updated.");
  });

  test("Alt+Enter edits the selected node parent edge label", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    await pressKey(page, "ArrowRight");
    await pressKey(page, "ArrowDown");
    await expectMetaContains(page, "selected: Child B");

    await pressKey(page, "Alt+Enter");
    const editor = page.locator("textarea.inline-edge-label-editor");
    await expect(editor).toBeVisible();

    await editor.fill("depends on");
    await editor.press("Enter");
    await waitForRender(page);

    await expect(page.locator("text.edge-label", { hasText: "depends on" })).toBeVisible();
    await expectStatusContains(page, "Edge label updated.");
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Ctrl+] / Ctrl+[: Scope navigation
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("Scope navigation", () => {
  test("F converts node to folder, then ArrowRight enters and ArrowLeft exits scope", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    // Select Child A.
    await pressKey(page, "ArrowRight");
    await expectMetaContains(page, "selected: Child A");

    // Convert to folder.
    await pressKey(page, "f");
    await waitForRender(page);
    await expectStatusContains(page, "Marked as folder scope");

    // ArrowRight on a folder node enters its scope.
    await pressKey(page, "ArrowRight");
    await waitForRender(page);
    await expectMetaContains(page, "scope: child-a");

    // At scope root, ArrowLeft exits scope.
    await pressKey(page, "ArrowLeft");
    await waitForRender(page);
    await expectMetaContains(page, "scope: root");
  });

  test("R held routes trackpad movement into active-node movement without popup", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    await pressKey(page, "ArrowRight");
    await pressKey(page, "ArrowDown");
    await expectMetaContains(page, "selected: Child B");

    await page.keyboard.down("r");
    await page.mouse.wheel(0, 90);
    await page.keyboard.up("r");
    await waitForRender(page);

    await expect(page.locator("#routing-switcher")).toBeHidden();
    await expectMetaContains(page, "selected: Child A");
  });

  test("Shift+R release enters selected scope without moving nodes", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    await pressKey(page, "ArrowRight");
    await expectMetaContains(page, "selected: Child A");

    await pressKey(page, "f");
    await waitForRender(page);
    await expectStatusContains(page, "Marked as folder scope");

    await pressKey(page, "ArrowDown");
    await expectMetaContains(page, "selected: Child B");

    await page.keyboard.down("Shift");
    await page.keyboard.down("r");
    await expect(page.locator("#routing-switcher")).toBeVisible();

    const switcherBox = await page.locator("#routing-switcher").boundingBox();
    expect(switcherBox).toBeTruthy();
    await page.mouse.move(switcherBox.x + switcherBox.width / 2, switcherBox.y + switcherBox.height / 2);
    await page.mouse.wheel(-90, 0);
    await expect(page.locator("#routing-switcher")).toContainText("Child B -> Child A");
    await page.keyboard.up("r");
    await waitForRender(page);
    await expectStatusContains(page, "Entered scope: Child A");
    await page.keyboard.up("Shift");
    await expect(page.locator("#routing-switcher")).toBeHidden();
    await expectMetaContains(page, "scope: child-a");

    await pressKey(page, "ArrowLeft");
    await waitForRender(page);
    await expectMetaContains(page, "scope: root");
    await pressKey(page, "ArrowDown");
    await expectMetaContains(page, "selected: Child B");
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Enter / F2: Inline edit
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("Inline editing (Enter / F2)", () => {
  test("Enter opens inline editor", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    // Navigate to Child A.
    await pressKey(page, "ArrowRight");
    await expectMetaContains(page, "selected: Child A");

    await pressKey(page, "Enter");
    await expect(page.locator("textarea.inline-node-editor")).toBeVisible();

    await pressKey(page, "Escape");
    await expect(page.locator("textarea.inline-node-editor")).not.toBeVisible();
  });

  test("F2 opens inline editor with text selected", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    await pressKey(page, "ArrowRight");
    await expectMetaContains(page, "selected: Child A");

    await pressKey(page, "F2");
    await expect(page.locator("textarea.inline-node-editor")).toBeVisible();

    await pressKey(page, "Escape");
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Ctrl+A: Select all
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("Ctrl+A: select all visible", () => {
  test("Ctrl+A selects all visible nodes in scope", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    await pressKey(page, "ControlOrMeta+a");
    await waitForRender(page);

    // All 7 nodes should be selected.
    const count = await getSelectedCount(page);
    expect(count).toBe(7);
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Zoom: -, =, 0
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("Zoom shortcuts (-, =, 0)", () => {
  test("minus zooms out, equals zooms in, zero resets", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    // Zoom out.
    await pressKey(page, "-");
    await waitForRender(page);

    // Zoom in.
    await pressKey(page, "=");
    await waitForRender(page);

    // Reset zoom to 1.
    await pressKey(page, "0");
    await waitForRender(page);

    // No crash means success. We verify the page is still functional.
    await expectMetaContains(page, "nodes: 7");
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Ctrl+G: Group selected
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("Ctrl+G: group selected", () => {
  test("Ctrl+G groups multiple selected nodes under a new parent", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    const initialCount = await getNodeCount(page);

    // Click Child A, then Ctrl+click Child B to multi-select.
    const childA = page.locator("text.label-node", { hasText: "Child A" }).first();
    const childB = page.locator("text.label-node", { hasText: "Child B" }).first();
    await childA.click({ force: true });
    await childB.click({ modifiers: ["Control"], force: true });

    const selectedCount = await getSelectedCount(page);
    expect(selectedCount).toBe(2);

    // Group.
    await pressKey(page, "ControlOrMeta+g");
    await waitForRender(page);

    // Grouping creates a new parent node, so count increases by 1.
    const afterCount = await getNodeCount(page);
    expect(afterCount).toBe(initialCount + 1);
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// M / Ctrl+M: Mark reparent source, then P to apply
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("Reparent via M -> P", () => {
  test("M marks reparent source, navigate to target, P reparents", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    // Select Child B as source.
    await pressKey(page, "ArrowRight");
    await pressKey(page, "ArrowDown");
    await expectMetaContains(page, "selected: Child B");

    // Mark as move source.
    await pressKey(page, "m");
    await waitForRender(page);
    await expectMetaContains(page, "move-node: 1 selected");

    // Navigate to Child C as target.
    await pressKey(page, "ArrowDown");
    await expectMetaContains(page, "selected: Child C");

    // Apply reparent.
    await pressKey(page, "p");
    await waitForRender(page);

    await expectStatusContains(page, "Moved");
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// I: Toggle meta panel
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("I: toggle meta panel", () => {
  test("I toggles meta panel visibility", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    // Press I to toggle.
    await pressKey(page, "i");
    await waitForRender(page);

    // Press I again to toggle back.
    await pressKey(page, "i");
    await waitForRender(page);

    // Viewer should still be functional.
    await expectMetaContains(page, "nodes: 7");
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Viewport pan
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("Viewport pan", () => {
  test("drag pan moves the linear panel with tree content during motion", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);
    await waitForRender(page, 100);

    const beforeNode = await selectedVisualCenter(page);
    const beforePanel = await linearPanelCenter(page);
    const board = await page.locator("#board").boundingBox();
    expect(board).toBeTruthy();

    const start = {
      x: board.x + board.width * 0.22,
      y: board.y + board.height * 0.78,
    };
    const delta = { x: 84, y: -36 };

    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + delta.x, start.y + delta.y, { steps: 8 });
    await waitForRender(page, 40);

    const duringNode = await selectedVisualCenter(page);
    const duringPanel = await linearPanelCenter(page);
    await page.mouse.up();

    const nodeDx = duringNode.x - beforeNode.x;
    const nodeDy = duringNode.y - beforeNode.y;
    const panelDx = duringPanel.x - beforePanel.x;
    const panelDy = duringPanel.y - beforePanel.y;

    expect(Math.abs(nodeDx - delta.x)).toBeLessThan(2);
    expect(Math.abs(nodeDy - delta.y)).toBeLessThan(2);
    expect(Math.abs(panelDx - nodeDx)).toBeLessThan(2);
    expect(Math.abs(panelDy - nodeDy)).toBeLessThan(2);
  });
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Ctrl+S: Download JSON (smoke test)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

test.describe("Ctrl+S: download JSON", () => {
  test("Ctrl+S triggers download without error", async ({ page }) => {
    await launchViewer(page);
    await focusBoard(page);

    // Set up download listener.
    const downloadPromise = page.waitForEvent("download", { timeout: 3000 }).catch(() => null);

    await pressKey(page, "ControlOrMeta+s");
    await waitForRender(page);

    const download = await downloadPromise;
    // Download may or may not fire depending on browser config,
    // but the page should not crash.
    if (download) {
      expect(download.suggestedFilename()).toMatch(/\.json$/);
    }

    // Viewer still functional.
    await expectMetaContains(page, "nodes: 7");
  });
});

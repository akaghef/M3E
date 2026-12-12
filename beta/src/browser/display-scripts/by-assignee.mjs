// 担当者は「agent → 担当先」の関係から得る。同じ担当者には同じ色を返す。
export default {
  kind: "palette",
  name: "担当ごとの色分け",
  node(node) {
    const colors = ["#b7d9f8", "#f0bdda", "#b2dfc9", "#ebc3a4", "#c9c1f1", "#b2dcdf", "#e8dca8"];
    if (!node.assignees.length) return null;
    if (node.assignees.length > 1) return "#dfc9dc";
    const index = node.assignees[0].index;
    if (index < colors.length) return colors[index];
    // Keep distributing additional owners around the colour wheel.
    const hue = (index * 137.508) * Math.PI / 180;
    return "#" + [0, 2, 4].map(phase =>
      Math.round(202 + 34 * Math.cos(hue + phase * Math.PI / 3)).toString(16).padStart(2, "0")
    ).join("");
  },
};

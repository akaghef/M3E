// 担当者が付いた枝とその子孫を通常の濃さで表示する。
export default {
  kind: "filter",
  name: "担当のある枝を強調",
  node(node) {
    return node.assignees.length > 0;
  },
};

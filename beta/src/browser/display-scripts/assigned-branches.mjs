// 担当者と、その担当者が直接割り当てられたノードを通常の濃さで表示する。
export default {
  kind: "filter",
  name: "担当者と担当先を強調",
  node(node) {
    return node.agent || node.directAssignees.length > 0;
  },
};

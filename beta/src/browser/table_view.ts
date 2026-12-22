import { childValue, directTableViewChildren, buildTableViewModel, normalizeTableStatus, type TableViewChild, type TableViewParent, type TableViewNodeMap, type TableViewModel } from "../shared/table_view_model";
export { directTableViewChildren, buildTableViewModel, normalizeTableStatus, type TableViewChild, type TableViewParent, type TableViewNodeMap, type TableViewModel } from "../shared/table_view_model";

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function renderTableViewHtml(model: TableViewModel): string {
  let html = '<table class="m3e-table-view" data-component-kind="tabular"><thead><tr><th>Name</th>';
  for (const key of model.attributeColumns) {
    html += `<th>${escapeHtml(key)}</th>`;
  }
  if (model.includeDetails) html += "<th>Details</th>";
  html += "</tr></thead><tbody>";

  const columnCount = model.attributeColumns.length + (model.includeDetails ? 1 : 0);
  if (model.children.length === 0) {
    html += `<tr class="m3e-table-empty-row"><td class="m3e-table-empty" colspan="${Math.max(1, columnCount + 1)}">No rows</td></tr>`;
  } else {
    for (const child of model.children) {
      const childId = escapeHtml(child.id);
      const status = normalizeTableStatus(child.attributes["m3e:status"]);
      html += `<tr data-node-id="${childId}"${status ? ` class="status-${status}"` : ""}>`;
      html += `<td class="m3e-table-name" data-node-id="${childId}">${escapeHtml(child.text || "(empty)")}</td>`;
      for (const key of model.attributeColumns) {
        html += `<td data-node-id="${childId}">${escapeHtml(childValue(child, key))}</td>`;
      }
      if (model.includeDetails) {
        html += `<td data-node-id="${childId}">${escapeHtml(child.details)}</td>`;
      }
      html += "</tr>";
    }
  }

  return `${html}</tbody></table>`;
}

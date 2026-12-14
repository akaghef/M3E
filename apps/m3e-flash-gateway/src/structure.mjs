import crypto from 'node:crypto';
import MarkdownIt from 'markdown-it';
const md = new MarkdownIt({ html: false });
export const hash = value => crypto.createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');

export function markdownToContent(markdown) {
  if (typeof markdown !== 'string' || markdown.length > 8_000_000) throw new Error('invalid_generated_content');
  const cleaned = markdown.trim().replace(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i, '$1');
  const tokens = md.parse(cleaned, {});
  let root, headings = [], list = [], listDepth = 0, pending = null;
  const node = title => ({ id: crypto.randomUUID(), class: 'topic', title, children: { attached: [] } });
  const attach = (title, parent) => { const n = node(title); if (!root) root = n; else (parent || root).children.attached.push(n); return n; };
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type === 'heading_open') {
      const level = Number(t.tag.slice(1)); const title = tokens[i+1]?.content?.trim();
      if (!title) throw new Error('empty_heading');
      while (headings.length && headings.at(-1).level >= level) headings.pop();
      const n = attach(title, list.at(-1)?.node || headings.at(-1)?.node);
      headings.push({level,node:n});
    } else if (['bullet_list_open','ordered_list_open'].includes(t.type)) listDepth++;
    else if (['bullet_list_close','ordered_list_close'].includes(t.type)) listDepth--;
    else if (t.type === 'list_item_open') { pending = {depth:listDepth,node:null}; list.push(pending); }
    else if (t.type === 'list_item_close') { list.pop(); pending = list.at(-1) || null; }
    else if (t.type === 'inline' && tokens[i-1]?.type === 'paragraph_open' && t.content.trim()) {
      if (pending) {
        if (!pending.node) pending.node = attach(t.content.trim(), list.at(-2)?.node || headings.at(-1)?.node);
        else pending.node.notes = { plain: { content: [pending.node.notes?.plain?.content,t.content.trim()].filter(Boolean).join('\n') } };
      } else attach(t.content.trim(), headings.at(-1)?.node);
    }
  }
  if (!root || !root.children.attached.length) throw new Error('no_hierarchical_structure');
  root.structureClass = 'org.xmind.ui.map.unbalanced';
  return [{ id: crypto.randomUUID(), class: 'sheet', title: root.title, rootTopic: root }];
}

export function normalize(content) {
  const sheets = Array.isArray(content) ? content : content?.sheets;
  if (!Array.isArray(sheets) || !sheets.length) throw new Error('invalid_sheets');
  const nodes = [], edges = [], roots = [], seen = new Set();
  function visit(topic, parent, depth) {
    if (depth > 100 || nodes.length >= 100000 || !topic || typeof topic.title !== 'string' || !topic.title.trim()) throw new Error('invalid_topic');
    const id = topic.id;
    if (typeof id !== 'string' || !id || seen.has(id)) throw new Error('duplicate_or_missing_topic_id');
    seen.add(id);
    const n = { id, title: topic.title, parent, children: [], depth };
    if (topic.href) n.href = topic.href;
    if (topic.notes?.plain?.content) n.notes = topic.notes.plain.content;
    nodes.push(n);
    if (parent) edges.push({ source: parent, target: id, type: 'child' });
    const children = Array.isArray(topic.children) ? topic.children : [...(topic.children?.attached || []), ...(topic.children?.detached || [])];
    for (const child of children) { n.children.push(child.id); visit(child,id,depth+1); }
  }
  for (const s of sheets) { if (!s.rootTopic) throw new Error('missing_root'); roots.push(s.rootTopic.id); visit(s.rootTopic,null,0); }
  if (nodes.length < 2) throw new Error('empty_structure');
  return { schema_version: 1, roots, nodes, edges };
}

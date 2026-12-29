import { parseLinkUri } from "./mcp_service";
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { SubscribeRequestSchema, UnsubscribeRequestSchema, McpError, ErrorCode, type CallToolResult, type ResourceLink } from '@modelcontextprotocol/sdk/types.js';
import { createParser } from 'eventsource-parser';
import { z } from 'zod';
import { validateM3eApiUrl } from './remote_access';
import { encodeToon, formatMindmap, MINDMAP_PROPERTIES, type MindmapPage } from './mindmap_output';
import { MCP_SURFACE_VIEWS } from '../shared/surface_layout';
import { TASK_ORDERS } from '../shared/task_order';
import { MCP_AUXILIARY_HEADER, MCP_FOCUS_BEARER, MCP_FOCUS_TOKEN } from './mcp_focus';
import { ImageFilesRefused, sendImages, type UploadImage } from './mcp_image_files';

export { validateM3eApiUrl } from './remote_access';

type RecordValue = Record<string, unknown>;
type Reference = { uri: string; name: string; kind?: string; map_name?: string };
type Watch = { controller: AbortController; cursor: number; uris: Set<string>; finished?: Promise<void> };

export interface M3eMcpOptions {
  apiUrl?: string;
  fetch?: typeof fetch;
  requestTimeoutMs?: number;
}

export const M3E_MCP_INSTRUCTIONS = `M3E is a graphical workspace of maps, nodes and scopes. A scope is an explicit cognition/editing boundary within a map; ordinary hierarchy does not create a scope. Discover maps with m3e_get (kind maps or search), or use a supplied M3E resource URI, then enter it with m3e_context. Keep the returned context_id for subsequent operations. A context has one focus and multiple subscriptions. Tool results contain human summaries and structured machine references; display names to humans, not identifiers.
The tools contain the normal workflow; no local skill, repository instruction or prompt is required. Resources m3e://docs/glossary, m3e://docs/data-model, m3e://docs/map-manager, m3e://docs/operations and m3e://docs/mindmap-format provide canonical meaning, structural judgment and operation guidance. Reading a resource does not join or subscribe. Tools return bounded state, pagination and retained revision information. Continue using returned context and references; do not repeatedly fetch a whole map, generate node IDs, edit raw state, or recolor automatically. Writes return the committed outcome and revision. Change notifications report which subscribed scope changed and its revision. Request details through m3e_get: use state for the affected scope or changes with a known journal position for committed deltas. Read affected state with the retained context before retrying a stale write. A focus-invalidated/resync event or failed consistency check requires re-evaluating the requested target and explicitly focusing a surviving scope before writing. Never silently retry a write against a new focus.`;

export const M3E_DOC_RESOURCES = [
  { key: 'glossary', name: 'M3E vocabulary', description: 'Canonical meaning of map, node, scope, edge, parent edge, relation edge, alias and display terms.' },
  { key: 'data-model', name: 'M3E data model', description: 'Canonical Content, Topology, Layout and Style model and persistent invariants.' },
  { key: 'map-manager', name: 'M3E structural guidance', description: 'Canonical scope purpose, hierarchy and relation decisions, explicit constraints and verification.' },
  { key: 'operations', name: 'M3E operations', description: 'Canonical MCP participation, retained context, change handling and operation guidance.' },
  { key: 'mindmap-format', name: 'M3E Mindmap Format', description: 'TOON and alternative map output formats, with examples and format selection.' },
] as const;

function record(value: unknown): RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as RecordValue : {};
}

function references(value: unknown): Reference[] {
  return Array.isArray(value) ? value.filter((item): item is Reference => {
    const candidate = record(item);
    return typeof candidate.uri === 'string' && typeof candidate.name === 'string';
  }) : [];
}

function reference(value: unknown): Reference | undefined { return references([value])[0]; }

function resultSummary(name: string, value: RecordValue): string {
  if (value.ok === false) {
    const error = record(value.error);
    return typeof error.message === 'string' ? error.message : 'M3E could not complete the operation. Review the structured error before retrying.';
  }
  const focus = reference(value.focus);
  const target = reference(value.target);
  if (name === 'm3e_feedback') return 'Feedback recorded.';
  if (name === 'm3e_context') return focus ? `Context ready at ${focus.name}. ${references(value.subscriptions).length} subscriptions.` : 'Context updated.';
  if (name === 'm3e_cypher') return `Cypher: ${Array.isArray(value.rows) ? value.rows.length : 0} rows returned${value.truncated ? '; result truncated' : ''}.`;
  if (name === 'm3e_get') {
    if (value.resync_required === true) return 'The scope must be read again before following changes.';
    if (Array.isArray(value.changes)) return `${value.changes.length} relevant commits; ${value.has_more ? 'more journal available' : 'caught up'}.`;
    const items = references(value.items);
    if (Array.isArray(value.items)) return `${items.length} results${typeof value.total === 'number' ? ` of ${value.total}` : ''}${items.length ? `: ${items.slice(0, 12).map(item => item.name).join(', ')}` : '.'}${items.length > 12 ? '…' : ''}`;
    return `${target?.name || 'Map content'}: ${Array.isArray(value.nodes) ? value.nodes.length : 0} nodes returned${value.next_offset !== null && value.next_offset !== undefined ? '; more results available' : ''}.`;
  }
  if (value.committed === false) return 'No change was needed.';
  if (value.replayed === true) return 'The earlier write was already committed.';
  if (typeof value.warning === 'string') return value.warning;
  return focus ? `Write committed in ${focus.name}.` : 'Write committed.';
}

/** One row per task, for a client that hands the model only the text. */
function tasksText(value: RecordValue): string {
  const items = Array.isArray(value.items) ? value.items.map(record) : [];
  return encodeToon({
    below: reference(value.target)?.name, order: value.order, unfinished: value.unfinished_total, overdue: value.overdue_total,
    unread_scopes: value.unread_scopes, next_offset: value.next_offset,
    tasks: items.map((item) => ({
      due: item.due_date ?? null, priority: item.priority ?? null, status: item.status, name: item.name,
      assignee: references(item.assignee).map(({ name }) => name).join(', '), waiting_on: references(item.waiting_on).map(({ name }) => name).join(', '),
      place: Array.isArray(item.place) ? item.place.join(' > ') : '', uri: item.uri,
    })),
  });
}

const targetSchema = z.string().min(1).max(4096).describe('Canonical M3E resource URI returned by discovery, e.g. m3e://maps/{map_id}/scopes/{node_id}, or human path M:(map label)> Parent >> Scope. Use > within a scope and >> at a scope boundary; never guess ambiguous names.');
const contextSchema = z.string().min(1).max(100).describe('Opaque context_id returned by m3e_context enter. Keep it internally; use the returned human focus name in reports.');
const revisionSchema = z.string().min(1).max(256).optional().describe('Normally omit. Core uses the retained baseline and rejects stale writes. A change notification is a signal to read the affected scope before writing. Invalidated focus requires explicit refocus.');
// A resend with the same command_id is applied once and answers with the first result.
const commandIdSchema = z.string().min(1).max(200).optional();
const journalPosition = z.object({
  seq: z.number().int().nonnegative(), history: z.string().max(64), anchor: z.string().max(64), map: targetSchema,
}).strict();
const attributesSchema = z.record(z.string().min(1).max(100), z.union([z.string().max(10_000), z.null()])).optional().describe('Merge patch for explicitly requested node attributes (for example m3e:status): string sets a value; null deletes the named key. A new attribute name needs a prefix: m3e: for built-in names, misc: for a name made up on the spot. Preserve unrelated attributes and do not add style changes without instruction.');
const stateFormat = z.enum(['MF-T', 'MF-L', 'MF-M', 'MF-MM', 'MF-ME', 'MF-MS', 'MF-H', 'json']);
const styleText = z.string().min(1).max(250).nullable().optional();
const styleLevel = z.number().int().min(0).max(3).nullable().optional();
const extensionNames = z.array(z.string().min(1).max(200)).min(1).max(32);
const NODE_TYPES = 'Node types are attached through extensions and their values are attributes. A task is m3e:nodeType:task@1 with m3e:nodeType:task/status (open, in_progress, blocked, done or dropped; open when omitted), /due (2027-01-10 means the end of that day; or an instant with its offset), /priority (integer; 0 is the most important, then 1, 2, 3), /assignee (JSON array of node URIs; those nodes carry m3e:nodeType:agent-icon@1) and /doneCondition. A task that must wait is the target of a forward relation edge of type m3e:blocks. m3e:nodeType:taskList@1 on a node draws the tasks below it as one list, ordered by m3e:nodeType:taskList/order (due or priority). A node is a task or a list, not both.';
const detailsSchema = z.string().max(32_000).nullable().optional().describe("Details text; null or empty clears it. Reified edges read and update the referenced node details.");
const contentPatch = {
  details: detailsSchema,
  text: z.string().min(1).max(32_000).optional(),
  extensions: z.object({ add: extensionNames.optional(), remove: extensionNames.optional() }).strict().optional().describe('Node types to attach (add: name@version) and to detach (remove: name). Detaching keeps the values.'),
  attributes: attributesSchema,
  certainty: z.number().int().min(-1).max(100).optional(),
  edge_label: z.string().min(1).max(4000).nullable().optional(),
  style: z.object({
    fill: styleText, border: styleText, text: styleText, status: styleText, urgency: styleLevel, importance: styleLevel,
  }).strict().optional().describe('Merge selected keys into the current Style. Null removes a key.'),
};
const imageFileSchema = z.object({ path: z.string().min(1).max(4096).describe('Absolute path of a PNG, JPEG or WebP file, at most 15 MB.') }).strict();
const outputFormat = z.enum(['MF-T', 'MF-L', 'MF-MM', 'MF-ME', 'MF-MS']);
const stateOptions = {
  depth: z.number().int().nonnegative().optional().describe('Maximum parent edges from the target. Omit for unlimited depth.'),
  scope_depth: z.union([z.number().int().nonnegative(), z.literal('all')]).optional().describe('Maximum nested scopes to enter. Defaults to 0. Use all to traverse all nested scopes.'),
  stop_at_collapsed: z.boolean().optional().describe('Set true to include each collapsed node but skip all its descendants, including when that node is the target. Defaults to false.'),
  format: stateFormat.optional().describe('LLM output defaults to MF-T (TOON); a relation edge URI defaults to json. Choose another MF format or json explicitly.'),
  properties: z.union([z.array(z.enum(MINDMAP_PROPERTIES)).max(MINDMAP_PROPERTIES.length), z.literal('all')]).optional().describe('Node and edge properties to include. Defaults to text only; [] is topology only. Use all with json for the detailed compatibility response.'),
};
const paging = {
  offset: z.number().int().nonnegative().optional().describe('Node/result offset; follow next_offset from the prior result.'),
  limit: z.number().int().min(1).max(100).optional().describe('Maximum results per page (1–100).'),
};

export function createM3eMcpServer(options: M3eMcpOptions = {}): { server: McpServer; close: () => Promise<void> } {
  const apiUrl = validateM3eApiUrl(options.apiUrl ?? process.env.M3E_API_URL ?? 'http://127.0.0.1:4173');
  const focusToken = process.env.M3E_ORRERY_MCP_TOKEN;
  if (focusToken !== undefined && (!MCP_FOCUS_TOKEN.test(focusToken) || !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(apiUrl).hostname))) {
    throw new Error('M3E focus credentials require a valid token and a loopback Beta origin.');
  }
  const fetcher = options.fetch ?? fetch;
  const timeout = options.requestTimeoutMs ?? 15_000;
  const server = new McpServer({ name: 'm3e', title: 'M3E', version: '0.1.0' }, {
    instructions: M3E_MCP_INSTRUCTIONS,
    capabilities: { resources: { subscribe: true }, logging: {}, experimental: { 'openai/mentions': { searchTool: 'mentions_search' } } },
  });
  const watches = new Map<string, Watch>();
  const resourceContexts = new Map<string, string>();
  const contexts = new Set<string>();
  let closed = false;

  function headersForBeta(headers: HeadersInit | undefined): HeadersInit | undefined {
    if (!focusToken) return headers;
    const authenticated = new Headers(headers);
    authenticated.set('Authorization', MCP_FOCUS_BEARER + focusToken);
    return authenticated;
  }
  async function request(path: string, init: RequestInit = {}, timeoutMs = timeout, whenAbsent?: string): Promise<RecordValue> {
    const response = await fetcher(`${apiUrl}${path}`, { ...init, headers: headersForBeta(init.headers), redirect: 'error', signal: AbortSignal.timeout(timeoutMs) });
    if (whenAbsent && response.status === 404) throw new Error(whenAbsent);
    if (!response.ok && response.status !== 503 && (response.status < 400 || response.status >= 500)) throw new Error(`The local M3E app returned HTTP ${response.status}. Check that Beta is running with MCP support.`);
    const result = record(await response.json());
    if (typeof result.ok !== 'boolean') throw new Error('The local M3E app returned an invalid response. Check that Beta includes MCP support.');
    if (!response.ok && result.ok !== false) throw new Error('The local M3E app returned an invalid error response.');
    return result;
  }

  const call = (name: string, args: RecordValue, auxiliary = false) => request('/api/mcp/call', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(auxiliary && focusToken ? { [MCP_AUXILIARY_HEADER]: '1' } : {}) }, body: JSON.stringify({ name, arguments: args }),
  }, name === 'm3e_cypher' ? options.requestTimeoutMs ?? 25_000 : timeout);

  // The server tells the format from the bytes, not from this Content-Type.
  const uploadImage: UploadImage = bytes => request('/api/blobs', { method: 'POST', headers: { 'Content-Type': 'image/*' }, body: new Uint8Array(bytes) },
    120_000, 'The local M3E app does not accept images yet. Update M3E, then retry.');

  async function doc(key: string): Promise<string> {
    const result = await request(`/api/mcp/docs?name=${encodeURIComponent(key)}`);
    if (result.ok === false || typeof result.text !== 'string') throw new McpError(ErrorCode.InternalError, 'Canonical M3E document is unavailable.');
    return result.text;
  }

  function pause(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise(resolve => {
      if (signal.aborted) { resolve(); return; }
      const finish = () => { clearTimeout(timer); signal.removeEventListener('abort', finish); resolve(); };
      const timer = setTimeout(finish, ms);
      signal.addEventListener('abort', finish, { once: true });
    });
  }

  async function notify(watch: Watch, event: RecordValue): Promise<void> {
    const cursor = typeof event.cursor === 'number' ? event.cursor : watch.cursor;
    // Overflow control messages describe a gap after the current cursor, so they
    // deliberately reuse it. Ordinary replayed changes remain deduplicated.
    if (cursor < watch.cursor || (cursor === watch.cursor && event.type !== 'resync_required')) return;
    const affected = Array.isArray(event.affected_resources) ? event.affected_resources : [];
    const uris = new Set(event.type === 'map_changed' && affected.length ?
      affected.filter((uri): uri is string => typeof uri === 'string' && watch.uris.has(uri)) : watch.uris);
    const newFocus = reference(event.focus);
    if (newFocus && event.type !== 'map_changed') uris.add(newFocus.uri);
    for (const uri of uris) await server.server.sendResourceUpdated({ uri, _meta: { m3e: event } });
    if (event.requires_refocus) {
      await server.server.sendLoggingMessage({ level: 'warning', logger: 'M3E', data: 'M3E context changed. Re-evaluate the target and focus a surviving scope before the next write.' });
    } else if (event.type === 'resync_required') {
      await server.server.sendLoggingMessage({ level: 'warning', logger: 'M3E', data: 'M3E could not replay all change notices. Read the current scope with m3e_get before writing.' });
    }
    watch.cursor = cursor;
  }

  async function stream(contextId: string, watch: Watch): Promise<void> {
    let delay = 500;
    while (!watch.controller.signal.aborted && !closed) {
      try {
        const query = new URLSearchParams({ context_id: contextId, after: String(watch.cursor) });
        const response = await fetcher(`${apiUrl}/api/mcp/events/stream?${query}`, { redirect: 'error', headers: headersForBeta({ Accept: 'text/event-stream' }), signal: watch.controller.signal });
        if (!response.ok || !response.body || !response.headers.get('content-type')?.includes('text/event-stream')) throw new Error('M3E event stream unavailable.');
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        const pending: RecordValue[] = [];
        const parser = createParser({ onEvent: message => {
          if (message.event !== 'change' && message.event !== undefined) return;
          pending.push(record(JSON.parse(message.data)));
        } });
        try {
          while (!closed) {
            const part = await reader.read();
            if (part.done) break;
            parser.feed(decoder.decode(part.value, { stream: true }));
            // Stop on the first delivery failure. A later success must never move
            // the replay cursor past an event that the MCP transport rejected.
            for (const event of pending.splice(0)) await notify(watch, event);
          }
        } finally {
          await reader.cancel().catch(() => undefined);
          reader.releaseLock();
        }
        delay = 500;
      } catch {
        // Reconnect from the last delivered cursor. Reading the stream never acknowledges Core's queue.
      }
      if (!watch.controller.signal.aborted && !closed) await pause(delay, watch.controller.signal);
      delay = Math.min(delay * 2, 5000);
    }
  }

  function retain(result: RecordValue): void {
    if (result.ok === false || typeof result.context_id !== 'string') return;
    const contextId = result.context_id;
    contexts.add(contextId);
    const uris = new Set(references(result.subscriptions).map(item => item.uri));
    const focus = reference(result.focus);
    if (focus) uris.add(focus.uri);
    const existing = watches.get(contextId);
    if (existing) { if (uris.size) existing.uris = uris; return; }
    const watch: Watch = { controller: new AbortController(), cursor: typeof result.event_cursor === 'number' ? result.event_cursor : 0, uris };
    watches.set(contextId, watch);
    watch.finished = stream(contextId, watch);
  }

  async function leave(contextId: string): Promise<void> {
    watches.get(contextId)?.controller.abort();
    watches.delete(contextId);
    contexts.delete(contextId);
    await call('m3e_context', { action: 'leave', context_id: contextId });
  }

  async function invoke(name: string, args: RecordValue): Promise<CallToolResult> {
    if (args.context_id !== undefined && (typeof args.context_id !== 'string' || !contexts.has(args.context_id))) {
      const message = 'This participation belongs to another connection or has ended. Enter the intended map or scope in this connection before continuing.';
      return { isError: true, content: [{ type: 'text', text: message }], structuredContent: { ok: false, error: { code: 'CONTEXT_SESSION_MISMATCH', message }, requires_enter: true } };
    }
    try {
      const tree = name === 'm3e_get' && args.kind === 'state';
      const requestedFormat = args.format ?? (typeof args.target === 'string' && parseLinkUri(args.target) !== null ? 'json' : 'MF-T');
      const result = await call(name, tree ? { ...args, format: requestedFormat } : name === 'm3e_create' ? await sendImages(args, uploadImage) : args);
      if (name === 'm3e_context' && args.action === 'leave' && typeof args.context_id === 'string' && result.ok !== false) {
        watches.get(args.context_id)?.controller.abort(); watches.delete(args.context_id); contexts.delete(args.context_id);
      } else retain(result);
      if (result.ok && tree && requestedFormat !== 'json') {
        const { mindmap, ...metadata } = result;
        const format = outputFormat.parse(metadata.format);
        return {
          content: [{ type: 'text', text: formatMindmap(format, mindmap as MindmapPage) }],
          structuredContent: metadata,
        };
      }
      if (result.ok && name === 'm3e_cypher' && args.format !== 'json') {
        const { columns, rows, ...metadata } = result;
        return { content: [{ type: 'text', text: encodeToon({ columns, rows }) }], structuredContent: metadata };
      }
      if (result.ok && name === 'm3e_get' && args.kind === 'tasks') return { content: [{ type: 'text', text: tasksText(result) }], structuredContent: result };
      if (result.ok && name === 'm3e_get' && args.kind === 'export') {
        const file = record(result.file);
        return { content: [{ type: 'resource_link', uri: String(file.uri), name: String(file.name), mimeType: String(file.mime_type), size: Number(file.bytes) }], structuredContent: result };
      }
      return { content: [{ type: 'text', text: resultSummary(name, result) }], structuredContent: result, isError: result.ok === false };
    } catch (error) {
      const refused = error instanceof ImageFilesRefused;
      const message = refused || error instanceof Error && error.message.startsWith('The local M3E app') ? error.message : 'M3E could not be reached. Check that the local Beta app is running, then retry.';
      return { isError: true, content: [{ type: 'text', text: message }], structuredContent: { ok: false, error: { code: refused ? 'IMAGE_REFUSED' : 'backend_unavailable', message } } };
    }
  }

  server.registerTool('m3e_context', {
    title: 'Join and focus M3E',
    description: 'Enter a map/scope target to get retained context, focus, subscriptions and revision. Request a snapshot explicitly with m3e_get kind state. enter requires target; focus changes the one focus and requires context_id + target; subscribe/unsubscribe change additional target subscriptions; leave closes context_id. Keep context_id for later tools. Focus changes do not discard other subscriptions. Read resources without entering when only reference material is needed. After focus_invalidated or resync_required, review the returned focus/event and explicitly focus the intended surviving target before writing. Canon: m3e://docs/glossary and m3e://docs/map-manager.',
    inputSchema: z.object({ action: z.enum(['enter', 'focus', 'subscribe', 'unsubscribe', 'leave']), target: targetSchema.optional(), context_id: contextSchema.optional(), after: journalPosition.optional().describe('Confirmed journal position from a prior state or changes read. Use with enter.') }).strict(),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, args => invoke('m3e_context', args));
  server.registerTool('m3e_get', {
    title: 'Read M3E maps',
    description: 'Discover with kind maps; find human names with kind search + query; read a map/scope/node with kind state and target or retained context_id. State returns MF-T by default; specify format json and properties all for the detailed node, edge and scope data. depth limits parent edges; scope_depth limits nested scopes and defaults to 0. Set stop_at_collapsed to true to skip descendants of collapsed nodes. Use kind tasks to list the tasks below target in one order: order due (earliest first, default) or priority (most important first); done and dropped tasks are left out unless include_finished is true, and unread_scopes counts nested scopes that scope_depth did not enter. Use kind changes with a journal position from a state read with include_journal_position. Use kind export with MF-H or json for a single-revision file, or kind created with a creation receipt to page committed references. Read-only; no participation is started. Independently follow next_offset via offset for nodes/results, next_link_offset via link_offset for relation edges (each with its uri), and next_payload_offset via payload_offset for scope_payload (linear notes, annotations, scopes and surfaces). Large payload records may have value_preview and content_truncated instead of the full value; copies preserve the complete content. Normal consecutive edits use retained context and tool change results; no repeated whole-map GET is required.',
    inputSchema: z.object({ kind: z.enum(['maps', 'search', 'state', 'tasks', 'created', 'export', 'changes']), target: targetSchema.optional(), context_id: contextSchema.optional(), command_id: commandIdSchema, after: journalPosition.optional(), include_journal_position: z.boolean().optional(), query: z.string().min(1).max(200).optional(), order: z.enum(TASK_ORDERS).optional().describe('For kind tasks. Defaults to due.'), include_finished: z.boolean().optional().describe('For kind tasks: also list done and dropped tasks, after the others.'), ...paging, ...stateOptions, link_offset: z.number().int().nonnegative().optional(), payload_offset: z.number().int().nonnegative().optional().describe('Independent scope payload offset; use next_payload_offset to continue linear-text (wire name linear_note), annotations, scope and surface records.'), minSeq: z.number().int().nonnegative().optional().describe('Wait until this seq is applied by the journal and the storage engine. The wait is bounded and then fails with ENGINE_BEHIND.') }).strict(),
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, args => invoke('m3e_get', args));
  server.registerTool('m3e_cypher', {
    title: 'Read the M3E graph with Cypher',
    description: 'Run a supported read-only MATCH query on the active M3E workspace. Use query parameters for values. Returns MF-T by default or structured rows with format json. See m3e://docs/mindmap-format for output and m3e://docs/operations for query constraints.',
    inputSchema: z.object({
      query: z.string().min(1).max(8192),
      params: z.record(z.string(), z.json()).optional(),
      minSeq: z.number().int().nonnegative().optional(),
      format: z.enum(['MF-T', 'json']).optional(),
    }).strict(),
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, args => invoke('m3e_cypher', args));
  server.registerTool('m3e_create', {
    title: 'Create M3E content',
    description: 'Create beneath target (destination parent; defaults to retained focus). kind node uses text, and extensions attaches node types to it (m3e_update describes the task type and its values); kind copy uses source and copies the complete source subtree while preserving content, structure and metadata; kind import_mfh uses mfh to create an entire hierarchy atomically. kind import_structure takes structure {roots,nodes:[{id,title,parent,children,attributes?}], links?:[{source,target,label?,relation_type?,direction?,details?,attributes?}]} and import_key, atomically appends one explicitly requested scope and deduplicates retries. kind images takes images [{path, text?, attributes?}] and adds one image node per PNG, JPEG or WebP file beneath target, in this order, in one commit; a node of import_structure becomes an image node with image {path}. Paths are absolute and are read on the device where this MCP connection runs; text defaults to the file name. If one file is refused, nothing is created. A part used by several parents is one image node with one relation edge per parent: for an Assembly, relation_type m3e:consist-of with the parent Assembly as source. MF-H is Markdown heading tree text: # Root, ## Child, ### Grandchild; start with #, never skip levels, and use details: lines for heading details and attributes: lines containing a JSON object. Every heading creates an ordinary node, never a scope. Example mfh: "# Animals\n## Mammals\n### Whale". kind reify takes the edge URI as target and optional parent, creates its representative node atomically, and returns reified_uri. kind link takes details and attributes (merge patch) and creates a relation edge (non-tree relation) from source node to target node in the focused map, with optional label, relation_type and direction; it never changes tree ownership and returns the relation edge URI. IDs, placement and persistence are handled by existing Core. Preserve user Content/Topology/Layout/Style constraints; do not invent scope boundaries or recolor. Canon: m3e://docs/data-model and m3e://docs/map-manager.',
    inputSchema: z.object({ kind: z.enum(['node', 'copy', 'import_mfh', 'import_structure', 'link', 'images', 'reify']), context_id: contextSchema, target: targetSchema.optional(), parent: targetSchema.optional(), details: detailsSchema, text: z.string().min(1).max(32_000).optional(), extensions: extensionNames.optional().describe('For kind node: node types to attach, as name@version.'), attributes: attributesSchema, certainty: z.number().int().min(-1).max(100).optional().describe('Certainty of a non-alias node: 0 to 100 as a percentage, -1 unset. Omitted on create means -1.'), source: targetSchema.optional(), mfh: z.string().min(1).max(300_000).optional(), structure: z.object({ roots: z.array(z.string()), nodes: z.array(z.object({ id: z.string(), title: z.string(), parent: z.string().nullable(), children: z.array(z.string()), node_type: z.enum(["text", "meeting-card"]).optional(), extensions: z.array(z.string().min(1).max(200)).max(32).optional().describe("Extensions to attach, as name@version in string order, for example m3e:nodeType:money@1 (Database_Spec 10.4). Field values go in attributes <name>/<field>."), collapsed: z.boolean().optional(), attributes: attributesSchema, image: imageFileSchema.optional() }).passthrough()), links: z.array(z.object({ source: z.string().min(1).max(200), target: z.string().min(1).max(200), label: z.string().min(1).max(4000).optional(), relation_type: z.string().min(1).max(200).optional(), direction: z.enum(['none', 'forward', 'backward', 'both']).optional(), details: detailsSchema, attributes: attributesSchema }).strict()).max(1000).optional() }).passthrough().optional(), import_key: z.string().min(1).max(200).optional(), images: z.array(imageFileSchema.extend({ text: z.string().min(1).max(32_000).optional(), attributes: attributesSchema }).strict()).min(1).max(100).optional(), label: z.string().min(1).max(4000).optional(), relation_type: z.string().min(1).max(200).optional().describe('Relation type name with a prefix, such as rdfs:subClassOf or m3e:consist-of; use misc: for a name made up on the spot.'), direction: z.enum(['none', 'forward', 'backward', 'both']).optional(), deep: z.union([z.literal('new'), z.object({ target: z.string().min(1).max(4096) }).strict()]).optional().describe('On a deep scope, kind node must say new (a new Deep entity) or {target} (an existing Deep entity). Omitted on a rapid scope.'), expected_revision: revisionSchema, command_id: commandIdSchema }).strict(),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, args => invoke('m3e_create', args));
  server.registerTool('m3e_update', {
    title: 'Update M3E content or structure',
    description: 'Change named targets inside a retained context. kind content patches text, details, extensions, attributes, Style or edge_label. ' + NODE_TYPES + ' kind batch_content applies updates in one commit with command_id. kind batch_move appends the nodes in targets to the single destination parent in target, in input order, in one atomic commit. Use a fresh command_id for each batch and reuse it only to retry the same batch. outside_scope applies to every moved node. kind link patches the named relation edge, including details and attributes (merge patch). Direct reification attribute writes are refused. kind surface selects the saved Surface View of a scope. kind scope_constraint stores forbid_relation_types on an explicit parent node; kind move changes tree ownership to parent; with outside_scope true and a scope node as parent, the moved node stays outside that scope, beside the scope entry on the scope the parent lies on (a scope is a plane: each parent edge lies on one scope), and moving with outside_scope false or omitted puts it inside; scopen creates an explicit scope boundary; unscopen removes that boundary while preserving its content. kind project builds an observe or work projection (mode, target as the start entity or entities, optional relation_type and depth). kind write-back applies a work plane back to its source and needs reason. kind link-entity turns target into an alias of entity. kind set-band sets rapid or retention_ms; deep is refused. kind promote makes a rapid scope deep and needs nodes, a choice per node. kind named-snapshot and delete-named-snapshot keep or drop a named portable snapshot; delete needs confirm and snapshot_id. Hierarchy/node count alone never implies a scope: establish its cognition/editing purpose first using m3e://docs/map-manager. A parent edge is ownership, relation edge is a non-tree relation, alias is a reference window. Never silently replace one with another. Retained consistency checks reject stale changes; reconsider a focus-invalidated context rather than retrying against its fallback focus.',
    inputSchema: z.object({
      kind: z.enum(['content', 'batch_content', 'batch_move', 'link', 'surface', 'scope_constraint', 'move', 'scopen', 'unscopen', 'project', 'write-back', 'link-entity', 'set-band', 'promote', 'named-snapshot', 'delete-named-snapshot']),
      context_id: contextSchema,
      target: targetSchema,
      ...contentPatch,
      updates: z.array(z.object({ target: targetSchema, ...contentPatch }).strict()).min(1).max(1000).optional(),
      targets: z.array(targetSchema).min(1).max(1000).optional().describe('Existing source nodes for batch_move; target is their shared destination parent.'),
      label: z.string().min(1).max(4000).nullable().optional(),
      direction: z.enum(['none', 'forward', 'backward', 'both']).optional(),
      surface_view: z.enum(MCP_SURFACE_VIEWS).optional(),
      forbid_relation_types: z.array(z.string().min(1).max(200)).max(32).optional(),
      parent: targetSchema.optional(),
      outside_scope: z.boolean().optional(),
      mode: z.enum(['observe', 'work']).optional().describe('Projection mode. work stores aliases; observe stores only the scope.'),
      relation_type: z.string().min(1).max(200).nullable().optional().describe('Relation edge type for link, or the relation followed by project.'),
      depth: z.number().int().nonnegative().max(100).optional(),
      entities: z.array(z.string().min(1).max(500)).max(1000).optional().describe('Entity ids in the projection range. Omit to use target as the start entity plus depth.'),
      reason: z.string().min(1).max(4000).optional(),
      band: z.enum(['rapid', 'deep']).optional().describe('set-band accepts rapid. deep is refused; promote is the Command that makes a scope deep.'),
      name: z.string().min(1).max(400).optional(),
      confirm: z.boolean().optional().describe('Required to shorten retention.ms and to delete a namedSnapshot.'),
      snapshot_id: z.string().min(1).max(200).optional(),
      nodes: z.record(z.string(), z.union([z.literal('new'), z.literal('hold'), z.object({ target: z.string().min(1).max(500) }).strict()])).optional().describe('Per-node choice for promote or write-back: new, hold, or {target}.'),
      retention_ms: z.number().int().nonnegative().optional(),
      retention_bytes: z.number().int().nonnegative().optional(),
      scope_key: z.string().min(1).max(200).optional(),
      entity: targetSchema.optional().describe('Existing entity a link-entity Command turns target into an alias of.'),
      unlink: z.boolean().optional(),
      expected_revision: revisionSchema,
      command_id: commandIdSchema,
    }).strict(),
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  }, args => invoke('m3e_update', args));
  server.registerTool('m3e_delete', {
    title: 'Delete M3E content',
    description: 'Delete the explicitly named target in the retained context. operation selects the meaning and is never reinterpreted: oc1 removes an alias occurrence, oc2 moves the node to parent on the canonical plane, oc3 ends the entity by filling valid.to (at, or the commit time), oc4 retracts the entity. Omitted operation removes an alias occurrence (oc1) or retracts a non-alias entity (oc4), including descendants of that occurrence. A relation edge URI (m3e://maps/{map_id}/links/{link_id}) deletes only that relation edge. Choose unscopen with m3e_update to remove only a scope boundary. Deleting a subscribed/focused scope invalidates old assumptions and moves affected context focus to a surviving ancestor; subsequent writes are blocked until explicit refocus. Preserve unrelated content and use only when deletion is authorized.',
    inputSchema: z.object({ context_id: contextSchema, target: targetSchema, expected_revision: revisionSchema, command_id: commandIdSchema, operation: z.enum(['oc1', 'oc2', 'oc3', 'oc4']).optional(), parent: targetSchema.optional(), at: z.string().min(1).max(100).optional() }).strict(),
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  }, args => invoke('m3e_delete', args));
  server.registerTool('m3e_feedback', {
    title: 'Record M3E feedback',
    description: 'Persist a bounded feedback/reproduction note using what and optional why, where, when, who, how. Attach context_id when related to the current map. Records experience for a later session; does not change map content. Describe human names and observable behavior, never credentials or secrets.',
    inputSchema: z.object({ context_id: contextSchema.optional(), what: z.string().min(1).max(10_000), why: z.string().max(10_000).optional(), where: z.string().max(10_000).optional(), when: z.string().max(10_000).optional(), who: z.string().max(10_000).optional(), how: z.string().max(10_000).optional() }).strict(),
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, args => invoke('m3e_feedback', args));

  server.registerTool('mentions_search', {
    title: 'Find an M3E map or scope', description: 'Application-only mention autocomplete. Search map/scope human names and return resource links; selecting or reading a result does not join it. Pass its URI to m3e_context enter to participate.',
    inputSchema: z.object({ query: z.string().max(200) }).strict(), annotations: { readOnlyHint: true, openWorldHint: false }, _meta: { ui: { visibility: ['app'] } },
  }, async ({ query }) => {
    try {
      const items: ResourceLink[] = [];
      let offset = 0;
      do {
        const result = await call('m3e_get', { kind: 'search', ...(query.trim() ? { query } : {}), offset, limit: 100 });
        if (result.ok === false) return { isError: true, content: [], structuredContent: { items: [], error: result.error } };
        for (const item of references(result.items)) {
          if (item.kind !== 'map' && item.kind !== 'scope') continue;
          items.push({ type: 'resource_link', uri: item.uri, name: item.name, title: item.name, description: item.kind === 'scope' ? `Scope in ${item.map_name || 'M3E'}` : 'M3E map', mimeType: 'application/json' });
          if (items.length >= 20) break;
        }
        if (typeof result.next_offset !== 'number' || result.next_offset <= offset) break;
        offset = result.next_offset;
      } while (items.length < 20);
      return { content: [], structuredContent: { items } };
    } catch { return { isError: true, content: [], structuredContent: { items: [], error: 'The local M3E app is unavailable.' } }; }
  });

  for (const item of M3E_DOC_RESOURCES) {
    server.registerResource(item.name, `m3e://docs/${item.key}`, { title: item.name, description: item.description, mimeType: 'text/markdown' }, async uri => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: await doc(item.key) }] }));
  }
  server.registerResource('M3E scope export', new ResourceTemplate('m3e://exports/{id}', { list: undefined }), {
    description: 'Read a previously prepared scope export file.',
  }, async uri => {
    const result = await call('m3e_get', { kind: 'export_file', target: uri.href });
    if (result.ok === false) throw new McpError(-32002, resultSummary('m3e_get', result));
    return { contents: [{ uri: uri.href, mimeType: String(record(result.file).mime_type), text: String(result.text) }] };
  });
  for (const item of [
    { name: 'M3E map', template: 'm3e://maps/{map_id}' },
    { name: 'M3E scope', template: 'm3e://maps/{map_id}/scopes/{node_id}' },
    { name: 'M3E node', template: 'm3e://maps/{map_id}/nodes/{node_id}' },
  ]) {
    server.registerResource(item.name, new ResourceTemplate(item.template, { list: undefined }), { title: item.name, description: 'Read a bounded state snapshot without entering or subscribing. Resolve canonical URIs with m3e_get or a map/scope mention.', mimeType: 'application/json' }, async uri => {
      const result = await call('m3e_get', { kind: 'state', target: uri.href, format: 'json', properties: 'all', scope_depth: 'all' });
      if (result.ok === false) throw new McpError(-32002, resultSummary('m3e_get', result));
      return { contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(result) }] };
    });
  }

  server.registerPrompt('m3e_structure', {
    title: 'Plan M3E hierarchy and scopes', description: 'Use canonical M3E structural guidance to reason about hierarchy, scope purpose and explicit Content/Topology/Layout/Style constraints. Optional; ordinary tools remain usable without prompts.',
    argsSchema: { intent: z.string().describe('The user goal and any explicit structural constraints.'), target: z.string().optional().describe('Human path or previously resolved M3E resource URI.') },
  }, async ({ intent, target }) => ({
    description: 'M3E canonical structural guidance', messages: [
      { role: 'user', content: { type: 'text', text: `Apply the canonical guidance below to this request. Preserve explicit constraints; identify unresolved structural judgment before writing.\nRequest: ${intent}${target ? `\nTarget: ${target}` : ''}` } },
      { role: 'user', content: { type: 'resource', resource: { uri: 'm3e://docs/map-manager', mimeType: 'text/markdown', text: await doc('map-manager') } } },
    ],
  }));

  server.server.setRequestHandler(SubscribeRequestSchema, async ({ params }) => {
    if (!/^m3e:\/\/maps\/[^/?#]+(?:\/(?:scopes|nodes)\/[^/?#]+)?$/.test(params.uri)) throw new McpError(ErrorCode.InvalidParams, 'Subscribe to a canonical M3E map, scope or node resource.');
    if (resourceContexts.has(params.uri)) return {};
    const result = await call('m3e_context', { action: 'enter', target: params.uri }, true);
    if (result.ok === false || typeof result.context_id !== 'string') throw new McpError(-32002, resultSummary('m3e_context', result));
    resourceContexts.set(params.uri, result.context_id); retain(result);
    watches.get(result.context_id)?.uris.add(params.uri);
    return {};
  });
  server.server.setRequestHandler(UnsubscribeRequestSchema, async ({ params }) => {
    const contextId = resourceContexts.get(params.uri);
    if (contextId) { resourceContexts.delete(params.uri); await leave(contextId); }
    return {};
  });

  async function cleanup(): Promise<void> {
    if (closed) return;
    closed = true;
    for (const watch of watches.values()) watch.controller.abort();
    await Promise.allSettled([...contexts].map(contextId => leave(contextId)));
    resourceContexts.clear();
  }
  server.server.onclose = () => { void cleanup(); };
  return { server, close: async () => { await cleanup(); await server.close(); } };
}

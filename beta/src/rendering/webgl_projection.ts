import { THEMES, type Theme } from "../shared/design_tokens";
import { renderUpdateMetrics } from "./render_update_metrics";
import { WebGLSceneTiles, translatePaintScene, type PaintScene, type PaintCommand } from "./webgl_scene_tiles";
import { FrameInvalidation } from "./frame_invalidation";

export type RenderNodeShape = "rect" | "circle";
export interface RenderNode {
  /** Display-only filter factor; does not affect geometry or hit testing. */
  opacity?: number;
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  labelLines: string[];
  fontSize?: number;
  textColor?: string;
  shape: RenderNodeShape;
  fill: string;
  stroke: string;
  radius?: number;
  strokeWidth?: number;
  strokeDash?: number[];
}

export interface RenderEdge {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  points: Array<{ x: number; y: number }>;
  color: string;
  width: number;
  kind: "edge" | "graph-link";
  direction?: "none" | "forward" | "backward" | "both";
  dash?: number[];
  opacity?: number;
}

/** A drawable Disperse boundary; groups are not nodes and never participate in hit testing. */
export interface RenderGroupBoundary {
  id: string;
  memberIds: string[];
  x: number;
  y: number;
  width: number;
  height: number;
  radius?: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  dash?: number[];
  headerHeight?: number;
  headerFill?: string;
}

export interface RenderLabel {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  lines: string[];
  fontSize: number;
  color: string;
  align?: "left" | "center";
}

export interface RenderSnapshot {
  revision: string;
  nodes: RenderNode[];
  edges: RenderEdge[];
  graphLinks: RenderEdge[];
  groups: RenderGroupBoundary[];
  labels?: RenderLabel[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  /** Appearance is independent of simplified selection/hit-test geometry. */
  paintScene?: PaintScene;
  /** Direct paint already draws the selection frame. The overlay must not draw a second one. */
  selectionInPaint?: boolean;
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export interface RenderInteractionState {
  selectedNodeIds: string[];
  primarySelectedNodeId: string | null;
  selectedGraphLinkId: string | null;
  hoveredNodeId: string | null;
  editingNodeId?: string | null;
  gestureActive: boolean;
  dragSourceNodeIds?: string[];
  dropTargetNodeId?: string | null;
  reorderLine?: { x1: number; x2: number; y: number } | null;
  /** Colours of the outlines. The light theme when absent. */
  theme?: Theme;
}

export type HitResult =
  | { kind: "node"; nodeId: string }
  | { kind: "edge" | "graph-link"; edgeId: string };

/**
 * The public seam used by the viewer.  The renderer owns GPU resources only;
 * it never owns map state or applies Commands.
 */
export interface RenderingProjection {
  mount(): boolean;
  setSnapshot(snapshot: RenderSnapshot, stableSlots?: Map<number, PaintCommand>): void;
  setCamera(camera: CameraState): void;
  setInteractionState(interaction: RenderInteractionState): void;
  resize(): void;
  hitTest(clientX: number, clientY: number): HitResult | null;
  destroy(): void;
}

export interface WebGLProjectionDebugState {
  active: boolean;
  revision: string;
  nodeCount: number;
  edgeCount: number;
  graphLinkCount: number;
  camera: CameraState;
  selectedNodeIds: string[];
  selectedGraphLinkId: string | null;
  drawCalls: number;
  dragSourceNodeIds: string[];
  dropTargetNodeId: string | null;
  reorderLine: RenderInteractionState["reorderLine"];
  geometryUploads: number;
  cameraUpdates: number;
  tileCount: number;
  textureUploads: number;
  visibleTextCount: number;
}

type ProjectionOptions = {
  onUnavailable: (reason: string) => void;
  /** Context resources were rebuilt; the owner must make the projection visible again. */
  onRestored: () => void;
  labelMinZoom?: number;
};

const COLOR_VERTEX_SHADER = `#version 300 es
in vec2 a_position;
in vec4 a_color;
uniform vec3 u_camera;
uniform vec2 u_viewport;
out vec4 v_color;
void main() {
  vec2 screen = a_position * u_camera.z + u_camera.xy;
  vec2 clip = vec2((screen.x / u_viewport.x) * 2.0 - 1.0, 1.0 - (screen.y / u_viewport.y) * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
  v_color = a_color;
}`;

const COLOR_FRAGMENT_SHADER = `#version 300 es
precision mediump float;
in vec4 v_color;
out vec4 outColor;
void main() { outColor = v_color; }
`;

const TEXT_VERTEX_SHADER = `#version 300 es
in vec2 a_position;
in vec2 a_uv;
uniform vec3 u_camera;
uniform vec2 u_viewport;
uniform vec4 u_tile;
uniform float u_gutter;
out vec2 v_uv;
void main() {
  vec2 world = u_tile.xy + a_position * u_tile.zw;
  vec2 screen = world * u_camera.z + u_camera.xy;
  vec2 clip = vec2((screen.x / u_viewport.x) * 2.0 - 1.0, 1.0 - (screen.y / u_viewport.y) * 2.0);
  gl_Position = vec4(clip, 0.0, 1.0);
  v_uv = mix(vec2(u_gutter), vec2(1.0-u_gutter), a_uv);
}`;

const TEXT_FRAGMENT_SHADER = `#version 300 es
precision mediump float;
in vec2 v_uv;
uniform sampler2D u_texture;
out vec4 outColor;
void main() { outColor = texture(u_texture, v_uv); }
`;

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Unable to allocate WebGL shader.");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || "Unknown shader compile failure.";
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const program = gl.createProgram();
  if (!program) throw new Error("Unable to allocate WebGL program.");
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, vertex);
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, fragment);
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program) || "Unknown WebGL link failure.";
    gl.deleteProgram(program);
    throw new Error(message);
  }
  return program;
}

function rgba(color: string, alpha = 1): [number, number, number, number] {
  const normalized = color.trim();
  const short = /^#([0-9a-f]{3})$/i.exec(normalized);
  const long = /^#([0-9a-f]{6})$/i.exec(normalized);
  if (short) {
    return [
      parseInt(short[1]![0]! + short[1]![0]!, 16) / 255,
      parseInt(short[1]![1]! + short[1]![1]!, 16) / 255,
      parseInt(short[1]![2]! + short[1]![2]!, 16) / 255,
      alpha,
    ];
  }
  if (long) {
    return [
      parseInt(long[1]!.slice(0, 2), 16) / 255,
      parseInt(long[1]!.slice(2, 4), 16) / 255,
      parseInt(long[1]!.slice(4, 6), 16) / 255,
      alpha,
    ];
  }
  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+\s*([\d.]+)[,\s]+\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i.exec(normalized);
  if (rgb) {
    return [
      Math.max(0, Math.min(255, Number(rgb[1]))) / 255,
      Math.max(0, Math.min(255, Number(rgb[2]))) / 255,
      Math.max(0, Math.min(255, Number(rgb[3]))) / 255,
      alpha * (rgb[4] == null ? 1 : Math.max(0, Math.min(1, Number(rgb[4])))),
    ];
  }
  // Safari resolves several CSS custom properties to CSS Color 4 syntax.
  // Keep the projection visually equivalent without asking the SVG layer to
  // normalize it during an interaction.
  const srgb = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)$/i.exec(normalized);
  if (srgb) {
    return [
      Math.max(0, Math.min(1, Number(srgb[1]))),
      Math.max(0, Math.min(1, Number(srgb[2]))),
      Math.max(0, Math.min(1, Number(srgb[3]))),
      alpha * (srgb[4] == null ? 1 : Math.max(0, Math.min(1, Number(srgb[4])))),
    ];
  }
  return [0.22, 0.24, 0.29, alpha];
}

function pushVertex(target: number[], x: number, y: number, color: [number, number, number, number]): void {
  target.push(x, y, color[0], color[1], color[2], color[3]);
}

function pushRect(target: number[], x: number, y: number, w: number, h: number, color: [number, number, number, number]): void {
  const x2 = x + w;
  const y2 = y + h;
  pushVertex(target, x, y, color);
  pushVertex(target, x2, y, color);
  pushVertex(target, x, y2, color);
  pushVertex(target, x, y2, color);
  pushVertex(target, x2, y, color);
  pushVertex(target, x2, y2, color);
}

function pushOutline(target: number[], node: RenderNode, color: [number, number, number, number], width: number): void {
  const pad = width + 1;
  const x = node.x - pad;
  const y = node.y - pad;
  const w = node.width + pad * 2;
  const h = node.height + pad * 2;
  pushRect(target, x, y, w, width, color);
  pushRect(target, x, y + h - width, w, width, color);
  pushRect(target, x, y, width, h, color);
  pushRect(target, x + w - width, y, width, h, color);
}

export function screenToWorld(point: { x: number; y: number }, camera: CameraState): { x: number; y: number } {
  return {
    x: (point.x - camera.x) / camera.zoom,
    y: (point.y - camera.y) / camera.zoom,
  };
}

export function worldToScreen(point: { x: number; y: number }, camera: CameraState): { x: number; y: number } {
  return {
    x: point.x * camera.zoom + camera.x,
    y: point.y * camera.zoom + camera.y,
  };
}

function pointInNode(point: { x: number; y: number }, node: RenderNode): boolean {
  if (node.shape === "circle") {
    const radius = Math.max(node.width, node.height) * 0.5;
    const cx = node.x + node.width * 0.5;
    const cy = node.y + node.height * 0.5;
    return Math.hypot(point.x - cx, point.y - cy) <= radius;
  }
  return point.x >= node.x && point.x <= node.x + node.width && point.y >= node.y && point.y <= node.y + node.height;
}

export function hitTestNodes(nodes: RenderNode[], worldPoint: { x: number; y: number }): string | null {
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    if (pointInNode(worldPoint, nodes[index]!)) return nodes[index]!.id;
  }
  return null;
}

function distanceToSegment(point: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(point.x - a.x, point.y - a.y);
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared));
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}

export function hitTestSnapshot(snapshot: RenderSnapshot, worldPoint: { x: number; y: number }, tolerance = 8): HitResult | null {
  const nodeId = hitTestNodes(snapshot.nodes, worldPoint);
  if (nodeId) return { kind: "node", nodeId };
  for (const edge of [...snapshot.graphLinks, ...snapshot.edges]) {
    for (let index = 1; index < edge.points.length; index += 1) {
      if (distanceToSegment(worldPoint, edge.points[index - 1]!, edge.points[index]!) <= Math.max(tolerance, edge.width * 0.5)) {
        return { kind: edge.kind, edgeId: edge.id };
      }
    }
  }
  return null;
}

const SPATIAL_CELL_SIZE = 256;

function spatialCellKey(x: number, y: number): string {
  return `${Math.floor(x / SPATIAL_CELL_SIZE)}:${Math.floor(y / SPATIAL_CELL_SIZE)}`;
}

function buildNodeSpatialIndex(nodes: RenderNode[]): Map<string, RenderNode[]> {
  const index = new Map<string, RenderNode[]>();
  nodes.forEach((node) => {
    const minX = Math.floor(node.x / SPATIAL_CELL_SIZE);
    const minY = Math.floor(node.y / SPATIAL_CELL_SIZE);
    const maxX = Math.floor((node.x + node.width) / SPATIAL_CELL_SIZE);
    const maxY = Math.floor((node.y + node.height) / SPATIAL_CELL_SIZE);
    for (let x = minX; x <= maxX; x += 1) {
      for (let y = minY; y <= maxY; y += 1) {
        const key = `${x}:${y}`;
        const bucket = index.get(key);
        if (bucket) bucket.push(node);
        else index.set(key, [node]);
      }
    }
  });
  return index;
}

export class WebGLRenderingProjection implements RenderingProjection {
  private readonly canvas: HTMLCanvasElement;
  private readonly options: ProjectionOptions;
  private gl: WebGL2RenderingContext | null = null;
  private colorProgram: WebGLProgram | null = null;
  private textProgram: WebGLProgram | null = null;
  private overlayBuffer: WebGLBuffer | null = null;
  private textBuffer: WebGLBuffer | null = null;
  private snapshot: RenderSnapshot | null = null;
  private nodeSpatialIndex = new Map<string, RenderNode[]>();
  private nodesById = new Map<string, RenderNode>();
  private parentEdgesByChild = new Map<string, RenderEdge>();
  private overlayDirty = false;
  private readonly frame = new FrameInvalidation(() => {
    if (this.overlayDirty) { this.uploadInteractionGeometry(); this.overlayDirty = false; }
    this.draw();
  });
  private camera: CameraState = { x: 0, y: 0, zoom: 1 };
  private interaction: RenderInteractionState = {
    selectedNodeIds: [],
    primarySelectedNodeId: null,
    selectedGraphLinkId: null,
    hoveredNodeId: null,
    editingNodeId: null,
    gestureActive: false,
  };
  private overlayVertexCount = 0;
  private cssWidth = 1;
  private cssHeight = 1;
  private active = false;
  private drawCalls = 0;
  private geometryUploads = 0;
  private cameraUpdates = 0;
  private sceneTiles: WebGLSceneTiles | null = null;
  private qualityTimer: ReturnType<typeof setTimeout> | null = null;
  private dragPreview: { ids: Set<string>; nodes: RenderNode[]; slots: number[]; paint: PaintScene } | null = null;

  constructor(canvas: HTMLCanvasElement, options: ProjectionOptions) {
    this.canvas = canvas;
    this.options = options;
    this.canvas.addEventListener("webglcontextlost", this.onContextLost, false);
    this.canvas.addEventListener("webglcontextrestored", this.onContextRestored, false);
  }

  mount(): boolean {
    try {
      this.initializeContext();
      this.active = true;
      this.resize();
      this.frame.invalidate();
      return true;
    } catch (error) {
      this.active = false;
      this.options.onUnavailable(error instanceof Error ? error.message : String(error));
      return false;
    }
  }

  private initializeContext(): void {
    const gl = this.canvas.getContext("webgl2", {
      alpha: true,
      antialias: true,
      depth: false,
      preserveDrawingBuffer: false,
      premultipliedAlpha: true,
    });
    if (!gl) throw new Error("WebGL2 is unavailable.");
    this.gl = gl;
    this.sceneTiles = new WebGLSceneTiles(gl);
    this.colorProgram = createProgram(gl, COLOR_VERTEX_SHADER, COLOR_FRAGMENT_SHADER);
    this.textProgram = createProgram(gl, TEXT_VERTEX_SHADER, TEXT_FRAGMENT_SHADER);
    this.overlayBuffer = gl.createBuffer();
    this.textBuffer = gl.createBuffer();
    if (!this.overlayBuffer || !this.textBuffer) {
      throw new Error("Unable to allocate WebGL buffers.");
    }
    // One immutable unit quad; tile position and size are uniforms, not uploads.
    gl.bindBuffer(gl.ARRAY_BUFFER, this.textBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      0,0,0,0, 1,0,1,0, 0,1,0,1,
      0,1,0,1, 1,0,1,0, 1,1,1,1,
    ]), gl.STATIC_DRAW);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);
  }

  setSnapshot(snapshot: RenderSnapshot, stableSlots?: Map<number, PaintCommand>): void {
    if (!snapshot.paintScene) throw new Error("A complete paint scene is required for WebGL rendering.");
    this.snapshot = snapshot;
    this.dragPreview = null;
    this.nodeSpatialIndex = buildNodeSpatialIndex(snapshot.nodes);
    this.nodesById = new Map(snapshot.nodes.map(node => [node.id, node]));
    this.parentEdgesByChild = new Map(snapshot.edges.map(edge => [edge.targetNodeId, edge]));
    if (!this.active || !this.gl || !this.sceneTiles) return;
    const scene = snapshot.paintScene;
    if (stableSlots && this.sceneTiles.accepts(stableSlots)) {
      this.sceneTiles.updateCommands(stableSlots);
    } else {
      this.sceneTiles.setScene(scene);
      if (stableSlots) {
        snapshot.paintScene = { commands: scene.commands, slots: scene.commands.map((_, index) => index) };
      }
    }
    this.geometryUploads += 1;
    this.overlayDirty = true;
    this.frame.invalidate();
  }

  /** Scan once on drag start; pointer movement touches only this working set. */
  beginNodeDrag(ids: string[]): void {
    if (!this.snapshot?.paintScene) return;
    const moved = new Set(ids);
    const slots: number[] = [];
    const commands: PaintCommand[] = [];
    this.sceneTiles?.forEachPaint((command, slot) => {
      if (![command.nodeId, command.sourceNodeId, command.targetNodeId].some(id => id && moved.has(id))) return;
      slots.push(slot); commands.push(command);
    });
    this.dragPreview = {
      ids: moved, slots, paint: { commands },
      nodes: ids.flatMap(id => { const node = this.nodesById.get(id); return node ? [node] : []; }),
    };
  }

  previewNodeDrag(delta: { x: number; y: number }): void {
    const drag = this.dragPreview;
    if (!drag || !this.sceneTiles) return;
    const paint = translatePaintScene(drag.paint, drag.ids, delta);
    const updates = new Map(drag.slots.map((slot, index) => [slot, paint.commands[index]!]));
    if (!this.sceneTiles.accepts(updates)) {
      for (const node of drag.nodes) this.nodesById.set(node.id, node);
      this.beginNodeDrag([...drag.ids]);
      const recaptured = this.dragPreview;
      if (!recaptured || !this.sceneTiles) return;
      const again = translatePaintScene(recaptured.paint, recaptured.ids, delta);
      const next = new Map(recaptured.slots.map((slot, index) => [slot, again.commands[index]!]));
      if (!this.sceneTiles.accepts(next)) return;
      this.sceneTiles.updateCommands(next);
      for (const node of recaptured.nodes) this.nodesById.set(node.id, { ...node, x: node.x + delta.x, y: node.y + delta.y });
      this.overlayDirty = true;
      this.frame.invalidate();
      return;
    }
    this.sceneTiles.updateCommands(updates);
    for (const node of drag.nodes) this.nodesById.set(node.id, { ...node, x: node.x + delta.x, y: node.y + delta.y });
    this.overlayDirty = true;
    this.frame.invalidate();
  }

  /** Present atomically when the owner switches from the SVG bridge to WebGL. */
  present(): void { if (this.active) this.frame.flush(); }

  setCamera(camera: CameraState): void {
    const metricStartedAt = performance.now();
    try {
      const zoomChanged = camera.zoom !== this.camera.zoom;
      this.camera = { ...camera };
      this.cameraUpdates += 1;
      if (this.active) this.frame.invalidate();
      const needsRefinement = zoomChanged || this.qualityTimer !== null;
      if (this.qualityTimer) clearTimeout(this.qualityTimer);
      if (needsRefinement) this.qualityTimer = setTimeout(() => {
        this.qualityTimer = null;
        if (!this.active) return;
        this.sceneTiles?.refine(this.camera, this.canvas.width / this.cssWidth);
        this.frame.invalidate();
      }, 120);
    } finally {
      renderUpdateMetrics.record("setCamera", performance.now() - metricStartedAt);
    }
  }

  /** The camera a running move will end at; null when the move ends or is cancelled. */
  setCameraTarget(target: CameraState | null): void {
    this.sceneTiles?.holdScaleFor(target, this.canvas.width / this.cssWidth);
    if (this.active) this.frame.invalidate();
  }

  /** A decoded image is ready. Tiles that reference its key are painted again. */
  repaintImage(imageKey: string): void {
    this.sceneTiles?.invalidateImage(imageKey);
    if (this.active) this.frame.invalidate();
  }

  updateNodePaint(paint: PaintScene, ids: Set<string>): PaintScene | undefined {
    if (!this.snapshot || !this.sceneTiles) return;
    const scene = this.sceneTiles.updateNodePaint(paint, ids);
    this.snapshot = { ...this.snapshot, paintScene: scene };
    this.frame.invalidate();
    return scene;
  }
  reorderPaint(ids: string[]): void { this.sceneTiles?.reorderOwners(ids); }

  /** Keep retained hit geometry and overlay lookup in the same transaction as paint. */
  updateTreePositions(updates: Map<string, { x: number; y: number; edge?: RenderEdge['points'] }>): void {
    for (const [id, next] of updates) {
      const node = this.nodesById.get(id); if (!node) continue;
      const keys = (n: RenderNode) => {
        const result: string[] = [];
        for (let x=Math.floor(n.x/SPATIAL_CELL_SIZE);x<=Math.floor((n.x+n.width)/SPATIAL_CELL_SIZE);x++)
          for(let y=Math.floor(n.y/SPATIAL_CELL_SIZE);y<=Math.floor((n.y+n.height)/SPATIAL_CELL_SIZE);y++) result.push(`${x}:${y}`);
        return result;
      };
      for(const key of keys(node)) {
        const bucket=this.nodeSpatialIndex.get(key)!;const index=bucket.indexOf(node);
        if(index>=0)bucket.splice(index,1);if(!bucket.length)this.nodeSpatialIndex.delete(key);
      }
      node.x=next.x;node.y=next.y;
      for(const key of keys(node)) {const bucket=this.nodeSpatialIndex.get(key)??[];bucket.push(node);this.nodeSpatialIndex.set(key,bucket);}
      const edge=this.parentEdgesByChild.get(id);if(edge&&next.edge)edge.points=next.edge;
    }
    this.overlayDirty=true;this.frame.invalidate();
  }

  setInteractionState(interaction: RenderInteractionState): void {
    const editingNodeChanged = (interaction.editingNodeId ?? null) !== (this.interaction.editingNodeId ?? null);
    this.interaction = {
      ...interaction,
      editingNodeId: interaction.editingNodeId ?? null,
      selectedGraphLinkId: interaction.selectedGraphLinkId ?? null,
      selectedNodeIds: [...interaction.selectedNodeIds],
      dragSourceNodeIds: [...(interaction.dragSourceNodeIds || [])],
      reorderLine: interaction.reorderLine ? { ...interaction.reorderLine } : null,
    };
    if (!this.active || !this.gl) return;
    if (editingNodeChanged) {
      this.sceneTiles?.setEditingNode(interaction.editingNodeId ?? null);
    }
    this.overlayDirty = true;
    this.frame.invalidate();
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.cssWidth = Math.max(1, rect.width);
    this.cssHeight = Math.max(1, rect.height);
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    const width = Math.max(1, Math.round(this.cssWidth * dpr));
    const height = Math.max(1, Math.round(this.cssHeight * dpr));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    this.gl?.viewport(0, 0, width, height);
    if (this.active) this.frame.invalidate();
  }

  hitTest(clientX: number, clientY: number): HitResult | null {
    if (!this.snapshot) return null;
    const rect = this.canvas.getBoundingClientRect();
    const worldPoint = screenToWorld({ x: clientX - rect.left, y: clientY - rect.top }, this.camera);
    const nodeId = hitTestNodes(this.nodeSpatialIndex.get(spatialCellKey(worldPoint.x, worldPoint.y)) || [], worldPoint);
    if (nodeId) return { kind: "node", nodeId };
    const tolerance = 8 / Math.max(0.1, this.camera.zoom);
    for (const edge of [...this.snapshot.graphLinks, ...this.snapshot.edges]) {
      for (let index = 1; index < edge.points.length; index += 1) {
        if (distanceToSegment(worldPoint, edge.points[index - 1]!, edge.points[index]!) <= Math.max(tolerance, edge.width * 0.5)) {
          return { kind: edge.kind, edgeId: edge.id };
        }
      }
    }
    return null;
  }

  getDebugState(): WebGLProjectionDebugState {
    return {
      active: this.active,
      revision: this.snapshot?.revision || "",
      nodeCount: this.snapshot?.nodes.length || 0,
      edgeCount: this.snapshot?.edges.length || 0,
      graphLinkCount: this.snapshot?.graphLinks.length || 0,
      camera: { ...this.camera },
      selectedNodeIds: [...this.interaction.selectedNodeIds],
      selectedGraphLinkId: this.interaction.selectedGraphLinkId,
      dragSourceNodeIds: [...(this.interaction.dragSourceNodeIds || [])],
      dropTargetNodeId: this.interaction.dropTargetNodeId || null,
      reorderLine: this.interaction.reorderLine ? { ...this.interaction.reorderLine } : null,
      drawCalls: this.drawCalls,
      geometryUploads: this.geometryUploads,
      cameraUpdates: this.cameraUpdates,
      tileCount: this.sceneTiles?.cacheSize || 0,
      textureUploads: this.sceneTiles?.textureUploads || 0,
      visibleTextCount: this.sceneTiles?.visibleTextCount || 0,
    };
  }

  destroy(): void {
    this.active = false;
    this.frame.clear();
    if (this.qualityTimer) clearTimeout(this.qualityTimer);
    this.sceneTiles?.clear();
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost, false);
    this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored, false);
    const gl = this.gl;
    if (gl) {
      if (this.overlayBuffer) gl.deleteBuffer(this.overlayBuffer);
      if (this.textBuffer) gl.deleteBuffer(this.textBuffer);
      if (this.colorProgram) gl.deleteProgram(this.colorProgram);
      if (this.textProgram) gl.deleteProgram(this.textProgram);
    }
    this.gl = null;
  }

  private uploadInteractionGeometry(): void {
    const gl = this.gl;
    const snapshot = this.snapshot;
    if (!gl || !snapshot || !this.overlayBuffer) return;
    const vertices: number[] = [];
    const theme = this.interaction.theme ?? THEMES.light;
    const selected = new Set(this.interaction.selectedNodeIds);
    const affected = new Set(selected);
    const dragged = new Set(this.interaction.dragSourceNodeIds);
    dragged.forEach(id => affected.add(id));
    if (this.interaction.dropTargetNodeId) affected.add(this.interaction.dropTargetNodeId);
    if (this.interaction.hoveredNodeId) affected.add(this.interaction.hoveredNodeId);
    affected.forEach((id) => {
      const node = this.nodesById.get(id);
      if (!node) return;
      if (node.id === this.interaction.editingNodeId) return;
      if (selected.has(node.id) && !snapshot.selectionInPaint) pushOutline(vertices, node, rgba(theme.accent, node.opacity ?? 1), node.id === this.interaction.primarySelectedNodeId ? 4 : 2);
      if (node.id === this.interaction.hoveredNodeId && !selected.has(node.id)) pushOutline(vertices, node, rgba(theme.line, 0.82 * (node.opacity ?? 1)), 2);
      if (dragged.has(node.id)) pushOutline(vertices, node, rgba(theme.muted, node.opacity ?? 1), 3);
      if (node.id === this.interaction.dropTargetNodeId) pushOutline(vertices, node, rgba(theme.target, node.opacity ?? 1), 4);
    });
    const line = this.interaction.reorderLine;
    if (line) pushRect(vertices, line.x1, line.y - 2, line.x2 - line.x1, 4, rgba(theme.target));
    gl.bindBuffer(gl.ARRAY_BUFFER, this.overlayBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.DYNAMIC_DRAW);
    this.overlayVertexCount = vertices.length / 6;
  }

  private bindCameraUniforms(program: WebGLProgram): void {
    const gl = this.gl!;
    gl.uniform3f(gl.getUniformLocation(program, "u_camera"), this.camera.x, this.camera.y, this.camera.zoom);
    gl.uniform2f(gl.getUniformLocation(program, "u_viewport"), this.cssWidth, this.cssHeight);
  }

  private drawColorBuffer(buffer: WebGLBuffer, count: number): void {
    const gl = this.gl;
    const program = this.colorProgram;
    if (!gl || !program || count === 0) return;
    gl.useProgram(program);
    this.bindCameraUniforms(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const stride = 6 * Float32Array.BYTES_PER_ELEMENT;
    const position = gl.getAttribLocation(program, "a_position");
    const color = gl.getAttribLocation(program, "a_color");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(color);
    gl.vertexAttribPointer(color, 4, gl.FLOAT, false, stride, 2 * Float32Array.BYTES_PER_ELEMENT);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    this.drawCalls += 1;
  }

  private draw(): void {
    const gl = this.gl;
    if (!gl || !this.active || gl.isContextLost()) return;
    const metricStartedAt = performance.now();
    try {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (this.snapshot?.paintScene && this.sceneTiles && this.textProgram && this.textBuffer) {
        const program = this.textProgram;
        gl.useProgram(program);
        this.bindCameraUniforms(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.textBuffer);
        const position = gl.getAttribLocation(program, "a_position");
        const uv = gl.getAttribLocation(program, "a_uv");
        gl.enableVertexAttribArray(position);
        gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 16, 0);
        gl.enableVertexAttribArray(uv);
        gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 16, 8);
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform1i(gl.getUniformLocation(program, "u_texture"), 0);
        // Canvas tiles are premultiplied; SRC_ALPHA would multiply alpha twice
        // and darken antialiased glyphs/curves.
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        const tileUniform = gl.getUniformLocation(program, "u_tile");
        const gutterUniform = gl.getUniformLocation(program, "u_gutter");
        const dpr = this.canvas.width / this.cssWidth;
        this.drawCalls += this.sceneTiles.draw(this.camera, this.cssWidth, this.cssHeight, dpr, (tile, g, clip) => {
          if (clip) {
            // A stand-in tile of another scale fills only the tile area it stands in for.
            const left = Math.floor((clip.x * this.camera.zoom + this.camera.x) * dpr);
            const top = Math.floor((clip.y * this.camera.zoom + this.camera.y) * dpr);
            const right = Math.ceil(((clip.x + clip.width) * this.camera.zoom + this.camera.x) * dpr);
            const bottom = Math.ceil(((clip.y + clip.height) * this.camera.zoom + this.camera.y) * dpr);
            gl.enable(gl.SCISSOR_TEST);
            gl.scissor(left, this.canvas.height - bottom, Math.max(0, right - left), Math.max(0, bottom - top));
          }
          gl.bindTexture(gl.TEXTURE_2D, tile.texture);
          gl.uniform4f(tileUniform, tile.x, tile.y, tile.size, tile.size);
          gl.uniform1f(gutterUniform, g);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
          if (clip) gl.disable(gl.SCISSOR_TEST);
        });
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        // Tiles left to later frames are rasterised there, a budget's worth per frame.
        if (this.sceneTiles.pending) this.frame.invalidate();
      }
      if (this.overlayBuffer) this.drawColorBuffer(this.overlayBuffer, this.overlayVertexCount);
    } finally {
      renderUpdateMetrics.record("draw", performance.now() - metricStartedAt);
    }
  }

  private onContextLost = (event: Event): void => {
    event.preventDefault();
    this.active = false;
    this.frame.clear();
    if (this.qualityTimer) clearTimeout(this.qualityTimer);
    this.options.onUnavailable("WebGL context was lost; switched to the canvas fallback.");
  };

  private onContextRestored = (): void => {
    try {
      this.initializeContext();
      this.active = true;
      this.resize();
      if (this.snapshot) {
        if (this.snapshot.paintScene) this.sceneTiles?.setScene(this.snapshot.paintScene);
        this.sceneTiles?.setEditingNode(this.interaction.editingNodeId ?? null);
        this.overlayDirty = true;
      }
      this.frame.invalidate();
      this.options.onRestored();
    } catch (error) {
      this.active = false;
      this.options.onUnavailable(error instanceof Error ? error.message : String(error));
    }
  };
}

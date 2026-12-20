import { PaintSlots } from "./paint_slots";
import {
  GUTTER, PaintIndex, TILE_PIXELS, cameraBounds, paintCommand, tileCoordinates, tileScaleFor,
  type PaintCommand, type PaintScene, type TileCamera,
} from "./webgl_scene_tiles";

/**
 * The same tile rasteriser as WebGL, composited with Canvas 2D.
 * Used when WebGL is unavailable and when the URL asks for renderer=svg.
 * No SVG scene is built.
 */
export class CanvasSceneTiles {
  private slots = new PaintSlots([]);
  private index = new PaintIndex([]);
  private paths: Array<Path2D | undefined> = [];
  private tiles = new Map<string, HTMLCanvasElement>();
  private scratch: HTMLCanvasElement;
  private scale = 0;
  private camera: TileCamera = { x: 0, y: 0, zoom: 1 };
  private editingNodeId: string | null = null;
  private cssWidth = 1;
  private cssHeight = 1;

  constructor(private canvas: HTMLCanvasElement) {
    this.scratch = document.createElement("canvas");
    this.scratch.width = this.scratch.height = TILE_PIXELS + GUTTER * 2;
  }

  setScene(scene: PaintScene): void {
    const commands = scene.commands.map((command) => command);
    this.slots = new PaintSlots(commands);
    this.index = new PaintIndex(this.slots.commands);
    this.paths = commands.map((command) => command.kind === "path" && command.path ? new Path2D(command.path) : undefined);
    this.tiles.clear();
    this.present();
  }

  setCamera(camera: TileCamera): void {
    const dpr = this.deviceScale();
    const next = tileScaleFor(camera.zoom * dpr);
    if (next !== this.scale) {
      this.scale = next;
      this.tiles.clear();
    }
    this.camera = { ...camera };
    this.present();
  }

  setEditingNode(id: string | null): void {
    if (id === this.editingNodeId) return;
    this.editingNodeId = id;
    this.tiles.clear();
    this.present();
  }

  invalidateImage(_imageKey: string): void {
    this.tiles.clear();
    this.present();
  }

  scene(): PaintScene {
    return this.slots.scene;
  }

  /** Replace one node's commands and drop only the tiles those commands touch. */
  updateNodes(updates: PaintScene, ids: Set<string>): void {
    const byId = new Map<string, PaintCommand[]>();
    for (const command of updates.commands) {
      const owner = command.ownerId || command.nodeId;
      if (!owner || !ids.has(owner)) continue;
      const bucket = byId.get(owner) || [];
      bucket.push(command);
      byId.set(owner, bucket);
    }
    const dirty: Array<{ x: number; y: number; width: number; height: number }> = [];
    for (const id of ids) {
      this.slots.replace(id, byId.get(id) || [], (slot, command) => {
        const old = this.slots.commands[slot];
        if (old) dirty.push(old.bounds);
        dirty.push(command.bounds);
        this.index.replace(slot, command);
        if (!old || old.kind !== command.kind || old.path !== command.path) {
          this.paths[slot] = command.kind === "path" && command.path ? new Path2D(command.path) : undefined;
        }
      }, (slot) => {
        const old = this.slots.commands[slot];
        if (old) dirty.push(old.bounds);
        this.index.remove(slot);
        delete this.paths[slot];
      });
    }
    this.dropTiles(dirty);
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.cssWidth = Math.max(1, rect.width);
    this.cssHeight = Math.max(1, rect.height);
    const dpr = this.deviceScale();
    const width = Math.max(1, Math.round(this.cssWidth * dpr));
    const height = Math.max(1, Math.round(this.cssHeight * dpr));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    const next = tileScaleFor(this.camera.zoom * dpr);
    if (next !== this.scale) {
      this.scale = next;
      this.tiles.clear();
    }
    this.present();
  }

  private deviceScale(): number {
    return Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  }

  private raster(bounds: { x: number; y: number; width: number; height: number }): HTMLCanvasElement {
    const gutter = GUTTER / this.scale;
    const indices = this.index.query({
      x: bounds.x - gutter, y: bounds.y - gutter, width: bounds.width + gutter * 2, height: bounds.height + gutter * 2,
    }).sort(this.slots.compare);
    const scratch = this.scratch.getContext("2d");
    if (!scratch) throw new Error("Canvas 2D is unavailable.");
    scratch.setTransform(1, 0, 0, 1, 0, 0);
    scratch.clearRect(0, 0, this.scratch.width, this.scratch.height);
    scratch.setTransform(this.scale, 0, 0, this.scale, GUTTER - bounds.x * this.scale, GUTTER - bounds.y * this.scale);
    for (const slot of indices) {
      const command: PaintCommand | undefined = this.slots.commands[slot];
      if (!command) continue;
      if (command.nodeId === this.editingNodeId && command.editorBody !== false) continue;
      paintCommand(scratch, command, this.paths[slot]);
    }
    const tile = document.createElement("canvas");
    tile.width = tile.height = TILE_PIXELS;
    const target = tile.getContext("2d");
    if (!target) throw new Error("Canvas 2D is unavailable.");
    target.drawImage(this.scratch, GUTTER, GUTTER, TILE_PIXELS, TILE_PIXELS, 0, 0, TILE_PIXELS, TILE_PIXELS);
    return tile;
  }

  private dropTiles(dirty: Array<{ x: number; y: number; width: number; height: number }>): void {
    if (!this.scale) this.scale = tileScaleFor(this.camera.zoom * this.deviceScale());
    const size = TILE_PIXELS / this.scale;
    const gutter = GUTTER / this.scale;
    for (const key of [...this.tiles.keys()]) {
      const parts = key.split(":");
      const x = Number(parts[1]) * size - gutter;
      const y = Number(parts[2]) * size - gutter;
      const box = { x, y, width: size + gutter * 2, height: size + gutter * 2 };
      const hit = dirty.some((item) => item.x < box.x + box.width && item.x + item.width > box.x && item.y < box.y + box.height && item.y + item.height > box.y);
      if (hit) this.tiles.delete(key);
    }
    this.present();
  }

  private present(): void {
    const context = this.canvas.getContext("2d");
    if (!context) return;
    if (!this.scale) this.scale = tileScaleFor(this.camera.zoom * this.deviceScale());
    const dpr = this.canvas.width / this.cssWidth;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    const size = TILE_PIXELS / this.scale;
    const needed = tileCoordinates(cameraBounds(this.camera, this.cssWidth, this.cssHeight), this.scale);
    for (const { x, y } of needed) {
      const key = `${this.scale}:${x}:${y}`;
      let tile = this.tiles.get(key);
      if (!tile) {
        tile = this.raster({ x: x * size, y: y * size, width: size, height: size });
        this.tiles.set(key, tile);
      }
      const dx = x * size * this.camera.zoom + this.camera.x;
      const dy = y * size * this.camera.zoom + this.camera.y;
      context.drawImage(tile, dx, dy, size * this.camera.zoom, size * this.camera.zoom);
    }
  }
}

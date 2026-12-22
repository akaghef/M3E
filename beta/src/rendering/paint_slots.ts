import type { PaintBounds, PaintCommand, PaintScene } from './webgl_scene_tiles';

/** Stable slots are spatial-index handles, not paint order. New primitives of an
 * existing owner are ordered after its last original slot without shifting any
 * other owner's slots. Whole-scene consumers materialize explicitly/lazily. */
export class PaintSlots {
  readonly commands: PaintCommand[];
  readonly owners = new Map<string, number[]>();
  private order = new Map<number, [number, number]>();
  private free: number[] = [];
  private ownerOrder = new Map<string, Array<[number, number]>>();
  private tail = 0;
  private dense: PaintCommand[] | undefined;
  /** Slots by the image keys they show, so an arriving picture does not search every command. */
  private images = new Map<string, Set<number>>();
  readonly scene: PaintScene;
  constructor(commands: PaintCommand[]) {
    this.commands = commands;
    commands.forEach((command, slot) => {
      this.order.set(slot, [slot, 0]);
      this.indexImages(slot, undefined, command);
      const owner = command.ownerId || command.nodeId;
      if (owner) {
        const slots = this.owners.get(owner) ?? [];
        slots.push(slot); this.owners.set(owner, slots);
        const order = this.ownerOrder.get(owner) ?? []; order.push([slot, 0]); this.ownerOrder.set(owner, order);
      }
    });
    this.tail = commands.length;
    const self = this;
    this.scene = {
      get commands() { return self.materialize(); },
      get slots() { return self.slotList(); },
    };
  }
  compare = (a: number, b: number): number => {
    const left = this.order.get(a)!, right = this.order.get(b)!;
    return left[0] - right[0] || left[1] - right[1];
  };
  set(slot: number, command: PaintCommand): void {
    this.indexImages(slot, this.commands[slot], command);
    this.commands[slot] = command; this.dense = undefined;
  }
  /** Where the picture of this key is painted, as the thumbnail or as the original. */
  boundsOfImage(imageKey: string): PaintBounds[] {
    return Array.from(this.images.get(imageKey) ?? [], slot => this.commands[slot]!.bounds);
  }
  private indexImages(slot: number, old: PaintCommand | undefined, next: PaintCommand | undefined): void {
    for (const key of [old?.imageKey, old?.fullKey]) if (key) {
      const slots = this.images.get(key);
      slots?.delete(slot);
      if (slots?.size === 0) this.images.delete(key);
    }
    for (const key of [next?.imageKey, next?.fullKey]) if (key) {
      const slots = this.images.get(key);
      if (slots) slots.add(slot); else this.images.set(key, new Set([slot]));
    }
  }
  reorder(owners: string[]): void {
    const slots=owners.flatMap(id=>this.owners.get(id)??[]);
    const ranks=[...slots].sort(this.compare).map(slot=>this.order.get(slot)!);
    slots.forEach((slot,index)=>this.order.set(slot,ranks[index]!));
    for (const id of owners) this.ownerOrder.set(id,(this.owners.get(id)??[]).map(slot=>this.order.get(slot)!));
    this.dense=undefined;
  }
  /** Callbacks update only changed spatial memberships and path caches. */
  replace(id: string, commands: PaintCommand[], write: (slot: number, command: PaintCommand) => void,
    remove: (slot: number) => void): void {
    const old = this.owners.get(id) ?? [];
    const saved = this.ownerOrder.get(id) ?? [];
    const anchor = saved.length ? saved[saved.length - 1]![0] : this.tail++;
    let ordinal = saved.length ? saved[saved.length - 1]![1] : 0;
    const next: number[] = [];
    commands.forEach((command, i) => {
      const slot = old[i] ?? this.free.pop() ?? this.commands.length;
      const rank = saved[i] ?? [anchor, ++ordinal] as [number, number];
      saved[i] = rank; this.order.set(slot, rank);
      next.push(slot); write(slot, command); this.set(slot, command);
    });
    for (let i = commands.length; i < old.length; i++) {
      const slot = old[i]!;
      remove(slot); this.indexImages(slot, this.commands[slot], undefined); delete this.commands[slot]; this.order.delete(slot); this.free.push(slot);
    }
    this.ownerOrder.set(id, saved);
    if (next.length) this.owners.set(id, next); else this.owners.delete(id);
    this.dense = undefined;
  }
  private slotList(): number[] {
    return [...this.order.keys()].sort(this.compare);
  }
  private materialize(): PaintCommand[] {
    return this.dense ??= this.slotList().map(slot => this.commands[slot]!);
  }
}

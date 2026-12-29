import { afterEach, describe, expect, it, vi } from "vitest";
import { PaintIndex, WebGLSceneTiles, cameraBounds, intersects, tileCoordinates, translatePaintScene, replaceNodePaint, sceneWorldBounds, type PaintCommand } from "../../src/browser/webgl_scene_tiles";

function label(index: number): PaintCommand {
  return {
    kind: "text", text: `日本語ラベル ${index}`, nodeId: `n${index}`,
    x: 20, y: index*80+30, bounds: {x:20,y:index*80,width:300,height:45},
    matrix: [1,0,0,1,0,0], font: 'normal 400 30px sans-serif',
    style: {fill:"#222",stroke:"none",width:0,opacity:1,fillOpacity:1,strokeOpacity:1,
      cap:"round",join:"round",dash:[],dashOffset:0,fillRule:"nonzero",strokeFirst:false},
  };
}
function harness() {
  const context: any = {};
  for (const method of ["save","restore","transform","setTransform","clearRect","setLineDash","fill","stroke","fillText","strokeText","fillRect"]) context[method] = vi.fn();
  context.measureText = () => ({width:100});
  vi.stubGlobal("document", {createElement: () => ({getContext: () => context})});
  vi.stubGlobal("Path2D", class { constructor(public path: string) {} });
  const gl: any = {};
  for (const method of ["deleteTexture","bindTexture","texParameteri","pixelStorei","texImage2D"]) gl[method] = vi.fn();
  gl.createTexture = () => ({});
  return {context,gl,tiles:new WebGLSceneTiles(gl)};
}
afterEach(() => vi.unstubAllGlobals());

describe("retained WebGL scene tiles", () => {
  it("snapshot replacement retains distant tiles, including insertions and removals", () => {
    const {tiles,gl}=harness();
    const a={...label(0),bounds:{x:40,y:100,width:100,height:80}};
    const b=label(10);
    tiles.setScene({commands:[a,b]});
    const draw=()=>tiles.draw({x:0,y:0,zoom:1},1000,1000,1,()=>{});
    draw();
    const count=tiles.cacheSize;
    tiles.setScene({commands:[{...a,text:"resized",bounds:{x:40,y:100,width:130,height:80}}, {...b}]});
    expect(tiles.cacheSize).toBe(count-1);
    draw();
    const uploads=gl.texImage2D.mock.calls.length;
    const inserted={...label(2),bounds:{x:50,y:200,width:50,height:50}};
    tiles.setScene({commands:[{...a,text:"resized",bounds:{x:40,y:100,width:130,height:80}},inserted,{...b}]});
    expect(tiles.cacheSize).toBe(count-1);
    draw(); expect(gl.texImage2D.mock.calls.length-uploads).toBe(1);
    tiles.setScene({commands:[b]}); expect(tiles.cacheSize).toBe(count-1);
  });
  it("invalidates overlaps when unchanged commands change stacking order",()=>{
    const {tiles}=harness(); const a=label(0),b={...label(1),bounds:a.bounds};
    tiles.setScene({commands:[a,b]}); tiles.draw({x:0,y:0,zoom:1},1000,1000,1,()=>{});
    const count=tiles.cacheSize;
    tiles.setScene({commands:[b,a]}); expect(tiles.cacheSize).toBeLessThan(count);
  });
  it("includes negative world geometry without rewriting its coordinates", () => {
    const box = {x:-900,y:-1200,width:300,height:200};
    expect(sceneWorldBounds(box,1600,900)).toEqual({minX:-932,minY:-1232,maxX:1600,maxY:900});
    const {tiles,context} = harness();
    const command = {...label(0),bounds:box,x:-900,y:-1170};
    tiles.setScene({commands:[command]});
    tiles.draw({x:950,y:1250,zoom:1},400,300,1,()=>{});
    expect(context.fillText).toHaveBeenCalledWith(command.text,-900,-1170);
    expect(command.bounds).toEqual(box);
  });
  it("retains unaffected paint and stacking order when changing selection", () => {
    const first = label(0), second = label(1), third = label(2);
    const selected = {...second,font:'normal 600 30px sans-serif'};
    const result = replaceNodePaint({commands:[first,second,third]},{commands:[selected]},new Set(['n1']));
    expect(result.commands).toEqual([first,selected,third]);
    expect(result.commands[0]).toBe(first);
    expect(result.commands[2]).toBe(third);
  });
  it("invalidates only tiles touched by old/new selection paint", () => {
    const {tiles,gl} = harness();
    const original = {...label(0),x:40,y:150,bounds:{x:40,y:100,width:100,height:80}};
    tiles.setScene({commands:[original,label(10)]});
    tiles.draw({x:0,y:0,zoom:1},1000,1000,1,()=>{});
    const count = tiles.cacheSize;
    const before = gl.texImage2D.mock.calls.length;
    tiles.updateNodePaint({commands:[{...original,font:'normal 600 30px sans-serif'}]},new Set(['n0']));
    expect(tiles.cacheSize).toBe(count-1);
    tiles.draw({x:0,y:0,zoom:1},1000,1000,1,()=>{});
    expect(gl.texImage2D.mock.calls.length-before).toBe(1);
  });
  it("uses camera inverse coordinates including overscan", () => {
    expect(cameraBounds({x:100,y:-200,zoom:0.5},800,600,100)).toEqual({x:-400,y:200,width:2000,height:1600});
    expect(tileCoordinates({x:-10,y:-10,width:20,height:20},1)).toEqual([{x:-1,y:-1},{x:0,y:-1},{x:-1,y:0},{x:0,y:0}]);
  });
  it("patches index memberships across cells and the large-path bucket in paint order", () => {
    const a = label(0), b = label(1);
    const index = new PaintIndex([a, b]);
    const viewport = {x:0,y:0,width:400,height:400};
    index.replace(0, {...a,bounds:{x:-5000,y:-5000,width:100,height:100}});
    expect(index.query(viewport)).toEqual([1]);
    expect(index.query({x:-5100,y:-5100,width:300,height:300})).toEqual([0]);
    index.replace(0, {...a,bounds:{x:-100000,y:0,width:200000,height:100}});
    expect(index.query(viewport)).toEqual([0,1]);
    index.replace(0, {...a,bounds:{x:5000,y:5000,width:100,height:100}});
    expect(index.query(viewport)).toEqual([1]);
  });
  it("patches stable paint slots without rebuilding the scene or touching distant tiles", () => {
    const {tiles,gl} = harness();
    const a = {...label(0),bounds:{x:40,y:100,width:100,height:80}}, b = label(10);
    tiles.setScene({commands:[a,b]});
    const rebuild = vi.spyOn(tiles,"setScene");
    tiles.draw({x:0,y:0,zoom:1},1000,1000,1,()=>{});
    const uploads = gl.texImage2D.mock.calls.length;
    const moved = {...a,bounds:{x:1040,y:100,width:100,height:80},matrix:[1,0,0,1,1000,0] as PaintCommand["matrix"]};
    const scene = tiles.updateCommands(new Map([[0,moved]]));
    expect(scene.commands).toEqual([moved,b]);
    expect(scene.commands[1]).toBe(b);
    expect(rebuild).not.toHaveBeenCalled();
    tiles.draw({x:0,y:0,zoom:1},1000,1000,1,()=>{});
    expect(gl.texImage2D.mock.calls.length-uploads).toBe(2);
    expect(tiles.updateNodePaint({commands:[a]},new Set(["n0"])).commands[1]).toBe(b);
    expect(rebuild).not.toHaveBeenCalled();
  });
  it("retains unrelated stacking slots when a node gains or loses paint commands", () => {
    const {tiles}=harness();
    const a=label(0),b=label(1);
    tiles.setScene({commands:[a,b]});
    const rebuild=vi.spyOn(tiles,"setScene");
    const badge={...a,text:"badge"};
    expect(tiles.updateNodePaint({commands:[a,badge]},new Set(["n0"])).commands).toEqual([a,badge,b]);
    expect(rebuild).not.toHaveBeenCalled();
    rebuild.mockClear();
    const selected={...a,text:"selected"};
    expect(tiles.updateNodePaint({commands:[selected,badge]},new Set(["n0"])).commands).toEqual([selected,badge,b]);
    expect(rebuild).not.toHaveBeenCalled();
  });
  it("retains paint order and crossing paths with both endpoints off screen", () => {
    const crossing = {...label(0),kind:"path" as const,path:"M -100000 20 C -1000 80 1000 80 100000 20",bounds:{x:-100000,y:20,width:200000,height:60}};
    const commands = [label(0),crossing,label(1)];
    expect(new PaintIndex(commands).query({x:0,y:0,width:100,height:200})).toEqual([0,1,2]);
    expect(intersects(crossing.bounds,{x:0,y:0,width:100,height:200})).toBe(true);
  });
  it("moves node paint and incident Disperse edge paint with drag hit geometry", () => {
    const edge: PaintCommand = {...label(0),kind:"path",nodeId:undefined,path:"M 0 0 L 100 200",sourceNodeId:"n0",targetNodeId:"n1"};
    const scene = {commands:[label(0),edge]};
    const moved = translatePaintScene(scene,new Set(["n0"]),{x:10,y:20});
    expect(moved.commands[0]!.matrix).toEqual([1,0,0,1,10,20]);
    expect(moved.commands[1]!.path).toBe("M 10 20 L 100 200");
    expect(scene.commands[1]!.path).toBe("M 0 0 L 100 200");
  });
  it("draws late Japanese labels below 18%, without a global atlas capacity limit", () => {
    const {tiles,context} = harness();
    tiles.setScene({commands:Array.from({length:2000},(_,i)=>label(i))});
    tiles.draw({x:0,y:-1999*80*0.15,zoom:0.15},800,600,2,()=>{});
    expect(context.fillText.mock.calls.some(([text]: string[])=>text==='日本語ラベル 1999')).toBe(true);
    expect(context.fillText.mock.calls.length).toBeLessThan(200);
    expect(tiles.visibleTextCount).toBeGreaterThan(0);
  });
  it("reuses cached pixels, refines on demand, and never hides labels at any zoom", () => {
    const {tiles,gl,context} = harness();
    tiles.setScene({commands:[label(0)]});
    const camera = {x:0,y:0,zoom:0.15};
    tiles.draw(camera,400,300,2,()=>{});
    const uploads = gl.texImage2D.mock.calls.length;
    tiles.draw(camera,400,300,2,()=>{});
    expect(gl.texImage2D.mock.calls.length).toBe(uploads);
    tiles.refine({x:0,y:0,zoom:0.5},2);
    tiles.draw({x:0,y:0,zoom:0.5},400,300,2,()=>{});
    expect(context.fillText).toHaveBeenCalledWith('日本語ラベル 0',20,30);
    expect(tiles.visibleTextCount).toBe(1);
  });
  it("after a scale change, spreads rasterising over frames and fills the gaps from the previous scale's tiles", () => {
    const {tiles,gl} = harness();
    tiles.setScene({commands:Array.from({length:40},(_,i)=>label(i))});
    const camera = {x:0,y:0,zoom:0.5};
    tiles.draw(camera,1600,1000,1,()=>{});
    expect(tiles.pending).toBe(false);
    // The clock jumps past the frame budget after the first tile of the new scale.
    let clock = 0;
    (tiles as any).now = () => (clock += 10);
    tiles.refine({x:0,y:0,zoom:1},1);
    const uploads = gl.texImage2D.mock.calls.length;
    const clipped: unknown[] = [];
    tiles.draw({x:0,y:0,zoom:1},1600,1000,1,(_tile,_g,clip)=>{ if (clip) clipped.push(clip); });
    expect(gl.texImage2D.mock.calls.length - uploads).toBe(1);
    expect(tiles.pending).toBe(true);
    expect(clipped.length).toBeGreaterThan(0);
    for (let frame = 0; frame < 40 && tiles.pending; frame++) tiles.draw({x:0,y:0,zoom:1},1600,1000,1,()=>{});
    expect(tiles.pending).toBe(false);
  });
  it("rasterises a tile in the same frame when no cached tile can stand in for it", () => {
    const {tiles,gl} = harness();
    let clock = 0;
    (tiles as any).now = () => (clock += 10);
    tiles.setScene({commands:Array.from({length:40},(_,i)=>label(i))});
    tiles.draw({x:0,y:0,zoom:1},1600,1000,1,()=>{});
    expect(tiles.pending).toBe(false);
    expect(gl.texImage2D.mock.calls.length).toBeGreaterThan(1);
  });
  it("a move that ends zoomed out rasterises at the end scale from its first frame", () => {
    const zoomOut = (hold: boolean) => {
      const {tiles,gl} = harness();
      tiles.setScene({commands:Array.from({length:40},(_,i)=>label(i))});
      tiles.draw({x:0,y:0,zoom:1},1600,1000,1,()=>{});
      const before = gl.texImage2D.mock.calls.length;
      if (hold) tiles.holdScaleFor({x:0,y:0,zoom:0.3},1);
      tiles.draw({x:0,y:0,zoom:0.6},1600,1000,1,()=>{});
      // An idle refinement that fires during the move does not change the held scale.
      tiles.refine({x:0,y:0,zoom:0.6},1);
      tiles.draw({x:0,y:0,zoom:0.3},1600,1000,1,()=>{});
      const during = gl.texImage2D.mock.calls.length - before;
      tiles.holdScaleFor(null,1);
      tiles.refine({x:0,y:0,zoom:0.3},1);
      tiles.draw({x:0,y:0,zoom:0.3},1600,1000,1,()=>{});
      return {during, after: gl.texImage2D.mock.calls.length - before - during};
    };
    const held = zoomOut(true);
    const free = zoomOut(false);
    expect(held.after).toBe(0);
    expect(free.after).toBeGreaterThan(0);
    expect(held.during).toBeLessThan((free.during + free.after) / 2);
  });
  it("a move that ends zoomed in keeps the current scale until it ends", () => {
    const {tiles,gl} = harness();
    tiles.setScene({commands:Array.from({length:40},(_,i)=>label(i))});
    tiles.draw({x:0,y:0,zoom:0.5},1600,1000,1,()=>{});
    const before = gl.texImage2D.mock.calls.length;
    tiles.holdScaleFor({x:0,y:0,zoom:1},1);
    tiles.draw({x:0,y:0,zoom:0.5},1600,1000,1,()=>{});
    expect(gl.texImage2D.mock.calls.length).toBe(before);
  });
  it("bounds the cache without discarding visible text when moving across a large map", () => {
    const {tiles} = harness();
    tiles.setScene({commands:Array.from({length:2000},(_,i)=>label(i))});
    for (let i=0;i<30;i++) tiles.draw({x:0,y:-i*1000,zoom:1},400,300,1,()=>{});
    expect(tiles.cacheSize).toBeLessThanOrEqual(64);
    expect(tiles.visibleTextCount).toBeGreaterThan(0);
  });
  it("suppresses only the edited node label, restoring it on commit/cancel", () => {
    const {tiles,context} = harness();
    tiles.setScene({commands:[label(0),label(1)]});
    tiles.setEditingNode('n0');
    tiles.draw({x:0,y:0,zoom:1},400,300,1,()=>{});
    expect(context.fillText.mock.calls.some(([text]:string[])=>text==='日本語ラベル 0')).toBe(false);
    tiles.setEditingNode(null);
    tiles.draw({x:0,y:0,zoom:1},400,300,1,()=>{});
    expect(context.fillText.mock.calls.some(([text]:string[])=>text==='日本語ラベル 0')).toBe(true);
  });
  it("hides the edited node body but retains associated edge labels", () => {
    const {tiles,context} = harness();
    const body: PaintCommand = {...label(0),kind:"path",path:"M 20 0 H 320 V 45 H 20 Z",editorBody:true};
    const edgeLabel = {...label(0),text:"edge label",editorBody:false};
    tiles.setScene({commands:[body,label(0),edgeLabel]});
    tiles.setEditingNode('n0');
    tiles.draw({x:0,y:0,zoom:1},400,300,1,()=>{});
    expect(context.fill).not.toHaveBeenCalled();
    expect(context.fillText.mock.calls.every(([text]:string[])=>text==='edge label')).toBe(true);
    expect(context.fillText).toHaveBeenCalled();
  });
});

it.each([50, 20000])("changing paint cardinality touches only owned commands in a %i-node scene", count => {
  const { tiles } = harness();
  const commands = Array.from({ length: count }, (_, i) => label(i));
  tiles.setScene({ commands });
  const rebuild = vi.spyOn(tiles, 'setScene');
  const replace = vi.spyOn(PaintIndex.prototype, 'replace');
  const added = { ...commands[1]!, text: 'scope badge' };
  for (let i = 0; i < 9; i++) {
    replace.mockClear();
    tiles.updateNodePaint({ commands: i % 2 ? [commands[1]!] : [commands[1]!, added] }, new Set(['n1']));
    expect(replace.mock.calls.length).toBeLessThanOrEqual(2);
    expect(rebuild).not.toHaveBeenCalled();
  }
  const scene = tiles.updateNodePaint({ commands: [commands[1]!] }, new Set(['n1']));
  expect(scene.commands).toEqual(commands);
  const bySlot = new Map<number, PaintCommand>();
  tiles.forEachPaint((command, slot) => bySlot.set(slot, command));
  expect(bySlot.size).toBe(count);
  vi.restoreAllMocks();
});

it.each([50, 20000])('viewport lookup does not read offscreen long-edge paint (%i edges)', count => {
  let reads = 0;
  const commands = Array.from({ length: count }, (_, i) => {
    const command = label(i);
    Object.defineProperty(command, 'bounds', { get() { reads++;
      return { x: 0, y: i * 200000, width: 200, height: 100000 };
    } });
    return command;
  });
  const index = new PaintIndex(commands);
  reads = 0;
  expect(index.query({ x: 20, y: 20, width: 100, height: 100 })).toEqual([0]);
  expect(reads).toBeLessThanOrEqual(1);
});

it('retains reordered owner ranks through later node and edge paint replacement',()=>{
  const {tiles}=harness(), a=label(0),b=label(1),c=label(2);
  const edge={...label(3),ownerId:'edge:a:b',nodeId:'n1'};
  tiles.setScene({commands:[edge,a,b,c]});
  tiles.reorderOwners(['n1','n0']);
  const selected={...b,text:'selected'},badge={...b,text:'scope'};
  let scene=tiles.updateNodePaint({commands:[selected,badge]},new Set(['n1']));
  expect(scene.commands).toEqual([edge,selected,badge,a,c]);
  const nextEdge={...edge,text:'edge label'};
  scene=tiles.updateNodePaint({commands:[nextEdge]},new Set(['edge:a:b']));
  expect(scene.commands).toEqual([nextEdge,selected,badge,a,c]);
  tiles.reorderOwners(['n0','n1']);
  scene=tiles.updateNodePaint({commands:[b]},new Set(['n1']));
  expect(scene.commands).toEqual([nextEdge,a,b,c]);
});

it("replaces edge-owned marks before tiles exist, retaining unrelated node paint", () => {
  const node = label(0);
  const shaft = { ...label(1), nodeId: undefined, ownerId: "edge:e", text: "shaft" };
  const mark = { ...shaft, text: "mark", detailsIndicator: true };
  expect(replaceNodePaint({ commands: [shaft, mark, node] }, { commands: [shaft] }, new Set(["edge:e"])).commands).toEqual([shaft, node]);
  expect(replaceNodePaint({ commands: [shaft, node] }, { commands: [shaft, mark] }, new Set(["edge:e"])).commands).toEqual([shaft, mark, node]);
});

import { expect, test } from 'vitest';
import { dispersePositionFrame } from '../../src/browser/disperse_frame';
import type { RenderSnapshot } from '../../src/rendering/webgl_projection';
import type { ForceSnapshot } from '../../src/shared/force_seam_interface';
import type { PaintStyle } from '../../src/rendering/webgl_scene_tiles';
const style: PaintStyle={fill:'#123456',stroke:'#abcdef',width:2,dash:[],opacity:1,fillOpacity:1,strokeOpacity:1,cap:'round',join:'round',dashOffset:0,fillRule:'nonzero',strokeFirst:false};
function input(){
 const scene: RenderSnapshot={revision:'original',nodes:[{id:'a',x:0,y:-10,width:20,height:20,label:'Alpha',labelLines:['Alpha'],fontSize:13,textColor:'#123456',shape:'circle',fill:'#123456',stroke:'#abcdef'}],edges:[],graphLinks:[],groups:[{id:'a',memberIds:['a'],x:-20,y:-20,width:80,height:60}],bounds:{minX:-20,minY:-20,maxX:60,maxY:40},paintScene:{commands:[
  {kind:'text',nodeId:'a',text:'Alpha',x:27,y:0,font:'450 13px system-ui',fontSize:13,bounds:{x:27,y:-8,width:50,height:16},matrix:[1,0,0,1,0,0],style},
  {kind:'path',groupId:'a',path:'M-20 -20H60V40H-20Z',bounds:{x:-20,y:-20,width:80,height:60},matrix:[1,0,0,1,0,0],style},
 ]}};
 const layout={pos:{a:{x:0,y:0,w:20,h:20,depth:1}},order:['a'],totalWidth:100,totalHeight:100};
 const force: ForceSnapshot={nodes:[{id:'a',label:'Alpha',x:60,y:40,w:100,h:20,collapsed:false,hiddenCount:0}],groups:[{id:'a',label:'Alpha',members:['a'],x:0,y:10,w:140,h:60}],links:[],mode:'Disperse',parameters:{repulsion:2600,length:110,spring:.012,gravity:.012},status:'running',steps:3,remaining:237,maxMove:10,violations:0};
 return{scene,layout,force};
}
test('position frames preserve canonical font/color/path paint and update group geometry without DOM',()=>{
 const {scene,layout,force}=input(), before=structuredClone(scene), result=dispersePositionFrame(scene,layout,force)!;
 expect(result.scene.nodes[0]).toMatchObject({x:10,y:30,shape:'circle'});
 expect(result.scene.paintScene!.commands[0]).toMatchObject({text:'Alpha',font:'450 13px system-ui',matrix:[1,0,0,1,10,40],style});
 expect(result.scene.groups[0]).toMatchObject({x:0,y:10,width:140,height:60});
 expect(result.layout.pos.a).toMatchObject({x:10,y:40,w:20,h:20}); expect(scene).toEqual(before);
 const again=dispersePositionFrame(result.scene,result.layout,force)!;
 expect(again.scene.paintScene!.commands[0].matrix).toEqual([1,0,0,1,10,40]);
});
test('GraphLinks retain their canonical route rather than approximate curves during a force frame',()=>{
 const {scene,layout,force}=input();scene.graphLinks=[{id:'relation',sourceNodeId:'a',targetNodeId:'a',points:[{x:0,y:0},{x:20,y:0}],color:'#123456',width:2,kind:'graph-link'}];
 expect(dispersePositionFrame(scene,layout,force)).toBeNull();
});
test('mismatched topology returns to the canonical full render',()=>{
 const {scene,layout,force}=input();force.nodes=[];expect(dispersePositionFrame(scene,layout,force)).toBeNull();
});
test('moving guides still terminate on the current circle boundaries',()=>{
 const {scene,layout,force}=input();
 scene.nodes.push({...scene.nodes[0],id:'b',x:150,y:-10});
 layout.pos.b={...layout.pos.a,x:150};layout.order.push('b');
 force.nodes.push({...force.nodes[0],id:'b',x:210,y:140});
 scene.edges=[{id:'guide',sourceNodeId:'a',targetNodeId:'b',kind:'edge',color:'#123456',width:1,points:[{x:20,y:0},{x:150,y:0}]}];
 scene.paintScene!.commands.push({kind:'path',sourceNodeId:'a',targetNodeId:'b',path:'M20 0L150 0',matrix:[1,0,0,1,0,0],bounds:{x:20,y:0,width:130,height:1},style});
 const result=dispersePositionFrame(scene,layout,force)!;
 const [a,b]=result.scene.edges[0].points;
 expect(Math.hypot(a.x-28,a.y-40)).toBeCloseTo(18);
 expect(Math.hypot(b.x-178,b.y-140)).toBeCloseTo(18);
 expect(result.scene.paintScene!.commands.at(-1)!.path).toBe(`M${a.x} ${a.y}L${b.x} ${b.y}`);
});

test('Disperse updates a labelled GraphLink in stable slots, including its end marker and hit path', () => {
  const { scene, layout, force } = input();
  scene.nodes.push({ ...scene.nodes[0], id: 'b', x: 150 });
  layout.pos.b = { ...layout.pos.a, x: 150 };
  force.nodes.push({ ...force.nodes[0], id: 'b', x: 30, y: 180 });
  scene.graphLinks.push({ id: 'link', sourceNodeId: 'a', targetNodeId: 'b', kind: 'graph-link',
    color: '#123456', width: 2, points: [{ x: 36, y: 0 }, { x: 150, y: 0 }] });
  const common = { scatterLinkId: 'link', style, matrix: [1, 0, 0, 1, 0, 0] as [number,number,number,number,number,number], bounds: { x: 0, y: 0, width: 12, height: 12 } };
  scene.paintScene!.commands.push(
    { ...common, kind: 'path', path: 'M36 0L150 0', sourceNodeId: 'a', targetNodeId: 'b' },
    { ...common, kind: 'text', text: '関係', x: 93, y: -10 },
    { ...common, kind: 'path', path: 'M0 1L10 6L0 11Z', nodeId: 'b', marker: { end: 'end', refX: 10, refY: 6,
      localBounds: common.bounds, scale: 1, pad: 3, orient: 'auto' } }
  );
  const mark = { ...common, kind: 'path' as const, path: 'M60 0L61 0', detailsIndicator: true as const, indicatorFraction: .2 };
  scene.paintScene!.commands.unshift(mark);
  const frame = dispersePositionFrame(scene, layout, force)!;
  const [start, end] = frame.scene.graphLinks[0].points;
  const movedMark = frame.scene.paintScene!.commands[0]!;
  expect(movedMark.matrix[4]).toBeCloseTo((start.x - 36) * .8 + (end.x - 150) * .2);
  expect(movedMark.matrix[5]).toBeCloseTo(start.y * .8 + end.y * .2);
  const [shaft, label, marker] = frame.scene.paintScene.commands.slice(-3);
  expect(shaft.path).toBe(`M${start.x} ${start.y}L${end.x} ${end.y}`);
  expect(label.x! + label.matrix[4]).toBeCloseTo((start.x + end.x) / 2);
  expect(label.y! + label.matrix[5]).toBeCloseTo((start.y + end.y) / 2 - 10);
  const [a,b,c,d,x,y] = marker.matrix;
  expect(10*a + 6*c + x).toBeCloseTo(end.x);
  expect(10*b + 6*d + y).toBeCloseTo(end.y);
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  expect(a).toBeCloseTo((end.x - start.x) / length);
  expect(b).toBeCloseTo((end.y - start.y) / length);
  const repeat = dispersePositionFrame(frame.scene, frame.layout, force)!;
  expect(repeat.updates.size).toBe(0);
});

test('fast-frame updates use paint slot handles, not dense command indexes', () => {
  const { scene, layout, force } = input();
  scene.paintScene!.slots = [4, 9];
  const frame = dispersePositionFrame(scene, layout, force)!;
  expect([...frame.updates.keys()]).toEqual([4, 9]);
  expect(frame.scene.paintScene?.slots).toEqual([4, 9]);
});

test('a declared connection circle is the edge end, and it moves with the node', () => {
  const { scene, layout, force } = input();
  layout.pos.a = { ...layout.pos.a, connection: { cx: 24, cy: 0, r: 24 } };
  scene.nodes.push({ ...scene.nodes[0]!, id: 'b', x: 150, y: -10 });
  layout.pos.b = { x: 150, y: 0, w: 20, h: 20, depth: 1, connection: { cx: 174, cy: 0, r: 24 } };
  layout.order.push('b');
  force.nodes.push({ ...force.nodes[0]!, id: 'b', x: 210, y: 140 });
  scene.edges = [{ id: 'guide', sourceNodeId: 'a', targetNodeId: 'b', kind: 'edge', color: '#123456', width: 1, points: [{ x: 48, y: 0 }, { x: 150, y: 0 }] }];
  scene.paintScene!.commands.push({ kind: 'path', sourceNodeId: 'a', targetNodeId: 'b', path: 'M48 0L150 0', matrix: [1, 0, 0, 1, 0, 0], bounds: { x: 48, y: 0, width: 102, height: 1 }, style });
  const frame = dispersePositionFrame(scene, layout, force)!;
  const [start, end] = frame.scene.edges[0]!.points;
  expect(Math.hypot(start.x - 34, start.y - 40)).toBeCloseTo(24);
  expect(frame.layout.pos.a?.connection).toMatchObject({ cx: 34, cy: 40, r: 24 });
  expect(Math.hypot(end.x - (frame.layout.pos.b!.connection!.cx), end.y - frame.layout.pos.b!.connection!.cy)).toBeCloseTo(24);
});

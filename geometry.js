// IDs, rather than editable labels, define every relationship.
export const outerIds = ['a', 'd', 'b', 'e', 'c', 'f'];
const families = {a:'primal', b:'primal', c:'primal', d:'derived', e:'derived', f:'derived', g:'synthesis'};
export const nodes = Object.entries(families).flatMap(([id, family]) => [
  {id, family, layer:'visible', pairId:`${id}Prime`},
  {id:`${id}Prime`, family, layer:'hidden', pairId:id}
]);
// Synthesis IDs remain in the saved data for compatibility, but have no role
// in the current two-stage visualization.
export const activeNodes=nodes.filter(node=>node.family!=='synthesis');
// Stable identity colors: primed counterparts are 180 degrees apart on the
// hue wheel, with equal saturation/lightness for visibility on black.
const baseVertexHues={a:220,b:50,c:355,d:120,e:25,f:280};
export const vertexHues=Object.fromEntries(Object.entries(baseVertexHues).flatMap(([id,hue])=>[[id,hue],[`${id}Prime`,(hue+180)%360]]));
export const vertexColors=Object.fromEntries(Object.entries(vertexHues).map(([id,hue])=>[id,`hsl(${hue}, 72%, 68%)`]));
export const sums = {d:['a','b'], e:['b','c'], f:['c','a'], g:['a','b','c'], dPrime:['aPrime','bPrime'], ePrime:['bPrime','cPrime'], fPrime:['cPrime','aPrime'], gPrime:['aPrime','bPrime','cPrime']};
// Exact circle coordinates from 6f_2.5d.svg (the source is not quite regular).
const flat = {a:[350,140], d:[500,225], b:[500,365], e:[350,450], c:[200,365], f:[200,225]};
const hidden = {a:[350,70], d:[500,155], b:[500,295], e:[350,415], c:[200,295], f:[200,155]};
const convert = ([x,y], z=0) => [(x-350)/100, (260-y)/100, z];
export const flatPositions = Object.fromEntries(outerIds.flatMap(id => [[id,convert(flat[id])],[`${id}Prime`,convert(flat[id])]]));
export const hiddenPositions = Object.fromEntries(outerIds.flatMap(id => [[id,convert(flat[id])],[`${id}Prime`,convert(hidden[id],0.7)]]));
const phi = (1+Math.sqrt(5))/2;
// Use all twelve standard regular-icosahedron corners exactly once. The home
// silhouette is clockwise a,d,b,e,c,f, matching the flat ring. aPrime sits
// behind a, ePrime behind e. The remaining primes form two interior projected
// positions: bPrime (front)/dPrime (back) on the right, and cPrime (front)/
// fPrime (back) on the left. Pair IDs are logical counterparts, not antipodes;
// this intentionally supersedes the original spec's antipodal assignment.
export const solidPositions = {
  a:[0,1,phi], d:[-1,phi,0], b:[0,1,-phi],
  e:[phi,0,-1], c:[1,-phi,0], f:[0,-1,phi],
  aPrime:[-phi,0,1], ePrime:[0,-1,-phi],
  bPrime:[1,phi,0], dPrime:[-phi,0,-1],
  cPrime:[phi,0,1], fPrime:[-1,-phi,0]
};
// Projected a defines screen up; this viewing direction puts aPrime behind a
// and ePrime behind e while preserving the six unprimed silhouette identities.
const homeAxis=solidPositions.a.map((v,i)=>v-solidPositions.aPrime[i]);
export const solidHomeDirection=homeAxis.map(v=>v/Math.hypot(...homeAxis));
// Retained, unrendered synthesis data: both points have the same home shadow.
solidPositions.g = solidHomeDirection.map(v=>v*0.09);
solidPositions.gPrime = solidHomeDirection.map(v=>-v*0.09);
for (const positions of [flatPositions,hiddenPositions]) { positions.g=[0,0,0]; positions.gPrime=[0,0,0]; }
const ring = [['a','d'],['d','b'],['b','e'],['e','c'],['c','f'],['f','a']];
const triangles = [['a','b'],['b','c'],['c','a'],['d','e'],['e','f'],['f','d']];
const edge = (group, [from,to]) => ({id:`${group}:${from}:${to}`, group, from, to});
export const edges = [
  ...ring.map(p=>edge('hexRing',p)), ...triangles.map(p=>edge('triangles',p)),
  ...ring.map(p=>edge('hexRingHidden',p.map(id=>`${id}Prime`))),
  ...triangles.map(p=>edge('trianglesHidden',p.map(id=>`${id}Prime`))),
  ...Object.keys(families).map(id=>edge('dualityAxes',[id,`${id}Prime`])),
  ...['a','b','c'].flatMap(id=>[edge('synthesis',['g',id]),edge('synthesis',['gPrime',`${id}Prime`])])
];
const key = (a,b)=>[a,b].sort().join(':');
const familiar = new Set(edges.filter(e=>/hexRing|triangles/.test(e.group)).map(e=>key(e.from,e.to)));
export const icosahedronEdges = [];
const vertices = Object.keys(solidPositions).filter(id=>!id.startsWith('g'));
// Regular icosahedron nearest-neighbor distance is exactly 2. Iterate unique
// unordered pairs deterministically; this enumerates 30 edges, degree 5 each.
for(let i=0;i<vertices.length;i++) for(let j=i+1;j<vertices.length;j++) {
  const a=vertices[i], b=vertices[j];
  if(Math.abs(Math.hypot(...solidPositions[a].map((v,k)=>v-solidPositions[b][k]))-2)<1e-8) {
    icosahedronEdges.push([a,b]);
    if(!familiar.has(key(a,b))) edges.push(edge('icosahedronExtra',[a,b]));
  }
}

// Fields (1.1.0): every icosahedron corner is an ordering of (0, ±1, ±φ), so
// each x/y/z axis is read as a field. A vertex is steeped in the field where
// it has φ (dominant), feels the field where it has 1 (felt), and cannot sense
// the field where it has 0 (blind). Each field leads exactly four vertices,
// the corners of one golden rectangle.
export const fieldIds=['fieldX','fieldY','fieldZ'];
export const fieldColors={fieldX:'hsl(185, 70%, 58%)',fieldY:'hsl(42, 85%, 60%)',fieldZ:'hsl(320, 70%, 68%)'};
export const fieldProfiles=Object.fromEntries(activeNodes.map(({id})=>{
  const magnitudes=solidPositions[id].map(Math.abs);
  const field=value=>fieldIds[magnitudes.findIndex(m=>Math.abs(m-value)<1e-9)];
  return [id,{dominant:field(phi),felt:field(1),blind:field(0),mix:Object.fromEntries(fieldIds.map((f,i)=>[f,magnitudes[i]/(1+phi)]))}];
}));
// The felt field always follows the same cycle, so it is a property of the field itself.
export const feltFieldOf=Object.fromEntries(fieldIds.map(f=>[f,Object.values(fieldProfiles).find(p=>p.dominant===f).felt]));
export const fieldMembers=Object.fromEntries(fieldIds.map(f=>[f,activeNodes.map(n=>n.id).filter(id=>fieldProfiles[id].dominant===f)]));
// Branches are the five icosahedron edges at each vertex, grouped by the
// dominant field of the vertex they reach: 1 kin, 2 felt, 2 blind.
const neighborsOf=id=>icosahedronEdges.filter(e=>e.includes(id)).map(e=>e[0]===id?e[1]:e[0]);
export const fieldBranches=Object.fromEntries(activeNodes.map(({id})=>{
  const profile=fieldProfiles[id],reach=field=>neighborsOf(id).filter(other=>fieldProfiles[other].dominant===field);
  return [id,{kin:reach(profile.dominant),felt:reach(profile.felt),blind:reach(profile.blind)}];
}));
export const masteryTiers=['aligned','adept','master'];
export const tierBranchKinds={aligned:['kin'],adept:['kin','felt'],master:['kin','felt','blind']};
// The opposite corner is three branches away and always shares the dominant
// field. Of its ten shortest routes, exactly four cross both other fields,
// one leaving along each felt or blind branch.
export const fieldOpposites=Object.fromEntries(activeNodes.map(({id})=>[id,activeNodes.find(n=>solidPositions[n.id].every((v,k)=>Math.abs(v+solidPositions[id][k])<1e-9)).id]));
export const oppositeRoutes=Object.fromEntries(activeNodes.map(({id})=>{
  const target=fieldOpposites[id],own=fieldProfiles[id].dominant,routes=[];
  for(const step of neighborsOf(id))for(const next of neighborsOf(step)){
    const crossing=new Set([fieldProfiles[step].dominant,fieldProfiles[next].dominant]);
    if(next!==id&&neighborsOf(next).includes(target)&&crossing.size===2&&!crossing.has(own))routes.push([id,step,next,target]);
  }
  return [id,routes];
}));

// Pick a near alignment in the viewing plane, without changing any vertices.
// Both signs of the pair direction represent the same orthographic overlap.
export function findVisualSnap(viewDirection, pixelsPerUnit, capturePixels=18, maxAngle=Math.PI/36) {
  const length=Math.hypot(...viewDirection);
  if(!length || !Number.isFinite(pixelsPerUnit) || pixelsPerUnit<=0)return null;
  const view=viewDirection.map(v=>v/length), ids=activeNodes.map(n=>n.id);
  let best=null;
  for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
    const from=ids[i],to=ids[j];
    const delta=solidPositions[from].map((v,k)=>v-solidPositions[to][k]);
    const distance=Math.hypot(...delta);if(distance<1e-8)continue;
    let direction=delta.map(v=>v/distance);
    let dot=direction.reduce((sum,v,k)=>sum+v*view[k],0);
    if(dot<0){direction=direction.map(v=>-v);dot=-dot;}
    const angle=Math.acos(Math.min(1,dot));
    const gap=distance*Math.sin(angle)*pixelsPerUnit;
    if(angle<=maxAngle && gap<=capturePixels && (!best || angle<best.angle))best={from,to,direction,angle,gap};
  }
  return best;
}

// Entry preserves both flat ring/triangle layers. Orbiting reveals the rest
// of the physical wireframe; duality axes and synthesis remain absent.
const solidEdgeKeys=new Set(icosahedronEdges.map(([a,b])=>key(a,b)));
export const stage3Edges=edges.filter(e=>solidEdgeKeys.has(key(e.from,e.to))||/^(hexRing|triangles)(Hidden)?$/.test(e.group));

// Fourth-dimension treatment: flatPositions already gives every primed id the
// same x/y/z as its unprimed counterpart (stage 1's undifferentiated flat
// hexagon). That's exactly what a w axis needs - reuse it as-is and let w
// alone carry visible/hidden apart. icosahedronExtra is a 3D-icosahedron-only
// artifact and has no meaning on this duoprism-like figure.
export const vertexW=Object.fromEntries(nodes.map(n=>[n.id,n.layer==='hidden'?-1:1]));
export const tesseractEdges=edges.filter(e=>e.group!=='icosahedronExtra');

// Multiverse (4/8): Shadow(f), Aether(d), Physic(c), Quantum(b) and their
// primes form a cube via two dual inscribed tetrahedra. Outer tetrahedron
// corners have xyz product +1; inner (prime) corners have xyz product -1.
// a and e (Flux, Trimbium) are Greater-only — no Multiverse positions exist.
const multiverseIds=['b','c','d','f'];
export const multiverseNodes=activeNodes.filter(n=>multiverseIds.includes(n.id.replace('Prime','')));
export const greaterOnlyNodes=activeNodes.filter(n=>['a','e'].includes(n.id.replace('Prime','')));
export const cubePositions={
  b:[ 1, 1, 1], c:[ 1,-1,-1], d:[-1, 1,-1], f:[-1,-1, 1],
  bPrime:[-1,-1,-1], cPrime:[-1, 1, 1], dPrime:[ 1,-1, 1], fPrime:[ 1, 1,-1]
};
// Home view looks along the body diagonal toward b=(1,1,1).
const cubeAxis=cubePositions.b;
export const cubeHomeDirection=cubeAxis.map(v=>v/Math.hypot(...cubeAxis));
// Square layout for Multiverse 2D: d/b on the right, f/c on the left,
// matching the left/right split of the flat hexagon. Primes are coincident
// with their unprimed counterparts (same convention as flatPositions).
export const squarePositions={
  d:[1,1,0], b:[1,-1,0], c:[-1,-1,0], f:[-1,1,0],
  dPrime:[1,1,0], bPrime:[1,-1,0], cPrime:[-1,-1,0], fPrime:[-1,1,0]
};
// Square perimeter clockwise from upper-right: d→b→c→f→d.
export const squareEdges=[['d','b'],['b','c'],['c','f'],['f','d']];
// Cube edges: each outer vertex connects to every prime except its own.
// All 12 edges cross between the two tetrahedra; no same-tetrahedron edges exist.
export const cubeEdges=multiverseIds.flatMap(id=>
  multiverseIds.filter(other=>other!==id).map(other=>[id,`${other}Prime`])
);
// w-values for the unified 4D foundation. Greater nodes use ±1/φ, placing the
// icosahedron layers at the golden-ratio separation from the 600-cell structure.
// Multiverse nodes use ±1, matching the 24-cell integer layer separation.
export const greaterVertexW=Object.fromEntries(
  nodes.map(n=>[n.id,n.layer==='hidden'?-1/phi:1/phi])
);
export const multiverseVertexW=Object.fromEntries(
  multiverseNodes.map(n=>[n.id,n.layer==='hidden'?-1:1])
);

// Depth is measured toward the camera. Occlusion is shared by the 3D labels,
// meshes, and shadow dots, so rear identities never show through a front node.
export function getOccludedVertexIds(points,radius=0.095){
  const occluded=new Set(),front=[];
  for(const point of [...points].sort((a,b)=>b.depth-a.depth)){
    if(front.some(p=>p.depth>point.depth+1e-6&&Math.hypot(p.x-point.x,p.y-point.y)<=radius))occluded.add(point.id);
    else if((point.alpha??1)>=0.999)front.push(point);
  }
  return occluded;
}

// Monotone-chain silhouette in projection coordinates. Near-coincident points
// share a representative; almost-collinear corners are removed using a
// perpendicular-distance tolerance, independent of canvas size.
export function analyzeShadow(points,tolerance=0.025){
  const sorted=points.map(p=>({...p})).sort((a,b)=>a.x-b.x||a.y-b.y);
  const unique=[];
  for(const point of sorted)if(!unique.some(p=>Math.hypot(point.x-p.x,point.y-p.y)<=tolerance))unique.push(point);
  const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const half=list=>{const hull=[];for(const p of list){while(hull.length>=2){const a=hull[hull.length-2],b=hull[hull.length-1];if(cross(a,b,p)>tolerance*Math.hypot(p.x-a.x,p.y-a.y))break;hull.pop();}hull.push(p);}return hull;};
  let hull=unique;
  if(unique.length>2){const lower=half(unique),upper=half([...unique].reverse());hull=[...lower.slice(0,-1),...upper.slice(0,-1)];}
  let regularHexagon=false;
  if(hull.length===6){
    const center={x:hull.reduce((s,p)=>s+p.x,0)/6,y:hull.reduce((s,p)=>s+p.y,0)/6};
    const radii=hull.map(p=>Math.hypot(p.x-center.x,p.y-center.y));
    const sides=hull.map((p,i)=>Math.hypot(p.x-hull[(i+1)%6].x,p.y-hull[(i+1)%6].y));
    const even=values=>{const average=values.reduce((a,b)=>a+b,0)/values.length;return average>1e-8&&values.every(v=>Math.abs(v-average)/average<=0.08);};
    regularHexagon=even(radii)&&even(sides);
  }
  return {hull,corners:hull.length,kind:regularHexagon?'hexagon':hull.length===10?'ten':'other'};
}

// The shadow's triangles describe its current silhouette, rather than fixed
// 3D relationships. Start at the uppermost corner; tied heights choose left.
// y is measured upward in the viewing plane, before canvas coordinates invert it.
export function getShadowDiagram(points,tolerance=0.025){
  const shape=analyzeShadow(points,tolerance);
  if(!shape.hull.length)return {...shape,ring:[],triangles:[]};
  const top=Math.max(...shape.hull.map(p=>p.y));
  const anchor=shape.hull.filter(p=>top-p.y<=tolerance).sort((a,b)=>a.x-b.x)[0];
  const at=shape.hull.indexOf(anchor),ring=[...shape.hull.slice(at),...shape.hull.slice(0,at)];
  const triangles=ring.length===6?[[ring[0],ring[2],ring[4]],[ring[1],ring[3],ring[5]]]:[];
  return {...shape,ring,triangles};
}

// Color feedback describes actual alignment, not just a hexagonal-looking
// hull. A regular icosahedron's aligned six-corner view has four overlapping
// front/back pairs (eight projected positions). Use all vertices, including
// occluded rear points, and a sub-pixel tolerance independent of snap capture.
export function getShadowAlignment(points,corners,tolerance=0.01){
  let alignedPairs=0;
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){
    const a=points[i],b=points[j];
    if(Math.abs(a.depth-b.depth)>1e-6&&Math.hypot(a.x-b.x,a.y-b.y)<=tolerance)alignedPairs++;
  }
  return {alignedPairs,kind:corners===6&&alignedPairs>=4?'hexagon':corners===10?'ten':'other'};
}

// Constituent forces (1.2.0): the next level down. A point with known forces
// is a small figure whose forces are bound so tightly it reads as one point;
// they can now be pulled apart. Each known count echoes a figure above it:
// Trimbium's 6 a hexagon (the Greater ring), Shadow's 4 a tetrahedron (half
// the Multiverse cube), Aether's 2 a bound pair (a duality axis). Primes share
// their partner's structure. Points not listed stay single: forces unknown.
// Inner relationships between forces are undecided; the edges here only
// outline each form.
const tetra=[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]].map(p=>p.map(v=>v/Math.sqrt(3)));
export const forceShapes={
  pair:{offsets:[[-1,0,0],[1,0,0]],edges:[[0,1]]},
  tetrahedron:{offsets:tetra,edges:[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]]},
  // Clockwise from the top, like the a–d–b–e–c–f ring.
  hexagon:{offsets:[0,1,2,3,4,5].map(i=>[Math.sin(i*Math.PI/3),Math.cos(i*Math.PI/3),0]),edges:[0,1,2,3,4,5].map(i=>[i,(i+1)%6])}
};
const knownForces={e:'hexagon',f:'tetrahedron',d:'pair'};
export const constituents=Object.fromEntries(Object.entries(knownForces).flatMap(([id,shape])=>[id,`${id}Prime`].map(parent=>
  [parent,{shape,ids:forceShapes[shape].offsets.map((_,i)=>`${parent}${i+1}`)}])));
export const forceIds=Object.values(constituents).flatMap(c=>c.ids);
export const forceParentOf=Object.fromEntries(Object.entries(constituents).flatMap(([parent,c])=>c.ids.map((id,i)=>[id,{parent,index:i}])));
// Trimbium's six forces each take a distinct identity color, matching the
// board cards (Bolt red, Lunar orange, Solar yellow, Fragment green, Planetar
// blue, Enigma purple). The hues reuse the main-force palette for legibility
// only; a shared color does not relate a force to a main force. Other forces
// fan out around their parent's hue. Primes stay complementary throughout.
const trimbiumForceHues=[355,25,50,120,220,280];
export const forceColors=Object.fromEntries(forceIds.map(id=>{
  const {parent,index}=forceParentOf[id],n=constituents[parent].ids.length;
  const hue=parent==='e'?trimbiumForceHues[index]:parent==='ePrime'?trimbiumForceHues[index]+180:vertexHues[parent]+(index-(n-1)/2)*16;
  return [id,`hsl(${(hue+360)%360}, 72%, 68%)`];
}));
// Separation 0 (bound) to 1 (separated): forces spread out first, binding
// lines stretch then break, and the form's outline grows in last.
const ramp=(t,start,end)=>{const x=Math.min(1,Math.max(0,(t-start)/(end-start)));return x*x*(3-2*x);};
export function forceLayout(parent,separation,radius=1){
  const c=constituents[parent];if(!c)return null;
  const spread=ramp(separation,0,0.6),growth=ramp(separation,0.45,1);
  return {spread,growth,binding:separation<=0?0:Math.min(spread*1.6,1)*(1-ramp(separation,0.6,0.85)),
    positions:forceShapes[c.shape].offsets.map(p=>p.map(v=>v*radius*spread)),edges:forceShapes[c.shape].edges};
}

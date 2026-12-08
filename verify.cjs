// Run: node --experimental-vm-modules verify.cjs
// Browser-free checks; no dependencies or build step.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
async function run() {
  for (const name of ['geometry.js', 'labels.js', 'app.js', 'stereo.js', 'tesseract.js', 'fields.js', 'forces.js', 'helix.js']) {
    new vm.SourceTextModule(fs.readFileSync(name, 'utf8'));
  }
  const geometry = new vm.SourceTextModule(fs.readFileSync('geometry.js', 'utf8'));
  await geometry.link(() => {}); await geometry.evaluate();
  const g = geometry.namespace;
  assert.equal(g.nodes.length, 14);
  assert.equal(new Set(Object.values(g.vertexColors)).size,12,'Every active vertex must have a distinct identity color');
  for(const id of g.outerIds)assert.equal((g.vertexHues[`${id}Prime`]-g.vertexHues[id]+360)%360,180,'Each prime must use its partner’s complementary hue');
  assert.equal(g.icosahedronEdges.length, 30);
  assert.equal(new Set(g.activeNodes.map(n=>JSON.stringify(g.solidPositions[n.id]))).size,12,'Use every physical corner once');
  const expectedRadius=Math.sqrt(1+((1+Math.sqrt(5))/2)**2);
  for(const node of g.activeNodes)assert(Math.abs(Math.hypot(...g.solidPositions[node.id])-expectedRadius)<1e-10);
  for(const node of g.nodes)assert.equal(g.nodes.find(n=>n.id===node.pairId).pairId,node.id,'Logical pair IDs must remain reciprocal');
  for (const id of Object.keys(g.solidPositions).filter(id => !id.startsWith('g'))) {
    assert.equal(g.icosahedronEdges.filter(e => e.includes(id)).length, 5);
  }
  const counts = Object.fromEntries([...new Set(g.edges.map(e => e.group))].map(group => [group, g.edges.filter(e => e.group === group).length]));
  assert.equal(counts.hexRing, 6); assert.equal(counts.triangles, 6);
  assert.equal(counts.hexRingHidden, 6); assert.equal(counts.trianglesHidden, 6);
  assert.equal(counts.dualityAxes, 7); assert.equal(counts.synthesis, 6);
  const key = ([a,b]) => [a,b].sort().join(':');
  const familiar = new Set(g.edges.filter(e => /hexRing|triangles/.test(e.group)).map(e => key([e.from,e.to])));
  const extras = g.edges.filter(e => e.group === 'icosahedronExtra');
  assert(extras.every(e => !familiar.has(key([e.from,e.to]))));
  assert.equal(extras.length, g.icosahedronEdges.filter(e => !familiar.has(key(e))).length);
  assert.equal(extras.length,18);
  for(const node of g.nodes)assert.equal(g.vertexW[node.id],node.layer==='hidden'?-1:1,'The fourth coordinate must mark hidden-layer ids negative');
  assert.equal(g.tesseractEdges.length,g.edges.length-extras.length,'The tesseract figure must drop only the icosahedron-specific edges');
  assert(g.tesseractEdges.every(e=>e.group!=='icosahedronExtra'));
  for(const id of g.outerIds)assert.deepEqual(g.flatPositions[id],g.flatPositions[`${id}Prime`],'Every primed id must share its unprimed x/y/z before the fourth coordinate separates them');
  const beforeSnap=JSON.stringify(g.solidPositions);
  const snapped=g.findVisualSnap([0,0.03,1],90);
  assert(snapped, 'Nearby projected points should attract the camera');
  assert(snapped.angle<=Math.PI/36 && snapped.gap<=18);
  const delta=g.solidPositions[snapped.from].map((v,i)=>v-g.solidPositions[snapped.to][i]);
  const cross=[delta[1]*snapped.direction[2]-delta[2]*snapped.direction[1],delta[2]*snapped.direction[0]-delta[0]*snapped.direction[2],delta[0]*snapped.direction[1]-delta[1]*snapped.direction[0]];
  assert(Math.hypot(...cross)<1e-10,'Snapped points must project to exactly the same position');
  const opposite=g.findVisualSnap([0,-0.03,-1],90);
  assert(opposite && opposite.direction[2]<0,'Snapping must keep the camera on its existing side');
  assert.equal(g.findVisualSnap([0,0.03,1],90,0),null,'A zero capture radius must reject near misses');
  assert.equal(g.findVisualSnap([1,2,3],90,18,1e-9),null,'Distant viewing angles must not snap');
  assert.equal(g.findVisualSnap([0,0,0],90),null);
  assert.equal(JSON.stringify(g.solidPositions),beforeSnap,'Visual snapping must preserve the solid');
  const projectShadow=view=>{
    const norm=v=>{const length=Math.hypot(...v);return v.map(x=>x/length);};
    const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const direction=norm(view),right=norm(cross(direction,Math.abs(direction[1])<0.9?[0,1,0]:[1,0,0])),up=cross(direction,right);
    const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
    return g.nodes.filter(n=>n.family!=='synthesis').map(n=>({id:n.id,x:dot(g.solidPositions[n.id],right),y:dot(g.solidPositions[n.id],up),depth:dot(g.solidPositions[n.id],direction)}));
  };
  const pairEdges=new Set(g.icosahedronEdges.map(key));
  assert.equal(g.activeNodes.length,12);
  assert(g.activeNodes.every(n=>n.family!=='synthesis'));
  const visibleEdges=new Set(g.stage3Edges.map(e=>key([e.from,e.to])));
  for(const edge of g.icosahedronEdges)assert(visibleEdges.has(key(edge)),'Every physical outer edge must remain visible');
  for(const edge of g.edges.filter(e=>e.group==='triangles'))assert(visibleEdges.has(key([edge.from,edge.to])),'Both original triangles must remain visible');
  assert(g.stage3Edges.every(e=>pairEdges.has(key([e.from,e.to]))||/^(hexRing|triangles)(Hidden)?$/.test(e.group)),'The solid must preserve the familiar ring/triangle layers');
  assert(g.stage3Edges.every(e=>!['g','gPrime'].includes(e.from)&&!['g','gPrime'].includes(e.to)));
  const [faceA,faceB]=g.icosahedronEdges[0];
  const faceC=g.nodes.find(n=>pairEdges.has(key([faceA,n.id]))&&pairEdges.has(key([faceB,n.id]))).id;
  const faceNormal=g.solidPositions[faceA].map((v,i)=>v+g.solidPositions[faceB][i]+g.solidPositions[faceC][i]);
  const hex=g.analyzeShadow(projectShadow(faceNormal));
  assert.equal(hex.corners,6);assert.equal(hex.kind,'hexagon','Face-axis view must form a regular hexagon silhouette');
  const faceAlignment=g.getShadowAlignment(projectShadow(faceNormal),hex.corners);
  assert.equal(faceAlignment.alignedPairs,0);
  assert.equal(faceAlignment.kind,'other','A regular-looking hexagonal outline without aligned vertices must stay black');
  const ten=g.analyzeShadow(projectShadow(g.solidPositions.a));
  assert.equal(ten.corners,10);assert.equal(ten.kind,'ten','Vertex-axis view must form ten silhouette corners');
  const irregular=g.analyzeShadow(projectShadow([0,0,1]));
  assert.equal(irregular.corners,6);assert.equal(irregular.kind,'other','An irregular six-corner outline must not count as a proper hexagon');
  assert.equal(g.analyzeShadow([]).kind,'other');
  const regularHex=Array.from({length:6},(_,i)=>{const angle=Math.PI/2-i*Math.PI/3;return {id:`corner${i}`,x:Math.cos(angle),y:Math.sin(angle)};});
  const hexDiagram=g.getShadowDiagram([...regularHex,{id:'inside',x:0,y:0}]);
  assert.equal(hexDiagram.ring.length,6);assert.equal(hexDiagram.triangles.length,2);
  assert.equal(hexDiagram.triangles[0][0].id,'corner0','First triangle starts at the top vertex');
  assert(hexDiagram.triangles[1].some(p=>p.id==='corner3'),'Second triangle includes the bottom vertex');
  const firstIds=new Set(hexDiagram.triangles[0].map(p=>p.id));
  assert(hexDiagram.triangles[1].every(p=>!firstIds.has(p.id)),'Triangles use separate alternating corner sets');
  assert.equal(new Set(hexDiagram.triangles.flat().map(p=>p.id)).size,6);
  const flatTopHex=Array.from({length:6},(_,i)=>{const angle=Math.PI/3-i*Math.PI/3;return {id:`flat${i}`,x:Math.cos(angle),y:Math.sin(angle)};});
  const flatTopDiagram=g.getShadowDiagram(flatTopHex);
  assert.equal(flatTopDiagram.triangles[0][0].id,'flat5','Tied top heights must start at the leftmost corner');
  assert.equal(g.getShadowDiagram(Array.from({length:10},(_,i)=>({id:`ten${i}`,x:Math.cos(i*Math.PI/5),y:Math.sin(i*Math.PI/5)}))).triangles.length,0);
  assert.equal(g.getShadowDiagram([]).triangles.length,0);
  const homeAlignment=g.getShadowAlignment(projectShadow(g.solidHomeDirection),6);
  assert.equal(homeAlignment.alignedPairs,4);assert.equal(homeAlignment.kind,'hexagon','The aligned opening hexagon must be green');
  const unaligned=g.solidHomeDirection.map((v,i)=>v+(i===0?0.025:0));
  assert.equal(g.getShadowAlignment(projectShadow(unaligned),6).kind,'other','A nearby unsnapped view must not turn green');
  assert.equal(g.getShadowAlignment(projectShadow(g.solidHomeDirection),8).kind,'other','Alignment must also have a six-corner silhouette');
  const hiddenHome=g.getOccludedVertexIds(projectShadow(g.solidHomeDirection));
  assert.deepEqual([...hiddenHome].sort(),['aPrime','dPrime','ePrime','fPrime']);
  assert.equal(g.getOccludedVertexIds([{id:'rear',x:0,y:0,depth:-1},{id:'front',x:0,y:0,depth:1}]).has('rear'),true);
  assert.equal(g.getOccludedVertexIds([{id:'left',x:-1,y:0,depth:0},{id:'right',x:1,y:0,depth:1}]).size,0);
  assert.equal(g.getOccludedVertexIds([{id:'one',x:0,y:0,depth:1},{id:'two',x:0,y:0,depth:1}]).size,0,'Equal-depth vertices must not arbitrarily hide one another');
  const defaults = JSON.parse(fs.readFileSync('labels.default.json', 'utf8'));
  // Shipped bookmarks: Earth 85 is the home ring order, Earth 58 the board's
  // order, read clockwise from the top of the screen.
  const earth = JSON.parse(fs.readFileSync('slices.default.json', 'utf8'));
  assert.deepEqual(earth.map(s=>s.name), ['Earth 85','Earth 58']);
  const indexHtml = fs.readFileSync('index.html', 'utf8');
  assert.deepEqual(JSON.parse(/<script id="default-slices" type="application\/json">(.*?)<\/script>/.exec(indexHtml)[1]), earth, 'Inline bookmark fallback must match slices.default.json');
  const ringOrder = ({position,target,up}) => {
    const view = position.map((v,i)=>v-target[i]), n = Math.hypot(...view), back = view.map(v=>v/n);
    const u = up.map((v,i)=>v-up.reduce((s,x,k)=>s+x*back[k],0)*back[i]);
    const right = [u[1]*back[2]-u[2]*back[1], u[2]*back[0]-u[0]*back[2], u[0]*back[1]-u[1]*back[0]];
    const dotE = (a,b)=>a.reduce((s,x,k)=>s+x*b[k],0);
    return g.outerIds.map(id=>({id,angle:(Math.atan2(dotE(g.solidPositions[id],right),dotE(g.solidPositions[id],u))+2*Math.PI+1e-6)%(2*Math.PI)})).sort((a,b)=>a.angle-b.angle).map(p=>p.id);
  };
  assert.deepEqual(ringOrder(earth[0].camera), ['a','d','b','e','c','f'], 'Earth 85: Flux top, then Aether, Quantum, Trimbium, Sub-Quantum, Shadow');
  assert.deepEqual(ringOrder(earth[1].camera), ['e','b','d','a','f','c'], 'Earth 58: Trimbium top, Quantum upper right, Sub-Quantum upper left');
  let shippedSlices = [];
  let stored = null, confirmation = true;
  const context = vm.createContext({
    structuredClone, Blob, Date, Math, JSON, Set, Object, Error,
    document: {querySelector: () => ({textContent: JSON.stringify(defaults)})},
    fetch: async url => ({ok: true, json: async () => url.startsWith('labels') ? defaults : shippedSlices}),
    localStorage: {getItem: () => stored, setItem: (key, value) => {stored = value;}},
    confirm: () => confirmation
  });
  const model = new vm.SourceTextModule(fs.readFileSync('geometry.js', 'utf8'), {context});
  await model.link(() => {}); await model.evaluate();
  const labels = new vm.SourceTextModule(fs.readFileSync('labels.js', 'utf8'), {context});
  await labels.link(() => model); await labels.evaluate();
  const l = labels.namespace;
  await l.loadConfig(); assert.equal(l.getLabel('a'), defaults.a);
  // Execute the real app's shadow drawing and reveal clock with a mock canvas.
  // Only browser boot is omitted; the production projection and edge-alpha
  // functions run unchanged. No WebGL renderer is needed for these checks.
  class Vector3 {
    constructor(x=0,y=0,z=0){Object.assign(this,{x,y,z});}
    clone(){return new Vector3(this.x,this.y,this.z);}
    copy(v){Object.assign(this,{x:v.x,y:v.y,z:v.z});return this;}
    lerp(v,t){this.x+=(v.x-this.x)*t;this.y+=(v.y-this.y)*t;this.z+=(v.z-this.z)*t;return this;}
    sub(v){this.x-=v.x;this.y-=v.y;this.z-=v.z;return this;}
    dot(v){return this.x*v.x+this.y*v.y+this.z*v.z;}
    cross(v){const x=this.y*v.z-this.z*v.y,y=this.z*v.x-this.x*v.z,z=this.x*v.y-this.y*v.x;Object.assign(this,{x,y,z});return this;}
    multiplyScalar(s){this.x*=s;this.y*=s;this.z*=s;return this;}
    addScaledVector(v,s){this.x+=v.x*s;this.y+=v.y*s;this.z+=v.z*s;return this;}
    normalize(){return this.multiplyScalar(1/Math.hypot(this.x,this.y,this.z));}
    toArray(){return [this.x,this.y,this.z];}
    setFromMatrixColumn(matrix,index){return this.copy(matrix.columns[index]);}
    project(camera){const p=this.clone();this.x=p.dot(camera.matrixWorld.columns[0])/4;this.y=p.dot(camera.matrixWorld.columns[1])/3;this.z=0;return this;}
  }
  const canvasContext={strokes:[],strokeStyles:[],dots:[],labels:[],setTransform(){},clearRect(){this.strokes=[];this.strokeStyles=[];this.dots=[];this.labels=[];},setLineDash(dash){this.dash=dash;},beginPath(){this.segment=[];},moveTo(x,y){this.segment.push([x,y]);},lineTo(x,y){this.segment.push([x,y]);},closePath(){this.segment.push(this.segment[0]);},stroke(){this.strokes.push(this.segment);this.strokeStyles.push({color:this.strokeStyle,dash:[...this.dash]});},arc(x,y){this.dots.push([x,y]);},fill(){},fillText(label){this.labels.push(label);}};
  const canvas={clientWidth:320,clientHeight:280,style:{},getContext:()=>canvasContext};
  const dom={viewport:{clientHeight:560},shadow:canvas,'shadow-shape':{textContent:''},'scene-card':{dataset:{}}};
  context.document.getElementById=id=>dom[id];context.devicePixelRatio=1;
  const three=new vm.SyntheticModule(['Vector3','MathUtils','Curve'],function(){this.setExport('Vector3',Vector3);this.setExport('Curve',class {});this.setExport('MathUtils',{clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),lerp:(a,b,t)=>a+(b-a)*t});},{context});
  // controls.js wraps ArcballControls, which needs a real browser; this stand-in
  // keeps the same pose semantics (position, target and up) for the viewers.
  const controlsStub=new vm.SyntheticModule(['createControls','syncControls','fitControls','setPose','poseTween','getPose'],function(){
    this.setExport('createControls',()=>({target:new Vector3(),enabled:false,update(){},addEventListener(){},dispose(){}}));
    this.setExport('syncControls',()=>{});this.setExport('fitControls',()=>{});
    this.setExport('setPose',(camera,controls,{position,target,up})=>{controls.target=new Vector3(...target);camera.position=new Vector3(...position);if(up)camera.up=new Vector3(...up);camera.lookAt?.(controls.target);});
    this.setExport('poseTween',()=>()=>{});
    this.setExport('getPose',(camera,controls)=>({position:camera.position.toArray(),target:controls.target.toArray(),up:camera.up.toArray()}));
  },{context});
  const appSource=fs.readFileSync('app.js','utf8');
  const testHooks=`
    export function initHomeCheck(){
      stage=2;solidTime=SOLID_END;extraTime=0;extraRevealed=false;transition=null;
      orbitStartView.copy(vector(solidHomeDirection));
      const direction=vector(solidHomeDirection),right=new THREE.Vector3(
        homeUp.y*direction.z-homeUp.z*direction.y,
        homeUp.z*direction.x-homeUp.x*direction.z,
        homeUp.x*direction.y-homeUp.y*direction.x).normalize();
      camera={position:homePosition.clone(),matrixWorld:{columns:[right,homeUp,direction]}};
      controls={target:homeTarget.clone(),update(){}};scene={background:{set(){}}};
      for(const node of activeNodes)objects.set(node.id,{node,mesh:{position:vector(solidPositions[node.id]),visible:true},label:{hidden:false},alpha:1});
      for(const edge of edges){if(!objects.has(edge.from)||!objects.has(edge.to))continue;
        lines.set(edge.id,{edge,color:colors[objects.get(edge.from).node.family],line:{material:{isLineDashedMaterial:edge.group.endsWith('Hidden')||edge.group==='dualityAxes'||(edge.group==='triangles'&&objects.get(edge.from).node.family==='derived')}}});
      }
      applyVertexOcclusion();return homePosition.toArray();
    }
    export function drawHomeCheck(){
      for(const obj of lines.values())obj.alpha=getEdgeAlpha(obj.edge,1,solidTime,extraTime);
      shadow();return [...lines.values()].filter(obj=>obj.alpha>0.001).map(obj=>obj.edge.group);
    }
    export function advanceRevealCheck(direction,gesture,dt){
      camera.position=vector(direction).normalize().multiplyScalar(8);orbitGesture=gesture;tickMotion(dt);
      return extraTime;
    }
    export function getPointStateCheck(){
      return [...objects].map(([id,obj])=>({id,occluded:obj.occluded,meshVisible:obj.mesh.visible,labelHidden:obj.label.hidden,x:obj.mesh.position.dot(camera.matrixWorld.columns[0]),y:obj.mesh.position.dot(camera.matrixWorld.columns[1]),depth:obj.mesh.position.dot(camera.matrixWorld.columns[2])}));
    }
    export function setShadowViewCheck(direction){
      const view=vector(direction).normalize();
      let up=homeUp.clone().addScaledVector(view,-homeUp.dot(view)).normalize();
      const right=up.clone().cross(view).normalize();
      camera.matrixWorld={columns:[right,up,view]};
      for(const obj of objects.values())obj.label.hidden=false;
      applyVertexOcclusion();
    }
  `;
  const app=new vm.SourceTextModule(appSource.slice(0,appSource.lastIndexOf('\nmain().catch'))+testHooks,{context});
  const stereo=new vm.SourceTextModule(fs.readFileSync('stereo.js','utf8'),{context});
  await stereo.link(specifier=>specifier==='three'?three:specifier==='./controls.js'?controlsStub:specifier==='./geometry.js'?model:labels);
  await stereo.evaluate();
  const fakeCamera=()=>({left:-4,right:4,position:new Vector3(),up:new Vector3(0,1,0),matrixWorld:{columns:[]},lookAt(target){const direction=this.position.clone().sub(target).normalize(),right=this.up.clone().cross(direction).normalize();this.matrixWorld.columns=[right,direction.clone().cross(right),direction];},updateMatrixWorld(){},updateProjectionMatrix(){}});
  const stereoInstance=Object.create(stereo.namespace.StereoViewer.prototype);
  Object.assign(stereoInstance,{viewport:{clientWidth:800,clientHeight:400,style:{setProperty(){}}},card:{dataset:{}},camera:fakeCamera(),eyeCameras:[fakeCamera(),fakeCamera()],scene:{},extraTime:0,extraEnd:1815,revealing:false,dragging:false});
  stereoInstance.camera.position.copy(new Vector3(...g.solidHomeDirection).multiplyScalar(8));
  const stereoUp=new Vector3(...g.solidPositions.a),stereoDirection=new Vector3(...g.solidHomeDirection);
  stereoInstance.camera.up.copy(stereoUp.addScaledVector(stereoDirection,-stereoUp.dot(stereoDirection)).normalize());
  stereoInstance.camera.lookAt(new Vector3());
  stereoInstance.controls={target:new Vector3(),update(){}};stereoInstance.snap=()=>{};
  stereoInstance.points=g.activeNodes.map(node=>({node,mesh:{position:new Vector3(...g.solidPositions[node.id])},labels:[{style:{}},{style:{}}]}));
  stereoInstance.lines=g.stage3Edges.map(edge=>({edge,index:edge.group==='icosahedronExtra'?extras.findIndex(e=>e.id===edge.id):-1,line:{material:{}}}));
  const stereoRenders=[],stereoRects=[];
  stereoInstance.renderer={setScissorTest(){},setViewport(...rect){stereoRects.push(rect);},setScissor(){},render(scene,camera){stereoRenders.push({camera,visible:stereoInstance.points.filter(p=>p.mesh.visible).map(p=>p.node.id)});}};
  stereoInstance.frame(16);
  assert.equal(stereoRenders.length,2,'One frame must render both eye cameras');
  assert.deepEqual(stereoRects,[[0,0,400,400],[400,0,400,400]]);
  assert.notEqual(stereoRenders[0].camera,stereoRenders[1].camera);
  for(let eye=0;eye<2;eye++){
    const expectedHidden=g.getOccludedVertexIds(stereoInstance.project(stereoInstance.eyeCameras[eye]));
    assert.deepEqual(stereoRenders[eye].visible,Array.from(g.activeNodes.filter(n=>!expectedHidden.has(n.id)),n=>n.id),'Each eye must use its own occlusion');
  }
  assert(stereoInstance.lines.filter(l=>l.edge.group==='icosahedronExtra').every(l=>!l.line.visible),'Stereo entry must preserve orbit-triggered reveal');
  stereoInstance.status={textContent:''};stereoInstance.snapPending=true;stereoInstance.tween={};
  const savedStereo={position:[3,4,5],target:[0.1,0.2,0.3],up:[0,0.8,-0.6]};
  stereoInstance.visit(savedStereo,'Alignment');
  assert.deepEqual(JSON.parse(JSON.stringify(stereoInstance.getView())),savedStereo,'Stereo bookmark recall must restore the saved central camera exactly');
  assert.equal(stereoInstance.snapPending,false,'Bookmark recall must cancel queued snapping');
  assert.equal(stereoInstance.tween,null);
  assert.equal(stereoInstance.revealing,false,'Bookmark recall must not trigger extra-edge reveal');
  assert.equal(stereoInstance.status.textContent,'Bookmark: Alignment');
  for(let eye=0;eye<2;eye++){
    const c=stereoInstance.eyeCameras[eye],span=c.right-c.left;
    const targetX=-((c.left+c.right)/2)/span*400+200;
    assert(Math.abs(targetX-200)<1e-10,'Default 29em spacing must cap to 400px on this viewport, centering each image in its half');
  }
  const dotStereo=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
  for(const view of [[0,0,8],[3,4,5],Array.from(g.solidHomeDirection,v=>v*8)]){
    const pair=stereo.namespace.getStereoFrames(view,[0,0,0],[0,1,0],4);
    const left=pair.screenLeft,right=pair.screenRight;
    assert(Math.abs(Math.hypot(...left.position)-Math.hypot(...view))<1e-10);
    assert(Math.abs(Math.hypot(...right.position)-Math.hypot(...view))<1e-10);
    for(const node of g.activeNodes){
      const p=g.solidPositions[node.id];
      assert(Math.abs(dotStereo(p,left.up)-dotStereo(p,right.up))<1e-10,'Stereo eyes must have no vertical disparity');
    }
    assert(dotStereo(left.position,right.right)>0,'Screen-left camera must be the right eye for crossed-eye viewing');
    const zero=stereo.namespace.getStereoFrames(view,[0,0,0],[0,1,0],0);
    assert.deepEqual(Array.from(zero.screenLeft.position),Array.from(zero.screenRight.position));
  }
  const tesseract=new vm.SourceTextModule(fs.readFileSync('tesseract.js','utf8'),{context});
  await tesseract.link(specifier=>specifier==='three'?three:specifier==='./controls.js'?controlsStub:specifier==='./geometry.js'?model:labels);
  await tesseract.evaluate();
  const tesseractInstance=Object.create(tesseract.namespace.TesseractViewer.prototype);
  tesseractInstance.theta=0;
  const outerAtRest=tesseractInstance.project([1,2,0,1]);
  assert(Math.abs(outerAtRest.x-1*2.5/1.5)<1e-10&&Math.abs(outerAtRest.y-2*2.5/1.5)<1e-10&&outerAtRest.z===0,'At rest the visible (w=+1) layer must scale outward by the focal ratio, with no z yet');
  const innerAtRest=tesseractInstance.project([1,2,0,-1]);
  assert(Math.abs(innerAtRest.x-1*2.5/3.5)<1e-10,'At rest the hidden (w=-1) layer must scale inward by the focal ratio');
  const gAtRest=tesseractInstance.project([...g.flatPositions.g,g.vertexW.g]);
  const gPrimeAtRest=tesseractInstance.project([...g.flatPositions.gPrime,g.vertexW.gPrime]);
  assert.deepEqual([gAtRest.x,gAtRest.y,gAtRest.z],[gPrimeAtRest.x,gPrimeAtRest.y,gPrimeAtRest.z],'g and gPrime must share one shadow position at rest, same as stage 3');
  tesseractInstance.theta=Math.PI/2;
  const gTurned=tesseractInstance.project([...g.flatPositions.g,g.vertexW.g]);
  const gPrimeTurned=tesseractInstance.project([...g.flatPositions.gPrime,g.vertexW.gPrime]);
  assert(Math.abs(gTurned.z-gPrimeTurned.z)>1,'Turning through the fourth dimension must separate g from gPrime');
  // Fields (1.1.0): the three-field model, branches by mastery tier, and the panel narrative.
  const fieldPhi=(1+Math.sqrt(5))/2;
  assert.deepEqual(g.fieldIds,['fieldX','fieldY','fieldZ']);
  for(const node of g.activeNodes){
    const p=g.fieldProfiles[node.id],coords=g.solidPositions[node.id].map(Math.abs);
    assert.equal(new Set([p.dominant,p.felt,p.blind]).size,3,'Each vertex must have three distinct fields');
    assert(Math.abs(coords[g.fieldIds.indexOf(p.dominant)]-fieldPhi)<1e-12&&Math.abs(coords[g.fieldIds.indexOf(p.felt)]-1)<1e-12&&coords[g.fieldIds.indexOf(p.blind)]===0,'Fields must read 0 : 1 : φ from the coordinates');
    assert.equal(p.felt,g.feltFieldOf[p.dominant],'The felt field must depend only on the dominant field');
    const b=g.fieldBranches[node.id];
    assert.deepEqual([b.kin.length,b.felt.length,b.blind.length],[1,2,2],'Every vertex must branch 1 kin, 2 felt, 2 blind');
    assert(b.kin.every(o=>g.fieldProfiles[o].dominant===p.dominant)&&b.felt.every(o=>g.fieldProfiles[o].dominant===p.felt)&&b.blind.every(o=>g.fieldProfiles[o].dominant===p.blind));
    const opposite=g.fieldOpposites[node.id];
    assert.equal(g.fieldProfiles[opposite].dominant,p.dominant,'The opposite vertex must share the dominant field');
    assert(!g.icosahedronEdges.some(e=>e.includes(node.id)&&e.includes(opposite)),'No branch may reach the opposite directly');
    const routes=g.oppositeRoutes[node.id];
    assert.equal(routes.length,4,'Exactly four shortest routes to the opposite must cross both other fields');
    assert.deepEqual(routes.map(r=>r[1]).sort(),[...b.felt,...b.blind].sort(),'Each felt/blind branch must start exactly one crossing route');
  }
  assert(g.fieldIds.every(f=>g.fieldMembers[f].length===4),'Each field must lead exactly four vertices');
  assert.equal(new Set(Object.values(g.feltFieldOf)).size,3,'The felt fields must form a single cycle');
  assert.deepEqual(g.tierBranchKinds,{aligned:['kin'],adept:['kin','felt'],master:['kin','felt','blind']});
  const fieldsModule=new vm.SourceTextModule(fs.readFileSync('fields.js','utf8'),{context});
  await fieldsModule.link(specifier=>specifier==='three'?three:specifier==='./controls.js'?controlsStub:specifier==='./geometry.js'?model:labels);
  await fieldsModule.evaluate();const fieldsTest=fieldsModule.namespace;
  const name=id=>({a:'Alpha',f:'Kin',ePrime:'Mirror',fieldX:'Ex',fieldY:'Why',fieldZ:'Zed'})[id]??id;
  assert.deepEqual(['aligned','adept','master'].map(tier=>fieldsTest.fieldNarrative('a',tier,name).open),[1,3,5],'Open branch count must follow the mastery tier');
  const aligned=fieldsTest.fieldNarrative('a','aligned',name),master=fieldsTest.fieldNarrative('a','master',name);
  assert.equal(aligned.subtitle,'Aligned to Zed');assert(aligned.paragraphs.join(' ').includes('Kin')&&!aligned.paragraphs.join(' ').includes('Ex'),'Aligned text must name the kin and not the blind field');
  assert(master.showBalanced&&!aligned.showBalanced&&master.paragraphs.join(' ').includes('Mirror'),'Master text must name the opposite and offer the cube');
  assert(master.paragraphs.join(' ').includes('Zed → Why → Ex → Zed'),'Master text must state the field cycle');
  const fieldsView=fieldsTest.fieldsHomeDirection,fieldsShadow=g.activeNodes.map(n=>{
    const p=g.solidPositions[n.id],d=p.reduce((s,v,i)=>s+v*fieldsView[i],0);return p.map((v,i)=>v-d*fieldsView[i]);});
  let closestPair=Infinity;for(let i=0;i<12;i++)for(let j=i+1;j<12;j++)closestPair=Math.min(closestPair,Math.hypot(...fieldsShadow[i].map((v,k)=>v-fieldsShadow[j][k])));
  assert(closestPair>0.3,'The Fields home view must show all twelve vertices apart');
  const fieldsHtml=fs.readFileSync('index.html','utf8');
  assert(fieldsHtml.includes('id="fields-tab"')&&fieldsHtml.includes('>Fields</button>')&&fieldsHtml.includes('id="fields-panel"'),'Fields tab and panel must exist');
  assert.equal(l.getLabel('fieldX'),'Field X','Field names must default to placeholders');
  // Constituent forces (1.2.0): Trimbium 6, Shadow 4, Aether 2; primes share the structure; the rest unknown.
  assert.deepEqual(Object.fromEntries(Object.entries(g.constituents).map(([id,c])=>[id,c.ids.length])),{e:6,ePrime:6,f:4,fPrime:4,d:2,dPrime:2});
  assert.deepEqual(['e','f','d'].map(id=>g.constituents[id].shape),['hexagon','tetrahedron','pair']);
  for(const id of ['a','b','c'])assert(!g.constituents[id]&&!g.constituents[`${id}Prime`],'Unknown elements must stay single points');
  assert.equal(g.forceIds.length,24);assert.equal(new Set(g.forceIds).size,24);
  for(const id of g.forceIds){const {parent,index}=g.forceParentOf[id];assert.equal(g.constituents[parent].ids[index],id);}
  for(const id of g.constituents.e.ids){const twin=`ePrime${id.slice(-1)}`,hue=c=>Number(/hsl\((\d+)/.exec(g.forceColors[c])[1]);assert.equal((hue(twin)-hue(id)+360)%360,180,'Prime forces must use complementary hues');}
  for(const [parent,c] of Object.entries(g.constituents)){
    const bound=g.forceLayout(parent,0),free=g.forceLayout(parent,1);
    assert(bound.positions.every(p=>p.every(v=>v===0)),'Bound forces must coincide as one point');
    assert.equal(bound.binding,0);assert.equal(bound.growth,0);assert.equal(free.binding,0,'Fully separated forces must have no binding lines');assert.equal(free.growth,1);
    const lengths=free.edges.map(([i,j])=>Math.hypot(...free.positions[i].map((v,k)=>v-free.positions[j][k])));
    assert(lengths.every(x=>Math.abs(x-lengths[0])<1e-12),'Each separated form must be regular');
    assert(g.forceLayout(parent,0.3).binding>0,'Binding lines must show while forces come apart');
  }
  assert.equal(g.forceLayout('a',1),null);
  assert.equal(g.forceShapes.hexagon.edges.length,6);assert.equal(g.forceShapes.tetrahedron.edges.length,6);
  assert.deepEqual(g.constituents.e.ids.map(l.getLabel),['Bolt','Lunar','Solar','Fragment','Planetar','Enigma'],'Trimbium forces must ship with their official names');
  assert.equal(l.getLabel('ePrime4'),"Fragment'",'Prime forces must take their twin’s name with a prime mark');
  assert.equal(l.getLabel('d1'),`${defaults.d} 1`,'Unnamed forces must default to the parent name and a number');
  assert.equal(l.getLabel('fPrime4'),`${defaults.fPrime} 4`);
  assert(!Object.hasOwn(l.getExportData().labels,'e1'),'Unrenamed forces must not be exported');
  l.renameLabel('e2','Spindle');assert.equal(l.getLabel('e2'),'Spindle');assert.equal(l.getExportData().labels.e2,'Spindle');
  l.renameLabel('d','Aeth');assert.equal(l.getLabel('d2'),'Aeth 2','Default force names must follow a renamed parent');
  l.renameLabel('d',defaults.d);
  assert.equal(l.getLabel('ePrime2'),"Spindle'",'Prime force names must follow a renamed twin');
  const forcesModule=new vm.SourceTextModule(fs.readFileSync('forces.js','utf8'),{context});
  await forcesModule.link(specifier=>specifier==='three'?three:specifier==='./controls.js'?controlsStub:specifier==='./geometry.js'?model:labels);
  await forcesModule.evaluate();const forcesTest=forcesModule.namespace;
  const forceName=id=>({e:'Trim',e1:'One',e6:'Six',a:'Alpha'})[id]??id;
  const boundStory=forcesTest.forceNarrative('e',0,forceName),freeStory=forcesTest.forceNarrative('e',1,forceName),unknownStory=forcesTest.forceNarrative('a',1,forceName);
  assert.equal(boundStory.count,6);assert.equal(boundStory.subtitle,'6 forces · a hexagon');
  assert(boundStory.paragraphs.join(' ').includes('can be separated'),'Bound text must say the forces can be separated');
  assert(freeStory.paragraphs.join(' ').includes('One')&&freeStory.paragraphs.join(' ').includes('Six'),'Separated text must name the forces');
  assert.equal(unknownStory.known,false);assert.equal(unknownStory.subtitle,'Forces unknown');
  assert.equal(forcesTest.forceNarrative('d',1,forceName).subtitle,'2 forces · a bound pair');
  assert(fieldsHtml.includes('id="forces-tab"')&&fieldsHtml.includes('>Forces</button>')&&fieldsHtml.includes('id="forces-panel"')&&fieldsHtml.includes('id="forces-separation"'),'Forces tab, panel and slider must exist');
  // Helix (1.4.0): the 2D figure travels and turns; twins wind the mirror helix.
  const helixModule=new vm.SourceTextModule(fs.readFileSync('helix.js','utf8'),{context});
  await helixModule.link(specifier=>specifier==='three'?three:specifier==='./controls.js'?controlsStub:specifier==='./geometry.js'?model:labels);
  await helixModule.evaluate();const h=helixModule.namespace;
  const close=(p,q)=>p.every((v,i)=>Math.abs(v-q[i])<1e-9);
  for(const [ids,positions] of [[g.outerIds,g.flatPositions],[['d','b','c','f'],g.squarePositions]]){
    const strands=h.helixStrands(ids,positions);assert.equal(strands.length,ids.length);
    const cx=ids.reduce((a,id)=>a+positions[id][0],0)/ids.length,cy=ids.reduce((a,id)=>a+positions[id][1],0)/ids.length;
    for(const strand of strands){
      const [x,y]=positions[strand.id];
      assert(close(h.helixPoint(strand,0,2),[-h.HELIX_LENGTH/2,y-cy,x-cx]),'At the start the helix slice must be the flat figure');
      assert(close(h.helixPoint(strand,0.25,2,1),h.helixPoint(strand,0.25,2,-1)),'Twins must meet every half turn');
      assert(!close(h.helixPoint(strand,0.1,2,1),h.helixPoint(strand,0.1,2,-1)),'Twins must separate between meetings');
      assert(close(h.helixPoint(strand,1,2).slice(1),h.helixPoint(strand,0,2).slice(1)),'Whole turns must bring each type back to its flat position');
      assert(Math.abs(Math.hypot(...h.helixPoint(strand,0.37,3).slice(1))-strand.radius)<1e-9,'Each type must keep its radius along the helix');
    }
  }
  assert(fieldsHtml.includes('id="helix-tab"')&&fieldsHtml.includes('id="mv-helix-tab"')&&fieldsHtml.includes('id="helix-speed"')&&fieldsHtml.includes('id="mv-helix-speed"'),'Helix tabs and speed sliders must exist in both worlds');
  await app.link(specifier=>specifier==='three'?three:specifier==='./controls.js'?controlsStub:specifier==='./geometry.js'?model:specifier==='./stereo.js'?stereo:specifier==='./tesseract.js'?tesseract:specifier==='./fields.js'?fieldsModule:specifier==='./forces.js'?forcesModule:specifier==='./helix.js'?helixModule:labels);
  await app.evaluate();const appTest=app.namespace;
  const clockwiseOrder=points=>{
    const center={x:points.reduce((sum,p)=>sum+p.x,0)/points.length,y:points.reduce((sum,p)=>sum+p.y,0)/points.length};
    const sorted=[...points].sort((a,b)=>Math.atan2(a.x-center.x,a.y-center.y)-Math.atan2(b.x-center.x,b.y-center.y));
    const at=sorted.findIndex(p=>p.id==='a');return [...sorted.slice(at),...sorted.slice(0,at)].map(p=>p.id);
  };
  for(const fold of [0,0.1,0.25,0.5,0.75,0.9,1]){
    const target=new Vector3(0,-0.15*(1-fold),0);
    const position=new Vector3(0,-0.15,8).lerp(new Vector3(...g.solidHomeDirection).multiplyScalar(8),fold);
    const direction=position.sub(target).normalize();
    const up=appTest.getFoldCameraUp(fold);
    const top=appTest.getFoldPosition('a',fold).sub(target);
    const right=new Vector3(up.y*direction.z-up.z*direction.y,up.z*direction.x-up.x*direction.z,up.x*direction.y-up.y*direction.x);
    assert(Math.abs(top.dot(right))<1e-10&&top.dot(up)>0,'a must remain upright and centered throughout the direct fold');
    const projected=g.outerIds.map(id=>{const p=appTest.getFoldPosition(id,fold).sub(target);return {id,x:p.dot(right),y:p.dot(up)};});
    assert.deepEqual(clockwiseOrder(projected),Array.from(g.outerIds),'The flat ring order must survive every part of the fold');
    assert.equal(g.analyzeShadow(projected,1e-8).corners,6,'The ring must remain convex throughout the fold');
  }
  const home=appTest.initHomeCheck();assert(home.every((v,i)=>Math.abs(v-8*g.solidHomeDirection[i])<1e-12));
  const entryGroups=appTest.drawHomeCheck();
  assert.equal(canvas.style.backgroundColor,'#000000','Viewing background must stay black');
  assert.equal(dom['scene-card'].dataset.alignment,'hexagon','Aligned hexagons must select the green outer border');
  assert.equal(entryGroups.length,12);assert.equal(canvasContext.strokes.length,3,'Six-corner shadow draws only its ring and two triangles');assert.equal(canvasContext.dots.length,6,'Hexagon shadows must show only their six outline vertices');
  assert.deepEqual([...canvasContext.labels].sort(),g.outerIds.map(id=>defaults[id]).sort());
  assert.deepEqual([...new Set(entryGroups)].sort(),['hexRing','triangles']);
  assert.deepEqual(canvasContext.strokes.map(s=>s.length),[7,4,4]);
  assert(canvasContext.strokes.every(s=>s.every(p=>p.every(Number.isFinite))));
  assert.deepEqual(canvasContext.strokeStyles.map(s=>s.color),['#91a0b5','#78aaff','#f19886']);
  assert.deepEqual(canvasContext.strokeStyles.map(s=>s.dash.length),[0,0,2]);
  const pointStates=appTest.getPointStateCheck(),homePoints=new Map(pointStates.map(p=>[p.id,p]));
  const a=homePoints.get('a'),aPrime=homePoints.get('aPrime'),e=homePoints.get('e'),ePrime=homePoints.get('ePrime');
  assert(Math.abs(canvasContext.strokes[1][0][0]-(160+a.x*280/5.4))<1e-10&&Math.abs(canvasContext.strokes[1][0][1]-(140-a.y*280/5.4))<1e-10,'Opening first triangle must start at the top corner');
  assert(Math.abs(a.x)<1e-10&&pointStates.filter(p=>!p.occluded).every(p=>p.y<=a.y+1e-10),'The top visible point must be a');
  assert(Math.hypot(a.x-aPrime.x,a.y-aPrime.y)<1e-10&&a.depth>aPrime.depth,'aPrime must be directly behind a');
  assert(Math.hypot(e.x-ePrime.x,e.y-ePrime.y)<1e-10&&e.depth>ePrime.depth,'ePrime must be directly behind e');
  const outerPoints=Array.from(g.outerIds,id=>homePoints.get(id));
  assert.deepEqual(clockwiseOrder(outerPoints),Array.from(g.outerIds));
  const hull=g.analyzeShadow(pointStates.filter(p=>!p.occluded),1e-8).hull;
  assert.deepEqual(Array.from(hull,p=>p.id).sort(),Array.from(g.outerIds).sort(),'Only the six original identities may occupy the opening silhouette');
  const inside=pointStates.filter(p=>p.id.endsWith('Prime')&&!['aPrime','ePrime'].includes(p.id));
  assert.equal(inside.length,4);assert(inside.every(p=>Math.abs(p.y)<1e-10&&Math.abs(p.x)<1.1),'Other primes must occupy the interior');
  assert(Math.hypot(homePoints.get('bPrime').x-homePoints.get('dPrime').x,homePoints.get('bPrime').y-homePoints.get('dPrime').y)<1e-10);
  assert(Math.hypot(homePoints.get('cPrime').x-homePoints.get('fPrime').x,homePoints.get('cPrime').y-homePoints.get('fPrime').y)<1e-10);
  assert.deepEqual(Array.from(pointStates.filter(p=>p.occluded),p=>p.id).sort(),['aPrime','dPrime','ePrime','fPrime']);
  assert(pointStates.filter(p=>p.occluded).every(p=>!p.meshVisible&&p.labelHidden),'Rear meshes and labels must both be hidden');
  assert.equal(pointStates.filter(p=>p.meshVisible).length,8,'Interior vertices must remain visible in the 3D solid');
  const drawnPoints=pointStates.filter(p=>!p.occluded&&g.outerIds.includes(p.id));
  for(let i=0;i<drawnPoints.length;i++){assert(Math.abs(canvasContext.dots[i][0]-(160+drawnPoints[i].x*280/5.4))<1e-10);assert(Math.abs(canvasContext.dots[i][1]-(140-drawnPoints[i].y*280/5.4))<1e-10);}
  const away=g.solidHomeDirection.map((v,i)=>v+(i===0?0.05:0));
  assert.equal(appTest.advanceRevealCheck(g.solidHomeDirection,false,60000),0,'Idle time must not reveal extra edges');
  assert.equal(appTest.advanceRevealCheck(away,false,60000),0,'A scripted camera move must not reveal extra edges');
  assert.equal(appTest.advanceRevealCheck(g.solidHomeDirection,true,16),0,'Pointer-down without motion must not reveal edges');
  assert.equal(appTest.drawHomeCheck().length,12);
  assert(appTest.advanceRevealCheck(away,true,80)>0,'Actual orbit movement must begin the reveal');
  assert(appTest.drawHomeCheck().includes('icosahedronExtra'));
  assert.equal(appTest.drawHomeCheck().filter(group=>group==='icosahedronExtra').length,1,'Initial extra-edge reveal must be staggered');
  appTest.advanceRevealCheck(away,false,5000);
  assert.equal(appTest.drawHomeCheck().filter(group=>group==='icosahedronExtra').length,18);
  assert.equal(canvasContext.strokes.length,3,'Revealed 3D edges must not appear as extra shadow lines');
  appTest.initHomeCheck();assert.equal(appTest.drawHomeCheck().length,12,'Reentry must reset the extra-edge reveal');
  appTest.setShadowViewCheck(faceNormal);appTest.drawHomeCheck();
  assert.equal(canvas.style.backgroundColor,'#000000','Unaligned face-axis hexagonal silhouette must be black in the actual drawing path');
  assert.equal(dom['scene-card'].dataset.alignment,'other','Unaligned views must clear the colored border');
  appTest.setShadowViewCheck(unaligned);appTest.drawHomeCheck();
  assert.equal(canvas.style.backgroundColor,'#000000','Small rotations away from alignment must clear the green background');
  appTest.setShadowViewCheck(g.solidPositions.a);appTest.drawHomeCheck();
  assert.equal(canvas.style.backgroundColor,'#000000','Ten-corner background must also stay black');
  assert.equal(dom['scene-card'].dataset.alignment,'ten','Ten-corner feedback must select the yellow border');
  assert.equal(canvasContext.dots.length,10,'Ten-corner silhouette hides center points');
  assert.equal(canvasContext.strokes.length,1,'Ten-corner shadows must show only the outer ring');
  assert.equal(canvasContext.strokes[0].length,11);
  const synthesisProjection=model.namespace.solidPositions.g.map((v,i)=>v-model.namespace.solidPositions.gPrime[i]);
  assert(synthesisProjection.every((v,i)=>Math.abs(v-0.18*g.solidHomeDirection[i])<1e-12));
  assert.equal(l.getPreferences().snapDistancePixels,18);
  assert.equal(l.getPreferences().stereoSeparationDegrees,4);
  assert.equal(l.getPreferences().stereoSpacingEm,29);
  l.setPreferences({stereoSpacingEm:20});await l.loadConfig();
  assert.equal(l.getPreferences().stereoSpacingEm,20);
  assert.throws(()=>l.setPreferences({stereoSpacingEm:0}));
  l.setPreferences({stereoSeparationDegrees:6.5,stereoLabelsEnabled:true});
  await l.loadConfig();
  assert.equal(l.getPreferences().stereoSeparationDegrees,6.5);
  assert.equal(l.getPreferences().stereoLabelsEnabled,true);
  assert.throws(()=>l.setPreferences({stereoSeparationDegrees:13}));
  assert.throws(()=>l.setPreferences({stereoSeparationDegrees:'4'}));
  l.setPreferences({snapDistancePixels:42,snapEnabled:false});
  assert.equal(JSON.parse(stored).preferences.snapDistancePixels,42);
  await l.loadConfig();assert.equal(l.getPreferences().snapDistancePixels,42);assert.equal(l.getPreferences().snapEnabled,false);
  const exported=l.getExportData();assert.equal(exported.preferences.snapDistancePixels,42);
  assert.equal(exported.preferences.stereoSeparationDegrees,6.5);
  assert.throws(()=>l.setPreferences({snapDistancePixels:81}));
  assert.throws(()=>l.setPreferences({snapDistancePixels:'20'}));
  assert.equal(l.getPreferences().snapDistancePixels,42);
  l.renameLabel('a', 'Origin'); assert.equal(l.getLabel('a'), 'Origin');
  assert.equal(JSON.parse(stored).labels.a, 'Origin');
  const camera = {position: [0,0,8], target: [0,0,0]};
  l.saveSlice('Front', camera); assert.equal(l.getSlices().length, 1);
  const id = l.getSlices()[0].id;
  l.renameSlice(id, 'Renamed'); assert.equal(l.getSlices()[0].name, 'Renamed');
  await l.loadConfig(); assert.equal(l.getLabel('a'), 'Origin'); assert.equal(l.getSlices().length, 1);
  l.deleteSlice(id); await l.loadConfig(); assert.equal(l.getSlices().length, 0);
  confirmation = false;
  await l.importConfig({text: async () => JSON.stringify({labels: defaults, slices: []})});
  assert.equal(l.getLabel('a'), 'Origin');
  assert.equal(l.getPreferences().snapDistancePixels,42,'Cancelled import must preserve preferences');
  confirmation = true;
  await l.importConfig({text:async()=>JSON.stringify(exported)});
  assert.equal(l.getPreferences().snapDistancePixels,42);
  assert.equal(l.getPreferences().snapEnabled,false);
  assert.equal(l.getPreferences().stereoSeparationDegrees,6.5);
  await assert.rejects(l.importConfig({text:async()=>JSON.stringify({...exported,preferences:{snapDistancePixels:-5}})}));
  assert.equal(l.getPreferences().snapDistancePixels,42,'Invalid import must preserve preferences');
  await l.importConfig({text: async () => JSON.stringify({labels: defaults, slices: []})});
  assert.equal(l.getLabel('a'), defaults.a);
  assert.equal(l.getPreferences().snapDistancePixels,18,'Legacy exports use default preferences');
  assert.equal(l.getPreferences().snapEnabled,true);
  assert.equal(l.getPreferences().stereoSeparationDegrees,4);
  assert.equal(l.getPreferences().stereoLabelsEnabled,false);
  await assert.rejects(l.importConfig({text: async () => JSON.stringify({labels: defaults, slices: [{id:'bad'}]})}));
  // Bookmarks shipped after a user's last save still appear; deleting one sticks.
  shippedSlices = earth; await l.loadConfig();
  assert.deepEqual(l.getSlices().map(s=>s.id), ['earth-85','earth-58'], 'New shipped bookmarks must reach users with saved state');
  l.deleteSlice('earth-58'); await l.loadConfig();
  assert.deepEqual(l.getSlices().map(s=>s.id), ['earth-85'], 'A deleted shipped bookmark must stay deleted');
  l.saveSlice('Rolled', {position:[0,0,8], target:[0,0,0], up:[1,0,0]});
  assert.deepEqual(l.getSlices().at(-1).camera.up, [1,0,0], 'Bookmarks must keep their up direction');
  assert.throws(()=>l.saveSlice('Bad up', {position:[0,0,8], target:[0,0,0], up:[0,0,0]}));
  shippedSlices = [];
  context.localStorage.setItem = () => {throw Error('Storage disabled');};
  l.renameLabel('b', 'Another'); assert.equal(l.getLabel('b'), 'Another');
  assert(l.persistenceMessage.includes('unavailable'));
  assert(appSource.includes('stage+direction>2')&&!appSource.includes("kind:'layer'"),'Stepper must go directly from flat to solid');
  const pageHtml=fs.readFileSync('index.html','utf8');
  assert(pageHtml.includes('id="flat-tab"')&&pageHtml.includes('>3D</button>'));
  assert(pageHtml.includes('id="tesseract-tab"')&&pageHtml.includes('>4D</button>'));
  assert(!pageHtml.includes('class="stepper"'),'Stage title strip must be removed above the canvas');

  // Phase 1: Multiverse geometry assertions
  assert.equal(g.multiverseNodes.length,8,'multiverseNodes must contain b,c,d,f + 4 primes');
  assert.equal(g.greaterOnlyNodes.length,4,'greaterOnlyNodes must contain a,e + 2 primes');
  assert(g.multiverseNodes.every(n=>['b','c','d','f'].includes(n.id.replace('Prime',''))),'multiverseNodes must only contain b/c/d/f ids');
  assert(g.greaterOnlyNodes.every(n=>['a','e'].includes(n.id.replace('Prime',''))),'greaterOnlyNodes must only contain a/e ids');
  const cubeR=Math.hypot(...g.cubePositions.b);
  assert(Object.values(g.cubePositions).every(p=>Math.abs(Math.hypot(...p)-cubeR)<1e-10),'All cube vertices must be equidistant from origin');
  assert(Math.abs(cubeR-Math.sqrt(3))<1e-10,'Cube circumradius must be sqrt(3)');
  const outerIds4=['b','c','d','f'];
  assert(outerIds4.every(id=>g.cubePositions[id].reduce((a,v)=>a*v,1)>0),'Outer cube tetrahedron vertices must have xyz product +1');
  assert(outerIds4.every(id=>g.cubePositions[`${id}Prime`].reduce((a,v)=>a*v,1)<0),'Inner cube tetrahedron vertices must have xyz product -1');
  assert.equal(g.cubeEdges.length,12,'Cube must have exactly 12 edges');
  const cubeDegree=new Map(Object.keys(g.cubePositions).map(id=>[id,0]));
  for(const [a,b] of g.cubeEdges){cubeDegree.set(a,(cubeDegree.get(a)||0)+1);cubeDegree.set(b,(cubeDegree.get(b)||0)+1);}
  assert([...cubeDegree.values()].every(d=>d===3),'Every cube vertex must have degree 3');
  for(const [a,b] of g.cubeEdges){
    const pa=g.cubePositions[a],pb=g.cubePositions[b];
    assert(Math.abs(Math.hypot(...pa.map((v,i)=>v-pb[i]))-2)<1e-10,'Every cube edge must have length 2');
  }
  assert.equal(g.squareEdges.length,4,'Square must have exactly 4 edges');
  const sqIds=['d','b','c','f'];
  assert(sqIds.every(id=>g.squarePositions[id]&&g.squarePositions[`${id}Prime`]),'squarePositions must contain all 8 Multiverse node IDs');
  assert(sqIds.every(id=>g.squarePositions[id].every((v,i)=>v===g.squarePositions[`${id}Prime`][i])),'Square primes must be coincident with unprimed counterparts');
  const phi_=(1+Math.sqrt(5))/2;
  assert(g.activeNodes.every(n=>Math.abs(g.greaterVertexW[n.id]-(n.layer==='hidden'?-1/phi_:1/phi_))<1e-12),'greaterVertexW must use ±1/φ for all active nodes');
  assert(g.multiverseNodes.every(n=>g.multiverseVertexW[n.id]===(n.layer==='hidden'?-1:1)),'multiverseVertexW must use ±1 for Multiverse nodes');
  assert(Math.abs(Math.hypot(...g.cubeHomeDirection)-1)<1e-10,'cubeHomeDirection must be a unit vector');
  assert(g.cubeHomeDirection.every((v,i)=>Math.abs(v-g.cubePositions.b[i]/Math.sqrt(3))<1e-10),'cubeHomeDirection must point toward b=(1,1,1)');
  // Phase 2: Multiverse panel wiring assertions (DOM structure)
  assert(pageHtml.includes('id="mv-stage-text"'),'mv-stage-text element must exist');
  assert(pageHtml.includes('id="mv-shadow-tool"'),'mv-shadow-tool element must exist');
  assert(pageHtml.includes('id="mv-shadow"'),'mv-shadow canvas must exist');
  assert(pageHtml.includes('id="mv-shadow-shape"'),'mv-shadow-shape status element must exist');
  assert(pageHtml.includes('id="mv-save-angle"'),'mv-save-angle form must exist');
  assert(pageHtml.includes('id="mv-slice-name"'),'mv-slice-name input must exist');
  assert(pageHtml.includes('id="mv-bookmarks"'),'mv-bookmarks list must exist');
  assert(pageHtml.includes('id="mv-label-editor"'),'mv-label-editor element must exist');
  assert(pageHtml.includes('id="mv-status"'),'mv-status element must exist');
  assert(pageHtml.includes('id="mv-stereo-bookmarks"'),'mv-stereo-bookmarks list must exist');
  assert(pageHtml.includes('id="mv-stereo-bookmarks-empty"'),'mv-stereo-bookmarks-empty element must exist');
  console.log('PASS: stereo camera ordering, vertical alignment, paired rendering and per-eye occlusion; border feedback, geometry, fold order, shadow triangles, reveal, saved preferences and bookmarks; fourth-dimension rotation/projection and g/gPrime separation.');
  console.log('PASS: Fields — 0 : 1 : φ profiles, felt-field cycle, 1/2/2 branches by tier, opposite routes, narrative, home view, field names.');
  console.log('PASS: Forces — 6/4/2 constituents and primes, bound/separated layouts, regular forms, force names, narrative, tab.');
  console.log('PASS: Helix — slice starts as the flat figure, radii hold, whole turns return, twins meet every half turn, tabs in both worlds.');
  console.log('PASS: Multiverse geometry — cube positions, edges, square, node sets, w-values, home direction.');
  console.log('PASS: Multiverse panel — stage text, shadow tool, save-angle form, bookmarks, label editor all present.');
  console.log('Edge counts:', counts);
}
run().catch(error => {console.error(error); process.exitCode = 1;});

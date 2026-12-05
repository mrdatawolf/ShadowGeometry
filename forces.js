import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {activeNodes,vertexColors,solidPositions,icosahedronEdges,getOccludedVertexIds,constituents,forceColors,forceLayout} from './geometry.js';
import {getLabel,subscribe} from './labels.js';

const vector=a=>new THREE.Vector3(...a);
const shapeNames={pair:'a bound pair',tetrahedron:'a tetrahedron',hexagon:'a hexagon'};
const shapeEchoes={
  pair:'Two forces on one line: the same shape as a duality axis, a point and its twin.',
  tetrahedron:'Four forces, each touching the other three: half of the Multiverse cube, folded inside one point.',
  hexagon:'Six forces in a ring: the Greater hexagon again, one level down.'
};
// Slightly off-axis, so a tetrahedron never hides a force behind another.
export const forcesHomeDirection=new THREE.Vector3(0.38,0.3,1).normalize().toArray();
const FOCUS_RADIUS=1.6,SOLID_RADIUS=0.34;

// Text for the side panel. Pure, so verify.cjs can check it without a browser.
export function forceNarrative(id,separation,label=getLabel){
  const c=constituents[id],V=label(id);
  if(!c)return {title:V,subtitle:'Forces unknown',known:false,count:1,paragraphs:[
    `No one has separated ${V}. As far as anyone can tell it is a single point, and it stays one at any separation.`,
    'If its forces are ever found, it will open here like the others.']};
  const n=c.ids.length,names=c.ids.map(label),layout=forceLayout(id,separation);
  const paragraphs=[`${V} is made of ${n} forces. Bound together they sit on one spot, so in the normal world ${V} looks like a single point.`];
  if(separation<=0)paragraphs.push('Move the slider to pull them apart. It is now known that they can be separated.');
  else if(layout.growth<=0)paragraphs.push(`The forces are coming apart: ${names.join(', ')}. The lines back to the center are what still binds them.`);
  else if(layout.growth<1)paragraphs.push(`The bonds have broken, and the forces are settling into ${shapeNames[c.shape]}.`);
  else paragraphs.push(`Fully separated, the ${n} forces stand as ${shapeNames[c.shape]}: ${names.join(', ')}.`,shapeEchoes[c.shape]);
  return {title:V,subtitle:`${n} forces · ${shapeNames[c.shape]}`,known:true,count:n,paragraphs};
}

export class ForcesViewer{
  constructor(viewport,{labelsContainer,onSelect,onSeparation}={}){
    this.viewport=viewport;this.onSelect=onSelect;this.onSeparation=onSeparation;
    this.active=false;this.selected='e';this.separation=0;this.wholeSolid=false;this.tween=null;
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#000000');
    this.camera=new THREE.OrthographicCamera(-4,4,3,-3,0.01,100);
    this.renderer=new THREE.WebGLRenderer({antialias:true});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    this.renderer.domElement.setAttribute('aria-label','An element’s constituent forces, from bound to separated');
    viewport.append(this.renderer.domElement);
    this.controls=new OrbitControls(this.camera,this.renderer.domElement);
    this.controls.enableDamping=true;this.controls.enablePan=false;this.controls.enableZoom=false;this.controls.enabled=false;
    this.solidLines=new THREE.Group();this.scene.add(this.solidLines);
    for(const [a,b] of icosahedronEdges)this.solidLines.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([vector(solidPositions[a]),vector(solidPositions[b])]),new THREE.LineBasicMaterial({color:'#2c3546'})));
    const sphere=new THREE.SphereGeometry(1,20,14);
    const span=(color,className='point-label')=>{const el=document.createElement('span');el.className=className;el.style.color=color;labelsContainer.append(el);return el;};
    // Every element gets a single point; known ones also get a cluster of forces.
    this.elements=new Map();
    for(const {id} of activeNodes){
      const color=vertexColors[id],group=new THREE.Group();this.scene.add(group);
      const point=new THREE.Mesh(sphere,new THREE.MeshBasicMaterial({color,transparent:true}));point.userData.select=id;group.add(point);
      const entry={group,point,label:span(color),forces:[]};
      const c=constituents[id];
      if(c){
        for(const forceId of c.ids){
          const mesh=new THREE.Mesh(sphere,new THREE.MeshBasicMaterial({color:forceColors[forceId]}));mesh.userData.select=id;group.add(mesh);
          entry.forces.push({id:forceId,mesh,label:span(forceColors[forceId],'point-label force-label')});
        }
        const segments=count=>new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(count*6),3));
        entry.form=new THREE.LineSegments(segments(forceLayout(id,0).edges.length),new THREE.LineBasicMaterial({color,transparent:true}));
        entry.binding=new THREE.LineSegments(segments(c.ids.length),new THREE.LineBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false}));
        group.add(entry.form,entry.binding);
      }
      this.elements.set(id,entry);
    }
    this.halo=new THREE.Mesh(new THREE.SphereGeometry(1,20,14),new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:0.14,depthWrite:false}));
    this.scene.add(this.halo);
    this.reset();
    let down=null;const raycaster=new THREE.Raycaster();
    this.renderer.domElement.addEventListener('pointerdown',event=>{down=[event.clientX,event.clientY];});
    this.renderer.domElement.addEventListener('pointerup',event=>{
      if(!this.wholeSolid||!down||Math.hypot(event.clientX-down[0],event.clientY-down[1])>5)return;
      const rect=this.renderer.domElement.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2),this.camera);
      const targets=[...this.elements.values()].flatMap(e=>[e.point,...e.forces.map(f=>f.mesh)]).filter(m=>m.visible);
      const hit=raycaster.intersectObjects(targets)[0];
      if(hit)this.onSelect?.(hit.object.userData.select);
    });
    this.unsubscribe=subscribe(()=>this.refreshLabels());this.refreshLabels();
    this.update();
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(viewport);
    this.renderer.setAnimationLoop(time=>{if(this.active)this.frame(time);});
  }
  refreshLabels(){for(const [id,e] of this.elements){e.label.textContent=getLabel(id);for(const f of e.forces)f.label.textContent=getLabel(f.id);}}
  setActive(active){this.active=active;this.controls.enabled=active;if(active)this.resize();}
  resize(){
    const w=this.viewport.clientWidth,h=this.viewport.clientHeight;if(!w||!h)return;
    this.renderer.setSize(w,h);const halfHeight=Math.max(2.5,2.25*h/w);
    this.camera.top=halfHeight;this.camera.bottom=-halfHeight;this.camera.left=-halfHeight*w/h;this.camera.right=halfHeight*w/h;this.camera.updateProjectionMatrix();
  }
  reset(){
    this.controls.enableDamping=false;this.controls.target.set(0,0,0);this.camera.position.copy(vector(forcesHomeDirection).multiplyScalar(8));
    this.camera.up.set(0,1,0);this.camera.lookAt(0,0,0);this.controls.update();this.controls.enableDamping=true;
  }
  setSelection(id){this.selected=id;this.update();}
  setWholeSolid(on){this.wholeSolid=on;this.update();}
  setSeparation(value){this.tween=null;this.separation=value;this.update();}
  // Animate to fully bound or fully separated, reporting progress so the slider follows.
  play(){
    const from=this.separation,to=from<0.5?1:0;
    this.tween={from,to,start:null,duration:1800*Math.abs(to-from)||1};
  }
  update(){
    const focus=!this.wholeSolid,t=this.separation;
    this.solidLines.visible=!focus;
    for(const [id,e] of this.elements){
      const shown=!focus||id===this.selected;e.group.visible=shown;e.label.hidden=true;
      for(const f of e.forces)f.label.hidden=true;
      if(!shown)continue;
      e.group.position.copy(focus?new THREE.Vector3():vector(solidPositions[id]));
      const radius=focus?FOCUS_RADIUS:SOLID_RADIUS,pointSize=focus?0.2:0.095,forceSize=focus?0.11:0.05;
      const layout=forceLayout(id,t,radius);
      if(!layout){e.point.scale.setScalar(pointSize);e.point.material.opacity=1;continue;}
      // The bound point fades as the forces leave it.
      e.point.scale.setScalar(pointSize*(1+layout.spread*0.4));e.point.material.opacity=1-layout.spread;e.point.material.depthWrite=layout.spread<=0;e.point.visible=layout.spread<1;
      e.forces.forEach((f,i)=>{f.mesh.position.set(...layout.positions[i]);f.mesh.scale.setScalar(forceSize);f.mesh.visible=layout.spread>0;});
      const form=e.form.geometry.attributes.position;
      layout.edges.forEach(([a,b],i)=>{
        const p=layout.positions[a],q=layout.positions[b];
        form.setXYZ(i*2,...p);form.setXYZ(i*2+1,...p.map((v,k)=>v+(q[k]-v)*layout.growth));
      });
      form.needsUpdate=true;e.form.geometry.computeBoundingSphere();e.form.visible=layout.growth>0;e.form.material.opacity=0.35+0.65*layout.growth;
      const bind=e.binding.geometry.attributes.position;
      layout.positions.forEach((p,i)=>{bind.setXYZ(i*2,0,0,0);bind.setXYZ(i*2+1,...p);});
      bind.needsUpdate=true;e.binding.geometry.computeBoundingSphere();e.binding.visible=layout.binding>0;e.binding.material.opacity=layout.binding*0.55;
    }
    const sel=this.elements.get(this.selected);
    this.halo.visible=this.wholeSolid;
    if(sel)this.halo.position.copy(sel.group.position);
    this.halo.scale.setScalar(constituents[this.selected]?SOLID_RADIUS+0.12:0.19);
  }
  placeLabel(label,world,offset){
    const screen=world.clone().project(this.camera);label.hidden=false;
    label.style.left=`${(screen.x+1)*this.viewport.clientWidth/2}px`;
    label.style.top=`${(1-screen.y)*this.viewport.clientHeight/2-offset}px`;
  }
  frame(time){
    if(!this.viewport.clientWidth||!this.viewport.clientHeight)return;
    if(this.tween){
      this.tween.start??=time;const x=Math.min(1,(time-this.tween.start)/this.tween.duration);
      this.separation=this.tween.from+(this.tween.to-this.tween.from)*x;
      if(x>=1)this.tween=null;
      this.update();this.onSeparation?.(this.separation);
    }
    this.controls.update();this.camera.updateMatrixWorld();
    // Labels: element names on the whole solid; force names once they've spread apart in focus.
    // On the whole solid, rear element labels hide behind nearer ones, as in Fields.
    let occluded=new Set();
    if(this.wholeSolid){
      const axis=i=>new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld,i),[right,up,view]=[0,1,2].map(axis);
      occluded=getOccludedVertexIds([...this.elements].map(([id,e])=>({id,x:e.group.position.dot(right),y:e.group.position.dot(up),depth:e.group.position.dot(view)})),0.2);
    }
    for(const [id,e] of this.elements){
      if(!e.group.visible||occluded.has(id))continue;
      const separated=e.forces.length&&forceLayout(id,this.separation).spread>0.35;
      if(this.wholeSolid||!separated)this.placeLabel(e.label,e.group.position,this.wholeSolid?(e.forces.length?30:19):26);
      if(!this.wholeSolid&&separated)for(const f of e.forces)this.placeLabel(f.label,f.mesh.getWorldPosition(new THREE.Vector3()),20);
    }
    this.renderer.render(this.scene,this.camera);
  }
}

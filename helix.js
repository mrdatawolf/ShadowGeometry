import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {vertexColors} from './geometry.js';
import {getLabel,subscribe} from './labels.js';

// The flat figure travels along x and turns as it goes, so each 2D type
// traces a helix. Hidden twins turn the other way: a mirror helix that meets
// its partner every half turn, where the 2D view saw them as one point.
export const HELIX_LENGTH=12;
const SEGMENTS=360,RADIAL=8,RUNGS=48,PASS_MS=12000;
const vector=a=>new THREE.Vector3(...a);

// Pure helpers, so verify.cjs can check them without a browser.
// Each type keeps its distance and angle from the flat figure's centroid.
export function helixStrands(ids,positions){
  const cx=ids.reduce((sum,id)=>sum+positions[id][0],0)/ids.length;
  const cy=ids.reduce((sum,id)=>sum+positions[id][1],0)/ids.length;
  return ids.map(id=>{const x=positions[id][0]-cx,y=positions[id][1]-cy;return {id,radius:Math.hypot(x,y),angle:Math.atan2(y,x)};});
}
// progress runs 0→1 along the axis. hand=-1 is the twin's mirror helix.
// Seen from the start of the axis, flat x is screen right and flat y is up,
// so at progress 0 the slice is exactly the 2D figure.
export function helixPoint({radius,angle},progress,turns,hand=1){
  const a=angle+hand*2*Math.PI*turns*progress;
  return [(progress-0.5)*HELIX_LENGTH,radius*Math.sin(a),radius*Math.cos(a)];
}

class HelixCurve extends THREE.Curve{
  constructor(strand,turns,hand){super();this.strand=strand;this.turns=turns;this.hand=hand;}
  getPoint(t,target=new THREE.Vector3()){return target.set(...helixPoint(this.strand,t,this.turns,this.hand));}
}

export class HelixViewer{
  constructor(viewport,{ids,positions,edges,labelsContainer,ariaLabel,onProgress}={}){
    this.viewport=viewport;this.onProgress=onProgress;
    this.active=false;this.playing=true;this.speed=1;this.progress=0;this.turns=2;this.twins=true;this.last=null;
    this.strands=helixStrands(ids,positions);
    this.edges=edges;this.index=new Map(ids.map((id,i)=>[id,i]));
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#000000');
    this.camera=new THREE.OrthographicCamera(-4,4,3,-3,0.01,200);
    this.renderer=new THREE.WebGLRenderer({antialias:true});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    this.renderer.domElement.setAttribute('aria-label',ariaLabel||'The flat figure travelling through a helix');
    viewport.append(this.renderer.domElement);
    this.controls=new OrbitControls(this.camera,this.renderer.domElement);
    this.controls.enableDamping=true;this.controls.enablePan=false;this.controls.enabled=false;
    const axis=new THREE.Line(new THREE.BufferGeometry().setFromPoints([vector([-HELIX_LENGTH/2,0,0]),vector([HELIX_LENGTH/2,0,0])]),new THREE.LineBasicMaterial({color:'#2c3546'}));
    this.scene.add(axis);
    this.strandGroup=new THREE.Group();this.scene.add(this.strandGroup);
    // The moving slice: a faint circle for the plane, the 2D figure's edges, and a point per type.
    const radius=Math.max(...this.strands.map(s=>s.radius))+0.3;
    this.slice=new THREE.Group();this.scene.add(this.slice);
    const circle=new THREE.EllipseCurve(0,0,radius,radius).getPoints(64).map(p=>new THREE.Vector3(0,p.y,p.x));
    this.slice.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(circle),new THREE.LineBasicMaterial({color:'#55627a',transparent:true,opacity:0.6})));
    this.figure=edges.map(({color})=>{
      const line=new THREE.Line(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3)),new THREE.LineBasicMaterial({color}));
      this.scene.add(line);return line;
    });
    const sphere=new THREE.SphereGeometry(0.11,20,14);
    const span=color=>{const el=document.createElement('span');el.className='point-label';el.style.color=color;labelsContainer.append(el);return el;};
    this.points=[];
    for(const strand of this.strands)for(const [id,hand] of [[strand.id,1],[`${strand.id}Prime`,-1]]){
      const mesh=new THREE.Mesh(sphere,new THREE.MeshBasicMaterial({color:vertexColors[id]}));this.scene.add(mesh);
      this.points.push({id,hand,strand,mesh,label:span(vertexColors[id])});
    }
    this.build();this.reset();
    this.unsubscribe=subscribe(()=>this.refreshLabels());this.refreshLabels();
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(viewport);
    this.renderer.setAnimationLoop(time=>{if(this.active)this.frame(time);});
  }
  // Strand tubes and twin rungs depend on the twist, so they rebuild when it changes.
  build(){
    for(const child of [...this.strandGroup.children]){child.geometry.dispose();child.material.dispose();this.strandGroup.remove(child);}
    this.trails=[];this.twinObjects=[];
    for(const {id,hand,strand} of this.points){
      const geometry=new THREE.TubeGeometry(new HelixCurve(strand,this.turns,hand),SEGMENTS,0.035,RADIAL,false);
      const dim=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:vertexColors[id],transparent:true,opacity:0.16,depthWrite:false}));
      const trail=new THREE.Mesh(geometry.clone(),new THREE.MeshBasicMaterial({color:vertexColors[id]}));
      this.strandGroup.add(dim,trail);this.trails.push(trail);
      if(hand<0)this.twinObjects.push(dim,trail);
    }
    // Rungs join each type to its twin, like a duality axis repeated along the helix.
    const rungs=[];
    for(let i=0;i<=RUNGS;i++)for(const strand of this.strands)rungs.push(vector(helixPoint(strand,i/RUNGS,this.turns,1)),vector(helixPoint(strand,i/RUNGS,this.turns,-1)));
    const rungLines=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(rungs),new THREE.LineBasicMaterial({color:'#3a4558',transparent:true,opacity:0.5,depthWrite:false}));
    this.strandGroup.add(rungLines);this.twinObjects.push(rungLines);
    this.update();
  }
  refreshLabels(){for(const p of this.points)p.label.textContent=getLabel(p.id);}
  setActive(active){this.active=active;this.controls.enabled=active;this.last=null;if(active)this.resize();}
  resize(){
    const w=this.viewport.clientWidth,h=this.viewport.clientHeight;if(!w||!h)return;
    this.renderer.setSize(w,h);const halfWidth=HELIX_LENGTH/2+1.4,halfHeight=Math.max(2.8,halfWidth*h/w);
    this.camera.top=halfHeight;this.camera.bottom=-halfHeight;this.camera.left=-halfHeight*w/h;this.camera.right=halfHeight*w/h;this.camera.updateProjectionMatrix();
  }
  look(position,zoom){
    this.controls.enableDamping=false;this.controls.target.set(0,0,0);this.camera.position.set(...position);this.camera.zoom=zoom;this.camera.updateProjectionMatrix();
    this.camera.up.set(0,1,0);this.camera.lookAt(0,0,0);this.controls.update();this.controls.enableDamping=true;
  }
  reset(){this.look([3,6,18],1);}
  // From the start of the axis the helix collapses to circles: only the figure turning is visible.
  viewDownAxis(){this.look([-30,0,0],this.camera.top/2.6);}
  setPlaying(playing){this.playing=playing;this.last=null;}
  setSpeed(speed){this.speed=speed;}
  setProgress(progress){this.progress=progress;this.update();}
  setTurns(turns){this.turns=turns;this.build();}
  setTwins(on){this.twins=on;this.update();}
  update(){
    const drawn=Math.round(this.progress*SEGMENTS)*RADIAL*6;
    for(const trail of this.trails)trail.geometry.setDrawRange(0,drawn);
    for(const object of this.twinObjects)object.visible=this.twins;
    this.slice.position.x=(this.progress-0.5)*HELIX_LENGTH;
    for(const p of this.points){p.mesh.position.set(...helixPoint(p.strand,this.progress,this.turns,p.hand));p.mesh.visible=p.hand>0||this.twins;}
    this.edges.forEach(({from,to},i)=>{
      const a=this.figure[i].geometry.attributes.position;
      a.setXYZ(0,...helixPoint(this.strands[this.index.get(from)],this.progress,this.turns));
      a.setXYZ(1,...helixPoint(this.strands[this.index.get(to)],this.progress,this.turns));
      a.needsUpdate=true;this.figure[i].geometry.computeBoundingSphere();
    });
  }
  frame(time){
    if(!this.viewport.clientWidth||!this.viewport.clientHeight)return;
    if(this.playing&&this.speed>0&&this.last!==null){
      this.progress=(this.progress+(time-this.last)*this.speed/PASS_MS)%1;
      this.update();this.onProgress?.(this.progress);
    }
    this.last=time;
    this.controls.update();this.camera.updateMatrixWorld();
    const screen=new Map();
    for(const p of this.points){
      p.label.hidden=!p.mesh.visible;if(p.label.hidden)continue;
      const s=p.mesh.position.clone().project(this.camera),x=(s.x+1)*this.viewport.clientWidth/2,y=(1-s.y)*this.viewport.clientHeight/2;
      screen.set(p.id,[x,y]);
      // A twin sitting on its partner shares the partner's label spot; hide it there.
      const partner=p.hand<0&&screen.get(p.strand.id);
      if(partner&&Math.hypot(partner[0]-x,partner[1]-y)<14){p.label.hidden=true;continue;}
      p.label.style.left=`${x}px`;p.label.style.top=`${y-18}px`;
    }
    this.renderer.render(this.scene,this.camera);
  }
}

import * as THREE from 'three';
import {ArcballControls} from 'three/addons/controls/ArcballControls.js';

// Free rotation for every 3D view. Unlike a turntable (OrbitControls) there is
// no fixed up axis: the figure can be turned over the top, and a drag near the
// rim of the view rolls it, so any orientation, mirrored ring orders included,
// can be reached by hand. Pan stays off so the figure stays centered.
export function createControls(camera,domElement,{zoom=false,halves=false}={}){
  const controls=new ArcballControls(camera,domElement);
  controls.enablePan=false;controls.enableZoom=zoom;
  // No fling: scripted tweens and snapping need the camera to stop on release.
  controls.enableAnimations=false;controls.enableGizmos=false;
  if(halves){
    // Side-by-side stereo: each half shows the whole figure, so measure the
    // cursor from the centre of whichever half it is over, not the canvas.
    controls.getCursorNDC=function(x,y,canvas){
      const rect=canvas.getBoundingClientRect(),half=rect.width/2;
      const local=x-rect.left<half?x-rect.left:x-rect.left-half;
      return new THREE.Vector2(local/half*2-1,(rect.bottom-y)/rect.height*2-1);
    };
  }
  syncControls(controls);
  return controls;
}

// Call after code, rather than the user, moves the camera or resizes the view.
// ArcballControls turns camera.up by the camera's own rotation, so its stored
// up must be camera-space (0,1,0); the library copies the world-space up
// instead, which rolls the view wrongly once the camera starts away from home.
export function syncControls(controls){
  const camera=controls.object;
  controls.update();camera.updateMatrix();
  controls._upState.set(0,1,0);
  controls._tbRadius=controls.calculateTbRadius(camera);
  controls.updateMatrixState();
}

// After the camera frustum changes, so the rim (where drags roll) keeps its size.
export function fitControls(controls){controls._tbRadius=controls.calculateTbRadius(controls.object);}

const vector=a=>new THREE.Vector3(...a);
// A saved view without an up keeps the current roll, as near as the new
// direction allows.
function resolveUp(up,position,target,fallback){
  const view=position.clone().sub(target).normalize();
  const u=(up?vector(up):fallback.clone());
  u.addScaledVector(view,-u.dot(view));
  if(u.lengthSq()<1e-8){u.set(...(Math.abs(view.y)<0.9?[0,1,0]:[1,0,0]));u.addScaledVector(view,-u.dot(view));}
  return u.normalize();
}

// Places the camera exactly, up included.
export function setPose(camera,controls,{position,target,up}){
  const p=vector(position),t=vector(target);
  controls.target.copy(t);camera.position.copy(p);
  camera.up.copy(resolveUp(up,p,t,camera.up));camera.lookAt(t);
  syncControls(controls);
}

// Returns apply(e), e from 0 to 1, which turns the camera along the shortest
// rotation between its current pose and the saved one. Turning the whole
// orientation, not just the direction, carries roll across, and never dives
// through the figure when the two views face opposite ways.
export function poseTween(camera,controls,{position,target,up}){
  const fromTarget=controls.target.clone(),toTarget=vector(target),toPosition=vector(position);
  const fromRadius=camera.position.distanceTo(fromTarget),toRadius=toPosition.distanceTo(toTarget);
  camera.updateMatrix();
  const fromQ=camera.quaternion.clone();
  const toQ=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(toPosition,toTarget,resolveUp(up,toPosition,toTarget,camera.up)));
  return e=>{
    const q=fromQ.clone().slerp(toQ,e);
    controls.target.copy(fromTarget).lerp(toTarget,e);
    camera.quaternion.copy(q);camera.up.set(0,1,0).applyQuaternion(q);
    camera.position.copy(controls.target).addScaledVector(new THREE.Vector3(0,0,1).applyQuaternion(q),THREE.MathUtils.lerp(fromRadius,toRadius,e));
  };
}

export const getPose=(camera,controls)=>({position:camera.position.toArray(),target:controls.target.toArray(),up:camera.up.toArray()});

import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { PlaybackCue } from '../game/playback';
import type { Unit } from '../game/types';
import { cinematicEase } from '../game/motion';


export const RIG_MATERIAL_URL='/assets/rigs/materials-v2.webp';
const models=new Map<string,Promise<GLTF>>();
export function loadSkeletalModel(id:string) {
  let pending=models.get(id);if(!pending){pending=new GLTFLoader().loadAsync(`/assets/rigs/${id}.glb`).catch(e=>{models.delete(id);throw e;});models.set(id,pending);}return pending;
}
export class SkeletalActor {
 readonly root=new T.Group();readonly mixer:T.AnimationMixer;
 readonly actions=new Map<string,T.AnimationAction>();
 readonly bones:T.Bone[]=[];readonly meshes:T.SkinnedMesh[]=[];
 private materials:T.MeshStandardMaterial[]=[];private maps:T.Texture[]=[];
 private action='';private token='';private yaw=0;private initialized=false;
 private actedColor=new T.Color(0xb6bdc9);
 readonly kind:string;
 constructor(template:GLTF,atlas:T.Texture){
  this.kind=template.scene.getObjectByProperty('name','zhao_rig_v1')?'zhao':'bandit';
  this.root.name='SkeletalCharacter';const model=clone(template.scene);this.root.add(model);this.mixer=new T.AnimationMixer(model);
  const textures=new Map<number,T.Texture>();
  model.traverse(o=>{
   if(o instanceof T.Bone)this.bones.push(o);
   if(o instanceof T.SkinnedMesh){this.meshes.push(o);o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;
    const multi=Array.isArray(o.material), source=Array.isArray(o.material)?o.material:[o.material];const assigned=source.map(original=>{const m=(original as T.MeshStandardMaterial).clone();const tile=Number(m.name.split('_').at(-1));
      if([7,16,17,18,19,20,21].includes(tile))o.receiveShadow=false;
      if(tile<16){let map=textures.get(tile);if(!map){map=atlas.clone();map.repeat.set(.249,.249);map.offset.set(tile%4/4+.0005,(3-Math.floor(tile/4))/4+.0005);map.needsUpdate=true;textures.set(tile,map);this.maps.push(map);}m.map=map;m.color.setHex(0xffffff);}
      if(tile===7){m.map=null;m.color.setHex(this.kind==='zhao'?0xe7c2a4:0xc99c7d);}
      m.userData.rigBaseColor=m.color.getHex();
      m.transparent=true;m.alphaTest=.01;this.materials.push(m);return m;
    });o.material=multi?assigned:assigned[0];
   }
  });
  template.animations.forEach(c=>{const a=this.mixer.clipAction(c);a.enabled=true;a.setEffectiveWeight(0);a.play();this.actions.set(c.name,a);});
 }
 update(u:Unit,cue:PlaybackCue|null,position:{x:number;z:number},facing:{x:number;z:number},dt:number,paused:boolean,reduced:boolean,clock:number){
  const actor=cue?.actor===u.id,target=cue?.target===u.id;
  let name='idle',progress:number|undefined;
  if(cue&&actor){if(cue.kind==='move'){name=cue.progress>=.9?'guard':'walk';}else if(cue.kind==='strike'){name=cue.mode==='skill'?'skill':'attack';progress=cue.progress;}else if(cue.kind==='wait'){name='guard';}}
  if(cue&&target){if(cue.kind==='down'){name='death';progress=cue.progress;}else if(['strike','damage'].includes(cue.kind)&&cue.progress>=cue.impact-(cue.hit===false?.12:0)){name=cue.hit===false?'dodge':'hit';const start=cue.impact-(cue.hit===false?.12:0);progress=(cue.progress-start)/(1-start);if(cue.hit!==false)progress=.18+.82*progress;}}
  const token=`${name}:${cue && (actor||target) ? cue.id : 'rest'}`;
  if(token!==this.token){const old=this.actions.get(this.action),next=this.actions.get(name)!;
    if(old!==next){old?.fadeOut(reduced?0:.12);next.reset().setEffectiveWeight(1).fadeIn(reduced?0:.12);}
    else if(name!=='idle'&&name!=='walk')next.reset().setEffectiveWeight(1);
    next.setLoop(name==='idle'||name==='walk'?T.LoopRepeat:T.LoopOnce,name==='idle'||name==='walk'?Infinity:1);next.clampWhenFinished=true;next.play();this.action=name;this.token=token;
  }
  if(!paused)this.mixer.update(dt);
  const current=this.actions.get(name)!;
  if(progress!==undefined)current.time=T.MathUtils.clamp(progress,0,.99999)*current.getClip().duration;
  else if(name==='walk'&&cue)current.time=(cue.progress*cue.duration/1000)%current.getClip().duration;
  else if(name==='idle')current.time=clock%current.getClip().duration;
  this.mixer.update(0);
  this.supportGrip(name,progress??0);
  const desired=Math.atan2(facing.x,facing.z);
  if(!paused){let delta=Math.atan2(Math.sin(desired-this.yaw),Math.cos(desired-this.yaw));this.yaw+=delta*(this.initialized&&!reduced?1-Math.exp(-dt*14):1);this.initialized=true;}
  this.root.position.set(position.x,0,position.z);this.root.rotation.y=this.yaw;
  this.plantFeet();
  const down=cue&&target&&cue.kind==='down';const visible=u.hp>0||target&&['strike','damage','down'].includes(cue?.kind??'');
  this.root.visible=!!visible&&!u.escaped;
  const opacity=down?1-cinematicEase((cue.progress-.65)/.35):1;
  this.materials.forEach(m=>{m.opacity=opacity;m.color.setHex(m.userData.rigBaseColor as number);if(u.acted&&!cue?.duel)m.color.multiply(this.actedColor);});
 }
 /** Absolute sampling makes scrubbing reproducible, including backwards seeks. */
 samplePose(name:string,progress:number){
  this.mixer.stopAllAction();
  const action=this.actions.get(name)??this.actions.get('idle')!;
  action.reset().setEffectiveWeight(1).setLoop(T.LoopOnce,1).play();action.clampWhenFinished=true;
  action.time=T.MathUtils.clamp(progress,0,.99999)*action.getClip().duration;
  this.mixer.update(0);this.action=name;this.token='';this.supportGrip(name,progress);
 }
 /** The spear support hand follows a point on the shaft, in world space. */
 private supportGrip(name:string,progress:number){
  if(this.kind==='bandit'&&['attack','skill'].includes(name)){
   this.root.updateMatrixWorld(true);const weapon=this.bones.find(b=>b.name==='HandR')!;
   const root=this.bones.find(b=>b.name==='Root')!,origin=weapon.getWorldPosition(new T.Vector3());
   const aim=root.localToWorld(new T.Vector3(0,1.35,1.65)).sub(origin).normalize();
   const wind=cinematicEase(progress/.25)*(1-cinematicEase((progress-.36)/.17)),follow=cinematicEase((progress-.53)/.18)*(1-cinematicEase((progress-.75)/.25));
   const orientation=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),aim).multiply(new T.Quaternion().setFromEuler(new T.Euler(-.8*wind,-1.1*wind+.8*follow,0)));
   weapon.quaternion.copy(weapon.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(orientation));this.root.updateMatrixWorld(true);return;
  }
  if(this.kind!=='zhao'||!['idle','guard','attack','skill'].includes(name))return;
  this.root.updateMatrixWorld(true);
  const find=(name:string)=>this.bones.find(b=>b.name===name)!;
  const root=find('Root'),weapon=find('HandR');
  const striking=name==='attack'||name==='skill',p=progress;
  const wind=striking?cinematicEase(p/.3)*(1-cinematicEase((p-.36)/.17)):0;
  const contact=striking?(p<.53?cinematicEase((p-.36)/.17):1-cinematicEase((p-.61)/.39)):0;
  const grip=new T.Vector3(.03+.09*wind-.07*contact,1.31+(name==='skill'?.2:.04)*wind+.02*contact,.1-.22*wind+.14*contact);
  const solve=(side:string,goal:T.Vector3,poleVector:T.Vector3)=>{
  const shoulder=find(`UpperArm${side}`),elbow=find(`Forearm${side}`),hand=find(`Hand${side}`),a=shoulder.getWorldPosition(new T.Vector3());
  const scale=shoulder.getWorldScale(new T.Vector3()).y,l1=elbow.position.length()*scale,l2=hand.position.length()*scale;
  const axis=goal.clone().sub(a),distance=T.MathUtils.clamp(axis.length(),.025,l1+l2-.002);axis.normalize();
  const pole=poleVector.transformDirection(this.root.matrixWorld);pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  const along=(l1*l1-l2*l2+distance*distance)/(2*distance),height=Math.sqrt(Math.max(0,l1*l1-along*along));
  const bend=a.clone().addScaledVector(axis,along).addScaledVector(pole,height),end=a.clone().addScaledVector(axis,distance);
  const align=(bone:T.Bone,to:T.Vector3)=>{const local=bone.parent!.worldToLocal(to.clone()).sub(bone.position).normalize();bone.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),local);this.root.updateMatrixWorld(true);};
  align(shoulder,bend);align(elbow,end);
  return hand;
  };
  solve('R',root.localToWorld(grip),new T.Vector3(1,-.4,-.3));
  const orientation=this.root.getWorldQuaternion(new T.Quaternion()).multiply(new T.Quaternion().setFromEuler(new T.Euler(-.035-.185*wind,-.22*wind,0)));
  weapon.quaternion.copy(weapon.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(orientation));this.root.updateMatrixWorld(true);
  const hand=solve('L',weapon.localToWorld(new T.Vector3(0,0,.24)),new T.Vector3(-1,-.4,0));
  hand.quaternion.copy(hand.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(orientation));
  this.root.updateMatrixWorld(true);
 }
 plantFeet(){
  this.root.updateMatrixWorld(true);
  const point=new T.Vector3(),scale=new T.Vector3();let lowest=Infinity;
  for(const name of ['FootL','FootR']){const b=this.bones.find(b=>b.name===name);if(b){b.getWorldPosition(point);b.getWorldScale(scale);lowest=Math.min(lowest,point.y-.085*scale.y);}}
  if(Number.isFinite(lowest)){this.root.position.y-=lowest;this.root.updateMatrixWorld(true);}
 }
 dispose(){this.mixer.stopAllAction();this.mixer.uncacheRoot(this.mixer.getRoot());this.materials.forEach(m=>m.dispose());this.maps.forEach(m=>m.dispose());this.root.traverse(o=>{if(o instanceof T.SkinnedMesh)o.skeleton.dispose();});this.root.removeFromParent();}
}

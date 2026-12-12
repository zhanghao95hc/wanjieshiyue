import { describe,it,expect } from 'vitest';
import * as T from 'three';
import { authorCharacter, RIG_ACTIONS } from '../src/scene/rig-source';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SkeletalActor } from '../src/scene/SkeletalActor';
import { createBattle } from '../src/game/battle';
import { newCampaign } from '../src/game/campaign';

describe('authored skeletal pilot characters',()=>{
 it('keeps the support hand on the spear and the point at torso height during contact',async()=>{
  const bytes=readFileSync('public/assets/rigs/zhao.glb'),gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const r=new SkeletalActor(gltf,new T.Texture());expect(r.kind).toBe('zhao');
  r.root.rotation.y=1.2;r.root.position.set(-2,0,3);
  for(const clip of ['guard','attack','skill'])for(const p of [0,.25,.53,.8,1]){r.samplePose(clip,p);r.root.updateMatrixWorld(true);const hand=r.bones.find(b=>b.name==='HandR')!,left=r.bones.find(b=>b.name==='HandL')!.getWorldPosition(new T.Vector3()),grip=hand.localToWorld(new T.Vector3(0,0,.24)),tip=hand.localToWorld(new T.Vector3(0,-.06,1.62)),base=hand.localToWorld(new T.Vector3(0,-.06,0));
   expect(left.distanceTo(grip)).toBeLessThan(.025);
   if(p===.53)expect(Math.abs(tip.y-base.y)).toBeLessThan(.15);
  }r.dispose();
 });
 it('restores the same pose after a backwards seek across unrelated clips',async()=>{
  const bytes=readFileSync('public/assets/rigs/bandit.glb'),gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const r=new SkeletalActor(gltf,new T.Texture());r.samplePose('attack',.53);const before=r.bones.map(b=>b.quaternion.clone().normalize());r.samplePose('death',.99);r.samplePose('walk',.3);r.samplePose('attack',.53);r.bones.forEach((b,i)=>expect(b.quaternion.clone().normalize().angleTo(before[i])).toBeLessThan(.00001));
  const weapon=r.bones.find(b=>b.name==='HandR')!,origin=weapon.getWorldPosition(new T.Vector3()),tip=weapon.localToWorld(new T.Vector3(0,0,1)),aim=r.bones.find(b=>b.name==='Root')!.localToWorld(new T.Vector3(0,1.35,1.65)).sub(origin).normalize();expect(tip.sub(origin).normalize().dot(aim)).toBeGreaterThan(.999);r.dispose();
 });
 it('loads exported skins with drawable materials and independent cloned bones',async()=>{
  const bytes=readFileSync('public/assets/rigs/zhao.glb');
  const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const a=new SkeletalActor(gltf,new T.Texture()),b=new SkeletalActor(gltf,new T.Texture());
  expect(a.bones).toHaveLength(23);expect(a.bones[0]).not.toBe(b.bones[0]);expect(a.meshes.length).toBeLessThanOrEqual(24);
  for(const mesh of a.meshes)expect(!Array.isArray(mesh.material)||mesh.geometry.groups.length>0).toBe(true);
  for(const mesh of a.meshes){const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];for(const mat of mats)if(Number(mat.name.split('_').at(-1))>=16)expect((mat as T.MeshStandardMaterial).map).toBeNull();}
  expect(a.actions.size).toBe(8);a.dispose();b.dispose();
 });
 it('retains skin and iris colors after normal gameplay updates and restores them after acted tint',async()=>{
  const bytes=readFileSync('public/assets/rigs/zhao.glb'),gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const r=new SkeletalActor(gltf,new T.Texture()),battle=createBattle(newCampaign(),'training'),u=battle.units.find(u=>u.id==='zhao')!;
  const materials=r.meshes.flatMap(m=>Array.isArray(m.material)?m.material:[m.material]) as T.MeshStandardMaterial[],iris=materials.find(m=>m.name==='RigMaterial_17')!,skin=materials.find(m=>m.name==='RigMaterial_7')!,original=iris.color.getHex();
  r.update(u,null,{x:0,z:0},{x:1,z:0},.016,false,false,0);expect(iris.color.getHex()).toBe(original);expect(skin.map).toBeNull();expect(skin.color.getHex()).not.toBe(0xffffff);
  r.update({...u,acted:true},null,{x:0,z:0},{x:1,z:0},.016,false,false,0);expect(iris.color.getHex()).not.toBe(original);
  r.update(u,null,{x:0,z:0},{x:1,z:0},.016,false,false,0);expect(iris.color.getHex()).toBe(original);r.dispose();
 });
 it('samples real hit/death clips without changing gameplay state and freezes during pause',async()=>{
  const bytes=readFileSync('public/assets/rigs/bandit.glb'),gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const r=new SkeletalActor(gltf,new T.Texture()),battle=createBattle(newCampaign(),'training'),u=battle.units.find(u=>u.id==='e1')!,original=structuredClone(u);
  const cue={id:'hit',kind:'strike' as const,actor:'zhao',target:u.id,impact:.53,progress:.7,label:'',detail:'',before:battle,after:battle,duration:1550,hit:true};
  r.update(u,cue,{x:0,z:0},{x:-1,z:0},.016,false,false,0);expect(r.actions.get('hit')!.getEffectiveWeight()).toBeGreaterThanOrEqual(0);
  const time=r.mixer.time;r.update(u,cue,{x:0,z:0},{x:-1,z:0},.1,true,false,0);expect(r.mixer.time).toBe(time);expect(u).toEqual(original);
  const dead={...u,hp:0};r.update(dead,{...cue,kind:'down',progress:.9},{x:0,z:0},{x:-1,z:0},.016,false,false,0);expect(r.root.visible).toBe(true);
  for(let i=0;i<12;i++)r.update(dead,{...cue,kind:'down',progress:.9},{x:0,z:0},{x:-1,z:0},.016,false,false,0);
  expect(r.bones.find(b=>b.name==='Root')!.position.y).toBeLessThan(-.2);
  const material=r.meshes[0].material as T.MeshStandardMaterial;expect(material.opacity).toBeLessThan(1);r.update(dead,null,{x:0,z:0},{x:-1,z:0},.016,false,false,0);expect(r.root.visible).toBe(false);r.dispose();
 });
 for(const kind of ['zhao','bandit'] as const){
  it(`${kind}: exports a real skin and all authored actions`,()=>{
   const bytes=readFileSync(`public/assets/rigs/${kind}.glb`);expect(bytes.toString('utf-8',0,4)).toBe('glTF');
   const length=bytes.readUInt32LE(12), json=JSON.parse(bytes.toString('utf-8',20,20+length));
   expect(json.skins[0].joints).toHaveLength(23);expect(json.animations.map((a:{name:string})=>a.name).sort()).toEqual([...RIG_ACTIONS].sort());
   expect(json.meshes[0].primitives.every((p:{attributes:Record<string,number>})=>p.attributes.JOINTS_0!==undefined&&p.attributes.WEIGHTS_0!==undefined)).toBe(true);
  });
  it(`${kind}: normalized weights, real vertex deformation and fixed bind-pose scale`,()=>{
   const r=authorCharacter(kind), w=r.mesh.geometry.getAttribute('skinWeight');
   expect(r.mesh.geometry.index).not.toBeNull();
   const uv=r.mesh.geometry.getAttribute('uv');for(let i=0;i<uv.count;i++){expect(uv.getX(i)).toBeGreaterThanOrEqual(0);expect(uv.getX(i)).toBeLessThanOrEqual(1);expect(uv.getY(i)).toBeGreaterThanOrEqual(0);expect(uv.getY(i)).toBeLessThanOrEqual(1);}
   for(let i=0;i<w.count;i++)expect(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)).toBeCloseTo(1,5);
   const box=new T.Box3().setFromBufferAttribute(r.mesh.geometry.getAttribute('position') as T.BufferAttribute);expect(box.min.y).toBeGreaterThan(-.03);expect(box.max.y).toBeLessThan(2.4);
   const mixer=new T.AnimationMixer(r.group), clip=r.clips.find(c=>c.name==='attack')!;
   mixer.clipAction(clip).play();mixer.setTime(.05);r.group.updateMatrixWorld(true);r.skeleton.update();
   const before=r.mesh.getVertexPosition(500,new T.Vector3()).clone();
   mixer.setTime(.82);r.group.updateMatrixWorld(true);r.skeleton.update();
   const after=r.mesh.getVertexPosition(500,new T.Vector3());expect(before.distanceTo(after)).toBeGreaterThan(.01);
   expect(r.skeleton.bones.find(b=>b.name==='HandR')!.quaternion.equals(new T.Quaternion())).toBe(false);
   mixer.stopAllAction();mixer.uncacheRoot(r.group);r.mesh.geometry.dispose();(r.mesh.material as T.Material[]).forEach(m=>m.dispose());r.skeleton.dispose();
  });
 }
});

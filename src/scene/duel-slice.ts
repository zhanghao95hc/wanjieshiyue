import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SkeletalActor, loadSkeletalModel, RIG_MATERIAL_URL } from './SkeletalActor';
import { SCENARIOS, duelDuration, duelMarks, sampleDuel } from './duel-timeline';
import type { DuelScenario, Fighter } from './duel-timeline';
import './duel-slice.css';

const el=<E extends HTMLElement>(id:string)=>document.getElementById(id) as E;
const view=el<HTMLDivElement>('viewport'),status=el<HTMLSpanElement>('status'),seek=el<HTMLInputElement>('seek'),play=el<HTMLButtonElement>('play');
const cameraSelect=el<HTMLSelectElement>('camera'),speed=el<HTMLSelectElement>('speed'),loop=el<HTMLInputElement>('loop'),bonesCheck=el<HTMLInputElement>('bones');
let scenario:DuelScenario='exchange',time=0,playing=true,last=performance.now();
let renderer:T.WebGLRenderer|undefined,rigs:Record<Fighter,SkeletalActor>|undefined;
const scene=new T.Scene();scene.background=new T.Color('#2b3b47');scene.fog=new T.Fog('#2b3b47',15,32);
const camera=new T.PerspectiveCamera(36,1,.1,60);camera.position.set(4.8,3.3,7.3);
const helpers:T.SkeletonHelper[]=[],markers:Record<string,T.Mesh>={},directions:Record<string,T.ArrowHelper>={};
let controls:OrbitControls;
const names:Record<string,string>={idle:'待机呼吸',guard:'持械戒备',walk:'前进步态',attack:'普通攻击',skill:'破阵突刺',hit:'命中受击',dodge:'侧身闪避',death:'跪倒退场'};
const phases=el<HTMLElement>('phase'),zhaoLabel=el<HTMLElement>('label-zhao'),banditLabel=el<HTMLElement>('label-bandit');
let spark:T.Sprite;

function setPlaying(value:boolean){playing=value;play.textContent=value?'Ⅱ 暂停':'▶ 继续';play.setAttribute('aria-label',value?'暂停':'继续');}
function choose(value:DuelScenario){scenario=value;time=0;setPlaying(true);seek.max=String(duelDuration(scenario));el('scene-title').textContent=SCENARIOS[scenario].name;el('note').textContent=SCENARIOS[scenario].note;
 document.querySelectorAll<HTMLButtonElement>('#scenarios button').forEach(b=>{b.classList.toggle('active',b.dataset.scenario===value);b.setAttribute('aria-pressed',String(b.dataset.scenario===value));});
 const marks=duelMarks(scenario);el('marks').replaceChildren(...marks.map(m=>{const b=document.createElement('button');b.textContent=m.label.split(' · ')[0];b.title=`${m.time.toFixed(2)}s · ${m.label}`;b.style.left=`${m.time/duelDuration(scenario)*100}%`;b.onclick=()=>{time=m.time;setPlaying(false);};return b;}));
}
for(const [id,data] of Object.entries(SCENARIOS)){const button=document.createElement('button');button.textContent=data.name;button.dataset.scenario=id;button.onclick=()=>choose(id as DuelScenario);el('scenarios').append(button);}
choose(scenario);play.onclick=()=>setPlaying(!playing);el('restart').onclick=()=>{time=0;setPlaying(true);};
const step=(delta:number)=>{setPlaying(false);time=T.MathUtils.clamp(time+delta/30,0,duelDuration(scenario));};
el('prev').onclick=()=>step(-1);el('next').onclick=()=>step(1);seek.oninput=()=>{time=Number(seek.value);setPlaying(false);};
el('retry').onclick=()=>location.reload();
addEventListener('keydown',e=>{if((e.target as HTMLElement).matches('input,select,a'))return;if(e.code==='Space'){e.preventDefault();setPlaying(!playing);}if(e.code==='ArrowLeft'){e.preventDefault();step(-1);}if(e.code==='ArrowRight'){e.preventDefault();step(1);}if(e.code==='KeyR'){time=0;setPlaying(true);}});

function material(color:number,metalness=0){return new T.MeshStandardMaterial({color,roughness:.88,metalness});}
function block(x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material){const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat);mesh.position.set(x,y+h/2,z);mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);return mesh;}
function buildStage(){
 scene.add(new T.HemisphereLight(0xd9ebff,0x4e4b40,2.4));
 const sun=new T.DirectionalLight(0xffe8c4,3.1);sun.position.set(-3,7,4);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-7,right:7,top:6,bottom:-6,near:.5,far:25});sun.shadow.bias=-.0003;sun.shadow.normalBias=.025;scene.add(sun);
 const rim=new T.DirectionalLight(0x8ebde2,2.3);rim.position.set(2,4,-5);scene.add(rim);
 const stone=material(0x56636b),edge=material(0x404d57),wall=material(0x34434e);
 block(0,-.18,0,20,.16,15,edge);
 for(let x=-8;x<8;x++)for(let z=-5;z<6;z++)block(x+.5,-.028,z+.5,.985,.025,.985,material(0x657077+((x*x+z*z)%3)*0x020202));
 const ring=new T.Mesh(new T.RingGeometry(3.85,3.9,120),new T.MeshBasicMaterial({color:0xb2a58a,transparent:true,opacity:.45,side:T.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.004;scene.add(ring);
 block(0,0,-5.5,17,.55,.5,wall);block(0,.55,-5.5,17,.08,.63,stone);
 for(const x of [-7,-4,4,7]){block(x,0,-5.5,.5,3.8,.5,wall);block(x,3.8,-5.5,.72,.18,.72,edge);block(x,0,-5.5,.8,.15,.8,stone);}
 for(const x of [-5.5,5.5]){const pole=new T.Mesh(new T.CylinderGeometry(.025,.025,2.8,8),material(0x8a8067,.5));pole.position.set(x,1.4,-5.2);scene.add(pole);const banner=new T.Mesh(new T.PlaneGeometry(.75,1.45,1,10),material(x<0?0x264b67:0x743f36));banner.position.set(x+.34,2,-5.15);scene.add(banner);}
 for(const [id,color] of [['zhao',0x83c6e0],['bandit',0xdf9a7b]] as const){const ring=new T.Mesh(new T.RingGeometry(.34,.36,64),new T.MeshBasicMaterial({color,transparent:true,opacity:.7,side:T.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.009;scene.add(ring);markers[id]=ring;const arrow=new T.ArrowHelper(new T.Vector3(0,0,1),new T.Vector3(),.7,color,.1,.06);arrow.visible=false;scene.add(arrow);directions[id]=arrow;}
 const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;const c=canvas.getContext('2d')!,gradient=c.createRadialGradient(64,64,0,64,64,64);gradient.addColorStop(0,'#fffcea');gradient.addColorStop(.12,'#ffda82');gradient.addColorStop(.4,'#d99a454d');gradient.addColorStop(1,'#0000');c.fillStyle=gradient;c.fillRect(0,0,128,128);const texture=new T.CanvasTexture(canvas);spark=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));scene.add(spark);
}

function shot(index:number){const beat=SCENARIOS[scenario].beats[index];return beat.kind==='strike'?new T.Vector3(beat.attacker==='zhao'?-.7:.7,2.15,6.6):new T.Vector3(4.8,3.3,7.3);}
function updateCamera(state:ReturnType<typeof sampleDuel>){
 const mode=cameraSelect.value;if(mode==='free'){controls.update();return;}
 controls.enableDamping=false;const target=new T.Vector3(0,1.1,0);let position=new T.Vector3(4.8,3.3,7.3);
 if(mode==='side')position.set(0,1.8,7.5);if(mode==='top')position.set(0,10,.001);
 if(mode==='auto'){const current=shot(state.index),previous=shot(Math.max(0,state.index-1)),t=T.MathUtils.smootherstep(time-state.start,0,.65);position=previous.lerp(current,t);}
 camera.position.copy(position);controls.target.copy(target);camera.lookAt(target);controls.update();
}
function fmt(n:number){return n.toFixed(2).padStart(5,'0');}
function draw(now:number){
 const dt=Math.max(0,Math.min(.08,(now-last)/1000));last=now;
 if(rigs&&renderer){const total=duelDuration(scenario);if(playing){time+=dt*Number(speed.value);if(time>=total){if(loop.checked)time%=total;else{time=total;setPlaying(false);}}}
  const state=sampleDuel(scenario,time);updateCamera(state);
  for(const id of ['zhao','bandit'] as const){const rig=rigs[id],pose=state.pose[id];rig.root.position.set(state.x[id],0,state.z[id]);rig.root.rotation.y=state.yaw[id];rig.samplePose(pose.clip,pose.p);rig.plantFeet();
   markers[id].position.set(state.x[id],.009,state.z[id]);el(`${id}-clip`).textContent=`${names[pose.clip]} · ${Math.round(pose.p*100)}%`;
   const hand=rig.bones.find(b=>b.name==='HandR')!,origin=hand.localToWorld(new T.Vector3(0,-.06,0)),tip=hand.localToWorld(new T.Vector3(0,-.06,id==='zhao'?1.62:1.1));directions[id].position.copy(origin);directions[id].setDirection(tip.clone().sub(origin).normalize());directions[id].setLength(origin.distanceTo(tip),.1,.05);directions[id].visible=bonesCheck.checked;
   const label=id==='zhao'?zhaoLabel:banditLabel,v=new T.Vector3(state.x[id],2.55,state.z[id]).project(camera);label.style.transform=`translate(${(v.x*.5+.5)*view.clientWidth}px,${(-v.y*.5+.5)*view.clientHeight}px) translate(-50%,-100%)`;label.hidden=v.z>1||v.z< -1;
  }
  helpers.forEach(h=>{h.visible=bonesCheck.checked;h.updateMatrixWorld(true);});
  const defender=state.beat.attacker==='zhao'?'bandit':'zhao';spark.position.set(state.x[defender]-(defender==='bandit'?.22:-.22),1.38,state.z[defender]);spark.scale.setScalar(.8*state.hit);spark.material.opacity=state.hit;spark.visible=state.hit>0;
  phases.textContent=state.beat.label;el('contact').textContent=state.contact?'命中停顿 · 65 ms':state.beat.miss?'闪避 · 无命中停顿':'—';seek.value=String(time);el('clock').textContent=fmt(time);el('duration').textContent=`/ ${fmt(total)}`;
  status.textContent=playing?'播放中 · 同步双人动作':time>=total?'片段结束 · 可拖动检查末帧':'已暂停 · 可逐帧检查';Object.assign(status.dataset,{scenario,time:String(time),playing:String(playing),beat:state.beat.kind,zhao:state.pose.zhao.clip,bandit:state.pose.bandit.clip,contact:String(state.contact)});
  renderer.render(scene,camera);
 }
 requestAnimationFrame(draw);
}
async function init(){try{
 renderer=new T.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;view.prepend(renderer.domElement);
 controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,1.1,0);controls.minDistance=3.5;controls.maxDistance=17;controls.maxPolarAngle=Math.PI*.49;controls.addEventListener('start',()=>{cameraSelect.value='free';});
 buildStage();const [zhao,bandit,atlas]=await Promise.all([loadSkeletalModel('zhao'),loadSkeletalModel('bandit'),new T.TextureLoader().loadAsync(RIG_MATERIAL_URL)]);atlas.colorSpace=T.SRGBColorSpace;rigs={zhao:new SkeletalActor(zhao,atlas),bandit:new SkeletalActor(bandit,atlas)};
 for(const rig of Object.values(rigs)){scene.add(rig.root);const helper=new T.SkeletonHelper(rig.root);helper.visible=false;scene.add(helper);helpers.push(helper);}
 const resize=()=>{renderer!.setSize(view.clientWidth,view.clientHeight);camera.aspect=view.clientWidth/view.clientHeight;camera.updateProjectionMatrix();};new ResizeObserver(resize).observe(view);resize();
 el('reset-camera').onclick=()=>{if(cameraSelect.value==='free')cameraSelect.value='wide';controls.target.set(0,1.1,0);};
 el('loading').hidden=true;last=performance.now();requestAnimationFrame(draw);
 }catch(error){console.error(error);el('loading').hidden=true;el('error').hidden=false;status.textContent='载入失败';}}
void init();

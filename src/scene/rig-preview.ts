import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SkeletalActor, loadSkeletalModel, RIG_MATERIAL_URL } from './SkeletalActor';
const renderer=new T.WebGLRenderer({antialias:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.shadowMap.enabled=true;document.body.append(renderer.domElement);
const scene=new T.Scene();scene.background=new T.Color('#263647');const camera=new T.PerspectiveCamera(38,innerWidth/innerHeight,.1,100);camera.position.set(3,2.1,5);
const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,1.15,0);controls.update();
scene.add(new T.HemisphereLight(0xe4f1ff,0x454034,2.6));const sun=new T.DirectionalLight(0xffedce,3);sun.position.set(-3,6,4);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.02;sun.shadow.bias=-.0001;Object.assign(sun.shadow.camera,{left:-4,right:4,top:4,bottom:-4,near:.1,far:25});scene.add(sun);
const floor=new T.Mesh(new T.PlaneGeometry(50,50),new T.MeshStandardMaterial({color:0x44515c,roughness:1}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor,new T.GridHelper(8,16,0x718394,0x526575));
const actor=document.querySelector<HTMLSelectElement>('#actor')!,clip=document.querySelector<HTMLSelectElement>('#clip')!,status=document.querySelector<HTMLParagraphElement>('#status')!;
const params=new URLSearchParams(location.search);if(['zhao','bandit'].includes(params.get('actor')??''))actor.value=params.get('actor')!;
const scrub=document.querySelector<HTMLInputElement>('#scrub')!;let loadId=0;
const duelLink=document.createElement('a');duelLink.href='/duel-slice.html';duelLink.textContent='双人交锋切片 →';duelLink.style.cssText='color:#ead6a6;margin-left:14px;text-decoration:none';document.querySelector('header')!.append(duelLink);
const viewSelect=document.createElement('select');viewSelect.id='detail-view';viewSelect.setAttribute('aria-label','细节观察');viewSelect.replaceChildren(new Option('全身观察','full'),new Option('面部近景','face'),new Option('服装近景','costume'));document.querySelector('header')!.append(viewSelect);
viewSelect.onchange=()=>{const face=viewSelect.value==='face',full=viewSelect.value==='full';controls.target.set(0,face?2.08:full?1.15:1.5,0);camera.position.copy(controls.target).add(new T.Vector3(full?3:face?.35:.7,full?.95:face?.015:.2,full?5:face?1.05:1.9));controls.update();};
let rig:SkeletalActor|null=null,playing=true,time=0,yaw=0,last=performance.now();
const atlas=await new T.TextureLoader().loadAsync(RIG_MATERIAL_URL);atlas.colorSpace=T.SRGBColorSpace;
async function load(){const id=++loadId;status.textContent='载入模型…';const gltf=await loadSkeletalModel(actor.value);if(id!==loadId)return;rig?.dispose();rig=new SkeletalActor(gltf,atlas);scene.add(rig.root);clip.replaceChildren(...gltf.animations.map(a=>new Option(a.name,a.name)));time=0;status.textContent=`${rig.bones.length}根骨骼 · ${rig.meshes.length}个蒙皮分组 · ${gltf.animations.length}组动作`;}
await load();if(['face','costume'].includes(params.get('view')??'')){viewSelect.value=params.get('view')!;viewSelect.dispatchEvent(new Event('change'));}actor.onchange=()=>{void load();};clip.onchange=()=>{time=0;scrub.value='0';playing=true;document.querySelector<HTMLButtonElement>('#pause')!.textContent='暂停';};document.querySelector<HTMLButtonElement>('#pause')!.onclick=()=>{playing=!playing;document.querySelector<HTMLButtonElement>('#pause')!.textContent=playing?'暂停':'继续';};document.querySelector<HTMLButtonElement>('#angle')!.onclick=()=>{yaw+=Math.PI/2;};
scrub.oninput=()=>{playing=false;time=Number(scrub.value)*(rig?.actions.get(clip.value)?.getClip().duration??1);document.querySelector<HTMLButtonElement>('#pause')!.textContent='继续';};
function tick(now:number){const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now;if(rig){
 const duration=rig.actions.get(clip.value)?.getClip().duration??1;if(playing)time=(time+dt)%duration;
 const progress=Math.min(1,time/duration);rig.root.rotation.y=yaw;rig.root.position.y=0;rig.samplePose(clip.value,progress);
 if(playing)scrub.value=String(progress);status.dataset.clip=clip.value;status.dataset.time=String(time);status.dataset.rootY=String(rig.bones.find(b=>b.name==='Root')?.position.y);rig.plantFeet();
 }controls.update();renderer.render(scene,camera);requestAnimationFrame(tick);}requestAnimationFrame(tick);
addEventListener('resize',()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();});

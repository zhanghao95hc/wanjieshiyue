import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export type RigKind = 'zhao' | 'bandit';
export const RIG_HEIGHT = 2.25;
export const RIG_ACTIONS = ['idle','walk','attack','skill','hit','dodge','death','guard'] as const;
type Pose = Record<string, [number,number,number]>;
const V = (x:number,y:number,z:number)=>new T.Vector3(x,y,z);

/** Editable model/rig source. Every costume surface is a volume, never a billboard. */
export function authorCharacter(kind: RigKind) {
  const group = new T.Group(); group.name = `${kind}_rig_v1`;
  const bones: T.Bone[] = [], index = new Map<string,number>();
  function bone(name:string,parent:string|null,x:number,y:number,z:number) {
    const b=new T.Bone(); b.name=name; b.position.set(x,y,z); index.set(name,bones.length); bones.push(b);
    if(parent)bones[index.get(parent)!].add(b); else group.add(b); return b;
  }
  bone('Root',null,0,0,0); bone('Hips','Root',0,1.02,0);
  bone('Spine','Hips',0,.2,0); bone('Chest','Spine',0,.3,0); bone('Neck','Chest',0,.28,0); bone('Head','Neck',0,.14,0);
  for(const [s,sign] of [['L',-1],['R',1]] as const) {
    bone(`UpperArm${s}`,'Chest',sign*.29,.06,0); bone(`Forearm${s}`,`UpperArm${s}`,0,-.32,0); bone(`Hand${s}`,`Forearm${s}`,0,-.29,0);
    bone(`Thigh${s}`,'Hips',sign*.13,-.04,0); bone(`Shin${s}`,`Thigh${s}`,0,-.46,0); bone(`Foot${s}`,`Shin${s}`,0,-.43,.035);
  }
  bone('CapeA','Chest',0,.12,-.16); bone('CapeB','CapeA',0,-.48,-.04); bone('CapeC','CapeB',0,-.48,0);
  bone('HairA','Head',0,.06,-.15); bone('HairB','HairA',0,-.25,-.08);
  group.updateMatrixWorld(true);
  const skeleton=new T.Skeleton(bones), geometries:T.BufferGeometry[]=[], materials:T.MeshStandardMaterial[]=[];
  const colors=[0xb6c9da,0x294a86,0xc6a45f,0x67472d,0x404a56,0x8c302d,0x25292d,0xc88f69,0x171c26,0xd9d6c6,0x56283a,0x39302a,0xa8adb2,0x543720,0x30343e,0x9eafbe,0xddd7c6,0x593b28,0x151617,0xfff3dc,0xad7064,0x573e37,0x42404a,0xb69b74];
  colors.forEach((color,i)=>{const m=new T.MeshStandardMaterial({color,roughness:[16,17,18,19].includes(i)?.32:[0,2,12,15].includes(i)?.45:.84,metalness:[0,2,4,12,15].includes(i)?.36:0,side:T.DoubleSide});m.name=`RigMaterial_${i}`;materials.push(m);});
  const position=(name:string)=>bones[index.get(name)!].getWorldPosition(new T.Vector3());
  function part(g:T.BufferGeometry,name:string,mat:number,center:T.Vector3,scale:T.Vector3,rotate=new T.Euler(),blend?:{name:string;start:number;end:number}) {
    const uv=g.getAttribute('uv');if(uv){let minU=Infinity,maxU=-Infinity,minV=Infinity,maxV=-Infinity;for(let i=0;i<uv.count;i++){minU=Math.min(minU,uv.getX(i));maxU=Math.max(maxU,uv.getX(i));minV=Math.min(minV,uv.getY(i));maxV=Math.max(maxV,uv.getY(i));}if(minU<0||maxU>1||minV<0||maxV>1)for(let i=0;i<uv.count;i++)uv.setXY(i,(uv.getX(i)-minU)/Math.max(.00001,maxU-minU),(uv.getY(i)-minV)/Math.max(.00001,maxV-minV));}
    const matrix=new T.Matrix4().compose(center,new T.Quaternion().setFromEuler(rotate),scale);g.applyMatrix4(matrix);
    const p=g.getAttribute('position'), skin:number[]=[], weights:number[]=[];
    for(let i=0;i<p.count;i++) {if(name==='Head'){const head=position('Head');p.setXYZ(i,head.x+(p.getX(i)-head.x)*.73,head.y+(p.getY(i)-head.y)*.73,head.z+(p.getZ(i)-head.z)*.73);}const w=blend?T.MathUtils.clamp((p.getY(i)-blend.start)/(blend.end-blend.start),0,1):0;skin.push(index.get(name)!,blend?index.get(blend.name)!:0,0,0);weights.push(1-w,w,0,0);}
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(skin,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    const prepared=g.index?g.toNonIndexed():g; prepared.clearGroups(); prepared.addGroup(0,prepared.getAttribute('position').count,mat);
    geometries.push(prepared); if(prepared!==g)g.dispose();
  }
  const ellipsoid=(name:string,mat:number,c:T.Vector3,scale:T.Vector3)=>part(new T.SphereGeometry(1,16,12),name,mat,c,scale);
  const sphereAt=(name:string,mat:number,offset:T.Vector3,scale:T.Vector3)=>ellipsoid(name,mat,position(name).add(offset),scale);
  const plate=(name:string,mat:number,offset:T.Vector3,scale:T.Vector3)=>part(new T.SphereGeometry(1,14,10),name,mat,position(name).add(offset),scale);
  const cylinder=(name:string,mat:number,offset:T.Vector3,rTop:number,rBottom:number,height:number)=>part(new T.CylinderGeometry(rTop,rBottom,height,14,5),name,mat,position(name).add(offset),V(1,1,1));
  const armored=kind==='zhao', armor=armored?0:3, cloth=armored?9:14;
  const line=(name:string,mat:number,points:T.Vector3[],radius=.005)=>part(new T.TubeGeometry(new T.CatmullRomCurve3(points),Math.max(8,points.length*4),radius,5,false),name,mat,position(name),V(1,1,1));
  function panel(name:string,mat:number,outline:[number,number][],z:number,depth=.015){
    const shape=new T.Shape(outline.map(([x,y])=>new T.Vector2(x,y))),g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.006,bevelThickness:.004});
    part(g,name,mat,position(name).add(V(0,0,z)),V(1,1,1));
  }
  // Tapered locks have a flowing silhouette instead of cone-shaped fringe.
  function lock(name:string,points:T.Vector3[],width:number,mat=8){
    const curve=new T.CatmullRomCurve3(points),frames=curve.computeFrenetFrames(12,false),p:number[]=[],uv:number[]=[],ix:number[]=[];
    for(let i=0;i<=12;i++){const t=i/12,c=curve.getPoint(t),r=width*Math.pow(1-t,.55)+.001;for(let j=0;j<=8;j++){const a=j/8*Math.PI*2,v=c.clone().addScaledVector(frames.normals[i],Math.cos(a)*r).addScaledVector(frames.binormals[i],Math.sin(a)*r*.55);p.push(v.x,v.y,v.z);uv.push(j/8,t);if(i<12&&j<8){const k=i*9+j;ix.push(k,k+9,k+1,k+1,k+9,k+10);}}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();part(g,name,mat,position(name),V(1,1,1));
  }
  // Torso skin bends across the waist rather than moving as a rigid box.
  part(new T.SphereGeometry(1,20,16),'Spine',cloth,V(0,1.38,0),V(.265,.34,.16),new T.Euler(),{name:'Chest',start:1.25,end:1.55});
  ellipsoid('Hips',14,V(0,1.04,0),V(.235,.19,.15));
  ellipsoid('Chest',cloth,V(0,1.52,.02),V(.26,.23,.145));
  const cuirass:[number,number][]=[[-.20,.14],[-.245,.02],[-.205,-.19],[-.125,-.26],[0,-.285],[.125,-.26],[.205,-.19],[.245,.02],[.20,.14],[.08,.10],[.07,.055],[-.07,.055],[-.08,.10]];
  panel('Chest',armor,cuirass,.135,.028);
  line('Chest',armored?2:11,cuirass.map(([x,y])=>V(x,y,.173)).concat([V(cuirass[0][0],cuirass[0][1],.173)]),.005);
  if(armored){
    panel('Chest',15,[[-.17,-.1],[-.16,-.18],[0,-.24],[.16,-.18],[.17,-.1],[0,-.13]],.175,.008);
    for(const sign of [-1,1])line('Chest',2,[V(sign*.06,.05,.18),V(sign*.08,-.025,.18),V(sign*.14,-.06,.18),V(sign*.12,-.12,.19)],.004);
    // Raised central crest and small spaced rivets, rather than huge baked motifs.
    part(new T.OctahedronGeometry(.034),'Chest',2,position('Chest').add(V(0,-.065,.19)),V(.75,1,.35));
    for(const sign of [-1,1])for(const y of [.055,-.05,-.16])sphereAt('Chest',2,V(sign*(y<-.1?.18:.216),y,.177),V(.008,.008,.005));
  }else{
    const path=[V(-.20,.13,.18),V(-.10,0,.19),V(.04,-.15,.19),V(.15,-.25,.17)];
    line('Chest',11,path,.034);for(const offset of [-.025,.025])line('Chest',23,path.map(p=>p.clone().add(V(offset,0,.031))),.002);
    panel('Chest',12,[[-.08,-.07],[-.028,-.1],[.005,-.05],[-.05,-.02]],.224,.006);
    for(let i=0;i<6;i++)sphereAt('Chest',2,V(-.17+i*.05,.1-i*.055,.218),V(.006,.006,.004));
  }
  cylinder('Hips',3,V(0,0,0),.245,.24,.1);
  part(new T.BoxGeometry(.09,.075,.035),'Hips',2,V(0,1.04,.17),V(1,1,1));
  cylinder('Neck',7,V(0,.015,0),.055,.065,.16);
  // Continuous jaw/cheek/forehead surface; eye and lip materials are untextured.
  const rings=[[-.125,.055,.06,.035],[-.10,.080,.080,.030],[-.055,.108,.094,.021],[.015,.128,.108,.012],[.075,.136,.112,.008],[.135,.133,.112,0],[.20,.109,.096,-.005],[.245,.043,.045,-.01],[.255,.001,.001,-.01]];
  const faceP:number[]=[],faceUV:number[]=[],faceI:number[]=[];
  for(let row=0;row<rings.length;row++)for(let col=0;col<=40;col++){const [y,rx,rz,cz]=rings[row],a=(col/40+.5)*Math.PI*2;faceP.push(Math.sin(a)*rx*(armored?1:y<0?1.12:1.025),y,Math.cos(a)*rz+cz);faceUV.push(col/40,row/(rings.length-1));if(row<rings.length-1&&col<40){const n=row*41+col;faceI.push(n,n+1,n+41,n+1,n+42,n+41);}}
  const face=new T.BufferGeometry();face.setAttribute('position',new T.Float32BufferAttribute(faceP,3));face.setAttribute('uv',new T.Float32BufferAttribute(faceUV,2));face.setIndex(faceI);face.computeVertexNormals();part(face,'Head',7,position('Head'),V(1,1,1));
  // Small nose bridge and softly modelled nostril wings.
  sphereAt('Head',7,V(0,.033,.122),V(.011,.033,.015));sphereAt('Head',7,V(0,.008,.140),V(.012,.009,.011));
  for(const sign of [-1,1]) {
    sphereAt('Head',7,V(sign*.132,.045,-.005),V(.024,.044,.023));
    sphereAt('Head',20,V(sign*.141,.045,.011),V(.010,.024,.005));
    sphereAt('Head',21,V(sign*.009,.003,.144),V(.003,.0018,.003));
    sphereAt('Head',16,V(sign*.057,.075,.121),V(.038,armored?.013:.010,.009));
    sphereAt('Head',17,V(sign*.055,.074,.131),V(.012,.012,.003));
    sphereAt('Head',18,V(sign*.055,.074,.134),V(.0055,.009,.002));
    sphereAt('Head',19,V(sign*.050,.079,.137),V(.0026,.0026,.001));
    const eyeX=sign*.057;
    line('Head',8,[V(eyeX-.039,.074,.124),V(eyeX,armored?.089:.085,.128),V(eyeX+.039,.076,.124)],armored?.0035:.0028);
    line('Head',20,[V(eyeX-.035,.072,.124),V(eyeX,.061,.126),V(eyeX+.035,.074,.123)],.0025);
    line('Head',8,[V(eyeX-sign*.039,armored?.116:.107,.118),V(eyeX-sign*.005,armored?.125:.115,.122),V(eyeX+sign*.033,.121,.117)],armored?.0045:.006);
  }
  line('Head',20,[V(-.034,-.043,.119),V(-.013,-.04,.127),V(0,-.042,.129),V(.014,-.04,.127),V(.034,-.043,.119)],.003);
  line('Head',7,[V(-.029,-.049,.119),V(0,-.054,.128),V(.029,-.049,.119)],.0025);
  part(new T.SphereGeometry(1,28,18,0,Math.PI*2,0,1.3),'Head',8,position('Head').add(V(0,.10,-.014)),V(.143,.176,.132));
  if(armored) {
    part(new T.SphereGeometry(1,24,16,Math.PI/2+.85,Math.PI*2-1.7,.6,1.3),'Head',8,position('Head').add(V(0,.10,-.014)),V(.142,.175,.132));
    // Swept fringe, silver forehead band and bound segmented ponytail.
    for(let i=0;i<8;i++){const x=(i-3.5)*.029;lock('Head',[V(x,.235,.02),V(x-.025,.192,.117),V(x-.043,.105+Math.abs(i-3.5)*.013,.133)],.022);}
    for(const sign of [-1,1]){lock('Head',[V(sign*.12,.18,.025),V(sign*.145,.07,.02),V(sign*.125,-.07,.075)],.025);line('Head',22,[V(sign*.10,.24,-.03),V(sign*.13,.19,.065),V(sign*.126,.12,.105)],.0018);}
    line('Head',0,[V(-.12,.155,.088),V(-.07,.161,.122),V(0,.163,.136),V(.07,.161,.122),V(.12,.155,.088)],.012);
    part(new T.OctahedronGeometry(.030),'Head',2,position('Head').add(V(0,.162,.150)),V(.85,1.2,.3));part(new T.OctahedronGeometry(.021),'Head',1,position('Head').add(V(0,.162,.160)),V(.8,1.15,.25));
    sphereAt('HairA',8,V(0,-.11,-.035),V(.07,.2,.07)); sphereAt('HairB',8,V(0,-.19,0),V(.055,.24,.055));
    cylinder('HairA',2,V(0,.02,0),.073,.073,.045);
    for(const sign of [-1,1]){line('HairA',22,[V(sign*.045,-.01,-.065),V(sign*.047,-.13,-.08),V(sign*.025,-.26,-.07)],.002);lock('HairB',[V(sign*.025,-.09,-.025),V(sign*.047,-.29,.0),V(sign*.07,-.44,.03)],.023);}
  } else {
    // Open-faced hood with a real opening and a draped cowl.
    part(new T.SphereGeometry(1,28,20,Math.PI/2+.65,Math.PI*2-1.3,0,Math.PI*.91),'Head',5,position('Head').add(V(0,.08,-.035)),V(.19,.27,.20));
    for(const sign of [-1,1]){
      const hoodEdge=(phi:number)=>Array.from({length:17},(_,i)=>{const theta=i/16*Math.PI*.91;return V(-Math.cos(phi)*Math.sin(theta)*.19,.08+Math.cos(theta)*.27,-.035+Math.sin(phi)*Math.sin(theta)*.20+.002);});
      line('Head',11,hoodEdge(Math.PI/2+sign*.65),.007);line('Head',23,hoodEdge(Math.PI/2+sign*.70),.0018);
      line('Head',8,[V(sign*.014,-.028,.132),V(sign*.04,-.04,.123),V(sign*.065,-.035,.109)],.004);
      for(let i=0;i<6;i++){const x=sign*(.014+i*.012),z=.021+.094*Math.sqrt(1-(x/.108)**2)+.003;line('Head',22,[V(x,-.062,z),V(x*.92,-.086,z-.007)],.0013);}
    }
    line('Head',20,[V(-.092,.11,.117),V(-.077,.075,.131),V(-.068,.042,.126)],.002);
  }
  for(const [s,sign] of [['L',-1],['R',1]] as const) {
    const upper=`UpperArm${s}`, fore=`Forearm${s}`, hand=`Hand${s}`, thigh=`Thigh${s}`, shin=`Shin${s}`, foot=`Foot${s}`;
    sphereAt(upper,armored?9:14,V(0,-.13,0),V(.09,.22,.095));
    for(let row=0;row<(armored?3:2);row++){
      part(new T.SphereGeometry(1,20,10,0,Math.PI*2,0,Math.PI*.61),upper,armor,position(upper).add(V(sign*.025,.025-row*.055,0)),V(.145+row*.009,.07,.15));
      line(upper,armored?2:11,[V(-.11,.01-row*.055,.10),V(0,-.025-row*.055,.147),V(.11,.01-row*.055,.10)],.004);
    }
    sphereAt(fore,armored?9:7,V(0,-.13,0),V(.065,.16,.065)); plate(fore,armor,V(0,-.12,.025),V(.078,.145,.074));
    for(const y of [-.04,-.21]){cylinder(fore,armored?2:11,V(0,y,0),.080,.080,.022);sphereAt(fore,2,V(sign*.063,y,.055),V(.009,.009,.005));}
    line(fore,armored?2:23,[V(-.052,-.055,.082),V(-.057,-.12,.096),V(-.042,-.20,.082)],.003);
    sphereAt(hand,6,V(0,-.055,.02),V(.065,.09,.045));
    for(let finger=0;finger<4;finger++)sphereAt(hand,6,V((finger-1.5)*.021,-.073,.043),V(.012,.028,.028));
    for(let knuckle=0;knuckle<3;knuckle++)sphereAt(hand,armored?0:11,V((knuckle-1)*.025,-.035,.055),V(.010,.014,.006));
    sphereAt(thigh,14,V(0,-.21,0),V(.105,.27,.115)); plate(thigh,armor,V(0,-.15,.035),V(.12,.21,.10));
    sphereAt(shin,14,V(0,-.18,0),V(.075,.24,.08)); plate(shin,armor,V(0,-.1,.045),V(.095,.19,.08));
    plate(shin,armor,V(0,.015,.075),V(.10,.085,.075));
    sphereAt(foot,11,V(0,.00,.065),V(.09,.085,.18));plate(foot,armor,V(0,.055,.09),V(.095,.045,.145));
    line(foot,armored?2:23,[V(-.07,.047,.17),V(0,.063,.222),V(.07,.047,.17)],.003);
    for(let lace=0;lace<3;lace++)line(shin,armored?2:23,[V(-.043,-.23+lace*.045,.081),V(.043,-.20+lace*.045,.083)],.0025);
    // Hanging split skirt/faulds, not a single stretched texture.
    part(new T.CylinderGeometry(.105,.15,.35,10,3, true,0,Math.PI*1.7),thigh,armored?9:3,position(thigh).add(V(0,-.12,0)),V(1,1,1));
    for(let row=0;row<3;row++){const y=-.01-row*.075;panel(thigh,armor,[[-.092,y],[-.1,y-.06],[0,y-.085],[.1,y-.06],[.092,y]],.11,.009);for(const x of [-.065,.065])sphereAt(thigh,2,V(x,y-.016,.127),V(.006,.006,.004));}
    cylinder(fore,2,V(0,-.22,0),.077,.077,.026);
  }
  // Layered sash, belt loops and distinct leather pouches remain on the pelvis.
  cylinder('Hips',armored?1:10,V(0,-.08,0),.237,.244,.075);
  for(const sign of [-1,1]){panel('Hips',11,[[sign*.10,.045],[sign*.10,-.05],[sign*.125,-.05],[sign*.125,.045]],.175,.01);
    if(!armored){panel('Hips',3,[[sign*.15,-.06],[sign*.15,-.24],[sign*.27,-.24],[sign*.27,-.06]],.12,.075);panel('Hips',11,[[sign*.15,-.06],[sign*.15,-.13],[sign*.27,-.13],[sign*.27,-.06]],.201,.008);sphereAt('Hips',2,V(sign*.21,-.11,.217),V(.009,.009,.004));}}
  // Cape is an actual double-sided skinned cloth surface with 3 deforming bones.
  const capePos:number[]=[], capeUV:number[]=[], capeSkin:number[]=[], capeWeight:number[]=[], capeIndex:number[]=[];
  for(let row=0;row<=14;row++)for(let col=0;col<=12;col++){
    const t=row/14, x=(col/12-.5)*(.52+t*.44), y=1.76-t*1.28, z=-.18-.13*Math.sin(t*Math.PI)-t*.08+Math.sin(col/12*Math.PI*8)*.025;
    capePos.push(x,y,z);capeUV.push(col/12,t);
    const b=t<.38?'CapeA':t<.76?'CapeB':'CapeC', next=b==='CapeA'?'CapeB':'CapeC', mix=b==='CapeC'?0:((t%(b==='CapeA'?.38:.38))/.38);
    capeSkin.push(index.get(b)!,index.get(next)!,0,0);capeWeight.push(1-mix,mix,0,0);
    if(row<14&&col<12){const a=row*13+col;capeIndex.push(a,a+13,a+1,a+1,a+13,a+14);}
  }
  const cape=new T.BufferGeometry();cape.setAttribute('position',new T.Float32BufferAttribute(capePos,3));cape.setAttribute('uv',new T.Float32BufferAttribute(capeUV,2));cape.setAttribute('skinIndex',new T.Uint16BufferAttribute(capeSkin,4));cape.setAttribute('skinWeight',new T.Float32BufferAttribute(capeWeight,4));cape.setIndex(capeIndex);cape.computeVertexNormals();const cg=cape.toNonIndexed();cg.addGroup(0,cg.getAttribute('position').count,armored?1:5);geometries.push(cg);cape.dispose();
  // Fine hem strips share the cape's surface formula and bone weights.
  for(const edge of ['left','right','bottom']){
    const hp:number[]=[],huv:number[]=[],hs:number[]=[],hw:number[]=[],hi:number[]=[];
    for(let i=0;i<=28;i++)for(let j=0;j<2;j++){
      const t=edge==='bottom'?.992+j*.008:i/28,width=.52+t*.44,u=edge==='bottom'?i/28:edge==='left'?j*.009/width:1-j*.009/width;
      hp.push((u-.5)*width,1.76-t*1.28,-.18-.13*Math.sin(t*Math.PI)-t*.08+Math.sin(u*Math.PI*8)*.025-.002);huv.push(u,t);
      const b=t<.38?'CapeA':t<.76?'CapeB':'CapeC',next=b==='CapeA'?'CapeB':'CapeC',mix=b==='CapeC'?0:t%.38/.38;
      hs.push(index.get(b)!,index.get(next)!,0,0);hw.push(1-mix,mix,0,0);if(i<28&&j===0){const k=i*2;hi.push(k,k+1,k+2,k+1,k+3,k+2);}
    }
    const hem=new T.BufferGeometry();hem.setAttribute('position',new T.Float32BufferAttribute(hp,3));hem.setAttribute('uv',new T.Float32BufferAttribute(huv,2));hem.setAttribute('skinIndex',new T.Uint16BufferAttribute(hs,4));hem.setAttribute('skinWeight',new T.Float32BufferAttribute(hw,4));hem.setIndex(hi);hem.computeVertexNormals();const strip=hem.toNonIndexed();strip.addGroup(0,strip.getAttribute('position').count,armored?2:11);geometries.push(strip);hem.dispose();
  }
  // Blue scarf/cowl and decorative fasteners.
  const scarfP:number[]=[],scarfUV:number[]=[],scarfI:number[]=[];
  for(let row=0;row<=10;row++)for(let col=0;col<=40;col++){const t=row/10,a=col/40*Math.PI*2,fold=Math.sin(a*3+t*8)*.009*Math.sin(t*Math.PI),y=.02-t*.156-.035*Math.max(0,Math.cos(a))*Math.sin(t*Math.PI)+fold;scarfP.push(Math.sin(a)*(.105+.08*t),y,Math.cos(a)*(.09+.08*t)+.01);scarfUV.push(col/40,t);if(row<10&&col<40){const n=row*41+col;scarfI.push(n,n+1,n+41,n+1,n+42,n+41);}}
  const scarf=new T.BufferGeometry();scarf.setAttribute('position',new T.Float32BufferAttribute(scarfP,3));scarf.setAttribute('uv',new T.Float32BufferAttribute(scarfUV,2));scarf.setIndex(scarfI);scarf.computeVertexNormals();part(scarf,'Neck',armored?1:5,position('Neck'),V(1,1,1));
  line('Neck',armored?2:23,Array.from({length:30},(_,i)=>{const a=i/29*Math.PI*2;return V(Math.sin(a)*.185,-.136,Math.cos(a)*.17+.01);}),.0015);
  for(const sign of [-1,1])sphereAt('Chest',2,V(sign*.18,.09,.145),V(.025,.025,.015));
  const bodyTop=Math.max(...geometries.map(g=>{g.computeBoundingBox();return g.boundingBox!.max.y;}));
  // Right-hand weapon remains rigidly bound to the hand, including counters.
  if(armored){
    part(new T.CylinderGeometry(.022,.022,2.25,12),'HandR',13,position('HandR').add(V(0,-.06,.10)),V(1,1,1),new T.Euler(Math.PI/2,0,0));
    for(const z of [.92,1.04])part(new T.CylinderGeometry(.034,.034,.05,12),'HandR',2,position('HandR').add(V(0,-.06,z)),V(1,1,1),new T.Euler(Math.PI/2,0,0));
    part(new T.ConeGeometry(.095,.4,4),'HandR',0,position('HandR').add(V(0,-.06,1.42)),V(.6,1,1),new T.Euler(Math.PI/2,0,0));
    part(new T.ConeGeometry(.04,.16,6),'HandR',2,position('HandR').add(V(0,-.06,-1.1)),V(1,1,1),new T.Euler(-Math.PI/2,0,0));
  } else {
    const shape=new T.Shape();shape.moveTo(-.035,0);shape.lineTo(-.025,.62);shape.quadraticCurveTo(.015,.88,.15,1.03);shape.quadraticCurveTo(.05,.69,.06,.48);shape.lineTo(.035,0);shape.closePath();
    const blade=new T.ExtrudeGeometry(shape,{depth:.025,bevelEnabled:true,bevelSize:.008,bevelThickness:.006,bevelSegments:1,steps:1});
    part(blade,'HandR',12,position('HandR').add(V(0,-.06,.09)),V(1,1,1),new T.Euler(Math.PI/2,0,0));
    part(new T.CylinderGeometry(.026,.026,.22,10),'HandR',3,position('HandR').add(V(0,-.06,-.02)),V(1,1,1),new T.Euler(Math.PI/2,0,0));
    part(new T.BoxGeometry(.22,.035,.04),'HandR',2,position('HandR').add(V(0,-.06,.10)),V(1,1,1));
  }
  geometries.sort((a,b)=>a.groups[0].materialIndex!-b.groups[0].materialIndex!);
  let geometry=mergeGeometries(geometries,false)!;geometry.clearGroups();let start=0;
  geometries.forEach(g=>{const n=g.getAttribute('position').count;const last=geometry.groups.at(-1);if(last&&last.materialIndex===g.groups[0].materialIndex)last.count+=n;else geometry.addGroup(start,n,g.groups[0].materialIndex);start+=n;g.dispose();});
  const indexed=mergeVertices(geometry,1e-5);geometry.dispose();geometry=indexed;
  group.scale.setScalar(RIG_HEIGHT/bodyTop);
  const mesh=new T.SkinnedMesh(geometry,materials);mesh.name='CharacterSkin';mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;group.add(mesh);group.updateMatrixWorld(true);mesh.bind(skeleton);
  const clips=authorClips(kind);group.animations=clips;group.userData={kind,version:2,bodyHeight:RIG_HEIGHT,bones:bones.length,source:'Project-authored geometry, skin weights and animation clips'};
  return {group,mesh,skeleton,clips};
}

function authorClips(kind:RigKind):T.AnimationClip[]{
 const spear=kind==='zhao';
 const rest:Pose={Spine:[.02,0,0],Chest:[0,0,0],Head:[0,0,0],UpperArmR:[-.65,0,-.12],ForearmR:[-.45,0,0],HandR:[0,0,0],UpperArmL:[-.28,0,.16],ForearmL:[-.6,0,0],HandL:[0,0,0],ThighL:[0,0,0],ThighR:[0,0,0],ShinL:[0,0,0],ShinR:[0,0,0],FootL:[0,0,0],FootR:[0,0,0],CapeA:[.12,0,0],CapeB:[.08,0,0],CapeC:[.05,0,0],HairA:[.1,0,0],HairB:[.12,0,0],Hips:[0,0,0]};
 const poses=(...p:Pose[])=>p.map(x=>({...rest,...x}));
 const ready:Pose={Chest:[0,-.18,0],UpperArmR:[-.75,.1,-.15],ForearmR:[-.7,0,0],HandR:[.7,0,0],UpperArmL:[-1.1,.55,.1],ForearmL:[-.5,0,0],ThighL:[-.12,0,0],ThighR:[.15,0,0]};
 const wind:Pose={Spine:[-.08,0,0],Chest:[0,-.55,0],UpperArmR:[-.45,.3,-.25],ForearmR:[-1.4,0,0],HandR:[1.5,0,0],UpperArmL:[-.8,.5,.3],ForearmL:[-.7,0,0],ThighR:[.35,0,0],ShinR:[-.3,0,0],CapeA:[.25,.13,0]};
 const contact:Pose=spear?{Spine:[.2,0,0],Chest:[.05,.35,0],UpperArmR:[-1.5,0,-.06],ForearmR:[-.05,0,0],HandR:[1.55,0,0],UpperArmL:[-1.15,.95,.1],ForearmL:[-.25,0,0],HandL:[1.3,0,0],ThighL:[-.25,0,0],ShinL:[-.1,0,0],ThighR:[.35,0,0],CapeA:[.4,0,0],CapeB:[.3,0,0]}:{Spine:[.18,0,0],Chest:[0,.65,0],UpperArmR:[-1.35,-.4,-.5],ForearmR:[-.1,0,0],HandR:[.3,0,0],UpperArmL:[-.5,0,.6],ForearmL:[-.7,0,0],CapeA:[.4,0,-.1]};
 const definitions:{name:string;duration:number;times:number[];p:Pose[];rootY?:number[];rootZ?:number[]}[]=[
 {name:'idle',duration:2.4,times:[0,.5,1],p:poses({}, {Spine:[.035,0,0],CapeB:[.13,.04,0],HairB:[.18,0,.04]}, {})},
 {name:'guard',duration:1,times:[0,1],p:poses(ready,ready)},
 {name:'walk',duration:.72,times:[0,.25,.5,.75,1],p:poses({ThighL:[-.55,0,0],ThighR:[.55,0,0],ShinR:[.6,0,0],UpperArmL:[.3,0,.14],CapeA:[.3,0,0]},{ShinL:[.6,0,0],FootR:[-.12,0,0],CapeB:[.35,0,0]},{ThighL:[.55,0,0],ThighR:[-.55,0,0],ShinL:[.6,0,0],UpperArmL:[-.65,0,.14],CapeA:[.3,0,0]},{ShinR:[.6,0,0],FootL:[-.12,0,0],CapeB:[.25,0,0]},{ThighL:[-.55,0,0],ThighR:[.55,0,0],ShinR:[.6,0,0],UpperArmL:[.3,0,.14],CapeA:[.3,0,0]}),rootY:[0,.025,0,.025,0]},
 {name:'attack',duration:1.55,times:[0,.19,.36,.53,.61,.8,1],p:poses(ready,wind,wind,contact,{...contact,Chest:[.12,spear?.4:.8,0],CapeB:[.46,0,0]}, {...ready,Chest:[0,.12,0],CapeC:[.24,0,0]},ready)},
 {name:'skill',duration:2.1,times:[0,.18,.38,.53,.61,.8,1],p:poses(ready,{...wind,Chest:[-.1,-.75,0],UpperArmR:[-1.7,.2,-.5]},{...wind,CapeA:[.5,.1,0]},{...contact,Chest:[.12,.55,0]},{...contact,Chest:[.16,.65,0],CapeB:[.5,0,0]},{...ready,CapeC:[.3,0,0]},ready)},
 {name:'hit',duration:.7,times:[0,.18,.5,1],p:poses(ready,{Spine:[-.3,0,0],Chest:[-.2,0,.08],Head:[-.2,0,0],UpperArmL:[-.5,0,.5],ThighR:[.22,0,0]}, {...ready,Spine:[-.1,0,0]},ready)},
 {name:'dodge',duration:.7,times:[0,.28,.6,1],p:poses(ready,{Spine:[-.35,0,.15],Chest:[0,-.35,0],ThighL:[-.2,0,0],ShinL:[-.4,0,0]}, {...ready,Spine:[-.15,0,0]},ready)},
 {name:'death',duration:1.2,times:[0,.24,.65,1],p:poses(ready,{Spine:[.25,0,.05],Head:[.3,0,0],ThighL:[-1,0,0],ShinL:[1.3,0,0]},{Spine:[.55,0,.08],Head:[.4,0,0],ThighL:[-1.15,0,0],ShinL:[1.7,0,0],ThighR:[.5,0,0],ShinR:[-1.7,0,0],UpperArmR:[-.4,0,-.2],ForearmR:[-.6,0,0]},{Spine:[.6,0,.08],Head:[.45,0,0],ThighL:[-1.15,0,0],ShinL:[1.7,0,0],ThighR:[.5,0,0],ShinR:[-1.7,0,0],UpperArmR:[-.4,0,-.2],ForearmR:[-.6,0,0]}),rootY:[0,-.1,-.38,-.38]},
 ];
 return definitions.map(d=>{const tracks:T.KeyframeTrack[]=[];const times=d.times.map(t=>t*d.duration);
  for(const name of Object.keys(rest)){const q:number[]=[];d.p.forEach((p,i)=>{const e=p[name]??[0,0,0];let rotation=new T.Quaternion().setFromEuler(new T.Euler(...e));
   // Keep the thrust aimed at torso height. Compensate the complete parent
   // chain rather than adding wrist angles that point the tip into the floor.
   if(spear&&name==='HandR'&&['idle','guard','attack','skill'].includes(d.name)){
    const parent=new T.Quaternion();for(const b of ['Hips','Spine','Chest','UpperArmR','ForearmR'])parent.multiply(new T.Quaternion().setFromEuler(new T.Euler(...p[b])));
    const t=d.times[i],windup=(d.name==='attack'||d.name==='skill')&&t>.1&&t<.45;
    rotation=parent.invert().multiply(new T.Quaternion().setFromEuler(new T.Euler(windup?-.22:-.035,windup?-.22:0,0)));
   }
   rotation.toArray(q,q.length);});tracks.push(new T.QuaternionKeyframeTrack(`${name}.quaternion`,times,q));}
  tracks.push(new T.VectorKeyframeTrack('Root.position',times,d.times.flatMap((_,i)=>[0,d.rootY?.[i]??0,d.rootZ?.[i]??0])));
  return new T.AnimationClip(d.name,d.duration,tracks);
 });
}

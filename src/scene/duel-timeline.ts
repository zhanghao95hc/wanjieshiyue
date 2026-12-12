export type DuelScenario='exchange'|'attack'|'counter'|'skill'|'dodge'|'death'|'walk'|'guard';
export type Fighter='zhao'|'bandit';
type Kind='ready'|'approach'|'retreat'|'strike'|'settle'|'down';
export interface DuelBeat { label:string; duration:number; kind:Kind; attacker?:Fighter; skill?:boolean; miss?:boolean }
const ready:DuelBeat={label:'对峙 · 准备',duration:1,kind:'ready'};
const attack=(attacker:Fighter,skill=false,miss=false):DuelBeat=>({label:miss?'侧身避锋':skill?'赵云 · 破阵突刺':attacker==='zhao'?'赵云 · 直刺':'截路者 · 反击横斩',duration:(skill?2.1:1.55)+(miss?0:.065),kind:'strike',attacker,skill,miss});
const settle:DuelBeat={label:'收势 · 回到戒备',duration:.8,kind:'settle'};
export const SCENARIOS:Record<DuelScenario,{name:string;note:string;beats:DuelBeat[]}>= {
 exchange:{name:'完整交锋',note:'接近 → 直刺 → 受击 → 反击 → 闪避 → 战技 → 收招',beats:[{label:'接近 · 双方移动',duration:1.6,kind:'approach'},ready,attack('zhao'),settle,attack('bandit'),settle,attack('bandit',false,true),settle,attack('zhao',true),{...settle,duration:1.4}]},
 attack:{name:'长枪直刺',note:'观察蓄力、枪尖方向、双手握持与回收',beats:[ready,attack('zhao'),settle]},
 counter:{name:'弯刀反击',note:'观察截路者重心转移、挥刀与赵云受击',beats:[ready,attack('bandit'),settle]},
 skill:{name:'破阵突刺',note:'观察大幅蓄力、命中停顿与披风滞后',beats:[ready,attack('zhao',true),settle]},
 dodge:{name:'侧身闪避',note:'弯刀掠过后恢复原位，受击与闪避分开检查',beats:[ready,attack('bandit',false,true),settle]},
 death:{name:'受击倒下',note:'单独保留倒下末帧，方便检查跪姿与地面接触',beats:[ready,attack('zhao',true),{label:'截路者 · 倒下',duration:1.2,kind:'down'},{label:'倒下末帧',duration:1.6,kind:'down'}]},
 walk:{name:'双人步态',note:'两人同一尺度、同一地面，观察转身与往返步态',beats:[{label:'前进 · 步态对照',duration:2.8,kind:'approach'},{label:'停止 · 落脚',duration:.4,kind:'settle'},{label:'转身 · 返回起点',duration:3.2,kind:'retreat'},{label:'停止 · 落脚',duration:.6,kind:'settle'}]},
 guard:{name:'待机与戒备',note:'检查呼吸、支撑脚、服装与武器握持',beats:[{...ready,duration:4}]},
};
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>{const t=clamp(v);return t*t*t*(t*(t*6-15)+10);};
export function duelDuration(s:DuelScenario){return SCENARIOS[s].beats.reduce((n,b)=>n+b.duration,0);}
export function duelMarks(s:DuelScenario){let time=0;return SCENARIOS[s].beats.map(b=>{const mark={time,label:b.label,kind:b.kind};time+=b.duration;return mark;});}
export function sampleDuel(s:DuelScenario,time:number){
 const beats=SCENARIOS[s].beats,total=duelDuration(s),t=Math.max(0,Math.min(time,total));let start=0,index=0;
 while(index<beats.length-1&&t>=start+beats[index].duration){start+=beats[index].duration;index++;}
 const beat=beats[index],local=t-start,p=clamp(local/beat.duration),attacker=beat.attacker??'zhao',defender=attacker==='zhao'?'bandit':'zhao';
 const state={beat,index,start,total,progress:p,contact:false,hit:0,pose:{zhao:{clip:'guard',p:0},bandit:{clip:'guard',p:0}},x:{zhao:-1.4,bandit:1.4},z:{zhao:0,bandit:0},yaw:{zhao:Math.PI/2,bandit:-Math.PI/2}};
 if(beat.kind==='ready'){state.pose.zhao={clip:'guard',p:p};state.pose.bandit={clip:'idle',p:(t%2.4)/2.4};}
 if(beat.kind==='approach'){
  const distance=s==='walk'?1.5:1.1,move=smooth(p);
  state.x.zhao-=distance*(1-move);state.x.bandit+=distance*(1-move);
  const strideTime=local*(s==='walk'?1:1.15);
  state.pose.zhao={clip:p>.96?'guard':'walk',p:(strideTime%.72)/.72};state.pose.bandit={clip:p>.96?'guard':'walk',p:((strideTime+.36)%.72)/.72};
 }
 if(beat.kind==='retreat'){
  const travel=smooth((p-.12)/.76),turn=smooth(p/.12)*(1-smooth((p-.88)/.12));
  state.x.zhao-=1.5*travel;state.x.bandit+=1.5*travel;state.yaw.zhao+=Math.PI*turn;state.yaw.bandit+=Math.PI*turn;
  state.pose.zhao={clip:'walk',p:(local%.72)/.72};state.pose.bandit={clip:'walk',p:((local+.36)%.72)/.72};
 }
 if(s==='walk'&&index===3){state.x.zhao-=1.5;state.x.bandit+=1.5;}
 if(beat.kind==='strike'){
  const duration=beat.skill?2.1:1.55,impact=duration*.53,hold=beat.miss?0:.065;
  const actionTime=local<impact?local:local<impact+hold?impact:local-hold;
  const a=clamp(actionTime/duration),reactionTime=Math.max(0,actionTime-impact);
  state.pose[attacker]={clip:beat.skill?'skill':'attack',p:a};
  const thrust=a<.53?smooth((a-.25)/.28):1-smooth((a-.53)/.47);
  state.x[attacker]+=(attacker==='zhao'?1:-1)*(attacker==='zhao'?.85:1.15)*thrust;
  if(actionTime>=impact||beat.miss&&actionTime>=impact-.2){state.pose[defender]={clip:beat.miss?'dodge':'hit',p:beat.miss?clamp((actionTime-impact+.2)/.9):.18+.82*clamp(reactionTime/.7)};state.contact=!beat.miss&&local<impact+hold;state.hit=beat.miss?0:1-clamp((local-impact)/.28);
   if(beat.miss)state.z[defender]=Math.sin(Math.PI*clamp((actionTime-impact+.2)/.9))*.65;
   else state.x[defender]+=(defender==='zhao'?-1:1)*Math.sin(Math.PI*clamp(reactionTime/.7))*.16;
  }
 }
 if(beat.kind==='down'){state.pose.bandit={clip:'death',p:beat.label==='倒下末帧'?1:p};}
 return state;
}

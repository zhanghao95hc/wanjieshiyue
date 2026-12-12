import { describe, it, expect } from 'vitest';
import { cinematicEase, actionTiming, attackPose, reaction, effectFrame, impactPause, strikeTravel, shotWeight } from './motion';
import { createBattle } from './battle';
import { newCampaign } from './campaign';
import type { PlaybackCue } from './playback';
const b=createBattle(newCampaign(),'training');
const cue=(progress:number, extra:Partial<PlaybackCue>={}):PlaybackCue=>({id:'test',kind:'strike',actor:'zhao',target:'e1',duration:1600,impact:.53,label:'',detail:'',before:b,after:b,progress,...extra});
describe('presentation choreography',()=>{
 it('settles camera without overshoot and reverses the same return curve',()=>{for(let i=0;i<=100;i++){const p=i/100;expect(cinematicEase(p)).toBeGreaterThanOrEqual(0);expect(cinematicEase(p)).toBeLessThanOrEqual(1);expect(shotWeight(cue(p,{kind:'camera-in'}))+shotWeight(cue(p,{kind:'camera-out'}))).toBeCloseTo(1);}expect(cinematicEase(.001)).toBeLessThan(.000001);});
 it('differentiates physical and magical timing without changing resolved state',()=>{expect(actionTiming(cue(0)).impact).toBe(.53);expect(actionTiming(cue(0,{actor:'harry'})).impact).toBe(.64);expect(actionTiming(cue(0,{actor:'natasha'})).impact).toBe(.6);expect(actionTiming(cue(0,{kind:'heal'})).impact).toBe(.58);});
 it('holds the extended pose at the exact impact and recovers to guard',()=>{expect(attackPose(cue(.53))).toBe(2);expect(attackPose(cue(.99))).toBe(3);expect(reaction(cue(1)).frame).toBe(16);expect(reaction(cue(1)).offset).toBeCloseTo(0);});
 it('reaches the lunge apex at impact and returns to the real grid centre',()=>{expect(strikeTravel(cue(.53))).toBeCloseTo(1);expect(strikeTravel(cue(0))).toBe(0);expect(strikeTravel(cue(1))).toBe(0);});
 it('changes from travel to impact frames on contact, never before',()=>{expect(effectFrame(cue(.529),true)).toBe(2);expect(effectFrame(cue(.53),true)).toBe(3);expect(effectFrame(cue(1),true)).toBe(5);});
 it('releases ranged and spell poses when the projectile leaves the hand',()=>{expect(attackPose(cue(.32,{actor:'harry',impact:.64}))).toBe(2);expect(attackPose(cue(.30,{actor:'natasha',impact:.6}))).toBe(2);expect(attackPose(cue(.30))).toBe(1);});
 it('only freezes real hits and respects reduced motion',()=>{expect(impactPause(cue(.53),false)).toBe(65);expect(impactPause(cue(.53,{critical:true}),false)).toBe(115);expect(impactPause(cue(.53,{hit:false}),false)).toBe(0);expect(impactPause(cue(.53),true)).toBe(0);});
});

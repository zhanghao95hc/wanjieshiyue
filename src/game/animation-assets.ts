import { isRecruit } from './company';
import { actorSheet, isPaintedActor, paintedPose } from './actor-art';
import type { PlaybackCue } from './playback';
import type { EffectName } from './playback';
import type { PortraitId } from './types';
import registration from './animation-registration.json';

export const ANIMATED_ACTORS = ['lan', 'harry', 'zhao', 'natasha', 'nezha', 'brun', 'bandit', 'archer', 'mage', 'wagon'] as const;
export const ACTOR_ANCHORS: Partial<Record<PortraitId, { head: number; feet: number }>> = registration.actors;
export const ACTOR_FRAME_SIZE = registration.frameSize;
export const WAGON_ANCHOR = registration.wagon;
export const EFFECT_FRAMES: Record<EffectName, { sheet: string; row: number }> = {
  slash: { sheet: 'fx-impact', row: 0 }, arrow: { sheet: 'fx-impact', row: 1 }, arcane: { sheet: 'fx-impact', row: 2 },
  disarm: { sheet: 'fx-impact', row: 3 }, root: { sheet: 'fx-impact', row: 4 }, fire: { sheet: 'fx-impact', row: 5 },
  heal: { sheet: 'fx-support', row: 0 }, shield: { sheet: 'fx-support', row: 1 }, potion: { sheet: 'fx-support', row: 2 },
  device: { sheet: 'fx-support', row: 3 }, loot: { sheet: 'fx-support', row: 4 }, portal: { sheet: 'fx-support', row: 5 },
};
export const expeditionActor = (id: string) => isPaintedActor(id) || isRecruit(id) || ['liang','hermione','eve'].includes(id);
export const animationUrl = (id:string) => isPaintedActor(id) ? actorSheet(id) : expeditionActor(id) ? `/assets/expedition/${id}.webp` : `/assets/animations/${id}.webp`;
export const spatialActorUrl = (id:string) => expeditionActor(id) || id==='wagon' ? animationUrl(id) : `/assets/spatial/${id}.webp`;
export function expeditionPose(id:string, cue:PlaybackCue|null, art=id) {
  if(isPaintedActor(art))return paintedPose(id,art,cue);
  if(!cue) return 0;
  if(cue.target===id){
    if(cue.kind==='down') return 7;
    if((cue.kind==='strike'||cue.kind==='damage') && cue.hit!==false && cue.progress>=cue.impact) return 3;
  }
  if(cue.actor!==id) return 0;
  if(cue.kind==='move') return cue.progress>.92 ? 0 : 1+Math.floor(cue.progress*cue.duration/145)%2;
  if(['strike','heal','interact'].includes(cue.kind)) return cue.progress<.3?4:cue.progress>.87?0:cue.mode==='skill'||cue.mode==='art'||cue.kind!=='strike'?6:5;
  return 0;
}
export const ANIMATION_URLS = [...ANIMATED_ACTORS, 'fx-impact', 'fx-support'].map(animationUrl);

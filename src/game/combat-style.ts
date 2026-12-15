import type { PlaybackStep } from './playback';
import type { Career, HeroId } from './types';

// Body rhythm and painted motif are independent: two archers may both draw
// and loose, but can deliver an ice field, a volley, or a binding cord.
type Rhythm = 'lunge' | 'sweep' | 'rush' | 'weight' | 'draw' | 'cast' | 'float';
export type Motif = 'pierce' | 'crescent' | 'cross' | 'fracture' | 'thunder' | 'rings'
  | 'volley' | 'feather' | 'fire' | 'vortex' | 'frost' | 'vine' | 'cord' | 'stars'
  | 'gates' | 'rampart' | 'prism' | 'lotus' | 'song' | 'rain' | 'wings' | 'tide';
export type CombatStyle = ReturnType<typeof style>;
function style(rhythm: Rhythm, motif: Motif, ink: string, edge: string, count: number,
  accent?: 'wind' | 'leaves' | 'flame') {
  return { rhythm, motif, ink: '#' + ink, edge: '#' + edge, count, accent };
}

export const signatures: Record<HeroId, CombatStyle> = {
  lan: style('sweep','wings','328eee','f8da88',5),
  zhao: style('lunge','pierce','2382ff','adfaff',3,'wind'),
  nezha: style('rush','fire','ff3821','ffd337',3,'flame'),
  natasha: style('draw','rings','ed2057','ffbd89',4),
  harry: style('cast','vortex','dc245c','ff8760',2),
  brun: style('lunge','rampart','397bda','fff2a3',5),
  liang: style('cast','gates','14bca8','bcffe0',8),
  hermione: style('cast','prism','7e6cfc','b5faff',6),
  eve: style('float','rain','408ff3','d1fcff',9),
  alu: style('draw','cord','c3792a','ffd67b',3),
  neville: style('cast','vine','269e57','d5fc7a',5),
  huang: style('draw','pierce','ec8114','fffdaa',2),
  clint: style('draw','cord','7942eb','ebbfff',2),
  yang: style('lunge','cross','446aff','ffe7a3',3),
  eir: style('float','lotus','27c78a','d6ffb2',8),
  guyan: style('weight','fracture','d47532','ffcc70',5),
  ron: style('cast','rampart','c44d34','ffed99',4),
  guanyu: style('sweep','crescent','0ea284','c6ff97',2,'leaves'),
  sam: style('draw','wings','7eb8ec','fff0c7',7),
  leizhen: style('float','thunder','4564f3','e5b8ff',3),
  skadi: style('draw','frost','2096df','c8fcff',7),
  lingcao: style('sweep','lotus','70ba49','ffdeb3',5),
  luna: style('float','stars','8071e6','fff8bc',7),
  sun: style('draw','feather','ff4b26','ffc438',5),
  matt: style('rush','cross','dc1240','ff8f74',2),
  tuxing: style('rush','cord','ba7613','fff6a7',4),
  tyr: style('sweep','rampart','38769f','ffd063',3),
  sangyu: style('float','lotus','de7a28','ffe793',6),
  lio: style('cast','fire','9b3cf2','ff9dac',5),
  zhouyu: style('cast','fire','e63111','ffac24',7,'flame'),
  cangjing: style('weight','tide','067aa9','80fff8',4),
  longji: style('float','rain','009dc5','adedff',15),
  heimdall: style('weight','rings','e68b1f','fffabb',3),
  shuodeng: style('float','stars','f89728','fff2b0',5),
  ginny: style('cast','pierce','ff3520','ffae26',4),
  zhangfei: style('weight','rings','7139bb','fbc4ff',5),
  janet: style('draw','volley','f4930a','ffff94',5),
  jiang: style('cast','gates','db7c00','fff18d',6),
  thor: style('weight','thunder','468aff','bafcff',1),
  cenfeng: style('draw','feather','168889','e9f7d9',7),
  kira: style('cast','stars','864ce2','ffdc8e',9),
  yueying: style('draw','volley','209593','ffbe62',3),
  chiqian: style('weight','cross','dd3d1e','ffb137',2),
  tianhua: style('weight','fracture','ba7629','faffff',7),
  freya: style('float','song','bf54bd','ffdd89',5),
  suiyu: style('rush','tide','0cb7be','faffae',3),
  moran: style('cast','fire','15a882','d4ff40',4),
  ganning: style('rush','crescent','1c8eb8','ffd864',3),
  yinsuo: style('draw','volley','5ba3fc','e7ffff',4),
  yunxiao: style('cast','vortex','bd6c21','fff269',4),
  freyr: style('sweep','crescent','ed9629','fff77c',4),
};

const professions: Record<Career, CombatStyle> = {
  ranger: style('draw','cord','238a6a','c4ff80',2),
  windrider: style('rush','vortex','23b9bf','dcfff5',3),
  warden: style('cast','prism','418ce4','d5fbff',4),
  marshal: style('weight','rampart','d18936','fff5a9',6),
  duelist: style('lunge','cross','df524b','ffdd88',2),
  fencer: style('rush','crescent','9c3bb6','ff91e3',3),
  scholar: style('cast','stars','6c4ccc','e4baff',6),
  tactician: style('cast','gates','494de4','ffdb99',8),
};

export function combatStyle(step: PlaybackStep) {
  if (step.secondary || (step.kind !== 'strike' && step.kind !== 'heal') || step.effect === 'potion') return;
  const actor = step.before.units.find(u => u.id === step.actor);
  if (!actor?.hero) return;
  if (step.mode === 'art' && actor.career) return professions[actor.career];
  if (step.mode === 'skill') return signatures[actor.hero];
}

// Seconds are never derived from monitor refresh rate. Release is a fraction
// of time-to-impact; the close contact and recovery clocks remain shared.
export const rhythmTiming = {
  lunge:  { duration: 1520, impact: .51, release: .71, advance: .72, hold: 76 },
  rush:   { duration: 1430, impact: .49, release: .61, advance: .82, hold: 54 },
  sweep:  { duration: 1730, impact: .55, release: .62, advance: .57, hold: 80 },
  weight: { duration: 1910, impact: .61, release: .65, advance: .49, hold: 108 },
  draw:   { duration: 1560, impact: .60, release: .57, advance: .11, hold: 48 },
  cast:   { duration: 1850, impact: .63, release: .47, advance: .14, hold: 66 },
  float:  { duration: 1780, impact: .59, release: .43, advance: .09, hold: 58 },
};
export function cadence(step: PlaybackStep) {
  const look = combatStyle(step);
  return look && rhythmTiming[look.rhythm];
}

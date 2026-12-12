import type { RecruitId } from './company';
export type HeroId = RecruitId | 'lan' | 'harry' | 'zhao' | 'natasha' | 'nezha' | 'brun' | 'hermione' | 'liang' | 'eve';
export type PortraitId = HeroId | 'bandit' | 'archer' | 'mage' | 'wagon';
export type FinalMission = 'testimony' | 'warrant';
export type ExpeditionMission = 'foundry' | 'kiln' | 'beacon';
export type Battalion = 'engineers' | 'medics';
export type HeatPriority = 'ward' | 'pump';
export interface Expedition { mission: ExpeditionMission; party: HeroId[]; corps: Battalion; priority: HeatPriority; lesson?: HeroId; drills?: Partial<Record<ExpeditionMission, 'signal'|'shelter'>> }
export interface FieldOrders {
  corps: Battalion; charges: number; priority: HeatPriority; opened: string[]; held: number;
  staged?: true; carrier?: string; pushed?: number;
}
export type MissionId = ExpeditionMission | 'training' | 'bridge' | FinalMission;
export type Career = 'ranger' | 'warden' | 'duelist' | 'scholar' | 'windrider' | 'marshal' | 'fencer' | 'tactician';
export type Terrain = 'grass' | 'road' | 'bridge' | 'water' | 'wall' | 'stone' | 'cover';
export type Preparation = 'medicine' | 'barrier' | 'scout';
export type Side = 'ally' | 'enemy' | 'neutral';
export type Mode = 'attack' | 'skill' | 'art';
export type BattleIntent = 'move' | Mode;
export interface Point { x: number; y: number }
export interface Stats { hp: number; power: number; skill: number; speed: number; luck: number; def: number; res: number; move: number }
export interface Skill { tactic?: 'splash' | 'siphon' | 'brace' | 'cleanse' | 'pulse'; name: string; description: string; kind: 'damage' | 'heal'; range: [number, number]; bonus: number; effect?: 'disarm' | 'root' | 'burn' | 'shield' | 'break'; uses: number }
export interface Hero {
  id: HeroId; name: string; origin: string; role: string; quote: string; bio: string;
  stats: Stats; weapon: string; magic: boolean; range: [number, number]; weight: number; accuracy: number; crit: number; signature: Skill;
}
export interface Growth { career?: Career; level: number; xp: number; attack: number; guard: number; focus: 'attack' | 'guard' }
export interface Unit extends Point {
  id: string; hero?: HeroId; portrait: PortraitId; name: string; side: Side; role: string;
  hp: number; maxHp: number; power: number; skill: number; speed: number; luck: number; def: number; res: number; move: number;
  magic: boolean; range: [number, number]; weapon: string; weight: number; accuracy: number; crit: number;
  durability: number; maxDurability: number; skills: number; maxSkills: number; potions: number;
  turnDistance?: number;
  moved: boolean; acted: boolean; start: Point | null; escaped: boolean; shield: number;
  disarm: number; root: number; burn: number; xp: number; ai: 'guard' | 'hunt' | 'sabotage';
  armorBreak?: number; training?: 'attack' | 'guard'; strength?: number; career?: Career; artUses?: number;
}
export interface ActionVisual {
  kind: 'move' | 'strike' | 'heal' | 'damage' | 'interact' | 'wait';
  actor?: string; target?: string; mode?: Mode; hit?: boolean; critical?: boolean;
  hp?: number; shield?: number; from?: Point; to?: Point;
  effect?: 'disarm' | 'root' | 'burn' | 'shield' | 'break'; interaction?: 'device' | 'cache' | 'escort' | 'exit' | 'potion' | 'valve' | 'rally';
}
export interface BattleLog { id: number; text: string; kind: 'info' | 'attack' | 'heal' | 'danger' | 'success'; unit?: string; target?: string; amount?: number; visual?: ActionVisual }
export type Duo = [HeroId, HeroId];
export interface BattleCore {
  elites?: true;
  partners?: {pair:Duo; tier:number; cooperated:boolean; vow?:0|1};
  mission: MissionId; turn: number; phase: 'player' | 'enemy'; cursor: number;
  status: 'playing' | 'won' | 'lost'; reason: string; units: Unit[]; seed: number;
  device: boolean; cache: boolean; reinforcements: boolean; attacks: number; skillCount: number;
  logs: BattleLog[]; serial: number; support: string[]; difficulty: 'story' | 'standard';
  field?: FieldOrders;
  tactics?: { choices: Record<string, number>; preparations: Preparation[]; pulseTurn: number; reinforcementTurn: number; warned: boolean; callbacks: string[] };
}
export interface Checkpoint { label: string; core: BattleCore }
export interface Battle extends BattleCore { past: Checkpoint[]; rewinds: number }
export interface CombatForecast {
  elite?: string;
  damage: number; hit: number; crit: number; hits: number;
  counter: { damage: number; hit: number; crit: number; hits: number; elite?: string } | null;
  effect?: string; heal: boolean; support: boolean;
}
export interface DialogueLine { speaker: PortraitId; name: string; text: string }
export interface CampEvent { id: string; location: string; title: string; pair: [PortraitId, PortraitId]; lines: DialogueLine[]; choices: [string, string]; results: [string, string] }
export interface MissionResult { firstLight?: 'north' | 'south'; mission: MissionId; turns: number; rescued: number; fallen: number; device: boolean; cache: boolean; attacks: number; skills: number; rewinds: number; xp: number; growth?: { hero: HeroId; before: number; after: number; xp: number }[] }
export type Stage = 'title' | 'trainingIntro' | 'battle' | 'report' | 'camp' | 'bridgeIntro' | 'outro' | 'complete' | 'council' | 'finalIntro' | 'epilogue' | 'expeditionCamp' | 'foundryIntro' | 'kilnIntro' | 'embersEnd' | 'beaconIntro' | 'beaconEnd';
export interface Campaign {
  version: 1; stage: Stage; difficulty: 'story' | 'standard'; name: string; roster: Record<HeroId, Growth>;
  gold: number; supply: number; activities: number; lessons: number; taught: HeroId[]; events: string[];
  choices: Record<string, number>; bonds: string[]; ward: boolean; restock: boolean; entries: string[];
  battle: Battle | null; result: MissionResult | null; started: number;
  expedition?: Expedition;
  lineup?: HeroId[];
  pair?: Duo;
  supportChoices?: Partial<Record<string, 0 | 1>>;
  supportChapters?: Partial<Record<string, number>>;
  supportReplies?: Partial<Record<string, { choice: 0 | 1; chapter: number; victories: number }>>;
  sharedVictories?: Record<string,number>;
  coachedChapters?: number[];
  bridgeRecord?: { rescued: number; device: boolean; cache: boolean }; route?: FinalMission; advancedBond?: string;
  preparations?: Preparation[]; storyProgress?: Record<string, number>; readStories?: string[]; fundraised?: boolean;
}
export type CampaignAction =
  | { type: 'NEW'; difficulty: 'story' | 'standard'; name: string }
  | { type: 'LOAD'; state: Campaign }
  | { type: 'START_MISSION' }
  | { type: 'BATTLE'; action: BattleAction }
  | { type: 'REPORT_NEXT' }
  | { type: 'FOCUS'; hero: HeroId; focus: 'attack' | 'guard' }
  | { type: 'TEACH'; hero: HeroId }
  | { type: 'EVENT'; id: string; choice: number }
  | { type: 'RESTOCK' }
  | { type: 'PREPARE'; item: Preparation }
  | { type: 'FUNDRAISE' }
  | { type: 'STORY_PROGRESS'; id: string; index: number; done?: boolean }
  | { type: 'OPEN_COUNCIL' }
  | { type: 'CERTIFY'; hero: HeroId; career: Career }
  | { type: 'MENTOR'; hero: HeroId }
  | { type: 'DEEPEN'; bond: string }
  | { type: 'CHOOSE_ROUTE'; route: FinalMission }
  | { type: 'DEPART' }
  | { type: 'OPEN_EXPEDITION' }
  | { type: 'OPEN_BEACON' }
  | { type: 'PAIR'; pair?: Duo }
  | { type: 'SUPPORT_CHOICE'; story: string; choice: 0 | 1 }
  | { type: 'SUPPORT_REPLY'; story: string; choice: 0 | 1 }
  | { type: 'SUPPORT_DEPLOY'; story: string }
  | { type: 'COACH'; hero: HeroId }
  | { type: 'REGROUP'; party: HeroId[]; pair?: Duo }
  | { type: 'FIELD_SWAP'; slot:number; hero:HeroId }
  | { type: 'TOGGLE_PARTY'; hero: HeroId }
  | { type: 'FIELD_DRILL'; choice: 'signal'|'shelter' }
  | { type: 'FIELD_LESSON'; hero: HeroId; focus: 'attack' | 'guard' }
  | { type: 'ASSIGN_CORPS'; corps: Battalion }
  | { type: 'HEAT_PRIORITY'; priority: HeatPriority }
  | { type: 'MARCH' }
  | { type: 'FINISH' };
export type BattleAction =
  | { type: 'MOVE'; id: string; x: number; y: number }
  | { type: 'CANCEL_MOVE'; id: string }
  | { type: 'COMBAT'; id: string; target: string; mode: Mode }
  | { type: 'WAIT'; id: string }
  | { type: 'POTION'; id: string }
  | { type: 'INTERACT'; id: string; what: 'device' | 'cache' | 'escort' | 'exit'; target?: string }
  | { type: 'OPERATE'; id: string; node: string }
  | { type: 'RALLY'; id: string }
  | { type: 'ADVANCE_CONVOY' }
  | { type: 'END_TURN' }
  | { type: 'ENEMY_STEP' }
  | { type: 'REWIND'; index: number };

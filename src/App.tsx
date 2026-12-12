import { Recon, predictedOrder, OrderHint } from './components/Recon';
import { playbackCaption } from './game/playback';
import { skillSummary, heroUnit } from './game/battle';
import { SupportHistory, TeamHistory, Regroup, ResumeSummary, PhaseDetail, ConvoyStatus, PairReport } from './components/CampaignStatus';
import { arrivalDialogue } from './game/company';
import { lazy, Suspense, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Check, ChevronRight, CircleHelp, Download, Eye, Flag, Grid2X2, Heart, History, Home, Menu, RotateCcw, Save, ScrollText, Settings, SkipForward, Sparkles, Swords, Upload, Users, Volume2, VolumeX, X, ZoomIn } from 'lucide-react';
const SpatialBoard = lazy(() => import('./components/SpatialBoard').then(m => ({ default: m.SpatialBoard })));
import { Board } from './components/Board';
import { ExpeditionCamp } from './components/ExpeditionCamp';
import { activeParty, chapterRoster, CORPS, missionBriefing, fieldStories, drillEffects, expeditionLines, expeditionProgress } from './game/expedition';
import { Council } from './components/Council';
import { CAREERS, epilogueLines, finalLines, ROUTES } from './game/finale';
import { loadPreferences, savePreferences } from './lib/preferences';
import { ConvoyMarch } from './components/ConvoyMarch';
import { useBattlePlayback } from './components/useBattlePlayback';
import { useAnimationAssets } from './components/CombatAnimation';
import { Camp } from './components/Camp';
import { Inspector } from './components/Inspector';
import { GrowthPreview, GrowthReport } from './components/GrowthPreview';
import { Modal } from './components/Modal';
import { Portrait } from './components/Portrait';
import { Story } from './components/Story';
import { alive, at, available, battleReducer, missionLimit, movement, rescuedCount, targetLegal, pulseTurn, reinforcementTurn } from './game/battle';
import { campaignReducer, newCampaign } from './game/campaign';
import { bridgeLines, CAMP_EVENTS, endingLines, HEROES, HERO_IDS, MISSION_INFO, PORTRAIT_NAMES, TERRAIN_LABEL, terrainAt, TRAINING_INTRO } from './game/data';
import { decodeSave, encodeSave, loadGame, recoverySaves, saveGame } from './game/storage';
import type { BattleAction, BattleIntent, Campaign, HeroId, Mode, Point } from './game/types';
import { artSummary, CAREER_ARTS, isAid } from './game/career-arts';
import { setMusic, setSound, sound } from './lib/audio';

type Overlay = 'archive' | 'recon' | 'regroup' | 'settings' | 'help' | 'journal' | 'roster' | 'save' | 'rewind' | 'endTurn' | 'depart' | 'new' | null;
declare global { interface Window { __OATH_STATE__?: Campaign } }

export default function App() {
  const [state, dispatch] = useReducer(campaignReducer, undefined, () => newCampaign());
  const [title, setTitle] = useState(true), [saved, setSaved] = useState<Campaign | null>(() => loadGame());
  const [overlay, setOverlay] = useState<Overlay>(null), [event, setEvent] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>('zhao'), [target, setTarget] = useState<string | null>(null), [intent, setIntent] = useState<BattleIntent>('move');
  const [locate,setLocate] = useState(0);
  const [commandsOpen, setCommandsOpen] = useState(true);
  const mode: Mode = intent === 'move' ? 'attack' : intent;
  const [threat, setThreat] = useState(false), [grid, setGrid] = useState(true), [zoom, setZoom] = useState(1), [hover, setHover] = useState<Point>({ x: 0, y: 0 });
  const [toast, setToast] = useState(''), [difficulty, setDifficulty] = useState<'story' | 'standard'>('standard');
  const [prefs] = useState(loadPreferences);
  const [flat, setFlat] = useState(prefs.flat);
  const BattleBoard = flat ? Board : SpatialBoard;
  const [name, setName] = useState('澜'), [audio, setAudio] = useState(prefs.audio), [music, enableMusic] = useState(prefs.music), [fast, setFast] = useState(prefs.fast);
  const [largeText, setLargeText] = useState(prefs.largeText), [mapFocus, setMapFocus] = useState(prefs.mapFocus), [reduced, setReduced] = useState(prefs.reduced);
  const [rosterHero, setRosterHero] = useState<HeroId>('lan');
  const rosterCareer = state.roster[rosterHero]?.career;
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null), saveWarning = useRef(false);
  const [sceneReady, setSceneReady] = useState(false);
  const actualBattle = state.battle;
  const animationAssets = useAnimationAssets(!title && state.stage === 'battle' ? actualBattle : null);
  const playback = useBattlePlayback(actualBattle, title || !!overlay || !!event, fast, reduced);
  const b = playback.battle, locked = playback.busy || animationAssets.status !== 'ready' || (!flat && !sceneReady);
  const notify = useCallback((text: string) => { if (timeout.current) clearTimeout(timeout.current); setToast(text); timeout.current = setTimeout(() => setToast(''), 3300); }, []);
  useEffect(() => { if (import.meta.env.DEV) window.__OATH_STATE__ = state; }, [state]);
  useEffect(() => {
    if (state.stage === 'title') return;
    let pending = true;
    const flush = () => { if (!pending) return; pending = false; if (!saveGame(state) && !saveWarning.current) { saveWarning.current = true; notify('浏览器无法写入存档，请使用“存档 → 导出存档”备份。'); } };
    const timer = setTimeout(flush, 160);
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
    window.addEventListener('pagehide', flush); document.addEventListener('visibilitychange', onHide);
    return () => { clearTimeout(timer); window.removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', onHide); };
  }, [state, notify]);
  const returnTitle = () => {
    if (!saveGame(state)) notify('自动存档写入失败，可在当前页面导出备份。');
    setSaved(state); setTitle(true);
  };
  useEffect(() => { savePreferences({ flat, audio, music, fast, largeText, mapFocus, reduced }); }, [flat, audio, music, fast, largeText, mapFocus, reduced]);
  useEffect(() => { setSound(audio); }, [audio]);
  useEffect(() => { setMusic(music); return () => setMusic(false); }, [music]);
  useEffect(() => {
    if (title || overlay || event || state.stage !== 'battle' || actualBattle?.phase !== 'enemy' || actualBattle.status !== 'playing' || locked) return;
    const timer = setTimeout(() => {
      const action = { type: 'ENEMY_STEP' } as const, next = battleReducer(actualBattle, action);
      playback.play(actualBattle, next, action); dispatch({ type: 'BATTLE', action });
    }, fast ? 240 : 550);
    return () => clearTimeout(timer);
  }, [actualBattle, state.stage, overlay, title, event, fast, locked, playback.play]);
  useEffect(() => { if (b?.status === 'won' && !playback.busy) sound('win'); }, [b?.status, playback.busy]);
  useEffect(() => () => { if (timeout.current) clearTimeout(timeout.current); }, []);

  const act = useCallback((action: BattleAction) => {
    if (!actualBattle || (locked && action.type !== 'REWIND')) return;
    const next = battleReducer(actualBattle, action);
    if (next === actualBattle) {
      if (action.type === 'ADVANCE_CONVOY') notify('车队前方道路受阻，请先为它们清出通路。');
      return;
    }
    playback.play(actualBattle, next, action); dispatch({ type: 'BATTLE', action });
    if (['COMBAT', 'WAIT', 'POTION', 'INTERACT', 'OPERATE', 'RALLY', 'ADVANCE_CONVOY'].includes(action.type)) {
      setTarget(null); setIntent('move'); setCommandsOpen(false);
    }
    if (action.type === 'MOVE' || action.type === 'CANCEL_MOVE') {
      setTarget(null); setIntent('move'); setCommandsOpen(true);
    }
    if (action.type === 'REWIND') { setTarget(null); setIntent('move'); setCommandsOpen(true); }
    if (action.type === 'END_TURN') { setTarget(null); setCommandsOpen(false); }
  }, [actualBattle, locked, playback.play, notify]);
  const endTurn = useCallback(() => {
    if (!b || b.phase !== 'player' || b.status !== 'playing' || locked) return;
    if (b.units.some(u => available(b, u))) setOverlay('endTurn');
    else act({ type: 'END_TURN' });
  }, [b, locked, act]);

  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.key === 'Escape') {
        if (overlay) setOverlay(null);
        else if (event) setEvent(null);
        else if (target) { setTarget(null); setCommandsOpen(false); }
        else if (intent !== 'move') { setIntent('move'); setCommandsOpen(true); }
        else setCommandsOpen(false);
        return;
      }
      if (title || overlay || event || state.stage !== 'battle') return;
      if (e.key.toLowerCase() === 'e') { e.preventDefault(); endTurn(); }
      if (e.key.toLowerCase()==='i' && !locked && b?.phase==='player' && b.status==='playing') setOverlay('recon');
      if (e.key.toLowerCase() === 'r') setOverlay('rewind');
      if (e.key.toLowerCase() === 'h') setOverlay('help');
      if (e.key.toLowerCase() === 'n' && b && !locked) {
        e.preventDefault();
        const ready = b.units.filter(u => available(b, u)), i = ready.findIndex(u => u.id === selected), next = ready[(i + 1) % ready.length];
        if (next) { setSelected(next.id); setTarget(null); setIntent('move'); setCommandsOpen(true); }
      }
    };
    window.addEventListener('keydown', handle); return () => window.removeEventListener('keydown', handle);
  }, [overlay, event, state.stage, title, endTurn, target, intent, b, locked, selected]);
  const selectUnit = (id: string) => { setSelected(id); setTarget(null); setIntent('move'); setCommandsOpen(true); sound('select'); };
  const chooseIntent = (choice: BattleIntent) => { setIntent(choice); setTarget(null); setCommandsOpen(false); sound('select'); };
  const showCommands = () => { setTarget(null); setCommandsOpen(true); };
  const dismissCommands = () => { setTarget(null); setIntent('move'); setCommandsOpen(false); };
  const cellClick = (point: Point) => {
    if (!b || locked) return;
    const u = b.units.find(p => p.id === selected), occupant = at(b, point);
    if (intent !== 'move' && u && occupant && available(b, u) && !locked) {
      if (targetLegal(b, u, occupant, mode)) { setTarget(occupant.id); sound('select'); return; }
      notify(isAid(u,mode) ? '请选择绿色范围内的我方单位或车队。' : '目标不在当前攻击范围内，可以先移动或更换行动。'); return;
    }
    if (occupant) { selectUnit(occupant.id); return; }
    if (intent === 'move' && u && available(b, u) && !locked && !u.moved && movement(b, u).has(`${point.x},${point.y}`)) { act({ type: 'MOVE', id: u.id, ...point }); return; }
    setTarget(null); setCommandsOpen(false);
  };
  const start = () => {
    playback.cancel(); setRosterHero('lan'); dispatch({ type: 'NEW', difficulty, name }); setTitle(false); setOverlay(null); setSelected('zhao'); setTarget(null); setIntent('move'); setCommandsOpen(true); sound('select');
  };
  const beginBattle = () => { playback.cancel(); dispatch({ type: 'START_MISSION' }); setSelected(state.stage === 'trainingIntro' ? 'zhao' : activeParty(state)[0]); setTarget(null); setIntent('move'); setCommandsOpen(true); setZoom(1); };
  const continueGame = (snapshot: Campaign | null) => {
    if (!snapshot) { notify('没有可读取的有效存档。'); return; }
    playback.cancel(); setRosterHero('lan'); dispatch({ type: 'LOAD', state: snapshot }); setTitle(false); setOverlay(null); setSelected('lan'); setTarget(null); setIntent('move'); setCommandsOpen(true); setToast('');
  };
  const manualSave = () => { if (saveGame(state, true)) notify('手动存档已保存。自动存档会继续独立更新。'); else notify('写入失败，请导出存档备份。'); };
  const exportSave = () => {
    const snapshot = title ? saved : state;
    if (!snapshot) return;
    const blob = new Blob([encodeSave(snapshot)], { type: 'application/json' }), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = '万界誓约_断桥来信_存档.json'; a.click(); URL.revokeObjectURL(url); notify('存档已导出。');
  };
  const cEvent = CAMP_EVENTS.find(e => e.id === event);
  const unit = b?.units.find(u => u.id === selected);
  const order = useMemo(() => predictedOrder(b,unit,locked), [b, unit, locked]);
  const result = state.result;
  const mission = b ? missionBriefing(b) : null;
  const stagedMission = b?.field ? !!b.field.staged : state.difficulty === 'standard';
  const saltStory = ['foundryIntro','kilnIntro','embersEnd','beaconIntro','beaconEnd'].includes(state.stage);
  const lines = useMemo(() => [...(saltStory ? expeditionLines(state) : state.stage === 'finalIntro' ? finalLines(state) : state.stage === 'epilogue' ? epilogueLines(state) : state.stage === 'trainingIntro' ? TRAINING_INTRO : state.stage === 'bridgeIntro' ? bridgeLines(state) : endingLines(result?.rescued ?? 0, result?.device ?? false, state.choices, state.taught)), ...arrivalDialogue(state, activeParty(state))], [state.lineup, state.stage, state.preparations, state.name, result, state.choices, state.taught, state.route, state.bridgeRecord, state.expedition, state.pair, state.supportChoices, state.supportReplies, state.sharedVictories, saltStory]);

  return <div className={`game-app ${fast ? 'fast-motion' : ''} ${largeText ? 'large-text' : ''} ${mapFocus ? 'map-focus' : ''} ${reduced ? 'reduced-motion' : ''}`}>
    {!title ? <header className="game-header"><button className="wordmark" aria-label="返回标题菜单" onClick={returnTitle}><span className="brand-seal">✧</span>万界誓约</button><span className="chapter-label">{state.stage === 'council' ? '第二章 · 庭前议事' : state.stage === 'camp' ? '第一章 · 霜叶之间' : state.stage==='battle' ? mission?.chapter : state.route && !state.expedition ? '第二章 · 庭前议事' : state.stage==='bridgeIntro' ? '第一章 · 断桥来信' : mission?.chapter ?? (state.expedition ? MISSION_INFO[state.expedition.mission].chapter : '序章 · 风起之前')}</span><nav aria-label="主菜单"><button className="active" aria-current="page" onClick={() => setOverlay(null)}>{['camp', 'council'].includes(state.stage) ? <Home size={16} /> : <Swords size={16} />}<span>{state.stage==='expeditionCamp' ? '调度室' : ['camp', 'council'].includes(state.stage) ? '学宫' : state.stage === 'battle' ? '战场' : '旅程'}</span></button><button aria-label="队伍" onClick={() => setOverlay('roster')}><Users size={16} /><span>队伍</span></button><button aria-label="日志" onClick={() => setOverlay('journal')}><ScrollText size={16} /><span>日志</span></button></nav><div className="header-tools"><button className="header-tool" aria-label="存档" onClick={() => setOverlay('save')}><Save size={17} /><span>存档</span></button><button className="header-tool" aria-label="设置" onClick={() => setOverlay('settings')}><Settings size={18} /><span>设置</span></button><button className="mobile-menu icon-button" aria-label="操作说明" onClick={() => setOverlay('help')}><Menu size={20} /></button></div></header> : null}

    {title ? <main className="title-screen"><div className="title-scene" /><div className="title-panel"><div className="title-emblem">✧</div><h1>万界誓约</h1><h2>断 桥 来 信</h2><div className="title-rule" /><p>来自不同世界的我们，<br />在同一片土地上，许下归来的誓言。</p><div className="title-options"><label>你的名字<input aria-label="你的名字" value={name} maxLength={8} onChange={e => setName(e.target.value)} /></label><div className="difficulty"><span>战斗难度</span><button className={difficulty === 'story' ? 'chosen' : ''} onClick={() => setDifficulty('story')}>故事</button><button className={difficulty === 'standard' ? 'chosen' : ''} onClick={() => setDifficulty('standard')}>标准</button></div></div><p className="difficulty-note">{difficulty === 'story' ? '敌方较弱，撤离时间更充裕。' : '注重站位、反击与协作。'}伙伴战败后本场撤退。</p>{saved && <ResumeSummary state={saved}/>}<div className="title-buttons">{saved && <button className="button primary" onClick={()=>continueGame(saved)}>继续旅程<History size={17}/></button>}<button className={saved?'button ghost':'button primary'} onClick={() => saved ? setOverlay('new') : start()}>开始新旅程<ArrowRight size={18} /></button><button className="button ghost" aria-label="读取存档与备份" onClick={() => setOverlay('save')}>存档与备份<Save size={16} /></button></div><button className="text-button title-help" onClick={() => setOverlay('help')}><CircleHelp size={15} />第一次接触战棋？查看操作手册</button></div><div className="title-footer"><span>断桥来信　／　盐湾续篇</span><button onClick={() => setOverlay('settings')}><Settings size={16} />设置</button></div></main> : null}

    {!title && ['trainingIntro', 'bridgeIntro', 'outro', 'finalIntro', 'epilogue','foundryIntro','kilnIntro','embersEnd','beaconIntro','beaconEnd'].includes(state.stage) ? <Story key={state.stage} background={state.stage==='beaconIntro' ? '/assets/expedition/beacon-camp.webp' : state.stage==='beaconEnd' ? '/assets/expedition/beacon-dawn.webp' : saltStory ? '/assets/expedition/dispatch.webp' : undefined} position={state.storyProgress?.[state.stage] ?? 0} onProgress={index => dispatch({ type: 'STORY_PROGRESS', id: state.stage, index })} read={state.readStories?.includes(state.stage)} lines={lines.map(l => l.speaker === 'lan' ? { ...l, name: state.name, text: l.text.replaceAll('澜', state.name) } : { ...l, text: l.text.replaceAll('澜', state.name) })} title={saltStory && state.expedition ? state.stage==='beaconEnd' ? '归航簿 · 第七行' : state.stage==='embersEnd' ? '两岸来信' : MISSION_INFO[state.expedition.mission].title : state.stage === 'epilogue' ? '落款' : state.stage === 'finalIntro' && state.route ? MISSION_INFO[state.route].title : state.stage === 'trainingIntro' ? '风起之前' : state.stage === 'bridgeIntro' ? '断桥来信' : '尚未寄出的下一封信'} onFinish={() => { dispatch({ type: 'STORY_PROGRESS', id: state.stage, index: lines.length - 1, done: true }); if (state.stage === 'outro' || state.stage === 'epilogue' || state.stage==='embersEnd' || state.stage==='beaconEnd') dispatch({ type: 'FINISH' }); else beginBattle(); }} /> : null}

    {!title && state.stage === 'battle' && b && mission ? <main className="battle-layout">
      <section className={`field-column ${b.mission === 'bridge' && !(playback.openingBattle ?? b).units.some(u => u.side === 'enemy' && alive(u)) ? 'convoy-clear' : ''}`} aria-label="战场">
        <div className="objective-strip"><div><Flag size={20} strokeWidth={1.6} /><div><strong>{mission.objective.replaceAll('澜', state.name)}</strong><small>{mission.sub}</small></div></div><span className={`phase-label ${b.phase}`}>{b.phase === 'player' ? '我方阶段' : '敌方阶段'}<b>{b.turn}<small> / {missionLimit(b)}</small></b></span></div>
        <div className="field-toolbar"><span className="field-place">{mission.place}</span><div className="range-legend" aria-label="范围图例"><span><i className="legend-move" />移动</span><span><i className="legend-attack" />攻击</span><span><i className="legend-heal" />援护</span><span><i className="legend-danger" />威胁</span></div><div>{unit && available(b, unit) ? <button className="reopen-commands" onClick={showCommands} title="打开当前角色的行动菜单"><Swords size={14} />行动</button> : null}<button className="recon-open" onClick={()=>setOverlay('recon')} disabled={locked||b.phase!=='player'||b.status!=='playing'} title="查看敌人行动顺序和意图 (I)"><Flag size={15}/>敌情</button><button aria-pressed={threat} className={threat ? 'active' : ''} title="显示敌方移动后的全部攻击范围" onClick={() => setThreat(v => !v)}><Eye size={15} />威胁范围</button><button aria-pressed={!mapFocus} onClick={() => setMapFocus(v => !v)}><Users size={15} />资料</button><button aria-pressed={grid} className={grid ? 'active' : ''} aria-label="切换网格" onClick={() => setGrid(v => !v)}><Grid2X2 size={15} /></button><button aria-label="切换地图缩放" onClick={() => setZoom(z => z === 1 ? 1.35 : 1)}><ZoomIn size={15} /></button></div></div>
        <div className="mission-status" aria-label="任务进度"><PhaseDetail battle={b} opening={playback.openingBattle??b}/>{b.field ? <><span>{expeditionProgress(b)}</span><span>{CORPS[b.field.corps].name} · 号令 {b.field.charges}/2</span></> : b.mission === 'bridge' ? <><ConvoyStatus battle={b}/><span>{b.device ? '机关已关闭' : `机关：第${pulseTurn(b)}回合起脉冲`}</span><span>{b.reinforcements ? '增援已抵达' : `增援：第${reinforcementTurn(b)}回合${b.tactics?.warned ? ' · 已预警' : '，靠近桥东会提前'}`}</span><span>{b.cache ? '药箱已取回' : '药箱：D8'}</span></> : b.mission === 'testimony' ? <><span>证人车 HP {b.units.find(u=>u.id==='witness')?.hp}</span><span>已守过 {b.status === 'won' && b.phase === 'enemy' ? b.turn : b.turn - 1}/4 轮</span><span>{b.reinforcements ? '东门已开' : '第3回合东门来援'}</span></> : b.mission === 'warrant' ? <><span>持令信使 HP {b.units.find(u=>u.id==='courier')?.hp}</span><span>撤离前尚余 {Math.max(0,missionLimit(b)-b.turn+1)} 回合</span></> : <span>持盾演习兵：物防14；试试破阵枪与魔法。战技收益可在预测中比较。</span>}<button onClick={() => { const ready = b.units.filter(u => available(b, u)), i = ready.findIndex(u => u.id === selected); if (ready.length) selectUnit(ready[(i + 1) % ready.length].id); }} disabled={locked || !b.units.some(u => available(b, u))}>下一位 N</button></div>
        <ConvoyMarch battle={playback.openingBattle ?? b} locked={locked} act={act} />
        <Suspense fallback={<div role="status">正在展开战场地图…</div>}><BattleBoard order={order} locate={locate} key={b.units.filter(u=>u.hero).map(u=>u.id).join('-')} battle={b} selected={selected} target={target} mode={mode} intent={intent} commandsOpen={commandsOpen} controlsVisible={!overlay} locked={locked} threat={threat} grid={grid} onCell={cellClick} onHover={setHover} zoom={zoom} cue={playback.cue} paused={!!overlay || !!event} reduced={reduced} fast={fast} onPause={() => setOverlay('settings')} onFast={() => setFast(v => !v)} onSkip={playback.skip} onReady={setSceneReady} onIntent={chooseIntent} onDismissCommands={dismissCommands} onClearTarget={() => { setTarget(null); setCommandsOpen(false); }} onAction={act} /></Suspense>
        {playback.cue ? <div className="playback-caption" role="status"><strong>{playback.cue.label}</strong><span>{playback.cue.detail}</span><i style={{ width: `${playback.cue.progress * 100}%` }} /></div> : null}
        {animationAssets.status !== 'ready' ? <div className="animation-loading" role="status">{animationAssets.status === 'error' ? <><span>部分动画素材暂时无法载入，进度已保留。</span><button className="button" onClick={animationAssets.retry}>重试加载</button></> : '正在载入本场战斗动画…'}</div> : null}
        <div className="battle-footnote">{order ? <OrderHint order={order}/> : <><span>{String.fromCharCode(65 + hover.x)}{hover.y + 1} · {TERRAIN_LABEL[terrainAt(b.mission, hover.x, hover.y)]}</span><span className="turn-hint">{intent !== 'move' ? (unit && isAid(unit, mode) ? '绿色范围内可援护我方单位或车队' : '红色范围：选择敌人 · 可点“行动”更换指令') : b.mission === 'bridge' ? `${rescuedCount(b)}/2辆车已撤离 · ${b.device ? '调配器已关闭' : `第${pulseTurn(b)}回合起桥面脉冲`}` : '选择角色 → 就近选择行动'}</span></>}<button disabled={b.rewinds <= 0 || b.past.length === 0 || (b.phase === 'enemy' && b.status === 'playing')} onClick={() => setOverlay('rewind')}><History size={15} />回溯 <b>{b.rewinds}</b></button></div>
        <div className={b.mission==='training'?'party-strip four-members':'party-strip'}>{(b.mission === 'training' ? HERO_IDS.slice(0,4) : b.units.flatMap(u=>u.side === 'ally' && u.hero ? [u.hero] : [])).map(id => { const u = b.units.find(p => p.id === id), inactive = !u || !alive(u); return <button key={id} className={`party-member ${selected === id ? 'active' : ''} ${u?.acted ? 'acted' : ''}`} disabled={inactive || locked} onClick={() => selectUnit(id)}><Portrait id={id} face /><div><strong>{id === 'lan' ? state.name : HEROES[id].name}</strong><small>{u ? `Lv.${state.roster[id].level} · ${u.hp <= 0 ? '本场撤退' : u.acted ? '已行动' : '可行动'}` : '下一战加入'}</small>{u ? <><span className="party-hp-track"><i style={{ width: `${u.hp / u.maxHp * 100}%` }} /></span><em>{u.hp}/{u.maxHp}</em></> : null}</div></button>; })}</div>
      </section>
      <div className="right-column"><Inspector battle={b} unit={unit} /><div className="end-turn-area"><button className="button end-turn" disabled={b.phase !== 'player' || b.status !== 'playing' || locked} onClick={endTurn}><SkipForward size={21} />{b.phase === 'enemy' ? '敌方行动中' : '结束回合'}<kbd>E</kbd></button><button className="text-button" onClick={() => setOverlay('help')}><CircleHelp size={13} />战场手册</button></div></div>
      <div className={`battle-announcement ${b.phase === 'enemy' ? 'show' : ''}`} aria-live="polite">敌方阶段</div>
      {b.status !== 'playing' ? <div className="outcome-overlay"><div className="outcome-panel"><span className="outcome-emblem">{b.status === 'won' ? '✧' : '◇'}</span><h1>{b.status === 'won' ? '誓约未负' : '战局失利'}</h1><p>{b.reason}</p><div className="outcome-buttons">{b.status === 'won' ? <button className="button primary" onClick={() => dispatch({ type: 'REPORT_NEXT' })}>查看战报<ArrowRight size={18} /></button> : <button className="button primary" disabled={b.rewinds <= 0 || !b.past.length} onClick={() => setOverlay('rewind')}><History size={18} />回溯挽回战局</button>}{b.status==='lost' && b.mission!=='training' && <button className="button ghost" onClick={()=>setOverlay('regroup')}>重整队伍</button>}<button className="button ghost" onClick={() => { dispatch({ type: 'LOAD', state: { ...state, stage: b.mission === 'training' ? 'trainingIntro' : b.mission === 'bridge' ? 'bridgeIntro' : b.mission==='foundry' ? 'foundryIntro' : b.mission==='kiln' ? 'kilnIntro' : b.mission==='beacon' ? 'beaconIntro' : 'finalIntro', battle: null } }); }}>重新挑战</button></div></div></div> : null}
    </main> : null}

    {!title && state.stage === 'report' && result ? <main className="report-screen"><div className="report-paper paper-panel"><span className="report-seal"><Flag size={35} strokeWidth={1.2} /></span><p className="report-location">{MISSION_INFO[result.mission].place}</p><h1>{result.mission === 'training' ? '演习完成' : MISSION_INFO[result.mission].title + ' · 战报'}</h1><p>{result.mission === 'training' ? '一支队伍，从学会彼此的名字开始。' : result.mission === 'testimony' ? '证词已录，名单上的人都有了声音。' : result.mission === 'warrant' ? '密令到案，今晚粮车可以出门。' : result.mission==='beacon' ? (result.firstLight==='north' ? '北灯先亮，护住了过桥的人。' : '南灯先亮，伤员得以喘息。') + '归航信号已送出。' : result.mission==='foundry' ? '两道闸复位了。退水后露出的石阶，一直通往分汽站。' : result.mission==='kiln' ? (state.expedition?.priority==='ward' ? '南阀稳住了，第一壶热水送到病舍。' : '北泵重新转动，水位在夜冻前降了下来。') : result.rescued === 2 ? '人和账册，一起回到了东岸。' : '有人归来，也有人值得被记住。'}</p><div className="report-stats"><div><strong>{result.turns}</strong><small>战斗回合</small></div><div><strong>{result.mission === 'training' ? 4 - result.fallen : result.mission === 'bridge' ? result.rescued : 6 - result.fallen}<em>/{result.mission === 'training' ? 4 : result.mission === 'bridge' ? 2 : 6}</em></strong><small>{result.mission === 'bridge' ? '难民车获救' : '伙伴留在场上'}</small></div><div><strong>{result.skills}</strong><small>战技使用</small></div></div><div className="report-details"><p><Check size={17} />{result.mission === 'training' ? '混编队通过第一次协同演习' : result.mission === 'bridge' ? '账册安全送达，主线证据已保全' : MISSION_INFO[result.mission].title + '完成'}</p>{result.mission === 'bridge' ? <><p className={!result.device ? 'unfinished' : ''}>{result.device ? <Check size={17} /> : <X size={17} />}{result.device ? '调配器关闭，取得中枢权限印记' : '调配器未关闭，调查仍需继续'}</p><p className={!result.cache ? 'unfinished' : ''}>{result.cache ? <Check size={17} /> : <X size={17} />}{result.cache ? '沿途药箱已回收，额外补给+2' : '沿途药箱未回收'}</p></> : null}{result.mission==='beacon' && <p className={result.cache?'':'unfinished'}>{result.cache ? <Check size={17}/> : <X size={17}/>}{result.cache?'小艇获救，额外补给 +2':'错过救援，小艇下落未明'}</p>}<PairReport state={state}/><p><Sparkles size={17} />任务经验与能力成长</p><GrowthReport state={state}/></div><button className="button primary full" onClick={() => dispatch({ type: 'REPORT_NEXT' })}>{result.mission === 'training' ? '前往学宫休整' : result.mission === 'bridge' ? '阅读返程故事' : result.mission==='foundry' ? '前往分汽站筹备' : result.mission==='beacon' ? '翻开归航簿' : result.mission==='kiln' ? '阅读两岸来信' : '阅读结案来信'}<ArrowRight size={18} /></button></div></main> : null}

    {!title && state.stage === 'camp' ? <Camp state={state} dispatch={a => { dispatch(a); sound('select'); if (a.type === 'TEACH') notify('指导完成，培养效果已保存。'); if (a.type === 'PREPARE' || a.type === 'RESTOCK') notify('战备已记录，将在下一战生效。'); }} onEvent={setEvent} onDepart={() => { if (state.lessons > 0 || state.activities > 0) setOverlay('depart'); else dispatch({ type: 'DEPART' }); }} /> : null}
    {!title && cEvent && state.stage === 'camp' ? <div className="camp-story-overlay"><Story key={event} position={state.storyProgress?.[cEvent.id] ?? 0} onProgress={index => dispatch({ type: 'STORY_PROGRESS', id: cEvent.id, index })} read={state.readStories?.includes(cEvent.id)} lines={cEvent.lines} title={`${cEvent.location} · ${cEvent.title}`} choices={cEvent.choices} onFinish={() => {}} onChoice={choice => { dispatch({ type: 'STORY_PROGRESS', id: cEvent.id, index: cEvent.lines.length - 1, done: true }); dispatch({ type: 'EVENT', id: cEvent.id, choice }); notify(cEvent.results[choice]); setEvent(null); }} /><button className="event-back" onClick={() => setEvent(null)}>暂别，稍后再聊<X size={15} /></button></div> : null}

    {!title && state.stage === 'expeditionCamp' && state.expedition && <ExpeditionCamp key={state.expedition.mission} state={state} dispatch={dispatch}/>}
    {!title && state.stage === 'council' && <Council state={state} dispatch={dispatch}/>}
    {!title && state.stage === 'complete' && result ? <main className="complete-screen" data-finale={result.mission}><div className="complete-panel"><div className="complete-symbol">✧</div><p>{result.mission==='beacon' ? '第五章 · 归航灯塔 · 完' : result.mission==='kiln' ? '第四章 · 完' : state.route ? '断桥篇 · 完' : '断桥篇 · 第一章完'}</p><h1>{result.mission==='beacon' ? (result.cache?'第七行，有人签了名。':'这一盏灯，留到下一潮。') : result.mission==='kiln' ? state.expedition?.priority==='ward' ? '第一壶热水，送到了。' : '水退了，泵房的灯还亮着。' : state.route === 'testimony' ? '每一个名字，都有人听见。' : state.route === 'warrant' ? '让粮车，先过东门。' : '下一封信，由我们一起写。'}</h1><span className="complete-rule" /><p className="complete-copy">{result.mission==='beacon' ? (result.cache ? '母女俩把名字写在同一页。晨雾散去，最后一条小艇也靠了岸。' : '引航船已进港，小艇却还在雾里。阿芦卷起绳索，和守夜人一起等下一班潮。') : result.mission==="kiln" ? (state.expedition?.priority==="ward" ? "病舍先恢复了热水。泵房迟开一班，两岸把误工和补偿都记进了轮班表。" : "北泵赶在结冻前重启。伊芙带着调度簿，把病舍迟供的缘由告诉每一张病床。") : state.route ? `你选择了${ROUTES[state.route].name}。${state.route === 'testimony' ? '证词写入公报，村民得以参与核验。' : '密令追回，第一批救济粮已启程。'}` : '账册已经送达。学宫正在等你的决定。'}</p>{result.mission==='beacon' ? <div className="harbor-roll">{activeParty(state).map(id=><div key={id}><Portrait id={id} variant="dialogue"/>{id==='lan'?state.name:HEROES[id].name}</div>)}</div> : <div className="complete-party">{activeParty(state).map(id => <Portrait id={id} key={id} />)}</div>}<div className="complete-summary"><span>{state.bridgeRecord?.rescued ?? result.rescued}/2辆难民车获救</span><span>{state.events.length+Object.keys(state.expedition?.drills??{}).length}/{result.mission==='beacon' ? 6 : state.expedition ? 5 : 3}段营地交谈</span><span>{state.taught.length}人完成指导</span></div><div className="title-buttons">{result.mission==='beacon' && !!Object.keys(state.supportChoices??{}).length && <button className="button primary" onClick={()=>setOverlay('archive')}><BookOpen size={17}/>查看支援手记</button>}{result.mission==='kiln' && <button className="button primary" onClick={()=>dispatch({type:'OPEN_BEACON'})}>前往灯塔 · 第五章<ArrowRight size={17}/></button>}{(result.mission==='testimony'||result.mission==='warrant') && <button className="button primary" onClick={()=>dispatch({type:'OPEN_EXPEDITION'})}>前往盐湾 · 第三章<ArrowRight size={17}/></button>}{result.mission === 'bridge' && <button className="button primary" onClick={()=>dispatch({type:'OPEN_COUNCIL'})}>进入第二周议事<ArrowRight size={17}/></button>}<button className="button ghost" onClick={() => setOverlay('journal')}><ScrollText size={17} />回看这段旅程</button><button className="button ghost" onClick={returnTitle}>返回标题</button></div></div></main> : null}

    {overlay ? <Modal title={{ archive:'盐湾港 · 归航后记', recon:'战场敌情', regroup: '重整队伍', settings: '旅程设置', help: '战场手册', journal: '旅程日志', roster: '伙伴与羁绊', save: '保存这段旅程', rewind: '因果回溯', endTurn: '结束我方阶段', depart: '启程之前', new: '开启新的旅程' }[overlay]} onClose={() => setOverlay(null)} wide={['archive','recon','roster', 'journal', 'help'].includes(overlay)}>
      {overlay==='recon' && b && <Recon battle={b} onLocate={enemy=>{setOverlay(null);selectUnit(enemy.id);setHover({x:enemy.x,y:enemy.y});setLocate(n=>n+1)}}/>}
      {overlay === 'archive' && <SupportHistory state={state}/>}
      {overlay === 'regroup' ? <Regroup state={state} onConfirm={action=>{playback.cancel();dispatch(action);setOverlay(null);selectUnit('lan');setZoom(1)}}/> : null}
      {overlay === 'settings' ? <div className="settings-list"><div><span><Volume2 size={18} />战斗音效</span><button className={`toggle ${audio ? 'on' : ''}`} aria-label="切换战斗音效" aria-pressed={audio} onClick={() => setAudio(v => !v)}><i /></button></div><div><span>{music ? <Volume2 size={18} /> : <VolumeX size={18} />}学宫氛围音乐</span><button className={`toggle ${music ? 'on' : ''}`} aria-label="切换氛围音乐" aria-pressed={music} onClick={() => enableMusic(v => !v)}><i /></button></div><div><span><SkipForward size={18} />加速战斗动画</span><button className={`toggle ${fast ? 'on' : ''}`} aria-label="加速战斗动画" aria-pressed={fast} onClick={() => setFast(v => !v)}><i /></button></div><div><span>较大字号</span><button className={`toggle ${largeText ? 'on' : ''}`} aria-label="较大字号" aria-pressed={largeText} onClick={() => setLargeText(v => !v)}><i /></button></div><div><span>专注战场 · 折叠人物详情</span><button className={`toggle ${mapFocus ? 'on' : ''}`} aria-label="专注战场" aria-pressed={mapFocus} onClick={() => setMapFocus(v => !v)}><i /></button></div><div><span>平面战场 · 减轻显卡负担</span><button className={`toggle ${flat ? 'on' : ''}`} aria-label="平面战场" aria-pressed={flat} onClick={() => { setSceneReady(false); setFlat(v => !v); }}><i /></button></div><div><span>简化演出 · 减少动态效果</span><button className={`toggle ${reduced ? 'on' : ''}`} aria-label="简化演出" aria-pressed={reduced} onClick={() => setReduced(v => !v)}><i /></button></div><p className="small-print">氛围音乐为原创合成音色。战斗中打开面板会暂停敌方行动。当前为休闲阵亡规则：倒下的伙伴战后归队。</p></div> : null}
      {overlay === 'help' ? <div className="help-grid"><section><h3>一回合，四个步骤</h3><ol><li><b>选择伙伴</b><p>点击地图人物或底部肖像。蓝色格是本次可移动位置。</p></li><li><b>移动与行动</b><p>在角色旁的菜单选择移动，再点击蓝色空格。移动后菜单跟随角色，可选择攻击、个人技、职业技、药剂或待命。未确认行动前可以撤销移动。</p></li><li><b>读懂预测</b><p>红色为攻击射程，绿色为援护范围，紫红条纹为敌方威胁。选择目标后在角色旁查看伤害、命中、暴击与反击。攻击速度（扣除负重后）优势至少4点、且耐久至少2时可追击，战技不追击。</p></li><li><b>结束回合</b><p>敌方依次行动。增援在抵达前预告，靠近桥东会引起提前响应，因果回溯每战可用3次。</p></li></ol>{state.expedition?.mission==='beacon' && <><h3>归航灯塔</h3><p>每轮敌方行动后，奇数轮南北桥、偶数轮中桥涨潮。亮灯后对应的桥永久安全。北灯先亮，全队获得至少 6 点护盾。南灯先亮，全队恢复 8 点生命。赫敏可隔两格点灯。</p><p>派人靠近中桥东端的绞盘，第 5 轮结束前可拉回小艇。{stagedMission ? '双灯亮后，J6 绞盘和 M6 灯塔各留一人，在一格内同时守过一次敌方阶段，再到灯塔发信号。' : '两灯都亮后，靠近东岸灯塔发信号即可过关。'}</p></>}<h3>敌方行动</h3><p>按 I 打开敌情，查看敌方行动顺序和攻击目标。菱形标记代表重要敌人。精英的状态和弱点可在「关键敌人」查看，伤害与命中修正已计入预测。点击定位查看威胁范围。金色脚印标记预计落点，红色准星标记可能被攻击的目标。敌方行动会依据新站位调整。</p><h3>换人、合练与结伴</h3><p>在编队中选位置，再按姓名、战技或职责找伙伴。展开「成长」可查看当前能力、下一级提升和未来四级的个人专长。每60点经验升一级，换职保留个人成长。卡片上的差值用于比较候补和当前位置。第二章起每章可用40通货，帮一名落后的候补升至本章等级。</p><p>任意两名出战者可以结伴。相距两格以内获得命中与防御加成。此时主动攻击或援护，获胜后共同战历增加一次。三次协作胜利后达到最高级。与剧情羁绊可叠加。</p><p>编队中的「支援短篇」记录特定搭档的约定。研修后可认证四种职业，第三章起达到 Lv.3 可从当前职业晋升。</p><p>认证即习得职业战技，每场可用一次。换职会替换职业战技，个人战技仍可独立使用。进攻型职业战技消耗3点耐久或1次术式，落空照常消耗。援护型不耗装备，可保护自身。</p><p>序章结束后，战败可重整队伍，从首回合再战。阵容和搭档可以更改，本章已做的选择仍然有效。</p></section><section><h3>断桥护送须知</h3><p>难民车在3格内有伙伴、2格内没有敌人时，每回合末前进1格。相邻伙伴可主动护送它们前进至多3格。</p><p>为道路留出落脚空位，车队可以穿过伙伴。到达M列即安全撤离。队长带着账册到达M5、M6、N5或N6后，可选择“完成撤离”。</p><p>东北调配器默认从第3回合起伤害桥面单位；侦察战备可延后2回合，旧战局按任务栏显示的回合执行。娜塔莎在2格内可关闭，其他伙伴需相邻。药箱位于D8。</p><h3>第二周 · 庭前议事</h3><p>从断桥返程后，可为一人补训、为受训伙伴选择职业，并邀一组已有羁绊的伙伴深谈。签署行动令后进入第二章战斗。公开听证须保护证人车四轮，或在援军抵达后清场；拦截密令须在时限内击退持令信使。</p><h3>盐湾远征</h3><p>选六人出战。调度室的伙伴交谈可解锁两格内的双人支援。战团每战共用两次号令，消耗发令者行动。第三章先击退各闸守卫，两处闸台均须复位，赫敏的操作距离为两格。第四章可选病舍连续值守或泵房截击。</p>{stagedMission && <p>第三章首闸引来巡兵，最后开闸者带水压表返回 B5 交表。第四章还需将暖炉车从 B5 送至指定阀门一格内。每轮站到车旁护送一次，车毁即败。</p>}<h3>快捷键与提示</h3><p><kbd>N</kbd> 下一位可行动伙伴　<kbd>E</kbd> 结束回合　<kbd>R</kbd> 回溯　<kbd>H</kbd> 手册　<kbd>Esc</kbd> 关闭面板</p><p>地图支持方向键移动焦点。拖动平移地图，右键拖动或 [ / ] 旋转，滚轮或镜头按钮缩放。战术、俯瞰、跟随三种视角可随时切换；“资料”可展开人物信息。近景交战可暂停、加速或跳过，跳过不改变结算。</p><p>存档保存在当前浏览器、当前地址中。自动存档与手动存档分开，也可导出文件。</p></section></div> : null}
      {overlay === 'journal' ? <div className="journal-list">{state.entries.map((entry, i) => <article key={`${i}-${entry}`}><span>{String(i + 1).padStart(2, '0')}</span><p>{entry}</p></article>)}{b ? <><h3>最近战斗记录</h3>{b.logs.slice(-30).reverse().map(l => <article key={l.id} className={`log-${l.kind}`}><span>{l.id}</span><p>{l.text}</p></article>)}</> : null}</div> : null}
      {overlay === 'roster' ? <div className="roster-view"><div className="roster-tabs">{chapterRoster(state).map(id => <button className={rosterHero === id ? 'active' : ''} onClick={() => setRosterHero(id)} key={id}><Portrait id={id} face /><span>{id === 'lan' ? state.name : HEROES[id].name}</span></button>)}</div><div className="roster-details"><Portrait id={rosterHero} /><div><small>{HEROES[rosterHero].origin}</small><h2>{rosterHero === 'lan' ? state.name : HEROES[rosterHero].name}</h2><p>{rosterCareer ? CAREERS[rosterCareer].name : heroUnit(rosterHero,0,0,state).role} · Lv.{state.roster[rosterHero].level}</p><GrowthPreview state={state} hero={rosterHero}/><p>{HEROES[rosterHero].bio}</p><div className="section-rule">个人传承</div><h3>{HEROES[rosterHero].signature.name}</h3><p>{skillSummary(heroUnit(rosterHero,0,0,state))}</p>{rosterCareer && <><div className="section-rule">职业战技</div><h3>{CAREER_ARTS[rosterCareer].name}</h3><p>{artSummary(rosterCareer,HEROES[rosterHero].magic)}</p></>}<p className="growth-note">研修加成：攻击+{state.roster[rosterHero].attack * 2} · 生命+{state.roster[rosterHero].guard * 4} · 双防+{state.roster[rosterHero].guard}</p></div></div><TeamHistory state={state}/><div className="bond-list">{CAMP_EVENTS.map(e => <div key={e.id}><Heart size={16} /><span>{e.pair.map(id => PORTRAIT_NAMES[id]).join(' × ')}</span><b>{state.advancedBond === e.id ? 'B · 并肩作战' : state.events.includes(e.id) ? e.id === 'hermione-liang' ? state.ward ? '结界协作' : '补给协作' : `C · ${state.choices[e.id] === 1 ? e.id === 'harry-zhao' ? '留守接应' : '联合观察' : e.id === 'harry-zhao' ? '共同信号' : '相互掩护'}` : '尚待了解'}</b></div>)}{state.expedition && (['foundry','kiln','beacon'] as const).filter(m=>m==='foundry'||m===state.expedition?.mission||m==='kiln'&&state.expedition?.mission==='beacon').map(m=>{const drill=state.expedition?.drills?.[m];return <div key={m}><Heart size={16}/><span>{fieldStories[m].pair.map(id=>PORTRAIT_NAMES[id]).join(' × ')}</span><b>{drill ? drillEffects[drill] : '尚待交谈'}</b></div>;})}</div></div> : null}
      {overlay === 'save' ? <div className="save-panel"><p>每次行动后自动保存，另保留最近3份有效备份。手动存档独立保留。</p><button className="button primary full" disabled={title || state.stage === 'title'} onClick={manualSave}><Save size={17} />写入手动存档</button><button className="button full" onClick={() => continueGame(loadGame(true))}><History size={17} />读取手动存档</button><button className="button full" disabled={title ? !saved : state.stage === 'title'} onClick={exportSave}><Download size={17} />导出存档文件</button>{recoverySaves().map((snapshot, i) => <button className="button full" key={i} onClick={() => continueGame(snapshot)}>恢复自动备份 {i + 1} · {snapshot.battle ? `第${snapshot.battle.turn}回合` : snapshot.stage === 'camp' ? '学宫' : '剧情'}</button>)}<label className="button full import-button"><Upload size={17} />导入存档文件<input type="file" accept="application/json,.json" onChange={async e => { const input = e.currentTarget, file = input.files?.[0]; input.value = ''; if (!file) return; if (file.size > 5_000_000) { notify('存档文件过大。'); return; } try { const decoded = decodeSave(await file.text()); if (decoded) continueGame(decoded); else notify('存档损坏或版本不兼容，当前进度未更改。'); } catch { notify('文件读取失败，当前进度未更改。'); } }} /></label></div> : null}
      {overlay === 'rewind' ? <div className="rewind-panel"><p>返回某次行动之前，恢复人物、物品、地形、目标与随机状态。相同操作不会重新抽取命中。</p><div className="rewind-count"><History size={22} />剩余 <strong>{b?.rewinds ?? 0}</strong> / 3 次</div>{b?.past.length ? <div className="rewind-list">{b.past.map((p, i) => <button key={i} disabled={b.rewinds <= 0 || (b.phase === 'enemy' && b.status === 'playing')} onClick={() => { act({ type: 'REWIND', index: i }); setOverlay(null); }}><span>第{p.core.turn}回合</span><b>{p.label}</b><RotateCcw size={15} /></button>).reverse()}</div> : <p className="small-print">尚未发生可回溯的行动。</p>}</div> : null}
      {overlay === 'endTurn' ? <div className="confirm-content"><Swords size={35} strokeWidth={1} /><p>还有{b?.units.filter(u => available(b, u)).length ?? 0}位伙伴尚未行动。结束后将进入敌方阶段。</p><div><button className="button" onClick={() => setOverlay(null)}>继续部署</button><button className="button primary" onClick={() => { setOverlay(null); act({ type: 'END_TURN' }); }}>确认结束回合<ChevronRight size={16} /></button></div></div> : null}
      {overlay === 'depart' ? <div className="confirm-content"><Flag size={36} strokeWidth={1} /><p>尚余{state.lessons}次重点指导、{state.activities}点活动额度。启程后，本周日程将结束。</p><div><button className="button" onClick={() => setOverlay(null)}>继续休整</button><button className="button primary" onClick={() => { dispatch({ type: 'DEPART' }); setOverlay(null); }}>现在出发<ArrowRight size={16} /></button></div></div> : null}
      {overlay === 'new' ? <div className="confirm-content"><BookOpen size={36} strokeWidth={1} /><p>新旅程会替换当前自动存档。手动存档仍会保留。</p><div><button className="button" onClick={() => setOverlay(null)}>返回</button><button className="button primary" onClick={start}>开始新旅程</button></div></div> : null}
    </Modal> : null}
    {toast ? <div className="toast" role="status"><Check size={16} />{toast}</div> : null}
    {!title && state.stage === 'battle' && b?.logs.length ? <div className="live-log" aria-live="polite">{playbackCaption(playback.cue,b.logs[b.logs.length - 1].text)}</div> : null}
  </div>;
}

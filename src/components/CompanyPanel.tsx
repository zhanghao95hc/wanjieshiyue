import { useState } from 'react';
import { ArrowRightLeft, Check, HeartHandshake, RefreshCw, Search, UsersRound } from 'lucide-react';
import { Portrait } from './Portrait';
import { GrowthPreview } from './GrowthPreview';
import { SupportStories } from './SupportStories';
import { storyAnswer, storyChoice, supportStory } from '../game/support-stories';
import { growthRoute, growthDirections } from '../game/growth';
import { HEROES } from '../game/data';
import { isHarborHero, specialtyText } from '../game/harbor-crews';
import { WAVES, WORLDS, companyChapter, worldOf } from '../game/company';
import { activeParty, chapterRoster } from '../game/expedition';
import { displayName } from '../game/finale';
import { heroUnit, attackSpeed, skillSummary, rangeFor } from '../game/battle';
import { abilityFor, artSummary, CAREER_ARTS } from '../game/career-arts';
import { catchUpCost, coaching, partnership, partnerBonus, rankNames } from '../game/partnership';
import type { Campaign, CampaignAction, HeroId, Unit } from '../game/types';
import './roster-folio.css';

type Props = { state: Campaign; dispatch: (action: CampaignAction) => void; regroup?: boolean };
const techniques = ['skill', 'art'] as const;
const roles: Record<string, (u: Unit) => boolean> = {
  前排: (u) => u.def >= 12,
  远程: (u) =>
    u.range[1] >= 3 ||
    techniques.some((mode) => abilityFor(u, mode)?.kind === 'damage' && rangeFor(u, mode)[1] >= 3),
  术式: (u) => u.magic,
  治疗: (u) => techniques.some((mode) => abilityFor(u, mode)?.kind === 'heal'),
  控制: (u) => techniques.some((mode) => ['root', 'disarm'].includes(abilityFor(u, mode)?.effect ?? '')),
  群体: (u) => techniques.some((mode) => ['pulse', 'splash'].includes(abilityFor(u, mode)?.tactic ?? '')),
  机动: (u) => u.move >= 6,
};
function Stats({ unit, previous }: { unit: Unit; previous?: Unit }) {
  const stats = [
    ['生命', unit.hp, previous?.hp],
    ['攻击', unit.power, previous?.power],
    ['物防', unit.def, previous?.def],
    ['魔防', unit.res, previous?.res],
    ['攻速', attackSpeed(unit), previous && attackSpeed(previous)],
    ['移动', unit.move, previous?.move],
  ] as const;
  return (
    <dl className="compare-grid">
      {stats.map(([label, value, prior]) => {
        const delta = prior == null ? 0 : value - prior;
        return (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {value}
              {delta !== 0 && (
                <em className={delta > 0 ? 'up' : 'down'}>
                  {delta > 0 ? '+' : ''}
                  {delta}
                </em>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
export function PairPanel({ state, dispatch, regroup }: Props) {
  const party = activeParty(state);
  const [chosen, setChosen] = useState<HeroId[]>(() => state.pair?.filter((id) => party.includes(id)) ?? []);
  const pair: [HeroId, HeroId] | undefined = chosen.length === 2 ? [chosen[0], chosen[1]] : undefined;
  const record = pair && partnership(state, pair);
  const story = pair && supportStory(pair);
  const vow = pair && storyAnswer(pair, storyChoice(state, pair));
  const next = record && record.tier < 3 ? partnerBonus(record.tier + 1) : null;
  const saved = pair && state.pair && pair.every((id) => state.pair!.includes(id));
  const select = (id: HeroId) =>
    setChosen((current) =>
      current.includes(id) ? current.filter((v) => v !== id) : [...current.slice(-1), id],
    );
  return (
    <div className="pair-panel">
      <p>在出战队伍中选两人。相距两格以内时，双方获得支援。</p>
      <div className="pair-grid">
        {party.map((id) => (
          <button key={id} aria-pressed={chosen.includes(id)} onClick={() => select(id)}>
            <Portrait id={id} face />
            <span>{displayName(state, id)}</span>
            {chosen.includes(id) && <Check size={14} />}
          </button>
        ))}
      </div>
      <div className="pair-summary" aria-live="polite">
        {record && pair ? (
          <>
            <div className="pair-portraits" aria-hidden="true">
              {pair.map((id) => (
                <Portrait id={id} key={id} variant="dialogue" />
              ))}
            </div>
            <strong>
              {pair.map((id) => displayName(state, id)).join(' × ')}　{record.name}
            </strong>
            <p>
              协作获胜 {record.victories} 场 · 命中 +{record.hit} · 双防 +{record.defense}
            </p>
            <div className="rank-track">
              {rankNames.map((name, i) => (
                <span key={name} className={record.tier >= i ? 'earned' : ''}>
                  {name}
                </span>
              ))}
            </div>
            {next && (
              <p>
                再协作获胜 1 场　命中 +{next.hit} · 双防 +{next.defense}
              </p>
            )}
            {story && (
              <p className="pair-vow">
                《{story.title}》
                {vow ? vow.text : regroup ? '可在下次备战时阅读' : '在「支援短篇」中约定战术'}
              </p>
            )}
          </>
        ) : (
          <strong>还需选择 {2 - chosen.length} 位伙伴</strong>
        )}
        <p>在支援距离内主动攻击或援护，胜利后记一次。更换搭档会保留共同战历。</p>
      </div>
      <div className="pair-actions">
        {state.pair && (
          <button
            className="button"
            onClick={() => {
              dispatch({ type: 'PAIR' });
              setChosen([]);
            }}
          >
            解除搭档
          </button>
        )}
        <button
          className="button primary"
          disabled={!pair || !!saved}
          onClick={() => dispatch({ type: 'PAIR', pair })}
        >
          {saved ? '已结伴' : '确认结伴'}
        </button>
      </div>
    </div>
  );
}
export function CompanyPanel({ state, dispatch, regroup = false }: Props) {
  const [slot, setSlot] = useState(1);
  const [selectedFilter, setFilter] = useState('本章报到');
  const [role, setRole] = useState('');
  const [query, setQuery] = useState('');
  const [inspected, inspect] = useState<HeroId | null>(null);
  const [pairing, setPairing] = useState(false);
  const roster = chapterRoster(state),
    party = activeParty(state),
    chapter = companyChapter(state);
  const arrivals: HeroId[] = [...(WAVES[chapter - 1] ?? [])];
  if (chapter === 3) arrivals.push('liang', 'hermione');
  if (chapter === 4) arrivals.push('eve');
  const filter = !arrivals.length && selectedFilter === '本章报到' ? '全部' : selectedFilter;
  const index = Math.min(slot, party.length),
    current = party[index];
  const candidates = roster.filter((id) => {
    if (
      filter === '远征新援'
        ? !isHarborHero(id)
        : filter === '本章报到'
          ? !arrivals.includes(id)
          : filter !== '全部' && worldOf(id) !== filter
    )
      return false;
    const h = HEROES[id];
    const unit = heroUnit(id, 0, 0, state);
    const route = growthRoute(id).name;
    if (role && (role.startsWith('growth-') ? role !== 'growth-' + route : !roles[role](unit))) return false;
    return [
      displayName(state, id),
      h.signature.name,
      h.role,
      h.weapon,
      unit.role,
      worldOf(id),
      route,
      specialtyText(id),
      h.signature.description,
      abilityFor(unit, 'art')?.name ?? '',
    ].some((value) => value.includes(query.trim()));
  });
  if (filter === '本章报到') candidates.sort((a, b) => Number(isHarborHero(b)) - Number(isHarborHero(a)));
  const id =
    inspected && candidates.includes(inspected)
      ? inspected
      : (candidates.find((id) => !party.includes(id)) ?? candidates[0]);
  const hero = id && HEROES[id],
    u = id && heroUnit(id, 0, 0, state);
  const old = current && current !== id ? heroUnit(current, 0, 0, state) : undefined;
  const onTeam = party.includes(id),
    locked = id === 'lan' || id === current || (onTeam && !current);
  const coach = id && coaching(state, id);
  const pairActive = state.pair?.every((v) => party.includes(v));
  const reset = () => {
    setFilter('全部');
    setRole('');
    setQuery('');
    inspect(null);
  };
  const pairLabel = state.pair
    ? state.pair.map((v) => displayName(state, v)).join(' × ') + (pairActive ? '' : ' · 休整')
    : '选择搭档';
  return (
    <section className="company-panel roster-folio" aria-label="出战编队">
      <header className="company-heading">
        <span>
          <UsersRound size={16} aria-hidden="true" />
          出战 {party.length}/6　·　名册 {roster.length} 人
        </span>
        {!regroup && (
          <SupportStories
            state={state}
            dispatch={dispatch}
            onDeploy={() => {
              reset();
              setPairing(false);
            }}
          />
        )}
        <button className="pair-link" aria-pressed={pairing} onClick={() => setPairing((v) => !v)}>
          <HeartHandshake size={16} />
          {pairing ? '返回编队' : pairLabel}
        </button>
      </header>
      {pairing ? (
        <PairPanel state={state} dispatch={dispatch} regroup={regroup} />
      ) : (
        <>
          <div className="company-slots">
            {Array.from({ length: 6 }, (_, i) => {
              const who = party[i];
              return (
                <button
                  key={i}
                  disabled={i === 0 || i > party.length}
                  aria-pressed={index === i}
                  aria-label={`位置${i + 1} ${who ? displayName(state, who) : '空位'}`}
                  onClick={() => setSlot(i)}
                >
                  {who && <Portrait id={who} face />}
                  <span className="slot-name">{who ? displayName(state, who) : '空位'}</span>
                  {i === 0 && <small>队长</small>}
                </button>
              );
            })}
          </div>
          <div className="company-filter">
            <label className="company-search">
              <Search size={14} />
              <input
                aria-label="搜索姓名或战技"
                placeholder="姓名、阵营或战技"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (filter === '本章报到') setFilter('全部');
                  inspect(null);
                }}
              />
            </label>
            <select
              aria-label="伙伴名册"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                inspect(null);
              }}
            >
              {[
                ...(arrivals.length ? ['本章报到'] : []),
                ...(chapter >= 3 ? ['远征新援'] : []),
                '全部',
                ...WORLDS,
              ].map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            <select
              aria-label="战斗职责"
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                if (filter === '本章报到') setFilter('全部');
                inspect(null);
              }}
            >
              <option value="">全职责</option>
              <optgroup label="战斗职责">
                {Object.keys(roles).map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </optgroup>
              <optgroup label="成长方向">
                {growthDirections.map((name) => (
                  <option key={name} value={'growth-' + name}>
                    {name}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
          <div className="company-list" key={filter + role + query}>
            {candidates.map((who) => (
              <button
                key={who}
                data-hero={who}
                title={HEROES[who].quote}
                aria-pressed={id === who}
                onClick={() => inspect(who)}
              >
                <Portrait id={who} face />
                <span>
                  <strong>{displayName(state, who)}</strong>
                  <small>{HEROES[who].role}</small>
                </span>
                {party.includes(who) ? (
                  <em>在阵</em>
                ) : isHarborHero(who) && arrivals.includes(who) ? (
                  <em>新</em>
                ) : null}
              </button>
            ))}
          </div>
          {!id ? (
            <div className="company-empty">
              <p>没有符合条件的伙伴</p>
              <button className="button" onClick={reset}>
                <RefreshCw size={14} />
                清除筛选
              </button>
            </div>
          ) : (
            <article className="company-card" aria-live="polite">
              <div className="candidate">
                <Portrait id={id} variant="dialogue" />
                <div>
                  <strong>
                    {displayName(state, id)} <small>Lv.{state.roster[id].level}</small>
                  </strong>
                  <p>
                    {worldOf(id)} · {u.role} · {u.magic ? '术式' : '物理'}{' '}
                    {u.range[0] === u.range[1] ? u.range[0] : u.range.join('–')} 格
                  </p>
                </div>
              </div>
              {old && (
                <small className="compare-hint">
                  与{displayName(state, current)}相比 <span>+ 提升　− 降低</span>
                </small>
              )}
              <Stats unit={u} previous={old} />
              <GrowthPreview
                state={state}
                hero={id}
                coachTo={!regroup && coach.eligible && !coach.used ? chapter : undefined}
              />
              <p className="skill-copy">
                <b>
                  {hero.signature.name} · 每战 {u.maxSkills} 次
                </b>
                　{skillSummary(u)}
              </p>
              {u.career && (
                <p className="skill-copy">
                  <b>职业技 · {CAREER_ARTS[u.career].name}</b>　{artSummary(u.career, u.magic)}
                </p>
              )}
              {!regroup && coach.eligible && !coach.used && (
                <button
                  className="coach-button"
                  disabled={!coach.available}
                  onClick={() => dispatch({ type: 'COACH', hero: id })}
                >
                  合练至 Lv.{chapter} · 本章一次 · 花费 {catchUpCost} / 持有 {state.gold}
                </button>
              )}
              <button
                className="button primary full"
                disabled={locked}
                onClick={() => {
                  inspect(id);
                  dispatch({ type: 'FIELD_SWAP', slot: index, hero: id });
                }}
              >
                {!locked && <ArrowRightLeft size={16} aria-hidden="true" />}
                {id === 'lan'
                  ? '队长固定出战'
                  : id === current
                    ? '已在此位置'
                    : !current
                      ? onTeam
                        ? '请选择候补'
                        : `调入${hero.name} · 补上空位`
                      : onTeam
                        ? `${hero.name} 与 ${displayName(state, current)} 互换位置`
                        : `调入${hero.name} · 替换${displayName(state, current)}`}
              </button>
            </article>
          )}
        </>
      )}
    </section>
  );
}

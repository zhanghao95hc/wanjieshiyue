import { ChevronDown, TrendingUp } from 'lucide-react';
import { heroUnit } from '../game/battle';
import { HEROES } from '../game/data';
import { Portrait } from './Portrait';
import {
  experienceStep,
  growthRoute,
  growthText,
  levelCap,
  levelGains,
  statNames,
  talentAt,
} from '../game/growth';
import type { Campaign, HeroId } from '../game/types';
import './growth.css';

function ExperienceBar({ state, hero }: { state: Campaign; hero: HeroId }) {
  const { level, xp } = state.roster[hero];
  if (level === levelCap) return <span>已满级</span>;
  return (
    <span className="growth-xp">
      <progress value={xp} max={experienceStep} aria-label="本级经验" />
      <span>
        经验 {xp}/{experienceStep}
      </span>
    </span>
  );
}

export function GrowthPreview({ state, hero, coachTo }: { state: Campaign; hero: HeroId; coachTo?: number }) {
  const { level } = state.roster[hero];
  const route = growthRoute(hero);
  const unit = heroUnit(hero, 0, 0, state);
  const deployed = state.stage === 'battle' && state.battle?.units.find((u) => u.hero === hero);
  const fields = Object.keys(statNames) as (keyof typeof statNames)[];
  const differs =
    deployed &&
    fields.some((key) => (key === 'hp' ? deployed.maxHp !== unit.maxHp : deployed[key] !== unit[key]));
  const next = Math.min(level + 1, levelCap);
  const increase = levelGains(hero, level, next);
  const future = Array.from({ length: Math.min(4, levelCap - level) }, (_, i) => level + i + 1);
  return (
    <>
      <details className="growth-preview">
        <summary tabIndex={0}>
          <span className="growth-heading">
            <b>
              <TrendingUp size={15} aria-hidden="true" />
              成长 · {route.name}
            </b>
            <ExperienceBar state={state} hero={hero} />
            <ChevronDown size={16} aria-hidden="true" />
          </span>
          {level < levelCap && (
            <span className="growth-next">
              <b>Lv.{next}</b> {growthText(hero, level, next)}
            </span>
          )}
        </summary>
        <div className="growth-expanded">
          <strong>
            Lv.{level} 能力{level < levelCap && '与下一级提升'}
          </strong>
          {differs && <div>本场保留出战时的能力。下表按下一次部署计算。</div>}
          <dl className="growth-values">
            {fields.map((key) => (
              <div key={key}>
                <dt>{statNames[key]}</dt>
                <dd>
                  {unit[key]}
                  {!!increase[key] && <em>+{increase[key]}</em>}
                </dd>
              </div>
            ))}
          </dl>
          {future.length > 0 && (
            <>
              <strong>个人专长</strong>
              <ol className="growth-cycle">
                {future.map((lv) => (
                  <li key={lv}>
                    <span>Lv.{lv}</span>
                    <b>{talentAt(hero, lv)}</b>
                  </li>
                ))}
              </ol>
              <div>
                每级生命+2、攻击+1、力量+1。升至奇数级另加双防各1点。上列专长随等级额外增加，转职不改变成长。
              </div>
            </>
          )}
          <div>{route.benefit}每5点力量可抵消1点装备负重。</div>
        </div>
      </details>
      {coachTo && coachTo > level && (
        <aside className="growth-coach">
          <b>合练至 Lv.{coachTo}</b>　{growthText(hero, level, coachTo)}。保留当前经验。
        </aside>
      )}
    </>
  );
}

export function GrowthReport({ state }: { state: Campaign }) {
  return state.result?.growth?.map(({ hero, before, after, xp }) => {
    const leveled = after > before;
    return (
      <div className="growth-result growth-record" key={hero}>
        <Portrait id={hero} face className="growth-likeness" />
        <strong>{hero === 'lan' ? state.name : HEROES[hero].name}</strong>
        <span>
          经验 +{xp} · Lv.{before}
          {leveled && <b> → {after}</b>}
        </span>
        <ExperienceBar state={state} hero={hero} />
        {leveled && (
          <small>
            <b>{growthRoute(hero).name}</b>　{growthText(hero, before, after)}
          </small>
        )}
      </div>
    );
  });
}

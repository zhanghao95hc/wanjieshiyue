import { Check, ChevronRight, LockKeyhole } from 'lucide-react';
import { canCertify, CAREERS, promotionChapter, promotionLevel, promotions } from '../game/careers';
import { companyChapter } from '../game/company';
import { artSummary, CAREER_ARTS } from '../game/career-arts';
import { attackSpeed, heroUnit, rangeFor } from '../game/battle';
import type { Campaign, CampaignAction, Career, HeroId } from '../game/types';
import './careers.css';

export function CareerSelect({
  state,
  hero,
  dispatch,
}: {
  state: Campaign;
  hero: HeroId;
  dispatch: (a: CampaignAction) => void;
}) {
  const { career, level } = state.roster[hero];
  const unit = heroUnit(hero, 0, 0, state);
  const [min, max] = rangeFor(unit, 'skill');
  const senior = career && CAREERS[career].from;
  const canPromote = companyChapter(state) >= promotionChapter && level >= promotionLevel;
  const hint = !canPromote
    ? `第 ${promotionChapter} 章起，达到 Lv.${promotionLevel} 可晋升右侧高级职业。`
    : senior
      ? '已晋升。选择左侧中级职业可重选路线。'
      : career
        ? '点击同一行的高级职业晋升，或重选中级职业。'
        : '先选择左侧中级职业，再点击同一行的高级职业。';
  function option(id: Career) {
    const selected = career === id;
    const locked = !selected && !canCertify(state, hero, id);
    const detail = CAREERS[id];
    return (
      <button
        type="button"
        data-career={id}
        title={artSummary(id,unit.magic)}
        disabled={locked}
        aria-pressed={selected}
        onClick={() => dispatch({ type: 'CERTIFY', hero, career: id })}
      >
        <strong>
          {detail.name}
          {selected && <Check size={14} aria-hidden="true" />}
          {locked && <LockKeyhole size={12} aria-hidden="true" />}
        </strong>
        <small>{detail.effect}</small>
        <small className="career-art-name">{CAREER_ARTS[id].name} · {CAREER_ARTS[id].description}</small>
      </button>
    );
  }
  return (
    <fieldset className="career-tree">
      <legend>职业认证</legend>
      <div className="career-readout" aria-live="polite">
        <b>
          {unit.name} · Lv.{level} · {unit.role}
        </b>
        <span>
          移动 {unit.move}　攻速 {attackSpeed(unit)}　个人技 {min === max ? min : min + '–' + max} 格 ×{' '}
          {unit.maxSkills}
        </span>
      </div>
      {career && <p className="career-art-readout"><b>职业技 · {CAREER_ARTS[career].name}</b>　{artSummary(career,unit.magic)}</p>}
      <p>{hint}换职免费，职业技随当前职业更换，每战单独可用一次。</p>
      <div className="career-track career-tier">
        <span>中级</span>
        <span>高级</span>
      </div>
      {promotions.map((id) => (
        <div className="career-track" key={id}>
          {option(CAREERS[id].from!)}
          <ChevronRight size={14} aria-hidden="true" />
          {option(id)}
        </div>
      ))}
    </fieldset>
  );
}

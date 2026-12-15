import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { RefObject } from 'react';
import type { Battle, BattleAction, BattleIntent, Mode, Unit } from '../game/types';
import { UnitCommands } from './UnitCommands';
import { CombatPreview } from './CombatPreview';
import { Portrait } from './Portrait';
import { actorArt } from '../game/actor-art';

interface Props {
  battle: Battle; unit: Unit; target?: Unit; mode: Mode;
  viewport: RefObject<HTMLDivElement | null>;
  choose: (intent: BattleIntent) => void; dismiss: () => void;
  clearTarget: () => void; act: (action: BattleAction) => void;
}
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));
const overlap = (a: { x: number; y: number; width: number; height: number }, b: DOMRect) => Math.max(0, Math.min(a.x + a.width, b.right) - Math.max(a.x, b.left)) * Math.max(0, Math.min(a.y + a.height, b.bottom) - Math.max(a.y, b.top));

export function ActionPopover({ battle, unit, target, mode, viewport, choose, dismiss, clearTarget, act }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ x: number; y: number; width: number; maxHeight: number; visible: boolean; placement: string } | null>(null);
  const preferredWidth = target ? 320 : 248;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const timer = requestAnimationFrame(() => panel.current?.querySelector<HTMLButtonElement>(target ? '.prediction-back' : '.local-command:not(:disabled)')?.focus({ preventScroll: true }));
    return () => { cancelAnimationFrame(timer); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, [unit.id, target?.id]);
  // The parent's map ref is attached before passive effects run, including on first mount.
  useEffect(() => {
    viewport.current?.querySelector<HTMLElement>(`[data-unit="${unit.id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
  }, [unit.id, unit.x, unit.y, viewport]);

  useEffect(() => {
    const root = viewport.current, element = panel.current;
    if (!root || !element) return;
    let frame = 0;
    const update = () => {
      const anchor = root.querySelector<HTMLElement>(`[data-unit="${unit.id}"]`);
      if (!anchor) return;
      const view = root.getBoundingClientRect(), a = anchor.getBoundingClientRect();
      const headerBottom = document.querySelector('.game-header')?.getBoundingClientRect().bottom ?? 0;
      const left = Math.max(8, view.left + 6), right = Math.min(innerWidth - 8, view.right - 6);
      const top = Math.max(8, headerBottom + 6, view.top + 6), bottom = Math.min(innerHeight - 8, view.bottom - 6);
      const sideSpace = Math.max(a.left - left - 12, right - a.right - 12);
      const compactWidth = innerWidth <= 700 ? Math.max(target ? 200 : 174, sideSpace) : preferredWidth;
      const width = Math.min(preferredWidth, compactWidth, Math.max(180, right - left));
      // In the full-board view a menu can replace the nearer illustration
      // without covering a destination. Retain anchored placement on zoom.
      const margin = parseFloat(root.style.getPropertyValue('--wing-space'));
      const dock = root.querySelector('.field-guide')?.getBoundingClientRect().width && margin > width + 14;
      const side = a.left + a.width / 2 < view.left + view.width / 2 ? 'left' : 'right';
      const reserveTop = dock && side === 'right' && root.querySelector('.camera-controls') ? 50 : 0;
      const reserveBottom = dock && side === 'right' ? 48 : 0;
      const maxHeight = Math.max(72, bottom - top - reserveTop - reserveBottom);
      const height = Math.min(element.scrollHeight + 2, maxHeight);
      const footY = a.top + a.height * .78, centreX = a.left + a.width / 2;
      const candidates = [
        { x: a.right + 12, y: footY - height / 2, placement: 'right' },
        { x: a.left - width - 12, y: footY - height / 2, placement: 'left' },
        { x: centreX - width / 2, y: a.top - a.height * .45 - height - 12, placement: 'above' },
        { x: centreX - width / 2, y: footY + 26, placement: 'below' },
      ].map(c => ({ ...c, x: clamp(c.x, left, right - width), y: clamp(c.y, top, bottom - height), width, height }));
      const bodies = [...root.querySelectorAll<HTMLElement>('[data-unit]')].map(el => {
        const r = el.getBoundingClientRect();
        return { weight: el.dataset.unit === unit.id ? 1000 : el.dataset.unit === target?.id ? 200 : 3, rect: new DOMRect(r.left, r.top - r.height * .45, r.width, r.height * 1.45) };
      });
      const score = (c: typeof candidates[number]) => bodies.reduce((total, body) => total + overlap(c, body.rect) * body.weight, 0) + Math.hypot(c.x + width / 2 - centreX, c.y + height / 2 - footY) * .15;
      candidates.sort((a, b) => score(a) - score(b));
      const best = dock ? {
        x: side === 'left' ? view.left + margin - width - 6 : view.right - margin + 6,
        y: clamp(footY - height / 2, top + reserveTop, bottom - reserveBottom - height),
        width, height, placement: side,
      } : candidates[0];
      const visible = a.right >= left && a.left <= right && footY >= top && a.top <= bottom && bottom - top >= 72;
      const covered = ['left', 'right'].find((_, i) => {
        const item = root.querySelector(i ? '.field-objectives' : '.field-portrait');
        return item && overlap(best, item.getBoundingClientRect()) > 0;
      });
      root.dataset.commandSide = visible ? covered ?? '' : '';
      const next = { x: best.x, y: best.y, width, maxHeight, visible, placement: best.placement };
      setPosition(previous => previous && Object.keys(next).every(k => previous[k as keyof typeof previous] === next[k as keyof typeof next]) ? previous : next);
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(update); };
    update();
    const observer = new ResizeObserver(schedule); observer.observe(root); observer.observe(element);
    // Zoom can resize the painting without resizing its scrolling viewport.
    const board = root.querySelector('.battle-board');
    if (board) observer.observe(board);
    window.addEventListener('resize', schedule); window.addEventListener('scroll', schedule, true);
    root.addEventListener('camera-change', schedule);
    return () => { delete root.dataset.commandSide; observer.disconnect(); cancelAnimationFrame(frame); window.removeEventListener('resize', schedule); window.removeEventListener('scroll', schedule, true); root.removeEventListener('camera-change', schedule); };
  }, [battle.serial, unit.id, unit.x, unit.y, target?.id, preferredWidth, viewport]);

  return createPortal(<div ref={panel} className={`action-popover ${target ? 'preview-popover' : ''}`} role="dialog" aria-modal="false" aria-label={`${unit.name}的行动`} data-actor={unit.id} data-placement={position?.placement}
    style={{ left: position?.x ?? 0, top: position?.y ?? 0, width: position?.width ?? preferredWidth, maxHeight: position?.maxHeight, visibility: position?.visible ? 'visible' : 'hidden' }}>
    <div className="popover-heading">
      {!target && <Portrait id={actorArt(unit)} face className="command-face" />}
      <strong>{unit.name}</strong>
      <span>{target ? '确认行动' : unit.moved ? '移动后行动' : '选择行动'}</span>
      <button className="icon-button" aria-label="收起行动菜单" onClick={dismiss}><X size={15} /></button>
    </div>
    {target ? <CombatPreview battle={battle} unit={unit} target={target} mode={mode} locked={false} back={clearTarget} act={act} /> : <UnitCommands battle={battle} unit={unit} locked={false} choose={choose} act={act} />}
  </div>, document.body);
}

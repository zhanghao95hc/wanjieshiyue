import { welcomeRecruits } from './company';
import type { BattleCore, BattleLog, Campaign, Unit } from './types';
import { repairSceneryPositions } from './battlefield';
import { record, validCampaign } from './save-validation';

const AUTO_KEY = 'worlds-oath.prologue.v1.auto';
const MANUAL_KEY = 'worlds-oath.prologue.v1.manual';
const BACKUP_KEY = 'worlds-oath.prologue.v1.backups';

// Repeated immutable records account for most of a late battle's 48 checkpoints.
function pool<T>() {
  const values: T[] = [], indices = new Map<string, number>();
  const index = (value: T) => {
    const key = JSON.stringify(value), known = indices.get(key);
    if (known !== undefined) return known;
    indices.set(key, values.length); values.push(value); return values.length - 1;
  };
  return { values, index };
}

function unpack(wrapper: Record<string, unknown>): boolean {
  if (!record(wrapper.tables) || !record(wrapper.state) || !record(wrapper.state.battle)) return false;
  const { units, logs } = wrapper.tables, b = wrapper.state.battle;
  if (!Array.isArray(units) || units.length > 1470 || !Array.isArray(logs) || logs.length > 4900 || !Array.isArray(b.past) || b.past.length > 48) return false;
  const expand = (indices: unknown, values: unknown[], max: number) => {
    if (!Array.isArray(indices) || indices.length > max) throw Error('Invalid checkpoint');
    return indices.map(id => {
      if (!Number.isInteger(id) || id < 0 || id >= values.length || !record(values[id])) throw Error('Invalid record');
      return { ...values[id] };
    });
  };
  for (const core of [b, ...b.past.map(p => record(p) && p.core)]) {
    if (!record(core)) return false;
    core.units = expand(core.units, units, 30);
    core.logs = expand(core.logs, logs, 100);
  }
  return true;
}

export function decodeSave(raw: string | null): Campaign | null {
  if (!raw || raw.length > 5_000_000) return null;
  try {
    const wrapper: unknown = JSON.parse(raw);
    if (!record(wrapper) || wrapper.format !== 'worlds-oath' || ![1, 2, 3].includes(wrapper.version as number) || (wrapper.version === 3 && !unpack(wrapper)) || !validCampaign(wrapper.state)) return null;
    const campaign = wrapper.state as Campaign;
    if (campaign.battle) {
      repairSceneryPositions(campaign.battle);
      campaign.battle.past.forEach(p => repairSceneryPositions(p.core));
    }
    return welcomeRecruits(campaign);
  } catch { return null; }
}
export function encodeSave(state: Campaign): string {
  const b = state.battle;
  if (!b || !b.past.length || !b.past.every(p => p?.core && Array.isArray(p.core.units) && Array.isArray(p.core.logs))) {
    return JSON.stringify({ format: 'worlds-oath', version: 2, saved: Date.now(), state });
  }
  const units = pool<Unit>(), logs = pool<BattleLog>();
  const pack = (core: BattleCore) => ({ ...core, units: core.units.map(units.index), logs: core.logs.map(logs.index) });
  const battle = { ...pack(b), past: b.past.map(p => ({ label: p.label, core: pack(p.core) })), rewinds: b.rewinds };
  return JSON.stringify({ format: 'worlds-oath', version: 3, saved: Date.now(), state: { ...state, battle }, tables: { units: units.values, logs: logs.values } });

}
function backupFiles(): string[] {
  try {
    const files: unknown = JSON.parse(localStorage.getItem(BACKUP_KEY) ?? '[]');
    return Array.isArray(files) ? files.slice(0, 3).filter((x): x is string => typeof x === 'string') : [];
  } catch { return []; }
}

export function recoverySaves(): Campaign[] {
  return backupFiles().map(decodeSave).filter((s): s is Campaign => !!s);
}

export function saveGame(state: Campaign, manual = false): boolean {
  if (!validCampaign(state)) return false;
  try {
    const raw = encodeSave(state), key = manual ? MANUAL_KEY : AUTO_KEY;
    const previous = manual ? null : localStorage.getItem(AUTO_KEY);
    let files = backupFiles();
    // Give the new primary or manual save priority over older automatic backups.
    for (;;) {
      try { localStorage.setItem(key, raw); break; }
      catch (error) {
        if (!files.length || !(error instanceof DOMException && error.name === 'QuotaExceededError')) throw error;
        files = files.slice(0, -1); localStorage.setItem(BACKUP_KEY, JSON.stringify(files));
      }
    }
    if (previous && decodeSave(previous) && previous.slice(previous.indexOf('"state":')) !== raw.slice(raw.indexOf('"state":'))) {
      files = [previous, ...files].slice(0, 3);
      while (files.length) {
        try { localStorage.setItem(BACKUP_KEY, JSON.stringify(files)); break; }
        catch { files.pop(); }
      }
    }
    return true;
  } catch { return false; }
}
export function loadGame(manual = false): Campaign | null {
  try { return decodeSave(localStorage.getItem(manual ? MANUAL_KEY : AUTO_KEY)) ?? (!manual ? recoverySaves()[0] ?? null : null); } catch { return null; }
}

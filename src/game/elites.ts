import { principal, type Principal } from './actor-art';
import type { BattleCore, Unit } from './types';

type Stance = {
  name: string;
  mark: string;
  tone: 'danger' | 'window' | 'watch';
  state: string;
  hint: string;
  outgoing?: number;
  incoming?: number | ((attacker: Unit) => number);
  incomingHit?: number;
};

// Only persistent battle facts determine a stance. In particular, a replay does not
// advance a timer or consult the campaign's current difficulty or user settings.
const stances: Record<Principal, (battle: BattleCore, unit: Unit) => Stance> = {
  oracle: (b) => {
    const name = '共鸣脉冲';
    const hint = '关闭 K3 调配器可永久中断。也可在奇数回合接近。';
    if (b.device)
      return {
        name,
        mark: '断流',
        tone: 'window',
        state: '调配器已停，执事受击 +2',
        hint: '共鸣不会恢复。',
        incoming: 2,
      };
    return b.turn % 2 === 0
      ? { name, mark: '共鸣', tone: 'danger', state: '偶数回合，执事每击 +3', hint, outgoing: 3 }
      : { name, mark: '蓄势', tone: 'watch', state: '本轮普通，下轮执事每击 +3', hint };
  },
  courier: (b, u) => {
    const name = '护印阵';
    const escort = b.units.find(
      (other) => other.id === 'escort' && other.side === 'enemy' && other.hp > 0 && !other.escaped,
    );
    const distance = escort && Math.abs(escort.x - u.x) + Math.abs(escort.y - u.y);
    return escort && !escort.disarm && distance !== undefined && distance <= 3
      ? {
          name,
          mark: '护印',
          tone: 'danger',
          state: '护卫距信使 ' + distance + ' 格，信使受击 −3',
          hint: '击退或缴械「信使护卫」可破阵。护卫只保护 3 格内的信使。',
          incoming: -3,
        }
      : {
          name,
          mark: '孤立',
          tone: 'window',
          state: '信使失去保护，受击 +2',
          hint: !escort
            ? '护卫已撤退，保护不会恢复。'
            : escort.disarm
              ? '护卫已被缴械，到他下次行动结束前集中进攻。'
              : '护卫回到 3 格内就能恢复保护。',
          incoming: 2,
        };
  },
  north: (_, u) => ({
    name: '纵横水幕',
    mark: '水幕',
    tone: 'watch',
    state: '同排或同列受击 −3，其余方位 +2',
    hint: '换到与守卫不同行、不同列的格子再发动远程攻击。',
    incoming: (attacker) => (attacker.x === u.x || attacker.y === u.y ? -3 : 2),
  }),
  south: (_, u) => {
    const name = '闸门重甲';
    return u.armorBreak
      ? {
          name,
          mark: '甲裂',
          tone: 'window',
          state: '破甲中，所有直接受击 +2',
          hint: '守卫行动结束后重甲恢复。',
          incoming: 2,
        }
      : {
          name,
          mark: '重甲',
          tone: 'danger',
          state: '受物理伤害 −3，术式伤害 +2',
          hint: '改用术式，或先施加破甲再让同伴跟进。',
          incoming: (attacker) => (attacker.magic ? 2 : -3),
        };
  },
  foreman: (b) => {
    const name = '蒸汽增压';
    const ward = b.field?.priority === 'ward';
    const valve = ward ? '病舍南阀' : '泵房北阀';
    return b.field?.opened.includes(ward ? 'south' : 'north')
      ? {
          name,
          mark: '泄压',
          tone: 'window',
          state: valve + '已开，监工每击 −2',
          hint: '增压已解除，阀门不必再操作。',
          outgoing: -2,
        }
      : {
          name,
          mark: '增压',
          tone: 'danger',
          state: '监工每击 +2，受击 −2',
          hint: '先打开' + valve + '，可解除减伤并削弱攻击。',
          outgoing: 2,
          incoming: -2,
        };
  },
  fogmaster: (b) => {
    const name = '雾隐';
    const count = ['north', 'south'].filter((id) => b.field?.opened.includes(id)).length;
    if (!count)
      return {
        name,
        mark: '浓雾',
        tone: 'danger',
        state: '对守塔人的命中 −15',
        hint: '先点亮任一引灯驱雾，双灯齐亮更易命中。',
        incomingHit: -15,
      };
    if (count === 1)
      return {
        name,
        mark: '散雾',
        tone: 'watch',
        state: '一盏引灯已亮，命中恢复正常',
        hint: '再点亮另一盏，对守塔人命中 +10。',
      };
    return {
      name,
      mark: '显形',
      tone: 'window',
      state: '双灯齐亮，对守塔人命中 +10',
      hint: '可趁机交战，也可直接执行灯塔任务。',
      incomingHit: 10,
    };
  },
};

export function eliteStance(b: BattleCore, u: Unit) {
  if (!b.elites || u.hp <= 0 || u.escaped) return;
  const rank = principal(u);
  return rank && stances[rank](b, u);
}

const signed = (n: number) => (n > 0 ? '+' + n : '−' + Math.abs(n));

// Forecast, both sides' AI simulations, and each resolved strike share these corrections.
// They never apply to a fixed value such as tide, burning, area damage or healing.
export function eliteStrike(b: BattleCore, actor: Unit, target: Unit) {
  if (!b.elites) return;
  const attacking = actor.side === 'enemy';
  const stance = eliteStance(b, attacking ? actor : target);
  if (!stance) return;
  const damage =
    (attacking
      ? stance.outgoing
      : typeof stance.incoming === 'function'
        ? stance.incoming(actor)
        : stance.incoming) ?? 0;
  const hit = attacking ? 0 : (stance.incomingHit ?? 0);
  if (!damage && !hit) return;
  const label = stance.name + ' · ' + (damage ? '伤害 ' + signed(damage) : '命中 ' + signed(hit));
  return { damage, hit, label };
}

export function eliteChanges(before: BattleCore, after: BattleCore) {
  if (!after.elites || after.status !== 'playing') return [];
  return after.units.flatMap((u) => {
    const now = eliteStance(after, u);
    if (!now) return [];
    const old = before.units.find((other) => other.id === u.id);
    if (old && eliteStance(before, old)?.mark === now.mark) return [];
    return [
      {
        unit: u.id,
        text: u.name + ' · ' + now.name + '　' + now.state + '。',
        danger: now.tone === 'danger',
      },
    ];
  });
}

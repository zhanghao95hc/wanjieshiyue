import { readFileSync } from 'node:fs';
import { expect, describe, it } from 'vitest';
import { actorArt, actorBust, principal } from '../src/game/actor-art';
import { animationUrl, expeditionPose, spatialActorUrl } from '../src/game/animation-assets';
import { RECRUITS } from '../src/game/company';
import { createBattle } from '../src/game/battle';
import { newCampaign } from '../src/game/campaign';
import { usesProjectile } from '../src/game/motion';
import { decodeSave } from '../src/game/storage';
import { PerspectiveCamera, Texture, Vector3 } from 'three';
import { createHorizon, frameHorizon, horizonUrl } from '../src/scene/horizon';
import { playbackCaption, type PlaybackCue } from '../src/game/playback';

const camp = decodeSave(readFileSync(new URL('../docs/潮痕工坊_章节起点.json', import.meta.url), 'utf8'))!;
const foundry = createBattle(camp, 'foundry');
const actors = [
  ...createBattle(newCampaign(), 'bridge').units,
  ...createBattle(newCampaign(), 'warrant').units,
  ...foundry.units,
  ...createBattle(
    decodeSave(readFileSync(new URL('../docs/归航灯塔_章节起点.json', import.meta.url), 'utf8'))!,
    'beacon',
  ).units,
  ...createBattle({ ...camp, expedition: { ...camp.expedition!, mission: 'kiln', priority: 'pump' } }, 'kiln')
    .units,
];
function webp(path: string) {
  const data = readFileSync(new URL('../public' + path, import.meta.url));
  expect(data.subarray(8, 16).toString()).toBe('WEBPVP8X');
  expect(data[20] & 0x10).toBe(0x10);
  return [data.readUIntLE(24, 3) + 1, data.readUIntLE(27, 3) + 1];
}
const cue: PlaybackCue = {
  id: 'a',
  kind: 'strike',
  actor: 'guanyu',
  target: 'keeper-south',
  before: foundry,
  after: foundry,
  duration: 1600,
  progress: 0.5,
  impact: 0.5,
  label: '',
  detail: '',
};
describe('双视角的二维动作与旧档', () => {
  it.each([
    ['e5', 'oracle'],
    ['courier', 'courier'],
    ['keeper-north', 'north'],
    ['keeper-south', 'south'],
    ['overseer', 'foreman'],
    ['fogmaster', 'fogmaster'],
  ])('%s 使用专属图集与头像，不改存档兵种', (id, sheet) => {
    const u = actors.find((v) => v.id === id)!;
    const portrait = u.portrait;
    const art = principal(u)!;
    expect(actorArt(u)).toBe(sheet);
    expect(art).toBe(sheet);
    expect(animationUrl(art)).toBe(spatialActorUrl(art));
    expect(webp(animationUrl(art))).toEqual([1536, 768]);
    expect(webp(actorBust(art))).toEqual([240, 240]);
    expect(u.portrait).toBe(portrait);
    expect(actorArt({ ...u, side: 'ally' })).toBe(portrait);
  });
  it('保留普通棋子及其兵种的原图集', () => {
    const soldier = actors.find((u) => u.id === 'e4')!;
    expect(principal(soldier)).toBeUndefined();
    expect(animationUrl(actorArt(soldier))).toBe('/assets/animations/mage.webp');
    expect(spatialActorUrl(actorArt(soldier))).toBe('/assets/spatial/mage.webp');
  });
  it.each(RECRUITS)('%s 的新图集和两步行走', (id) => {
    expect(animationUrl(id)).toBe(spatialActorUrl(id));
    expect(animationUrl(id)).toMatch(/^\/assets\/actors-v1[012]\//);
    const hit = { ...cue, actor: id, mode: 'art' as const };
    const frames = Array.from({ length: 100 }, (_, i) => expeditionPose(id, { ...hit, progress: i / 100 }));
    expect([...new Set(frames)]).toEqual([0, 4, 5, 6]);
    expect(expeditionPose(id, { ...hit, target: id, kind: 'damage' })).toBe(3);
    expect(expeditionPose(id, { ...hit, target: id, kind: 'down' })).toBe(7);
    expect(webp(animationUrl(id))).toEqual([1536, 768]);
    expect(
      [0, 90, 180, 270, 990].map((t) =>
        expeditionPose(id, { ...cue, actor: id, kind: 'move', duration: 1000, progress: t / 1000 }),
      ),
    ).toEqual([1, 0, 2, 0, 0]);
  });
  it('受击只在命中后短暂显示，闪避不硬直，退场另用一张画', () => {
    const pose = (change: Partial<PlaybackCue>) =>
      expeditionPose('keeper-south', { ...cue, ...change }, 'south');
    expect([
      pose({ progress: 0.49 }),
      pose({}),
      pose({ progress: 0.78 }),
      pose({ hit: false }),
      pose({ kind: 'down' }),
    ]).toEqual([0, 3, 0, 0, 7]);
  });
  it('近战、远程、援护的准备和收招随命中点同步', () => {
    const poses = (actor: string, kind: PlaybackCue['kind']) =>
      [0, 0.1, 0.22, 0.39, 0.5, 0.76, 0.96].map((progress) =>
        expeditionPose(actor, { ...cue, actor, kind, progress }),
      );
    expect(poses('guanyu', 'strike')).toEqual([0, 4, 4, 4, 5, 6, 0]);
    expect(poses('huang', 'strike')).toEqual([0, 4, 5, 6, 6, 6, 0]);
    expect(poses('lingcao', 'heal')).toEqual([0, 4, 4, 5, 5, 6, 0]);
    const melee = actors.find((u) => u.id === 'zhao')!;
    expect(usesProjectile({ ...melee, hero: 'guanyu' }, 'skill')).toBe(false);
    expect(usesProjectile({ ...melee, hero: 'huang', range: [2, 3] }, 'skill')).toBe(true);
  });
});

describe('交战视角与结算时间', () => {
  it.each(['strike', 'damage', 'heal'] as const)(
    '%s 在命中前只报动作名称，在扣血或治疗时才报数值',
    (kind) => {
      const step = { ...cue, kind, label: '准备', detail: '数值变动' };
      expect(playbackCaption({ ...step, progress: step.impact - 0.001 }, '上一条')).toBe('准备');
      expect(playbackCaption(step, '上一条')).toBe('数值变动');
      expect(playbackCaption(null, '上一条')).toBe('上一条');
    },
  );
  it('不同场地分别加载山谷、盐湾、分汽站和雾港，退回棋盘时隐藏远景', () => {
    const files = ['training', 'bridge', 'warrant', 'testimony', 'foundry', 'kiln', 'beacon'] as const;
    const urls = new Set(files.map(horizonUrl));
    expect(urls.size).toBe(4);
    for (const url of urls)
      expect(
        readFileSync(new URL('../public' + url, import.meta.url))
          .subarray(8, 12)
          .toString(),
      ).toBe('WEBP');
    const texture = new Texture();
    texture.image = { naturalWidth: 2000, naturalHeight: 800 };
    const mesh = createHorizon(texture);
    const center = new Vector3(0, 1, 0);
    for (const aspect of [0.45, 1.6, 2.3]) {
      const camera = new PerspectiveCamera(42, aspect);
      camera.position.set(0, 3, 9);
      frameHorizon(mesh, camera, center, 1);
      expect(mesh.visible).toBe(true);
      expect(mesh.position.z).toBeCloseTo(-6);
      expect(mesh.scale.x / mesh.scale.y / texture.repeat.x).toBeCloseTo(2.5);
      expect(mesh.position.y - mesh.scale.y / 2).toBeCloseTo(-0.16);
      frameHorizon(mesh, camera, center, 0);
      expect(mesh.visible).toBe(false);
    }
  });
});

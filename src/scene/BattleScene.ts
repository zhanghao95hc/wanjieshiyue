import { actorArt } from '../game/actor-art';
import { createHorizon, frameHorizon, horizonUrl } from './horizon';
import { atlasLayout, framingDistance, headroom, humanFoot, humanHeight, mapDistance, orbitTransition, routeSegment, viewDepth } from './framing';
import { expeditionActor,expeditionPose,spatialActorUrl } from '../game/animation-assets';
import { isExpedition, fieldNodes, beaconTideRows } from '../game/expedition';
import { MISSION_INFO } from '../game/data';
import * as T from 'three';
import { terrainAt } from '../game/data';
import { alive, key } from '../game/battle';
import { movingPoint } from '../game/playback';
import type { PlaybackCue } from '../game/playback';
import { cinematicEase, shotWeight, attackPose, actorAdvance, reaction } from '../game/motion';
import { worldPoint } from '../game/director';
import { paintAction } from './action-ink';
import { actionLayout, hasActionEffect } from '../game/action-effects';
import { EFFECT_FRAMES } from '../game/animation-assets';
import type { Battle, Point, Unit } from '../game/types';

export type CameraMode = 'tactical' | 'overhead' | 'follow';
export interface SceneState {
  battle: Battle; cue: PlaybackCue | null; selected: string | null; target: string | null;
  move: Map<string, number>; attack: Set<string>; danger: Set<string>; healing: boolean; grid: boolean;
  mode: CameraMode; yaw: number; zoom: number; pan: { x: number; z: number }; paused: boolean; reduced: boolean;
  route: Point[];
}
interface Actor { mesh: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>; texture: T.Texture; ring: T.Mesh; shadow: T.Mesh; portrait: string; columns: number; rows: number }
const clamp = T.MathUtils.clamp;
const teamColor = (u: Unit) => u.side === 'enemy' ? 0xd95257 : u.side === 'neutral' ? 0xe5c984 : 0x62ccff;

// Accelerate only over the first and last part of a step. Longer paths
// otherwise race through the middle while the feet march at constant speed.
function travelProgress(progress: number, cells: number) {
  const t = clamp(progress / .9, 0, 1);
  const ramp = Math.min(.33, .72 / Math.max(1, cells));
  const end = Math.min(t, 1 - t), k = end / ramp;
  const distance = (end < ramp ? ramp * k ** 3 * (1 - .5 * k) : end - .5 * ramp) / (1 - ramp);
  return t < .5 ? distance : 1 - distance;
}

// In the original archer sheet, 8 and 9 show two different melee weapons.
const bowFrames = [11, 10, 14, 11];
const supportFrames = [16, 12, 13, 15];
// Signed shift of the torso between wind-up and contact on the 512px-high
// sheets (ordinary and special). Preserve the illustrated lean, but cancel
// part of the backwards jump caused by centring a much longer silhouette.
const contactShift: Record<string, [number, number]> = {
  zhao:[94,6], lan:[135,-3], harry:[50,116], natasha:[69,68], brun:[93,79],
  nezha:[132,44], bandit:[93,93], archer:[0,51], mage:[118,7],
};
function contactRegistration(art: string, frame: number) {
  if (frame !== 10 && frame !== 14) return 0;
  const offset = contactShift[art]?.[frame === 10 ? 0 : 1] ?? 0;
  return Math.min(.35, offset * .54 * humanHeight / 512);
}
function actionFrame(cue: PlaybackCue, art: string) {
  if (cue.progress < .035 || cue.progress >= .95) return 16;
  const pose = attackPose(cue);
  if (cue.kind !== 'strike') return supportFrames[pose];
  const special = cue.mode === 'skill' || cue.mode === 'art';
  if (art === 'archer' && !special) return bowFrames[pose];
  return (special ? 12 : 8) + pose;
}

export class BattleScene {
  readonly renderer: T.WebGLRenderer;
  readonly camera = new T.PerspectiveCamera(42, 1, .1, 160);
  readonly scene = new T.Scene();
  readonly ground = new T.Plane(new T.Vector3(0, 1, 0), 0);
  private ray = new T.Raycaster();
  private environment = new T.Group();
  private horizon?: ReturnType<typeof createHorizon>;
  private atlasMargin?: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;
  private overlays = new T.Group();
  private actors = new Map<string, Actor>();
  private resources = new Set<{ dispose(): void }>();
  private textures = new Map<string, T.Texture>();
  private propMaterials = new Map<number, T.SpriteMaterial>();
  private ink = document.createElement('canvas');
  private mission = '';
  private rangeSignature = '';
  private disposed = false;
  private width = 1;
  private height = 1;
  private look = new T.Vector3();
  private camPosition = new T.Vector3(17, 28, 30);
  private first = true;
  private entryId = '';
  private entryPosition = new T.Vector3();
  private entryLook = new T.Vector3();
  private returnPosition = new T.Vector3();
  private returnLook = new T.Vector3();
  private entryFov = 42;
  private resizeFov = 42;
  private ready: Promise<void>[] = [];
  private lastTime = 0;
  private drift = new T.Vector3();
  onError?: (error: unknown) => void;

  constructor(readonly host: HTMLElement) {
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    host.prepend(this.renderer.domElement);
    this.scene.background = new T.Color('#c9c6ad');
    this.scene.fog = new T.Fog('#c9c6ad', 48, 100);
    this.scene.add(new T.HemisphereLight(0xfff4d8, 0x6b7863, 2.5));
    const sun = new T.DirectionalLight(0xffe0a6, 3.2); sun.position.set(-14, 24, -10); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = -25; sun.shadow.camera.right = 25;
    sun.shadow.camera.top = 20; sun.shadow.camera.bottom = -20; sun.shadow.normalBias = .06;
    this.scene.add(sun, this.environment, this.overlays);
    this.ink.className = 'action-ink';
    this.ink.setAttribute('aria-hidden', 'true');
    Object.assign(this.ink.style, { pointerEvents: 'none', zIndex: '4', display: 'none' });
    this.renderer.domElement.after(this.ink);
  }

  private own<V extends { dispose(): void }>(resource: V): V { this.resources.add(resource); return resource; }
  private texture(url: string): T.Texture {
    let texture = this.textures.get(url);
    if (!texture) {
      texture = new T.Texture();
      texture.colorSpace = T.SRGBColorSpace;
      texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      this.own(texture); this.textures.set(url, texture);
      const promise = new Promise<void>((resolve, reject) => {
        const image = new Image(); image.onload = () => {
          if (!this.disposed) { texture!.image = image; texture!.needsUpdate = true; } resolve();
        }; image.onerror = () => reject(new Error(`无法加载 ${url}`)); image.src = url;
      });
      this.ready.push(promise);
    }
    return texture;
  }
  async preload(battle: Battle) {
    this.texture(horizonUrl(battle.mission));
    this.texture('/assets/folio/paper.webp');

    const reinforcements = ['bridge', 'testimony', 'foundry', 'beacon'].includes(battle.mission) ? ['bandit', 'archer'] : [];
    for (const id of new Set([...battle.units.map(actorArt), ...reinforcements])) this.texture(spatialActorUrl(id));
    this.texture('/assets/spatial/materials.webp'); this.texture('/assets/spatial/props.webp'); this.texture('/assets/animations/fx-impact.webp'); this.texture('/assets/animations/fx-support.webp');
    if(isExpedition(battle.mission)) {
      this.texture(MISSION_INFO[battle.mission].image);
      this.texture('/assets/expedition/'+battle.mission+'-district.webp');
    }
    await Promise.all(this.ready);
  }
  private material(tile: number, color = 0xffffff, repeat = 1) {
    const tex = this.own(this.texture('/assets/spatial/materials.webp').clone());
    tex.repeat.set(.25 * repeat, .5 * repeat); tex.offset.set((tile % 4) / 4, (1 - Math.floor(tile / 4)) / 2);
    // Each geometry uses one material tile; subdivided ground avoids atlas bleeding.
    tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping; tex.needsUpdate = true;
    return this.own(new T.MeshStandardMaterial({ map: tex, color, roughness: .92, metalness: .04 }));
  }
  private box(w: number, h: number, d: number, x: number, y: number, z: number, mat: T.Material) {
    const mesh = new T.Mesh(this.own(new T.BoxGeometry(w, h, d)), mat); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.occluder = h > .9 && w < 50; this.environment.add(mesh); return mesh;
  }
  private tree(x: number, z: number, height: number, bark: T.Material, leaves: T.Material) {
    const trunk = new T.Mesh(this.own(new T.CylinderGeometry(.12, .26, height, 7)), bark);
    trunk.position.set(x, height / 2, z); trunk.castShadow = true; trunk.userData.mapOnly = true; this.environment.add(trunk);
    const shadowMaterial = (leaves as T.MeshStandardMaterial).clone(); shadowMaterial.colorWrite = false; shadowMaterial.depthWrite = false; this.own(shadowMaterial);
    const shadowCrown = new T.Mesh(this.own(new T.IcosahedronGeometry(height * .4, 1)), shadowMaterial);
    shadowCrown.position.set(x, height, z); shadowCrown.scale.y = .65; shadowCrown.castShadow = true; shadowCrown.userData.mapOnly = true; this.environment.add(shadowCrown);
    for (let j = 0; j < 3; j++) {
      const tile = Math.abs(Math.round(x + z + j)) % 4;
      this.prop(tile, height * .78, height * .67, x + Math.sin(j * 2) * height * .16, height * (.9 + j * .055), z + Math.cos(j * 2) * height * .13).userData.mapOnly = true;
    }
  }
  private prop(tile: number, width: number, height: number, x: number, y: number, z: number) {
    let material = this.propMaterials.get(tile);
    if (!material) {
      const map = this.own(this.texture('/assets/spatial/props.webp').clone()); map.repeat.set(.25, .5); map.offset.set((tile % 4) / 4, (1 - Math.floor(tile / 4)) / 2); map.needsUpdate = true;
      material = this.own(new T.SpriteMaterial({ map, transparent: true, alphaTest: .06, depthWrite: true, color: 0xe7e3d3, toneMapped: false })); this.propMaterials.set(tile, material);
    }
    const sprite = new T.Sprite(material);
    // Resolve foliage depth before the distant painted layer, so crowns behind
    // that layer disappear together with their opaque trunks.
    sprite.renderOrder = -6;
    sprite.position.set(x, y, z); sprite.scale.set(width, height, 1); sprite.userData.occluder = height > 1; this.environment.add(sprite); return sprite;
  }
  private arcade(x: number, z: number, material: T.Material) {
    const shape = new T.Shape();
    shape.moveTo(-1.65, .8); shape.lineTo(1.65, .8); shape.lineTo(1.65, 5.6); shape.lineTo(-1.65, 5.6); shape.closePath();
    const opening = new T.Path();
    opening.moveTo(-1.25, 1.05); opening.lineTo(-1.25, 3.55); opening.quadraticCurveTo(-1.1, 4.35, 0, 4.95);
    opening.quadraticCurveTo(1.1, 4.35, 1.25, 3.55); opening.lineTo(1.25, 1.05); opening.closePath(); shape.holes.push(opening);
    const geometry = this.own(new T.ExtrudeGeometry(shape, { depth: .55, bevelEnabled: true, bevelSize: .055, bevelThickness: .055, bevelSegments: 1, curveSegments: 8 }));
    const uv = geometry.getAttribute('uv'), position = geometry.getAttribute('position');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (position.getX(i) + 1.72) / 3.44, position.getY(i) / 5.7);
    uv.needsUpdate = true;
    const arch = new T.Mesh(geometry, material); arch.position.set(x, 0, z - .275); arch.castShadow = true; arch.receiveShadow = true; arch.userData.occluder = true; this.environment.add(arch);
  }
  // A translucent ink wash covers the ends of the scenery, well outside
  // the playable 28 × 20 area. The paper and compass lines turn with the map.
  private buildAtlasMargin(industrial: boolean) {
    const material = this.own(new T.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      uniforms: {
        paper: { value: this.texture('/assets/folio/paper.webp') },
        extent: { value: industrial ? new T.Vector2(27.5, 19.5) : new T.Vector2(31.5, 25.5) },
        visibility: { value: 1 },
      },
      vertexShader: `
        varying vec2 p;
        void main() {
          p = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        varying vec2 p;
        uniform sampler2D paper;
        uniform vec2 extent;
        uniform float visibility;
        void main() {
          vec2 edge = abs(p) / extent;
          float wash = smoothstep(.62, .99, max(edge.x, edge.y));
          vec2 uv = 1. - abs(mod(p / 30., 2.) - 1.);
          float grain = texture2D(paper, uv).r;
          float radius = length(p);
          vec3 indigo = mix(vec3(.065,.061,.126),vec3(.017,.017,.043),smoothstep(16.,55.,radius));
          vec3 ink = indigo * (.23 + grain);
          vec2 ticks = abs(fract(p / 4. + .5) - .5) * 4.;
          float grid = 1. - smoothstep(0., max(.06,fwidth(p.x)), min(ticks.x,ticks.y));
          float ring = abs(abs(radius - 30.) - .22);
          float arc = 1. - smoothstep(0., max(.09,fwidth(radius)),ring);
          ink += vec3(.16,.121,.057) * (.1 * grid + arc * .43);
          gl_FragColor = vec4(ink, wash * visibility);
          #include <colorspace_fragment>
        }`,
    }));
    this.atlasMargin = new T.Mesh(this.own(new T.PlaneGeometry(640,640)), material);
    this.atlasMargin.rotation.x = -Math.PI / 2;
    this.atlasMargin.position.y = .035;
    this.atlasMargin.renderOrder = -6;
    this.environment.add(this.atlasMargin);
  }
  private buildEnvironment(b: Battle) {
    this.environment.clear(); this.mission = b.mission;
    this.horizon = createHorizon(this.texture(horizonUrl(b.mission)));
    this.own(this.horizon.geometry);
    this.own(this.horizon.material);
    this.environment.add(this.horizon);
    const industrial = isExpedition(b.mission);
    this.buildAtlasMargin(industrial);
    const harbor = b.mission === 'beacon';
    const mats = [0, 1, 2, 3, 4, 5, 6, 7].map(i => this.material(i));
    const stone = mats[4], bark = mats[6], leaves = mats[7];
    const groundTiles: T.Vector3[][] = Array.from({ length: 8 }, () => []);
    this.box(85, .5, 70, 0, -.5, 0, this.own(new T.MeshStandardMaterial({ color: industrial ? 0x253944 : b.mission !== 'bridge' ? 0xb5ac87 : 0x7c8757, roughness: 1 })));
    for (let y = -8; y < 18; y++) for (let x = -9; x < 23; x++) {
      const p = worldPoint({ x, y });
      const inside = x >= 0 && x < 14 && y >= 0 && y < 10;
      if (industrial && !inside) continue;
      const t = inside ? terrainAt(b.mission, x, y) : b.mission === 'bridge' && [6, 7].includes(x) ? 'water' : b.mission !== 'bridge' ? 'stone' : 'grass';
      const tile = t === 'water' ? 5 : t === 'road' ? 2 : t === 'bridge' ? 3 : t === 'grass' || t === 'cover' ? 0 : 1;
      groundTiles[tile].push(new T.Vector3(p.x, t === 'water' ? -.19 : 0, p.z));
      if (inside && t === 'wall') {
        this.box(1.94, .65, 1.94, p.x, .325, p.z, stone);
        this.box(1.65, .18, 1.65, p.x, .72, p.z, bark);
        if (harbor) {
          this.box(1.48, .55, 1.48, p.x, 1.08, p.z, bark);
        } else if (industrial) {
          const vent = new T.Mesh(this.own(new T.CylinderGeometry(.4,.46,.82,12)), mats[6]);
          vent.position.set(p.x,1.15,p.z); vent.castShadow = true; this.environment.add(vent);
        } else if ((x + y) % 2 === 0) this.tree(p.x, p.z, 2.9, bark, leaves);
        else this.prop(5, 1.85, 1.4, p.x, 1.05, p.z);
      }
      if (inside && t === 'cover') {
        // Low cover leaves the occupied cell and character silhouette readable.
        this.box(1.7, .45, .26, p.x, .225, p.z - .78, stone).userData.mapOnly = true;
        this.box(.3, .5, .3, p.x + .68, .25, p.z - .72, bark).userData.mapOnly = true;
        if (industrial) this.box(.85,.35,.5,p.x-.22,.17,p.z-.46,bark).userData.mapOnly = true;
        else this.prop(4, 1.75, .95, p.x, .5, p.z - .8);
      }
    }
    groundTiles.forEach((positions, tile) => {
      if (!positions.length) return;
      const floor = new T.InstancedMesh(this.own(new T.PlaneGeometry(2, 2)), mats[tile], positions.length);
      const dummy = new T.Object3D(); dummy.rotation.x = -Math.PI / 2;
      positions.forEach((p, i) => { dummy.position.copy(p); dummy.updateMatrix(); floor.setMatrixAt(i, dummy.matrix); });
      floor.instanceMatrix.needsUpdate = true; floor.receiveShadow = true; this.environment.add(floor);
    });
    if(industrial) {
      const cold=b.mission==='kiln', sky=harbor?0x637787:cold?0x40516b:0x526361;
      const district = new T.Mesh(this.own(new T.PlaneGeometry(56,40)),this.own(new T.MeshBasicMaterial({
        map:this.texture('/assets/expedition/'+b.mission+'-district.webp'),toneMapped:false,
      })));
      district.rotation.x=-Math.PI/2; district.position.y=-.04; this.environment.add(district);
      for (const light of this.scene.children) {
        if(light instanceof T.HemisphereLight){light.color.setHex(cold?0xb9c9eb:0xe8d9ba);light.intensity=1.65;}
        if(light instanceof T.DirectionalLight){light.color.setHex(cold?0xe1c3b4:0xffd6af);light.intensity=2.2;}
      }
      this.scene.background=new T.Color(sky); this.scene.fog=new T.Fog(sky,42,94);
      const floor=new T.Mesh(this.own(new T.PlaneGeometry(28,20)),this.own(new T.MeshBasicMaterial({map:this.texture(MISSION_INFO[b.mission].image),toneMapped:false})));
      floor.rotation.x=-Math.PI/2; floor.position.y=.009; this.environment.add(floor);
      const copper=this.own(new T.MeshStandardMaterial({color:cold?0xaa6654:0x488782,metalness:.55,roughness:.56}));
      if(!harbor) for(const z of [-11.3,11.3]){
        const pipe=new T.Mesh(this.own(new T.CylinderGeometry(.18,.18,30,14)),copper);
        pipe.position.set(0,.45,z);pipe.rotation.z=Math.PI/2;pipe.userData.mapOnly=true;this.environment.add(pipe);
        for(const x of [-12,-6,0,6,12]) this.box(.57,.48,.64,x,.24,z,stone).userData.mapOnly=true;
      }
      for(const n of fieldNodes(b)){
        const p=worldPoint(n);this.box(.57,.63,.57,p.x+.48,.315,p.z-.52,copper).userData.mapOnly=true;
        if (harbor && n.id !== 'rescue') {
          const high = n.id === 'signal' ? 1.42 : .76;
          const paint = this.own(new T.MeshStandardMaterial({ color: 0xfcc96b, emissive: 0xffa038 }));
          this.box(.42, high, .42, p.x+.48, high/2, p.z-.52, copper).userData.mapOnly = true;
          const light = this.box(.54, .62, .54, p.x+.48, high+.31, p.z-.52, paint);
          light.name = 'lamp-' + n.id;
          light.userData.mapOnly = true;
          const cap = new T.Mesh(this.own(new T.ConeGeometry(.55,.48,6)), copper);
          cap.position.set(p.x+.48, high+.86, p.z-.52);
          cap.userData.mapOnly = true;
          this.environment.add(cap);
          continue;
        }
        const wheel=new T.Mesh(this.own(new T.TorusGeometry(.34,.075,8,18)),copper);
        wheel.position.set(p.x+.48,.8,p.z-.52);wheel.rotation.x=-.55;wheel.userData.mapOnly=true;this.environment.add(wheel);
      }
    } else if (b.mission !== 'bridge') {
      for (const z of [-13, 13]) {
        this.box(37, 1.05, .6, 0, .52, z, stone);
        for (let x = -18; x <= 18; x += 4) {
          this.box(.85, 5.4, .85, x, 2.7, z, stone); this.box(1.2, .3, 1.2, x, 5.5, z, stone);
          this.box(3.4, .38, .65, x + 2, 4.7, z, stone);
          if (x < 18) this.arcade(x + 2, z, stone);
          const banner = new T.Mesh(this.own(new T.PlaneGeometry(.95, 2.6)), this.own(new T.MeshStandardMaterial({ color: b.mission === 'testimony' ? 0x326653 : b.mission === 'warrant' ? 0x753946 : 0x253f61, side: T.DoubleSide, roughness: 1 })));
          banner.position.set(x, 3.4, z + (z < 0 ? .48 : -.48)); banner.userData.occluder = true; this.environment.add(banner);
        }
      }
      for (const x of [-17, 17]) for (let z = -9; z <= 9; z += 6) this.tree(x, z, 5.2, bark, leaves);
      for (const z of [-22, 22]) for (let x = -22; x <= 22; x += 7) this.tree(x, z, 5 + (x + 22) % 3, bark, leaves);
      const emblem = new T.Mesh(this.own(new T.RingGeometry(2.1, 2.14, 64)), this.own(new T.MeshBasicMaterial({ color: 0x9e926b, transparent: true, opacity: .65 })));
      emblem.rotation.x = -Math.PI / 2; emblem.position.y = .012; this.environment.add(emblem);
    } else {
      for (const x of [-18, -14, 14, 18]) for (const z of [-11.5, 11.5]) this.tree(x, z, 4 + ((x + 19) % 3) * .4, bark, leaves);
      for (const z of [-2.12, 2.12]) { // Bridge parapets sit outside its two playable rows.
        this.box(4.2, .6, .25, 0, .3, z, stone);
        for (const x of [-2, 0, 2]) this.box(.4, 1, .4, x, .5, z, stone);
      }
      for (const x of [-2, 2]) this.box(.5, 1.5, 25, x, -.95, 0, stone);
      // Ruined watchtower is beyond the map, never on a walkable cell.
      this.box(4, 6, 4, 17, 3, -9, stone); this.box(5, .5, 5, 17, 6.1, -9, stone);
      for (const x of [15, 17, 19]) this.box(.7, 1, .7, x, 6.75, -11, stone);
      const device = worldPoint({ x: 10, y: 2 });
      const crystal = new T.Mesh(this.own(new T.OctahedronGeometry(.42)), this.own(new T.MeshStandardMaterial({ color: b.device ? 0x8c9489 : 0x75dbe5, emissive: b.device ? 0x000000 : 0x208b9d, emissiveIntensity: .7, metalness: .4, roughness: .2 })));
      crystal.position.set(device.x, 1.05, device.z); crystal.name = 'device-crystal'; crystal.userData.mapOnly = true; this.environment.add(crystal); this.box(.7, .5, .7, device.x, .25, device.z, stone).userData.mapOnly = true;
      const chest = worldPoint({ x: 3, y: 7 }); this.box(.65, .45, .45, chest.x, .225, chest.z, bark).name = 'supply-chest';
    }
  }
  private setRanges(s: SceneState) {
    const tides = beaconTideRows(s.battle);
    const signature = [s.battle.mission, tides.join(','), s.selected, s.grid, s.healing, !!s.cue, ...s.move, '|', ...s.attack, '|', ...s.danger, '|', ...s.route.map(key)].join(';');
    if (signature === this.rangeSignature) return; this.rangeSignature = signature;
    for (const obj of [...this.overlays.children]) {
      if (obj instanceof T.Mesh || obj instanceof T.LineSegments) { obj.geometry.dispose(); this.resources.delete(obj.geometry); (obj.material as T.Material).dispose(); this.resources.delete(obj.material as T.Material); }
    }
    this.overlays.clear();
    if (s.cue?.duel) return;
    if (s.route.length > 1 && !s.cue) {
      for (let i = 1; i < s.route.length; i++) {
        const a = worldPoint(s.route[i - 1]), b = worldPoint(s.route[i]);
        const direction = new T.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
        const ribbon = new T.Mesh(this.own(new T.BoxGeometry(.09, .02, 1.65)), this.own(new T.MeshBasicMaterial({ color: 0xfff1ae })));
        ribbon.position.set((a.x + b.x) / 2, .12, (a.z + b.z) / 2); ribbon.rotation.y = Math.atan2(direction.x, direction.z); this.overlays.add(ribbon);
        if (i === s.route.length - 1) {
          const tip = new T.Mesh(this.own(new T.ConeGeometry(.23, .5, 3)), this.own(new T.MeshBasicMaterial({ color: 0xfff1ae })));
          tip.position.set(b.x, .16, b.z); tip.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction); this.overlays.add(tip);
        }
      }
    }
    for (let y = 0; y < 10; y++) for (let x = 0; x < 14; x++) {
      const k = key({ x, y }), t = terrainAt(s.battle.mission, x, y), blocked = t === 'wall' || t === 'water';
      if (blocked) continue;
      const p = worldPoint({ x, y }), move = s.move.has(k), attack = s.attack.has(k) && !move, danger = s.danger.has(k);
      if (t === 'bridge' && tides.includes(y)) {
        const wash = new T.Mesh(this.own(new T.PlaneGeometry(1.98, 1.97)), this.own(new T.MeshBasicMaterial({
          color: 0x049aaf, transparent: true, opacity: .62, depthWrite: false,
        })));
        wash.rotation.x = -Math.PI / 2;
        wash.position.set(p.x, .025, p.z);
        this.overlays.add(wash);
      }
      const selected = s.battle.units.find(u => u.id === s.selected && u.x === x && u.y === y);
      const color = selected ? 0xf7e6a9 : move ? 0x39a9ff : attack ? s.healing ? 0x41eea3 : 0xff555a : danger ? 0xda51c4 : 0xfff2d3;
      if (move || attack || danger || selected) {
        const tile = new T.Mesh(this.own(new T.PlaneGeometry(1.89, 1.89)), this.own(new T.MeshBasicMaterial({ color, transparent: true, opacity: selected ? .48 : move ? .44 : .39, depthWrite: false })));
        tile.rotation.x = -Math.PI / 2; tile.position.set(p.x, .035, p.z); this.overlays.add(tile);
      }
      if (s.grid || move || attack || danger || selected) {
        const line = new T.LineSegments(this.own(new T.EdgesGeometry(new T.PlaneGeometry(1.94, 1.94))), this.own(new T.LineBasicMaterial({ color, transparent: true, opacity: move || attack || selected ? .95 : .27 })));
        line.rotation.x = -Math.PI / 2; line.position.set(p.x, .045, p.z); this.overlays.add(line);
      }
      if (danger) { // Diagonal marks keep threats distinct from movement by shape too.
        const geo = this.own(new T.BufferGeometry().setFromPoints([new T.Vector3(-.7, 0, -.7), new T.Vector3(.7, 0, .7), new T.Vector3(-.7, 0, -.1), new T.Vector3(.1, 0, .7)]));
        const line = new T.LineSegments(geo, this.own(new T.LineBasicMaterial({ color: 0xffa5ed, transparent: true, opacity: .8 }))); line.position.set(p.x, .05, p.z); this.overlays.add(line);
      }
    }
  }
  private actor(u: Unit) {
    let a = this.actors.get(u.id);
    if (a) return a;
    const wagon = u.portrait === 'wagon';
    const art=actorArt(u);
    const tex = this.own(this.texture(spatialActorUrl(art)).clone());
    const image = tex.image as HTMLImageElement | null;
    const { columns, rows, aspect } = atlasLayout(image?.naturalWidth ?? 0, image?.naturalHeight ?? 0, wagon, expeditionActor(art));
    tex.repeat.set(1 / columns, 1 / rows); tex.needsUpdate = true;
    const mat = this.own(new T.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: .035, depthWrite: true, side: T.DoubleSide, toneMapped: false }));
    const height = wagon ? 2.8 : humanHeight;
    const geo = this.own(new T.PlaneGeometry(height * aspect, height));
    // Every packed human has feet at 90% and body height 72% of its canvas.
    geo.translate(0, ((wagon ? .88 : humanFoot) - .5) * height, 0);
    const mesh = new T.Mesh(geo, mat); this.scene.add(mesh);
    const ring = new T.Mesh(this.own(new T.RingGeometry(.51, .57, 40)), this.own(new T.MeshBasicMaterial({ color: teamColor(u), transparent: true, opacity: .95, depthWrite: false })));
    ring.rotation.x = -Math.PI / 2; this.scene.add(ring);
    const shadow = new T.Mesh(this.own(new T.CircleGeometry(.5, 24)), this.own(new T.MeshBasicMaterial({ color: 0x221d1b, transparent: true, opacity: .24, depthWrite: false })));
    shadow.rotation.x = -Math.PI / 2; shadow.scale.y = .7; this.scene.add(shadow);
    a = { mesh, ring, shadow, texture: tex, portrait: art, columns, rows }; this.actors.set(u.id, a); return a;
  }
  resize(width: number, height: number) {
    if (this.height > 1) this.resizeFov = 2 * Math.atan(Math.tan(this.camera.fov * Math.PI / 360) * height / this.height) * 180 / Math.PI;
    this.width = Math.max(1, width); this.height = Math.max(1, height); this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height; this.camera.updateProjectionMatrix();
  }
  project(point: Point, height = 0) {
    const p = worldPoint(point), v = new T.Vector3(p.x, height, p.z).project(this.camera);
    return { x: (v.x + 1) * this.width / 2, y: (1 - v.y) * this.height / 2, visible: v.z < 1 && v.z > -1 };
  }
  projectHead(point: Point, height?: number) {
    const p = worldPoint(point), up = new T.Vector3(0, height ?? headroom, 0).applyQuaternion(this.camera.quaternion);
    // Effect anchors follow the moving figure. Grid picks and normal DOM
    // labels continue to project the authoritative cell centre.
    const actor = height !== undefined && 'id' in point && typeof point.id === 'string' ? this.actors.get(point.id) : undefined;
    const feet = actor?.mesh.visible
      ? new T.Vector3(actor.shadow.position.x, actor.mesh.position.y, actor.shadow.position.z)
      : new T.Vector3(p.x, 0, p.z);
    const v = feet.add(up).project(this.camera);
    // The default point is the top of the DOM anchor. Leave space for the
    // lower half of the status label. Explicit effect heights remain exact.
    return { x: (v.x + 1) * this.width / 2, y: (1 - v.y) * this.height / 2 - (height === undefined ? 8 : 0) };
  }
  pick(clientX: number, clientY: number): Point | null {
    const r = this.host.getBoundingClientRect();
    this.ray.setFromCamera(new T.Vector2((clientX - r.left) / r.width * 2 - 1, 1 - (clientY - r.top) / r.height * 2), this.camera);
    const p = this.ray.ray.intersectPlane(this.ground, new T.Vector3());
    if (!p) return null;
    const x = Math.floor(p.x / 2 + 7), y = Math.floor(p.z / 2 + 5);
    return x >= 0 && x < 14 && y >= 0 && y < 10 ? { x, y } : null;
  }
  render(s: SceneState, now: number) {
    if (s.cue?.kind === 'camera-in' && this.entryId !== s.cue.id && (this.height !== this.host.clientHeight || this.width !== this.host.clientWidth)) this.resize(this.host.clientWidth,this.host.clientHeight);
    const dt = Math.min(.05, this.lastTime ? (now - this.lastTime) / 1000 : .016); this.lastTime = now;
    if (s.battle.mission !== this.mission) this.buildEnvironment(s.battle);
    if (s.battle.mission === 'bridge') {
      const chest = this.environment.getObjectByName('supply-chest'); if (chest) chest.visible = !s.battle.cache;
      const crystal = this.environment.getObjectByName('device-crystal') as T.Mesh<T.OctahedronGeometry, T.MeshStandardMaterial> | undefined;
      if (crystal) { crystal.material.emissiveIntensity = s.battle.device ? 0 : .7; crystal.material.color.setHex(s.battle.device ? 0x899583 : 0x75dbe5); }
    }
    if (s.battle.mission === 'beacon') {
      const opened = s.battle.field?.opened ?? [];
      for (const name of ['north', 'south', 'signal']) {
        const lamp = this.environment.getObjectByName('lamp-' + name) as T.Mesh<T.BoxGeometry, T.MeshStandardMaterial>;
        const lit = name === 'signal' ? opened.includes('north') && opened.includes('south') : opened.includes(name);
        lamp.material.color.setHex(lit ? 0xffd477 : 0x2c565b);
        lamp.material.emissiveIntensity = lit ? 1.4 : 0;
      }
    }
    this.setRanges(s);
    const cue = s.cue;
    const selected = s.battle.units.find(u => u.id === s.selected);
    const pathLength = Math.max(0, (cue?.path?.length ?? 1) - 1);
    const routeProgress = cue?.kind === 'move' ? travelProgress(cue.progress, pathLength) : 0;
    const mover = cue?.kind === 'move' ? movingPoint({...cue, progress:routeProgress*.9}) : null;
    const segment = routeSegment(cue?.path?.length ?? 0, routeProgress);
    const focus = (!s.reduced && mover) || (s.mode === 'follow' ? selected : null);
    const center = focus ? worldPoint(focus) : { x: s.pan.x, z: s.pan.z };
    let yaw = s.yaw, pitch = s.mode === 'overhead' ? 1.38 : s.mode === 'follow' ? .53 : .91;
    const aspectFit = Math.max(1, 1.22 / this.camera.aspect);
    let distance = (s.mode === 'follow' ? 13 : s.mode === 'overhead' ? 31 : 28) * aspectFit / s.zoom;
    if (mover && !s.reduced) {
      const path = cue!.path!;
      if (segment >= 0 && s.mode === 'follow') yaw = Math.atan2(path[segment].x - path[segment + 1].x, path[segment].y - path[segment + 1].y);
      if (s.mode === 'tactical') { distance *= .74; pitch = .72; }
    }
    const mapLook = new T.Vector3(center.x, focus ? .65 : 0, center.z);
    const back = new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const wholeBoard = !focus && s.mode !== 'follow';
    if (wholeBoard) {
      // Fit the unzoomed board at any yaw. Deliberate pan and zoom still work.
      distance = Math.max(distance, mapDistance(back, this.camera.aspect, this.height) / s.zoom);
    }
    const mapPosition = back.multiplyScalar(distance).add(mapLook);
    let goalLook = mapLook, goalPosition = mapPosition;
    const duel = cue?.duel;
    let subjects: {x:number;z:number}[] = focus ? [center] : [];
    if (cue?.kind === 'camera-in' && this.entryId !== cue.id) {
      this.entryId = cue.id; this.entryPosition.copy(this.camPosition); this.entryLook.copy(this.look);
      this.returnPosition.copy(mapPosition); this.returnLook.copy(mapLook); this.entryFov = clamp(this.resizeFov,25,85);
    }
    if (!duel) { this.entryId=''; this.camera.fov=42; this.camera.updateProjectionMatrix(); }
    if (duel) {
      const a = s.battle.units.find(u => u.id === duel.left), b = s.battle.units.find(u => u.id === duel.right);
      if (a && b) {
        const p = worldPoint(a), q = worldPoint(b), dx = q.x - p.x, dz = q.z - p.z;
        const separation = Math.hypot(dx, dz), direction = new T.Vector3(dx || (dz ? 0 : 1), 0, dz).normalize();
        const side = new T.Vector3(-direction.z, 0, direction.x);
        const mid = new T.Vector3((p.x + q.x) / 2, 1.19, (p.z + q.z) / 2);
        // Keep the original left/right order through a counter. Reserve the
        // whole dodge at both ends up front, so a miss never pumps the zoom.
        const solo = a.id === b.id;
        // Up to .58 m of retreat plus the lean at the top of a tall cel.
        const room = s.reduced ? .08 : .94;
        subjects = solo ? [p] : [
          { x:p.x - direction.x * room, z:p.z - direction.z * room },
          { x:q.x + direction.x * room, z:q.z + direction.z * room },
        ];
        const shotDistance = solo ? 5.9 : 6.4 + separation * .12;
        const shot = mid.clone().addScaledVector(side, shotDistance).addScaledVector(direction, solo ? 0 : -.38);
        shot.y = 2.45 + separation * .07;
        const blend = shotWeight(cue);
        const returning = cue.kind === 'camera-out';
        const originLook = returning ? this.returnLook : this.entryLook;
        const originPosition = returning ? this.returnPosition : this.entryPosition;
        goalLook = originLook.clone().lerp(mid, blend);
        goalPosition = orbitTransition(originPosition.clone().sub(originLook), shot.clone().sub(mid), blend).add(goalLook);
        this.camera.fov = T.MathUtils.lerp(this.entryFov,42,blend); this.camera.updateProjectionMatrix();
        if (!s.reduced && ['strike','heal'].includes(cue.kind)) {
          const emphasis = Math.sin(Math.PI*cue.progress) * (cue.mode==='skill'||cue.mode==='art'?.3:.12);
          goalPosition.lerp(mid,emphasis*.08);
        }
        if (cue.kind === 'strike' && cue.hit !== false && !s.reduced) {
          const t = clamp((cue.progress - cue.impact) * cue.duration / 135, 0, 1);
          const kick = Math.sin(t * Math.PI * 2) * (1 - t) ** 2 * (cue.critical ? .075 : .026);
          goalLook.addScaledVector(direction, kick);
          goalPosition.addScaledVector(direction, kick);
        }
      }
    }
    if (s.paused && !this.first) { goalPosition.copy(this.camPosition); goalLook.copy(this.look); }
    const smooth = this.first || s.reduced || duel ? 1 : 1 - Math.exp(-dt * 7);
    if (smooth < 1 && !s.paused && !duel) {
      const offset = orbitTransition(this.camPosition.clone().sub(this.look), goalPosition.clone().sub(goalLook), smooth);
      this.look.lerp(goalLook, smooth);
      this.camPosition.copy(this.look).add(offset);
    } else {
      this.camPosition.lerp(goalPosition, smooth); this.look.lerp(goalLook, smooth);
    }
    this.first = false;
    if (this.camPosition.distanceToSquared(goalPosition) < .00001) this.camPosition.copy(goalPosition);
    if (this.look.distanceToSquared(goalLook) < .00001) this.look.copy(goalLook);
    // A drag can cross a diagonal that needs more room than either endpoint.
    // Only constrain the board once the camera has left follow mode.
    const rotating = wholeBoard && !duel && this.look.y === 0 && smooth < 1 && !this.camPosition.equals(goalPosition);
    if ((subjects.length || rotating) && !s.paused) {
      const axis = this.camPosition.clone().sub(this.look), radius = axis.length();
      axis.normalize();
      const top = Math.min(.24, (duel ? 96 : 54) / this.height);
      const bottom = Math.min(.335, (duel ? 146 : 14) / this.height);
      const required = rotating ? mapDistance(axis, this.camera.aspect, this.height) / s.zoom
        : framingDistance(axis, this.look, subjects, this.camera.fov, this.camera.aspect, top, bottom);
      if (radius < required) this.camPosition.copy(this.look).addScaledVector(axis, required);
    }
    this.camera.position.copy(this.camPosition); this.camera.lookAt(this.look); this.camera.updateMatrixWorld();
    const isolation = duel && cue ? cinematicEase((shotWeight(cue) - .3) / .58) : 0;
    if (this.horizon) frameHorizon(this.horizon, this.camera, this.look, isolation);
    if (this.atlasMargin) {
      this.atlasMargin.visible = isolation < .5;
      this.atlasMargin.material.uniforms.visibility.value = 1 - T.MathUtils.smoothstep(isolation, 0, .5);
    }
    const sight = this.look.clone().sub(this.camera.position).normalize(), focusDepth = this.camera.position.distanceTo(this.look);
    const depth = viewDepth(focusDepth, isExpedition(s.battle.mission));
    if (this.scene.fog instanceof T.Fog) {
      this.scene.fog.near = depth.near;
      this.scene.fog.far = depth.far;
    }
    if (this.camera.far !== depth.clip) {
      this.camera.far = depth.clip;
      this.camera.updateProjectionMatrix();
    }
    for (const object of this.environment.children) if (object.userData.mapOnly) {
      object.visible = isolation < .6;
    } else if (object.userData.occluder) {
      // Low, portrait-format shots can pass through a parapet or arcade. Clear
      // foreground scenery during the shot; retain the same actual backdrop.
      object.visible = !duel || object.position.clone().sub(this.camera.position).dot(sight) > focusDepth - 3;
    }
    for (const [id, a] of this.actors) { if (!s.battle.units.some(u => u.id === id)) { a.mesh.visible = a.ring.visible = a.shadow.visible = false; } }
    for (const u of s.battle.units) {
      const a = this.actor(u), isActor = cue?.actor === u.id, isTarget = cue?.target === u.id;
      const down = isTarget && cue?.kind === 'down';
      const visible = alive(u) || (isTarget && ['strike', 'damage', 'down'].includes(cue?.kind ?? '')) || !!duel && [duel.left, duel.right].includes(u.id);
      const bystander = duel && u.id !== duel.left && u.id !== duel.right;
      a.mesh.visible = a.ring.visible = a.shadow.visible = visible && !u.escaped && !(bystander && isolation === 1);
      if (!a.mesh.visible) continue;
      // Keep the active illustration readable through foreground branches and
      // porticoes. All bystanders still obey normal scene depth.
      const foreground = duel ? !bystander : cue ? isActor || isTarget : u.id === s.selected || u.id === s.target;
      a.mesh.renderOrder = foreground ? (isActor ? 2 : 1) : 0;
      a.mesh.material.depthTest = !foreground;
      const pp = isActor && mover ? mover : u, p = worldPoint(pp);
      const counterpart = cue?.duel && [cue.duel.left,cue.duel.right].includes(u.id) ? (u.id===cue.duel.left?cue.duel.right:cue.duel.left) : isActor ? cue?.target : isTarget ? cue?.actor : '';
      const other = s.battle.units.find(v => v.id === counterpart);
      const q = other && other !== u ? worldPoint(other) : null;
      const wagon = u.portrait === 'wagon';
      const painted = expeditionActor(a.portrait);
      const idle = wagon ? 0 : 16;
      let frame = idle, flip = u.side === 'enemy' ? -1 : 1;
      let advance = 0, recoil = 0, rise = 0, tilt = 0;
      let poseCue = cue;
      if (cue && isActor) {
        if (cue.kind === 'move') {
          if (segment >= 0 && cue.path) {
            const from = this.project(cue.path[segment]), to = this.project(cue.path[segment + 1]);
            if (Math.abs(to.x - from.x) > .75) flip = to.x < from.x ? -1 : 1;
            const away = to.y < from.y - Math.abs(to.x - from.x) * .3;
            const step = routeProgress * Math.max(4, pathLength * 2);
            const phase = Math.floor(step) % (wagon ? 6 : 4);
            if (routeProgress < 1) frame = phase + (!wagon && away ? 4 : 0);
            if (!s.reduced && !wagon) rise = Math.sin(step * Math.PI / 2) ** 2 * .045;
            if (painted) poseCue = { ...cue, progress: routeProgress };
          }
        } else if (cue.kind === 'strike' || cue.kind === 'heal' || cue.kind === 'interact') {
          if (!painted && !wagon) frame = actionFrame(cue, a.portrait);
          if (!s.reduced) advance = actorAdvance(cue);
        }
      }
      if (q && !mover) {
        const dx = this.project(other!).x - this.project(u).x;
        if (Math.abs(dx) > .75) flip = dx < 0 ? -1 : 1;
      }
      if (isTarget && cue) {
        if (down) {
          frame = wagon ? 11 : cue.progress < .18 ? 18 : 19;
          if (!wagon && !s.reduced) tilt = -.045 * cinematicEase(cue.progress / .6);
        } else if (cue.kind === 'strike' || cue.kind === 'damage') {
          const response = reaction(cue);
          if (cue.hit !== false && cue.progress >= cue.impact) {
            frame = wagon ? 6 + Math.min(5, Math.floor(response.t * 6)) : response.frame;
          }
          recoil = s.reduced ? 0 : response.offset;
          if (!wagon) tilt = recoil * (cue.hit === false ? .17 : .12);
        }
      }
      if (q) this.drift.set(q.x - p.x, 0, q.z - p.z).normalize().multiplyScalar(advance - recoil);
      else this.drift.set(0, 0, 0);
      const footX = p.x + this.drift.x, footZ = p.z + this.drift.z;
      a.mesh.position.set(footX, rise, footZ);
      // Registration corrects only the picture. The physical step, contact
      // shadow and flight origin must not teleport when a longer cel appears.
      if (isActor && !painted && !s.reduced) {
        const shift = flip * contactRegistration(a.portrait, frame);
        a.mesh.position.x += this.camera.matrixWorld.elements[0] * shift;
        a.mesh.position.z += this.camera.matrixWorld.elements[2] * shift;
      }
      // Camera-facing cutouts retain their illustrated anatomy at steep angles.
      // Their registered foot origin remains on the physical ground cell.
      a.mesh.quaternion.copy(this.camera.quaternion);
      if (tilt) a.mesh.rotateZ(flip * tilt);
      a.mesh.scale.set(flip, 1, 1);
      const { columns, rows } = a;
      if (painted) frame = expeditionPose(u.id, poseCue, a.portrait);
      if (s.reduced && cue && cue.kind !== 'down' && (isActor || isTarget)) {
        // A single contact image instead of cycling an entire sheet in 420 ms.
        const contact = cue.progress >= cue.impact && ['strike', 'heal', 'damage', 'interact'].includes(cue.kind);
        const still = { ...cue, progress: cue.impact };
        if (painted) frame = expeditionPose(u.id, contact ? still : null, a.portrait);
        else if (!contact) frame = idle;
        else if (isTarget && cue.hit !== false && ['strike', 'damage'].includes(cue.kind)) frame = wagon ? 8 : 17;
        else if (isActor && !wagon && cue.kind !== 'damage') frame = actionFrame(still, a.portrait);
      }
      a.texture.offset.set(frame % columns / columns, 1 - (Math.floor(frame / columns) + 1) / rows);
      a.mesh.material.color.setHex(u.acted && !duel ? 0xb7bdc7 : 0xffffff);
      a.mesh.material.opacity = down ? 1-cinematicEase((cue!.progress-.65)/.35) : u.hp <= 0 && !(isTarget && ['strike','damage'].includes(cue?.kind ?? '')) ? 0 : 1;
      if (bystander) a.mesh.material.opacity *= 1-isolation;
      if (isTarget && cue && cue.hit !== false && (cue.kind === 'strike' || cue.kind === 'damage') && cue.progress >= cue.impact) {
        const flash = 1 - cinematicEase((cue.progress - cue.impact) * cue.duration / 160);
        const strength = flash * (s.reduced ? .24 : cue.critical ? 1.4 : .8);
        const color = a.mesh.material.color;
        color.r *= 1 + strength;
        color.g *= 1 - strength * .22;
        color.b *= 1 - strength * .43;
      }
      if (isTarget && cue?.kind==='spawn') a.mesh.material.opacity=cinematicEase((cue.progress-cue.impact)/.4);
      (a.shadow.material as T.MeshBasicMaterial).opacity = (.23 - rise * .7) * a.mesh.material.opacity;
      a.shadow.rotation.set(-Math.PI / 2, Math.atan2(-sight.x,-sight.z), 0, 'YXZ');
      a.shadow.scale.x = 1 + isolation * (wagon ? .8 : .4);
      a.shadow.position.set(footX, .02, footZ);
      a.ring.position.set(p.x, .025, p.z); a.ring.visible = a.ring.visible && !duel;
      a.ring.scale.setScalar(u.id === s.selected ? 1.22 : 1);
    }
    this.renderer.render(this.scene, this.camera);
    this.paintEffects(s);
  }

  private paintEffects({ cue, battle, reduced }: SceneState) {
    const canvas = this.ink;
    if (!hasActionEffect(cue) || !cue.effect) {
      if (canvas.style.display !== 'none') canvas.style.display = 'none';
      return;
    }
    const actor = battle.units.find(u => u.id === cue.actor);
    const u = battle.units.find(u => u.id === cue.target);
    // A missed shot continues toward the empty spot, never homing in on
    // the dodging figure. Other effects follow the current illustrated cel.
    const target = cue.point ?? (u && cue.hit === false ? { x: u.x, y: u.y } : u) ?? actor;
    if (!target) { canvas.style.display = 'none'; return; }
    const anchor = (point: Point) => {
      const feet = this.projectHead(point, 0);
      return { ...feet, height: Math.max(1, feet.y - this.projectHead(point, 2.24).y) };
    };
    const fx = actionLayout(cue, anchor(actor ?? target), anchor(target), reduced);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const ratio = Math.min(this.renderer.getPixelRatio(), 1.5);
    const w = Math.round(this.width * ratio), h = Math.round(this.height * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    canvas.style.display = 'block';
    paintAction(ctx, fx);
    const { visible, frame, size, point, angle, side, opacity } = fx.sprite;
    if (!visible) return;
    const spec = EFFECT_FRAMES[cue.effect];
    const sheet = this.texture(`/assets/animations/${spec.sheet}.webp`).image as HTMLImageElement;
    if (!sheet?.naturalWidth) return;
    const cell = sheet.naturalWidth / 6;
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.scale(side, 1);
    ctx.rotate(angle);
    ctx.globalAlpha = opacity;
    ctx.drawImage(sheet, frame * cell, spec.row * cell, cell, cell, -size / 2, -size / 2, size, size);
    ctx.restore();
  }
  dispose() {
    this.ink.remove();
    this.disposed = true;
    for (const r of this.resources) r.dispose();
    this.resources.clear(); this.textures.clear();
    this.scene.clear(); this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove();
  }
}

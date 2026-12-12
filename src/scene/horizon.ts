import * as T from 'three';
import type { MissionId } from '../game/types';

export function horizonUrl(mission: MissionId) {
  const district = mission === 'foundry' ? 'salt' : mission === 'kiln' ? 'frost' : mission === 'beacon' ? 'beacon' : 'vale';
  return '/assets/spatial/horizon-' + district + '.webp';
}

// The painted skyline is behind the actors. Its base stays on the ground as
// the camera dollies in. Fade the lower edge into the real battlefield.
export function createHorizon(map: T.Texture) {
  map.wrapS = T.MirroredRepeatWrapping;
  map.needsUpdate = true;
  const plane = new T.PlaneGeometry(1, 1, 1, 24);
  const colors = [];
  for (let i = 0; i < plane.attributes.position.count; i++) {
    const v = plane.attributes.uv.getY(i);
    colors.push(1, 1, 1, T.MathUtils.smoothstep(v, 0, 0.12));
  }
  plane.setAttribute('color', new T.Float32BufferAttribute(colors, 4));
  const material = new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexColors: true,
    fog: false,
  });
  const mesh = new T.Mesh(plane, material);
  mesh.visible = false;
  mesh.renderOrder = -5;
  return mesh;
}

export function frameHorizon(
  mesh: ReturnType<typeof createHorizon>,
  camera: T.PerspectiveCamera,
  focus: T.Vector3,
  weight: number,
) {
  mesh.visible = weight > 0;
  if (!mesh.visible) return;
  const dx = focus.x - camera.position.x,
    dz = focus.z - camera.position.z;
  const depth = Math.hypot(dx, dz);
  const angle = Math.atan2(-dx, -dz);
  const distance = depth + 6;
  const map = mesh.material.map!;
  const source = map.image as HTMLImageElement;
  const height = Math.max(6.4, distance * 0.46);
  const width = 2.35 * distance * Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
  mesh.scale.set(width, height, 1);
  mesh.position.set(focus.x - 6 * Math.sin(angle), height / 2 - 0.16, focus.z - 6 * Math.cos(angle));
  mesh.rotation.y = angle;
  // The original painting keeps its aspect ratio on ultrawide and portrait displays.
  map.repeat.x = (width / height) * (source.naturalHeight / source.naturalWidth);
  map.offset.x = (1 - map.repeat.x) * 0.5 + Math.sin(angle) * 0.14;
  mesh.material.opacity = weight;
}

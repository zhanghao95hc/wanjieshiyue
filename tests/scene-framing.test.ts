import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { worldPoint } from '../src/game/director';
import { cinematicEase } from '../src/game/motion';
import { atlasLayout, framingDistance, mapDistance, orbitTransition, routeSegment, viewDepth } from '../src/scene/framing';

const corners = [0, 13].flatMap(x => [0, 9].map(y => worldPoint({x, y})));

// Independently project a 608×512 billboard using the actual Three camera.
function clearance(camera: PerspectiveCamera, points: typeof corners, top: number, bottom: number) {
  camera.updateMatrixWorld();
  let margin = Infinity;
  for (const point of points) {
    for (const x of [-1, 1]) for (const y of [-.2, 3.125 * .9]) {
      const p = new Vector3(x * 3.125 * 608 / 1024, y, 0).applyQuaternion(camera.quaternion);
      p.add(new Vector3(point.x, 0, point.z)).project(camera);
      margin = Math.min(margin, 1 - Math.abs(p.x), 1 - 2 * top - p.y, p.y + 1 - 2 * bottom, 1 - Math.abs(p.z));
    }
  }
  return margin;
}

describe('spatial board and close-up framing', () => {
  it.each([[1280, 720], [900, 720], [390, 660]])('keeps the outer cells in frame at every heading on %i×%i', (width, height) => {
    const camera = new PerspectiveCamera(42, width / height, .1, 400);
    for (const pitch of [.91, 1.38]) for (let i = 0; i < 36; i++) {
      const back = new Vector3().setFromSphericalCoords(1, Math.PI / 2 - pitch, i * Math.PI / 18);
      const distance = mapDistance(back, camera.aspect, height);
      camera.position.copy(back).multiplyScalar(distance);
      camera.lookAt(0, 0, 0);
      expect(clearance(camera, corners, 21 / height, 26 / height)).toBeGreaterThan(-1e-8);
    }
  });

  it('turns around the pair without passing inside either actor and keeps the dialogue area clear', () => {
    const start = new Vector3(0, 3, -5), end = new Vector3(0, 2, 7.5);
    const pair = [worldPoint({x:6,y:5}), worldPoint({x:7,y:5})];
    const camera = new PerspectiveCamera(42, 16 / 9, .1, 160);
    for (let i = 0; i <= 40; i++) {
      const t = cinematicEase(i / 40);
      const look = new Vector3(-1, .65, 1).lerp(new Vector3(0, 1.02, 1), t);
      const offset = orbitTransition(start, end, t);
      const radius = offset.length();
      expect(radius).toBeCloseTo(start.length() * (1 - t) + end.length() * t, 8);
      const axis = offset.normalize();
      const distance = framingDistance(axis, look, pair, camera.fov, camera.aspect, .2, .24);
      camera.position.copy(look).addScaledVector(axis, Math.max(radius, distance));
      camera.lookAt(look);
      expect(clearance(camera, pair, .2, .24)).toBeGreaterThan(-1e-8);
    }
    expect(orbitTransition(new Vector3(.01, 1, -1), new Vector3(-.01, 1, -1), .5).z).toBeLessThan(-.99);
  });

  it('leaves the far edge in front of the fog and clipping plane on a zoomed-out phone', () => {
    const back = new Vector3().setFromSphericalCoords(1, Math.PI / 2 - 1.38, .65);
    const distance = mapDistance(back, 365 / 740, 740) / .7;
    for (const industrial of [false, true]) {
      const {near, far, clip} = viewDepth(distance, industrial);
      expect(near).toBeGreaterThan(distance + Math.hypot(13, 9));
      expect(clip).toBeGreaterThan(far);
    }
  });

  it('uses the decoded frame width without changing the UV grid', () => {
    for (const width of [512, 576, 608]) {
      expect(atlasLayout(width * 4, 512 * 5, false, false)).toEqual({columns: 4, rows: 5, aspect: width / 512});
    }
    expect(atlasLayout(2304, 768, true, false)).toEqual({columns: 6, rows: 2, aspect: 1});
    expect(atlasLayout(1536, 768, false, true)).toEqual({columns: 4, rows: 2, aspect: 1});
  });

  it('uses the eased movement segment for facing and holds the final turn while settling', () => {
    expect(routeSegment(5, cinematicEase(.3))).toBe(0);
    expect(routeSegment(5, cinematicEase(.7))).toBe(3);
    expect(routeSegment(5, 1)).toBe(3);
    expect(routeSegment(1, 1)).toBe(-1);
  });
});

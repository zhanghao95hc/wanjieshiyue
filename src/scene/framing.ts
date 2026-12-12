import * as T from 'three';

export const humanHeight = 3.125;
export const humanFoot = 0.9;
export const headroom = humanHeight * humanFoot;
const halfWidth = humanHeight * (608 / 512) / 2;
const mapCorners = [
  { x: -13, z: -9 }, { x: 13, z: -9 }, { x: -13, z: 9 }, { x: 13, z: 9 },
];
type Anchor = { x: number; z: number };

// A sprite is aligned to the camera, not world Y. A single depth applies to
// its whole quad. Solve the four perspective edges for the minimum eye distance.
export function framingDistance(
  back: T.Vector3, look: T.Vector3, points: readonly Anchor[],
  fov: number, aspect: number, topInset = 0, bottomInset = 0,
) {
  const horizontal = Math.hypot(back.x, back.z);
  const sin = horizontal ? back.x / horizontal : 0;
  const cos = horizontal ? back.z / horizontal : 1;
  const slope = Math.tan(T.MathUtils.degToRad(fov / 2));
  const top = slope * (1 - 2 * topInset), bottom = slope * (1 - 2 * bottomInset);
  let distance = 0;
  for (const p of points) {
    const dx = p.x - look.x, dz = p.z - look.z;
    const along = dx * sin + dz * cos;
    const depth = along * horizontal - look.y * back.y;
    const y = -along * back.y - look.y * horizontal;
    const x = Math.abs(dx * cos - dz * sin);
    distance = Math.max(distance, depth + Math.max(
      (x + halfWidth) / (slope * aspect),
      (y + headroom) / top,
      (0.2 - y) / bottom,
    ));
  }
  return distance;
}

export function mapDistance(back: T.Vector3, aspect: number, height: number) {
  return framingDistance(back, new T.Vector3(), mapCorners, 42, aspect,
    Math.min(0.06, 21 / height), Math.min(0.06, 26 / height));
}

// Blend the orbit, not the Cartesian positions. Opposite headings used to
// put the camera directly inside the pair halfway through the transition.
export function orbitTransition(
  from: T.Vector3, to: T.Vector3, weight: number,
) {
  if (weight <= 0) return from.clone();
  if (weight >= 1) return to.clone();
  const a = new T.Spherical().setFromVector3(from);
  const b = new T.Spherical().setFromVector3(to);
  const delta = Math.atan2(Math.sin(b.theta - a.theta), Math.cos(b.theta - a.theta));
  return new T.Vector3().setFromSphericalCoords(
    T.MathUtils.lerp(a.radius, b.radius, weight),
    T.MathUtils.lerp(a.phi, b.phi, weight),
    a.theta + delta * weight,
  );
}

// Frame width can vary between atlases, even within the same 4×5 family.
export function atlasLayout(width: number, height: number, wagon: boolean, recruit: boolean) {
  const columns = wagon ? 6 : 4, rows = wagon || recruit ? 2 : 5;
  const aspect = width && height ? (width / columns) / (height / rows) : 1;
  return { columns, rows, aspect };
}

export function viewDepth(distance: number, industrial: boolean) {
  // Keep the fog behind the last playable row even on a zoomed-out phone.
  const near = (industrial ? 42 : 48) + Math.max(0, distance - 25);
  return { near, far: near + 52, clip: Math.max(160, distance + 80) };
}

export function routeSegment(length: number, progress: number) {
  return length < 2 ? -1 : Math.min(length - 2, Math.floor(progress * (length - 1)));
}

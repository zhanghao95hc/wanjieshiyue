import { rmSync, readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)),
  output = resolve(process.argv[2] ?? resolve(root, 'dist'));
if (!output.endsWith(sep + 'dist') && !output.endsWith(sep + 'www'))
  throw new Error('Expected generated dist or www folder');
const roster = JSON.parse(readFileSync(resolve(root, 'art/actors-v11/registration.json'), 'utf8'));
const retiredActors = [
  'guanyu',
  'huang',
  'lingcao',
  ...Object.keys(roster).filter((id) => id !== 'fogmaster'),
].map((id) => 'assets/expedition/' + id + '.webp');
for (const relative of [
  'assets/rigs',
  'assets/spatial/source',
  'assets/animations/source',
  'assets/heroes.webp',
  'assets/portraits.webp',
  'assets/enemies.webp',
  ...retiredActors,
]) {
  const target = resolve(output, relative);
  if (!target.startsWith(output + sep)) throw new Error('Invalid generated asset path');
  rmSync(target, { recursive: true, force: true });
}
console.log('发布包已排除可编辑原稿；public中的源素材保持完整。');

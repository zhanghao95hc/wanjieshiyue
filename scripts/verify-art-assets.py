"""Check isolated textures and every animation frame for interpolation bleed."""
from pathlib import Path
from PIL import Image
import hashlib
import json

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'public/assets'
metadata = json.loads((ROOT / 'docs/design/animation-assets.json').read_text(encoding='utf-8'))
failures = []
static_count = frame_count = 0

def guard(image, name, margin=3):
    alpha = image.convert('RGBA').getchannel('A')
    w, h = image.size
    if not alpha.getbbox():
        failures.append(f'{name}: empty texture')
    for rect in [(0, 0, w, margin), (0, h - margin, w, h), (0, 0, margin, h), (w - margin, 0, w, h)]:
        if alpha.crop(rect).getextrema()[1] > 0:
            failures.append(f'{name}: nontransparent sampling guard')
            break

# Solo portraits and menu thumbnails can be full bleed. Keep the original
# 25 padded cutouts checked independently of the later recruit collection.
recruits = {p.stem for p in (ASSETS / 'characters/faces').glob('*.webp')}
for path in (ASSETS / 'characters').rglob('*.webp'):
    im = Image.open(path)
    if path.stem not in recruits:
        guard(im, str(path.relative_to(ASSETS)))
    elif not im.convert('RGBA').getchannel('A').getbbox():
        failures.append(f'{path}: empty texture')
    static_count += 1
atlases = [(ASSETS / 'animations' / f'{name}.webp', info) for name, info in metadata.items()]
atlases.extend((ASSETS / 'expedition' / f'{name}.webp', {'cols':4,'rows':2,'size':[1536,768]})
               for name in ['hermione','liang','eve'])
for path, info in atlases:
    name = path.stem
    image = Image.open(path).convert('RGBA')
    cols, rows = info['cols'], info['rows']
    if list(image.size) != info['size'] or image.width % cols or image.height % rows:
        failures.append(f'{name}: invalid atlas geometry')
        continue
    cw, ch = image.width // cols, image.height // rows
    hashes = set()
    for i in range(cols * rows):
        frame = image.crop((i % cols * cw, i // cols * ch, (i % cols + 1) * cw, (i // cols + 1) * ch))
        guard(frame, f'{name}/{i}')
        hashes.add(hashlib.sha256(frame.tobytes()).hexdigest())
        frame_count += 1
    if len(hashes) != cols * rows:
        failures.append(f'{name}: duplicate frames')
if len(recruits) != 42 or static_count != 151 or frame_count != 324:
    failures.append(f'Unexpected asset counts: {static_count} static, {frame_count} frames')
if failures:
    raise SystemExit('\n'.join(failures))
print(f'PASS: {static_count} isolated character textures and {frame_count} distinct, nonempty animation frames; all atlas sampling guards transparent.')

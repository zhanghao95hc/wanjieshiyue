"""Legacy entry point. Actor silhouettes and effects are registered by the Node atlas tools."""
from pathlib import Path
import json
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'public/assets/animations'
selected = set(sys.argv[1:])
metadata_path = ROOT / 'docs/design/animation-assets.json'
metadata = json.loads(metadata_path.read_text(encoding='utf-8'))
actors = set(json.loads((ROOT / 'src/game/animation-registration.json').read_text(encoding='utf-8'))['actors'])

# The wagon has its own original fixed grid. Never re-slice actor or FX rows here.
if not selected or 'wagon' in selected:
    from PIL import Image
    name = 'wagon'
    image = Image.open(DEST / 'source/wagon.png').convert('RGBA')
    cw, ch = image.width // 6, image.height // 2
    output = Image.new('RGBA', (384 * 6, 384 * 2))
    bounds = []
    for index in range(12):
        col, row = index % 6, index // 6
        cutout = image.crop((col * cw, row * ch, (col + 1) * cw, (row + 1) * ch)).resize((352, 352), Image.Resampling.LANCZOS)
        frame = Image.new('RGBA', (384, 384))
        frame.alpha_composite(cutout, (16, 16))
        output.alpha_composite(frame, (col * 384, row * 384))
        bounds.append(frame.getchannel('A').getbbox())
    output.save(DEST / f'{name}.webp', quality=93, method=0)
    metadata[name] = {'size': output.size, 'cols': 6, 'rows': 2, 'frameSize': 384, 'bounds': bounds}
    metadata_path.write_text(json.dumps(metadata, indent=2) + '\n', encoding='utf-8')

if not selected or actors & selected:
    subprocess.run(['node', 'scripts/export-classic-actors.mjs', *sorted(actors & selected)], cwd=ROOT, check=True)
if not selected or selected & {'fx-impact', 'fx-support'}:
    subprocess.run(['node', 'scripts/export-effects.mjs'], cwd=ROOT, check=True)

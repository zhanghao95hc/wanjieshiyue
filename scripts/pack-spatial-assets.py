"""Build static scenery. Delegate 4x5 and 6x4 motion to the shared silhouette registrar."""
from pathlib import Path
from PIL import Image
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/assets/spatial'
SOURCE = OUT / 'source'
OUT.mkdir(parents=True, exist_ok=True)
requested = set(sys.argv[1:])
actors = {p.stem for p in SOURCE.glob('*.png')} - {'strategy-concept', 'duel-concept', 'materials', 'props'}
if not requested or actors & requested:
    subprocess.run(['node', 'scripts/export-classic-actors.mjs', *sorted(actors & requested)], cwd=ROOT, check=True)

for path in sorted(SOURCE.glob('*.png')):
    if path.stem not in ('materials', 'props') or (requested and path.stem not in requested):
        continue
    im = Image.open(path).convert('RGBA')
    if path.stem == 'materials':
        im.convert('RGB').resize((2048,1024), Image.Resampling.LANCZOS).save(OUT/'materials.webp', quality=94)
        continue
    if path.stem == 'props':
        atlas = Image.new('RGBA',(2048,1024))
        for i in range(8):
            x,y=i%4,i//4
            cut=im.crop((round(x*im.width/4),round(y*im.height/2),round((x+1)*im.width/4),round((y+1)*im.height/2)))
            cut.thumbnail((480,480),Image.Resampling.LANCZOS)
            atlas.alpha_composite(cut,(x*512+(512-cut.width)//2,y*512+(512-cut.height)//2))
        atlas.save(OUT/'props.webp',quality=93,method=0)
        continue

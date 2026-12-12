"""Extract existing character artwork into isolated textures; never redraw art.

Full-body weapons cross the nominal atlas cells. Keep the connected character
from the complete source sheet instead of copying a rectangle containing its
neighbour. Bust portraits use their own exact source cell. Transparent guards
ensure browser interpolation can never sample an adjacent character.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import json

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'public/assets'
DEST = ASSETS / 'characters'
HEROES = ['lan', 'harry', 'zhao', 'natasha', 'nezha', 'brun', 'hermione', 'liang']
ENEMIES = ['bandit', 'archer', 'mage', 'wagon']
ANCHORS = {'lan': (25, 483), 'harry': (24, 488), 'zhao': (4, 496), 'natasha': (27, 488), 'nezha': (8, 486), 'brun': (12, 469), 'hermione': (11, 480), 'liang': (9, 490), 'bandit': (12, 606), 'archer': (12, 608), 'mage': (6, 608)}
metadata = {}

for sheet, names, cols in [('portraits', HEROES, 4), ('heroes', HEROES, 4), ('enemies', ENEMIES, 2)]:
    image = Image.open(ASSETS / f'{sheet}.webp').convert('RGBA')
    width, height = image.size
    cw, ch = width // cols, height // 2
    folder = DEST / sheet
    folder.mkdir(parents=True, exist_ok=True)
    binary = image.getchannel('A').point(lambda v: 255 if v >= 96 else 0)
    for i, name in enumerate(names):
        col, row = i % cols, i // cols
        nominal = (col * cw, row * ch, (col + 1) * cw, (row + 1) * ch)
        if sheet == 'portraits':
            cutout = image.crop(nominal)
            frame = Image.new('RGBA', (396, 528))
            frame.alpha_composite(cutout, (6, 8))
        else:
            cx, cy = col * cw + cw // 2, row * ch + round(ch * .55)
            seed = None
            for radius in range(0, 120, 2):
                for dx, dy in [(radius, 0), (-radius, 0), (0, radius), (0, -radius)]:
                    p = (cx + dx, cy + dy)
                    if 0 <= p[0] < width and 0 <= p[1] < height and binary.getpixel(p) == 255:
                        seed = p
                        break
                if seed:
                    break
            if seed is None:
                raise ValueError(f'{sheet}/{name}: missing connected body')
            mask = binary.copy()
            ImageDraw.floodfill(mask, seed, 128)
            body = mask.point(lambda v: 255 if v == 128 else 0)
            bounds = body.getbbox()
            if not bounds or bounds[2] - bounds[0] > cw * 1.5 or bounds[3] - bounds[1] > ch * 1.3:
                raise ValueError(f'{sheet}/{name}: merged or missing character: {bounds}')
            bounds = (max(0, bounds[0] - 5), max(0, bounds[1] - 5), min(width, bounds[2] + 5), min(height, bounds[3] + 5))
            cutout = image.crop(bounds)
            fringe = body.crop(bounds).filter(ImageFilter.MaxFilter(9))
            cutout.putalpha(ImageChops.darker(cutout.getchannel('A'), fringe))
            frame = Image.new('RGBA', (576, 768))
            if name in ANCHORS:
                head, feet = ANCHORS[name]
                scale = 500 / (feet - head)
                cutout = cutout.resize((round(cutout.width * scale), round(cutout.height * scale)), Image.Resampling.LANCZOS)
                x = round(288 + (bounds[0] - (col * cw + cw / 2)) * scale)
                y = round(720 + (bounds[1] - (row * ch + feet)) * scale)
                frame.alpha_composite(cutout, (x, y))
            else:
                cutout.thumbnail((552, 700), Image.Resampling.LANCZOS)
                frame.alpha_composite(cutout, ((576 - cutout.width) // 2, 720 - cutout.height))
        frame.save(folder / f'{name}.webp', lossless=True, method=4)
        metadata[f'{sheet}/{name}'] = {'size': frame.size, 'bounds': frame.getchannel('A').getbbox(), 'sourceCell': nominal}
        if sheet == 'enemies' and name != 'wagon':
            bust = Image.new('RGBA', (396, 528))
            left = 216 if name == 'mage' else 180
            bust.alpha_composite(frame.crop((left, 200, left + 216, 488)).resize((384, 512), Image.Resampling.LANCZOS), (6, 8))
            bust.save(DEST / 'portraits' / f'{name}.webp', lossless=True, method=4)
            metadata[f'portraits/{name}'] = {'size': bust.size, 'bounds': bust.getchannel('A').getbbox(), 'source': f'enemies/{name}'}
        print(f'{sheet}/{name}: isolated {frame.size}', flush=True)
(ROOT / 'docs/design/character-cutouts.json').write_text(json.dumps(metadata, indent=2), encoding='utf-8')

"""Pack imagegen artwork into registered, transparent runtime frame atlases.

No poses or effects are drawn here. Original PNGs remain in animations/source.
Connected cutouts retain overhanging weapons instead of clipping to the AI's
nominal cell edge; padding prevents neighbouring frames leaking into playback.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageChops, ImageFilter
import json
import sys

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'public/assets/animations'
ANCHORS = {
    'lan': (16, 250), 'harry': (12, 256), 'zhao': (20, 256),
    'natasha': (17, 256), 'nezha': (14, 242), 'brun': (27, 246),
    'bandit': (18, 249), 'archer': (17, 249), 'mage': (18, 251),
}
selected = set(sys.argv[1:])
metadata_path = ROOT / 'docs/design/animation-assets.json'
metadata = json.loads(metadata_path.read_text(encoding='utf-8')) if selected and metadata_path.exists() else {}
for source in sorted((DEST / 'source').glob('*.png')):
    name = source.stem
    if selected and name not in selected:
        continue
    image = Image.open(source).convert('RGBA')
    if name.startswith('fx-'):
        cw, ch = image.width // 6, image.height // 6
        output = Image.new('RGBA', (224 * 6, 224 * 6))
        bounds = []
        for index in range(36):
            col, row = index % 6, index // 6
            cutout = image.crop((col * cw, row * ch, (col + 1) * cw, (row + 1) * ch)).resize((192, 192), Image.Resampling.LANCZOS)
            frame = Image.new('RGBA', (224, 224))
            frame.alpha_composite(cutout, (16, 16))
            output.alpha_composite(frame, (col * 224, row * 224))
            bounds.append(frame.getchannel('A').getbbox())
        output.save(DEST / f'{name}.webp', quality=93, method=0)
        metadata[name] = {'size': output.size, 'cols': 6, 'rows': 6, 'frameSize': 224, 'bounds': bounds}
        continue
    if name == 'wagon':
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
        continue
    if name not in ANCHORS:
        image.save(DEST / f'{name}.webp', quality=93, method=0)
        metadata[name] = {'size': image.size, 'cols': 6, 'rows': 2 if name == 'wagon' else 6}
        continue
    w, h = image.size
    cw, ch = w // 6, h // 4
    alpha = image.getchannel('A')
    binary = alpha.point(lambda value: 255 if value >= 100 else 0)
    output = Image.new('RGBA', (384 * 6, 384 * 4))
    bounds = []
    for index in range(24):
        col, row = index % 6, index // 6
        cx, cy = col * cw + cw // 2, row * ch + int(ch * .60)
        seed = None
        # Find an opaque torso/body pixel nearest the nominal frame centre.
        for radius in range(0, 121, 4):
            candidates = [(cx + dx, cy + dy) for dx, dy in [(radius, 0), (-radius, 0), (0, radius), (0, -radius)]]
            for point in candidates:
                if 0 <= point[0] < w and row * ch <= point[1] < (row + 1) * ch and binary.getpixel(point) == 255:
                    seed = point
                    break
            if seed:
                break
        if seed is None:
            raise ValueError(f'{name} frame {index}: no character body')
        mask = binary.copy()
        ImageDraw.floodfill(mask, seed, 128)
        body = mask.point(lambda value: 255 if value == 128 else 0)
        box = body.getbbox()
        if box is None:
            raise ValueError(f'{name} frame {index}: empty cutout')
        if box[2] - box[0] > 440 or box[3] - box[1] > 360:
            # Some long weapon trails touch a neighbouring pose. Separate that
            # shared atlas edge, then keep only this frame's connected figure.
            window = (col * cw, row * ch, (col + 1) * cw, (row + 1) * ch)
            local = binary.crop(window)
            ImageDraw.floodfill(local, (seed[0] - window[0], seed[1] - window[1]), 128)
            body = Image.new('L', image.size)
            body.paste(local.point(lambda value: 255 if value == 128 else 0), window[:2])
            box = body.getbbox()
        box = (max(0, box[0] - 8), max(0, box[1] - 8), min(w, box[2] + 8), min(h, box[3] + 8))
        fringe = body.crop(box).filter(ImageFilter.MaxFilter(17))
        cutout = image.crop(box)
        cutout.putalpha(ImageChops.darker(cutout.getchannel('A'), fringe))
        frame = Image.new('RGBA', (512, 512))
        x = round(256 + box[0] - (col * cw + cw / 2))
        y = round(448 + box[1] - (row * ch + ANCHORS[name][1]))
        frame.alpha_composite(cutout, (x, y))
        frame = frame.resize((384, 384), Image.Resampling.LANCZOS)
        output.alpha_composite(frame, (col * 384, row * 384))
        bounds.append(frame.getchannel('A').getbbox())
    output.save(DEST / f'{name}.webp', quality=93, method=0)
    head, feet = ANCHORS[name]
    metadata[name] = {'size': output.size, 'cols': 6, 'rows': 4, 'frameSize': 384, 'head': 336 - (feet - head) * .75, 'feet': 336, 'bounds': bounds}
    print(name, '24 registered frames', flush=True)
(ROOT / 'docs/design/animation-assets.json').write_text(json.dumps(metadata, indent=2), encoding='utf-8')
(ROOT / 'src/game/animation-registration.json').write_text(json.dumps({
    'frameSize': 384, 'actors': {name: {'head': 336 - (feet - head) * .75, 'feet': 336} for name, (head, feet) in ANCHORS.items()},
    'wagon': {'feet': 338, 'content': 352}, 'effect': {'frameSize': 224, 'content': 192}
}, indent=2), encoding='utf-8')

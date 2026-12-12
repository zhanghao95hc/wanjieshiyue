"""Deterministic atlas registration, no generated painting edits. Keep originals."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageChops
import numpy as np
import json, sys

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/assets/spatial'
SOURCE = OUT / 'source'
OUT.mkdir(parents=True, exist_ok=True)
SOURCE.mkdir(exist_ok=True)
manifest_file = OUT / 'registration.json'
requested = set(sys.argv[1:])
manifest = json.loads(manifest_file.read_text(encoding='utf-8')) if requested else {}


def complete_pose(image, mask, index):
    # These two original paintings extend across the nominal grid lines.
    # Use the grid to locate the torso, then follow the silhouette on the full sheet.
    width, height = image.size
    cx = round((index % 4 + .5) * width / 4)
    cy = round((index // 4 + .58) * height / 5)
    points = ((cx + dx, cy + dy) for r in range(0, width // 8, 3)
              for dx, dy in [(r, 0), (-r, 0), (0, r), (0, -r)])
    seed = next(p for p in points if mask.getpixel(p) == 255)
    work = mask.copy()
    ImageDraw.floodfill(work, seed, 128)
    body = work.point(lambda v: 255 if v == 128 else 0)
    left, top, right, bottom = body.getbbox()
    bounds = (max(0, left-2), max(0, top-2), min(width, right+2), min(height, bottom+2))
    pose = image.crop(bounds)
    edge = body.crop(bounds).filter(ImageFilter.MaxFilter(5))
    pose.putalpha(ImageChops.darker(pose.getchannel('A'), edge))
    return pose

for path in sorted(SOURCE.glob('*.png')):
    if requested and path.stem not in requested: continue
    if path.stem in ('strategy-concept', 'duel-concept'): continue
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
    frames, heights = [], []
    wide = path.stem in ('zhao', 'bandit')
    frame_width = 576 if wide else 512
    complete_mask = im.getchannel('A').point(lambda v: 255 if v >= 16 else 0) if wide else None
    for i in range(20):
        if complete_mask is not None:
            frame = complete_pose(im, complete_mask, i)
        else:
            x, y = i%4, i//4
            frame = im.crop((round(x*im.width/4), round(y*im.height/5), round((x+1)*im.width/4), round((y+1)*im.height/5)))
            # Transparent guard prevents bilinear texture sampling from adjacent poses.
            a = np.array(frame)
            a[:2,:,3]=0; a[-2:,:,3]=0; a[:,:2,3]=0; a[:,-2:,3]=0
            frame = Image.fromarray(a)
            binary = frame.getchannel('A').point(lambda v: 255 if v >= 96 else 0)
            cx, cy = frame.width//2, round(frame.height*.58)
            candidates = [(cx+dx,cy+dy) for radius in range(0,frame.width//2,3) for dx,dy in [(radius,0),(-radius,0),(0,radius),(0,-radius)]]
            seed = next((p for p in candidates if 0<=p[0]<frame.width and 0<=p[1]<frame.height and binary.getpixel(p)==255),None)
            if seed is None: raise ValueError(f'No torso {path.stem}:{i}')
            ImageDraw.floodfill(binary,seed,128)
            main = binary.point(lambda v: 255 if v==128 else 0).filter(ImageFilter.MaxFilter(13))
            frame.putalpha(ImageChops.darker(frame.getchannel('A'),main))
        bbox = frame.getbbox()
        if bbox is None: raise ValueError(f'Empty frame {path.stem}:{i}')
        frames.append((frame,bbox))
        if i in [0,1,2,3,4,5,6,7,8,12,16]: heights.append(bbox[3]-bbox[1])
    scale = 370 / float(np.median(heights))
    atlas = Image.new('RGBA', (4*frame_width,2560))
    records=[]
    for i,(frame,bbox) in enumerate(frames):
        # Keep per-character scale fixed across all actions, including crouching.
        cut = frame.crop(bbox)
        size=(round(cut.width*scale),round(cut.height*scale))
        if size[0] > frame_width-8 or size[1] > 505:
            raise ValueError(f'Atlas needs wider registration {path.stem}:{i} {size}')
        cut=cut.resize(size,Image.Resampling.LANCZOS)
        left=round((frame_width-cut.width)/2); top=460-cut.height
        if top<4: raise ValueError(f'Body exceeds safe bounds {path.stem}:{i}')
        atlas.alpha_composite(cut,(i%4*frame_width+left,i//4*512+top))
        records.append({'frame':i,'bounds':[left,top,cut.width,cut.height]})
    atlas.save(OUT/f'{path.stem}.webp',quality=92,method=0)
    manifest[path.stem]={'columns':4,'rows':5,'frameSize':512,'feet':460,'bodyHeight':370,'frames':records}
    if wide: manifest[path.stem]['frameWidth'] = frame_width
    print(path.stem, im.size, '->', atlas.size)
(OUT/'registration.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
print('Packed',len(manifest),'characters')

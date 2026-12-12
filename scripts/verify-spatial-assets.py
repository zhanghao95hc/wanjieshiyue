"""Verify shipped spatial atlases, transparent frame guards and registration."""
from pathlib import Path
from PIL import Image
import json, hashlib

root=Path(__file__).resolve().parents[1]/'public/assets/spatial'
manifest=json.loads((root/'registration.json').read_text(encoding='utf-8'))
expected={'lan','harry','zhao','natasha','nezha','brun','bandit','archer','mage'}
assert set(manifest)==expected, 'Character atlas inventory mismatch'
count=0
for name,info in manifest.items():
    im=Image.open(root/f'{name}.webp').convert('RGBA')
    width = info.get('frameWidth',info['frameSize'])
    assert im.size==(4*width,2560), (name,im.size)
    hashes=set()
    for i in range(20):
        f=im.crop((i%4*width,i//4*512,(i%4+1)*width,(i//4+1)*512))
        a=f.getchannel('A'); box=a.getbbox()
        assert box is not None, (name,i,'empty')
        assert box[0]>=3 and box[1]>=3 and box[2]<=width-3 and box[3]<=509, (name,i,'unsafe border',box)
        assert abs(box[3]-460)<=3, (name,i,'foot baseline',box)
        hashes.add(hashlib.sha256(f.tobytes()).hexdigest()); count+=1
    assert len(hashes)==20, (name,'duplicate poses')
    assert info['feet']==460 and info['bodyHeight']==370, (name,'inconsistent scale')
assert Image.open(root/'materials.webp').size==(2048,1024)
assert Image.open(root/'props.webp').size==(2048,1024)
print(f'PASS: {len(expected)} spatial actors, {count} distinct poses; transparent guards, common feet/body registration; materials and props present.')

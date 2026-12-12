"""Build salt bay runtime textures from art/expedition. Requires Pillow, NumPy and OpenCV."""
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'art/expedition'
ASSETS = ROOT / 'public/assets'
OUTPUT = ASSETS / 'expedition'
FRAME = 384
FILTER = Image.Resampling.LANCZOS


def extract_scholar(image):
    # This sheet has a pale studio matte. Seed the segmentation from neutral
    # light pixels, keeping the richer green cloth, skin tones and ink outline.
    rgb = np.array(image.convert('RGB'))
    high = rgb.max(axis=2).astype(int)
    low = rgb.min(axis=2).astype(int)
    mask = np.full(high.shape, cv2.GC_PR_FGD, np.uint8)
    mask[(low > 179) & (high - low < 19)] = cv2.GC_PR_BGD
    mask[(low > 212) & (high - low < 13)] = cv2.GC_BGD
    mask[(low < 105) | (high - low > 54)] = cv2.GC_FGD
    cv2.grabCut(rgb, mask, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
    alpha = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    image.putalpha(Image.fromarray(cv2.GaussianBlur(alpha, (3, 3), .55)))


def isolate_pose(image, column, row):
    bounds = (column / 4, row / 2, (column + 1) / 4, (row + 1) / 2)
    cell = image.crop(tuple(round(n * size) for n, size in zip(bounds, image.size * 2)))
    alpha = np.array(cell.getchannel('A'))
    count, labels, stats, _ = cv2.connectedComponentsWithStats((alpha > 13).astype(np.uint8))
    keep = [i for i in range(1, count) if stats[i, 4] > 50 and min(stats[i, 2:4]) > 2]
    cell.putalpha(Image.fromarray(np.where(np.isin(labels, keep), alpha, 0).astype(np.uint8)))
    return cell.crop(cell.getbbox())


def save_cutout(image, folder):
    ImageOps.expand(image, 6, (0, 0, 0, 0)).save(ASSETS / 'characters' / folder / 'eve.webp',
                                                  quality=92, method=6)


def pack_actor(actor):
    sheet = Image.open(SOURCE / f'{actor}.png').convert('RGBA')
    if actor == 'liang':
        extract_scholar(sheet)
    poses = [isolate_pose(sheet, i % 4, i // 4) for i in range(8)]
    atlas = Image.new('RGBA', (4 * FRAME, 2 * FRAME))
    scale = 276 / poses[0].height
    for index, pose in enumerate(poses):
        factor = min(scale, 358 / pose.width, 329 / pose.height)
        pose = pose.resize((round(pose.width * factor), round(pose.height * factor)), FILTER)
        x = index % 4 * FRAME + (FRAME - pose.width) // 2
        y = index // 4 * FRAME + 346 - pose.height
        atlas.alpha_composite(pose, (x, y))
    atlas.save(OUTPUT / f'{actor}.webp', quality=90, method=6)
    if actor == 'eve':
        save_cutout(poses[0], 'heroes')


def pack_environment(name):
    image = Image.open(SOURCE / f'{name}.png').convert('RGB')
    if name == 'foundry':
        # Bring the two painted bridge decks onto the centers of rows four and eight.
        fitted = Image.new('RGB', image.size)
        for top, bottom, dest_top, dest_bottom in [(0, 310, 0, 371), (310, 728, 371, 795),
                                                  (728, 1060, 795, 1060)]:
            strip = image.crop((0, top, 1484, bottom)).resize((1484, dest_bottom - dest_top), FILTER)
            fitted.paste(strip, (0, dest_top))
        image = fitted
    image.save(OUTPUT / f'{name}.webp', quality=88 if name.endswith('district') else 89, method=6)


if __name__ == '__main__':
    cv2.setNumThreads(2)
    OUTPUT.mkdir(exist_ok=True)
    for actor in ['hermione', 'liang', 'eve']:
        pack_actor(actor)
    portrait = Image.open(SOURCE / 'eve-portrait.png').convert('RGBA')
    portrait.thumbnail((650, 870), FILTER)
    save_cutout(portrait, 'portraits')
    for scene in ['dispatch', 'foundry', 'kiln', 'foundry-district', 'kiln-district']:
        pack_environment(scene)

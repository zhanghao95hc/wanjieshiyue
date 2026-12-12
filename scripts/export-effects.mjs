// Repack only the two illustrated effect PNGs. Run with node scripts/export-effects.mjs.
// As in export-actors.mjs, Playwright is an optional art-tool dependency.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const dir = fileURLToPath(new URL('../public/assets/animations/', import.meta.url));

// Original PNG pixels, in EFFECT_FRAMES order. A seam is a constant or a series
// of [along, across] samples: [y,x] for columns, [x,y] between rows.
// Each cel's x/y registers a common visual anchor. Only the entire row scales,
// so an expanding orb or a rising flame keeps its growth across all six cels.
// Pin is the destination of that anchor in the 192px artwork, before padding.
const sheets = {
  'fx-impact': [
    {
      name: 'slash',
      bottom: 223,
      cuts: [
        207,
        396,
        [
          [155, 609],
          [188, 581],
        ],
        836,
        1047,
      ],
      x: [111, 302, 494, 710, 940, 1136],
      y: 115,
    },
    {
      name: 'arrow',
      bottom: 416,
      cuts: [
        193,
        402,
        [
          [317, 638],
          [362, 609],
        ],
        858,
        1067,
      ],
      x: [102, 303, 515, 733, 965, 1151],
      y: 325,
    },
    {
      name: 'arcane',
      bottom: 613,
      cuts: [191, 402, 630, 848, 1083],
      x: [104, 305, 516, 741, 959, 1155],
      y: 519,
    },
    {
      name: 'disarm',
      bottom: 812,
      cuts: [
        199,
        418,
        627,
        856,
        [
          [706, 1049],
          [731, 1069],
        ],
      ],
      x: [107, 309, 523, 740, 958, 1147],
      y: 715,
    },
    // The lower violet spark meets the flame tip. Follow their diagonal gap.
    {
      name: 'root',
      bottom: [
        [735, 1033],
        [757, 1019],
        [776, 1030],
        [828, 1034],
      ],
      cuts: [199, 398, 623, 856, 1079],
      x: [103, 306, 510, 739, 965, 1160],
      y: 950,
      pin: [96, 119],
    },
    {
      name: 'fire',
      bottom: 1254,
      cuts: [
        185,
        [
          [1090, 404],
          [1180, 350],
        ],
        [
          [1095, 637],
          [1125, 619],
          [1181, 598],
        ],
        868,
        1083,
      ],
      x: [104, 289, 500, 734, 972, 1157],
      y: 1136,
    },
  ],
  'fx-support': [
    {
      name: 'heal',
      bottom: 217,
      cuts: [231, 424, 617, 858, 1075],
      x: [106, 314, 522, 731, 940, 1155],
      y: 116,
    },
    {
      name: 'shield',
      bottom: 429,
      cuts: [199, 416, 627, 842, 1063],
      x: [106, 313, 522, 732, 939, 1153],
      y: 324,
    },
    {
      name: 'potion',
      bottom: 631,
      cuts: [187, 432, 633, 858, 1067],
      x: [106, 314, 524, 735, 954, 1158],
      y: 529,
    },
    {
      name: 'device',
      bottom: 836,
      cuts: [207, 416, 625, 840, 1067],
      x: [106, 314, 522, 734, 943, 1157],
      y: 735,
    },
    // Track the foot of the chest, then the centre of the gate's ground ring.
    {
      name: 'loot',
      bottom: 1019,
      cuts: [207, 400, 623, 844, 1067],
      x: [104, 315, 512, 704, 913, 1130],
      y: [988, 998, 1000, 1006, 995, 995],
      pin: [80, 164],
    },
    {
      name: 'portal',
      bottom: 1254,
      cuts: [199, 414, 625, 842, 1059],
      x: [106, 314, 522, 732, 943, 1155],
      y: [1192, 1194, 1198, 1205, 1205, 1201],
      pin: [96, 149],
    },
  ],
};

async function pack({ source, rows }) {
  const cell = 224,
    content = 192,
    pad = (cell - content) / 2;
  const image = new Image();
  image.src = source;
  await image.decode();
  if (image.width !== 1254 || image.height !== 1254)
    throw Error('PNG dimensions changed; check effect anchors');
  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    return g;
  }
  const src = canvas(image.width, image.height);
  src.drawImage(image, 0, 0);
  const out = canvas(cell * 6, cell * 6);

  function at(seam, d) {
    if (typeof seam === 'number') return seam;
    let [a, b] = seam[0];
    if (d <= a) return b;
    for (let i = 1; i < seam.length; i++) {
      const [u, v] = seam[i];
      if (d <= u) return b + ((v - b) * (d - a)) / (u - a);
      a = u;
      b = v;
    }
    return b;
  }
  const limits = (seam) => (typeof seam === 'number' ? [seam] : seam.map(([, v]) => v));
  const stats = [];
  for (const [r, row] of rows.entries()) {
    const top = rows[r - 1]?.bottom ?? 0;
    const bottom = row.bottom;
    const cuts = [0, ...row.cuts, image.width];
    const [dx, dy] = row.pin ?? [content / 2, content / 2];
    let scale = content / (image.width / 6);
    const frames = row.x.map((cx, col) => {
      const cy = Array.isArray(row.y) ? row.y[col] : row.y;
      const left = cuts[col],
        right = cuts[col + 1];
      const x0 = Math.min(...limits(left)),
        y0 = Math.min(...limits(top));
      const w = Math.max(...limits(right)) - x0,
        h = Math.max(...limits(bottom)) - y0;
      const pixels = src.getImageData(x0, y0, w, h);
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
      for (let y = y0; y < y0 + h; y++) {
        const l = at(left, y),
          rr = at(right, y);
        for (let x = x0; x < x0 + w; x++) {
          const i = ((y - y0) * w + (x - x0)) * 4 + 3;
          const alpha = pixels.data[i];
          // Transparent glows sometimes touch. Soften only the narrow seam;
          // threshold barely visible noise rather than dropping isolated sparks.
          const d = Math.min(x - l, rr - x, y - at(top, x), at(bottom, x) - y);
          const t = Math.min(1, Math.max(0, d / 7));
          pixels.data[i] = alpha < 4 ? 0 : alpha * t * t * (3 - 2 * t);
          if (!pixels.data[i]) continue;
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x + 1);
          maxY = Math.max(maxY, y + 1);
        }
      }
      if (!(minX < cx && cx < maxX && minY < cy && cy < maxY))
        throw Error(row.name + ' invalid registration ' + col);
      scale = Math.min(
        scale,
        (dx - 2) / (cx - minX),
        (dy - 2) / (cy - minY),
        (content - dx - 2) / (maxX - cx),
        (content - dy - 2) / (maxY - cy),
      );
      const sprite = canvas(w, h);
      sprite.putImageData(pixels, 0, 0);
      return { sprite: sprite.canvas, x: x0 - cx, y: y0 - cy };
    });
    for (const [col, { sprite, x, y }] of frames.entries()) {
      out.drawImage(
        sprite,
        col * cell + pad + dx + x * scale,
        r * cell + pad + dy + y * scale,
        sprite.width * scale,
        sprite.height * scale,
      );
    }
    stats.push(row.name + ' ×' + scale.toFixed(3));
  }
  // Check actual encoded pixels, including the gutter sampled by the CSS
  // sprite and Three.js texture consumers. Never write a partial atlas.
  const webp = out.canvas.toDataURL('image/webp', 0.96);
  if (!webp.startsWith('data:image/webp;')) throw Error('WebP encoding unavailable');
  const decoded = new Image();
  decoded.src = webp;
  await decoded.decode();
  const bounds = [];
  const check = canvas(decoded.width, decoded.height);
  check.drawImage(decoded, 0, 0);
  for (let row = 0; row < 6; row++)
    for (let col = 0; col < 6; col++) {
      const pixels = check.getImageData(col * cell, row * cell, cell, cell).data;
      let visible = 0,
        left = cell,
        top = cell,
        right = 0,
        bottom = 0;
      for (let y = 0; y < cell; y++)
        for (let x = 0; x < cell; x++) {
          const a = pixels[(y * cell + x) * 4 + 3];
          if (!a) continue;
          if (Math.min(x, y, cell - 1 - x, cell - 1 - y) < pad)
            throw Error(rows[row].name + ' gutter violation ' + col);
          left = Math.min(x, left);
          top = Math.min(y, top);
          right = Math.max(x + 1, right);
          bottom = Math.max(y + 1, bottom);
          if (a > 15) visible++;
        }
      bounds.push([left, top, right, bottom]);
      if (visible < 100) throw Error(rows[row].name + ' empty frame ' + col);
    }
  return { data: webp.split(',')[1], stats, bounds };
}

const manifestPath = join(dir, '../../../docs/design/animation-assets.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
try {
  const page = await browser.newPage();
  for (const [name, rows] of Object.entries(sheets)) {
    const source =
      'data:image/png;base64,' + readFileSync(join(dir, 'source', name + '.png')).toString('base64');
    const { data, stats, bounds } = await page.evaluate(pack, { source, rows });
    manifest[name].bounds = bounds;
    writeFileSync(join(dir, name + '.webp'), Buffer.from(data, 'base64'));
    console.log(name, '36 registered frames', stats.join(', '));
  }
} finally {
  await browser.close();
}
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

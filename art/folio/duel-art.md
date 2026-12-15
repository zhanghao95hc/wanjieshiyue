# 万界誓约 0.13.3 · 交战近景与战技原画

两张原画均用内置 ImageGen 生成。运行 `node scripts/export-folio.mjs duel-ground technique-ink` 导出到 `public/assets/folio`，分别采用 0.94 与 0.96 的 WebP 质量参数。运行时不依赖图片服务。

## [交战地面](duel-ground.png)

从上到下四行整幅场景。远景沿用空间战场的天际线，[任务映射](../../src/game/duel-stage.ts)负责指定组合。

```text
Create a beautifully hand-painted, richly textured original production BACKGROUND TILE ATLAS for a premium 2D historical fantasy tactical RPG. Square overall canvas, divided PRECISELY into FOUR equal horizontal edge-to-edge bands each exactly one-quarter the total height. No gutters, no margins, no borders, no letters. These four separate background strips are panoramic empty ground surfaces, each 4:1. Near-ground camera looking very slightly down at the stage floor where characters will stand. Each strip shows ONLY the ground from the straight back lip of the platform at its very top to the floor at its bottom. NO skyline, NO sky, no vista, no buildings, no people, no vertical scenery. Important: back edge perfectly horizontal all the way across each strip. Strong hand-painted brushwork and fine ink-edged stonework with subtle ambient occlusion, plausible cast shadows and a quiet middle suitable for placing heroes later. High detail, expressive lighting like an anime art director's scenic matte painting. The ground recedes in perspective toward the upper edge of each band; broad foreground paving, foreshortened, NOT top down. 
Top 25% strip 1: sunlit buff limestone paving of a late medieval academy courtyard, random flagstones in soft honey and ivory, elegant subtle inlaid thin brass ornamental ring and directional star in the middle of the floor, grass seams and soft leaf shadows at extreme edges.
Second 25% strip 2: waterfront quay at sunset, sun-warmed weathered long horizontal oak planks with occasional bronze diamond studs, a few thick coiled mooring ropes at the far left and right edges only. Amber light from right.
Third 25% strip 3: wet gray-brown industrial foundry floor of massive riveted dark iron rectangular panels, flush brass inlays, tiny lit embers and hints of warm orange reflection in wet seams, dark copper drain grates on far left and far right edges only.
Bottom 25% strip 4: icy slate flagstones in a blue moonlit courtyard with fine drifted snow along cracks, thin patches of fresh white snow at left and right edges, soft cold turquoise reflections on ice.
Keep the middle two-thirds of each strip open and readable as walkable ground. Paint floor ONLY all the way up and down. No objects that project from one band into another. No text, UI, watermark or logos.
```

## [战技纹理](technique-ink.png)

透明九格纹理按行从左到右排列。第一行是飞火、地火、冰簇，第二行是雷枝、风压、叶刃，第三行是花雨、羽翼、土石。由[笔触绘制程序](../../src/scene/skill-ink.ts)按动作进度选择局部纹理。飞行路线、分叉、溅射和阵纹独立绘制。[角色演出表](../../src/game/combat-style.ts)定义节奏、图案、主色、高光、笔画数量和特殊纹理。

```text
Create ONE professional original game VFX texture atlas PNG with TRUE transparent background. Square overall canvas, exactly THREE columns and THREE rows, nine isolated separate painted effects. Strict uniform imaginary grid, center each effect precisely at the center of its own square cell with 10% transparent padding all four sides within EACH cell. NO border, text, scenery, people, materials underneath or dark backdrop. Do not let even a single wisp cross into another cell. Each effect a dramatic finely detailed high-energy hand-painted fantasy anime RPG VFX sprite. Highlights sharply defined, richly coloured brush texture, fiery moving shapes, small spatters, flying filaments, glowing ivory cores, soft translucent colored dissipating edges. Preserve the negative spaces inside the VFX shapes. No flat icon symbols.
TOP ROW
Left: a hot amber and scarlet hand painted flaming comet flying horizontally to the RIGHT with long flowing fire tails curling to the left, torn and dynamic.
Middle: a burst of volcanic orange fire igniting UPWARDS, low broad base with curled flame tongues spreading and thin bright wisps rising on both sides, sparks. Open at the top.
Right: icy frost impact, splashes of misty light blue shattered ice crystals, irregular finely detailed shards, low and outward moving, icy sparkles.
MIDDLE ROW
Left: bright icy blue and violet natural forked lightning bolt striking DOWN vertically in the middle, root branches, a scattering of sparks at bottom.
Middle: silvery sky blue piercing wind streak aimed horizontally to RIGHT, sharp white tip, wispy tapered tails to left.
Right: brilliant jade green painterly sweeping crescent ribbon in shape of a large ) facing right, tapered tips, wind streaks, jade leaf flecks. 
BOTTOM ROW
Left: a spray of small luminous warm golden cherry blossom petals sweeping upwards, sparkling gold dust.
Middle: a delicate curved flourish of soft white and aqua feathers, a SINGLE angelic wing unfolding from bottom left towards upper RIGHT, not a pair.
Right: impact shockwave exploding outwards at ground level, ornamental gold rock shards and a billowing trail of tawny dust on both sides, low and horizontal.
Keep each fully visible within its own cell on transparent background.
```

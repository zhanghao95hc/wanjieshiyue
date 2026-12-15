# 万界誓约 0.13 · 学宫美术与界面

八芒星取自学宫的方位意象。星盘出现在澜的标题字标、回廊旗帜、导航和战场方位环上。标题与剧情都以手绘场景为主，靛蓝标记当前选择和人物姓名，浅色纸面承载长文、名册和预测，金线标出可操作区的边缘。战场保留移动、攻击、援护和威胁四种独立色标。

## 原画和导出

图像使用内置 image_gen 生成，参考本项目的澜、诸葛亮、赵云旧立绘。[生成记录](prompts.json)列出首批图像的输入、透明通道和完整提示词。作战桌与机关图集另有[战场原画记录](field-art.md)。

| 原画 | 用途 |
| --- | --- |
| [concept.png](concept.png) | 风格和构图参考，仅保存在美术源目录。实际按钮由 React 渲染 |
| [cover.png](cover.png) | 无文字的标题场景。桌面菜单位于回廊阴影处，窄屏上移澜的面部，菜单置于下方 |
| [logotype.png](logotype.png) | 透明中文书法字标，网站标题通过图片替代文字供读屏访问 |
| [cloister.png](cloister.png) | 第一场剧情的学宫回廊。人物使用独立立绘 |
| [chart.png](chart.png) | 平面战场的作战桌与战报衬底 |
| [field-pieces.png](field-pieces.png) | 调度图例、机关标记和章节战报共用的透明九宫格 |
| [duel-ground.png](duel-ground.png) | 平面近景的石台、港口、盐湾与雪地，详见[交战原画记录](duel-art.md) |
| [technique-ink.png](technique-ink.png) | 两种视角共用的透明九格特效纹理，随出招进度与投影大小定位 |
| [paper.png](paper.png) | 对话、编队、预测、通用弹窗及空间战场边缘的纸纹 |
| [澜](lan.png)、[诸葛亮](liang.png)、[赵云](zhao.png) | 独立透明半身像，用于对话及档案近景。补齐披风、发冠、高马尾和双肩。保留原来的小头像及战斗图集 |

在项目根目录运行 `node scripts/export-folio.mjs` 将十一张生产原画导出为 WebP。也可用 `node scripts/export-folio.mjs cover logotype` 单独更新标题资源。需另备 Playwright 和 Edge，环境变量 `PLAYWRIGHT_PATH` 可以指向外部模块目录。SVG 纹章、花角和菜单指针直接在 [public/assets/folio](../../public/assets/folio/) 维护。游戏运行只需要这一目录中的成品。

## 界面维护

- [标题和姓名设置](../../src/components/TitleScreen.tsx)使用[标题样式](../../src/cover.css)及[通用弹窗样式](../../src/folio.css)。新旅程只在确认后创建，已有存档会显示替换提示。方向键和鼠标共用同一菜单选中项，弹窗期间暂停菜单快捷键。
- [剧情](../../src/components/Story.tsx)通过[对话布局](../../src/dialogue.css)让立绘与对白分行排布。上一句只移动回看位置，写入存档的仍是已读进度。选择分支时回到最后一句才显示选项。
- [学宫、议事厅和营地](../../src/campus-folio.css)共用章旗、日程与立绘布局。[编队和名册](../../src/components/roster-folio.css)区分当前出战位置和候选角色。
- [战场](../../src/battle-heraldry.css)在两种视角中共用操作菜单和预测样式。血条按现有战斗预测结果绘制，数值和文字始终可读。空间战场的地图边缘由 [BattleScene](../../src/scene/BattleScene.ts) 随镜头绘制，在切入交战时淡出。

更新后运行 `npm run build` 和 `npm test`。Windows 包的交互检查见 [README](../../README.md#测试构建与打包)。小屏检查时同时覆盖新存档和已有存档，测试长姓名、大字号、左右横屏和简化演出。

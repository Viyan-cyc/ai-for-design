# 数据契约：cad-to-3d → generate-3d-scene

## 概述

`cad-to-3d` skill 的产出是一份 `building.json`（schema 见 `schema/building.schema.json`）。
`generate-3d-scene` 可以直接消费这份 JSON，无需任何转换。

## 核心对接点：墙体

`building.json` 的 `floors[F].walls[]` 与 `Wall` 组件的 `WallData` 一一对应：

```json
{
  "path": [[0,0,0],[6,0,0],[6,0,5],[0,0,5]],   // 墙体中心线，XZ 平面 [x,y,z]（y 忽略）
  "width": 0.24,                                  // 墙厚（m）
  "height": 2.8,                                  // 墙高（m）
  "close": true,                                  // 首尾闭合 = 环形墙
  "radius": 1,                                    // 拐角圆角半径（可选）
  "hole": [                                       // 墙洞（窗/门），CSG 实体布尔减
    {
      "segment": 0,                               // 归属哪段墙（path[i]→path[i+1]）
      "path": [[2,0],[4,0],[4,2.1],[2,2.1]],      // 洞口轮廓，段局部 2D：[沿墙距离, 高度]
      "radius": 0                                  // 洞口拐角圆角（可选）
    }
  ]
}
```

### generate-3d-scene 调用（用本 skill 已有的 @a3d/a3d-components/core Wall）

`generate-3d-scene` 已内置 `@a3d/a3d-components/core` 的 `Wall` 组件（见
`generate-3d-scene/references/component-docs/Wall.md`），数据格式完全一致，直接消费：

```js
import { Wall } from '@a3d/a3d-components/core';

const resp = await fetch('building.json');
const building = await resp.json();

for (const [f, F] of Object.entries(building.floors)) {
  const wall = new Wall({ walls: F.walls });
  wall.position.y = building.levels[f].floor || 0;
  scene.add(wall);
}
```

`Wall` 继承 `THREE.Group`，可直接加入场景。内部用 `three-bvh-csg` 做 CSG 布尔减运算挖洞，
几何体水密、UV 沿墙长/墙高平铺。

**注意：** `generate-3d-scene` 用它自己的 `@a3d/a3d-components/core` Wall（正式版，有维护）；
本 skill 的 `templates/js/wall.js` 是同一份 Wall.ts 的 JS 移植，仅用于**独立预览**
（`templates/index.html` 离线打开时）。两条路径产出完全一致，数据格式通用。

## 数据模型选择：中心线 vs 闭合足迹

| 模型 | 范式 | 优点 | 缺点 |
|---|---|---|---|
| **中心线 + 厚度 + 洞口**（本 skill） | `path[] + width + hole[]` | 直接喂 Wall 组件；CSG 挖洞干净；圆角自然 | 需从平行线配对得中心线 |
| 闭合足迹多边形（cad-to-3d 原版） | `walls: [[[x,z],...]]` | 提取简单（栅格闭运算） | 洞口靠额外补框，非实体布尔 |

本 skill 选中心线模型，因为：
1. CAD 墙线天然就是平行线对，配对后得到中心线 + 厚度是最自然的提取方式；
2. Wall 组件的 CSG 挖洞质量远高于足迹多边形留缝方式；
3. 门弧、窗洞的段局部坐标 `[沿墙距离, 高度]` 更直观。

## 调用模式

### 模式 A：独立产出白模网页

```
用户给 DXF → cad-to-3d skill 全流程 → 产出 templates/index.html + data/building.json
```

### 模式 B：被 generate-3d-scene 调用

```
generate-3d-scene 调用 cad-to-3d：
  1. cad-to-3d 跑提取脚本 → building.json
  2. generate-3d-scene 读 building.json
  3. generate-3d-scene 用 Wall 组件建墙，或把 building.json 作为场景的一部分
```

### 模式 C：generate-3d-scene 自己有渲染管线

如果 generate-3d-scene 已有自己的 Three.js 场景和墙体渲染方式，可以只消费 `building.json` 的数据结构，
不引入 Wall 组件。`floors[F].walls[]` 的 `path/width/hole` 是通用建筑数据，任何渲染器都能消费。

## 文件清单

| 文件 | 用途 |
|---|---|
| `SKILL.md` | skill 入口，执行流程 |
| `schema/building.schema.json` | JSON Schema，可用于自动校验 |
| `scripts/extract_dxf.mjs` | DXF → 提取 JSON（线段/弧/圆/文字/图块） |
| `scripts/build_data.mjs` | 提取 JSON + cal.json → building.json（配对平行线得中心线墙） |
| `scripts/doors_from_cad.mjs` | CAD 门弧 → doors[]（铰链、开向） |
| `scripts/validate.mjs` | JSON 自洽校验（schema + 几何合理性） |
| `scripts/cad_check.mjs` | 与 CAD 一致性校验（墙线覆盖、洞口范围） |
| `scripts/plot_layers.mjs` | 图层对照 SVG |
| `scripts/serve.mjs` | 本地预览服务器 |
| `templates/index.html` | 白模交互页（Three.js + Wall 组件） |
| `templates/js/wall.js` | Wall 组件（中心线 + CSG 挖洞） |
| `templates/js/filletUtils.js` | Wall 的几何依赖（圆角/偏移） |
| `templates/js/app.js` | 场景构建 + 交互（日夜/爆炸/顶视） |
| `templates/css/model.css` | 极简 UI 样式 |

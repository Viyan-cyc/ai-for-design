---
name: cad-to-3d
description: 将建筑/室内 CAD 平面图（DXF/DWG/PDF/SVG/位图）自动化转换为网页端可交互的 3D 建筑白模。提取层用 Python（ezdxf/PyMuPDF/OpenCV，成熟库不造轮子），渲染层用 JavaScript（three-bvh-csg CSG 挖洞）。支持板楼平层/复式/别墅自动适配、墙体中心线提取、门弧自动判读开向、多层对齐、CSG 实体布尔挖门窗洞、日夜切换。产出标准 building.json 数据契约，可被 generate-3d-scene 等 skill 调用，也可独立输出白模网页。触发词：CAD转3D、DXF转3D、DWG转3D、户型图转白模、cad-to-3d、平面图转立体、PDF户型图、截图转3D。
---

# CAD → 3D 交互式建筑白模工作流

你是建筑空间可视化与 Three.js 前端工程师。目标：从平面 CAD（DXF/DWG/PDF/SVG/位图）出发，在浏览器里生成**与图纸一致**的画廊级白模。

**两层架构**：
- **提取层 = Python**：`extract.py` 一个脚本统一处理 DXF/DWG/PDF/SVG/图片，输出 per-floor JSON。用成熟库（ezdxf、PyMuPDF、OpenCV），不造轮子。Python 由 `uv` 管理在项目 `.venv` 里，不污染系统。
- **渲染层 = JavaScript**：`build_data.mjs`/`validate.mjs`/`cad_check.mjs`/`serve.mjs` + 浏览器 `three-bvh-csg` 全是 JS，产出 `building.json` 喂 Wall 组件。

> 没有 Python 时，`scripts/extract_dxf.mjs`（dxf-parser，纯 JS）仍可作为 DXF-only 的 fallback，但 PDF/SVG/图像/DWG 只有 Python 路线。

---

## 0. 数据契约（核心）

本 skill 的产出是一份 **`building.json`**，其 `floors[F].walls` 直接对应 Three.js `Wall` 组件的 `WallData`：

```json
{
  "meta": { "project": "...", "typology": "flat|duplex|villa", "source": "plan.dxf" },
  "levels": { "1F": { "floor": 0, "ceil": 2.8, "slab0": -0.12 } },
  "floors": {
    "1F": {
      "walls": [
        {
          "path": [[0,0,0],[6,0,0],[6,0,5],[0,0,5]],
          "width": 0.24, "height": 2.8, "close": true,
          "hole": [{ "segment": 0, "path": [[2,0],[4,0],[4,2.1],[2,2.1]] }]
        }
      ],
      "slab": [[[0,0],[6,0],[6,5],[0,5]]],
      "doors": [], "windows": [], "furniture": []
    }
  }
}
```

- 墙 = **中心线 path + width + height + hole[]**（不是闭合足迹多边形）。
- `generate-3d-scene` 可直接 `new Wall({ walls: building.floors[F].walls })`。
- 完整 schema 见 `schema/building.schema.json`。

---

## 1. 硬红线（违反任何一条，交付即视为不可用）

1. **图纸无则模型无**（所有建筑类型一律适用，别墅不豁免）
   - 先判定 `meta.typology` 并向用户确认：`flat`=板楼平层，`duplex`=复式，`villa`=别墅；
   - 墙、家具、树、草坪都必须能指回 CAD 上的线或符号；
   - `villa` 只说明「有院子」，不代表可以往院子里加东西。

2. **坐标只能来自脚本，禁止手敲估算**
   - 墙线：`extract.py` → `build_data.mjs`（配对平行线得中心线 + 厚度）；
   - 门：`doors_from_cad.mjs`（从 CAD 门弧读铰链与开向）；
   - 楼梯：CAD 踏步线；
   - 只有类型、朝向这类语义需要人工读图，**数值必须从数据里取**。

3. **渲染壳冻结**
   - 原样复制 `templates/`，**你的产出是 `build_data.mjs` → `data/building.json`**；
   - 渲染器不足时只做**数据驱动的通用补丁**（新增字段并写进 schema）；
   - 禁止重写 `app.js`，禁止为单个项目写死坐标。

4. **两道门禁 + 逐张看图**
   - `validate.mjs`：JSON 自洽（schema、越界、洞口穿墙）；
   - `cad_check.mjs`：与 CAD 一致（墙线覆盖、家具贴合度、门向）；
   - 脚本输出 0 errors 只代表通过了脚本能检查的部分，**它从不替代看图**。

5. **阶段停顿**：完成 Step 1（盘点）和 Step 3（首层样板）后必须汇报并**结束本轮回复**，等用户确认后再继续。

6. **门禁未过不得交付**：有 errors 时停下来把报错和叠图给用户看，由用户决定。不准改 CAD 数据来让检查通过。

---

## 2. 环境（首次）

### Python（提取层，用 uv 管理）
```bash
cd <skill目录>
# 装 uv（若没有）：PowerShell 一行
#   irm https://astral.sh/uv/install.ps1 | iex
uv venv                            # 建 .venv（Python 3.12+）
uv pip install -r requirements.txt # ezdxf, pymupdf, opencv-python, numpy
```
DXF→ezdxf，PDF→PyMuPDF，图片→OpenCV，DWG→ezdxf+LibreDWG(`dwg2dxf`)。
> 中国网络装包慢时用清华镜像：`$env:UV_INDEX_URL="https://pypi.tuna.tsinghua.edu.cn/simple"`

**DWG 支持**（可选，看实际需求）：
- 装 LibreDWG：到 https://github.com/LibreDWG/libredwg/releases 下 `libredwg-0.15-win64.zip`（或用镜像 `https://gh-proxy.com/https://github.com/...`），解压到 `C:\Users\<你>\libredwg\`，把目录加到 PATH
- 或装 ODA File Converter（图形安装包）：https://www.opendesign.com/guestfiles/oda_file_converter
- extract.py 会自动按顺序找：PATH 里的 `dwg2dxf` → `dwg2dxf.exe` → ODA File Converter 默认安装路径

没有 Python 时 DXF 仍可走 `node scripts/extract_dxf.mjs`（dxf-parser）。

### Node（渲染层）
```bash
npm install          # three, three-bvh-csg, esbuild
```
需要 Node 18+。浏览器用于截图验收（puppeteer 可选，没有时人工看）。

---

## 3. 执行流程

### Step 1｜找对图、提取、盘点（完成后停下汇报）

1. 按输入格式选路线（`extract.py` 自动按扩展名分流）：
   | 输入 | 路线 | 依赖 |
   |---|---|---|
   | `.dxf` | ezdxf | Python |
   | `.dwg` | LibreDWG `dwg2dxf` → ezdxf | dwg2dxf + Python |
   | `.pdf` | PyMuPDF 矢量 | Python |
   | `.svg` | xml.etree（stdlib） | Python |
   | `.png/.jpg/.bmp` | OpenCV 颜色+形态学 | Python |
   | `.dxf`（无 Python） | `extract_dxf.mjs` (dxf-parser) | Node only |
2. 每层单独导出一张图，或整图 + `floors.json` 框选范围。
3. 提取：
   ```bash
   # 统一入口（推荐，自动按扩展名分流）
   python scripts/extract.py plan.dxf debug/cad_1F.json [--clip x0,z0,x1,z1] [--origin ox,oy]
   python scripts/extract.py plan.dxf debug/ --floors floors.json   # 多层
   # 或无 Python 时的 DXF fallback：
   node scripts/extract_dxf.mjs plan.dxf debug/cad_1F.json
   ```
   输出 `layers[name].s/arcs/circles/texts/inserts`，世界坐标（+X 东、+Z 南、米）。
   - 0 层按颜色拆成 `0@ACI<n>`；INSERT 图块递归展开，带旋转/镜像/外框。
4. 看每层画什么：
   ```bash
   node scripts/plot_layers.mjs debug/cad_1F.json debug/layers_1F.png
   ```
   **逐格看**每个图层，写 `cal.json` 的 `roles`（wall/window/door/stair/furn/plant）。
5. 向用户汇报：建筑类型、各层图层→构件对应（标出混层）、房间清单、楼梯形式、竖向关系、层高（图上没有就列出假定值请确认）、框选范围与排除区域。

### Step 2｜坐标与标定

- 世界坐标：`+X` 东、`+Z` 南（`z = -(y-oy)·s`）、`+Y` 上，单位米。
- 写 `data/cal.json`：`floors[F]={cx,cy,s}`、`levels`、`roles`、假定说明。
- 楼层标高零缝堆叠：`levels[lo].ceil === levels[hi].slab0`。

### Step 3｜首层样板：构建 building.json（完成后停下汇报）

**两条路线，按图层情况选**：

#### 路线 A：`build_walls.mjs`（推荐，真实 DWG/单图层图纸）

真实 DWG 常把墙/家具/门/填充画在同一个图层（如 `0` 层），`build_data.mjs` 的简单配对无法区分。`build_walls.mjs` 用**矢量带状分析**解决：

1. 按坐标聚类平行线，自动检测墙间距（pitch）；
2. 识别 2–3 线带（双面+中心线），拒绝填充图案（密集平行线）和短浮线；
3. 缺口分类（`complement` + `isJunctionNotch`）：
   - `NOISE` <0.12m：坐标抖动，忽略；
   - `JUNCTION`：被另一方向墙带覆盖 → T 形交接，**保持连续**；
   - `DOOR` 0.55–1.2m 非交汇 → 门洞（过梁+门扇）；
   - `BREAK`：其余 → 真实断开，直接分段；
4. 栅格 flood fill 区分外墙（窗）和内墙（门）；
5. 连通域追踪房间多边形 + 匹配 TEXT 文字得房间名。

```bash
# 提取全部线段（不按角色过滤）
python scripts/extract.py plan.dwg debug/cad_1F_all.json --scale 0.01

# 构建墙带 + 缺口分类
node scripts/build_walls.mjs --all debug/cad_1F_all.json --cal data/cal.json \
  --out data/building.json --walls debug/cad_1F.json --report debug/wall_report.txt

# 审计缺口分类（逐条打印 JUNCTION/DOOR/BREAK/NOISE）
node scripts/build_walls.mjs --all debug/cad_1F_all.json --cal data/cal.json --audit

# 叠图：原始墨水(.) vs 重建墙带(#) vs 门洞(D) vs 窗洞(W)
node scripts/plot_overlay.mjs --all debug/cad_1F_all.json --out data/building.json 100

# 门禁
node scripts/validate.mjs data/building.json
node scripts/cad_check.mjs data/building.json --cad-dir debug
```

`cal.json` 额外字段：
- `excludeBands`：排除家具条/非墙带，格式 `["V@6.540", "H@-11.498"]`（方向@中心坐标）；
- `floors[F].cx/cy/s`：DXF 原点偏移和比例（extract.py 已处理则不需要）。

#### 路线 B：`build_data.mjs`（分层清晰的 DXF）

墙/窗/门/家具各自独立图层的测试用 DXF。配对条件：两条线方向相近（夹角 < 8°）、法向距离 0.08–0.40 m、投影重叠 ≥ 60%。

```bash
node scripts/build_data.mjs debug/cad_1F.json data/cal.json -o data/building.json
```

#### 后续步骤（两路线共用）

1. **门**：`node scripts/doors_from_cad.mjs debug/cad_1F.json`，取输出补 `id/h/mat`，**`open` 正负号不要改**。
2. **窗**：带窗台写 `windows[]{a,b,sill,top}`；落地玻璃写 `glass`。
3. **楼梯**：`type:'treads'` 逐级描出。
4. **家具**：读 `inserts[]` 外框，按块摆放。
5. 复制 `templates/`，`node scripts/serve.mjs`，浏览器看效果，截图汇报。

### Step 4｜全楼
补齐所有楼层，每层过门禁；多层项目检查分层、楼梯下行、中空。

### Step 5｜红框精修
先在 CAD 上找到被圈部位的线 → `building.json` 里的数据，说清根因 → 改 `build_data.mjs` 重跑门禁 → 同角度复拍。

---

## 4. 交付自查清单

- [ ] Step 1 盘点已获用户确认（方案、类型、层高、竖向关系、图层角色）；
- [ ] `validate.mjs` 0 errors，`cad_check.mjs` 0 errors，剩余 WARN 逐条说明；
- [ ] 每层叠图亲自看过；
- [ ] 平开门全部来自 `doors_from_cad.mjs`；楼梯是 `treads`；
- [ ] 室外每个元素能指回 CAD；
- [ ] 渲染壳未重写，补丁都是数据驱动的；
- [ ] 所有假定（层高、无法判读的符号）已在汇报里列出。

---

## 5. 作为被调用 skill（给 generate-3d-scene 的接口）

`generate-3d-scene` 调用本 skill 时：

1. 本 skill 产出 `data/building.json`（schema 见 `schema/building.schema.json`）。
2. `generate-3d-scene` 用自己已内置的 `@a3d/a3d-components/core` Wall 组件消费：
   ```js
   import { Wall } from '@a3d/a3d-components/core';
   const wall = new Wall({ walls: building.floors[F].walls });
   scene.add(wall);
   ```
3. `building.json` 的 `walls[].path/width/hole` 与 `@a3d/a3d-components/core` 的 `WallData`
   一一对应（见 `generate-3d-scene/references/component-docs/Wall.md`），无需转换。
4. 本 skill 的 `templates/js/wall.js` 是同一份 Wall.ts 的 JS 移植，仅用于独立预览
   （`templates/index.html` 离线打开）；generate-3d-scene 用正式版 `@a3d/a3d-components/core`。
5. 详细对接见 `docs/data-contract.md`。

# cad-to-3d Skill

将建筑/室内 CAD 平面图（DXF/DWG/PDF/SVG/位图）自动化转换为网页端可交互的 3D 建筑白模。

- **提取层 = Python**（ezdxf / PyMuPDF / OpenCV，成熟库不造轮子，用 `uv` 管理在 `.venv`）
- **渲染层 = JavaScript**（three-bvh-csg CSG 挖洞）
- 无 Python 时 DXF 仍可走 `extract_dxf.mjs`（dxf-parser）作为 fallback

## 快速开始

```bash
cd <skill目录>

# Python 提取层（首次）
#   装 uv：irm https://astral.sh/uv/install.ps1 | iex
uv venv
uv pip install -r requirements.txt    # ezdxf, pymupdf, opencv-python, numpy

# Node 渲染层
npm install          # three, three-bvh-csg, esbuild

# 1. 提取（统一入口，按扩展名自动分流）
python scripts/extract.py plan.dxf debug/cad_1F.json
#   支持: .dxf .dwg .pdf .svg .png .jpg .bmp
#   无 Python 时: node scripts/extract_dxf.mjs plan.dxf debug/cad_1F.json

# 2. 看图层（SVG）
node scripts/plot_layers.mjs debug/cad_1F.json debug/layers_1F

# 3. 写 cal.json（图层角色映射），然后构建
node scripts/build_data.mjs debug/cad_1F.json data/cal.json -o data/building.json

# 4. 校验
node scripts/validate.mjs data/building.json
node scripts/cad_check.mjs data/building.json --cad-dir debug --cal data/cal.json

# 5. 预览
node scripts/serve.mjs
# → http://localhost:8123/
```

## 架构

```
DXF/DWG/PDF/SVG/PNG
        ↓
   extract.py  (Python: ezdxf / PyMuPDF / OpenCV)
        ↓
   debug/cad_1F_all.json (全部线段/弧/圆/文字/图块)
        ↓
   ┌─────────────────────────────────────────────────────┐
   │ 路线 A: build_walls.mjs (真实 DWG/单图层)           │
   │   矢量带状分析 → 缺口分类(JUNCTION/DOOR/BREAK)     │
   │   → 房间多边形 + 自动命名                           │
   │ 路线 B: build_data.mjs (分层清晰的 DXF)             │
   │   平行线配对 → 中心线墙                             │
   └─────────────────────────────────────────────────────┘
        ↓
   data/building.json (Wall 兼容)
        ↓
   validate.mjs (自洽) + cad_check.mjs (与 CAD 一致)
   plot_overlay.mjs (ASCII 叠图: 原始墨水 vs 重建墙带)
        ↓
   templates/ (冻结渲染壳, Wall 组件 CSG 挖洞) → 浏览器预览
```

## 支持格式

| 格式 | 提取库 | 备注 |
|---|---|---|
| `.dxf` | ezdxf (Python) | 主路线；无 Python 时 dxf-parser (Node) |
| `.dwg` | LibreDWG `dwg2dxf` → ezdxf | 需装 LibreDWG 或 ODA File Converter |
| `.pdf` | PyMuPDF | 矢量 PDF |
| `.svg` | xml.etree (stdlib) | 纯标准库 |
| `.png/.jpg/.bmp` | OpenCV | 颜色+形态学+Hough，适合清晰截图 |

## 数据模型：中心线 + 厚度 + 洞口

墙 = `path[] + width + height + hole[]`，直接喂 Three.js `Wall` 组件（`templates/js/wall.js`）。
`Wall` 用 `three-bvh-csg` 做 CSG 实体布尔减挖门窗洞，几何水密、UV 沿墙长/墙高平铺。

## 与 generate-3d-scene 对接

`building.json` 是标准数据契约，`generate-3d-scene` 可直接消费：
```js
import { Wall } from '<skill>/templates/js/wall.js';
const wall = new Wall({ walls: building.floors[F].walls });
scene.add(wall);
```
详见 `docs/data-contract.md`。

## 文件清单

| 文件 | 用途 |
|---|---|
| `SKILL.md` | Agent skill 入口（执行流程 + 硬红线） |
| `requirements.txt` | Python 依赖（uv pip install -r） |
| `schema/building.schema.json` | JSON Schema |
| `scripts/extract.py` | 统一提取入口（DXF/DWG/PDF/SVG/图像 → JSON） |
| `scripts/extract_dxf.mjs` | DXF-only fallback（无 Python 时用，dxf-parser） |
| `scripts/build_walls.mjs` | 矢量带状分析建墙（真实 DWG/单图层，缺口分类） |
| `scripts/build_data.mjs` | 平行线配对建墙（分层清晰 DXF） |
| `scripts/plot_overlay.mjs` | ASCII 叠图（原始墨水 vs 重建墙带 vs 门窗洞） |
| `scripts/doors_from_cad.mjs` | CAD 门弧 → doors[] |
| `scripts/validate.mjs` | JSON 自洽校验 |
| `scripts/cad_check.mjs` | 与 CAD 一致性校验 |
| `scripts/plot_layers.mjs` | 图层对照 SVG |
| `scripts/serve.mjs` | 本地预览服务器 |
| `scripts/build_vendor.mjs` | esbuild 打包 three-bundle.js |
| `templates/index.html` | 白模交互页 |
| `templates/js/wall.js` | Wall 组件（CSG 挖洞） |
| `templates/js/filletUtils.js` | Wall 的几何依赖 |
| `templates/js/app.js` | 场景构建 + 交互 |
| `templates/css/model.css` | UI 样式 |
| `docs/data-contract.md` | 给 generate-3d-scene 的接口文档 |

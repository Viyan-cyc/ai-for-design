# CAD / 户型图输入路由（DXF/DWG/PDF/SVG/位图）

用户给的是建筑/室内平面图（DXF、DWG、PDF、SVG、或位图截图），不是 GLB 模型包。目标：提取建筑数据，用 Wall 组件建墙体场景。

此路由调用同级 `cad-to-3d` skill 的脚本，不走 designer-assets 的模型包流程。cad-to-3d 的提取层用 Python（ezdxf/PyMuPDF/OpenCV，由 `uv` 管理 venv），渲染层用 JS。

## 判定条件

满足任一即走此路由：
- 文件扩展名 `.dxf` / `.dwg` / `.pdf` / `.svg` / `.png` / `.jpg` / `.bmp`
- 用户提到"CAD 图纸 / 户型图 / 平面图 / 建筑图"且附带图纸文件
- 用户说"把这张 CAD / DXF / 户型图 / PDF 图纸 / 截图转成 3D 场景"

不满足时走默认新建场景路径。

## 执行步骤

### 1. 定位 cad-to-3d skill 目录

`cad-to-3d` 与本 skill 同级（`skills/cad-to-3d/`）。从本 skill 的 `SKILL.md` 路径推导：
```
CAD_SKILL = <本skill目录>/../cad-to-3d
```

### 2. 准备 Python 环境（首次）

```bash
cd "<CAD_SKILL>"
# 装 uv（若没有）：PowerShell 一行 irm https://astral.sh/uv/install.ps1 | iex
uv venv
uv pip install -r requirements.txt    # ezdxf, pymupdf, opencv-python, numpy
```
无 Python 时 DXF 仍可走 `node scripts/extract_dxf.mjs`（dxf-parser）。

### 3. 提取图纸 → building.json

统一入口 `extract.py` 按扩展名自动分流：

```bash
# 单层（DXF/DWG/PDF/SVG/图像 均同此命令）
python "<CAD_SKILL>/scripts/extract.py" "<用户图纸>" <工作目录>/debug/cad_1F.json [--clip x0,z0,x1,z1] [--origin ox,oy] [--scale 0.001]

# 图像模式可选 --wall-color #hex 指定墙色
python "<CAD_SKILL>/scripts/extract.py" plan.png <工作目录>/debug/cad_1F.json --wall-color #000000

# 多层（一页并排几层）
python "<CAD_SKILL>/scripts/extract.py" "<用户图纸>" <工作目录>/debug/ --floors <工作目录>/floors.json

# 无 Python 时 DXF fallback：
node "<CAD_SKILL>/scripts/extract_dxf.mjs" plan.dxf <工作目录>/debug/cad_1F.json
```

看图层、写 `cal.json`（图层角色映射：wall/window/door/stair/furn），再构建：
```bash
node "<CAD_SKILL>/scripts/plot_layers.mjs" <工作目录>/debug/cad_1F.json <工作目录>/debug/layers_1F
node "<CAD_SKILL>/scripts/build_data.mjs" <工作目录>/debug/cad_1F.json <工作目录>/cal.json -o <工作目录>/data/building.json
node "<CAD_SKILL>/scripts/validate.mjs" <工作目录>/data/building.json
node "<CAD_SKILL>/scripts/cad_check.mjs" <工作目录>/data/building.json --cad-dir <工作目录>/debug --cal <工作目录>/cal.json
```

门弧：
```bash
node "<CAD_SKILL>/scripts/doors_from_cad.mjs" <工作目录>/debug/cad_1F.json --cal <工作目录>/cal.json
```

详见 `cad-to-3d/SKILL.md` 的完整流程。cad-to-3d 的硬红线（图纸无则模型无、坐标只能来自脚本、渲染壳冻结、两道门禁、阶段停顿）在此路由中同样适用。

### 4. 用 Wall 组件建场景

`building.json` 的 `floors[F].walls[]` 与 `@a3d/a3d-components/core` 的 `WallData` 格式完全一致（见 `component-docs/Wall.md`）。在工程的 scene-data 或 handler 中直接消费：

```ts
import { Wall } from '@a3d/a3d-components/core';
import building from '../data/building.json';

// 在 handler 的 create 中
const wall = new Wall({ walls: floor.walls });
wall.position.y = level.floor || 0;
return wall;
```

或作为 scene-data 分组，每个楼层一组墙：
```json
{
  "walls": [
    { "type": "wall", "id": "wall_1F",
      "params": { "walls": "<从 building.json floors.1F.walls 引用>" } }
  ]
}
```

### 5. 走默认生成路径

提取 + 校验通过后，回到本 skill 的默认生成路径（init → 写 handler/scene-data → build-offline）。
Wall 组件作为墙体 handler 注册；家具、门窗、楼梯按 building.json 的其他字段按需建模。

## 各格式说明

| 格式 | 提取方式 | 注意 |
|---|---|---|
| `.dxf` | ezdxf | 主路线；DXF 2000+ 均可 |
| `.dwg` | LibreDWG `dwg2dxf` → ezdxf | 需用户装 LibreDWG 或 ODA File Converter |
| `.pdf` | PyMuPDF 矢量 | 必须是矢量 PDF（不是扫描件） |
| `.svg` | xml.etree（stdlib） | 零额外依赖 |
| `.png/.jpg/.bmp` | OpenCV 颜色+形态学+Hough | 清晰截图效果好；扫描手绘需用 Python 完整管线 |

## 边界

- **cad-to-3d 只负责"图纸 → building.json"**，不生成 Three.js 场景工程。
- **generate-3d-scene 负责"building.json → 完整可编辑场景工程"**，用 Wall 组件建墙。
- building.json 是两者之间的数据契约，schema 见 `cad-to-3d/schema/building.schema.json`。
- cad-to-3d 的 `templates/js/wall.js`（Wall.ts 的 JS 移植）仅用于它的独立预览；本 skill 用正式版 `@a3d/a3d-components/core` Wall。
- 用户只跟 generate-3d-scene 对话，不需要知道 cad-to-3d 的存在。

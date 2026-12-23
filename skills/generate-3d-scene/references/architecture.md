# 建筑输入及样式

用户明确要求按尺寸重建建筑或使用建筑白模时，先核对单位、层高、墙线、开口和上下层关系。自由文字由当前 Skill 整理成 BuildingDocument v1，保留原始尺寸与推断清单。缺尺度或门窗定位会影响通行时先询问。DXF 输入先按 [DXF 本地导入](cad-dxf.md) 核对图纸并独立生成。只有报告为 ready 且工程构建成功后才可交付。DWG、图片和 PDF 不走该入口。PNG/JPEG 户型图单独按 [户型图片建模](floorplan.md) 执行。

1. 独立建筑用 `node scripts/init.mjs <输出目录> --name <项目名> --profile empty --with-components --deps external --defer-build`。已有空模板可先运行 `node scripts/enable-components.mjs <工程的source目录>`。建筑脚本从工程外依赖环境加载随附的 `@a3d/a3d-components/architecture`，无需在交付目录安装依赖。遇到 COMPONENT_VERSION_MISMATCH 时保留旧工程，在新目录重新生成并核对差异，勿按同名版本覆盖。
2. JSON 顶层提供 schemaVersion、id、unit、levels、elements。示例见仓库 benchmarks/cad-architecture-p2/visual/fixtures/duplex.json。Y 向上，构件相对于楼层，标高只加一次。门窗指定 wallId、segment、offset、sill、width、height。灯位用 lighting 数组，包含 levelId、楼层局部 position 和 power。
3. 在 Skill 目录运行 `node scripts/enable-architecture.mjs <工程的source目录> <建筑.json> [light|dark]`。也支持受限文本文件，例如「单层地板长6米，深4.6米，层高3米，北墙厚0.2米，门中心距左端2米，门宽0.9米，高2.1米，放两把椅子。」文本模式将缺省值写入 scripts/architecture-assumptions.json。其他表达先归纳为 JSON。输入失败先处理诊断，不覆盖原工程。
4. 按[白模预设](../styles/architectural-white/guide.md)检查取景和日夜，运行 `node scripts/build-offline.mjs <工程的source目录>`。浅色 light 对应日间（默认），深色 dark 对应夜间。复核门窗、楼板、灯具和楼层归属。使用原工程编辑器，编辑后以场景文件为准。
5. 普通工程和禁用组件时不注入此扩展。地图宿主已有建筑注册时只使用 adapter.mjs 的 toArchitectureNodes 组合局部节点，沿用宿主镜头与灯光。独立工程脚本拒绝覆盖已有地图。

6. 通过通用场景树和属性栏选取物件。独立家具和整栋建筑支持水平平移及绕 Y 轴旋转，固定结构和地图锚点不可移动。可编辑实体支持材质槽，容器请选择子件。编辑器主题不切换场景。旧专属面板工程请另建目录生成，勿直接覆盖。
7. 使用通用导出和导入保留完整快照。开发模式保存写入源文件，离线保存产生待核对的变更，须确认来源及原值后回写重建。

### CAD 自动草案与复核

先核实图框、楼层、单位和基准点。图层名只提示类别，检查混层、门弧与墙洞、家具轮廓、踏步线、上下层井道和外墙。在 review/geometry.html 逐层叠图，框选问题区域记录 XZ 米坐标，按图元编号回查原图。校正后重新生成并复查同一范围。未确认的方案、标高和洞口保留待核记录。

- scripts/inspect-vector.mjs 输入文件 --out 新目录。PNG/JPEG 另加 --mpp 每像素米数，依赖生成机 python 和 Pillow（测试 12.3.0），仅提取白底深色正交墙带。PDF 加 --page 1 --scale 100（按实际页和比例调整），确认墙线后可指定 --wall-layer PDF_W500。DWG 加 --oda 已获授权的本地转换器绝对路径。
- 复核 source.json 及预览后用 node scripts/import-dxf.mjs 新目录/vectors.dxf --auto --out 另一新目录。退出码 2 表示待核草案。浏览器端不运行 Python。
- 仅明确命名的闭合矩形支持家具、COURTYARD、LIGHTWELL、LIFT、STAIRWELL。A-DOOR-DOUBLE、A-DOOR-SLIDING、A-DOOR-POCKET 使用沿门洞的单线，检查滑动方向及净空。V 控制具备停靠层证据的轿厢。trace.json 的 unresolvedSymbols 记录不匹配符号。多套图或上下关系不清时不得把候选排序当成实测楼层。

### 对标执行与质量检查

生成前查看项目 cad-parity.md，遇到错位先对照参考项目的图框、坐标锚点、图层判读和门窗几何证据。使用现有通用编辑器与预设。不得复制参考项目代码或素材。建筑类型有明确依据时加 --typology flat、--typology duplex 或 --typology villa，未指定时保留未知。平层不可将多张方案自动堆叠。

自动路径复核 review/quality.json 的 errors、warnings、levels[].coverage。按长度每段最多 20 cm 取一个中点，容差为墙半厚加 6 cm。叠图的“疑似缺口图元”高亮累计超过 25 cm 未覆盖的整条来源。此指标不检查多余墙或房间是否被填实。橙色虚线为待定家具框。门窗混层需同时有弧线、门扇线及两端墙证据，双门配对见 trace.pairedLeaf。未归类图元不可直接用作床、桌等实物。

在预览展开“动线与实景对照”，Shift 点选同层地板两处以上后播放，按需清空。室内照片由用户在本地选择，同机位多张图可切换，不上传、不自动校准。交付前逐层、拆分、开关门、编辑、明暗两主题、离线零请求复查，并单列缺少授权或标注的项目。

连续编号的 A-TREAD-1、A-TREAD-2 等图层各提供一块闭合踏步轮廓，上层 A-STAIRWELL 提供矩形洞口。单一洞口内需从 1 连续递增，首尾高度按层高推算，平面保留各级顶点。未编号的不规则梯段只作核查。

同机位复拍可用 node scripts/capture-cad.mjs 自动生成的项目目录 --out 新目录 --playwright 本地playwright-core目录 --browser Chromium路径。可选 --jobs JSON文件，示例 [{"theme":"light","floor":"L1","doors":"open","camera":[8,26,17,0,0,0]}]。六个数依次为相机和目标点的 XYZ 米坐标。未指定时依次检查已有主题的整栋、拆分及逐层开关门。先复核 quality.json 和 geometry.html，再按 shots.json 定位镜头。使用生成目录，不能用缺少图纸证据的交付包代替。

### 来源和精修

- 自动建模使用与归一化相同的 ezdxf 环境读取图块名称、显式颜色和文字坐标。查看 review/sheet-N/inventory.json 的 pens、blocks、labels。仅在没有已命名墙层且有唯一优势色组时推定零层墙线。出现多套方案或歧义时先给出选区和图元证据。对象图块名和几何证据均不足时保留待核框，不把矩形一律解释成家具。
- A-SUNKEN 在有地下层和地面层关系时保留下层并向上切洞，A-RETAINING 为挡墙，A-PARAPET 为矮墙。标高与厚度仍可能是展示假设。窗帘需 A-CURTAIN 等帘线与窗段平行邻近并覆盖足够长度，玻璃幕墙不作为帘线。quality.json 的 clashes 保留原始弧线碰撞证据。limit 为展示角比例，edge-contact 为需复核的边缘接触。
- 调用 capture-cad.mjs 生成逐层图。对同一张 1280×900 原尺寸截图画单个红框，运行 node scripts/refine-cad.mjs 生成目录 --shots 截图目录 --shot 1 --mark 标注.png --out 定位.json。读取 hits、targets 与 repeat。模型根据原始平面图、图块和用户说明判断类别。框内唯一待定家具时，可加 --as bed 等已支持类别生成修订文件；不确定时不猜。调用 node scripts/import-dxf.mjs 原始文件 --auto --refinement 修订.json --out 新目录。校验源图、楼层、图元编号、非家具结构不变，重新执行来源检查、叠图、同机位复拍。其他情况按定位证据检查对应算法，不改截图冒充修模。
- 矢量 PDF 处理后 review 的上级目录 source.json 中 optionalLayers 列出可选内容组。用 --wall-layer PDF_G1 等选中已确认的墙图层。未分组线条仍可按 PDF_W 数值选线宽层。嵌套可见性表达式和裁剪蒙版未完整解释。

复杂图纸、多个标记和外部机位精修按 [判读与精修流程](cad-interpret.md) 执行。单框流程仍适用于原机位的唯一目标。

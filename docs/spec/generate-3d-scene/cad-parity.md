# CAD 建筑能力对标与验收

本次查询的 [参考仓库主线](https://github.com/Wangtielong/cad-to-3d/tree/3bea70d6818e6b4a67922ddab09f420b5a440cda) 以公开功能和判读要求为比较对象。参照 [流程](https://github.com/Wangtielong/cad-to-3d/blob/main/SKILL.md)、[语义](https://github.com/Wangtielong/cad-to-3d/blob/main/docs/cad-semantics.md)、[精修](https://github.com/Wangtielong/cad-to-3d/blob/main/docs/visual-refinement.md)。未运行原项目做同图像素或结果比对。本次使用自有组件库、模板、算法和自制测试图。持续规则见 cad-architecture.md 与 3d-components/src/cad/AGENTS.md。

A 为 skills/generate-3d-scene，B 为 3d-components。下列日志相对于 benchmarks/cad-architecture-p3/p5/release。入口 verified/index.html，P5-review.zip 为内部审阅包。

|阶段及公开能力|实现与检查|状态与差异|
|---|---|---|
|P1 镜头、切面、线稿|A extensions/architecture 的 presentation、wall-edges、lighting，真实图日夜截图|沿用已验收中性墙顶及现有取景，不强制参考蓝色与固定视场|
|P1 阴影、四组灯光|cad-occlusion、shadow-cache、cad-playback，views.log|有静止 GTAO、日夜和四组灯光，不保证像素相同|
|P2 单层、多层、拆分和编辑|A handler、cad-review，统一合并几何及结构保护|两楼各两主题，每主题七项，共 28 项运行检查。整栋交互短测约 60 FPS，26 或 32 次绘制，保留既往性能和资源技术债|
|P2 门和帘|门弧、双开、平移、入墙、双层帘，doors2.log、interaction.log|209+20 扇候选门逐扇检查两主题几何。推拉门在洞内叠合，帘线与窗段共同决定帘布；原始弧线进行门扇及把手扫掠，入墙门腔体和真实门框尺寸待核|
|P2 电梯|井道同位、轿厢门与层间移动，interaction.log|自制双层图验证轿厢及厅门联锁，开门方向和真实设备尺寸待核|
|P3 DWG、DXF、PDF、图片|inspect-vector、read_model.py、import-dxf，parity.log|DXF、已标定矢量 PDF、深色实心正交墙 PNG 贯通。DWG 要求独立授权的转换器。已用跨平台 Python 支持常规 PDF 可选内容组，复杂可见性表达式及一般扫描图语义未覆盖|
|P3 图框与配准|B auto、symbols，anchor.log、trace.sources|多图坐标、同图多区、唯一井道配准。多方案与物理楼层次序需确认，未做全图文字语义自动裁决|
|P3 混层与门向|B evidence、recipe，tests/cad/evidence.test.mjs|窗层同时存在合规弧、径向扇线及墙端证据时识别；互为唯一的对向扇配对。Hexham 21 对，Sheffield 2 对。零层按显式色组和线长方向判读，任意未命名图层仍可能需要人工定性|
|P3 墙与楼面|B tools/cad/survey、auto，A cad-audit|大图按空间索引配对，避免超 1000 段时漏掉直线。楼面按轮廓估算，未独立验证室外归属、误增墙及房间填实率|
|P3 家具|B symbols、evidence，A cad-geometry|具名轮廓与旋转包围盒，匿名家具层候选用虚线，未归类不擅自生成。支持按图块名聚合轮廓、柜体对角线和指定类别复核；无证据图块保留候选|
|P4 楼梯、庭院、天井|双层直梯、编号轮廓折返梯、井洞切分，flight.log|18 级含两块三角踏步，两主题实测。庭院及井道可跨楼板切洞，支持下沉区、挡墙和矮墙；无编号复杂梯与真实标高仍需判读|
|P4 建筑类型|import-dxf --typology，cad-audit|拒绝平层误堆叠及单图单层复式。未覆盖所有别墅户外语义|
|P4 动线和多光照实景|cad-route、cad-review，route3.log|同层点选路径、比例人物、本地多图切换。实测两张测试图片，未自动校准实景或避障|
|P4 局部精修|geometry.html 框选、图元互查、capture-cad.mjs，shots/001.png 与 002.png|已复拍同机位开关门。支持原机位、裁切视口和外部同平面配准，多框定位后按源图元修订，歧义由宿主 AI 判读|
|P5 门禁|B validateBuilding、A cad-audit、cad-geometry、capture-cad|结构校验、来源检验、逐层叠图、断网截图。缺口与未知类别作为警告留在草案，截图不等于精度放行|
|P5 分发|parity.cjs、pack-parity.py、package2.log、turnqa.log|十入口断网加载、叠图、框选还原。真实图及直梯等共享统一前端，折返楼梯使用新增踏步渲染构建。前端不需要 Python|
|P5 工程测试|components5.log、skill3.log、coverage-final.log|组件库 66、Skill 40、后补门扇扫掠 1 项通过。未将本次 CAD 专项结果扩大为全仓 lint 与地图全量回归|

## 测量与局限

每条图框内已选墙层线段分为不长于 20 cm 的小段，按中点落在墙半厚加 6 cm 内的长度占比统计。与图元引用数分开。Hexham 首层由 85.62% 提升到 99.17%，三层 99.17%、99.09%、98.99%，候选构件 3862 增至 4016。Sheffield 三层 99.23%、98.71%、100%，981 个候选构件。标高按 3.2 m 假设。检查记录包含未覆盖位置和未直接引用的轮廓数量，待独立标注。不能由此推导完整准确率。

## 来源和外部验收

- [参考仓库许可](https://github.com/Wangtielong/cad-to-3d/blob/main/LICENSE) 有非商业限制，本轮没有将参考实现或资产加入分发。保留既有 Vue 3.5.43、Three.js 0.185.1 声明。生成机原有 ezdxf 1.4.5、pypdf 6.10.0 和可选 Pillow 12.3.0 不随前端分发。包内 manifest.json 提供摘要。
- 两套真实图源为 ADS 的 Hexham 与 Sheffield 档案，链接、作者、修改说明和许可见各自入口。其余八项为自制样例。仍待独立核验历史代码来源、完整依赖及图纸再分发权。未作商用授权结论。
- 外部数据单列。需要合法 DWG 和转换环境、真实矢量 PDF 与扫描图、带标高和门向的独立图纸、复杂楼梯和井道标注、同机位实景及跨设备测试。冻结盲测 H01、H02 未动用，独立标注 H3 未完成。
- 当前状态为审阅版。内部功能差异见表，不能将它们归因于缺少外部数据。未发布。

## 第二轮执行记录

按 [判读手册](https://github.com/Wangtielong/cad-to-3d/blob/main/docs/cad-semantics.md) 和 [精修步骤](https://github.com/Wangtielong/cad-to-3d/blob/main/docs/visual-refinement.md) 逐项复核。范围是可观察的工作流与输出，未采用第三方渲染壳。保留此前验收的主题、通用编辑器、合并渲染和单一入口。下列结果覆盖本轮实现的适用范围。

|检查|本轮证据|
|---|---|
|图层与块|A cad-context.py、B context.mjs 与 symbols.mjs。context 样例从颜色组推断 5 条墙线，识别 27° 沙发图块及两对角线柜体，两个 Bedroom 位置记录在 inventory.json；无证据矩形保留。metadata.log 复查 4 份真实 DXF。|
|局部修订|refine-cad.mjs 以相机投影匹配楼面图元，输入单红框及类别 bed，修订图元 43。acceptance.log 校验两次相机和投影矩阵完全相同，非家具结构不变。annotation.png 与 post/001.png 可对照。类别来自明确指定，未声称仅凭红框能判定语义。|
|窗帘和电梯|curtain 案例每层两窗、一条有效帘线，另一条远离窗户。motion3.log 测试有证据和无证据两种场景，厅门仅在对应站打开，行驶时关闭。滑门一扇固定、另一扇在洞内叠合。|
|门扇干涉|cad-audit.mjs 对有明确 swing 的门做离散旋转矩形检测。Hexham 原始弧线有 7 处主体或把手干涉，显示角度限为原始角度的 76%–99%。保留 CAD 方向和原弧线。验收脚本重新计算限角后主体和把手无命中，13 处边缘接触保留，Sheffield 另有 1 处。边缘带宽 6.5 cm 是显示检查阈值，不代表工程净距。door-limits.log 和 doors3.log 覆盖真实两楼共 229 扇门，两主题。|
|庭院|site 样例以 ground、B1 逆序输入，核对地面层开洞面积 16 平方米、地下底板保留及 1.05 米展示矮墙。部分覆盖和楼板外切洞有拒绝测试。|
|可选图层|layers/source.json 验证同线宽的 Walls 与 Furniture 分离，并仅选择 PDF_G1 作为墙。未把 PDF 可选图层功能等同全部 PDF 渲染。|
|包与回归|parity4.log、siteqa.log、package3.log、sample-qa.log、acceptance.log。P5-review.zip 包含 10 个入口及 106 个清单文件，P5-samples.zip 仅含 8 个自制案例及 82 个清单文件。均有独立清单和前端声明，纯样例包排除真实图目录、链接和署名相关数据。对自制内容包的关键词筛查不证明历史代码来源。|

### 仍需外部输入的验收

1. 已获授权的 DWG 文件和转换环境，真实扫描图、含复杂可选组和嵌套遮罩的实测 PDF。
2. 独立标注与冻结盲测、门框和墙厚、地面地下标高、复杂楼梯和井道方向、原始家具图例。真实图剩余边缘接触须用这些证据复核。
3. 项目方代码权属和第三方依赖审查，真实图授权链及拟投放环境。两个包均未对外发布，不作商业许可保证。

### 第二轮时的产品范围限制（更新见第三轮）

多方案不自动替用户决定。无证据轮廓、折梯方向、非共线组合柜、任意红笔截图和照片配准仍需结合图纸判读。当前只在原尺寸逐层复拍图上支持单框修订，柜体识别依赖闭合图形和双对角线。同层共线、等深相邻柜格合并并保留各格图元；跨层和断开的柜格独立。挡墙按地下和地面层高差延伸。parity5.log 复测十案例，清单 106 项与包内一致。部分复杂房间填实、地下多层连续挡墙、入墙门空腔和楼梯跨多个切片的拓扑未做完整几何证明。上述限制不归入外部数据阻塞。

## 第三轮判读和精修验收

本轮以公开的判读、精修工作流为参照。独立实现使用本项目的图元索引、BuildingDocument、通用编辑器和原模板。判读由调用 Skill 的 AI 负责，脚本约束图元、尺度和可复现性。详细操作见 skills/generate-3d-scene/references/cad-interpret.md。

- B 的 decisions.mjs、auto.mjs、symbols.mjs 接收带来源和理由的图元选择、楼层分区、对齐点和踏步判断。拒绝过期、冲突数据。A 的 import-dxf.mjs --auto --study 生成判读底图，--decisions 回放选择。自制 MIX 图层三个区域取两层，层高 3.4 与 3.2 米，16 个候选构件。见 verified/read2/study.html。
- A 的 refine-cad.mjs 支持 --view、多个红框和 AI 指定的框。每个证据面至少四个分散公共点。screen.log 使用自制投影和五个已知点，命中家具 42、43 和两端在框外的墙线 33。此测试证明定位算法可回放，未验证对未知照片自动求相机。唯一明确家具可直接改类，其他修订回到源判断后重建并同机位复拍。
- 房间文字锚点用于警告，入墙门按可用墙长限位，楼梯跨切片保留来源。锚点不能证明整个房间已填实，限位不能证明墙内无障碍。多地下层重合挡墙、任意遮挡和扫描图语义仍需逐图核查。
- components7.log 69 项、skill7.log 44 项通过。parity7.log 复建 11 案例。真实六层墙线覆盖 98.71% 至 100%，该指标不代表识别准确率。P5-review.zip 内部审阅清单 120 项，P5-samples.zip 仅含自制案例，清单 96 项。保留依赖声明，真实数据不进入自制包。独立实现和包内容检查不构成商用法律意见。
- 外部验收沿用上节清单，另需有匹配模型的独立截图及现场照片。冻结数据未使用。
- 最终解压复测 package6.log、others7.log 覆盖 11 案例离线加载与框选还原，sample6.log 补测自制包混层案例。motion7.log 检查门帘与联锁，doors7.log 核对两主题 209 + 20 扇门位置。既有 7 扇限角、14 处边缘接触仍须结合原图和实测核定。

## 八项收尾复核

本节更新前面的历史记录。比对依据为 [公开工作流](https://github.com/Wangtielong/cad-to-3d/blob/main/SKILL.md)、[判读说明](https://github.com/Wangtielong/cad-to-3d/blob/main/docs/cad-semantics.md)、[截图复核](https://github.com/Wangtielong/cad-to-3d/blob/main/docs/visual-refinement.md)。按公开行为独立实现，未在两个渲染器中加载同图做等价实验。以下日志均相对于 benchmarks/cad-architecture-p3/p5/release。

|范围|实现与复测|边界|
|---|---|---|
|P1 暖光|cad-playback.ts 在合并的墙、板顶点预计算四组暖光权重。qa-bounce.cjs 断网检查 4278 个顶点、日间和四组夜间截图，见 bounce13.log、bounce0.png 至 bounce4.png|属于近似间接光，动态直射灯保留。未证明与参考图等效|
|P2 门|cad-review.mjs 对同轴无洞且厚度足够的墙段切出 90 mm 空腔，拆成双侧薄墙、过梁及余段，保持编辑器和预览一致。cad-audit.mjs 增加双扇同步扫掠。motion10.log、doors10.log、final13.log、area15.log|墙腔为展示尺寸。碰撞按离散位姿检验，不能替代施工放样。两楼 229 扇候选门，7 扇限角、14 处边缘接触保留|
|P3 墙与板|B recipe.mjs 按图层、连通性、转角恢复矢量短线。PDF 例 5/21 提升到 21/21。A cad-audit.mjs 增加 10 cm 占用采样，1.2 m 连续实心区阻断，按轮廓面积减去有来源洞口核对每层楼板，parity15.log、area15.log|检测阈值是本项目选择。面积一致不能排除等面积位移。真实六层仍有 45.79 m 墙层墨线未覆盖，不等同于缺失墙长|
|P3 家具|B symbols.mjs 按最深具名块及不重叠外框拆组。A 核查四边、朝向、遗漏 X 柜。suite.test.mjs、cad-final.test.mjs|不确定图形保留待判读。context 故意漏一件作为反例，revised 修订后通过。非矩形符号仍用外接框|
|P4 跨层|多地下层重合挡墙按下一层截断，井洞跨楼层事务切分，楼梯拒绝重复踏步。两地下层加地面层自制样例剩余 297 平方米，越界不修改原板。components14.log|仅对有语义和可支持边界的构造生效，斜向洞口与部分重合挡墙不自动推断|
|P4 精修|refine-cad.mjs 多框指定多个类别，import-dxf.mjs 校验来源、目标、未改家具和结构。paired10/review/trace.json 图元 43、44 生成床和书桌，verified/revised 为原单件对照|多件导入用自制判读记录测试。自动复核针对数据，截图外观仍须逐图看。结构修订走 decisions|
|P5 门禁|正式截图禁止带未解决错误及警告输出。--draft 仅允许警告。11 例中 8 例通过内部几何门禁，另有上述故意反例及两栋真实楼。逐楼 quality.json 可查|两栋真实图仍有未引用轮廓、类型不确定和门干涉。不能作为精度放行或归入缺外部数据|
|P5 兼容和来源|B 组件 CAD 73 项，legacy11.log 10 项兼容检查，perf8.json、tint10.log 补测独立参数脚本。lintcad14.log 0 错误、694 警告。sync14.log、parity15.log 验证同步和重建。双包分别 121、97 项清单|全库 lint8.log 在专项修复之前失败，未清理无关地图代码，不标全库绿灯。历史性能技术债继续保留|

### 发布来源

audit-build.cjs 从实际离线入口复构，bundle-evidence.json 显示与交付脚本字节相同，17 个主题目录共用该脚本。渲染模块包括自有组件、Vue 运行时、Three.js、three-mesh-bvh、three-bvh-csg，清单元数据为 MIT。补齐两项 BVH 声明，两个压缩包根目录和后续 CAD 生成目录均保留 THIRD-PARTY-NOTICES.txt。纯自制包去除真实建筑目录。包内容核对不等于历史代码权属审计，生成端或源码分发需按其完整依赖另核。

### 需要外部输入

独立标注的尺寸、标高、开门方向和构造，授权 DWG 及转换器，复杂扫描图、同机位照片和独立设备测试。图纸再分发权和历史权属由持权方材料确认。未动用冻结盲测。与上表内部限制分开。

### 最终验证记录

- full14.log 为 Skill 全套 64 项通过，无跳过。随后增加一项楼板面积反例，area15.log 重跑相关 9 项全部通过，两组有重叠。组件库 components14.log 73 项全部通过。
- package10.log、others10.log 覆盖 11 个离线入口和叠图框选。PDF 重建与门禁标签更新后，verify15.log 对两栋真实楼、矢量样例和修订前后案例复测。未将浏览器冒烟测试等同于编辑行为全覆盖。
- P5-review.zip 用于内部审阅。P5-samples.zip 为自制案例包，包含故意保留的未判定家具与修订版。真实图附来源说明，不进入自制包。

## 缩放时接触阴影连续性复验

参照 [参考渲染调度](https://github.com/Wangtielong/cad-to-3d/blob/main/templates/js/w/app.js) 的运动帧保持环境遮蔽、静止后按需渲染原则，沿用原模板的合成方式。A 的 cad-occlusion.ts 去掉相机变化后的 160 ms 空档，presentation.ts 取消门动画对整场 GTAO 的禁用。高画质效果参数和静态主光缓存不变，B 无需修改。已重建 11 案例 17 个主题入口。旧下载包不会自动更新。

qa-zoom.cjs 使用离线 Chromium、D3D11、1920×1080、编辑模式，每帧发送滚轮事件，连续 3.5 秒。zoom-motion.log 中按主渲染提交间隔统计，单机短测不代表其他设备。静态机位触发相机事件，中心 800×600 区域红通道差值超过 2 的像素，三组由 33619、15893、25747 均降为 0。新版本 546 个缩放采样帧均执行 GTAO，未重绘主光阴影贴图，稳定后 450 ms 内没有新增帧。

|案例|旧 FPS|新 FPS|新 P95 帧间隔|
|---|---:|---:|---:|
|Hexham 浅色|58.2|49.0|22.9 ms|
|Hexham 深色|59.1|48.9|24.4 ms|
|Sheffield 浅色|60.0|59.6|17.8 ms|

zoom-unit.log 覆盖通用编辑器、缓存与墙体接触边界。检测的是原先整帧效果开关的问题，不证明移动过程中每个像素都无采样噪声。

## 户型与墙体提交前复验

参照本页记录的 cad-to-3d 版本 3bea70d6 核对墙体轮廓与开口分工。这里使用自有 Wall 等距偏移和分段开口，平面分区与渲染路径分开处理。门的 motion 在分组前写入判读记录，移门不参加平开扫掠。弧墙按有序折线还原。飘窗台通过围合区域识别。

复验使用组件库 tests/wall-width.mjs、tests/cad/floorplan.test.mjs 和生成端 tests/generate-3d-scene 下的户型、墙体、CAD 测试。已有弧形阳台样例经公开 CLI 复现了 34 面墙、13 点路径、4 面矮墙和 1 樘移门。样例原图仅本地保留。上述结果限于几何和数据检查，不代表实测精度或视觉验收。

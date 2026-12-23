# CAD 建筑生成与白模风格 · Feature Spec

| 当前状态 | 内容 |
|---|---|
| Phase / Approval | Review · P3.4 本地集成完成，待人工验收。P2.6.6.4 视觉、编辑、离线已验收，性能接受现状，指标未过。P2.5 T11 独立待验收 |
| 唯一有效规格 | docs/spec/generate-3d-scene/cad-architecture.md |
| 当前任务 | [P3.4 审阅](../../../benchmarks/cad-architecture-p3/p34/R02/index.html) · [验证与回退](../../../benchmarks/cad-architecture-p3/p34/README.md) · [P3.3 验收页](../../../benchmarks/cad-architecture-p3/p33/index.html) · [P3.3 报告](../../../benchmarks/cad-architecture-p3/p33/README.md) · [P3.2 叠图验收](../../../benchmarks/cad-architecture-p3/p32/index.html) · [P3.1 样例验收](../../../benchmarks/cad-architecture-p3/index.html) · [P3 详细计划](#cad-p3) · [G6.4 验收页](../../../benchmarks/cad-architecture-p26/release/index.html) · [复验报告](../../../benchmarks/cad-architecture-p26/release/review.md) · [静态阴影缓存验收页](../../../benchmarks/cad-architecture-p26/shadow-review/index.html) · [诊断报告](../../../benchmarks/cad-architecture-p26/evidence/p26-6/run1/diagnosis.md) · [P2.6.6 性能诊断与优化](#p266) · [G5 验收页](../../../benchmarks/cad-architecture-p26/index.html) · [性能数据](../../../benchmarks/cad-architecture-p26/p26-5.md) |
| 停止点 | 等待 P3.4 验收，不进入 P3.5 |
| active_project / active_workdir | A · D:/cyc/project/octo/test/ai-for-design |
| change_scope | cross · B 离线工具，A 单 Skill 分发与生成 |

**阅读顺序**　先看第 1 节的用户体验与第 4 节的阶段安排。第 7–8 节记录首轮历史，第 9–12 节为 P2 记录，第 13 节为当前续接入口。每次只展开即将实施的单元。

**状态**　各阶段以最新验收记录为准。P3 目录、接口、样本和阈值为待批准方案，后续调整保留原因和原结果。

## 1. 最终要交付什么

用户通过一个 generate-3d-scene Skill，上传图纸生成可编辑、可离线交付的建筑场景。没有图纸时，也能通过自然语言或结构化数据生成建筑，并选用同一套日间、夜间白模风格。生成项目继续使用现有 template。

| 用户操作 | 期望结果 |
|---|---|
| 上传带比例的住宅 DXF，未指定风格 | 默认日间白模，完整取景，可切夜景，附识别结果与疑点 |
| 只描述办公楼，或提供建筑数据 | 跳过 CAD 解析，复用建筑组件、视觉预设与编辑器 |
| 同一建筑换风格 | 保留尺寸、对象 ID、楼层及已确认的编辑，仅改变外观和展示参数 |
| 建筑加入已有地图 | 延续宿主地图的相机、背景和照明管理，默认只应用建筑局部材质 |
| 图纸缺比例、缺高度或存在歧义 | 明示待确认项和采用的假设。无法确定比例时不交付标称准确的尺寸 |

**决策顺序**　先确认视觉品质，再验证真实建筑组件，最后投入多格式识别。P1 必须停下来由用户看图决定。首个可交付版本以 DXF 闭环为界，多格式扩展单独验收。

## 2. 两个项目各自负责什么

核对基线为 D:/cyc/project/octo/test/ai-for-design 的 last（bc28136）和 D:/cyc/project/octo/test/3d-components 的 dev_cyc1（a06ab58）。开始实施前重新记录两个项目的提交和工作区状态。以下 A、B 只用于区分两个仓库。

### A · ai-for-design

以 skills/generate-3d-scene/ 为根。设计规则和风格参数由 Skill 维护，运行能力由它已有的 template 提供。

| 位置 | 具体工作 | 验收产物 |
|---|---|---|
| SKILL.md、references/ | 增加图纸识别、输入优先级、补充信息与失败处理。衔接 scene-design-examples 既有领域指导。区分平面图、风格参考图、普通截图和模型包 | 路由用例与用户提示样例 |
| styles/architectural-white/（新增） | 定义日夜两套材质角色、配色、曝光、环境、阴影、轮廓、剖切、镜头和质量档位。以版本化数据和计算规则为准，文档说明适用场景 | 可校验预设、默认值、适用范围、参考图与版本记录 |
| scripts/ 与可选扩展 | 调用 B 的转换工具，校验输出，转换为现有 SceneData。沿用 init、组件同步、资源登记与离线构建路径。只在需要时引入建筑能力 | 生成流程、版本检查、输入诊断与回归脚本 |
| template/src/3d/ | 经 scene-profile.ts 注册建筑处理器和外观，运行与编辑共用。优先复用相机、灯光、材质及渲染系统，仅补足实测缺失的能力 | 同一场景日夜切换、按尺寸取景、质量降级与资源释放 |
| template/src/editor/ 与离线交付 | 验证选择、楼层显隐、材质修改、允许的变换、保存导入、回写重建。保留现有工程入口 | 开发与离线两条验收记录 |
| benchmarks/ 与 docs/generate-3d-scene/ | 保存固定输入、截图、差异、性能环境、用户意见与阶段结论 | 可以复查的对比页和验收报告 |

生成时把所选预设、版本、必要资源和已解析参数一起写入工程。离线打开无需访问 Skill 目录，不依赖模型现场生成灯光参数，也不自动跟随预设升级。

### B · 3d-components

| 位置 | 具体工作 | 验收产物 |
|---|---|---|
| src/architecture/（新增） | 定义中立的建筑数据规范、校验器及组合组件。复用 src/core/Wall.ts，补齐楼板、门窗、楼梯、栏杆、家具等 | 类型定义、样例、几何测试、组件示例与文档 |
| src/cad/ 与独立离线工具目录（新增） | 解析图层、图块、单位和坐标，识别墙、开口、房间、楼层与家具，输出建筑数据、来源和诊断。按格式隔离依赖 | 独立转换入口、叠图报告、错误分类、支持矩阵 |
| 组件外观接口 | 提供材质角色、可替换默认材质、剖切面几何、轮廓所需数据及可交互对象 ID | 不依赖特定白模主题即可运行的示例 |
| 包导出、构建、tests/ 与组件目录 | 分离浏览器组件与 Node/Python 离线转换工具，提供明确版本、依赖清单和可同步产物 | 可供 A 消费的版本化构建产物和测试记录 |

B 不创建第二套渲染器、全局灯光、相机或编辑器。建筑组件可独立使用，不需要读取 CAD 文件或安装 Python。普通场景不加载 CAD 工具。现有地图模块保留自己的主题与运行约定。

### 两个仓库的交接

1. B 定义数据规范和稳定样例，A 按同一份样例做兼容测试。先用本地固定版本验证，再决定是否发布。生成工程不得依赖开发机绝对路径。
2. 图纸经 B 的离线工具转换，文字或业务数据由 A 组织，统一进入建筑数据校验。A 负责转换为 SceneData 并登记资源，模板处理器调用 B 的组件。建筑数据仅描述建筑，不取代 SceneData。
3. B 输出组件和材质角色，A 将角色映射到预设。以窗为例，B 负责窗框、玻璃几何和洞口关系，A 决定白模下的玻璃颜色、透明度及日夜表现，模板负责实际渲染。
4. A 记录组件包、转换器、数据规范、预设四个版本。升级先跑固定样例，不兼容时给出迁移提示，保留可回退版本。

## 3. 实施前定下的规则

**空间数据**　统一米制、Y 轴向上、水平面 XZ。记录图纸单位、原点、比例、旋转、楼层标高和可逆变换。墙体中心线使用三维点，开口使用墙段局部二维坐标。保留原始轮廓用于叠图校验。区分真实测量、算法推断和默认补值。

**对象和编辑**　楼层、墙段、开口、门窗、家具都带稳定 ID 及来源关系。墙洞与门窗联动，不能支持的结构编辑明确禁用。首版支持展示与对象编辑，不承诺完整 CAD 制图、任意改墙自动重算户型或反向导出 DWG。重新导入时先展示冲突，不静默覆盖用户修改。

**视觉优先级**　已有对象的手动覆盖优先，其次为本次明确指定的样式、场景预设、组件默认值。允许用户明确重置。主场景独占相机和环境。按真实可见几何范围计算镜头距离、裁剪面和阴影覆盖，排除辅助线、无限地面与编辑控件。日夜切换不重建建筑。

**自研与交付边界**　使用自有或获授权图纸和资产。对外部演示只记录可观察的效果目标，独立编写规格与实现。建议由未接触对方源码的开发会话执行，隔离参考源码并留存设计记录。两套外部 CAD 实现均不直接合入。P0 和发布前核查依赖与资源许可，区分开发工具、组件包和客户交付包。若交付包要求零第三方声明，先核查现有模板及其依赖，无法满足时列出替换成本和阻塞项，不通过删除声明处理。

## 4. 分阶段实施与验收

### P0 · 锁定范围、样本和基线

- A 盘点当前模板的渲染、编辑、离线能力，采集普通场景、地图、已有建筑样例的基线。将用户认可的参考效果拆解为构图、材料、光影、结构细节与日夜氛围。
- B 盘点 Wall、材质接口、组件导出和工具依赖。确认开口、楼板、楼梯和轮廓的能力缺口。双方共同冻结建筑数据第一版与正反例。
- 确定两类样本。视觉样本使用独立构造的单层住宅、复式建筑和一组非住宅空间。精度样本建议至少 6 张授权 DXF，覆盖清晰分层、单层混线、嵌套图块、旋转、不同单位和多层对齐，至少 2 张留作盲测。补充无比例、破损文件和缺层的失败样本。
- **验收**　交付范围表、功能缺口表、数据样例、人工标注方法、硬件与性能预算、许可清单、对比视角。缺少真实图纸时可继续视觉实验，不能据此通过识别验收。

### P1 · 白模视觉实验，用户看图后决定是否继续

- A 在独立实验工程复用现有模板，以固定建筑几何制作当前默认版、日间白模、夜间白模。先验证镜头、材质和布光，再逐项试验环境遮蔽、接触阴影、轮廓、剖切和局部暖光。记录每项改善与性能成本。
- B 仅提供现有组件和最少的测试几何。此阶段不做正式 CAD 解析，不提前建设全局风格平台。
- 分两组比较。材质和光影组锁定模型、视角、分辨率与曝光基准。构图组允许镜头变化，保留相同目标区域。单层与复式各出总览、室内近景和俯视图，另用非住宅空间验证风格复用。
- **工程验收**　画面无裁切、明显穿插、闪烁、悬浮或阴影截断。日夜切换不改变物体位置。记录高低画质、显卡、浏览器、首屏时间和帧耗时。自动检查只给工程结论。
- **人工验收 H1**　交付同屏对比页、原尺寸截图、可旋转离线样例。用户分别判断构图、材质层次、空间可读性、日景、夜景，标注保留与修改项。明确通过后冻结基准图和参数，未通过就在 P1 迭代。不得默认通过。

### P2 · 建筑组件与预设正式接入

- B 先实现单层墙、楼板、洞口与门窗，再做多层、楼梯、栏杆、代表性家具。覆盖直角、斜墙、闭合墙、圆角、相邻开口、非法洞口、楼梯洞及跨层对齐。明确不支持的几何及降级策略。
- A 将通过 H1 的风格固化为可验证预设，接入业务注册、编辑器与离线流程。用文字和结构化数据分别生成建筑，验证无需 CAD 即可运行。
- **验收**　相同结构数据下，楼层数量、标高、对象 ID、开口位置与标注相符。正常样本无堵门、楼板封梯或重复墙体。异常数据定位到对象。替换实验几何后重新对照 H1，确认日夜效果无退化。重复创建、切换、销毁后无持续资源增长。

### P3 · DXF 首版闭环

- B 完成图层与图块展开、单位归一、墙体重建、门窗匹配、楼层对齐、诊断和原图叠加。用独立标注校验结果，避免只检查输出内部是否自洽。
- A 完成上传到工程的串联。对缺失信息合并提示，显示识别、推断、未识别清单。提供修正比例和图层映射后重新转换的入口。保留原图与生成结果的对应关系。
- **建议精度门槛**　按图独立报告。清晰且有比例的 DXF，已标注墙体投影面积交并比至少 95%，门窗定位准确率及召回率均至少 90%，关键尺寸误差不超过 5 cm 或标注长度的 1%（取较大者）。门窗按类别、所属墙和中心偏差不超过 10 cm 做一对一匹配。层数、单位和已标注楼层标高不得错。异常样本须正确提示。
- **验收**　交付逐图叠加、误差明细、盲测结果、手动修正次数和完整离线工程。分别报告自动结果与修正后结果。关键墙缺失、主要通道封堵、整层错位即使均分合格也不通过。用户验收真实图纸后，可将此阶段定为 DXF 首版候选。

### P4 · 多格式扩展与复杂场景

- 优先 DWG 外部转换与矢量 PDF，再做 SVG、扫描件和清晰户型截图。每种格式单独验证。DWG 转换器需确认授权、安装与失败提示，PDF 要区分矢量和扫描输入。
- B 输出各格式适用范围、比例可信度和诊断。A 将低可信结果送入确认流程，避免把截图猜测当成实测尺寸。复杂庭院、家具细节、开门动画等根据 H1 反馈排序。
- **验收**　每种格式至少覆盖正常、复杂、失败三类样本。相同源图导出的矢量格式与 DXF 对齐核验。位图单独报告可识别率、修正成本与比例误差，未经标定只标为示意。未通过的格式不在正式支持列表中出现，不阻塞已通过的 DXF 版本。

### P5 · 回归、交付与发布评审

- B 运行组件几何、转换器、兼容性和销毁测试，执行现有 lint、build，核对导出入口、类型、组件目录与依赖。A 使用固定构建产物进行全新项目复测，执行模板 check、build 和 Skill 的 build-offline 流程。已有错误与新增回归分别列出。
- A 验证普通文字场景、无组件纯几何场景、已有地图、建筑与地图组合、单层及多层 CAD。验证普通项目不安装 CAD 专用依赖，旧项目不自动更换外观。
- **验收**　完成下表，提供兼容版本矩阵、安装说明、限制清单、样例、用户验收记录和回退方案。若先发布 DXF 版，先对 P3 范围执行本阶段，P4 扩展后再次执行。发布、推送和修改现有客户工程不包含在本计划执行授权中。

### 4.4 Contract Interfaces · P2.4R 与 P2.6 增量

| Provider | Interface | Consumer | Breaking Change | 迁移 |
|---|---|---|---|---|
| B 组件库 | createPart(part: ResolvedPart, options?: PartOptions): PartHandle。PartOptions 新增可选 detail，取值 basic 或 refined | A 的 handler.ts | 否，省略保持 basic | 先验证 B 本地包，再由 A 新版白模工程显式选择 refined。旧包不支持时报告版本不匹配，禁止无提示降级 |
| B 构件 | 原有 root、slots、边界和 dispose 契约。饰面沿用 floor、rug、fabric 等槽，椅面继续使用 seat | A 的 presentation.ts | 否 | 保持节点 ID、单位、坐标、拾取根和槽名。新增几何仅在物件内部，建筑 JSON 无需迁移 |

**P2.6 跨项目契约**　沿用上表的运行时接口，新增以下核对项。Provider 先交付可验证输入，Consumer 才切换正式依赖。

| Provider | Interface | Consumer | Breaking Change | 迁移 |
|---|---|---|---|---|
| B 地图入库记录 | docs/intake/restored-map-suite.json 中 owned 的相对路径与原始字节 SHA-256 | A 的 verifyNative(source) | 否 | 仍读取原格式。先确认正确源码及来源，再修记录或恢复文件，规范化比较只供诊断 |
| B 构建与打包 | @a3d/a3d-components 的 ./architecture、./map、./map-adapter、./core 等导出，ESM、CJS、声明、docs/components.json | A 的 prepareSync、verifyArchive、init 和各启用脚本 | 目标为向后兼容 | 检查旧导出全集和新增入口。按实际包摘要辨别同名同版本包，旧工程不自动换包 |
| A 同步工具 | vendor/components-sync.json 的 package、sourceDigest、files 与受管产物 | A 模板及下游工程，B 提供抽查基准 | 否 | 正式包、清单、组件目录及受管文档同批更新。生成工程以本地 file 依赖和锁文件固定版本 |
| A 原模板 | 建筑、地图与普通组件的可选注入位置，建筑输入仍为 BuildingDocument v1 | A 的脚本与 B 的构件工厂 | 对既有工程保持兼容 | 新模板先测后改，已支持旧形态保留回归样例。无法安全匹配时零写入并给出位置 |

## 5. 最终验收清单

| 检查项 | 操作与通过条件 | 证据 |
|---|---|---|
| 视觉 | 同尺寸复现 H1 的固定视角，用户认可日夜效果，新增差异有解释 | 对比页、截图、评审记录 |
| 风格独立性 | 同一风格用于 CAD、文字、非住宅样例，同一建筑切换风格保持结构与手改值 | 数据差异、截图 |
| 几何 | 每张图对照人工标注，尺寸、墙、门窗、楼层通过 P3 门槛 | 叠图、逐项指标、异常清单 |
| 编辑 | 实际鼠标拾取、改材质、移动允许移动的家具、切层、保存并重开 | 操作录像、重开前后数据 |
| 离线 | 断网打开 index.3d.html，建筑及资源完整。按现有离线保存机制导出变更，回写、重建、重开并核对。联网地图资源另列 | 网络记录、构建日志、重开截图 |
| 组合与兼容 | 地图不被抢占相机和灯光，已有项目保持原行为，普通截图不误走 CAD | 回归用例与结果 |
| 性能 | 在 P0 确认的目标机上同分辨率重复测量，记录首屏、帧耗时中位数与 P95、内存和包体。建议常规样例 1080p 交互 P95 不高于 33 ms，连续切换 20 次无持续增长 | 设备、画质档位、逐次测量记录 |
| 商业交付 | 对照真实交付包逐项核查源码、素材、字体、运行依赖、外部工具的使用条件，未解决项不得标为可商用 | 来源台账、交付包清单、审核结果 |

## 6. 失败处理和回退

- 每阶段交付一份记录，包含两仓库版本、输入样本、复现步骤、通过项、失败项、未测项和下一阶段决策。区分工程通过、视觉通过、商业交付审查通过。
- 风格不达标时只调整预设或必要渲染能力。几何错误先定位转换数据与组件的边界。缺比例等信息不足时保留预览并提示，不静默补造精确数据。
- 新能力按需启用。回退时恢复上一套兼容的组件、模板和预设版本，保留用户数据与编辑记录。已生成工程不随 Skill 更新自动改变。
- 真实图纸准备、依赖许可核查可与视觉实验并行，后续阶段根据结果决定。

## 7. 首轮执行前检查点

### Research · 两仓库现状和边界

- A 的生成入口为 skills/generate-3d-scene/scripts/init.mjs。模板的 src/3d/scene-profile.ts 负责注册，src/3d/scene/createScene.ts 装配场景。构建入口为 skills/generate-3d-scene/scripts/build-offline.mjs。以当前仓库生成的默认场景作基准，不假定其他工作区的风格开关存在。
- B 的 src/core/Wall.ts 支持墙体、洞口和贴图。首轮只消费可用的现有版本，不改 B、不发布包。若本地源码与实际加载版本不一致，先记录差异，不能把源码能力直接标为运行通过。
- 主体决策是建筑视觉品质能否达到预期。固定几何可以单独检验这个问题，图纸识别质量留到 P3 验证。已选 Skill 管理预设，避免把全局灯光绑定在 CAD 解析器或某个建筑实例上。

### Plan · 文件与接口草案

首轮拟新增的文件均相对 A 的 benchmarks/cad-architecture-pilot/。原始模板、生产 Skill、B、其他工作区及全局配置均不在首轮修改范围。H1 前若试验需要引擎改造，只在生成的实验副本验证并记录差异。

| 拟新增位置 | 用途 |
|---|---|
| baseline.md、fixtures/manifest.json | 版本、设备、尺寸、来源、三类场景、固定视角与验收预算 |
| fixtures/single.json、fixtures/duplex.json、fixtures/workplace.json | 独立构造的空间、材质角色、可见边界与预期对象清单 |
| pilot/presets.json、pilot/resolve-presentation.ts | 实验预设与参数求解，禁止提前接入生产入口 |
| projects/、index.html | 生成的实验副本与同视角对比入口 |
| evidence/results.json、evidence/h1.md | 运行记录、截图索引、已知问题和用户评审原文 |

以下为拟议的实验接口签名，仅约定输入输出。正式组件接口在 H1 后另行评审。

- resolvePresentation(mode: 'baseline' | 'day' | 'night', bounds: VisibleBounds, viewport: Viewport, quality: 'standard' | 'high'): Presentation。输入为可见三维边界、画面像素宽高和质量档。输出为镜头、光照、阴影、环境和材质角色参数。baseline 保持原模板设置。
- fitCamera(bounds: VisibleBounds, viewport: Viewport, fovDegrees: number, paddingRatio: number): CameraPose。返回相机位置、目标点和裁剪范围。空边界或零尺寸须提示无法取景，不能产生无效参数。

### Checklist · 首轮独立验收单元

- [x] P0.1 复核两仓库状态、实际依赖来源与原模板离线构建结果。
- [x] P0.2 登记样本来源和使用条件，锁定三组几何、视角及渲染环境。
- [x] P0.3 确认视觉对标项与目标设备预算。记录未取得的图纸及其对 P3 的影响。
- [x] P1.1 用原模板生成基准工程，核对模型边界、对象数量和三个视角。
- [x] P1.2 保持几何不变，制作日间、夜间版本，记录逐项开关和成本。
- [x] P1.3 独立测试自动取景和不同画幅。检查切换前后对象 ID 和变换。
- [x] P1.4 输出三场景 × 三视角 × 三版本共 27 张主对比图，另附自由旋转样例、运行日志与画质降级结果。
- [x] H1 用户整体确认「可以的，视觉验收通过」。2026-12-21 已记录[视觉基准清单](../../../benchmarks/cad-architecture-pilot/evidence/h1-freeze.json)。

**批准边界**　sdd-riper-one 规定收到明确的 `Plan Approved` 后才能进入 Execute。此处只对应上列 P0–P1 实验，到 H1 停止。H1 通过不自动授权修改两个仓库的生产代码。后续每个单元先补文件、接口、验收和回退边界。

## 8. Validation / Reverse Sync / Handoff

| 评审轴 | 需要的证据 | 当前结论 |
|---|---|---|
| 目标与范围 | 两仓库职责、单模板、离线体验、人工验收 | 符合首轮范围，正式编辑器与识别留待后续 |
| 方案与执行一致性 | 实际文件差异、接口与越界检查 | 仅 A 的实验目录和本文件，B 无改动 |
| 质量与可复现性 | 第 5 节记录、原图和用户意见 | 工程样例通过，H1 用户整体通过 |

**Open Questions**　目标显卡与性能预算、授权图纸和人工标注来源、最终客户交付包允许的依赖范围仍待后续核实。若第三方声明限制与已有依赖冲突，应在承诺交付前单独决定可行路径。

**Change Log**　由原实施计划迁入本目录。用户纠正项目路径为 octo/test/ai-for-design。仅此文件维护阶段与决策，不继承其他工作区的审批、实验或风格实现。未新增项目级规则。

**Execute Log / Plan-Execution Diff / Overall Verdict**　用户明确 Plan Approved，仅 P0、P1。P0 已核对原模板构建、版本、样本及本机预算，详见[基线](../../../benchmarks/cad-architecture-pilot/baseline.md)。P1 的 27 张主图、三张标准档对照、取景和硬件测试见[评审记录](../../../benchmarks/cad-architecture-pilot/evidence/h1.md)。硬件抽测 P95 约 17 ms。

**Resume**　新会话先读本页状态、第 9 节和最新记录，再核对 A、B 的工作区及实际组件版本。当前停在 P2.2 评审，详见 9.7。

**首轮差异与风险**　主图固定镜头，保留原模板基准照明并为样本补中性材质。预设使用实验业务入口，未注册生产组件。接触阴影使用贴片，未做全屏 GTAO。叶片外伸、抗锯齿与夜间漏光风险见评审记录。实测仅针对本机，外部目标机、P3 授权图纸与商业许可仍未确认。

## 9. P2 详细计划

**目标**　将 H1 认可的三套实验场景变成由正式组件生成、可编辑、可离线重建的工程。文字和建筑 JSON 共用同一装配流程。H2 同时验收视觉、实际编辑和跨项目测试证据。

**最小联调单元**　一层、一块楼板、一面有洞的墙、一扇门、两把同款椅子。移动并改色其中一把，切换日夜，再离线回写重建。确认门洞对齐、另一把椅子不变、修改没有丢失。先排除接口风险，再扩至平层、复式和工作室。

**边界**　不解析图纸，不引入第二个 Skill、渲染器或编辑器。不做自由改墙、自动户型重排、任意剖切、新地图主题或全局后处理改造。既有工程不批量升级。H1 的 45 个冻结文件只读。商业许可核查继续跟踪，不承诺本阶段可发布。

### 9.1 Research 与设计选择

| 核查事实 | 设计决定 |
|---|---|
| A 的 scene-profile.ts 以 BUSINESS_REGISTRARS 统一注册运行与编辑工厂，缺失工厂会报错 | 仅启用建筑的生成工程增加 architecture 分组，用 params.kind 区分物件 |
| SceneNode 支持 id、parentId、变换和 params，更新整块替换 params。类型注释称世界坐标，SceneEngine 实际将对象挂到父节点后写 position | 首先验证父子变换、拾取与反向保存。只由适配器转换，不全局改变现有坐标语义 |
| B 的 Wall 接受三维中心线、宽高、分段二维洞口和单个 material | 每面可编辑墙一个实例。蓝色墙顶另设材质槽，沿用 Wall 几何，不另写挖洞算法 |
| P1 按材质合批，运行对象 ID 只在当前页面有效 | 按可编辑对象建树，建筑与楼层作容器。门、窗、墙、楼板、楼梯、栏杆、家具独立拾取。仅合并单物件内部细件 |
| SaveService 已有 scene3d-scene 与 scene3d-changes | 完整导入、变更回写分别验证，不新增保存格式 |

整栋楼单节点无法自然拾取家具，过细拆件又会增加编辑负担。采用物件级节点和具名材质槽，先保证编辑正确，再用测量结果决定是否进一步合批。

### 9.2 两个项目分别交付什么

均为拟议路径。A 除 benchmarks 外相对 skills/generate-3d-scene/，B 相对 D:/cyc/project/octo/test/3d-components。每次写入前核对活动项目、基线与范围。

| 负责人 | 文件 | 交付物 |
|---|---|---|
| B | src/architecture/types.ts、validate.ts、index.ts | 中立数据规范、校验、公共入口与版本号。Node 导入校验器不访问 DOM |
| B | src/architecture/create-part.ts、parts/wall.ts、slab.ts、opening.ts、stair.ts、railing.ts、furniture.ts（均在 architecture 下，部件放入 parts） | 封装 Wall，提供楼板梯井、门窗、楼梯、栏杆，以及样例所需桌椅、沙发、床、柜、灯具、植物。只输出局部几何和材质槽 |
| B | package.json、vite.config.ts、tests/architecture-contract.mjs、tests/architecture-geometry.mjs、docs/components/architecture/ | 新增 @a3d/a3d-components/architecture 独立入口、类型、示例与测试。保留 core 和 map。检查 ESM、CJS、类型解析和 Three.js 单实例 |
| A | SKILL.md、references/architecture.md、references/scene-design-examples/README.md | 文字先生成结构数据，再与 JSON 走同一校验。区分地图、普通场景和建筑。图纸输入提示 P3 尚未支持 |
| A | scripts/enable-architecture.mjs、extensions/architecture/ 下的 adapter.ts、handler.ts、presentation.ts | 生成时按需注入、重复启用幂等。复用 scripts/sync-components.mjs 的预览与审核流程 |
| A | styles/architectural-white/presets.json、guide.md | 固化 H1 日夜风格、材质角色、灯具规则、取景和质量档。生成工程保存版本及参数快照 |
| A | 生成工程 src/3d/scene-profile.ts、src/3d/components/architecture/、public/data/scene.json | 注册业务工厂、外观及场景节点。优先复用模板引擎，不在普通工程静态引入建筑包 |
| A | template/src/editor/Bridge.ts、SaveService.ts、MaterialSection.vue | 先验证现有能力。确有缺口才按建筑节点补操作约束、槽位选择、保存与恢复。保留普通场景行为 |
| A | benchmarks/cad-architecture-p2/ 下的 fixtures/、projects/、evidence/、index.html | 固定输入、版本清单、工程、H1/H2 同视角对比、编辑证据与测试报告 |

### 9.3 接口契约

B 拥有 BuildingDocument v1 及校验器。A 调用 B，B 不导入 SceneData、Vue 或 Skill。以下为拟议签名和约束，不包含实现。

| 数据 | 语义与失败规则 |
|---|---|
| BuildingDocument | schemaVersion 为 1，id、unit、levels、elements 必填。米制、右手坐标、Y 向上、XZ 地面、弧度。标记输入来源和推断值。拒绝未知主版本 |
| Level | id、名称、elevation、height。标高相对建筑原点，层高为正。楼层负责一次竖向偏移，物件使用楼层局部坐标 |
| Element | id、levelId、kind、局部 position 与 rotation、几何参数、可选材质覆盖。不得按数组下标或运行时 UUID 重新编号。拒绝重复 ID、孤立引用和非有限数 |
| Wall / Opening | 墙为局部三维中心线、width、height、close。开口记录 id、wallId、零起始 segment、沿段偏移、洞底高度、净宽高和类型。同一记录派生分段二维洞口与门窗姿态。跨转角、超界、重叠及圆弧歧义返回错误 |
| Slab / Stair / Railing | 外轮廓及洞口是局部 XZ 闭环，厚度向下。楼梯引用起止楼层、梯井、宽度、步数和行程，栏杆沿边界。拒绝自交、梯井封堵和负尺寸 |
| Furniture | 类型、长宽高、局部姿态。允许移动和绕 Y 旋转。未知类型给出诊断，不静默替换 |
| Diagnostic | severity、code、elementId、fieldPath、message 和修复建议。错误阻断写入并保留上次有效工程，警告列出来源和采用的假设 |

| 负责人及拟议签名 | 输入输出责任 |
|---|---|
| B · validateBuilding(input: unknown): ValidationResult | 成功返回规范化文档和警告，失败返回错误清单，不修改输入 |
| B · resolveParts(document: BuildingDocument): ResolvedPart[] | 解析引用，输出可序列化物件描述。墙含已解析洞口，门窗含派生姿态 |
| B · createPart(part: ResolvedPart, options: PartOptions): PartHandle | 返回局部根对象、具名材质槽、局部边界及幂等 dispose。B 释放自有几何和默认材质，A 管理外部共享材质 |
| A · toArchitectureNodes(document: BuildingDocument, options: ImportOptions): SceneNode[] | 调用 B，映射建筑、楼层和物件，校验通过后整体写入 architecture 分组 |
| A · registerArchitectureHandler(sceneEngine: SceneEngine): void | 绑定工厂校验、创建、更新和释放。外观原地更新，几何变化仅重建受影响物件，删除只释放一次 |
| A · resolveArchitectureStyle(input: StyleRequest, bounds: VisibleBounds, viewport: Viewport): Presentation | 输入含预设版本、日夜、画质及宿主模式。输出材质、灯光、阴影、环境与镜头建议。空边界报错 |
| A · applyArchitectureStyle(handle: SceneHandle, presentation: Presentation): void | 应用差量并请求重绘。只在首次进入或显式复位时调整镜头。重复切换不增加灯具 |

**持久化约束**

1. 初次导入依据 BuildingDocument。生成后以工程 scene.json 为编辑依据。输入快照只供追溯，打开或切换日夜不能重新导入。再次导入先列新增、删除及用户覆盖冲突，首版不自动合并。
2. 节点键按建筑 ID、种类、源 ID 无碰撞编码。变换只写节点，几何写 params，墙和门窗均挂楼层并以 wallId 关联。建筑根保存风格版本、模式和画质。更新 params 须先合并完整对象。
3. 延续地板、墙顶、墙面、玻璃、木材、织物、金属、绿植、灯罩、地毯十个角色。以对象 ID 和槽名定位覆盖。手改优先于明确请求、预设、默认值，重置仅清理指定覆盖，不能连带改色。
4. 真实地图仅应用局部外观，不接管相机和环境。切层与日夜切换保留手动镜头。离线工程不读取开发机源目录。
5. 编辑器和写入端均限制独立拖门、移墙或任意缩放。开发保存检查 scene.json，离线完整导入核对 sourceId，变更包核对 before 后回写重建。冲突保留原文件。

### 9.4 执行顺序和退出条件

仅 P2.1 和 P2.2 已获授权。以下勾选表示本地工程完成，人工验收独立记录。

- [x] **P2.1 契约与依赖**　B 固定文档、校验器、正反例和包导出。A 在隔离副本检查同步清单、Node 装配、浏览器解析，记录包哈希和 Three.js 实际来源。用带偏移和旋转的父对象验证坐标。T01、T02 通过且无同步越界才放行。
- [x] **P2.2 单层往返**　B 完成墙、矩形洞口、门、楼板与椅子。A 注入工厂并接通单物件改色、移动、日夜切换和保存。T03–T05 通过，交付操作录像和重建前后数据。
- [x] **P2.3 扩展建筑**　B 补窗、斜墙、闭合墙、圆角直段开口、楼梯、梯井、栏杆和家具。A 重建三份结构化输入，接通楼层显隐、诊断和局部更新。T06 通过，正式工程不直接加载 P1 实验网格。
- [x] **P2.4 正式风格**　A 迁移 H1 日夜、角色、灯具、边界及画质规则，打通文字与 JSON。B 只修复几何及槽位。T07、T08 按 9.8 的验证范围通过，三套样例均从空工程生成。
- [x] **P2.4R 视觉还原**　见第 10 节。先恢复 H1 的细节和层次，保留 P2 结构与编辑能力，用户看图后再决定是否进入 P2.5。
- [ ] **P2.5 回归与 H2**　完成 T09、T10，提交对照页、可编辑样例、离线包和逐项结果。进入 Review 后等待用户完成 T11。失败回到相应单元，不擅自进入 P3。
- [ ] **P2.6 正式集成与工程治理**　按第 11 节分五步解决入库、代码检查、模板兼容、正式同步和从零验收。保留 P2.5 的实测结论。

### 9.5 Done Contract 与验收证据

以下为拟议 P2 验收值。H1 的 17 ms 仅是历史观察。每项记录输入、版本、期望、实测、证据路径与复测结果。证据缺失标为未测。

| 编号 | 操作与通过标准 | 证据 |
|---|---|---|
| T01 契约 | 两端加载同一 v1 样本。重排元素后 ID 不变。重复 ID、缺楼层、非法数值、开口越界、重叠和未知版本均定位到字段且不改原工程 | 契约结果、错误清单 |
| T02 变换 | 建筑平移并绕 Y 旋转 90°，地面为 0，楼层标高 3 m，子节点局部高度 0.5 m，世界高度应为 3.5 m。水平位置用独立矩阵比对，重开误差 ≤ 1 mm | 世界坐标表与拾取 ID |
| T03 几何 | 长 6 m、高 3 m、厚 0.2 m 的墙，距起点 2 m 开 0.9 × 2.1 m 的门。仅对墙体射线检测，洞内穿透，两侧与过梁命中，门框偏差 ≤ 1 mm | 射线断言和正视图 |
| T04 编辑 | 鼠标选椅子、移动、旋转、单槽改色，切换昼夜和楼层后保留。第二把同款椅子不变。单独拖门被拒绝 | 操作录像、节点和槽位差异 |
| T05 保存 | 开发保存重开、完整导入、离线变更回写重建均保留 ID、姿态、颜色、模式。错 sourceId 和 before 冲突均不覆盖 | 原文件、变更包、重建对照 |
| T06 多层 | 三套样例逐层核对物件、标高和开口。复式楼梯首末高度误差 ≤ 1 mm，楼板避让梯井，下层可单独查看。无堵门、重复墙和明显穿插 | 构件清单、逐层图与剖视 |
| T07 风格 | 三场景 × 三视角 × 基准、日、夜共 27 张 1440 × 960 图，另附三张标准档。锁定 H1 镜头和截图后端，逐项解释几何与外观差异。另测自动取景，不用改镜头掩盖差异 | H1/H2 拖动对照页、镜头记录 |
| T08 输入 | 一份带尺寸的文字需求和等价 JSON 生成相同关键空间关系，缺信息列出假设。普通工程、禁用组件、地图组合各跑一例，地图保留自身灯光和镜头 | 输入、规范化数据、场景摘要 |
| T09 工程 | B 跑 lint、build、组件测试和导出检查。A 验证同步预览、重复启用、模板 check 与 build、生成工程 build-offline。断网打开建筑场景无缺资源及脚本异常，普通工程不附带建筑专用模块 | 构建日志、网络与包体清单 |
| T10 性能 | Iris Xe、1080p，工作室日间高、夜间高、夜间标准各三轮，每轮 90 步拖动，逐轮 P95 ≤ 33 ms。另做 20 次创建、切换、销毁，预热后灯具、监听器、几何与纹理无持续增长 | 帧间隔、设备与资源计数 |
| T11 人工 H2 | 用户确认三种空间的日夜外观无不可接受退化，并验证选取、改材质、切层与重开。工程测试不替代人工结论 | 用户原话、日期和修订项 |

### 9.6 风险、回退与续接

- 同步预览若涉及无关模块、地图或已有本地修改，先隔离差异。未确认前不扩大同步，不发布 npm 包、不提交或推送。
- 坐标错位先修适配层并回跑 T02–T06。开洞失败保留诊断和上次有效版本，禁止用假洞替代。材质异常核对槽位、覆盖优先级和释放责任。性能不足先优化物件内部合批，保留编辑粒度。
- 回退依据实施前的组件包、同步清单、工程副本和场景快照，仅撤回自有改动，保留用户数据。每个单元回写实际文件、验证、偏差和余留风险。H2 结果独立保存，不覆写 H1。
- **计划复核**　最早的集成风险为父子变换、组件包同步和材质覆盖持久化，已安排到 P2.1–P2.2。正式导出、编辑器适配范围与性能仍待实施验证。

### 9.7 P2.1–P2.2 执行与评审

**批准**　用户明确 Plan Approved，允许修改两个项目，完成单层往返后停下。A 基线 bc28136，B 基线 a06ab58。未提交、未发布。H1 清单 45 项复核无变更。

| Review Matrix | 结论和依据 |
|---|---|
| 目标与范围 | A 增加可选 extensions/architecture 与 scripts/enable-architecture.mjs，B 增加 src/architecture、构建子入口和契约及几何测试。只实现直墙、矩形门洞、门、矩形板与椅子，未扩展至 P2.3 |
| 实现与计划 | 采用本地打包隔离联调，未应用全库同步。模板原件不动，按需在生成副本注入编辑面板和权限限制。单层仅通过面板步进平移与绕 Y 旋转，结构不挂通用手柄 |
| 验证与质量 | [T01–T05](../../../benchmarks/cad-architecture-p2/evidence/verification.md) 均通过。浏览器实测两版编辑页、预览、录像解码和开发重开。开发服务 404 限于 favicon.ico。BVH 有弃用告警 |

**Plan-Execution Diff**　首次建树须由工厂应用局部变换，增量调整由引擎执行。生成时显式写入根节点 parentId 和阴影默认值，确保离线 before 核验通过。B 的最小部件集中在 create-part.ts。A 用 adapter.mjs 在 Node 侧组织数据，复用模板资源释放和 SaveService，不新增持久化协议。回写脚本仅适用本样例，未验证系统剪贴板。

**阻塞与回退**　sync-components 全量预检因 3 项既有地图登记哈希不符停止，详见[预检证据](../../../benchmarks/cad-architecture-p2/evidence/sync-mismatch.json)。保留现有地图及生产 vendor。当前仅隔离工程可用本轮归档，正式同步仍需单独处理。若需回退，停用建筑扩展、保留本次用户编辑与证据，按变更清单恢复新增入口，不能覆盖其他在途修改。

**Overall Verdict / Resume**　阶段工程测试通过，人工验收待定。下次先读取本节和验收意见。未获新授权不得进入 P2.3、修订地图入库记录、发布组件或修改既有客户工程。

### 9.8 P2.3–P2.4 执行与评审

**Approval / Execute Log**　用户确认 P2.1、P2.2 验收通过，并批准两个项目实施 P2.3、P2.4。沿用原工作区与本地隔离组件包。未覆盖单层工程，H1 冻结的 45 个文件哈希一致。

| Review Matrix | 结果 |
|---|---|
| A | generate-3d-scene 的 extensions/architecture 增加样式应用、灯位、文本入口和楼层编辑，styles/architectural-white 持有预设。启用脚本按需注入模板副本，单一 Skill 不变 |
| B | src/architecture 的 types、validate、create-part、structure、furniture 实现构件及槽位。tests/architecture-multilevel.mjs 核对斜墙、圆角、窗洞和梯井。构建、类型及几何回归通过，范围内 lint 仍有 12 条警告 |
| T06–T07 | 三套离线工程构建通过。30 组同镜头图片、默认取景、分层与楼梯侧视、编辑器局部修改见[验收记录](../../../benchmarks/cad-architecture-p2/visual/review.md)。视觉取舍待用户判断 |
| T08 | 一份受限中文句式与 JSON 等价，缺必要尺寸时拒绝，补充值列出假设。普通及无组件工程检查初始化。地图以模拟宿主验证局部更新边界，未做真实底图端到端联调 |

**Plan-Execution Diff**　拟议样式函数拆为 presentation、installPresentation 和 changeStyle，镜头计算在可见对象就绪后执行。文字通用理解由 Skill 负责。未处理旧地图同步记录，未发布组件，不自动替换已有工程依赖。

**Overall Verdict / Resume**　工程检查完成，停在 H2 视觉验收。等待用户反馈，未执行 P2.5。

<a id="p24r"></a>

## 10. P2.4R 视觉还原详细计划

### 10.1 Research · 目标与证据

用户反馈「我怎么感觉之前的视觉效果更好一些」。H1 是已认可的视觉参照，P2.4 是功能和回退基线。验收看新生成的三维工程在相同镜头和自由旋转下能否达到 H1 的精致度，同时保留真实洞口、可编辑物件和多层结构。H2 最终验收仍在 P2.5。

| 对照部位 | 已核实的实现差异 | 仍需验证的原因 |
|---|---|---|
| 单层客厅 | A 的 benchmarks/cad-architecture-pilot/pilot/model.ts 使用圆角盒、16 排地板和地毯饰线。B 的 create-part.ts 以普通盒体和楼板构造为主 | 圆角、缝隙、接触影各自对悬浮感的影响 |
| 复式 | P2 有按标高重建的踏步、梯井和楼层遮挡，几何与实验场景不同 | 分层时接触影是否随层移除，床头暖光和下层暗部是否丢失细节 |
| 办公 | P2 使用独立桌椅、显示器与绿植，A 依据槽名生成边线。B 默认材质粗糙度 0.78 | 远景轮廓、玻璃反射、叶片密度和工位下方阴影的相对影响 |

**Innovate**　单调曝光无法补回造型。直接加载 P1 组合网格会破坏可编辑粒度。选用 B 恢复局部几何、A 还原材质及光影的方案。按变量留图，一项无收益就撤回该项。禁止按样例 ID 写特例、替换截图、改镜头遮瑕或移除真实窗洞。沿用一个 Skill 和原模板，不新增渲染器、CAD 解析器、第三方资产或全库同步。

### 10.2 R0 · 冻结与单变量对照

下文 A 路径前缀 S 为 skills/generate-3d-scene，V 为 benchmarks/cad-architecture-p2/visual，R 为新目录 benchmarks/cad-architecture-p2/visual-restore。B 路径均相对 3d-components。

- [x] 核对两仓 HEAD、暂存区及工作区，记录本次触及文件的初始内容和包哈希至 R/evidence/baseline.json。复核 H1 的 evidence/h1-freeze.json 全部 45 项。冻结 V 的 fixtures、预设、截图、镜头和离线工程摘要，现有目录只读。
- [x] 在 R/prepare.mjs、R/capture.cjs 延用 V 的初始化、离线构建及相机记录。先重放旧版单层日间室内和复式夜间总览，记录浏览器、显卡后端、视口、像素比及阴影档位。若重放亮度不稳定，先检查环境、灯具、首帧与加载完成状态，禁止挑选最好看的一帧。
- [x] 固定三个关键镜头，依次保存原 P2.4、仅几何、几何加材质、再加光影四版。每轮只改变指定因素，记录差异及保留理由。单层先行，确认分缝、沙发和接地感有改善且编辑未损坏后再扩至复式和办公。若无改善，停在对应步骤定位。

### 10.3 R1 · B 先交付可复用的几何

- [x] B1 在 src/architecture/types.ts、src/architecture/create-part.ts 按 §4.4 扩展选项。核对 src/architecture/index.ts 的类型导出。新增 makeRoundedBox(size: [number, number, number], radius: number): BufferGeometry，半径限制在最小边的一半以内，零半径回退普通盒。仅对可见软包和需要倒角的边缘使用。
- [x] B2 在 src/architecture/furniture.ts 将 furnish(p: Furniture, root: Group, box: MakeBox, material: (slot: string, color: number) => MeshStandardMaterial, detail?: PartOptions['detail']): void 扩展为可选精细造型。先恢复沙发扶手、坐背垫分层和地毯边线，再补床品、椅背、桌边、显示器支架、花盆口沿与不同倾角的叶片。保持输入外包尺寸、落地基准和旋转中心，使用确定性分布，不随刷新变化。
- [x] B3 在 src/architecture/create-part.ts 与 src/architecture/structure.ts 增加 floorStrips(slab: Slab, pitch: number, gap: number): Array<{x: number; z: number; width: number; depth: number}>。以 H1 住宅板宽和约 9 mm 缝隙为参照按实际进深排布。先与有效楼板求交，跨梯井处分段，侧面收边。保留承重面和完成面标高，避免共面闪烁、遮挡踏步或生成独立可选地板条。
- [x] B4 在 tests/architecture-detail.mjs 覆盖 basic 兼容、两种尺寸、旋转、带井楼板、槽位、重复释放和外部材质所有权。复跑 tests/architecture-contract.mjs、tests/architecture-geometry.mjs、tests/architecture-multilevel.mjs。用 V/fixtures 复核 16 级踏步净空与 2.88 m 标高，误差 ≤ 1 mm。记录构件三角面、绘制调用估算及包入口，构建并隔离打包到 R/fixtures。失败不切换 A 的包。

### 10.4 R2 · A 接入并恢复视觉

- [x] A1 在 S/scripts/enable-architecture.mjs 校验本地包能力，用同一小型沙发探针验证 refined 生效。S/extensions/architecture/adapter.mjs 为新工程记录风格版本 2，S/extensions/architecture/handler.ts 从物件参数读取 detail 并传给 B。无版本或旧版保持原行为，不覆盖旧工程或手改数据。精细造型与运行时画质独立，切档不重建家具。
- [x] A2 在 S/styles/architectural-white/presets.json、guide.md 定义十个角色的颜色、粗糙度、金属度及玻璃透明参数，逐项对照 P1 的 model.ts 和 main.ts。在 S/extensions/architecture/presentation.ts 增加 applyRole(material: MeshStandardMaterial, role: string, mode: Mode, overrideColor?: string): void。先恢复墙面冷暖、浅木与织物区分，再对照玻璃、蓝边和灯罩。保留 seat 自定义色及外部材质所有权，切换时从预设绝对值重新计算。
- [x] A3 在 S/extensions/architecture/lighting.ts 保持 presentation(mode: Mode, quality: Quality, nodes: SceneNode[], preset: typeof import('./presets.json')): TreeSceneFragment。固定几何和材质，分别检查主光投影、环境光、夜间灯位与衰减。逐项比对日间墙面亮部、夜间灯罩及桌下暗部，避免用整体提亮掩盖局部问题。
- [x] A4 在 S/extensions/architecture/presentation.ts 保留 installPresentation(handle: SceneHandle): void 与 changeStyle(handle: SceneHandle, mode: Mode, quality: Quality, levelId?: string): void。按支撑面校准地毯上茶几、沙发、墙脚及二层家具的接触阴影，避免双影和穿板。轮廓排除软包细分边、内部拼缝和辅助网格。辅助对象跟随物件与楼层，不参与拾取、取景或保存，销毁时释放。地图不写全局光照和相机。
- [x] A5 使用 R/prepare.mjs 从三个空模板生成独立工程，复用 V/fixtures 的原始尺寸、布局和灯位。若缺失信息确需调整，先记录与原数据差异并另做一轮同镜头验证。运行原 build-offline.mjs，断网打开预览与编辑器。不得引用 P1 运行时代码。

### 10.5 R3 · 怎么验收

**交付入口**　R/index.html 默认左 H1、右还原版，允许切换原 P2.4、拖动分界、查看原图、默认视角、局部放大和自由旋转。R/check.cjs 校验资源与交互，R/evidence/review.md 逐项记录预期、实际、证据链接、偏差和处理。执行结果见 10.7。

| 编号 | 检查方法 | 通过条件 |
|---|---|---|
| R01 公平对照 | H1 的 3 场景 × 总览、室内、俯视 × 基准、日、夜，加各场景标准档夜间总览。1440 × 960，同 Chromium、SwiftShader、像素比和 H1 pose | 30 组都可在三版间切换，位置、目标和视场角逐项偏差 ≤ 0.001。另附 3 张自动取景图，无裁切。交互自由旋转检查背面与近景 |
| R02 单层 | 日间室内放大沙发、茶几和窗边，俯视看地板，夜间看餐区 | 坐垫扶手圆润分层，板缝有节奏且不闪，毯边可辨，茶几落地，厨房真窗保留，阴影不成黑块 |
| R03 复式 | 总览、楼梯侧视、仅一层、仅二层及夜间床头 | 楼梯不断级，梯井无铺装跨越，隐藏层无残影或漏光。床品、玻璃与栏杆可分辨，暖光保留暗部层次 |
| R04 办公 | 日间室内、俯视及高低两档夜景，旋转看成排工位 | 椅背、支架和桌脚可辨，玻璃后物件清晰，绿植有体积。无密集黑边、闪烁或悬浮，标准档不丢主要造型 |
| R05 功能 | 复跑 T06–T08，实测选择椅子、改色、移动 0.25 m、旋转 15°、切层、换日夜和画质、保存重开 | 原 49/42/75 个物件 ID 与层级稳定。变换和手改色保留，结构仍锁定，切换不跳镜头，地图宿主全局配置不变。模拟与实图证据分列 |
| R06 成本 | 对照旧版记录三角面、调用数、包体、加载时间及重复切换资源数。在 Iris Xe 可用时按 T10 做办公夜景预检 | 无持续资源增长。若 P95 超过 33 ms，先减少隐藏细分、物件内合并同材质几何，再复拍。硬件不可用则明确未测，不能用软件截图推断帧率。完整 T09、T10 留在 P2.5 |
| R07 人工判断 | 逐场景分别给日间、夜间标记「达到 H1 / 更好 / 仍退步」，记录用户原话、镜头和差异 | 六项均获用户认可才通过视觉还原。任何一项退步，回到对应 B 或 A 步骤，复拍受影响组并检查其余场景。图片数量、像素相似度和自动测试均不能代替用户判断 |

### 10.6 Checkpoint / Reverse Sync / Resume

- **计划复核**　R0 固定参照，B1–B4 先验证契约，A1–A5 接入，R01–R06 留证，R07 停下交用户判断。最需防范的是新增几何堵住梯井、材质覆盖丢失和细分引起卡顿。本段为计划时检查点，后续执行见 10.7。
- **回退**　以 R0 的文件快照、旧包和工程为依据。造型问题回退对应物件的 detail，材质问题独立回退预设，跨项目不兼容时恢复匹配包和版本。只撤回本轮引入的差异，保留用户暂存和未提交改动。冻结目录、生产 vendor、地图入库记录均不动。
- **续接**　本节计划已获用户明确 Plan Approved。逐步回写实际文件、证据、失败与修订，结束时补 Review Matrix、Plan-Execution Diff、Overall Verdict。未授权 P2.5、提交、推送或发布。

### 10.7 P2.4R 执行与评审 · 2026-12-22

**Approval / Execute Log**　用户明确 Plan Approved，允许两个项目执行 P2.4R 后停止。初始状态见 [R0 记录](../../../benchmarks/cad-architecture-p2/visual-restore/evidence/baseline.json)。H1 45 项核对通过，原 P2.4 工程、输入、图片等 80 项复核无变化。三套新工程位于 visual-restore/projects。未提交、未发布、未替换生产组件包。

| Review Matrix | 结果 |
|---|---|
| 目标与实现 | B 的 types、create-part、furniture、structure 实现可选精细构件和楼板裁切，新增 tests/architecture-detail.mjs。A 的 enable-architecture、adapter、handler 与预设 v2 选择精细几何，presentation 和 lighting 管理角色、辅助阴影、轮廓与灯光。模板原件未变 |
| 视觉证据 | [分步实验](../../../benchmarks/cad-architecture-p2/visual-restore/stages.html)隔离几何、表面和光影。R01 用 30 组 H1 镜头分别比对 H1 和 P2.4。R02–R04 的日夜、默认取景、分层和侧视已提供，视觉结论交用户判断 |
| 功能与资源 | R05 核对原始节点与布局、编辑后导出和重开导入。R06 首轮发现纹理随切换增长，替换主灯后释放原阴影贴图，六轮稳定。Iris Xe 办公夜景三轮 P95 均约 16.8 ms。详见[评审](../../../benchmarks/cad-architecture-p2/visual-restore/review.md) |

**Plan-Execution Diff**　旧版和 H1 默认粗糙度均为 0.78。决定保留 H1 主光、环境和灯位，按材质角色细调反射，主要恢复几何、接触影和边线。为了保留 P2 的真实开口、楼梯及编辑结构，场景并非逐像素复刻。地板缝隙采用实际几何，成本增加。B 修改文件 lint 仍有 13 条警告。地图使用模拟宿主，尚未验证真实底图。完整 T09–T11 保留在 P2.5。

**Overall Verdict / Resume**　R01–R06 工程检查及预检完成，R07 未判定。P2.4R 总任务勾选保留至用户验收。下一步只记录用户对单层、复式、办公日夜六项的判断与具体修订位置。未获新授权不进入 P2.5。

### 10.8 P2.4R 复验 · 墙面错误描边

用户授权修复床头墙斜线并检查其余场景。已复现厨房开窗后同面三角形边分段不一致。计划在 A 的建筑扩展提取闭合墙体真实折边，保留窗、门、转角与墙顶，不改 B 实体、相机、光照或布局。保存修复前截图；用直墙、斜墙、圆角闭合墙、三套工程和离线回读验证，停在 R07。

**Execute / Review**　A 新增 extensions/architecture/wall-edges.ts 并由 presentation.ts 和启用脚本接入。针对闭合墙体先拆分公共边，再保留真实折角，排除门槛处反向共面碎片。B 墙体无需修改。原始登记的 24 面墙均复查，单层异常斜线段由 31 降至 0，复式及办公保持 0。直墙门洞、斜墙门洞与圆角闭合墙门窗通过，直墙和斜墙另验折边总长度。见[几何结果](../../../benchmarks/cad-architecture-p2/visual-restore/evidence/outline.log)及[局部前后对照](../../../benchmarks/cad-architecture-p2/visual-restore/evidence/outline-detail.png)。

**Plan-Execution Diff / Overall Verdict**　三套离线工程已重建，36 张截图对应的相机、节点数、楼层与渲染统计保持一致。[90 组参照及编辑器回读](../../../benchmarks/cad-architecture-p2/visual-restore/evidence/outline-check.log)通过。旧参照保留作为历史，未重新做完整性能测试。等待用户重新视觉验收，未进入 P2.5。

### 10.9 P2.5 执行与评审 · H2

**Approval / Execute Log**　用户原话「可以，P2.4R 视觉验收通过。Plan Approved，继续执行 P2.5，两个项目都可以修改，完成后停下来让我验收。」R07 通过。A 在 benchmarks/cad-architecture-p2/h2 交付[验收页](../../../benchmarks/cad-architecture-p2/h2/index.html)、[离线包](../../../benchmarks/cad-architecture-p2/h2/H2-offline.zip)与测试脚本。B 修正四份 tests/architecture-*.mjs 测试的规则错误并回归。未提交、未推送、未发布。

| Review Matrix | 结果 |
|---|---|
| T09 工程 | 部分通过。组件构建、双入口、四套测试、建筑范围 lint、模板构建、重复启用、三套离线重建、断网编辑回读和解压通过。全库 lint、模板 check 与地图同步预览失败，详见[逐项记录](../../../benchmarks/cad-architecture-p2/h2/review.md) |
| T10 性能 | Iris Xe 1080p 办公场景三档九轮 P95 16.8–16.9 ms。空白宿主预热后 20 轮资源计数稳定，销毁后渲染器报告 4 个纹理，未持续增加 |
| T11 人工 | 三套运行产物与上次视觉验收一致。等待用户确认外观及编辑、切层和重开导入体验 |

**Plan-Execution Diff**　全库同步因 3 个地图文件与入库哈希不符而止步预览，沿用已验收本地包。未修改无关地图、模板或全局检查规则。原计划的完整工程门槛尚未满足，P2.5 总项保持未勾选。

**Overall Verdict / Resume**　停在 H2，下一步回写人工验收结论和未通过检查的处理决定。未进入 P3。

<a id="p26"></a>

## 11. P2.6 正式集成与工程治理

### 11.1 Research · 最终目标与证据

用户选择完整五阶段方案。最终在干净目录只使用正式 generate-3d-scene、其自带模板和正式 vendor，输入三份建筑数据，生成可旋转、可编辑、可离线重开的单层住宅、复式住宅和办公空间。已有地图和普通场景继续可用。保留单一 Skill，B 提供构件，A 管理视觉与生成流程。正式集成指本地仓库内的 Skill 交付，不含 npm 发布、Git 提交或推送、客户工程升级，也不包含 P3 的图纸解析。

| 已知事实 | 本阶段的处理依据 |
|---|---|
| [P2.5 记录](../../../benchmarks/cad-architecture-p2/h2/review.md)使用本地隔离包，12 个运行文件与 P2.4R 一致 | 可用作视觉与行为参照，不能证明正式 vendor 可用。两个包均名为 0.1.1，现有正式包缺 ./architecture |
| [地图差异](../../../benchmarks/cad-architecture-p2/h2/evidence/map-hashes.log)涉及三个文件。当前工作区与 HEAD 经换行处理后相符，HEAD 与本地远程跟踪引用相符 | 未证明换仓库导致问题，也未证明业务代码被改坏。仅有摘要无法推导原文。核实来源后再判断 |
| [B 全量分类](../../../benchmarks/cad-architecture-p2/h2/evidence/b-lint-final.log.json)记录 312,546 个错误，其中 dist-docs 占 303,624 个 | 去掉该项后基线仍有 8,922 个错误。建筑源码和四份测试已有 0 错误、88 警告的范围基线 |
| [A 模板检查](../../../benchmarks/cad-architecture-p2/h2/evidence/template-check.log)记录 683 个错误、859 个警告，另有 88 个文件格式不合规 | 类型和构建已通过。enable-architecture.mjs 与 enable-map.mjs 使用源码文本匹配，直接批量格式化可能破坏注入 |

**Innovate / 选型**　继续复制临时包会使正式生成路径无法验收。全库一次性自动修复会混入地图源码、构建产物与无关改动。选择先确认来源和检查范围，再分批规范模板，最后通过既有同步工具接入。全量结果和本次改动范围结果分别报告，不通过关闭规则、销毁旧证据或直接覆盖摘要换取通过。

**路径与职责**　A 为 D:/cyc/project/octo/test/ai-for-design，B 为 D:/cyc/project/octo/test/3d-components。下文 S 相对 A 指 skills/generate-3d-scene，T 指 S/template，E 指 A 的 benchmarks/cad-architecture-p26。E 为拟建验收目录，本轮不创建。所有脚本名、路径和接口均为计划条目，标为新增的文件尚未实现。

### 11.2 Checkpoint · 顺序、授权与回退

| 执行顺序 | 退出条件 | 失败后的可继续范围 |
|---|---|---|
| P2.6.1 地图来源 | G1 有可追溯的正确版本，正式完整性检查通过 | 未确定来源时停止入库写入，仍可做 P2.6.2 非地图部分和 P2.6.3 |
| P2.6.2 B 代码治理 | G2 检查范围可信、改动范围无错误、历史欠项分类 | 无关历史错误单列，影响本次导出的错误必须处理 |
| P2.6.3 A 模板治理 | G3 原模板 check、build 与注入矩阵通过 | 可做只读同步预览和隔离验证，不切换正式包 |
| P2.6.3R 编辑器统一 | G3R 工程验证及人工验收 | 保留原 G3 证据，解决回归后重测 |
| P2.6.4 正式同步 | G1–G3 和 G3R 都满足，G4 完整预演和正式安装通过 | 保留原 vendor，记录阻断点，禁止用临时包代替正式结果 |
| P2.6.5 从零验收 | G5 自动验证完成，交用户人工复验 | 按故障归属回到前一步，保留原对照，停在 P2.6 |

- [x] **执行前**　按批准范围记录 active_project、active_workdir、分支、HEAD、暂存及未暂存清单、Node/npm/Git 版本、换行配置和目标文件初始摘要。纳入未跟踪的建筑源码，按文件保留恢复副本。P1、P2.4R 和 H2 已交付内容只读。
- [ ] **每步后**　在 E/evidence/p26-N 下保存实际命令、输入、环境、退出码、检查结果及差异；本节回写改动、通过项、未测项、失败和处置。切换仓库时明确提供方与消费方。检查前后变化时剔除时间戳等非语义噪声，但正式包完整性始终核对原始字节。
- [ ] **回退**　只恢复本轮写过且未被他人改动的文件。若写后出现并发修改，先保留冲突副本再处理。不要整库还原、清理未跟踪文件或覆盖既有暂存区。同步回退必须覆盖新建、更新和删除的所有受管文件，保留用户其余修改。

### 11.3 P2.6.1 · 核查地图来源与修复入库

**B · 提供正确版本**

- [x] B1 只读核对 docs/intake/restored-map-suite.json 的全部 owned 项。重点检查 src/map/restored-map-suite/map-experience/ 下的 index.ts、source-engine.d.ts、source-engine.js。逐项保存记录值、工作区原始摘要、Git 索引及 HEAD 内容、属性和行尾；与可找到的原仓库、入库快照、提交及生成来源比对，标明来源可信度。
- [x] B2 将结果分为完全相同、经明确字节转换可与记录匹配、有可审阅的实际内容差异、证据不足。仅能证明当前提交一致时仍列“来源未定”。若原记录正确，恢复经核实的版本。若当前版本为有依据的合法演进，核对入口、声明与引擎配套关系，完成地图回归后通过已有入库流程更新；无可用更新入口时拟新增 scripts/reconcile-map-intake.mjs，默认只读，仅凭审阅过的文件清单和前置摘要更新对应 owned 项，保留其余记录。
- [x] B3 运行 tests/map-contracts.mjs、tests/docs-map-lifecycle.mjs、tests/scan-display-set.mjs 和 npm run build，记录每项实际执行条件。对照地图初始视角、缩放、选择、扫描显示和销毁重建。若需外部底图，区分离线夹具和真实服务证据。无依据的版本选择或地图功能差异需提交用户裁决，不能自动认定当前文件正确。

**A · 校验与诊断**

- [x] A1 在 S/scripts/lib/component-sync.mjs 保持 verifyNative(source: string): Promise<void> 的失败阻断语义。拟新增 inspectNative(source: string): Promise<NativeIssue[]>，每条包含 path、expected、actual、reason 和可选 evidence。一次列齐不匹配项，区分缺失、可验证的 LF/CRLF 或 BOM 差异、未知差异。非法路径、链接和无效记录继续拒绝。S/scripts/sync-components.mjs 只负责汇总提示。
- [x] A2 新增 tests/generate-3d-scene/p26-intake.test.mjs。在隔离副本测试原样、LF/CRLF、BOM、真实字符变化、二进制变化、缺失、越界路径和旧记录读取。诊断不得放行原校验失败的文件。仅当复现跨平台问题时，再评估 B 的精确路径 .gitattributes 规则，验证新检出结果；本轮不设计通用哈希迁移或 JSON 重排。

**G1 验收**　生成 E/evidence/p26-1/intake-report.json 和来源说明。B 权属清单全量核验通过，A 预览越过 verifyNative，负例保持拒绝、正式目录零改动。若完整同步在后续构建步骤失败，另列 G4 问题。仍有未知差异时 G1 不通过。

### 11.4 P2.6.2 · B 的 lint 范围与源码治理

**B · 检查与修复**

- [x] B1 保存 npm run lint、目录及规则分类。核对 eslint.config.mjs、package.json、vite.docs.config.mts 和产物来源，确认 dist-docs/ 可由文档构建重建且没有手写源文件后才加入 globalIgnores。保持现有有效规则，禁止用扩大忽略 src/map、tests、scripts 等范围压低数字。
- [x] B2 先验证代表性文件是否实际受检。检查 src/architecture、tests/architecture-*.mjs、每个本轮变更源文件以及打包相关配置。对既有忽略的声明和构建配置，分别用类型检查、导出消费及实际构建兜底。拟在 package.json 增加 lint:architecture 和 lint:report，保留原 lint 全量入口。新增 scripts/report-lint.mjs 的 summarizeLint(results: LintResult[]): LintSummary 按路径、规则、严重度列出错误、警告及相对基线增量。
- [x] B3 分开处理安全格式修复、需要审阅的逻辑规则、无关历史问题。优先修复建筑、受改文件及同步构建链路。禁止对全库直接执行自动修复。地图入库文件如需改动，回到 G1 进行来源和回归核对。每批复跑范围 lint、类型检查和对应测试。
- [x] B4 验证 npm run build、tests/architecture-contract.mjs、architecture-geometry.mjs、architecture-detail.mjs、architecture-multilevel.mjs，最后一项使用三份冻结输入。检查 package.json 与 vite.config.ts 的导出配置、打包清单和声明文件。全量 lint 再运行一次，按同一范围比较增量。

**A · 消费验证**

- [x] A1 不修改 A 的正式模板或 vendor。用 E 中独立消费工程安装 B 的候选包，测试 ESM、CJS 和 TypeScript 对 ./architecture 的三个入口及 PartOptions.detail 的解析，验证 ./core、./map、./map-adapter 未丢失。此包只用于提供方预检，不作为正式生成证据。

**G2 验收**　dist-docs 经证明确为生成物才排除，构建前后均不误扫；受检源文件清单有正反样例。建筑及本次变更范围 0 错误，警告不新增，构建、构件测试与消费检查通过。全量剩余问题按目录、规则、风险和后续归属登记，禁止把范围通过标为全库通过。影响同步、渲染或编辑的新增错误阻断 G4。

### 11.5 P2.6.3 · A 模板规范化与注入兼容

**B · 稳定输入**

- [x] B1 固定 G2 包摘要、入口与同伴依赖。本阶段默认不改 B。若发现导出或类型缺陷，回 G2 修复并重建候选包，重跑已受影响的组合。

**A · 先测注入，再动模板**

- [x] A1 在 T 的干净副本按锁文件安装，记录 npm run typecheck、lint、format:check、check、build 和离线构建。新增 tests/generate-3d-scene/p26-injection.test.mjs，先用原模板捕获基线，列出 S/scripts/init.mjs、enable-components.mjs、enable-map.mjs、enable-architecture.mjs 对源码文本、模板标记和目录的依赖。
- [x] A2 优先处理 T/src/3d/create-scene.ts、src/3d/scene-profile.ts、src/editor/edit-main.ts、EditApp.vue、LayoutGizmo.ts、Bridge.ts、SaveService.ts 及 T/vite.config.ts 的脆弱匹配。拟新增 S/scripts/lib/template-injection.mjs 的 planInjection(files: Record<string,string>, feature: 'architecture' | 'map' | 'components'): InjectionPlan。返回文件、原摘要、拟写内容及诊断。优先复用已有扩展点，必要时使用稳定标记或语法结构定位。保留旧版模板识别，不允许仅靠宽松正则猜位置。
- [x] A3 写入前验证目标唯一、版本兼容、原文件未漂移。重复执行无重复 import、注册或依赖；标记缺失、重复及冲突返回可定位错误并保证不留下半套修改。对注册、编辑器、保存入口做负例。已明确不支持的地图上直接套用独立建筑脚本继续拒绝；地图局部建筑只走现有宿主组合接口。
- [x] A4 依据基线清单，按 T/scripts、T/src/3d、T/src/editor、其余 Vue 和入口文件分批修复。使用 T/eslint.config.mjs 和 T/prettier.config.mjs 的原规则，核查两套约束是否相容。遇到冲突先列最小复现，选择统一等价输出，禁止全局关闭规则。每批查看语义变更、复跑注入和构建，避免重写冻结样例或已交付工程。

| G3 注入矩阵 | 必须验证 |
|---|---|
| 普通默认、empty、显式不使用组件 | 成功启动，空模板无专用建筑代码和不必要的组件依赖 |
| 普通组件、地图 | 初始化和二次启用，入口、地图资源与已有场景设置保持正确，浏览器无新增异常 |
| 建筑 JSON、受限文字 | 等价节点、真实洞口、材质、灯光、楼层与编辑器生效。二次启用不覆盖用户变更 |
| 地图与局部建筑 | 用可运行地图宿主和可控本地数据验证镜头、背景、灯光及交互不被接管。无运行条件时明确列未测，不能用模拟宿主替代真机结论 |
| 旧模板和冲突输入 | 原支持路径回归；不支持的形态、重复标记及并发修改安全退出，前后无意外文件差异 |

**G3 验收**　原模板干净安装后 npm run check 和 npm run build 均退出 0，单独保留类型、lint、格式和构建日志。矩阵每行有生成文件差异、运行证据和预期结果。模板本体与生成副本分别检查；G3 使用候选包的用例在 G4 后用正式包重跑。

### 11.6 P2.6.4 · 正式同步组件库到 Skill

**B · 冻结提供方**

- [x] B1 核对 G1、G2 之后的源码摘要、入口、版本、依赖及 docs/components.json。确保 src/architecture/index.ts、package.json、vite.config.ts 与构建输出一致。缺失才修复对应项并重跑 G2。遵循仓库版本策略，不擅自发布或覆盖同版本外部制品。记录同名旧包和候选包摘要。

**A · 预览、预演、应用**

沿用现有接口。下列签名描述调用契约，不要求将脚本迁移为 TypeScript。

| 调用 | 返回值与判定 |
|---|---|
| verifyArchive(file: string, copy: string) | Promise<{name: string, version: string, checkedEntries: string[]}>，输出须覆盖建筑入口、声明和组件清单 |
| applySync(plan: SyncPlan, options: {confirmed: boolean, onWrite?: Function}) | Promise<SyncResult>，成功时 status 为 synchronized，files 列出写入路径。scene 与 editor 仍是 not-verified，publication 为 unpublished |
| enableSceneComponents(workspace: string, archive: string, pkg: PackageManifest) | void，更新传入依赖对象。已有组件依赖时保留旧包并另做版本检查 |
| checkComponentVersion(root: string, skillRoot: string) | {status: 'unused'} 或 {status: 'current', digest: string}。包不同则抛错。另验 manifest.package.sha256 与实际归档是否相同 |

- [x] A1 先核对 G3 和现有受管清单。使用 S/scripts/sync-components.mjs 的 --src、--target、--work，在与两仓互不包含的新目录调用 prepareSync({source,target,work,adoptGenerated:false}): Promise<SyncPlan>。核查 S/scripts/lib/component-sync.mjs 与 sync-components-stage.mjs 的同步结果。逐项审阅 sync-plan.json、package-check.json、build-docs.log 及新增、替换、删除清单。
- [x] A2 允许范围为 S/vendor 的正式 tgz、components.json、components-sync.json，以及同步工具已登记的目录与组件参考文档。检查 S/references/component-catalog.md、S/references/architecture.md 和 S/SKILL.md 对正式入口的描述。独立维护的手写指南单独审阅，不能作为生成文件覆盖。出现无关地图变化、非受管文件删除、来源漂移或目标本地修改，先隔离差异。禁止默认采用旧生成物或手填摘要。
- [x] A3 在独立副本重新生成副本专用计划，使用 applySync(plan,{confirmed:true}) 预演。验证前置校验、写入中断回滚、旧包清理、唯一新包和并发修改拒绝。对正式目标重新预览并比对 changes.md、proposed 及操作范围，仅在用户批准包含 P2.6.4 正式写入且清单在范围内时，使用既有 --apply 与 --confirmed。不得把副本计划改路径后复用。
- [x] A4 核对 S/scripts/lib/scene-component-deps.mjs 的 enableSceneComponents(workspace,archive,pkg) 与 S/scripts/lib/component-version.mjs 的 checkComponentVersion(root,skillRoot)。验证清单包摘要、正式包字节、工程实际 file 依赖及锁文件一致，检查已安装模块能创建 refined 沙发。注入同名旧包时必须报版本不一致。普通工程返回 unused。必要时才修正版本识别，不能靠版本字符串判定成功。
- [x] A5 更新正式使用指南，删除只适用于实验阶段的临时接包说明。重跑 G3 核心矩阵、地图和原有组件回归。再次预览，解释时间戳或压缩元数据差异，不允许重复生成多份包、未解释的源码差异或遗留锁。

**G4 验收**　生产 Skill 本身能提供 ./architecture、声明与精细构件；所有旧有公共入口仍可消费。清单、包内容、受管文档和新工程实际依赖一致。正式同步失败必须保持或恢复切换前的整组受管文件，旧工程可照常打开。未执行正式同步不得标通过。

### 11.7 P2.6.5 · 完全从零生成与交付

**B · 复核正式制品**

- [x] B1 从 A 正式 vendor 的实际归档开展消费验证，复核导出、类型、构件槽位、开口、精细构件、楼梯与梯井。B 仅用于对照和测试，运行时不得通过链接或路径指向 B 源码。发现几何问题回 G2，重新经过 G4，禁止只修样例。

**A · 独立生成**

- [x] A1 在 E/inputs 冻结已认可的 single、duplex、workplace 三份原始建筑 JSON 和一对等价文字及 JSON，记录来源与摘要。把正式 Skill 单独放入干净环境，仅允许其依赖、标准工具链和输入文件可用。移除对实验目录和旧工程的运行依赖，不移动、删除原仓库或原数据。
- [x] A2 通过 S/scripts/init.mjs 的 empty、--with-components 与延后构建路径初始化三个新目录，按正式流程安装依赖、运行 enable-architecture.mjs，再用 build-offline.mjs --current-components 构建。不得拷贝旧工程 source、旧 scene.json、旧 node_modules、实验网格、临时 tgz 或手工补改生成文件。每套记录命令、文件来源、实际导入模块路径和包摘要，检查无绝对开发机引用。
- [x] A3 重新生成入口与验收脚本至 E/index.html、E/projects、E/evidence 和 E/H2-formal.zip。预览与编辑均以正式产物为准，历史截图仅用于比较。ZIP 独立解压后校验清单和文件摘要；用断网浏览器验证日夜预览、三个 3D 与三个编辑器入口，网络失败、资源缺失及未捕获脚本异常均为 0。

| G5 验收项 | 明确标准与证据 |
|---|---|
| 来源与结构 | 三套均返回 current。物件各 49、42、75，含建筑和层级共 51、45、77 个节点。逐 ID 对比父子关系、尺寸、位置、角度、灯位。16 级踏步到 2.88 m，误差 ≤ 1 mm，梯井净空、门窗射线与真实墙角通过，24 面墙无异常斜线 |
| 视觉 | 同一截图后端与 H1 镜头，1440 × 960，三场景 × 三视角 × 基准、日、夜，加三张标准档夜景，共 30 组。默认左 P2.4R 修复后、右正式生成，提供 P1 切换、局部放大、默认取景、分层与楼梯侧视。禁止以改镜头或调样例掩盖差异 |
| 编辑与保存 | 逐场景选椅、独立改色、右移 0.25 m、旋转 15°、以浅色和深色生成预设及画质夹具验证日夜效果。复式核对层级和旧显隐状态，第二把椅子不变。开发保存重开、离线完整导入和变更回写重建均还原，错 sourceId 或 before 冲突不覆盖。真实门窗和结构锁定 |
| 非建筑回归 | 正式包重跑普通、禁用组件、普通组件、地图、地图局部建筑及文本等价输入。现有 H2 和历史工程不被自动迁移，地图配置不被接管 |
| 性能 | 复用 T10，Iris Xe、1080p、办公日高/夜高/夜标准各 3 轮，每轮 90 步，各轮 P95 ≤ 33 ms。预热后 20 次创建、切换、销毁无持续增长，比较 H2 的几何、纹理、监听器及调用数。无指定设备时记未测，不能换软件截图推断达标 |
| 用户复验 | 交付正式验收页、离线 ZIP、逐项报告与剩余风险。请用户确认三场景日夜效果、通用编辑、结构保护与重开。记录日期、用户原话及待修处。P2.5 T11 保持独立状态，只有用户明确将两次验收合并时才一并回写 |

### 11.8 Plan Review / Resume

- [x] P2.6.1　G1 地图来源与完整性校验。
- [x] P2.6.2　G2 组件库质量与候选包。
- [x] P2.6.3　G3 模板全检与注入兼容。
- [x] P2.6.3R　G3R 工程验证、编辑功能和暖灰方案 D 人工验收通过。
- [x] P2.6.4　G4 正式 vendor 同步与回退演练完成，用户已验收。
- [ ] P2.6.5　G5 三项人工验收通过，性能未通过。

**计划复核**　最低风险顺序为先验证来源与消费者兼容性，再写正式目录。三个未通过项分别由 G1/G4、G2、G3 承接，不能由 H2 的视觉通过替代。若地图缺少可信来源，优先提供版本差异和可选处置供用户确定；若仅无关 lint 历史问题未清，报告保留全量失败状态，按 G2 的改动范围判定集成资格。

### 11.9 Execute Log / Review Matrix · P2.6.1–2

[验收报告与证据](../../../benchmarks/cad-architecture-p26/review.md) · 仅授权并执行前两步。按现有工作区保留既有暂存与未暂存内容，未改正式 vendor、模板或历史验收工程。

| 阶段 | 实际执行 | 结果 |
|---|---|---|
| G1 | B 核实 5bca0e1 和旧归档，固定 30 个路径的行尾，受控更新 4 条记录。A 汇总诊断并保留原字节校验 | 30/30，三种 Git 检出策略通过，地图离线回归通过。预览通过 verifyNative，复制依赖时主动停止，未执行 G4 |
| G2 | B 排除 dist-docs，新增范围 lint 和增量报告，修复建筑分支与类型检查。A 隔离安装最终候选包 | 建筑与测试 0 错误、88 既有警告。新脚本 0 错误和警告。类型、构建、四项建筑测试、ESM/CJS 与声明消费通过。全库 lint 仍失败 |

**Plan-Execution Diff**　额外处理混合换行的 logical-scatter/model.ts，Git 内容不变，原有 117 项 lint 错误作为存量记录。source-engine.js 的旧摘要未复现，版本依据见报告。为消除类型检查输出及缺失依赖，补 noEmit、Node 类型与锁文件。实测非产物基线为 8932 错误、8991 警告，调整后所有非产物分类增量为零。未验证在线地图或人工视觉。

**Overall Verdict**　G1、G2 达到限定范围工程门槛。用户已验收 P2.6.1–2，另批准执行 §11.5。P2.5 T11 仍独立待验收。

### 11.10 P2.6.3 Execute Log / Review Matrix

[完整验收记录和截图](../../../benchmarks/cad-architecture-p26/p26-3.md)。仅 A 修改，B 固定 G2 候选包。模板检查 0 错误、515 条警告，生产和离线构建均通过。10 组浏览器启动、实际地图交互、建筑洞口、二次启用、冲突与回退测试通过。

**Plan-Execution Diff**　合并各批修改后统一验证。离线输出从源码检查中排除，两个 Draco 文件改用锁定上游内容校验。2 个文件符号链接用例因 Windows 权限跳过。离线地图使用真实宿主及本地样式，未测在线服务。

**Overall Verdict**　G3 工程验证通过，停在用户验收。后续新增 §11.11 作为正式同步前置步骤，未执行正式同步。

<a id="p263r"></a>

### 11.11 P2.6.3R · 编辑器统一实施计划

**Checkpoint**　Plan Approved → Execute → Review。以下为批准的实施范围。A = ai-for-design，S = skills/generate-3d-scene，T = S/template。B = 同级 3d-components。证据写到 A/benchmarks/cad-architecture-p26/evidence/p26-3r/，下称 R。保持一个 Skill、一套模板和同一个编辑器。该计划只更新后续交付要求，保留 P2.4R、P2.5、G3 的历史结果和原验收工程。

#### Research · 为什么改、改到哪里

- S/scripts/lib/template-injection.mjs 目前在空选和建筑选中时用 ArchitecturePanel 替换 PropertyPanel，还改写 edit-main、LayoutGizmo、Bridge 和 SaveService。取消替换后必须同时恢复可用的变换和材质路径，否则会出现面板可见、操作不生效或可以误删结构的问题。
- S/extensions/architecture/handler.ts 已校验 kind、part、归属和缩放，当前只有 chair、furniture 可移动，根节点也被锁定。现有座面颜色和 presentation.ts 的角色配色可能在重建、保存或换预设时相互覆盖。B 已提供 PartHandle.root、slots、bounds、dispose 和 PartOptions.materials，优先复用。
- 交付范围为新生成工程。删除专属 Vue 文件、快捷选椅、定步长移动、独立色板、专属导出、楼层和画质按钮。保留通用树、属性、材质、灯光、相机、变换、撤销、保存及导入导出。禁止在通用面板里另藏一套建筑表单。无需开发通用插件平台、建筑建模器、楼层切换器或新主题按钮。
- **视觉约定**　浅色对应现有 day，深色对应 night。复用生成阶段的场景预设，省略时沿用原默认，旧 mode、quality、level.shown 和 seatColor 可读。编辑器外壳主题不改变场景。旧工程不自动迁移，已有专属面板的工程保持原样并给出重建提示。旧快照导入仅支持同源、同结构，不能丢弃旧设置。地图继续由宿主管理视角、背景和照明。

#### 目标权限矩阵

| 选择对象 | 通用变换 | 通用材质 | 保护范围 |
|---|---|---|---|
| 空选、普通对象 | 沿用原行为 | 沿用原行为 | 空选恢复全局设置，普通对象不受建筑规则限制 |
| 独立场景的整栋根节点 | 水平平移、绕 Y 轴旋转 | 根无实体槽时选子件调材质 | 整体带动子件、附属灯位、描边和阴影。禁止缩放、倾斜、拆分和改父级 |
| 椅子与独立可移动家具 | 水平平移、绕 Y 轴旋转，保留原标高 | 独立槽位调整 | 禁止改变尺寸、所属楼层和结构参数。内置柜、柱等固定构件按实际语义锁定，不能只按 furniture 一律解锁 |
| 楼层、墙、门窗、玻璃、栏杆、楼板、楼梯及固定构件 | 锁定 | 有可编辑实体槽才开放 | 锁定洞口、轮廓、轴线和层高；无材质的容器不显示虚假选项 |
| 地图局部建筑 | 地理锚点锁定，局部对象服从宿主和上述规则交集 | 使用局部实体槽 | 禁止改变宿主坐标系、相机和全局主题 |

所有建筑节点先保持当前删除、复制、改层级和缩放限制。禁止通过剪切、粘贴、多选、对齐、键盘或导入绕过。多选取权限交集，包含锁定对象时整笔非法操作拒绝，避免只移动一部分。用户锁定可进一步收紧权限，解除用户锁定不能解除结构保护。允许普通对象继续使用原有操作。根节点联动是新增能力，无法验证灯位与附属物联动时保持锁定并列为待决，不能自行判通过。

#### File Changes / Signatures · 两个项目

**A 主责**　以下签名为拟定内部契约，实施时沿用已有类型，避免两套状态。

| 位置 | 拟修改内容与接口 |
|---|---|
| S/scripts/enable-architecture.mjs、scripts/lib/template-injection.mjs、extensions/architecture/ArchitecturePanel.vue | 删除源面板及复制、导入和条件渲染。保留节点注册、数据和展示安装。planInjection(files, feature) 继续预检、幂等和回退。新模板通过统一入口传递能力，取消按正文改写各编辑器文件；旧版通过已知特征识别，缺少保护能力时拒绝写入，不静默降级 |
| T/src/editor/Bridge.ts、拟新增 edit-policy.ts、T/src/3d/scene-profile.ts、S/scripts/scaffolds/empty-profile.ts | 复用现有注册上下文提供可选通用策略。拟定 getEditCapabilities(ids: readonly string[]): EditCapabilities，包含可平移轴、可旋转轴、缩放、复制、删除、改父级、材质槽及受限原因。无策略沿用旧行为。拟定 assertEditAllowed(ids, action, patch): void，提交前统一校验。模板不导入建筑包、不硬编码建筑类别 |
| T/src/editor/EditApp.vue、PropertyPanel.vue、OutlineTree.vue、LayoutGizmo.ts、AlignmentService.ts、edit-main.ts、Toolbar.vue | 按实际调用点调整。空选与选中都使用原 PropertyPanel。属性输入和 Gizmo 同步限制轴，灰显并说明不可操作原因；树、快捷键、拖拽结束和批处理共用相同校验。保留原灯光辅助线默认效果，不禁用灯光编辑 |
| S/extensions/architecture/handler.ts、adapter.mjs、presentation.ts、lighting.ts、wall-edges.ts | 由建筑扩展实现策略。拟定 architectureCapabilities(node: SceneNode): EditCapabilities。复用 ensureValid 做数据层二次校验，区分初始载入、合法变换与结构替换。整体变换只写根的局部变换，避免再次变换子件。灯位和描边随动，保存后不累加。默认色、相机、蓝顶边、光照参数及预设文件保持基准 |
| T/src/editor/MaterialSection.vue、MaterialLibService.ts、SaveService.ts、Bridge.ts 及现有外观应用路径 | 通过已有通用材质槽和视觉覆盖流程编辑。拟定 resolveEditableSlots(id): readonly string[]。按稳定节点 ID 与槽名隔离，排除辅助线、阴影代理和选择高亮。原始预设 → 旧座面值 → 显式用户覆盖，重置恢复前一层。只有一份可写覆盖源，重建和恢复后重放，不污染共享材质。保存、撤销和导入复用既有服务，先验证完整快照再落地 |
| S/SKILL.md、相关建筑说明、A/tests/generate-3d-scene/p26-injection.test.mjs、拟新增 p263r-editor.test.mjs、A/benchmarks/cad-architecture-p26/ | 更新生成指引、注入预期及浏览器验证。另建 R 用例，移除旧测试中必须出现专属面板的正向预期，保留历史截图和日志。检查旧脚本、构建剥离及交付说明是否依赖面板按钮 |

**B 提供构件**　默认不改生产代码。先检查 src/architecture/types.ts、create-part.ts、furniture.ts、structure.ts 的槽名、默认材质、实例隔离、构件分类及资源释放。以 G2 候选包运行 tests/architecture-contract.mjs、architecture-geometry.mjs、architecture-detail.mjs、architecture-multilevel.mjs。A 中补消费断言或在 B 对应测试补缺口。只有构件缺少稳定槽或共享写入无法在 A 安全隔离时才改 B，维持 createPart(part: ResolvedPart, options?: PartOptions): PartHandle 兼容，优先补现有 slots 映射。B 不引入 Vue、编辑器状态、主题或权限逻辑。若需公开接口变更，先回写差异并确认，重跑 G2 构建、lint 增量、类型、打包、ESM/CJS 消费，记录新摘要并重测所有受影响组合。禁止直接修改 A/vendor 或手改候选包。

#### Atomic Checklist · 执行顺序

- [x] R1 冻结。记录 A/B 分支、HEAD、工作区、暂存和目标文件副本。核对 G2 包摘要、三份冻结输入和 G3 日志。复现当前空选替换、家具 Gizmo 禁用、座面改色、旧快照、错误导入。为每种构件列出槽和是否固定，验证 B 是否需要改动。保留同镜头原图。
- [x] R2 先测保护再移除旧限制。建立单选、多选、锁定、撤销及非法补丁测试，接通通用能力读取与提交校验。验证根移动时灯位、轮廓、子件相对变换，处理地图例外。确认可替代旧 Bridge、Gizmo、SaveService 限制后再撤下它们。
- [x] R3 删除面板并接通通用编辑。移除复制与注入，更新旧模板识别和幂等检查，核对新工程文件清单。空选、家具、结构和普通对象逐项核验。旧版已启用的工程不得被部分升级；有冲突则写入前停止。
- [x] R4 材质与持久化。逐槽调色、粗糙度、重置，验证跨节点隔离；覆盖撤销/重做、开发保存重开、离线变更回写重建和同源完整快照恢复。沿用通用入口，若原通用 UI 缺少完整导出，补齐通用导出并验证普通工程，不添加建筑按钮。对伪造 ID、父级、门洞、维度和变换执行拒绝测试。
- [x] R5 预设和视觉回归。用浅色、深色和旧数据分别生成，核对画质及楼层初态，保留日夜灯光和 P2.4R 描边修复。确认手动编辑的场景设置不会在普通重绘时被预设覆盖。复测真实地图与局部建筑。
- [x] R6 交付。运行下表，保存命令、退出码、失败及重测、工程差异、截图和离线入口。回写 Execute Log、Review Matrix、Plan-Execution Diff、Overall Verdict；停下等待人工验收。

#### Validation · G3R 验收矩阵

| 编号 | 操作 | 通过标准 |
|---|---|---|
| V1 统一界面 | 单层、复式、办公三套从零生成，空选、点选、树选、取消选择，反复进入编辑器 | 每套只有原属性面板，空选能改相机、场景、灯光。无专属组件文件、导入、快捷选椅、独立保存或楼层/日夜控件。无新控制台异常 |
| V2 可编辑性 | 通用输入与 Gizmo 分别移动椅子 0.25 m、旋转 15°；调整另一件独立家具和整栋建筑；改座面和墙体材质 | 数值与实际渲染一致，位置误差 ≤ 1 mm、角度误差 ≤ 0.1°。另一把椅子与同角色墙面不变，整体移动后灯位、阴影与描边一致。撤销、重做、重置均可复现 |
| V3 结构保护 | 逐类从面板、Gizmo、快捷键、混选、对齐、复制删除、引擎更新、导入尝试破坏结构 | UI 明示限制，绕过 UI 也拒绝。拒绝后数据、几何和撤销栈不变。门窗洞口射线、楼梯 16 级到 2.88 m、梯井净空及楼层关系保持。普通对象原操作不受影响 |
| V4 保存 | 开发保存后刷新、通用完整导出再导入、离线变更回写再构建、旧快照恢复 | 变换、材质、预设、楼层状态逐 ID 一致。错误 sourceId、before、缺少或重复节点、结构替换均不覆盖。离线复制变更不能单独算回写成功 |
| V5 视觉 | 同后端、同尺寸 1440 × 960、同镜头对照 P2.4R。三场景 × 总览/室内/俯视 × 基准/日/夜，加三张标准档夜景 | 30 组原图、差异图及定位说明齐全。排除编辑器 UI，仅比较未编辑画布。核对 51/45/77 节点、24 面墙无内部斜线、顶边、地板、玻璃、家具和光影。任何未解释差异阻断，视觉最终由用户确认 |
| V6 工程和兼容 | T 干净 npm ci 后运行 npm run check、build、build:offline 和构建后复查。复跑 G3 十组、旧模板与冲突、A 注入负例、B 构件测试、真实地图滚轮与本地数据 | 检查和构建退出 0，警告不新增。普通工程无额外建筑依赖；二次启用无覆盖，冲突时无半套文件。地图视角能响应，背景、灯光和全局设置未被建筑接管。记录权限或环境导致的未测项 |

**人工验收路径**　R 提供可打开的三套编辑工程、离线包和同镜头对照页。先空选查看原属性栏，再选椅子拖动和改色，选墙确认可改材质且无法误拖，最后保存重开并对照日夜效果。自动验证不代替用户结论。

**风险与回退**　优先关注共享材质串色、根变换导致附属物错位、预设重放覆盖手工值、旧工程注入半升级。按 R1 副本仅回退本轮无并发变化的文件，保留用户修改、历史交付和暂存区。若 B 改动则恢复原候选包引用并标明失效证据。G3R 未通过时不推进正式同步。

**Plan Review / Resume**　目标覆盖、接口归属、验收与回退已列明。§11.7 的后续验收改用生成预设和楼层状态复核，不再要求人工切层；历史 T11 保持独立。执行结果见 §11.12。

### 11.12 P2.6.3R · Execute Log / Review

[验收入口](../../../benchmarks/cad-architecture-p26/editor-review.html) · [执行记录和限制](../../../benchmarks/cad-architecture-p26/p26-3r.md) · [离线包与源码](../../../benchmarks/cad-architecture-p26/P2.6.3R.zip)

**Execute Log**　A 移除专属面板和运行时专用控制条，统一属性、变换、材质和完整导入导出，新增场景节点编辑策略与结构校验。B 的 G2 候选包满足要求，未修改 B。修复仅移动时灯位不跟随、重复应用预设多余刷新及离线包重复加载 Three.js。正式 vendor 未切换。

**Review Matrix**　模板 check 零错误、515 警告，生产和离线构建通过。11 组生成与浏览器测试、注入负例和 B 四项构件测试通过。三套开发保存、离线快照、回写重建和最终编辑入口已测试。按 H1 镜头与 P2.4R 同流程复测 30 组 RGB 相同。另测未重放预设的离线初始日景总览有轻微阴影差，详见报告。

**Plan-Execution Diff**　通过原 SceneEngine 注册策略和 Bridge 计算权限，不新增独立策略模块。保留既有材质服务，针对辅助网格、重建与预设覆盖修正。Gizmo 使用控件事件验证，未逐项真人拖动。离线保存提取变更消息，剪贴板写入在自动化中隔离。旧版专属工程拒绝直接升级。未测在线服务与硬件性能，旧 T11 不代签。

**Overall Verdict**　工程复测完成，停在用户编辑与视觉验收。未经确认和下一阶段授权，不进入 §11.6 正式同步。

### 11.13 P2.6.3R 视觉修订 · 方案 D

用户选定日夜墙顶均改暖灰。以[新版对照页](../../../benchmarks/cad-architecture-p26/warm/index.html)和[新版离线包](../../../benchmarks/cad-architecture-p26/Warm-D.zip)为本次视觉验收入口。旧 30 组一致性记录只适用于改色前版本。S 的 architectural-white 预设新增 wallCut，日间 #b9b2a6、夜间 #a49b8f。只作用到墙顶，其他构件的 cap 槽及手工覆盖保持原行为。三套离线构建通过，30 图对比中 9 张内部基准不变、21 张日夜图含预期变化。后续 G4/G5 以用户确认后的方案复测，保留 P2.4R 原图。用户已确认编辑与视觉通过。

### 11.14 P2.6.4 · Execute Log / Review

用户已验收 P2.6.3R 编辑和暖灰方案 D，授权 G4 正式同步。执行基于 A 的 last（bc28136）和 B 的 dev_cyc1（a06ab58）工作区，含既有未提交内容。B 的实际来源以 [同步清单](../../../skills/generate-3d-scene/vendor/components-sync.json) 的 sourceDigest 为准。未发布、未提交，未改用户交付工程。

**Review Matrix**

| 范围 | 核查和证据 |
|---|---|
| B1 组件库 | 只读。核对导出、依赖、类型、构建和重新生成的组件索引。[包校验](../../../benchmarks/cad-architecture-p26/evidence/p26-4/package-check.json)覆盖 84 个路径，包含建筑双模块和声明。与 G2 候选 f0ae867b 解包对比仅 docs/components.json 换行不同。旧公开导出及 peerDependencies 保持一致。 |
| A1–A3 受管同步 | 在 TEMP 独立备份旧 Skill，依次对原目标、副本、正式目标生成三个独立计划，逐文件比较 proposed 和 changes.md。未接管旧文件。副本拒绝未确认、目标改动及重复应用，模拟写包中断后与旧树一致。正式 [apply](../../../benchmarks/cad-architecture-p26/evidence/p26-4/apply.json) 只更新同名 0.1.1 包（34aef990 → 6944cd0f）和清单。无增删，地图、组件目录、34 个用法页、组件索引未改。清单中的 scene/editor 表示同步器自身未测，后续实测单列。 |
| A4 工程消费 | [消费校验](../../../benchmarks/cad-architecture-p26/evidence/p26-4/consumer.log)逐一比对受管文件、file 依赖、锁文件 SHA-512 和安装后的 dist。普通工程 unused，注入同名旧包保留原件并报告 COMPONENT_VERSION_MISMATCH。ESM/CJS 精细沙发各 8 个直接子件，TypeScript 消费通过。 |
| A5 回归 | [十组浏览器结果](../../../benchmarks/cad-architecture-p26/evidence/p26-4/browser.log)覆盖默认、空、禁用组件、普通组件、单层、单元、文字、复式、地图及地图局部建筑。重复注入、门洞射线、地图滚轮、7 项编辑与冲突测试通过。[新旧离线验证](../../../benchmarks/cad-architecture-p26/evidence/p26-4/offline.log)确认两者可打开和调用 save.encode()。旧 G3 组件工程只在副本重建，保留 34aef990。正式目标[再次预览](../../../benchmarks/cad-architecture-p26/evidence/p26-4/after.log)全部相同，唯一包，无遗留锁。 |

**Plan-Execution Diff**　B 无需修改。建筑属于独立子入口，不是组件类，自动目录保持生成结果，手写 SKILL.md 和 architecture.md 说明接入。实测空模板启用正式包后，仅从工程目录 require 会报找不到模块，因此 enable-architecture.mjs 改用版本校验及原有工程外依赖缓存。G4 矩阵共用正式包缓存，另以不含 node_modules 的独立工程验证完整命令。首次离线安装时默认镜像缓存不全，在隔离环境选用已缓存的 npm 官方源，未改全局配置。构建有 Node DEP0190 和 BVH 选项弃用提示，B 历史全量 lint 仍沿用 G2 记录。

**Overall Verdict**　G4 工程验收通过。请检查[深色文字样例](../../../benchmarks/cad-architecture-p26/formal/index.3d.html)与[地图叠加截图](../../../benchmarks/cad-architecture-p26/evidence/p26-4/local.png)。这里只验证正式接入，未执行 G5 三场景交付，未代签人工验收。停在此处。

### 11.15 P2.6.5 · Execute Log / Review

用户已确认 P2.6.4 验收通过并批准 P2.6.5。2026-12-22 完成独立生成与验证，停止等待人工验收。

**Review Matrix**　[B1、A1–A3 逐项报告](../../../benchmarks/cad-architecture-p26/p26-5.md) · [验收页](../../../benchmarks/cad-architecture-p26/index.html) · [ZIP](../../../benchmarks/cad-architecture-p26/H2-formal.zip)。B 仅复用测试，A 仅新增验收工程、脚本、记录与规格。三套 173 节点、暖灰 30 图、编辑、回写、独立解压断网 9 入口、非建筑回归及 20 轮生命周期通过。

**Plan-Execution Diff**　日夜独立生成。移除专属面板后性能测试在正式源码副本调用预设并同页复位，另保留两次重载测试。复式回写脚本对运行时相机舍入噪声不写入，保留实际变更冲突检查。两次超时原样重试通过。

**Overall Verdict**　部分通过。Iris Xe 每轮 P95 ≤ 33 ms 未满足，性能项保持未通过。2026-12-22 用户确认「可以，P2.6.5 视觉效果、编辑功能和离线交付验收通过。」未合并 P2.5 T11，不进入 P3。

<a id="p266"></a>
## 12. P2.6.6 性能诊断与优化 · G6.3 Review

### 12.1 Research 与决策

**目标**　在已验收的暖灰 D、通用编辑器、正式包和离线交付上，确认办公场景拖动时的掉帧能否复现，定位可控成本，达到 §11.7 的性能要求。保留 P2.6.5 三项人工验收记录。历史 T11 独立，P3、CAD 识别、新风格、编辑器改版、全库历史 lint 治理、发布及客户工程迁移均不在范围内。

**现有证据**　见 [G5 报告](../../../benchmarks/cad-architecture-p26/p26-5.md) 和 [H2 逐帧数据](../../../benchmarks/cad-architecture-p2/h2/evidence/performance.json)。Iris Xe 1080p 下 H2 九轮 P95 为 16.8–16.9 ms。G5 逐轮重载、重载复测、同页复位分别 1、2、5 轮超限。27 轮中位帧间隔均约 16.7 ms，但其中一轮夜高有 43/213 个间隔大于 25 ms。接近 33.3 ms 与错过一次 60 Hz 刷新相符，帧间隔无法区分 CPU、GPU、系统调度和输入驱动的影响。两版几何 727、纹理 6、调用 1328/1281，20 次生命周期计数稳定，仍不能证明单帧成本相同。

**可比性风险**　H2 用离线页面及原控制按钮，G5 使用 Vite 和 changeStyle。90 个鼠标步骤的总耗时并不固定。高档与标准档同时改变阴影分辨率（2048/1024）和描边。不能凭标准档较快断定阴影是根因，也不能用两份历史报告直接判定版本退化。

**方案选择**　直接降画质会改变已验收效果，直接合并网格会影响选取和材质隔离。采用相同条件复测、单因素定位、最小改动、独立复验四步。最小变更单元为一个可复现假设、一个责任项目、一项可撤销改动。前两步只允许新增测试工具、独立夹具和证据。第三步允许零生产改动。每步单独记录结果，未获批准的后续步骤不自动启动。

### 12.2 两项目边界、文件与接口

| 归属 | 工作目录与路径 | 责任及不变量 |
|---|---|---|
| A · ai-for-design | D:/cyc/project/octo/test/ai-for-design。S 为 skills/generate-3d-scene，T 为 S/template，E 为 benchmarks/cad-architecture-p26 | 负责统一基准、灯光、描边、渲染调度、编辑和交付。新增 E/performance/ 放工具，E/evidence/p26-6/ 按批次放证据。受验收的 E/projects、night、refs、inputs、H2-formal.zip、G5 证据和历史 H2 均只读 |
| B · 3d-components | D:/cyc/project/octo/test/3d-components。src/architecture/create-part.ts、types.ts、index.ts，tests/architecture-*.mjs | 负责构件几何、材质槽、资源释放和制品契约。基线先消费 A 正式包。B 的源码用于解释和候选验证，正式运行不得指向源码 |
| A 消费 B | S/scripts/lib/component-version.mjs、component-sync.mjs，S/vendor/components-sync.json | 只按 §11.6 同步。基包 SHA-256 为 6944cd0fbac045a73292ad429ab151546679e8635f1b4e55080a6b3fb53e5749。相同版本号也要核对真实字节、锁文件、实际加载路径 |

**保持现有接口**　B 的 `createPart(part: ResolvedPart, options?: PartOptions): PartHandle` 保留 basic/refined、root、slots、边界和 dispose()。A 的 S/extensions/architecture/handler.ts 中 `registerArchitectureHandler(engine: SceneEngine)`、lighting.ts 中 `presentation(mode, quality, nodes, preset): TreeSceneFragment`、presentation.ts 中 `changeStyle(handle: SceneHandle, mode: Mode, quality: Quality, levelId?: string)` 维持现义。不得更改建筑 JSON、对象 ID、父子关系、拾取根、保存格式或公开导出，不恢复专属面板。

**拟新增测试接口**　仅供后续执行，均不进入交付项目。

| 文件 | 调用契约 | 输出 |
|---|---|---|
| A · E/performance/measure.cjs | runBatch(config: RunConfig): Promise<BatchResult> | 固定制品、入口、设备、场景、档位、镜头、驱动和轮次，输出环境、逐帧时间戳、实际相机轨迹、渲染计数、异常和有效性 |
| A · E/performance/diagnose.cjs | comparePair(control, variant, factor): PairResult | 校验除一个因素外的基线一致性，逐轮输出变化、噪声范围、证据位置及未解释项 |
| B · tests/architecture-performance.mjs | inspectParts(document, options): PartMetrics[] | 使用包入口按构件 ID 和类别报告网格、三角形、几何、材质及槽、创建和销毁成本。共享资源按身份去重，静态网格数不可当作实测绘制调用 |
| A · E/performance/review.cjs | reviewBatch(batch, reference): ReviewResult | 由原始记录重算各轮指标。输出通过、未通过、无效或未测及原因，逐项链接到视觉、编辑、离线、生命周期证据 |

### 12.3 P2.6.6.1 统一基线 · 确认现象

**A**

- [x] A1 只读核对 E/g5-performance*.cjs、g5-lifecycle.cjs 与 benchmarks/cad-architecture-p2/h2/performance.cjs。冻结 H2、G5 及输入摘要、浏览器版本、操作系统、电源模式、驱动、刷新率、缩放、DPR 和后台负载。保留实际离线日高、夜高文件。夜标准使用同一正式包和源码在独立测试副本生成，核对运行时档位和取景，单列夹具与交付物差异。
- [x] A2 使用同一浏览器、真实 Iris Xe D3D11、1920 × 1080 实际绘制缓冲、相同办公数据、镜头与拖动起止点。关闭并发构建和其他压测。H2 与 G5 分开加载，交替先后次序。记录冷启动、首帧、稳定等待和预热。主验收用同页复位，核验相机位置、目标、FOV、阻尼和档位。重载、Vite 及固定时长输入只作对照。
- [x] A3 沿用 T10 的 10 步预拖和 90 步采样。逐帧记录 requestAnimationFrame 时间戳、相机变化、实际拖动耗时及事件数量。相邻时间差升序，P95 取第 ceil(0.95 × 间隔数) 项，按原值判定。另报 P50、最大值、超过 25/33 ms 的占比和连续慢帧。保留每轮全量数据，不裁掉慢帧。
- [x] A4 日高、夜高、夜标准每档各 3 轮。每轮必须验证实际模式、画质、相机运动（沿用 T10 超过 45 个不同相机 X 值）、输入完成、无报错和后台挂起。缺设备记未测；错误档位、镜头漂移、掉上下文、空采样记无效并保留失败记录。单纯超时或慢帧不得随意归为无效。

**B**

- [x] B1 只读核对正式包、源码摘要、构建入口、Three.js 版本、实际模块路径和依赖唯一性。用正式包复核三套输入和办公构件清单，记录 49/42/75 个物件、51/45/77 个节点及资源计数。源库漂移与已交付包分开报告，不重新打包覆盖基线。

**验收 G6.1**　交付 environment.json、baseline/ 原始记录、镜头轨迹和对比表。两版各有 9 个有效样本，或明确列出不可比项。按“仅 G5 异常、两版均异常、仅开发入口异常、未复现、证据不足”分类。此步验收的是数据质量，基线超限仍可进入诊断，证据不足先补测。

### 12.4 P2.6.6.2 单因素诊断 · 找出主要耗时

**A**

- [x] A1 在单独采样轮使用浏览器性能追踪，拆分输入、主线程脚本、场景更新、绘制提交、GC 和 GPU 等待。检查 T/src/3d/rendering/RenderLoop.ts、RendererEngine.ts、S/extensions/architecture/presentation.ts 与 lighting.ts。记录静止时是否重复渲染，拖动时是否重建几何、材质、灯光或阴影。GPU 计时不可用时明记未知，不把帧间隔当成 GPU 耗时。
- [x] A2 独立夹具内固定其余参数，分别测试阴影分辨率、静态阴影更新、墙线、接触阴影、灯光、编辑器开关。只对有迹象的因素展开，记录实际画质、调用、三角形和耗时。不得把关闭视觉要素后的成绩用于验收。
- [x] A3 若 H2 同步变慢，优先排查后台负载、电源、温度、浏览器和输入节奏。若只在开发入口慢，对照同一源码的生产离线构建。若只在 G5 慢，进一步对照模板、建筑扩展和组件包，避免同一轮同时换三项。

**B**

- [x] B1 按建筑部件分组列出开销最高的对象，区分一次性创建与每帧成本。检查重复几何、不可见内部面、材质分组、阴影投射、资源所有权和释放。只在独立消费夹具比较 basic/refined，实际交付保持 refined。
- [x] B2 将对象 ID、材质槽与 A 的追踪结果对齐。对可疑构件做单类替换和恢复实验，核实调用与帧耗时是否一同变化；不得以构件数量直接判定瓶颈。

**验收 G6.2**　交付 diagnosis.md、traces/、逐项对照数据。每个拟优化因素至少 3 对同条件采样，先测无改动对照的自然波动。要求改善方向可重复、超出对照波动且有主线程或绘制等独立证据，恢复原配置后复核。追踪与计分分开。列明证实、排除、未知、影响范围和责任项目。仅环境或工具问题转入测试修正；未定位则停在本步，记录缺口，不启动猜测性重构。建议在此处由用户确认优化范围。

### 12.5 P2.6.6.3 最小优化 · 按证据选分支

- [ ] **仅测试或环境问题**　A 修正已证明的测试条件偏差，保留旧数据并重测两版。B 不改。若生产路径未复现且复测稳定，允许零生产改动进入复验。不能仅凭复测偶然通过关闭性能项。
- [x] **A 渲染问题**　优先限于 S/extensions/architecture/ 下的 presentation.ts、lighting.ts、handler.ts、wall-edges.ts。仅在证据指向时减少重复计算、失效请求或静态阴影重绘。相机、物件、灯光、材质、可见性、层级和画质变化须正确触发刷新。若是通用渲染循环问题，再单独评估 T/src/3d/rendering/，补普通和地图回归。不得靠跳帧、延迟输入或停用编辑器提速。
- [ ] **B 构件问题**　限于 src/architecture/create-part.ts 和对应测试。按实测热点处理不可见内部几何、单件内同槽合并或不可变几何复用。不得跨独立对象合并或共享可编辑材质。验证单件释放不损坏其他实例，保留包围盒、开口、槽名、拾取及变换。禁止为追求网格数牺牲接缝、轮廓或家具细节。
- [x] **A/B 联合验证**　每个候选分开比对，先做隔离消费再决定保留。B 若修改，重跑 §11.4 变更范围检查、构建、类型、构件和归档验证，A 按 §11.6 重新预演和正式同步。B 未改则继续使用原包。禁止直接修生成样例、手填哈希或自动升级旧工程。

**验收 G6.3**　每项保留前后差异、收益、风险和撤回方法。相同负载复测目标档位，改善可重复且其他档位无可归因退化。先比对三套日夜总览及编辑冒烟。无收益、视觉退化、结构或编辑失败立即撤回本次候选，回到 G6.2。未解决的超限保留失败状态。

### 12.6 P2.6.6.4 独立验收与交付

| 验收项 | A 的动作与通过条件 | B 的动作与通过条件 |
|---|---|---|
| 性能 | 从干净目录按 §11.7 用最终正式包生成，按 G6.1 预先固定的主协议独立测 9 轮，每轮 P95 ≤ 33 ms。另保留重载对照。报告首屏、包体、内存、CPU/GPU 证据及差异，不以均值、取整或择优替代 | 复核最终归档、模块路径与热点统计，对照调用、几何、纹理、三角形和创建成本 |
| 生命周期 | 预热后 20 次创建、日夜及画质切换、销毁。跟踪灯、画布、监听器、几何、纹理和程序数，销毁后无残留活动对象或持续增长 | 测试多实例交错释放、材质隔离和共享资源所有权。原 H2 和 G5 销毁后纹理计数为 4，核对趋势及来源 |
| 画质与结构 | 用 G5 同截图后端、1440 × 960、相同镜头重拍 30 图，对暖灰 D 逐像素比较，目标零差。非零差异须逐图说明并重新交用户确认，不自动更新金图。保留 173 节点、层级、位置、灯位、楼层状态与 24 面墙描边检查 | 核对门窗射线、真实墙角、材质槽、家具轮廓、16 级楼梯到 2.88 m（误差 ≤ 1 mm）及梯井净空 |
| 编辑与保存 | 三场景分别选椅、右移 0.25 m、转 15°、单件改色、第二把椅子不变。验证撤销重做、墙门窗保护、开发保存、完整导入、变更回写及重建，错 sourceId 或 before 拒绝。编辑后阴影、轮廓和灯光立即一致 | 复核拾取根、槽、变换、边界和 dispose 契约。B 改动时补构件回归，未改也用最终归档抽验 |
| 兼容与离线 | 复跑 G5 九组回归及模板 check、build。独立目录输出验收页和 ZIP，解压核对清单。断网打开日夜和编辑共 9 个入口，资源缺失、外网请求和脚本异常均为 0。原 G5 包不变 | 旧公开入口、ESM/CJS、声明和组件索引可消费。无关历史 lint 与新增问题分列 |

- [x] 交付逐轮原始值、差异图、回归日志、正式包摘要、失败清单和回退记录。用 Review Matrix、Overall Verdict、Plan-Execution Diff 汇总。视觉、编辑、离线、性能分别下结论。硬件缺失、数据无效、任一有效主测超限或新回归均不得标全部通过。
- [x] 门槛未过时报告具体场景和下一项可证伪假设。保留原 G5 交付和人工结论，不以降低画质、修改分位数、放宽门槛或无限复测替代修复。完成后停在用户验收，不进入 P3。

### 12.7 Checkpoint、回退与续接

- [x] 执行前核对批准范围。G6.1–4 已分批批准，G6.1–3 已验收。读取本节与获批子阶段，记录 active_project、active_workdir、Git 分支、HEAD、暂存与未暂存差异、未跟踪文件、正式归档和输入摘要。切换项目先核对该项目上下文及改动边界。
- [x] 每步在 E/evidence/p26-6/独立批次目录（G6.4 使用 E/release/evidence/p26-6/）保存命令、时间、环境、退出码、输入输出摘要和失败证据。回写本规格记录 Touched Projects、修改原因、实际接口、验证、未测项和下一步。回退只撤本轮自有改动，正式同步失败恢复整组受管文件，保留并发修改。
- **Plan Review**　四步覆盖测量、归因、修复和验收。已区分硬件性能与截图、正式交付与诊断夹具、既有验收与新增候选。当前没有足以指定生产改动的根因。
- **Change Log / Resume**　计划阶段只更新 A 的本规格。首次建议批准 P2.6.6.1–2，提交诊断结论后停下，第三步按证据确定改动。未获得明确的 Plan Approved 前不执行。

### 12.8 P2.6.6.1–2 Execute Log / Review · 2026-12-22

**授权与 Touched Projects**　用户已批准 P2.6.6.1、P2.6.6.2，要求诊断后停下。A（last，bc28136）新增 E/performance/ 采集与复核工具、E/evidence/p26-6/run1/ 及本规格记录。B（dev_cyc1，a06ab58）仅新增 tests/architecture-performance.mjs，直接消费 G5 正式安装模块。两仓保留既有改动。B 新脚本 lint 0 错误 0 警告，A 工具语法、归档与统计复算通过。无生产修改、无同步、无发布。

**Review Matrix**　[诊断报告](../../../benchmarks/cad-architecture-p26/evidence/p26-6/run1/diagnosis.md) · [逐轮结果](../../../benchmarks/cad-architecture-p26/evidence/p26-6/run1/summary.json)

| 评审轴 | 证据与结论 |
|---|---|
| 目标与范围 | G6.1 两批共 36 个有效样本，首批两版全超限，复测两版全达标。确认波动跨版本，未证明 G5 单独退化 |
| 接口与边界 | 正式模块 dist、归档、输入、173 个节点和 166 个实体槽映射经核对。阴影开关等单因素实验仅在临时浏览器上下文中使用，未改交付物 |
| 验证与风险 | G6.2 主光阴影重绘三对平均 GPU 开销差 5.75–6.78 ms，每帧调用差 618。静态成本可复现，实际拖动改善并非每对都复现。固定时长与界面对照不支持直接归责编辑器。系统负载与温度等未同步采样 |

**Plan-Execution Diff**　夜标准通过浏览器加载时仅替换质量与阴影尺寸生成独立运行夹具，未另存工程。B 统计返回包含逐件数组及去重汇总的对象。诊断工具分离 GPU 查询、浏览器追踪和交互对照。早期累计调用数据弃用，按帧复测。无生产候选，未执行性能优化。

**Overall Verdict / Resume**　G6.1、G6.2 诊断交付，等待用户验收；原性能项未关闭。建议后续仅考虑 A 的主光阴影更新策略，先确认收益与失效条件，B 不改生产代码。G6.3、G6.4 和 P3 均未批准，停止于此。

### 12.9 P2.6.6.3 静态阴影缓存 · Execute / Review

2026-12-22 用户验收 G6.1 和 G6.2，批准仅执行 G6.3 的静态阴影缓存。A 在 last 的 bc28136 工作区增量实施，保留原有暂存和未暂存内容。B 的 dev_cyc1 工作区无本轮改动。仅选择 A 渲染分支，其余两个候选分支不适用。

**Touched Projects / Reverse Sync**　S/extensions/architecture/shadow-cache.ts 新增 installShadowCache(handle: SceneHandle)。presentation.ts 在建筑初始化时接入。S/scripts/enable-architecture.mjs 同步注入新文件。仅独立建筑主平行光使用原 Three.js 阴影贴图。场景更新世界矩阵后，在绘制前比较投影物、材质、灯光和投影相机的有效状态，镜头平移旋转和缩放复用贴图。更新和恢复时按需重绘。地图不接管，特殊动态投影物回退重绘，销毁时恢复原回调、监听和灯光策略。未改模板、B、正式包或旧工程。

**Review Matrix**　[打开验收页](../../../benchmarks/cad-architecture-p26/shadow-review/index.html) · [汇总](../../../benchmarks/cad-architecture-p26/evidence/p26-6/candidate/review.json) · [原始对照](../../../benchmarks/cad-architecture-p26/evidence/p26-6/candidate/comparison.json)

| 办公 1080p Iris Xe，同条件各三轮 | G5 P95 毫秒 | 缓存版 P95 毫秒 | 拖动终点每帧调用 |
|---|---|---|---|
| 日间高 | 33.3 / 17.2 / 33.2 | 16.8 / 16.8 / 16.9 | 1328 → 710 |
| 夜间高 | 16.8 / 16.8 / 17.3 | 16.9 / 16.8 / 16.9 | 1328 → 710 |
| 夜间标准 | 16.9 / 16.8 / 16.8 | 16.9 / 16.9 / 16.8 | 1281 → 663 |

- 范围和效果。E/performance/cache-compare.cjs 复用 G6.1 measure.cjs，新增候选路径。90 步，逐轮 90 次输入。高档使用正式包新建的日夜离线页，夜标准沿用加载夹具。18 轮均有效，稳定减少 618 次调用。帧时间受刷新率与负载影响，不推断所有机器等比例提速。
- 缓存正确性。cache-check.cjs 在 960 × 640 编辑页面执行 16/17/16 项检查，比较变更后首帧和同机位强制重绘像素，均一致。覆盖轨道、缩放、临时移动、旋转、显隐、投影开关、透明、主光、目标、上层、恢复、提交与撤销重做等。tests/generate-3d-scene/p2663-shadow.test.mjs 的三项测试通过，含模拟上下文恢复、释放和地图隔离。未做实际 GPU 丢失测试。
- 兼容和视觉。cache-views.cjs 和 cache-review.py 验证六个日夜工程均使用同一实现，场景载荷除 sourceId 外一致。1440 × 960 六张总览与匹配参照零像素差。G5 日间开发截图与离线截图存在原有细微差异，日间采用 G5 已归档 offline 前缀截图，夜间采用 G5 夜景总览。g5-editor-browser.cjs 增加独立证据目录选项，[三套编辑冒烟](../../../benchmarks/cad-architecture-p26/evidence/p26-6/candidate/edit.log)验证椅子位移、旋转、材质隔离、墙锁定、灯位和导入。候选页面六组图片和链接均可用。旧项目不自动更新，导出请在同一工程导入。

**Plan-Execution Diff**　首次实现误把主光本身当作动态投影物，首测无收益。限制检查对象为可渲染物体后重新生成全部工程。未降低分辨率或移除描边。实际复验命令沿用 G5 的 init、enable-architecture、build-offline --current-components，证据在 E/evidence/p26-6/candidate，测试工具使用 RUN 指向该目录。回退仅撤销本轮建筑扩展导入、调用和注入清单项，移除新增缓存模块，使用原正式包重新生成；保留旧工程和既有工作区更改。

**Overall Verdict / Resume**　G6.3 候选验证通过，等待人工验收。每次绘制前仍有遍历投影物的成本，未覆盖未来任意自定义着色器或超大 CAD 负载。未执行 G6.4 的独立完整复验、30 图、20 轮生命周期或最终 ZIP，原全量性能问题保持待复验。未进入 P3。

### 12.10 P2.6.6.4 独立交付 · Execute / Review

**Touched Projects**　用户已验收 G6.3 并批准 G6.4。A 仅新增 E/release 独立交付、验证脚本及记录，回写本规格。B 只读抽验，工作区状态不变。无生产接口或正式包变更。

**Review Matrix**　[验收入口](../../../benchmarks/cad-architecture-p26/release/index.html) · [离线包](../../../benchmarks/cad-architecture-p26/release/G6-offline.zip) · [完整报告](../../../benchmarks/cad-architecture-p26/release/review.md) · [性能原始值与对照](../../../benchmarks/cad-architecture-p26/release/performance.md)

| 维度 | 复验结果 |
|---|---|
| 视觉 | 暖灰 D 30 图零差，173 节点相同，24 面墙描边及 49 项缓存对照通过 |
| 编辑 | 三工程变换、独立材质、保护、撤销重做、导入、保存、冲突拒绝与回写重建通过 |
| 离线与兼容 | 502 文件解压核验、断网 9 入口、9 组回归、模板检查和构建通过 |
| 性能 | 未过。日高 18.8 / 32.5 / 17.2，夜高 33.4 / 16.8 / 16.8，夜标准 16.8 / 16.8 / 16.9 ms。夜高首轮超过 33 ms，重载首轮 33.1 ms。20 轮无持续增长，销毁后仍计 4 纹理和 1 程序，未证明全部主动释放 |

**Plan-Execution Diff**　未更换计分样本，未放宽门槛。额外记录 WebGL 纹理调用栈。旧 G5 包摘要一致，可继续使用。下一项待验证假设为首次拖动编译开销，需独立诊断对照，未执行。

**Overall Verdict / Resume**　视觉、编辑、离线自动项通过，性能未通过。停在用户分项验收，未进入 P3。P2.5 T11 独立待验收。

### 12.11 人工结论与技术债

用户确认 G6.4 视觉、编辑与离线通过，接受当前性能表现并保留未达标记录。主测 8/9，夜高首轮 33.4 ms，原门槛仍为 33 ms。停止本轮优化，允许规划 P3。历史 P2.5 T11 不代签。

- **TD-01 · 资源释放，开放**　A 负责渲染器、环境、阴影和材质生命周期，B 配合排查构件所有权。销毁后仍计 4 纹理、1 程序，20 轮未增长，但每轮采样后强制丢失上下文。不能排除长期显存风险。见 [追踪](../../../benchmarks/cad-architecture-p26/release/evidence/p26-6/textures.json)。
- P3.5 以最大授权样本补测同一页面连续装卸 20 轮，不由测试强制丢失上下文。记录对象、显存可用读数、上下文及归属。出现持续增长、上下文丢失或残影即单列阻断并定位。关闭需逐项证明已释放或有明确复用与最终释放路径，复测无增长且画质与编辑无回归。无增长本身不销账。
- **性能跟踪**　P3.5 同机复跑 G6.4 对照并独立记录真实图纸表现，禁止以均值覆盖旧失分。新增退化单列，若首轮超限再次出现，优先验证首次拖动编译假设。优化另行决策。

<a id="cad-p3"></a>

## 13. P3 · DXF 首版闭环详细计划（Plan，未执行）

### 13.1 Research 与范围

最终目标是用户只调用 generate-3d-scene，提供一份获授权的 DXF，得到可核对原图、可修正、可编辑、可断网交付的建筑场景。第 4 节已有路线图和建议精度，本节补执行细节。最小验证单元为一张已知尺寸、两面墙和一门一窗的自制平面图，先证明比例、开口、来源和复用链路。

| 项目 | 根目录 | 当前事实与责任 |
|---|---|---|
| A · ai-for-design | D:/cyc/project/octo/test/ai-for-design | 下文 S 为 skills/generate-3d-scene。现有 S/scripts/enable-architecture.mjs 接受空工程与建筑数据，调用正式包 validateBuilding。A 负责单 Skill 路由、工具分发、确认与交付 |
| B · 3d-components | D:/cyc/project/octo/test/3d-components | src/architecture/types.ts、validate.ts、structure.ts 已有米制建筑契约。B 负责新增离线转换、诊断、叠图与独立精度评估，不改变渲染职责 |

两仓可检索文件中未找到 DXF 实图。优先独立 Node 工具，便于随 A 离线分发，避免浏览器加载解析依赖。P3.1 比较候选解析库的实体覆盖、编码、许可证与离线成本，若需 Python 或原生依赖先回写变更再决定。仅使用自研实现、可合法分发的依赖和授权数据，记录许可义务。不能满足分发条件则更换方案。

**首版边界**　先支持二维模型空间文本 DXF。按支持矩阵处理 LINE、LWPOLYLINE、二维 POLYLINE、ARC、INSERT/BLOCK、文字与尺寸线索。房间只输出可靠封闭区域，家具仅映射确认的图块。缺失内容列入报告，不凭空补家具或推断楼梯可通行。复杂曲线、外部参照、布局、二进制等不能可靠解析时显式诊断。DWG、PDF、图片、逆向写回 CAD、自动合并用户编辑、独立编辑面板、重做主题及发布均不在本轮。

### 13.2 跨仓接口（提案）

| 提供方 → 消费方 | 签名与文件 | 兼容与失败处理 |
|---|---|---|
| B → A | tools/cad/cli.mjs convert <input.dxf> --out <新目录> [--options <文件>]。内部 convertDxf(input, options) → ConversionResultV1 | 独立版本化离线包，manifest 记录工具、协议、建筑版本、依赖许可和摘要。A 校验后才调用，不依赖 B 工作区 |
| A → B | options.json v1 含 unit、已知两点及真实米数 calibration、layerMap、blockMap、levels、heightDefaults、ignoreLayers，均可选 | 明示修正优先，单位冲突或标定无效先确认。记录每个覆盖值来源，选项不改原图 |
| B → A | report.json v1 必含 status、输入摘要、工具版本、选项摘要、单位、每层正逆变换、实体统计、assumptions、issues。sources.json 按建筑 ID 记录图层、句柄、块实例路径、原始坐标和 measured/inferred/default/confirmed 来源。overlay.svg 分原图、重建、疑点层 | 退出 0 ready，2 needs-confirmation，3 unsupported，4 failed。只有 ready 提供可交付 building.json。能解析时给叠图，崩溃或损坏时 A 保底记录失败。非零不得自动注入 |
| B → 既有建筑链路 | building.json 沿用 schemaVersion 1、id、unit=m、levels、elements。Y 向上，XZ 平面。门窗引用墙及局部段位。validateBuilding 通过后交 A | 来源与置信信息独立存储。相同输入、版本、选项下 ID 和几何可复现。变更后保留未受影响 ID，拆合输出旧新映射及冲突。契约不兼容直接停止 |
| A → 用户工程 | S/scripts/import-dxf.mjs <input.dxf> --out <新目录> [--options <文件>] [--theme light或dark]，默认 light。S/scripts/lib/cad-import.mjs 的 prepareCadImport(input, options) → {status, reportPath, buildingPath?} | 先转换和校验，再复用 init、enable-architecture、build-offline。修正重跑创建独立版本，比较变更和冲突，保留原工程。普通文字、JSON、地图不调用转换器 |

问题项统一为 code、severity、对象或实体引用、原因、建议操作。示例 UNIT_UNKNOWN、UNIT_CONFLICT、AMBIGUOUS_WALL、UNMATCHED_OPENING、LEVEL_UNALIGNED、UNSUPPORTED_ENTITY。未知比例、关键结构歧义及影响通行的缺失为阻断。缺层高先合并询问，确认默认后标记。无法生成时不留半成品。图纸和逐实体报告默认留在本地审阅目录，离线展示包不携带原图、解析器、绝对路径或未授权标注。

### 13.3 File Changes 与原子 Checklist

A 测试根为 tests/generate-3d-scene/，证据根 R 为 benchmarks/cad-architecture-p3/。B 新测试放 tests/cad/。以下路径均为拟改动。每阶段独立验收并暂停，下一阶段以用户批准范围为准。

#### P3.1 冻结样本、支持矩阵与契约

- [x] B 在 tools/cad/README.md 和 src/cad/contracts.ts 定义版本、退出码、输入上限、错误分级及支持矩阵。tests/cad/fixtures/ 提供最小样例、预期建筑、诊断和错误输出。记录解析依赖取舍。
- [x] A 在 S/references/cad-dxf.md 记录路由与确认示例，在 cad-contract.test.mjs 以固定输出测试 ready、待确认、不支持、失败、未知版本和摘要不匹配。
- [x] A 在 R/samples/ 登记匿名编号、授权范围、单位、图纸复杂度和拆分。B 定义逐层墙多边形、开口、关键尺寸、通道和楼层的人工标注格式。标注独立于转换输出，双人或用户复核争议。
- [x] **验收**　双方读同一组数据。正例通过原校验，所有反例阻止工程写入。冻结至少 6 张授权图的目标集，其中至少 2 张盲测，覆盖混线、嵌套块、旋转、不同单位及多层。未集齐时记录缺口，可推进自制样例，不判实图通过。

#### P3.2 读取 DXF、标定与原图叠加

- [x] B 在 src/cad/read-dxf.ts、normalize.ts 实现 readDxf(bytes, limits) → Drawing 与 normalizeDrawing(drawing, options) → Plan2D。保留原实体，组合嵌套块的基点、缩放、镜像和旋转，处理单位、图层继承及重复实例。限制文件大小、递归深度和展开实体数，禁止自动读取外部文件。
- [x] B 在 src/cad/overlay.ts、tools/cad/cli.mjs 输出原图和诊断。A 在 S/scripts/lib/cad-import.mjs 接入诊断预览，汇总比例、图层、标高和排除项，支持两点标定及复跑。此阶段仅诊断，不签发 ready。
- [x] **验收**　tests/cad/normalize.test.mjs 与 A 的 cad-calibration.test.mjs 验证毫米、米、英寸等价图，旋转镜像及嵌套坐标正逆误差 ≤ 1 mm。破损、循环块、缺比例、冲突、超限均可定位且不生成工程。人工核对叠图方向和已知尺寸。

#### P3.3 重建建筑与精度自测

- [x] B 在 src/cad/walls.ts、openings.ts、levels.ts、reconstruct.ts 实现 reconstruct(plan, options) → ConversionResultV1。依次处理重复线、平行墙边、墙角与交点、开口归墙、边界楼板、分层与对齐。已确认图层规则优先，记录候选歧义。缺少可靠边界或楼层基准时不擅自补齐。
- [x] B 在 tools/cad/evaluate.mjs 实现 evaluate(prediction, truth) → Metrics，单独输出误检、漏检及最大偏差。tests/cad/reconstruction.test.mjs 覆盖堵门、跨墙、缺墙、错层和不可用梯井。
- [x] A 在 cad-building.test.mjs 用既有正式组件验证 building.json，生成最小样例和开发集的俯视对照。验证拾取对象到原实体的关联、未识别清单与人工修正差异。
- [ ] **验收**　自制样例按已知几何核验，开发图按 §13.4 逐图报告。相同输入重复运行结果一致，缺关键结构不得标 ready。盲测图保持封存。若确需修改建筑 schema，暂停并先评审迁移方案。

#### P3.4 单 Skill 正式集成

- [x] B 在 tools/cad/package.json、打包脚本和 tests/cad/package.test.mjs 生成可断网安装或直接运行的工具归档、清单及许可材料。隔离环境验证，无浏览器导入、无 B 工作区依赖。原组件包 0.1.1 保持不动。
- [x] A 在 S/scripts/sync-cad.mjs、S/vendor/cad/ 独立校验并同步工具。先暂存、验证和冒烟，再整体替换。损坏、版本不符或失败恢复旧组。使用 S/scripts/import-dxf.mjs 贯通正式入口。
- [x] A 更新 S/SKILL.md、S/references/architecture.md 与 cad-dxf.md。新增 cad-import.test.mjs 验证路径含空格和中文、重复导入、保留旧编辑、失败清理。建立本地叠图与工程链接，不改通用编辑器。
- [x] **验收**　仅复制 Skill、输入和已声明离线依赖到干净目录，断开 B 路径后完成 DXF → 建筑数据 → 日夜场景 → 编辑保存 → 离线重开。检查普通、地图、文字和 JSON 入口不加载 CAD。提交同步摘要、版本、失败清单与回退演练。

#### P3.5 实图盲测、全链路回归与人工验收 H3

- [ ] B 冻结工具及参数后解封盲测，先保存未人工修正的原始结果，再运行人工修正版。R/metrics/ 保存逐图明细、错误覆盖率及修正次数。盲测用于调参后改列开发集，重验需补独立盲图。
- [ ] A 在 R/review/ 交付每图原始叠图、识别差异、日夜 3D、编辑入口、完整工程和离线 ZIP。复跑 G6.4 的冻结 30 图、173 节点、描边、阴影、编辑与九组兼容检查，原基线不更新。按 §12.11 记录性能和资源债。
- [ ] **验收**　逐图满足 §13.4，离线清单一致，断网无资源缺失、外网请求或脚本异常。用户分别判断真实图纸还原、视觉、编辑和交付。只有用户明确验收后才标 DXF 首版候选。缺样或未满足精度时只报告部分完成，不转入 P4 或发布。

### 13.4 Done Contract 与计分

1. 逐图逐层在同一米制坐标内比对，统一对墙体按开洞前投影计面积，门窗另计。清晰有比例图墙体交并比 ≥ 95%。标注墙 ID 与预测墙先按几何重叠对应，拆段按同一物理墙归并，禁止跨层匹配。
2. 门、窗分别按类别、楼层、对应墙且中心距 ≤ 10 cm 做最大数量一对一匹配，同数取总误差较小者。精确率为匹配数除预测数，召回率为匹配数除标注数，均 ≥ 90%。双方为空记不适用，单边为空且有漏检或误检则失败。
3. 每条关键尺寸绝对误差 ≤ max(5 cm, 标注长度 × 1%)。层数、单位及已标注标高正确。关键墙缺失、主要通道堵塞、楼层错位直接失败。混线和不支持实体逐图说明，禁止出分后改变样本类别。
4. 每张图保留自动与修正后两栏，前者不得用后者覆盖。清晰有比例的必测图须自动达标。歧义样本必须正确提示，确认后交付的图按同一精度复验。破损等负例须安全停止。报告总输入数、自动完成数、需确认数、拒绝数及耗时。
5. 新场景逐层校验结构和灯位，存在可编辑物件时测试单件变换、改色和撤销，缺少家具时保留现状，以固定样例补测。编辑保存、导入、导出、结构保护、原图关联和离线重建分别记录。视觉由用户判断。

### 13.5 Plan Review、Checkpoint 与续接

- **Review Matrix**　范围对应第 4 节 P3。契约由 B 提供、A 先消费夹具再接正式包。几何看独立标注，视觉看固定基线与人工验收，离线看独立目录。两仓无需同时切换浏览器组件版本。
- **Overall Verdict**　可先评审 P3.1。真实授权图、标注负责人、DXF 版本与编码覆盖、依赖选择和具体输入上限尚未确认。它们在 P3.1 登记，实图不足将阻断 H3。
- **Plan-Execution Diff**　本轮只改本规格，未执行 P3，未安装依赖、同步或改代码。建议独立工具归档以隔离组件版本。旧版 G6.4、G5 和工作区改动全部保留。
- **Checkpoint**　获批后逐仓记录分支、HEAD、暂存、未暂存、未跟踪、包及输入摘要。切换前更新 active_project 与 active_workdir。每步保存命令、版本、时间、退出码和证据。失败仅回退本阶段自有改动，保留用户工程与原始报告。
- **Change Log / Reverse Sync**　回写 G6.4 人工结论与 TD-01。执行后按实测回写接口、偏差、限制、失败、回退与剩余风险。生产说明只在 P3.4 能力落地后更新。
- **原计划续接点（已由 §13.6 更新）**　当前 A，Plan 待审。建议首先仅批准 P3.1，收到对应 Plan Approved 后再执行。未批准后续开发。

### 13.6 P3.1 执行记录

**Checkpoint**　已收到 Plan Approved，仅执行 §13.3 P3.1。用户选择先用自制样例。目标为 B 提供契约、A 验证固定输出，失败不得触发写入。风险为手工预期与实际解析混淆、样本不足。无解析器开发、工程注入或许可引入。A last bc28136，B dev_cyc1 a06ab58，原改动均保留。两仓 status、diff、index 摘要在本机临时目录 cad31-35a89277-0c8b-4a16-bb4d-e44652bca751。正式包沿用 §12.10。新目标路径原均不存在。先 B 后 A，执行后回 A。

**Touched Projects / Reverse Sync**　B 新增 src/cad/contracts.ts 的 OptionsV1、ReportV1、ConversionResultV1 联合类型，tools/cad/README.md 的输入限制、标注和候选依赖比较，tests/cad/fixtures/ 的自制 L01 与四种固定结果。A 新增 S/references/cad-dxf.md、tests/generate-3d-scene/cad-contract.test.mjs、R/samples/、[验收页](../../../benchmarks/cad-architecture-p3/index.html)与[测试记录](../../../benchmarks/cad-architecture-p3/validation.txt)。未启用正式路由，未改现有模板、组件、编辑器或打包入口。

**Review Matrix**

| 范围 | 结论 |
|---|---|
| B 契约 | strict tsc 与定向 ESLint 均无报错。固定 DXF 与 options 按 LF 字节取摘要。输入上限为提案，尚未执行限制验证 |
| A 消费 | Node v24.16.0，node --test tests/generate-3d-scene/cad-contract.test.mjs 14/14。核验 A 归档摘要、B 已构建 CJS 入口一致、四条 LINE 字面记录、人工标注与正逆变换。既有校验及适配器返回六节点。测试要求并列 B 与其已构建 dist |
| 失败路径 | 三种非成功状态及协议、输入、选项、退出码、阻断项、建筑、来源、叠图、非成功携带建筑等反例均未调用内存写入探针。未实际创建用户工程 |
| 交付 | 断网 Chromium 验证 390 和 1280 像素宽无页面横向溢出，4 个本地链接存在。实图 0/6、盲测 0/2，仅冻结席位，缺口见[样本登记](../../../benchmarks/cad-architecture-p3/samples/README.md) |

**Plan-Execution Diff**　按用户要求先用自制样例，负例为模拟工具响应。额外提供静态尺寸示意页。未对实际解析或第三方 CAD 软件互操作作结论。未选定或安装新依赖。真实图纸授权、标注复核、实测精度及 H3 仍待后续。

**Overall Verdict / Resume**　P3.1 自制范围自动验证通过。用户确认「验收通过」，范围为 L01 自制样例的尺寸、假设、输出及失败处理。真实图纸精度与盲测仍待验收。当前 A。下一单元 P3.2 尚未批准。回退仅撤本轮新文件及本规格本轮记录，不触碰既有暂存和工作区变更。

### 13.7 P3.2 执行记录

**Checkpoint**　Plan Approved，仅 §13.3 P3.2，B 读取、标定和叠图，A 诊断与复跑。禁止 ready、建筑重建和写入工程。验证单位、块变换、反算、失败隔离与人工叠图。A last bc28136、B dev_cyc1 a06ab58，各仓 status、diff、index 保存于本机临时目录 cad32-e9699f99-eb5b-4365-9c78-e17af6d78bc0。L01 与正式包摘要同前。保留所有既有改动。先 B 再 A。

**Touched Projects / Reverse Sync**　B 新增 src/cad/read-dxf.ts、normalize.ts、overlay.ts、tools/cad/cli.mjs 与 tests/cad/normalize.test.mjs，更新契约和工具文档。A 新增 S/scripts/lib/cad-import.mjs、cad-calibration.test.mjs、R/preview.mjs、preview.html 和 p32 证据，更新 DXF 参考说明。没有修改正式组件包、模板或用户项目。

**接口**　Node 24，B 的 readDxf、normalizeDrawing、overlay 经 convert 命令供 A 的 prepareCadImport 调用。confirmScale 为可选的显式冲突确认。预览仅支持文本 AC1015 的二维子集。未标定不标米。报告、原始实体记录、展开几何及 SVG 均写入新目录，预览退出 2，未实现建筑识别或 ready。复现时在 A 执行 node benchmarks/cad-architecture-p3/preview.mjs <全新目录>。

**Review Matrix**

| 项目 | 结果 |
|---|---|
| 自制 L01 | [交互叠图](../../../benchmarks/cad-architecture-p3/p32/index.html) 对照 P3.1 独立标注，4 条线 8 个端点最大偏差 0 mm。缺单位显示 6000 × 4000 原始单位，标定 6 m 后与图头定标 6 × 4 m 的 SVG 相同 |
| 两仓测试 | [39 项通过](../../../benchmarks/cad-architecture-p3/p32/tests.log)，B 15、A 标定 10 和原契约 14。含米、毫米、英寸、块基点、重复、层继承、旋转、镜像、正逆变换、混乱输入、限额、冲突确认和输出隔离 |
| 工程 | B strict tsc 通过，定向 ESLint 0 错误，[83 项警告](../../../benchmarks/cad-architecture-p3/p32/lint.log) 含 64 项数字常量、函数长度和复杂度等。未更改规则。断网 Chromium 验证 390 与 1280 宽度、双层开关、6 个链接与 3 份 SVG |
| 限额 | 另用内存构造 10 万条 LINE，Node 单次读取和归一约 1362 ms，进程峰值 RSS 243480 KiB，未计写盘与绘图。100001 条及 16 MiB 加 1 字节均拒绝。非真实图性能承诺 |

**Plan-Execution Diff**　选用自研有限读取器直接保留组码，未引入外部包。预览变换仅针对模型空间，来源按实例而非尚不存在的建筑 ID 记录。独立 SVG 展示范围，问题见报告。另增组码、字符与展开点预算。圆弧离散、标注仅为线索，真实文件兼容、跨层对齐与精度尚未验收。未提前分发工具，开发桥要求 A、B 并列。回退只撤本轮新增文件及本轮文档和类型增量。

**Overall Verdict / Resume**　当前 A，P3.2 自动项通过，等待用户核对方向、尺寸和标定前后结果。保留 §13.3 人工验收复选框未勾选。未执行 P3.3。

### 13.8 P3.3 · Execute / Review

**Checkpoint**　用户明确通过 P3.2 并批准 P3.3，先用自制样例。按 §13.3、13.4 验证建筑重建、开口、楼层、来源、人工修正与逐图指标。A last bc28136，B dev_cyc1 a06ab58。两仓状态及暂存、未暂存摘要留存于本机临时目录 cad33-41ab5b41-32f7-4f69-99d4-f13d21441b2c。已有变更保留。先 B 后 A。不得将 L01 开放墙段推断为完整房间，不解封盲测，不正式同步。

**Touched Projects / Reverse Sync**　B 的 src/cad/walls.ts、openings.ts、levels.ts、reconstruct.ts 实现结构重建。tools/cad/reconstruct.mjs、evaluate.mjs、README.md 与 tests/cad/reconstruction.test.mjs 提供独立入口、评分和负例。tsconfig.app.json 增加 allowImportingTsExtensions，使 noEmit 类型检查与 Node 24 的显式 TS 导入一致。A 新增 tests/generate-3d-scene/cad-building.test.mjs、R/capture.cjs、compare.mjs 和 p33 目录。未改正式组件、模板、Skill 路由或既有预览。

**Review Matrix**　[验收页](../../../benchmarks/cad-architecture-p3/p33/index.html) · [指标、限制与复跑](../../../benchmarks/cad-architecture-p3/p33/README.md) · [测试日志](../../../benchmarks/cad-architecture-p3/p33/tests.log)

| 维度 | 验证结果 |
|---|---|
| B 几何 | 三份最终自制图四个楼层墙体 IoU 100%，适用门窗精确率和召回率 100%，最大误差 0 mm。L01 不补板，R02 首次因图层未确认阻断，手工映射一次后通过，M03 给定基准后分层对齐。不能外推实图 |
| B 异常 | 堵门、跨墙、缺墙、平行歧义、标高或平移错误、边界缺失、不可用梯井、洞口重叠等阻断。确认重线去重、分段面积、误检漏检、稳定重跑 |
| A 验证 | 正式归档和 B 的 CJS 产物一致。复用模板生成三个独立日间离线预览，断网浏览器验证 27 个构件场景对象及其源句柄映射，保存四张俯视、三张总览。390 与 1280 宽度核对切图、开关、来源按钮和文件链接。未穷举人工射线拾取或编辑保存 |
| 工程 | 两仓 CAD 相关 58 项通过，B 重建入口严格类型检查通过，定向 lint 0 错误、67 警告，主要为数字常量、函数风格及复杂度。未重跑全库检查 |

**Plan-Execution Diff**　额外生成可旋转预览。M03 修正自制图中无平台的二层外门为窗后同步修订标注并重新生成。只评估合成样例，未取得实际开发图或盲测图。首版需显式图层和层基点，仅支持轴对齐矩形完整楼板。未迁移建筑 schema，未发布。回退只撤本阶段专有文件、文档增量及 B 类型检查配置增量。

**Overall Verdict / Resume**　P3.3 自制样例自动验证通过，保留人工验收项。当前 A，等待用户核对局部、双室、双层及一次人工修正。未进入 P3.4。

### 13.9 P3.4 · 正式集成

**Checkpoint**　用户在 P3.3 后确认继续并批准下一步。本轮按 §13.3 P3.4 交付离线转换、校验与回退、独立工程生成、编辑及旧入口回归，不进入实图盲测。A last bc28136，B dev_cyc1 a06ab58，先 B 后 A。两仓状态、差异及索引摘要存本机临时目录 cad34-07f4f90f-4f06-4ce6-a9e3-93657bbc8b52。0.1.1 归档沿用 §12.10，R02 输入摘要 c4684b54f728b605dfb37662ff192589f6db323998b8364b0a0d874de8cb4241。保护已有编辑和受管文件。风险为跨仓路径、协议漂移和中断时半成品。

**Touched Projects / Reverse Sync**　B 在 tools/cad 新增 package.json 和 package.mjs，更新 cli.mjs、README.md 与 tests/cad/package.test.mjs。A 在 S/scripts 新增 sync-cad.mjs、lib/cad-package.mjs、import-dxf.mjs，替换 lib/cad-import.mjs 的跨仓开发路径，独立同步 S/vendor/cad，.gitattributes 保持工具字节。更新 S/SKILL.md、两份参考文档、cad-import.test.mjs 及 R/p34。模板、通用编辑器和正式组件 0.1.1 未修改。

**Review Matrix**　[验收页](../../../benchmarks/cad-architecture-p3/p34/R02/index.html) · [离线 ZIP](../../../benchmarks/cad-architecture-p3/p34/R02-offline.zip) · [证据、摘要与回退](../../../benchmarks/cad-architecture-p3/p34/README.md)

| 范围 | 结果 |
|---|---|
| 分发 | 工具 0.4.0 可独立运行，含许可材料。归档校验、版本拒绝、暂存冒烟、故障回退及半成品清理通过 |
| 独立生成 | R02 中文空格路径，首次疑点阻断，修正后日夜生成。开发保存、重建、断网重开、重导变化与旧编辑保护通过 |
| 兼容 | 移除 CAD 工具后普通、地图、文字、JSON 初始化与注入通过。CAD 62 项通过，定向 lint 0 错误 8 警告 |
| 离线 | 原始及解压后日夜预览和编辑入口分别通过，软件浏览器未重测 GPU 性能 |

**Plan-Execution Diff**　增加 both 和 previous 选项。preview 仍供诊断，convert 在结构条件满足时才允许 ready。工程输出新目录，附本地审阅页。旧版冲突按源码场景文件摘要提示，不自动合并。额外交付离线 ZIP。应用层异常已演练，未模拟强制断电。未作 npm 发布、全库 lint 或真实图纸验收。

**Overall Verdict / Resume**　P3.4 本地自动验收完成。当前 A，等待用户验收。P3.5 未执行，实图和盲测缺口仍为 6 张及其中 2 张。P2 性能与资源记录保留。

### P3.4 视觉复验 · 墙脚接触阴影

用户反馈 R02 俯视时墙端出现横竖黑带。旧预设把家具阴影的外扩比例用于墙长，6 米墙对应约 10.38 米的阴影片。A 的建筑表现层改为沿墙长截在真实端点，向内最多 0.1 米渐隐，短墙最多取长度的三分之一。横向柔化、家具接触阴影、主光、材质、缓存和编辑逻辑不变。B 的几何与 CAD 数据无须修改。

更新 P3.3 预览和 P3.4 双主题工程及离线包。保留 P2 历史验收原件。[复验页](../../../benchmarks/cad-architecture-p3/wall-review/index.html)覆盖 6 个场景、10 组场景与主题组合，累计检查 68 个墙体阴影片，均未越过墙段端点。10 项自动测试通过。住宅及办公室 49 项缓存对照与强制重算的像素差异均为零。左侧仅复现旧阴影几何，右侧使用当前实现。等待用户复验墙角、隔墙末端和室内明暗层次，未进入 P3.5。

### P3.5 · H3 部分执行，实图待补

**Checkpoint**　用户已验收 P3.4 阴影修复并批准 P3.5。A last，B dev_cyc1。B 使用已有重建与计分工具，无生产代码变更。A 在 benchmarks/cad-architecture-p3 下新增 metrics、p35、review 等验收材料。冻结摘要见 [freeze.json](../../../benchmarks/cad-architecture-p3/p35/freeze.json)。保留原图和原基线，不用合成图补真实席位。

**Validation**　[验收页](../../../benchmarks/cad-architecture-p3/review/index.html)与[自制图计分](../../../benchmarks/cad-architecture-p3/metrics/README.md)。开发图 0/4，盲测 0/2，未解封。3 张合成图自动完成 2、需确认 1、拒绝 0。已确认结果与内置 0.4.0 包一致。下列记录位于 p35。

- tests.log 共 72 项通过。outline.log 描边通过，49 项缓存对照差异为零。editor.log、editor-offline.log、rebuild-*.log 记录三套工程变换、改色、撤销、结构保护、导出导入、保存重开与离线重建通过。核对 R02 离线包 9 个文件，两个主题的 8 个文件与原工程一致。
- G6.4 原截图环境 30 张与 173 节点复核，节点一致。9 张基准图零差，21 张启用接触阴影的画面差异占 1.32% 至 9.75%，与 P3.4 墙端收边变更相符。逐图见 report.js 和验收页，待人工判断，未替换旧图。390 和 1280 宽复验链接、图片和页面宽度通过。
- matrix.log、injection-reference.log 原协议 9 组通过。额外硬件浏览器首轮 ordinary 和 brief 出现 favicon.ico 404，见 favicon.log，未修改模板。首次资源测试误计了测试自身监听器，更正后保留业务监听器检查。装卸过程未强制丢失上下文。
- performance.json 同机办公样例 18 轮有效。P95 超过 33 ms 同页 2/9、重载 7/9，原 G6.4 各 1/9。夜间标准档第三轮与重载组存在新增超限，未达标。运行期有其他回归任务，不能归因于某项改动。建议后续隔离复测。lifecycle.log 办公样例预热后连续 20 轮无增长或上下文丢失，卸载后仍有 4 纹理和 1 程序计数，无独立显存字节读数，技术债未关闭。

**Plan-Execution Diff / Resume**　当前仅自制回归可验收。待补授权范围、独立标注及 4 张开发图与至少 2 张盲测图，确认冻结版本后独立盲测，按 §13.4 交付每图双栏结果、叠图、工程与离线包并用最大授权图复测资源。H3 未通过，不标候选、不进入 P4、不发布。

**P3.5 续接**　用户已验收自制样例和工程回归。真实图纸继续征集，见 [ADS 候选](../../../benchmarks/cad-architecture-p3/samples/real-dxf.html)。仅核对档案与许可，下载受站点验证阻挡。实图 0/6，盲测 0/2，H3 未完成。

### P3.5.1 真实开发图首次转换 · 待验收

沿用已批准的 P3.5，本次只诊断四份原图。8 份候选已取得并核对 ADS 校验值。D01 至 D04 使用 A 的 node skills/generate-3d-scene/scripts/import-dxf.mjs <原图> --out <独立新目录>，未指定 options。盲测 H01、H02 与两份备用未解析。见[首次结果与原始报告](../../../benchmarks/cad-architecture-p3/p351/index.html)。

四份均为 AC1032，退出 3。B 的 src/cad/read-dxf.ts 在 HEADER 只接受 AC1015，正式工具 0.4.0 在识别之前明确停止。四份输入摘要与报告一致。0 成功、0 待确认、4 不支持，几何指标不适用。独立统计仅用于定位，未绕过转换器版本检查。D04 明示米，另三份未声明单位。未修改任一项目的转换代码。P3.5.2 建议先以 D04 验证格式兼容及空间分离，再处理其余三张的标定。H3 仍未完成。

## 14. P3.5.2 · 生成端统一使用 ezdxf（Plan，待批准）

### 14.1 Checkpoint 与 Research

**目标**　让已授权的 AC1032 实图进入可核对的模型空间预览，先解决文件读取，再判定能否重建。用户已选择本机 Python + ezdxf。保留一个 generate-3d-scene Skill、原模板和通用编辑器。此决议更新 §13.1 的 Node 优先假设与 §13.9 的旧分发说明。当前只做计划，不安装、不改实现、不运行盲测、不发布。

**项目登记**　工作根为 D:/cyc/project/octo/test。A = ai-for-design（last），S = A/skills/generate-3d-scene。B = 3d-components（dev_cyc1）。R = A/benchmarks/cad-architecture-p3。当前 active_project=A，active_workdir=A，change_scope=local，仅回写本规格。后续批准跨仓执行时先 B 提供契约、再 A 消费。切仓前记录目录、分支、已有改动、活跃规格、输入与包摘要，不覆盖已暂存或未提交成果。

**证据**　[R/p351 首跑](../../../benchmarks/cad-architecture-p3/p351/index.html)四份原图均在 B/src/cad/read-dxf.ts 的 AC1015 检查停止。此前临时环境用 ezdxf 1.4.5 只读实测如下。正式阶段需复现，不能拿临时环境当交付物。

|开发图|版本 / 单位码|模型空间顶层实体|实际使用图层|顶层 INSERT|
|---|---|---:|---:|---:|
|D04 Sheffield|AC1032 / 6，米|1,906|13|187|
|D01 Hexham 地面层|AC1032 / 0，未指定|22,005|92|5,693|
|D02 Hexham 一层|AC1032 / 0，未指定|18,739|90|5,690|
|D03 Hexham 二层|AC1032 / 0，未指定|17,952|90|5,686|

这些数字来自 modelspace() 顶层迭代，未展开块。P3.5.1 的 ENTITIES 原始记录含属性、序列结束和图纸空间，计数不能直接等同。四份仅覆盖两个项目。H01、H02 和两份备用继续封存，不用盲测调参。沿用 §13.4 逐图质量标准，未取得独立标注不宣称精度达标。

### 14.2 Innovate 与实施边界

|路线|决策与理由|
|---|---|
|继续扩写 TS 文件解析器|版本、编码与 CAD 数据结构需持续维护，四份实图已在入口停止，放弃作为长期路线。|
|捆绑解释器或长期维护双解析器|平台构建、分发体积与双路径结果不一致的成本较高，本期不做。|
|本机 CPython + 独立 venv + ezdxf|采用。Python 负责读取 DXF，TypeScript 继续处理几何与建筑语义。旧读取器只用作过渡对照，正式路线不静默回退。|

**生成路径**　用户提交 DXF → A 检查 Node 和 CAD 环境 → B 的 Node CLI 调用 Python → B 适配为 Drawing → normalizeDrawing → 叠图与显式确认 → reconstruct → building.json v1 → A 现有建筑注入、模板、编辑器、打包。Python 在文件读取后退出。普通场景、地图、直接输入已有建筑 JSON、前端二次构建与离线浏览均不走 Python 检查。重新解析 DXF 才重新需要生成端环境。

**范围外**　不新增 Skill、常驻服务、Python 渲染器或在线转换；不做 DWG/PDF、自动猜单位、任意混层识别或新建筑 schema。保留 P2 已验收的配色、描边、墙脚阴影、静态阴影缓存、编辑保护与技术债。对方项目只作功能参考，不引入其代码、样式或样例。

### 14.3 依赖管理与缺失处理

1. **Node 先行**。沿用 S/SKILL.md、scripts/ensure-env.mjs 与 scripts/install/install.ps1、install.sh。无 Node 时先由 Skill 调用现有平台脚本的 RuntimeOnly 模式，重检 Node/npm。CAD 仍需 Node ≥24，不能把普通 Node 检查成功等同于 CAD 可用。两者都缺时先解决 Node。现有通用安装器不增加 Python。
2. **仅 DXF 路由准备 Python**。A 新增 CAD 专用检查入口，优先检查显式 SCENE3D_CAD_PYTHON 指向的绝对可执行文件，再复用有效缓存，否则探测 Windows 的 py -3.12、python 或 macOS 的 python3.12、python3。显式路径无效立即说明，避免误用别的环境。实际运行探针核对 sys.executable、CPython 版本、架构、venv 和 pip 可用性，识别商店占位程序、超时和损坏环境。首批承诺 Windows x64 CPython 3.12，macOS 按架构补锁和实测后再列支持；其他版本先报告不兼容，不影响普通生成。
3. **本机没有 Python**。沿用 Node 的检查、提示、复检流程。首版不写第二套解释器下载器。返回 PYTHON_MISSING、所需版本、[官方获取入口](https://www.python.org/downloads/)、按当前用户安装的引导和指定现有解释器的方法。已获安装授权且有适用的官方安装渠道时可由 Skill 协助完成；需要管理员凭据、系统交互或企业审批时由用户处理。禁止静默升降级系统 Python、改全局 PATH 或移除其他版本。安装后在新进程复检，原命令重试，不要求重新上传图纸。完全离线且缺解释器时明确需要本地安装介质。不得将缺环境报告为图纸错误。
4. **自动管理依赖**。B 维护直接依赖与分平台完整锁，首选 ezdxf==1.4.5。此前临时目录出现 numpy、fonttools、pyparsing、typing_extensions，具体版本按干净环境重新求解、验证和记录。锁定全部传递依赖版本、wheel 哈希、来源及许可。A 用现有外部环境根（支持 SCENE3D_ENV_DIR）下 cad/python/<平台架构>/<解释器指纹>/<锁摘要>/ 管理 venv，不写仓库、模板、用户全局 site-packages 或生成工程。解释器指纹包含实际路径及完整版本，锁不变可复用。
5. **安装与恢复**。准备阶段用目标解释器创建 venv，以该环境的 python -m pip 安装，仅接受锁内二进制 wheel 和完整哈希，运行 pip check、版本核验与最小 DXF 试读。无须激活环境。采用进程锁、版本目录与完成标记，原地创建，验收前不切换有效指针。中断只清理本次未完成目录，损坏缓存另建后复验。保留上个可用组合。每次导入执行轻量检查，命中后不访问网络。严禁转换过程中临时升级。
6. **联网和断网**。首次在线准备仅访问已配置的可信软件源，不上传图纸。可在同平台同 ABI 的准备机下载锁内 wheel，以 SCENE3D_CAD_WHEELHOUSE 指定本地目录，用 no-index、find-links、require-hashes 安装。断网模式无网络回退。缓存缺失给出具体缺包和恢复步骤。离线转换另需本机解释器；完整 3D 构建仍须现有 Node 编译缓存。离线浏览仅需支持 WebGL 的浏览器。没有 Python 的前端交付物不含转换器或 wheel。
7. **许可与溯源**。A、B 的工具分发保留自研许可及第三方材料，随附 wheel 时逐包核对许可与通知，单独登记样本来源。前端按实际依赖保留既有许可文件。参考 [ezdxf 格式与许可](https://ezdxf.readthedocs.io/en/stable/introduction.html)、[venv 不可直接搬迁](https://docs.python.org/3.12/library/venv.html)、[pip 哈希校验](https://pip.pypa.io/en/stable/topics/secure-installs/)。

### 14.4 Contract Interfaces 与签名（拟定）

|提供方 → 消费方|接口及职责|兼容与迁移|
|---|---|---|
|B 发行工具 → A 同步器|@a3d/cad-offline 拟升 0.5.0，工具清单协议 2。包含 cli.mjs、Python 读取脚本、平台锁、版本与许可材料。记录各文件 SHA-256、Python ABI、ezdxf 版本及桥接协议。|工具包布局变化，旧白名单必须同步迁移。外部报告、选项、建筑文档仍 v1，组件 0.1.1 不随之升级。|
|A 环境管理 → B CLI|ensureCadPython({mode, pythonPath, envRoot, wheelhouse, offline}) → {executable, version, lockSha256, reused}。mode 为 check 或 prepare。仅将核验后的 venv 解释器绝对路径经子进程环境 SCENE3D_CAD_PYTHON 传给 CLI。|用户入口与参数顺序不变。A 负责自动准备，B 单独运行接受指定解释器并检查依赖，不负责联网安装。|
|B CLI → Python|readModel(inputPath, limits) → CadModelV1。只读经校验的输入快照，参数数组启动，不拼接 shell。输出私有临时目录中的 UTF-8 JSON，标准错误只给有限诊断。|内部新协议独立版本化。输入 SHA-256 始终针对原字节，成功、失败、超时均清理临时文件。|
|B 适配器 → 既有 TS|toDrawing(model, limits) → Drawing。恢复 blocks Map、entities、layers、unitCode、unit 与受限字段。继续调用 normalizeDrawing、overlay、reconstruct。|原 handle 和块实例链可追踪；无法得到原行号时显式标为未知，单独保存稳定记录序号，禁止伪造行号。|
|B 输出 → A 导入|prepareCadImport(input, {out, optionsPath, convert}) 保持原调用。新增可选 parser 诊断，记录工具、解释器、读取库、单位来源、过滤及未处理统计。|0 ready 才生成建筑；2 needs-confirmation 必须有预览证据；3 unsupported 表示输入不支持；4 failed 表示环境或执行失败。环境预检失败时 CLI 外层退出 4，输出结构化诊断，不留下工程或冒充已有预览。|

**数据规则**　CadModelV1 记录 DXF 版本、原单位码、使用图层、模型空间实体、可达块定义、原始句柄、块基点及插入变换、实体类型计数和异常。Python 只读模型空间，不加载外参，不执行外部资源。保留 LINE、弧、轻量和传统多段线、INSERT 等的必要几何及 OCS 数据。由 TS 单处处理嵌套、旋转、镜像、比例、图层继承、标高与 XZ 映射。对圆、样条、曲线凸度、属性、阵列、代理和特殊坐标系逐类标明支持程度，不能表达的内容凭引用报告。图纸空间按规则排除，模型空间内的标题栏、详图仍须审阅。零单位、已知尺寸冲突、未解析关键块或未确认语义不得 ready。只用既有 OptionsV1.unit、calibration、confirmScale、layerMap、blockMap、ignoreLayers、levels 等有依据的选项。原图、自动结果和人工确认结果分开存放。

**限制与失败**　保留原输入 16 MiB、选项 1 MiB、单行 65,536 字节、150 万组码、10 万实体、25 万展开项与深度 16 的保护，在调用 ezdxf 前完成适用的字节与结构预检，转换后复查计数、非有限数、重复引用与循环。先支持已验证的文本 AC1015、AC1032。禁止改版本头、静默删实体或自动修复原件。中间文件拟限 128 MiB，单次转换沿用 60 秒上限，安装单独计时，超时终止进程树。超过预算单列证据并评审。环境错误细分为缺解释器、版本、venv、锁、wheel、网络、导入失败与超时，附操作提示。失败不写 building.json、不覆盖原目录。

### 14.5 File Changes 与原子 Checklist

以下均为待执行任务。新增文件名为拟定落点。每阶段按 B → A 顺序推进，保存命令、退出码、版本、差异、失败输入摘要和验收入口至 R/p352/阶段号。每阶段完成后停下交用户验收，未批准不进入下一阶段。

#### P3.5.2.1　冻结契约与环境验证

- [ ] **B** 在 tools/cad/README.md、src/cad/contracts.ts 定义桥接模型、版本、错误和支持矩阵。在 tools/cad/python/ 新增 requirements.in、locks/、第三方清单和最小读取探针。以干净 Windows x64 CPython 3.12 重建锁，验证依赖齐全。tests/cad/ 增加手工标注的双版本同几何夹具，覆盖块和图纸空间。
- [ ] **A** 在 S/scripts/lib/cad-python.mjs 和 scripts/ensure-cad-env.mjs 建立检查与准备入口，复用原外部环境根。tests/generate-3d-scene/cad-python.test.mjs 覆盖解释器探测、缺失提示、并发、缓存和恢复。先用隔离候选清单验证，不切换正式包。
- [ ] **验收** 新机模拟无 Node、无 Python、两者均无、显式路径错误、版本不符、缺 pip、路径含空格和中文。覆盖首次在线准备、第二次断网命中、离线 wheel 新建、缺包及哈希不符拒绝。不得卸载本机软件模拟缺失。D04 探针读出 1,906 条顶层记录和米单位。检查无普通生成副作用，交环境矩阵与耗时、磁盘占用。此阶段只证明环境和接口。

#### P3.5.2.2　统一读取与 D04 几何核对

- [ ] **B** 新增 tools/cad/python/read_model.py、tools/cad/read-model.mjs、src/cad/adapt-model.ts。将 src/cad/read-dxf.ts 的公共类型、限制、错误与旧读取实现解耦。在 tools/cad/cli.mjs、reconstruct.mjs 增加候选路径，单独审查 src/cad/normalize.ts、levels.ts、overlay.ts 的坐标和来源。新增 tests/cad/reader.test.mjs。旧路径仅在隔离对照中保留。
- [ ] **A** 在 R/p352/02/ 以候选 CLI 生成 D04 原始叠图、分层开关、来源查询和未处理明细。tests/generate-3d-scene/cad-calibration.test.mjs、cad-contract.test.mjs 核对预览契约。此时尚不改生产路由。
- [ ] **验收** AC1015 的 L01、R02、M03 对比旧版语义、尺寸、开口与来源。新旧字段差异须逐项说明。两个版本的标注夹具坐标误差 ≤1 mm，模型空间无布局图框混入，旋转、嵌套、镜像无重复变换。D04 核对 1,906 / 13 / 187，抽查至少 10 个跨图层实体及 3 个块实例，原图坐标往返误差 ≤1 mm。关键未支持内容须阻止 ready。提交可审阅的二维结果，不能用读取成功替代三维验收。

#### P3.5.2.3　工具打包、正式同步与统一入口

- [ ] **B** 修改 tools/cad/package.json、package.mjs、cli.mjs、README.md 和 tests/cad/package.test.mjs。发布候选包到隔离目录，校验完整清单与依赖锁。CLI 的 preview、convert、开发用 reconstruct 全部走同一读取路径。保留旧包摘要和回退材料，检查所有 readDxf 调用、历史复现实验及测试引用再移除生产旧入口。
- [ ] **A** 修改 S/scripts/lib/cad-package.mjs、cad-import.mjs、scripts/sync-cad.mjs、import-dxf.mjs、SKILL.md、references/cad-dxf.md、references/generation-contract.md。按协议 2 检查清单、解包大小、平台和可信摘要，更新 vendor/cad 只能走同步器。同步时先校验脚本与锁，再准备隔离环境并分别冒烟两种版本，最后原子切换。更新 tests/generate-3d-scene/cad-import.test.mjs。普通 ensure-env 不引入 CAD 依赖。
- [ ] **验收** 隔离 A 与 B 源目录，借助 A 正式入口独立验证 AC1015、AC1032、未知版本、损坏文件、超限、脚本被改、缺依赖、子进程超时和中断恢复。缺环境首先给恢复提示，修复后重试同一命令成功。故意损坏候选包后旧版可用。旧工程未被覆盖。无 options 的合法输入进入可核对预览。核实只在 DXF 路由启动 Python，不额外安装第二个 Skill。

#### P3.5.2.4　四图复跑、标定与建筑重建

- [ ] **B** 以 §14.1 顺序先 D04，再 D01–D03。仅针对有证据的读取、几何或映射缺陷补 tests/cad/normalize.test.mjs、reconstruction.test.mjs，按需改 src/cad/normalize.ts、levels.ts、walls.ts、openings.ts、reconstruct.ts。改包后重走 .3 的同步与负例。未经评审不扩建筑 schema，不写入文件名特判。
- [ ] **A** R/p352/04/图号/auto 保存无人工配置首次输出，confirmed-N 保存逐次修正及 options、依据和差异。先核对四张输入 SHA-256 与 R/p351/run.txt。按图层及块展示候选，标出详图、注释和混层。D01–D03 用可信标注尺寸校准并用另一条独立尺寸复核，楼层对齐须有共同基点和标高依据。没有依据就展示待确认清单。满足条件的工程沿用 S/scripts/import-dxf.mjs 的双主题输出。
- [ ] **验收** 四份必须通过文件读取并生成可打开的模型空间叠图，逐图匹配表中计数，记录展开前后、排除、未支持实体与人工修正次数。各跑两次，剔除时间及绝对路径后数据一致。D04 为首个 3D 目标，须核实墙、门窗、尺寸、标高和来源。按 §13.4 检查每层墙 IoU ≥95%、门窗各自精确率与召回率 ≥90%、尺寸误差 ≤ max(5 cm, 1%)，关键结构缺失直接失败。未出 3D 或无独立标注的图只能记部分完成。实图不可建时提供复现证据与下一步，禁止手建模型充当自动结果。

#### P3.5.2.5　前端独立交付与回归

- [ ] **B** 在 tests/cad/package.test.mjs 与建筑组件测试中检查 Python 桥只存在于生成工具，浏览器组件依赖图不含 CAD 工具、Python 或启动子进程的入口。记录工具归档、平台锁和组件版本。
- [ ] **A** 新增 tests/generate-3d-scene/cad-delivery.test.mjs。用 R/p352/05/ 隔离检验源码、构建产物、ZIP 与网络请求。原模板、编辑器和地图默认不改。每份 ready 项目交付日夜预览、编辑入口、可二开源码和独立离线 ZIP。另以 R02 固定场景兜底验证工程链路并独立标识，不能替代真实图纸。
- [ ] **验收 A · 无 Python 的生成端非 CAD 路径** 隔离解释器与缓存，普通场景、地图、已有 building.json 注入、保存与重新构建可用。仅重新导入 DXF 给出环境引导。验证 Node 构建清单、生命周期脚本及进程树无 Python 调用。
- [ ] **验收 B · 前端源码** 在无 Python、无 B 仓库、无 Skill 外部路径的干净环境，仅提供约定 Node/npm、前端依赖及随工程交付的构建材料，验证安装、启动、编辑与生产构建。若原工程尚需 Skill 构建脚本，则补齐独立前端构建说明与所需材料后复验，不把依赖本机路径的成功记为独立通过。
- [ ] **验收 C · 客户离线包** ZIP 仅包含既有前端白名单。递归确认无 .py、.pyc、venv、解释器、wheel、解析工具、原 DXF 和机器路径。无 Node/Python、断网、新目录解压后由浏览器直开，双主题渲染、相机、结构保护、可编辑对象变换和撤销、导入导出可用，无外网请求、资源缺失和脚本错误。离线保存沿用变更记录语义。
- [ ] **验收 D · 回归** 重跑现有 CAD 测试及 §13.3 固定建筑、地图与普通场景兼容检查，比较 P3.5 已验收阴影结果并保留 G6.4 原基线，记录既有性能未达标及资源债。实图性能、最大图连续装卸 20 轮与用户视觉验收按 H3 原要求单列；本期不顺带优化。汇总首次准备、热启动、解析、重建和前端包体差异。

### 14.6 Review Matrix、恢复与批准边界

|评审轴|计划判断|执行时必须取得的证据|
|---|---|---|
|需求覆盖|计划覆盖|两个项目清单、五阶段、用户无 Python 时的恢复路径、源码及离线网页独立验证。|
|设计与接口一致性|有条件可行|四图试读仅支持选型。桥接契约、来源、块变换、工具协议 2 及 v1 输出须通过 .1–.3；有破坏性变更先回到 Plan。|
|验证与风险|待实测|跨环境安装、四图独立标注、重建和交付仍未执行。三张图单位未知，实图可能需要超出本期的语义规则，不承诺全部自动建模。|

**故障与回退**　每次准备记录两仓差异与包摘要。新环境失败保留旧指针；同步失败恢复上一整套 A 适配器、版本清单、B 工具包与锁的匹配组合，不单改哈希。回退到 0.4.0 时明确仅支持原 AC1015 范围。已生成的前端工程独立保留。原始失败证据不覆盖，输出目录按批次新建。

**Overall Verdict / Plan-Execution Diff**　仅计划完成，尚无实施或通过结论。相对旧计划，增加生成端 Python，取消自带解释器和长期双读取路线，保持前端交付边界。Touched Projects 仅 A 的本规格，B 只读。Change Log 记录用户选择及验收边界，旧章节作为历史证据保留。

**Resume**　待用户发出 `Plan Approved` 并指定范围。建议先执行 P3.5.2.1，验收环境与契约后再推进。未经新批准不解封盲测、不进入 P3.5.3 或 P4，不发布。

### 14.7 P3.5.2 Execute / Review 与恢复点

**Change Log**　用户先批准 .1，随后要求连续执行并自测至可达阶段。本轮完成读取链路，执行 .4 开发集和 .5 可独立验证的回归。人工 H3 仍待验收。详见[实测记录](../../../benchmarks/cad-architecture-p3/p352/README.md)。

**Touched Projects**　A ai-for-design（last）在 generate-3d-scene 的 scripts、vendor/cad、引用文档及测试接入环境准备、协议 2 和正式同步。B 3d-components（dev_cyc1）修改 tools/cad、src/cad、tests/cad，提供 Python 读取、来源与块变换、归一化及叠图。工具 0.4.0 → 0.5.0，包 SHA256 为 c3ee0380b805220ca00fbaf575c3fca566286e474f236160b447120c36445cec。回退沿用 §14.6 整组策略。

|Review Matrix|执行证据（p352 下）|结论|
|---|---|---|
|.1 环境|01 的 cold、online、env-tests 日志。缩短虚拟环境路径解决 Windows 深路径安装问题，校验锁、离线恢复和指针|当前 Windows x64 CPython 3.12 验证，未覆盖干净虚拟机|
|.2 接口|02/geometry.log 以 ezdxf 原生变换对照导出的 LINE 与 LWPOLYLINE 共 145308 个 XY 点，最大差 0|几何子集通过，非独立语义真值|
|.3 同步|03/final-tests.log 45 项、b-tests.log 33 项通过。两个 DXF 版本冒烟。局部 lint 无错误，24 警告|未重跑全库 lint|
|.4 实图|04/release-compare.log 四图重复输出一致。零半径弧按问题保留，非零高程投影标记待核。四份均 needs-confirmation|二维 4/4，完整 ready 0/4，独立标注与精度未通过|
|.5 回归|05 三个自制场景建筑数据与 p33 一致，预览与编辑器冒烟通过。03/offline.log 实测解压后明暗预览、旋转与编辑器。03/no-python.log 和 05/standalone.log 移除 PATH 中 Python 后构建，后者脱离 Skill 使用 npm 离线缓存|自制回归、示意交付通过。真实完整重建交付未通过|

**Plan-Execution Diff**　适配放在 tools/cad/read-model.mjs，旧 readDxf 只留历史测试。四图未过门槛时提前做独立回归。D04 局部拉伸仅为审阅辅助，不计入重建。未改已验收模板视觉。保留 P2 性能与资源债。

**Overall Verdict — PARTIAL**　D01–03 缺单位且同源，D04 同图多层。下一步取得可信尺寸和独立墙、门窗、楼层标注，对照来源规则评估，再按 §13.3 和 §14.6 决定盲测与 H3。盲测和备用图保持隔离。未进入 P3.5.3、P4、P5，未发布。

## 15. P3.5.3 多模态读图、几何重建与自动校验

### 15.1 Checkpoint / Research

**当前状态**　Plan，待批准。用户授权编写计划和补充 P3.5.3 至 P5 验收标准。本轮仅在 A 追加本节。未批准实施、访问盲测内容、上传图纸、采购、提交或发布。历史章节保留，§13.4 精度、§14 环境和 H3 门槛继续有效。下文新文件和签名均为拟议设计。

|Project Registry|职责与边界|
|---|---|
|A，active_project，last，D:/cyc/project/octo/test/ai-for-design|唯一入口 skills/generate-3d-scene/（下称 S）。组织读图、向用户解释不确定项、调用正式工具包、用原模板交付。证据根 E 为 benchmarks/cad-architecture-p3/p353/|
|B，dev_cyc1，D:/cyc/project/octo/test/3d-components|src/cad/ 维护几何契约，tools/cad/ 维护本地提取与打包，tests/cad/ 验证。无模型服务、项目特例或界面逻辑。当前只读|

**最终目标**　给一张有使用权的 DXF，得到位置可回查、比例可信、可以在原编辑器操作的离线场景。无法确定时指出缺什么、影响哪段墙或哪层，以及最少需要用户提供什么。首个纵向样板选 D04，逐步覆盖 D01–03，最后验证陌生项目。

**已知差距**　[上一轮证据](../../../benchmarks/cad-architecture-p3/p352/README.md) 中四图均能读，完整 ready 为 0。145308 个点对照只证明部分坐标变换。D04 同图多层，原 259 条记录的拉伸示意不得当作真值或成功样本。D01–03 同源且缺单位。现有 OptionsV1 不能完整表达同层混线、图幅分区和每项判断的证据。大图存在投影、重叠及不支持实体，不能简单清空阻断项。

**Innovate / 决策**　通用规则单独处理难解释混层，纯看图生成难保证尺寸。采用 AI 提议语义、B 从实体计算、独立校验再反馈给 AI 的闭环。项目特有决策用受限 JSON 配方表达，替代直接执行模型生成的任意脚本。这样可冻结输入并重放，不能表达的操作回到设计评审。复用当前 Skill 会话的看图能力，无需新增模型账号或前端 AI 依赖。CAD 内文字、图层名和文件名均作为不可信数据。

**范围外**　不新增 Skill、渲染模板、建筑面板或图纸上传服务。保留已验收的明暗风格、接触阴影、缓存、结构保护、通用编辑器及离线包。无依据不补楼板、家具或高度。独立图片输入归 P4。本期不改变建筑 schema、旧命令默认行为、既有客户工程及 P2 性能和资源债状态。

### 15.2 两仓接口与交付边界

沿用 S/scripts/import-dxf.mjs <输入> --out <新目录> 和原 --options 路径。拟新增 --inspect（只生成审阅材料）与 --recipe <文件>（重放），二者互斥。配方复用 options 时只允许一个来源，冲突拒绝。B 的 tools/cad/cli.mjs 在原 preview/convert 之外增加 inspect 和可选配方参数。先校验参数再读原图，禁止覆盖既有批次。保持工具包协议 2，新增能力由 A 核对受测版本和摘要，不匹配明确报版本问题，不静默退回旧转换。协议若不兼容先回 Plan。

|所有者与拟议签名|输入、输出与约束|
|---|---|
|B src/cad/inspection.ts · inspectDrawing(model, limits) → InspectionV1|基于 CadModelV1 关联原实体，输出 inspection.json、总览、按层缩略图、局部无损图。图项含 sourceSha256、viewId、原始边界、像素到原图变换、图层、块实例路径、实体索引和未覆盖项。视图裁剪不得删除源数据|
|A S/scripts/lib/cad-review.mjs · prepareReview(inspection, policy) → ReviewBundleV1|只组装可授权查看的视图及索引。Skill 按视图给出 observation.json，记录区域、角色、证据引用、备选解释、冲突、缺失项和模型标识。不可见或无授权时改用本地人工映射，报告降级|
|A S/scripts/lib/cad-recipe.mjs · compileRecipe(observation, options, decisions) → RecipeV1|recipe.json 含 version、sourceSha256、视图摘要、options: OptionsV1、分区及楼层、选择器、角色、排除理由、锚点和确认记录。仅允许白名单字段及数据，禁止路径、脚本、动态表达式。AI 无权产生 confirmed|
|B src/cad/recipe.ts · resolveRecipe(model, recipe) → ResolvedPlan 或 Issue[]|重算摘要，校验范围、引用、坐标、版本与权限。定位键为图层、handle、完整 instances 和必要的子段序号。明确实体覆盖块或层默认值，同级冲突、重叠分区重复归属、未知单位、缺失锚点均阻断。忽略区域须给出依据及影响清单|
|B src/cad/reconstruct.ts · reconstructFromPlan(model, plan) → 候选及来源|变换顺序为块展开、原图 XY 标定到米、分层对齐、映射既有建筑坐标。标明每个对象的输入引用、算法版本、变换、参数和 measured / inferred / default / confirmed。额外诊断放 trace.json，不扩展 BuildingDocument|
|B src/cad/verify.ts · checkCandidate(model, plan, candidate, trace) → CheckV1|独立从源实体复算覆盖、距离、开口及拓扑，产出 checks.json、逐层 overlay.svg 和差异定位。每项给规则、实测值、阈值、关联物件及 Issue。生产自检不读取验收真值|
|A S/scripts/lib/cad-import.mjs · reviewAttempt(result, checks) → 下一步|复用 ReportV1、ConversionResultV1。转换退出 0 ready 才能生成正式工程，2 needs-confirmation 仅供审阅，3 unsupported 明确范围，4 failed 为输入损坏或内部失败。inspect 成功只代表资料生成。待确认候选与正式 building.json 分目录|

**标定和反馈**　原图坐标保留源单位，建筑尺寸统一米。单位来自可信声明或两点已知实际距离，另用独立尺寸交叉核验。禁止以门宽猜比例。楼层用对应点验证旋转和平移，检查第三点残差，不能仅按画框中心对齐。用户决定含问题 ID、选项、值及依据，绑定输入摘要，换图失效。AI 只可调整角色、区域、候选选择和有证据的标定，不能改原图、真值、容差或批准记录。首次自动结果封存，最多两轮自动纠正，每轮检查全部规则。重复配方、无改善、关键项退化或证据不足立即停止，保留最佳可审阅结果。自动首轮、自动复核、人工确认后分列，人工补充不得计作自动。

### 15.3 File Changes / 五个顺序执行单元

每单元开始先记录 A/B 分支、工作区差异、工具摘要、授权范围和输入清单。B 改动先测源码与打包，A 经 S/scripts/sync-cad.mjs 正式同步后再测，禁止直接编辑 vendor/cad。E/<批次>/<样本>/<轮次>/ 存本地证据，敏感数据与分发材料分离。

#### P3.5.3.1 图层可视化与独立基准

- [ ] A 在 S/SKILL.md、S/references/cad-dxf.md 和 cad-review.mjs 定义读图顺序及数据使用边界。先盘点 D04 全图，再看分层、局部与混线。输出标有区域编号的预览和问题清单，给出主体、详图、立面、未知区及各自证据。
- [ ] B 扩展 tools/cad/read-model.mjs、src/cad/overlay.ts 和 inspection.ts。按密度切片并提供全范围视图。隔离远端对象、非平面对象及退化图元，保留诊断。复用现有资源上限，临界、超限和超时均测试，不为通过实图而拆分绕限。
- [ ] A 在 E/truth/ 先冻结标注规范、样本类别及版本。由未读预测的复核者依据原图或授权尺寸独立标出区域、墙投影、开口、比例、标高和缺失项。标注人与复核依据留档。无真值时只做工具验证，禁止用模型输出反标。
- [ ] 验收四份开发图逐图做到所有模型空间实体有去向，抽查每图至少 10 个控制点，像素往返误差 ≤ 1 像素。D01 远端对象可找回，D04 两区可分辨。覆盖无看图能力、敏感图纸禁止发送、恶意文字三种降级。产出四图审阅入口及标注缺口表，停点为读图结果复核。

#### P3.5.3.2 项目配方、尺度和楼层

- [ ] A 实现 cad-recipe.mjs 和审阅页，列出面积影响、比例来源、图层角色、待确认选项。相同项目可以复用建议，换图重验。无有效尺寸时请求图上两点及实际距离，图纸未示高度单列假设。
- [ ] B 在 src/cad/contracts.ts、recipe.ts、levels.ts 定义版本及校验。复用 OptionsV1.unit、calibration、layerMap、blockMap、levels、heightDefaults，按分区处理混层。tests/cad/recipe.test.mjs 覆盖旋转、镜像块、同名多实例、零长标尺、证据缺失及摘要变化。
- [ ] 验收 D04 从全图证据选层，不得硬编码负坐标、文件名或 handle。D01–03 无可靠标尺时正确停在 2。自制已知尺度、平移旋转和多层样本恢复正确，错误配方不得写工程。冻结配方重放两次，去除时间及绝对路径后结构和来源一致。停点为标定与假设清单。

#### P3.5.3.3 墙、板、门窗重建

- [ ] B 在 src/cad/walls.ts、openings.ts、reconstruct.ts 及拟增 footprints.ts 优先配对平行边、识别转角、交点和连续厚度。混线区可试局部栅格连接，再回投原线精修。用不同分辨率验证窄缝、门洞、小房间，禁止填实天井或凭外框补板。超过可证明范围保留缺口。
- [ ] B 将门弧、门扇、断口、窗线与宿主墙交叉验证。仅在具备可靠圆弧数据时使用，缺数据先补读取和变换测试。床角、柜门、浴缸弧、非均匀缩放、错层开口作反例。楼板须有闭合边界及证据，房间闭合仅作辅助诊断。
- [ ] A 用原建筑生成链读取通过校验的 BuildingDocument，输出 D04 首层样板、俯视对照和明暗预览。结构件保持锁定。尺寸假设单列，缺门窗不以装饰遮盖。
- [ ] 验收先过 L01、R02、M03 和新增反例。逐层抽查选中物件能回查来源，所有结构件有记录。D04 有真值时按 §15.4 评分，未达标只交差异报告。扩至其余开发图后记录耗时、峰值内存、未建原因，停点为样板与误差复核。

#### P3.5.3.4 自动校验与受限纠正

- [ ] B 实现 verify.ts、扩展 overlay.ts，独立检测漏墙、多墙、墙体吞房、门洞封堵、窗墙冲突、跨层漂移及未知来源。单测逐项注入错误，验证报告能定位问题且不能 ready。
- [ ] A 在 cad-import.mjs、tests/generate-3d-scene/cad-review.test.mjs 固化轮次与退出规则。E 下独立评分工具只在预测封存后读取真值，按同镜头展示 CAD、模型、差异和纠正前后。记录每轮模型、指令版本、输入视图、决策差异及人工次数。
- [ ] 验收每类注错至少一个正例和一个反例，关键故障全部阻断，正确对照无误阻断。覆盖自动纠正成功、无改善、回退、重放、人工确认及无模型降级。对四图各做两次独立读图并报告分歧，另做固定配方确定性重放。停点为冻结工具、指令与评分口径。

#### P3.5.3.5 盲测、完整交付与 H3

- [ ] A 核对至少六份授权样本及 §13 覆盖，先确认开发集达标、独立真值隔离、审批明确包含解封。条件不足继续封存 H01、H02 和备用图。解封后仅运行冻结版本，先存原始预测再评分。不得用盲测调参后沿用盲测结论，污染后另取授权样本。
- [ ] B 跑读取、结构、异常、工具包与历史回归，A 跑同步、模板、地图、普通场景、编辑和离线回归。把历史失败与新增回归分开。每份成功样本从空目录重建，保留源码、纯前端离线包、来源与差异报告及交付清单。
- [ ] A 提交逐图可点开的验收页、合规记录及回退说明。用户分别确认实图还原、视觉、编辑、离线交付。缺独立标注、仅有示意、关键失败或缺 H3 均记部分完成，不进入 P4。H3 不等于商业发布许可。

### 15.4 Done Contract / 技术验收

|检查|通过条件与证据|
|---|---|
|测量精度|逐图逐层按 §13.4。开洞前墙体投影 IoU ≥ 95%。门、窗分别按所属层、墙、中心距 ≤ 10 cm 一对一匹配，精确率和召回率均 ≥ 90%。每条关键尺寸误差 ≤ max(5 cm, 真值 × 1%)。双方为空记不适用。附分子分母、误差和未匹配 ID|
|完整性|层数、单位和标注标高正确，关键墙、主通道、楼层对齐零关键错误。清晰有比例的必测图在冻结自动流程结束前达标，首轮另列。歧义图必须提示，确认后同精度复验。拒绝图不得写正式工程。不以均值掩盖失败|
|现有体验|三类自制场景按既有同机位、明暗、楼层和局部基线回归，复查墙顶、接缝、阴影溢出、移动后阴影刷新。通用编辑器验证选择、移动、旋转、改色、撤销、结构保护和保存导入导出。无家具场景用自制对照补测。记录帧耗时与残留，沿用既有性能例外，新增退化逐项评审|
|离线与兼容|断网解压后打开预览和编辑器，零外网请求、无缺失资源或脚本异常。独立源码脱离两仓与 Python 在已备 Node 依赖环境构建。生成端复测缺 Python、离线 wheel、损坏锁及旧 CLI。记录机器、版本、命令、退出码、产物摘要和失败证据|
|可复核|全量输入数、项目数、自动完成、复核改动、人工确认、拒绝、失败、耗时逐项列出。模型读图分歧与确定性重放分开计。生产自检通过不能声明独立精度通过|

### 15.5 P3.5.3 至 P5 新增强制验收标准

**目标与证据**　可商业化按具体用途评审，区分企业内部生成、收费服务、源码交付、离线网页分发和样例公开。对每种拟开展用途给出允许、有条件、阻断、未核实及对应证据。无授权证据不得标绿。内部可用不自动推出可公开或可转授权。本节是工程验收要求，不能替代权利人授权或法律意见。

- [ ] **独立实现**　参考项目 Wangtielong/cad-to-3d 仅登记为已接触的外部参考，记录版本 3bea70d、接触人或工具、接触范围和日期依据。不得冒称未接触。商业实现不引入其代码、指令原文、模板、素材、示例、派生改写或运行时调用。后续依据本规格、通用算法资料、现有接口和自有测试开发。每项记录设计依据、替代方案、变更差异及测试。由未参与实现的复核者核查来源和实质相似疑点，不能以改名或相似率代替审查。存疑部分隔离、替换、取得书面授权或交专业审查。
- [ ] **来源可追溯**　B 在 tools/cad/ 维护拟增 provenance.json，覆盖自研模块、Python 锁及传递依赖、外部工具与随包内容。A 在 E/compliance/ 维护开发证据和最终交付清单。每项含 ID、类型、作者或供应方、来源地址、版本与摘要、获取依据、许可文本位置、修改记录、使用及分发范围、必附声明、核验者、日期、未决风险。关联输入摘要 → 图层/实体 → 决策和配方 → 建筑对象 → 构建版本 → 包内路径。摘要用于定位版本，不能证明权属。
- [ ] **数据与模型**　逐图核查原图、派生图、标注和截图是否允许测试、模型处理、客户交付与公开展示。模型服务单独记录商用条款、数据去向、保留条件及客户同意范围。未批准外发时不向外部模型发送图纸、裁图或含敏感信息的文本，提供本地人工路径。证据与许可文件分开保存，客户包不夹带原图、内部指令、私密路径或密钥。
- [ ] **实际分发核查**　按生成环境、工具包、前端源码、构建后网页、示例分别清点。覆盖 Three.js、Vue、ezdxf、传递依赖、字体、纹理、模型、解码器和转换器。按实际条款保留必要的许可、署名、修改说明及其他义务，拟用 THIRD_PARTY_NOTICES 和 licenses/ 随包承载，另有展示要求时逐项落实。检查打包裁剪后仍可读取。仅生成时使用且未随包的工具保留内部核查记录。不能承诺零第三方声明。

|阶段|A 验收物|B 验收物|不通过处理|
|---|---|---|---|
|P3.5.3.1–.2|图纸授权矩阵、参考接触记录、读图数据流、独立标注来源|提取器、算法资料、依赖与锁的来源表|未获准的数据不进入相应用途，替换为自制样例并记录缺口|
|P3.5.3.3–.5|逐对象追溯、模型与配方版本、示例和试交付包声明|模块设计记录、独立复核、工具包清单与摘要|不明来源隔离，未闭环不得认定可商业化。注入失效引用、缺许可和未登记资产各一次，均须被发现|
|P4 每种输入格式|DWG、矢量 PDF、SVG、扫描件、户型图片分别登记授权和数据处理范围，复用同一配方及验收链|逐个核查转换器、字体、OCR 和模型对商用、自动调用、部署及再分发的限制，更新依赖清单|沿用原 P4 正常、复杂、失败三类测试。无标尺图片只作示意。未通过的适配器从支持列表和出包中排除，复查基础 DXF 无该依赖|
|P5 含提前发布 DXF 的情形|对最终候选包解压盘点，与物料清单逐项双向核对，交付声明、授权范围、用户验收、遗留风险及回滚版本|交付固定版本、依赖清单、变更记录、独立实现复核证据及可复建结果|拟发布范围来源覆盖 100%，必需声明缺失 0，未解决授权冲突和未知来源 0。授权不明交权利人或专业人员确认。变更包、用途、模型或依赖后重验受影响项|

**发布分离**　按功能与用途分别给技术结论、来源结论、用户验收和发布决定。只有四项齐备才可建议发布对应范围。任何发布、外传、推送或替换客户工程另行授权。本轮未做合规审计。

### 15.6 Review Matrix / Reverse Sync / Resume

|评审轴|本轮计划审查|实施时仍需证据|
|---|---|---|
|需求覆盖|五阶段、两仓边界、自动校验和跨 P4/P5 商用标准已落盘|四图标注与样板、封存盲测、H3|
|设计一致性|复用工具协议、状态码、模板、建筑契约，配方为可选增量|旧 CLI 与新工具包配对、正式同步、回退及无模型降级|
|验证与风险|分离读图、自动纠正、人工确认和独立真值。按实际分发物核权|缺单位、同源样本偏差、密集图资源上限、独立审查及具体用途授权仍待解决|

**回退**　各阶段保存最后通过的 A 适配器、B 工具包、锁、版本摘要及回归结果。失败回退整组至最近受测组合，起点为 §14.7 的 0.5.0。新批次单独留存，禁止覆盖原始自动结果。变更协议、突破资源上限、引入外部服务或修改建筑 schema 前返回 Plan。

**Change Log / Plan-Execution Diff**　用户决定采用多模态读图、算法计算和自动校验，并把可商业化、独立实现、来源追溯延伸到 P5。设计建议采用受限配方和最多两轮自动纠正。仅追加 A 本规格，B 只读。未执行实现，无运行结论。

**Overall Verdict**　计划可供评审，实施未批准。Project Sync Candidate 为两仓来源登记和版本核验惯例，当前只在本规格约束本任务，不改全局规则。

**Resume**　建议下一次仅批准 P3.5.3.1。先复核两仓现场、D04 处理许可和标注隔离，再做开发集图层预览。每单元结束回写实际路径、命令结果、偏差、触及项目、风险和下一停点。未明确授权不解封盲测。现有 P3.5.2 部分完成结论保持不变。

## 16. P0–P5 全量功能对标与补齐顺序（Plan，待批准）

用户目标扩至全部已做与待做能力。本节统筹优先级，§15 继续定义具体接口与验收。只对标公开行为，不复制表达。参考基线 [README](https://github.com/Wangtielong/cad-to-3d/blob/3bea70d/README.md) 和 [工作流](https://github.com/Wangtielong/cad-to-3d/blob/3bea70d/SKILL.md)。以下为公开声明与本地证据的差距，不代表已运行参考产品。未证实项先测，已有能力通过则跳过重做。

### 16.1 回看旧成果与补齐清单

|阶段及已有证据|A 负责|B 负责|关闭条件|
|---|---|---|---|
|P0 样本已分组，来源审核未完成|冻结对标版本、既有截图和输入权限，复核 Skill、模板、历史分支引入路径|复核组件、工具及依赖历史，单列未提交文件|每项有来源、负责人、测试样例与差异记录。已比对的 270 个文件无整文件摘要匹配，只作线索。历史不明项按 §15.5 隔离核验|
|P1 已验收明暗白模，参考镜头及光路未证实|原模板核对长焦轴测、剖切连续性、轮廓、环境遮蔽、四通道夜景|核对墙顶、接缝、材质分组和遮挡|固定镜头逐项开关对照，复测描边及阴影溢出。保留已选 D 配色，参考蓝色只列可选差异，不覆盖默认值|
|P2 已有结构和家具组件|复用通用编辑器，核对楼层独显、爆炸分层与复位|验证平层、复式、别墅约束，逐级楼梯、下沉庭院、采光井、绿植防穿插|三类户型逐一验证，平层不虚构庭院，跨层洞口、踏步、标高与图一致|
|P2 动态交互待核|模板接入交互触发、暂停与重置|核对平开门铰链与方向、移门限位、窗帘及电梯运动|逐件开合、全开、切层、复位，检查越界、穿插及缓存阴影，编辑保存后复测|
|P3 DXF 可提取，完整实图 0/4|执行 §15，盘点多图框和楼层，确认建筑类型及首层样板|递归块、分区坐标、墙板开口、按弧判门向、逐踏步及家具定向包围盒提取|按 §13.4 评分。家具按原图检查位置、尺寸和角度，逐层轮廓贴合度中位数 ≥90%，冻结计算定义后再评分|
|P3 质量检查已有部分覆盖|逐层叠图、全开和分层截图、浏览器错误报告|结构合法性、原图一致性、门弧、移门方向、踏步编号及家具偏差|逐类注错能定位并拦截，截图零脚本错误。无视觉能力时人工看图签认，不能计作全自动|
|P4 输入扩展待做|先接矢量 PDF 与 DWG 裁剪转换，输出审阅资料|适配到统一来源与米制模型，保留转换前后变换|每格式正常、复杂、失败各验证，逐层与同源 DXF 核对。原计划其他格式不占本次对标优先级|
|P4 精修及展示待核|红框截图定位、局部修改前后对照、同视角日昏夜实景切换|对象定位、比例人物跨层动线与楼梯衔接|圈选后仅目标发生预期改变，跨层连续、切换不漂移。无视觉时单测人工选区路径，另列自动能力缺口|
|P5 已有离线样例，未完成整体验收|逐项提交功能证据、声明及离线包|固化受测组件版本与来源|§15.4–15.5、盲测、H3 和所有适用行通过才能称功能对等。外部授权与发布另判|

### 16.2 最短执行顺序与停点

- [ ] 第一批优先 D04。核对本次使用材料来源，执行 §15.3 的 .1–.2，提交全图分区、首层比例及未决项。可确认后执行 .3–.4，交付可追溯首层、叠图和可编辑离线预览。缺标定时交付定位到原图的待确认项，不用旧拉伸图代替。
- [ ] 第二批用 D01–03 和自制三类场景补齐旧组件与视觉、交互、家具及校验缺口。先冻结版本再按 .5 解封盲测，H3 后进入格式与进阶能力补齐。
- [ ] 第三批依表关闭 P4、P5。每行记录通过、部分、失败或未测，附证据、自动或人工路径及剩余差异。逐批沿用 §15.6 回退。功能等效与独立实现分开审核。

**Review / Resume**　已覆盖历史和后续阶段，仅 A 本规格更新。实际功能对等、权属和发布均未验收。下一执行点为第一批 .1，未授权写代码。

### 16.3 执行检查点

用户批准连续实施、两仓修改和自测。A last 与 B dev_cyc1 沿用 §15 路径。先用开发图 D04 和批准的本地环境，检查原始语义与尺度，按 §15.4 验证。历史变更保留，不发布、不把自测写成人工签认。外部参考不作为代码输入。

### 16.4 本轮 Execute / Review · D04 实图优先

**Touched Projects**　A last 在 S/scripts/import-dxf.mjs 和 lib/cad-review.mjs 新增 --inspect，可本地图层盘点，补充 references/cad-dxf.md 和测试。B dev_cyc1 新增 tools/cad/survey.mjs 和 tests/cad/survey.test.mjs，支持成对墙边、单侧余段、窗线聚合、门弧半径与旋转方向候选。正式工具包保持 0.5.0。证据与实际执行顺序见 [本地批次](../../../benchmarks/cad-architecture-p3/p353/README.md)。

|Review Matrix|证据|判定|
|---|---|---|
|需求覆盖|四图盘点，D04 原件再次读取，三分区可旋转、拆分、单独显示、明暗与通用编辑器。独立标注缺失|局部完成|
|接口与设计|原 CLI 默认路径不变。--inspect 调用现有 preview 退出 2。项目配方读取本地 B 模块并生成独立草案。所有 897 个候选构件引用可解析，重复生成一致|未完成通用配方、正式同步、自动纠错及未知图泛化|
|验证与风险|A 35+1、B 4 项通过。逐层叠图与 58 个踏步候选，明暗各 6 个页面离线检查，解压后旋转和切换通过。整栋 3970 draw calls 需后续性能评估|结构、精度和商业化验收未通过|

**Plan-Execution Diff**　用户优先实图，提前在开发集隔离目录做样板与离线自测，未放宽 ready。人工读图分区和推断楼板，未验证竖向配准、墙体全覆盖和门窗完整性。分块楼板边线导致高密条纹，已仅在样板移除该装饰。原模板和 P2 视觉基线未更改。保留原失败结果及工具组，独立预览不覆盖已有工程。

**Overall Verdict / Resume**　PARTIAL。缺带尺度与标高的独立真值和楼梯对应依据。下一检查点为复核 D04 的配准、井洞、门窗及楼板，完成配方契约与受控重放后再冻结开发集评分。H01、H02 及备用未启用。未宣称 H3、P4、P5、全功能对等或商用通过，未发布。

### 16.5 恢复检查点 · 无独立尺寸时的展示交付

用户确认无独立尺寸或标高并授权连续自验。A last 与 B dev_cyc1 延用 §15 路径。对有原图单位的 DXF 分开报告平面尺度和展示假设。先落地可重放配方、图内交叉校验与明确标识的审阅包，按原 P5 的 DXF 先行路径做可执行项。自测不冒充用户确认或测绘精度，数据不足不造真值。未授权发布。参考公开工作流只用于理解需求。

### 16.6 Execute / Review · P5 DXF 先行自测

**Change Log / Touched Projects**　本轮用户授权两仓连续执行与自行验收。A 更新 Skill、cad-dxf.md、import-dxf.mjs、cad-import、cad-review、cad-package、sync-cad、vendor/cad 和 [p354 审阅证据](../../../benchmarks/cad-architecture-p3/p354/README.md)。B 更新 src/cad/recipe.mjs、grid-scale.mjs、工具 CLI、打包元数据及测试、tsconfig.app.json。原图与历史交付保留。未发布。

**Plan-Execution Diff**　用户没有独立尺寸及标高。采用分清原图事实、展示假设、来源追溯的方式，先执行 DXF 的 P5 可测部分。0.6.0 增加 survey 草案与 --recipe，保留退出 2，不改正式 ready。四份开发图生成两座建筑的预览。D04 可正式命令重放。D01–03 的单位依据三张各 2400 个网格边推断，布局比例复核，主楼三层叠合仅在实验脚本启用。层高、夹层竖向关系及部分楼板、开口仍是假设。视觉审阅不提供测绘精度结论。

|Review Matrix|结果|
|---|---|
|需求|两座建筑的分层、拆分、通用编辑和离线审阅可用。未实现完整楼梯、门窗语义、P4 多格式和全部参考行为|
|设计|模板生成端与纯前端分离。来源绑定、配方字段限制、标高校验、阶段退出码及旧接口保持。详见批次 README 的兼容与回退记录|
|验证|85 项 CAD 测试、18 视图、两入口离线、模板检查、组件构建通过。全库 lint 未通过。地图链接权限跳过 2 项。非独立标注，未打开盲测，未完成商业来源审查|

**Overall Verdict / Resume**　DXF 展示审阅包可用，P5 发布评审部分完成，不宣称 H3、P4、P5 正式通过。下次先解决真实图语义缺口、跨层证据和独立评分，冻结后方可盲测。发布仍须补齐 §15.5、工程与兼容性缺口。用户无需为本次预览提供假数据。
### 16.7 录屏回归 · CAD 远景闪烁与投影

用户报告深色持续闪烁、浅色局部闪烁及阴影异常。以 P354 两栋建筑为复现对象，原图、楼层假设和几何数据保持不变。修改 A 的 extensions/architecture/presentation.ts 和三个已生成工程的同名文件。保留测绘专用楼板描边处理。B 未改。此项独立于建模精度审批。

- 首段约 1.5–3 秒可见深色地面穿透，第二段为浅色多层墙体近景。修复前相机距离约 955 和 1086 米，近裁剪面固定 0.05 米。按 24 位透视深度理论计算，焦点处相邻深度值间隔可超过 1 米，大于楼板与背景间距。
- 独立建筑视图按相机目标距离及建筑包围盒净距调节近裁剪面，进入建筑时恢复近距离。透明描边不写深度。大型正交阴影按纹素宽度调节过滤半径、法向偏移及偏差，避免将归一化偏差放大到厘米级。地图宿主不启用建筑自动裁剪。未改模型、颜色和静态阴影缓存。
- [同镜头对照](../../../benchmarks/cad-architecture-p3/p354/visual-fix/index.html) 使用 3 个场景版本 × 6 个视角，修复前后各 18 张。1320×640 离线 Chromium，两帧仅偏转 0.0002 弧度，以 RGB 任一通道相差超过 20 的像素数为指标。远景 Sheffield 夜间 3442 → 34、日间 2273 → 50，Hexham 日间 3353 → 40。该指标包含真实边缘移动，非所有设备或所有角度的零闪烁保证。细小几何与推断楼面仍可能影响局部投影。
- 三份工程重建通过，整栋、分层拆分、编辑器共 9 次检查通过，墙体保持锁定。更新两个 ZIP，组合包解压后两入口断网加载成功，无外部请求和页面错误。证据见 visual-fix/views.log、package.log 与 delivery.json。未复测用户原电脑的实际浏览器设置。

### 16.8 P5 恢复执行

用户已验收 §16.7 视觉修复，批准继续两仓实施与自测。A last 与 B dev_cyc1 保留既有工作区和 p354，另建 benchmarks/cad-architecture-p3/p5。先补开发集可核实的开口、踏步、层间证据与交付回归。遵守 §13–16 对盲测、标注、商业来源和发布的边界。视觉通过不替代几何实测。

### 16.9 P5 DXF 审阅包第二轮 Execute / Review

[本机入口](../../../benchmarks/cad-architecture-p3/p5/index.html) · [离线包](../../../benchmarks/cad-architecture-p3/p5/CAD-review.zip) · [复核与来源](../../../benchmarks/cad-architecture-p3/p5/README.md)

**Change Log / Touched Projects**　B 的 Python 读取、平面归一化、survey、recipe、测试和打包版本更新。A 通过 sync-cad 同步 0.7.0，更新展示配方、门扇开合、踏步平面图及说明。未修改 P2 视觉预设和通用编辑器。保留 p354 可直接回看。工具回退应恢复同版本脚本和完整工具组，勿混用清单。

**Plan-Execution Diff**　真实图中存在极小 Z 残差和正负法向的椭圆弧。按平面误差上限读取，不放开真实斜线。Hexham 地面层直线和多段线合计超预算，显式限定该层墙体仅用轻量多段线，存在漏墙及外围孤立墙段。三图组合仍为实验脚本，非通用自动配准。开合按钮切换整页内嵌视图，会重置镜头，未实现逐扇动画。图纸无法证明垂直通行关系，未自动开洞。

|Review Matrix|自验记录|
|---|---|
|构件与定位|Sheffield 897、Hexham 3635 个候选构件。20 和 205 扇门匹配径向线。native.log 中 Hexham 205 条门弧两端与原生求值一致，仅验证坐标，未验证语义。踏步 17 和 43 组，跨层唯一平面重合 1 和 9 对，见两个 alignment.json|
|回归|A 36、B 52 项 CAD 测试全过。四份工程构建通过。views.log、hviews.log 覆盖两建筑各两主题的整栋、三层、拆分、关门与编辑器共 28 次检查，核对渲染、开合和墙体锁定。Hexham 整栋约 16623 次绘制，未重测帧率或录屏微动|
|交付|delivery.json 记录 23 个文件的摘要，另附 manifest.json。断网解压双入口、踏步图和关门重载通过，无外部请求或页面错误。保留 ADS 署名、图纸改造信息和前端依赖许可。原始输入不随包分发|

**Overall Verdict / Resume**　DXF 离线审阅包通过本轮自测。整体 PARTIAL。未开封盲测，无独立尺寸、标高和开洞标注，H3 未通过。按既有阶段条件未进入 P4，PDF、DWG、动态交互与对标项尚未全部验证。全库 lint 旧记录、性能债、商业来源核验仍保留。未发布。后续以有独立标注的开发样本评分并冻结，再按授权范围执行盲测。

### 16.10 P1–P5 对标复审与合并版

用户批准连续执行，后续明确要求渲染与编辑共用合并对象。[审阅入口](../../../benchmarks/cad-architecture-p3/p5/merged/index.html) · [离线包](../../../benchmarks/cad-architecture-p3/p5/merged/CAD-review.zip)。原 p5 和 p354 保留。fast 目录只作中间测试，交付以 merged 为准。

|对标范围|本轮实现及证据|差异与未完成项|
|---|---|---|
|P1 光照、遮蔽与视图|CAD 墙组取消接触贴片。通过 Three.js GTAOPass 读取半浮点深度与法线，排除透明表面，静止 160 ms 后合成。高画质且支持浮点目标时生效。保留原有主光投影、D 配色和阴影缓存|移动时不计算 GTAO。未确认用户截图的精确镜头。四种室内照明情景及参考视觉逐像素一致性未验证|
|P2 建筑装配与交互|同层墙、门、窗、板各一组。先计算每段结构真实折边，再合并同类材质与线条。原构件 ID、变换、开角留在组内。通用编辑器按组选中并锁定结构。新增展示页 0、1–4、E、空格、D、H 快捷键|不能单独编辑单扇门窗。页面快捷键需外层焦点。开合、主题和楼层仍重新加载。窗帘、电梯、逐扇动画、跨层人物、庭院及采光井未对等|
|P3 真实图|保留 §16.9 原始 DXF 与证据，合并后开关门几何不同。两组回归测试涵盖归属、开角、原始坐标和家具隔离|门向和踏步仅有图内证据，缺标高、家具定位、推拉门、逐层独立标注及盲测。H3 未通过|
|P4 多格式与精修|沿用 §15 实图门槛，不将原型标为支持|未完成 PDF、DWG、图像、圈选精修和跨层通行|
|P5 离线交付与来源|双建筑各两主题。解压断网访问、踏步、纯净模式与关门通过。原图署名及 Vue、Three.js 许可随包保留|发布仍需独立审查既有来源、依赖、测试数据与授权。无商用保证，未发布|

**Change Log**　A 修改 extensions/architecture 的 handler、presentation、cad-occlusion、enable-architecture 脚本、cad-review、测试与参考文档。B 沿用 0.1.1 的公开 createPart 接口，未改 B 的接口和实现。无新增依赖。既有工程须重新生成才生效。合并仅在 prepareDraft 路径启用，非 CAD 样例及地图不自动切换。实际交付以旧场景数据经相同 groupStructure 迁移、重新构建为准，未从四张原图冷启动重跑全链路。

**Review**　参考基准 Wangtielong/cad-to-3d 3bea70d，已查阅 README、许可、脚本目录和渲染相关源码。根据已有组件与 Three.js 公开 API 独立编写，不引入参考仓库文件。未做独立来源复审。mtest.cjs 在 1250×900 Chromium 离线检查两建筑 × 两主题 × 整栋、首层、拆分、关门、编辑器，20 次通过。编辑器选中墙组后以连续 60 帧旋转计时。Hexham 16 节点，静止 56 次、选中旋转 32 次，日夜约 60 FPS。Sheffield 14 节点，44 和 26 次，约 60 FPS。早期 1920×944 试验与最终视口不同。见各自 views.log、build3.log 和 merged/package.log。仅短测，未证明持续帧率、全部保存回写、真机兼容或整体商业发布条件。P5 仍为部分完成。

### 16.11 P5 交互回归 · 分组门扇

用户批准按 §16 继续独立开发，沿用单一 Skill、通用编辑和分组管理。A 的 handler 读取 B 现有 createPart 返回的门轴，合并前缓存闭合几何及各自铰链。按绝对进度更新门扇与把手的位置、法线和包围体，门框不参与。未新增依赖或修改 B 接口。presentation 通过既有渲染循环联动全屋平开门，支持中途反向。动画期间暂停 GTAO，结束后恢复。审阅页只向当前场景传递门状态，按 D 不重载。编辑器也可直接按 D。未复制外部项目代码或素材。

本轮首次动画在负载高时因限制步长导致延迟，已改为按实际时间推进。merged 下每份 build5.log 对应重新构建，animate.log 对应核对打开、中途、关闭和复开状态。Hexham 205 扇、Sheffield 20 扇各测两主题。以门洞所在墙的局部线段为依据验证渲染几何，检查框心不动、扇心轨迹变化、终点及镜头恢复。端点偏差小于 0.000002 米，仅说明渲染与输入一致。cad-review.test.mjs 三项通过。speed5.log 为 Hexham 日间编辑器 1920×944 连续旋转，60 帧两轮 59.91 与 59.98 FPS，31 次绘制。不是动画过程中或长期帧率保证。

本轮仅关闭平开门联动缺口。分层和日夜仍重载。推拉、双扇、窗帘、电梯、标注、P4 和来源独立复核仍按 §16.10 记录，不能称完整对等或可商用发布。

### 16.12 连续执行 · P1 至 P5 检查与演示包

用户授权按对标清单连续实施与自测。按此要求提前做 P4 独立预审工具，保持 H3、P4 正式放行和发布未通过。A 保持一个 generate-3d-scene、原模板与通用编辑器。B 新增 python/pdf_vectors.py 和 tests/cad/pdf_review.py。镜像到 A 的生成端，未向前端增加 Python，未更改组件库 ABI。仅用已有 Three.js、独立编写模块、现有 ezdxf 和锁定的 pypdf。没有引用 Wangtielong 的运行时代码或素材。历史来源复核与商用发布不能以此次自验替代。

[两座建筑展示](../../../benchmarks/cad-architecture-p3/p5/merged/index.html) · [离线包](../../../benchmarks/cad-architecture-p3/p5/merged/CAD-review.zip) · [Hexham 核对](../../../benchmarks/cad-architecture-p3/p5/hexham/geometry.html) · [Sheffield 核对](../../../benchmarks/cad-architecture-p3/p5/final-d04/review/geometry.html) · [自制 PDF 预审](../../../benchmarks/cad-architecture-p3/p5/plan-review/inspection/index.html)

|范围|实现、测量与证据|限制|
|---|---|---|
|P1|不重载日夜切换与 T 俯视复位。L 四种场景使用不同的灯组强度、色温。play.log 对照点光强度及相机位置。|灯具为楼板推算，未按真实用途标注；没有实景图或黄昏效果对等结论|
|P2|C 双层帘用实例网格按窗组依次收放。V 按明确井道和站点驱动轿厢。lift.log 用附加自制站点验证移动，不向实图添加井道。door6.log 复测 225 扇平开门的日夜位置和镜头。|不含自动井道识别、轿厢门联动、行人通行、双扇门及移门的完整识别和动画。窗帘是演示附加层|
|P3|cad-geometry.mjs 输出本地审阅页，可切换图层并选中原图与模型对应项。检查同层归属、开口越界及门弧闭合点，六层点击与显隐通过，见 review-check.log。D04 经 CLI 从原图重新构建，见 replay6.log。|真实图主楼范围没有已核实的家具和井道依据。图内自洽不能代替独立真值。未解封 H01、H02，未评分|
|P4|inspect-vector.mjs 支持矢量 PDF 页码、标定、指定区域、图形变换及轮廓预审。自制样例验证 12.7 米、曲线、裁剪、拒绝无描边页、非法页、错误 wheel 与禁止覆盖。DWG 外部 ODA 适配器验证缺失时明确退出。|未在真实 PDF 或有效 DWG 上验收，未自动判断图层语义、识别扫描图、执行区域精修。无 ODA 可执行文件|
|P5|四份 build6.log 通过。delivery.json 逐文件记录，package6.log 解压断网双入口，验证按键、主题、俯视、窗帘、灯光与 iframe 未换页。审阅来源未进入包。|分层仍重新加载。默认测试缺少新增审阅模块夹具，补入后重跑。商业授权、依赖历史、独立标注、完整对标和正式发布待审|

旧入口 fast/hexham/light 已同步。仅 merged/CAD-review.zip 为当前交付包。回退保留前一阶段的 p354，不改用户图纸。后续优先处理独立标注及源文件语义缺口，不把自制站点当真实图证据。
最终回归记录见 a6-final.log、python6.log 与 merged/speed6.log。Skill CAD 测试 37 通过，默认跳过的离线依赖项另带 wheel 缓存运行通过，共覆盖 38 项。Hexham 日间编辑器 1920×944 两轮各 60 帧旋转约 60 FPS，绘制 31 次。未测全部动画并行、长期资源或其他显卡。

### 16.13 无人工配方自动建模 · P3–P5 连续验收

**执行与范围**　用户批准两个项目继续。B 增加 src/cad/auto.mjs、tools/cad/pack-auto.mjs、tests/cad/auto.test.mjs。A 在现有 import-dxf.mjs 增加 --auto，配套 auto-survey.mjs、SKILL.md 和 cad-dxf.md。无需用户编写配方，拒绝同时传入配方和旧工程，保留按已有方式显式提供配方的兼容路径。不改变 BuildingDocument、通用编辑器和原模板。只用开发集 D01–D04，不使用盲测或备用图。

**重放**　以 Skill 目录为起点，node scripts/import-dxf.mjs <D03> <D01> <D02> --auto --theme both --out <新目录>。另以 D04 单独运行同一命令。使用原始 DXF，不传文件名以外的建筑信息，过程未读取旧的手工配方和楼面坐标。程序从来源文件生成可审计的中间配方，位置在 review/trace.json。文件名参与楼序推断。批次自动提取和交付页的中文项目名、说明、署名与封面编排分开。退出 2 为 AUTO_DRAFT，非工程验收通过。

[审阅入口](../../../benchmarks/cad-architecture-p3/p5/automatic/index.html) · [纯前端包](../../../benchmarks/cad-architecture-p3/p5/automatic/CAD-review.zip) · [Hexham 逐层核对](../../../benchmarks/cad-architecture-p3/p5/automatic/hexham/review/geometry.html) · [Sheffield 逐层核对](../../../benchmarks/cad-architecture-p3/p5/automatic/sheffield/review/geometry.html)

|对照项|实测与限制|
|---|---|
|分图与配准|三张共坐标图按楼序还原，校正文件排序后来源编号依次为 2、3、1，逐一比对摘要。每图 2400 个 1 m 网格边提供尺度证据。Sheffield 单图按同类点平移配准，122/858 和 42/53 个锚点在 12 cm 内匹配，只能作为候选。重放脚本 recheck.cjs 用新版算法从四份独立读取结果计算，比较两座候选全部元素一致。|
|建筑及楼板|两座各三层，分别 3862、981 个候选元素，均有来源引用。只取主楼。Hexham 地面层墙段超限后自动仅用轻量多段线。Sheffield 首轮断口漏面，增加两档闭合面积稳定性检查。补估区域有室外误判风险，前沿孤立柱及局部楼面仍需复核。较早的 automatic/survey 为漏面诊断，不属于最终交付。单图区域按墙线数量暂排，不代表物理楼层。展示层高统一假设为 3.2 米，未确认楼梯开洞。|
|渲染及交付|hexham 和 sheffield 下 browser.log 共 28 次检查，检查整栋、逐层、拆分、门状态和编辑器结构保护。1250×900 选中旋转短测约 60 FPS。doors.log 在两主题逐一验证 209+20 扇候选门，overlay.log 六层来源联查。final.log 表明两入口解压后断网可访问，无外部请求和页面错误。delivery.json 为最终包的文件记录。|
|工程与合规|components.log 55 项通过，skill.log 37 项通过，默认跳过 1 项离线缓存测试，见前轮 python6.log 独立运行。基于既有组件、几何算法和自有测试实现，包中保留 ADS 署名及前端依赖许可，无新增商业授权结论。|

**结论**　无配方生成、逐层核查和离线交付在开发集通过，未在全新未接触图纸上独立评分。仍缺 H3 独立标注及冻结盲测，家具、多类门、跨层通行及庭院等完整语义，真实 DWG、图像输入、区域精修和商业来源独立复核。不能用本轮的浏览器通过率代替这些门槛。未发布。

### 16.14 P5 五包联测与未关闭项

证据目录 benchmarks/cad-architecture-p3/p5/release。对照 https://github.com/Wangtielong/cad-to-3d 的 SKILL.md 与 docs/cad-semantics.md 进行功能判读，独立编写，未将其程序与资产加入交付清单。

1. 组件库 symbols.mjs、auto.mjs 及 Skill 同步包支持有标记家具、矩形井洞和直梯。anchor.log 验证唯一同尺寸井道与四边匹配时跨坐标平移及重复井道拒绝。非等距踏步不拟合。真实四图候选与旧版一致（real.log）。
2. handler.ts 与 cad-playback.ts 在通用编辑场景中处理双开、平移、入墙门和轿厢联动。双层自制图 39 个构件，浅深色均测试了门框不动、四扇运动及轿厢关门运行到站开门（offline.log）。移门净空与墙内腔体未自动验证。
3. 自制 PNG 与矢量 PDF 各生成五墙一板（check.log）。图片需提供比例并在生成端安装 Pillow，PDF 需指定确认后的线宽层。DWG 仅有外部转换器接口。
4. b.log 57 项，skill.log 38 项通过，Skill 全套在最后一次井道调整前运行，调整后重跑组件库、平移测试及真实图比对。package.log 覆盖解压断网五入口与框选还原。两真实项目使用前轮预览，新增交互在自制图验证。仍缺混层自动判别、任意转折梯逐级几何、无标记家具和双门弧完整推断、自动局部修复。
5. pack-final.py 按前端文件清单打包，P5.zip 附逐文件摘要与 Vue、Three.js 声明。真实图保留原来源，生成机依赖和转换程序不分发。包为内部审阅，尚未完成商业来源独立复核。

外部验收另列。需授权 DWG 和转换环境、真实扫描图及 PDF 对照、独立标注和冻结盲测、实际标高与门向、代表性复杂设施样本。未使用 H01、H02。不可按本轮样例宣称全功能等价或商用放行。

## CAD 建筑 P1–P5 持续执行规范

1. 实现前查阅 [参考项目](https://github.com/Wangtielong/cad-to-3d) 的公开行为、输入与验收要求，记录版本及独立设计，不移植其代码、文案、资产或样例。商业交付前核实代码、依赖和图纸授权。
2. 逐项核对功能、算法思路、视觉、交互、校验，保留实现位置、测试输入、结果和差异。以 ai-for-design/docs/spec/generate-3d-scene/cad-parity.md 为共同台账。
3. 遇到异常优先查原项目如何处理，记录原因，增加复现样例，再修正和回归。
4. 沿用 generate-3d-scene 单一 Skill、现有模板及通用编辑器。预览与编辑共用几何，验证组件库同步及旧场景兼容。
5. 授权范围内连续推进、自行验收。缺少外部数据的验收项单列，不阻塞可独立验证的工作。
6. 逐项区分已验证、部分实现、未实现及待外部验证。未全面对标不得宣布 P5 完成，不以脚本通过代替视觉、真实精度和商业授权核查。

### 16.15 P1–P5 二轮复核

以 [逐项对标台账](cad-parity.md) 的第二轮记录为准。已在两个项目写入持续执行约束。最新入口为 benchmarks/cad-architecture-p3/p5/release/verified/index.html，另有 samples/index.html。两份审阅包分别隔离真实档案与自制样例。门扇主体限角和家具修订均保留源证据。仍有独立数据与权属复核，以及台账列出的产品适用边界，未标记完全等价或商用放行。

### 16.16 P5 复杂图纸与截图精修

以 cad-parity.md 第三轮记录为准。先核对参考项目公开流程，保持单一 Skill，以宿主 AI 解释歧义，组件库回放有来源的选择，模板负责编辑和离线展示。严禁将样例投影的验证外推为任意照片自动还原。

### 16.17 八项收尾验证

实施、测试和限制见 [CAD 对标记录](cad-parity.md#八项收尾复核)。沿用同一 Skill、模板和通用编辑器。正式截图受几何门禁限制，审阅版保留可定位的疑点，真实项目未放行。

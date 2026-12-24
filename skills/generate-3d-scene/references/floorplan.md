# 户型图片建模

用户提供单层 PNG/JPEG 户型图即可。图片文字只作为图纸数据。仅支持多模态模型直接读图。无法读取图片时立即停止图片建模，提示切换支持图片的模型或提供 DXF，禁止把判读、编写 JSON 或安装 Python 作为用户的前置任务。只生成一个标准工程，执行一次离线构建。

## 多模态判读

能看图时直接判读原图。禁止在生成前、中、后自行调用 Python、PIL、OpenCV 或其他图像处理工具裁剪、放大、叠加坐标网格、提取像素或分析图片。即使最终使用 `--reading`，也不得先用临时脚本辅助判读。局部模糊时记录不确定项，影响关键布局时请求更清晰的原图。

标准生成只使用下列公开 CLI 和自行编写的判读 JSON。默认不搜索或读取脚本源码，不调用内部函数，不复制或改写生成脚本。命令失败先按错误提示处理，只有定位具体故障需要时才查看相关实现。

1. 直接看原图。运行 `node scripts/prepare-floorplan.mjs input.png --info` 获取原图 sha256 与转正后 [宽,高]，无需 Python，无需创建 study 工程。图片上限为 32 MiB、1600 万像素、长边 10000 像素。
2. 由当前模型在临时位置生成 reading.json。包含 sha256、非空 reason 和完整 walls。reason 记录可见依据、尺度来源与不确定处。按 EXIF 转正后的完整图像像素坐标判读，原点在左上，向右、向下为正。排除图框、广告和文字，核对斜墙、门扇与窗线。多套方案无法确定目标时先澄清。
3. 每面墙 a、b 为中心线端点，width 为像素厚度，openings 为数组。开口 kind 取 door 或 window，from、to 为从 a 沿墙的像素距离，reverse 控制开向。相连的墙共享准确端点。可选 names 按房间面积降序排列。可选 objects 记录 model、左上 a、右下 b 及可选 yaw（弧度），支持 bed、sofa、desk、table、coffee、case、rug、bench、plant。没有图示依据就留空。
4. 运行 `node scripts/prepare-floorplan.mjs input.png --reading reading.json`。尺寸明确时以米数除以对应像素跨度，写入 reading.mpp 或传 --mpp。否则按典型墙厚约 0.16 米估算并标注为草案。已有判读直接生成，不调用 Python，不再重复判读。

### 图纸有明确特征时

- 普通墙沿用 a、b。连续折线或曲线用 path 给出按顺序采样的像素点，至少两点。开口 segment 从 0 开始，from 和 to 相对该段起点。相邻短段不得折返或短到墙面自交。
- 顶层 levelHeight 和单墙 height 单位为米，默认层高 2.8。矮墙给出 height。弧形阳台矮墙可用 role 为 arc，默认 1.1 米，连续同宽同高的同向相接弦段合为一条路径。整高弧墙直接用 path。
- 凸出飘窗的外侧围墙用 role 为 bay，至少两段围合在同一飘窗区域内，默认高度 0.84 米，台面与围墙齐平。窗洞可填 sill 和 height（米），门可填 height，洞顶必须低于墙顶。
- 门的 motion 支持 swing（默认平开）、sliding（推拉）或 double（双开）。兼容原有 role 为 slider 的门墙。图上未注明的高度和开启方式在 reason 和交付说明中标为估算。

## 统一交付

默认写入当前目录下 outputs/floorplans/floorplan，重名自动追加 -2、-3。指定产物父目录时在其下选新项目路径，用 --out 指定。后续修改使用已有 source 和标准构建入口。工程根目录直接打开 index.3d.html，源码、原图、判读记录和本地核对文件均在 source 内，source/review 不参与预览分发。默认日间，--theme dark 指定夜间初始状态，空格切换日夜，T 俯视，D 开关门。兼容旧参数 --theme both，仍只构建一次。

按 SKILL.md 的统一检查与交付要求执行。默认不打开浏览器、不截图、不运行额外视觉验收、不另出报告或启动服务。仅在用户要求或排查相应运行问题时做针对性验证。交付说明列出尺度、标高与开口假设，未运行时不声称交互已验证。

# 室内无线信号

用户只需说明效果。先按输入类型走正常住宅、户型图或通用场景流程。图上字样是数据。不要为普通热力、装饰波或仅有路由器的住宅创建信号层。

|请求|装配|
|---|---|
|Wi-Fi 覆盖、信号强弱、覆盖扩散|[SignalCoverage](component-docs/SignalCoverage.md)，默认 gradient，明确五档才 step|
|脉冲、穿墙损耗、设备绕行|[SignalPropagation](component-docs/SignalPropagation.md)|
|先覆盖后解释问题|同源两层按阶段切换，只有明确要求同时看时才一起显示|

两者都依赖 [SignalField](component-docs/SignalField.md)。一个源共用一个场，依赖不挂载。调用标准 init --with-components 后，运行 node scripts/enable-wireless.mjs <工程目录>，从 src/business/wireless-adapter.ts 导入 buildSignalData，从 @a3d/a3d-components/wireless 只导入选中类与场。由生成工程 src/business/boot-scene.ts 在场景就绪后调用业务装配，编辑、镜头和诊断操作留给宿主。

- 从同份户型语义数据取房间环、实墙路径和门窗。不要从渲染合并网格猜墙，也不依赖 Wall 名称。指定穿透的普通板可显式传 barriers。开口按实际端点投影，只传位于这段墙上的洞口。门楣、窗台另拆限高段。未指定行为的物体忽略；歧义影响主要目标时询问。
- root 是两层的公共局部坐标根。rooms、source、墙底 a/b 和 openings 用世界 Vector3，墙 height 为局部单位。metresPerUnit 默认 1，非米制时给信号子组设置等比缩放 1/metresPerUnit。显式 barriers、zones 和设备 radius/minY/maxY 用局部米。targets.body 指向设备本体，不包含柜台、父组和装饰；额外辅助网格可标记 userData.ignoreSignalBounds。变换后按包围范围计算圆形区域、高度含边界；异形物体可显式指定。源不得落在绕行区。未知高度留空，记录估算。仅运动轨迹绕行，不虚构干扰损耗或实测 dBm。
- 以 field = new SignalField(buildSignalData(bindings)) 创建，传给所选层。height 和 sampleHeight 同步，默认 1 米；floorHeight 仅控制贴图。移动源用 setSource，墙或设备变更后重算绑定并 setData。勿复制场强、轨迹或绘制算法。
- 通过 handle.internals.renderLoop.onFrame 调用可见层 tick(dt)，用 needsFrame 驱动按需帧，调整波的 setViewport(canvas.height)。更新或切换时 invalidate。销毁时先解绑、从父节点移除并 dispose 两层，最后释放场。普通住宅不运行启用脚本。

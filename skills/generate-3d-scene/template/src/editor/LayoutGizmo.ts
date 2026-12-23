/**
 * edit/LayoutGizmo — 变换手柄（three.js TransformControls 封装）
 *
 * - 选中单个物体时挂手柄；多选时只挂基准物体（对齐/分布由属性面板驱动）
 * - G/R/S 或工具条切换 translate/rotate/scale
 * - 吸附开关：translationSnap=0.5m / rotationSnap=15° / scaleSnap=0.1
 * - 拖拽期间禁用 OrbitControls（构造时注入）；
 *   拖拽结束（mouseUp）→ bridge.commit 把最终 transform 写回（进撤销栈）
 */
import type * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import type { SceneHandle } from '../3d/scene/createScene';
import { findBySlotKey } from '../3d/scene/index';
import type { Bridge } from './Bridge';

const SNAP = {
  translation: 0.5,
  rotation: Math.PI / 12,
  scale: 0.1,
};

/** 子树内是否含蒙皮网格（isSkinnedMesh） */
const hasSkinnedMesh = (obj: THREE.Object3D): boolean => {
  let found = false;
  obj.traverse((child) => {
    if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
      found = true;
    }
  });
  return found;
};

export class LayoutGizmo {
  private controls: TransformControls;

  private unsubCameraSwap: (() => void) | null = null;

  /** 拖拽开始时的 transform（结束时算增量写回） */
  private startTransform: {
    position: THREE.Vector3;
    rotation: THREE.Euler;
    scale: THREE.Vector3;
  } | null = null;

  /** 槽位吸附目标（selectedSlot 有值时非 null；attach 的 mesh 与其场景节点不同体） */
  private slotTarget: { nodeId: string; slotKey: string; mesh: THREE.Object3D } | null = null;

  constructor(
    handle: SceneHandle,
    private bridge: Bridge,

    /** 拖拽期间禁用轨道（构造时由 edit-main 注入） */
    setOrbitEnabled: (enabled: boolean) => void,
  ) {
    const { camera, canvas, scene } = handle.internals;
    this.controls = new TransformControls(camera, canvas);
    this.controls.addEventListener('change', handle.internals.renderLoop.invalidate);
    scene.add(this.controls.getHelper());

    // 透视/正交切换时相机实例被替换，TransformControls 需换绑
    this.unsubCameraSwap = handle.onCameraSwap((cam) => {
      this.controls.camera = cam;
    });

    this.controls.addEventListener('dragging-changed', (ev) => {
      const dragging = (ev as unknown as { value: boolean }).value;
      setOrbitEnabled(!dragging);
      if (dragging) {
        const obj = this.controls.object;
        if (obj) {
          this.startTransform = {
            position: obj.position.clone(),
            rotation: obj.rotation.clone(),
            scale: obj.scale.clone(),
          };
        }
      } else {
        this.writeBack();
        this.startTransform = null;
      }
    });

    window.addEventListener('keydown', this.onHotkey);
  }

  private onHotkey = (ev: KeyboardEvent): void => {
    // 输入框聚焦时不抢快捷键；带 Ctrl/Meta 的组合键（Ctrl+S 等）不抢
    const target = ev.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
      return;
    }
    if (ev.ctrlKey || ev.metaKey || ev.altKey) {
      return;
    }
    switch (ev.key.toLowerCase()) {
      case 'g':
        this.setMode('translate');
        break;
      case 'r':
        this.setMode('rotate');
        break;
      case 's':
        this.setMode('scale');
        break;
      default:
        break;
    }
  };

  /** 选中变化时由外部调用（edit-main 订阅 bridge 状态后转发） */
  syncSelection(): void {
    const ids = this.bridge.selectedIds;
    const { fixed, planar } = this.bridge.getEditCapabilities(ids);
    const mode = this.bridge.gizmoMode;
    this.controls.showX = !planar || mode === 'translate';
    this.controls.showZ = this.controls.showX;
    this.controls.showY = !planar || mode === 'rotate';
    if (fixed || (planar && mode === 'scale') || ids.length === 0) {
      this.slotTarget = null;
      this.detach();
      return;
    }
    const anchorId = this.bridge.anchorId as string;
    // 锁定物体不挂手柄（Spline 同款：视口点选/Gizmo 跳过，树中仍可选中看属性）
    if (this.bridge.isLocked(anchorId)) {
      this.slotTarget = null;
      this.detach();
      return;
    }
    // 槽位选中态：Gizmo 吸附到子网格本身（位置=mesh 世界原点），拖拽走槽位局部 transform 通道
    const slot = this.bridge.selectedSlot;
    if (slot && slot.nodeId === anchorId) {
      const entryObj = this.bridge.handle.internals.sceneEngine.getObject(anchorId);
      const mesh = entryObj ? findBySlotKey(entryObj, slot.slotKey) : null;
      // 蒙皮槽位不挂手柄：attached bind mode 下 SkinnedMesh 局部 transform 对蒙皮顶点
      // 数学零效果（mesh 矩阵在蒙皮链中被抵消），拖了轴顶点也不动——回物体级
      // （与锁定物体同处理路径：树中仍可点选看属性，只是无手柄）
      const skinned = mesh ? hasSkinnedMesh(mesh) : false;
      if (mesh && !skinned) {
        this.slotTarget = { nodeId: anchorId, slotKey: slot.slotKey, mesh };
        if (this.controls.object !== mesh) {
          this.controls.attach(mesh);
        }
        return;
      }
      // 槽 key 失效或蒙皮网格：退回物体级
      this.slotTarget = null;
    } else {
      this.slotTarget = null;
    }
    const obj = this.bridge.handle.internals.sceneEngine.getObject(anchorId);
    if (obj && this.controls.object !== obj) {
      // 幂等：已在同一物体上时不再 attach（重挂会打断进行中的拖拽）
      this.controls.attach(obj);
    } else if (!obj) {
      this.detach();
    }
  }

  /** gizmo 模式与 bridge 状态同步（工具条/面板/快捷键三条入口统一经此生效） */
  syncMode(mode: Bridge['gizmoMode']): void {
    this.controls.setSpace(this.bridge.transformSpace);
    if (this.controls.mode !== mode) {
      this.controls.setMode(mode);
    }
  }

  /** 吸附开关（bridge.toggleSnapping 后由 edit-main 转发） */
  setSnapping(enabled: boolean): void {
    this.controls.translationSnap = enabled ? SNAP.translation : null;
    this.controls.rotationSnap = enabled ? SNAP.rotation : null;
    this.controls.scaleSnap = enabled ? SNAP.scale : null;
  }

  private detach(): void {
    if (this.controls.object) {
      this.controls.detach();
    }
  }

  setMode(mode: 'translate' | 'rotate' | 'scale'): void {
    // 统一走 bridge（emit 后经 edit-main 的 onState 回调 syncMode 生效），
    // 保证工具条/面板/快捷键/undo 全部入口走同一条单路同步
    this.bridge.setGizmoMode(mode);
  }

  /** 拖拽结束：把 transform 差值写回场景定义（进撤销栈） */
  private writeBack(): void {
    const obj = this.controls.object;
    if (!obj || !this.startTransform) {
      return;
    }
    const start = this.startTransform;
    if (this.bridge.getEditCapabilities().planar) {
      obj.position.y = start.position.y;
      obj.rotation.set(0, obj.rotation.y, 0);
      obj.scale.copy(start.scale);
    }
    const moved =
      !obj.position.equals(start.position) || !obj.rotation.equals(start.rotation) || !obj.scale.equals(start.scale);
    if (!moved) {
      return;
    }
    // v3 均匀缩放柄病态增量回滚（不进撤销栈）
    const insane = [obj.scale.x, obj.scale.y, obj.scale.z].some(
      (v) => !Number.isFinite(v) || Math.abs(v) > 1e4 || Math.abs(v) < 1e-6,
    );
    if (insane) {
      obj.position.copy(start.position);
      obj.rotation.copy(start.rotation);
      obj.scale.copy(start.scale);
      return;
    }
    // 槽位吸附态：mesh 局部 transform 直接写 slots[key]（与物体级通道分开）
    if (this.slotTarget && this.slotTarget.mesh === obj) {
      const { nodeId, slotKey } = this.slotTarget;
      this.bridge.commit('子网格变换', () => {
        // applyVisual 单物体合并语义——update({__visuals}) 是整表替换（会清其他物体的视觉层）
        this.bridge.handle.internals.sceneEngine.applyVisual(nodeId, {
          slots: {
            [slotKey]: {
              position: [obj.position.x, obj.position.y, obj.position.z],
              rotation: [obj.rotation.x, obj.rotation.y, obj.rotation.z],
              scale: [obj.scale.x, obj.scale.y, obj.scale.z],
            },
          },
        });
      });
      return;
    }
    const id = obj.name;
    if (!id) {
      return;
    }
    // v3：按所属分组回写（type = 分组 key；经 update 幂等 upsert 进撤销栈）
    const type = this.bridge.handle.internals.sceneEngine.getNodeType(id);
    if (!type) {
      return;
    }
    this.bridge.commit('变换', () => {
      this.bridge.handle.update({
        [type]: [
          {
            id,
            position: [obj.position.x, obj.position.y, obj.position.z],
            rotation: [obj.rotation.x, obj.rotation.y, obj.rotation.z],
            scale: [obj.scale.x, obj.scale.y, obj.scale.z],
          },
        ],
      });
    });
  }

  dispose(): void {
    this.unsubCameraSwap?.();
    window.removeEventListener('keydown', this.onHotkey);
    this.controls.dispose();
    this.controls.getHelper().removeFromParent();
  }
}

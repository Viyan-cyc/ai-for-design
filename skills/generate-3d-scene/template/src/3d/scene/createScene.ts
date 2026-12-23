import { bindAssetManifest } from './asset-manifest';

/**
 * createScene — engine 唯一对外入口（v3）
 *
 * 业务方（main.ts / edit/Bridge.ts）只需：
 *   import { createScene } from './index'
 *   const handle = await createScene(canvas, sceneData)
 *   handle.update({ cars: [...], remove: ['car_03'] })  // 同格式片段增量更新
 *   handle.dispose()                                     // 卸载
 *
 * 装配序：renderer → scene → camera → lights → controls → environment → factories
 *   → cards → 建树 → loop。
 * 本文件绝不 import edit/ 下任何内容（build 铁律 1）。
 */
import * as THREE from 'three';
import type { CardState, PickResult, SceneData, SceneNode, TreeSceneFragment, UpdateStats } from './types';
import { RESERVED_KEYS } from './types';
import { invalidateResources } from '../rendering/render-invalidation';
import { normalizeRenderer } from '../rendering/render-settings';
import {
  SceneEngine,
  CameraEngine,
  LightEngine,
  ControlsEngine,
  RendererEngine,
  RaycastEngine,
  AssetEngine,
  RenderLoop,
  EnvironmentEngine,
} from './systems/index';
import { installDiagnostics, getPageErrorSink, waitForReady, type SceneDiagnostics } from './diagnostics';

/** 对外 Handle API（edit 外壳只允许经此触达 core——build 铁律 2） */
export interface SceneHandle {
  // Optional host preflight, without mutation; used before editor snapshot changes.
  validateUpdate?(fragment: TreeSceneFragment): void;
  mapParameters?(): Readonly<Record<string, string | number | boolean>>;

  /** Geographic hosts own camera/background and expose their controls separately. */
  viewMode?: 'map';

  /** Aggregate content owned by a renderer; never fake Object3Ds. */
  surfaces?: {
    list(): Array<{
      id: string;
      name: string;
      parentId?: string;
      colorEditable?: boolean;
      locked?: boolean;
      color: string;
      visible: boolean;
    }>;
    update(id: string, patch: { color?: string; visible?: boolean; locked?: boolean }): void;
  };

  /**
   * 增量更新（v3 统一语义）：喂整份 = 建场景；喂片段 = 增量。
   * remove 先行 → 每节点存在即 update / 不存在即 create → params 整块替换 → 不 diff。
   * 结构级调用使用完整 params；业务字段增量请走 data/adapter，防止丢失未传字段。
   */
  update(frag: TreeSceneFragment): UpdateStats;

  /**
   * 当前场景序列化（= scene-data.json v3 完整形态）。
   * 编辑器保存数据源；含 __visuals（编辑器私有视觉层，交付时剥离转录）。
   */
  serialize(): SceneData;

  /** 当前节点快照；修改副本不会写入引擎，查找不扫描整个场景。 */
  getNodeData(id: string): { type: string; node: SceneNode } | null;

  /** 浅合并当前 params；未知节点抛错，同值更新不重建。 */
  patchNodeParams(id: string, patch: Record<string, unknown>): void;

  /** 同步批次：逐条更新立即生效，只在最外层结束时同步卡片；不提供事务回滚。 */
  batchUpdates<T>(operation: () => T): T;

  /** 场景销毁前调用；返回取消订阅函数。 */
  onDispose(callback: () => void): () => void;

  /** 射线拾取（屏幕坐标 → 命中物体）；filter 为调用方附加的过滤谓词（core 不解释语义） */
  pick(clientX: number, clientY: number, filter?: (id: string) => boolean): PickResult | null;

  /** Debug HUD 开关（fps/calls/triangles） */
  setDebug(enabled: boolean): void;

  /** 卡片状态订阅（卡片系统 → UI 层渲染） */
  onObjectClick(callback: (id: string | null) => void): () => void;
  onCardState(cb: (states: CardState[]) => void): () => void;

  /** 手动触发卡片同步与状态刷新 */
  refreshCards(): void;

  /** F 聚焦：相机看向指定物体 */
  frameObject(id: string): void;

  // 等待当前 epoch 加载终态（P1.2）：全部 settle 后 resolve；有 failed 即 reject。
  //  timeoutMs 到点 pending>0 也 reject；signal 中止等待。
  whenReady(options?: { timeoutMs?: number; signal?: AbortSignal }): Promise<SceneDiagnostics>;

  // 诊断快照（P1.2）：epoch、pending/succeeded/failed/cancelled、failedAssets、
  //  页面错误（安装后窗口）、firstFrame。
  getDiagnostics(): SceneDiagnostics;

  /** 相机实例被替换（透视/正交切换）时回调：TransformControls/OrbitControls 重挂用 */
  onCameraSwap(cb: (camera: THREE.Camera) => void): () => void;

  /** 内部引擎访问（edit 高级用途：Gizmo 需要相机/画布/控制器） */
  internals: {
    scene: THREE.Scene;
    camera: THREE.Camera;
    canvas: HTMLCanvasElement;
    renderLoop: RenderLoop;
    sceneEngine: SceneEngine;
    assetEngine: AssetEngine;
    lightEngine: LightEngine;
    cameraEngine: CameraEngine;
    controlsEngine: ControlsEngine;
    rendererEngine: RendererEngine;
  };
  dispose(): void;
}

/** Debug HUD DOM（轻量实现，复用渲染循环统计） */
const createDebugHud = (canvas: HTMLCanvasElement): HTMLElement => {
  const hud = document.createElement('div');
  hud.style.cssText = [
    'position:absolute',
    'top:8px',
    'left:8px',
    'z-index:10',
    'font:12px/1.6 monospace',
    'color:#0f0',
    'background:rgba(0,0,0,.55)',
    'padding:4px 8px',
    'border-radius:4px',
    'pointer-events:none',
    'white-space:pre',
  ].join(';');
  (canvas.parentElement ?? canvas).appendChild(hud);
  return hud;
};

/** GLB 加载进度徽标 DOM（异步 GLB 节点 N/M loaded；全载或无异步节点时隐藏） */
const createLoadBadge = (
  canvas: HTMLCanvasElement,
): {
  update: (loaded: number, total: number) => void;
  dispose: () => void;
} => {
  const badge = document.createElement('div');
  badge.className = 'scene3d-load-badge';
  badge.style.cssText = [
    'position:absolute',
    'right:12px',
    'bottom:12px',
    'z-index:10',
    'font:12px/1.6 monospace',
    'color:#fff',
    'background:rgba(0,0,0,.55)',
    'padding:4px 10px',
    'border-radius:10px',
    'pointer-events:none',
  ].join(';');
  badge.style.display = 'none';
  (canvas.parentElement ?? canvas).appendChild(badge);
  return {
    update(loaded: number, total: number): void {
      if (total <= 0 || loaded >= total) {
        badge.style.display = 'none';
        return;
      }
      badge.style.display = 'block';
      badge.textContent = `${loaded}/${total} loaded`;
    },
    dispose(): void {
      badge.remove();
    },
  };
};

/** 提取片段中的 type 分组（跳过保留 key 与非数组值） */
const extractGroups = (frag: TreeSceneFragment): Array<[string, SceneNode[]]> => {
  const groups: Array<[string, SceneNode[]]> = [];
  for (const [key, val] of Object.entries(frag)) {
    if (!RESERVED_KEYS.has(key) && Array.isArray(val)) {
      groups.push([key, val as SceneNode[]]);
    }
  }
  return groups;
};

/**
 * 挂到 assetEngine 的加载计数接线（按引擎实例隔离，多处 createScene 不串）。
 * entry 挂在 assetEngine 对象上：registerExampleHandler 等业务侧凭引擎拿到同一 onCount
 * 汇入徽标，徽标本体由 createScene 侧持有（dispose 时一并移除）。
 */
const badgeRegistry = new WeakMap<AssetEngine, { onCount: (l: number, t: number) => void }>();

export const getLoadBadgeState = (assetEngine: AssetEngine): { onCount: (l: number, t: number) => void } => {
  let state = badgeRegistry.get(assetEngine);
  if (!state) {
    state = { onCount: () => {} };
    badgeRegistry.set(assetEngine, state);
  }
  return state;
};

/** 把 SceneData/片段的对象形态规整为分组数组（建树用） */
const toGroups = (source: SceneData | TreeSceneFragment): Array<[string, SceneNode[]]> => extractGroups(source);

/** createScene 第四参（P2.1）：建树前的业务装配钩子 */
export interface SceneOptions {
  externalView?: {
    context: WebGL2RenderingContext;
    resize: (ratio: number) => void;
    requestFrame: () => void;
  };
  cardContext?: import('vue').AppContext;
  externalCardHost?: boolean;
  assetBaseUrl?: string;
  assetManifest?: import('./asset-manifest').AssetManifest;

  /**
   * 业务 factory 注册回调（建树前调用一次；renderLoop 已可用但尚未 start）。
   * run/edit 共用同一 profile 注册函数（见 src/3d/scene-profile.ts），
   * 首次建树即命中工厂，无需建树后重喂。
   */
  profile?: (context: { sceneEngine: SceneEngine; assetEngine: AssetEngine; renderLoop: RenderLoop }) => void;
}

export const createScene = async (
  canvas: HTMLCanvasElement,
  data: SceneData,

  /** 卡片组件注册表（节点 card.type 在此查表挂载） */
  cardComponents: Record<string, import('vue').Component> = {},

  options: SceneOptions = {},
): Promise<SceneHandle> => {
  const cleanups: Array<() => void> = [];
  const own = <T extends { dispose(): void }>(resource: T): T => {
    cleanups.push(() => resource.dispose());
    return resource;
  };
  const cleanup = (): void => {
    for (const release of cleanups.splice(0).reverse()) {
      try {
        release();
      } catch (error) {
        console.error('[scene] cleanup failed', error);
      }
    }
  };
  try {
    // 依赖先创建、后释放；场景实例必须先于资产缓存释放。
    const rendererEngine = own(new RendererEngine(canvas, data.renderer, options.externalView));
    const assetEngine = own(new AssetEngine(`${options.assetBaseUrl ?? 'data/'}../decoders/draco/`));
    if (options.assetManifest) {
      bindAssetManifest(assetEngine, options.assetManifest, options.assetBaseUrl ?? 'data/');
    }
    const environmentEngine = own(new EnvironmentEngine());
    const raycastEngine = own(new RaycastEngine());
    const sceneEngine = own(new SceneEngine());
    sceneEngine.externalCoordinates = Boolean(options.externalView);
    const cameraEngine = new CameraEngine(data.camera, canvas.clientWidth / Math.max(canvas.clientHeight, 1));
    const lightEngine = own(new LightEngine(sceneEngine.scene, data.lights, rendererEngine.getConfig().shadowMapSize));
    const controlsEngine = own(new ControlsEngine(cameraEngine.camera, canvas, data.controls));
    if (options.externalView) {
      controlsEngine.controls.disconnect();
    }
    // 子网格槽位层：SceneEngine 查资产报告（逐 mesh 清单）用
    sceneEngine.assetReportProvider = (assetId) => assetEngine.getReport(assetId);

    // P1.2 diagnostics：页面错误监听在一切装配之前安装（启动期异常也进窗口）；
    // tracker 按 assetEngine 隔离（双 handle 不串）。节点移除走 subscribeNodeEvent
    // （多订阅，R3：不被业务 handler 的 onNodeRemoved 赋值覆盖），取消按节点定向。
    const errorSink = getPageErrorSink(assetEngine);
    cleanups.push(() => errorSink.detach());
    const tracker = installDiagnostics(assetEngine);
    sceneEngine.subscribeNodeEvent('removed', (id) => {
      tracker.bumpEpoch();
      tracker.cancelNode(id);
    });

    // 应用 scene 环境配置（background/fog）——初始化必须调用，否则
    // data.scene.background/fog 不会应用到 three.scene，预览不显示背景色/雾
    // （与下方 update 路径 sceneEngine.applyEnvironment 调用对齐）。
    sceneEngine.applyEnvironment(data.scene);
    await environmentEngine
      .apply(
        rendererEngine.renderer,
        sceneEngine.scene,
        data.scene.environment ? { intensity: data.scene.environment.intensity } : null,
      )
      .then(invalidateResources);

    // 物体工厂注册（内建），先于建树。加载计数徽标：'asset' 内建工厂与业务 handler
    // 两路的异步 GLB 节点统一汇入（makeAssetNodeFactory 计数器口径=节点实例）
    const loadBadge = own(createLoadBadge(canvas));
    const badgeState = getLoadBadgeState(assetEngine);
    cleanups.push(() => {
      badgeState.onCount = () => {};
    });
    badgeState.onCount = (loaded, total) => {
      if (tracker) {
        const c = tracker.counts();
        loadBadge.update(c.loaded, c.total);
      } else {
        loadBadge.update(loaded, total);
      }
    };
    const { registerBuiltinFactories } = await import('../components/factories/registry');
    const { makeAssetUrlResolver } = await import('./asset-manifest');
    registerBuiltinFactories(sceneEngine, assetEngine, makeAssetUrlResolver(assetEngine), badgeState.onCount);

    // 卡片系统（依赖注入节点视图与相机；Vue 组件表由业务方传入）
    const { setupCards } = await import('../cards/registry');
    const cardSystem = own(
      setupCards({
        scene: sceneEngine.scene,
        get camera() {
          return cameraEngine.camera;
        },
        resolveNode: (id) => sceneEngine.getNode(id),
        resolveObject: (id) => sceneEngine.getObject(id),
        enumerateNodes: () =>
          [...sceneEngine.getAllIds()]
            .map((id) => [id, sceneEngine.getNode(id)] as [string, SceneNode])
            .filter((pair): pair is [string, SceneNode] => pair[1] !== null),
        container: canvas.parentElement ?? document.body,
        components: cardComponents,
        appContext: options.cardContext,
        externalCardHost: options.externalCardHost,
      }),
    );

    // 渲染循环（先建（不 start），profile 需要注册帧回调；卡片投影回调在 start 前注册）
    const renderLoop = own(
      new RenderLoop(
        rendererEngine,
        controlsEngine,
        () => sceneEngine.scene,
        () => cameraEngine.camera,
        options.externalView?.requestFrame,
      ),
    );
    renderLoop.onFrame(() => cardSystem.updateProjection(), false);
    for (const event of ['created', 'updated', 'removed'] as const) {
      sceneEngine.subscribeNodeEvent(event, renderLoop.invalidate);
    }
    // P1.2：首帧标记（diagnostics.firstFrame；一次性退订）
    let firstFrameMarked = false;
    const unmarkFirstFrame = renderLoop.onAfterFrame(() => {
      if (!firstFrameMarked) {
        firstFrameMarked = true;
        tracker.markFirstFrame();
        unmarkFirstFrame();
      }
    });
    // resize：相机 aspect 与 CSS2D 投影层同步（编辑态 canvas 被移入中栏后尺寸必变）
    renderLoop.onResize((w, h) => {
      cameraEngine.setAspect(w / Math.max(h, 1));
      cardSystem.resize(w, h);
    });

    // 业务 factory 注册（P2.1）：内建工厂之后、建树之前——首次建树即命中，
    // 消灭"建树后注册再重喂"的旧时序。run/edit 共用同一 profile（scene-profile.ts）。
    // P3.1：context 含完整 FactoryContext（definition 工厂的 create/update/dispose 用）。
    const factoryContext = {
      sceneEngine,
      assetEngine,
      renderLoop,
    };
    sceneEngine.registerFactoryContext(factoryContext);
    options.profile?.(factoryContext);

    // 全量建树 + 卡片同步
    sceneEngine.buildTree(toGroups(data));
    // 编辑器私有区回灌：数据里带则喂回引擎（重新载入编辑过的场景时，视觉层与材质库都保留；
    // 漏灌 __visuals 会导致 serialize 视觉层为空 → 下次保存把视觉编辑永久剥掉）
    if (data.__visuals) {
      for (const [id, visual] of Object.entries(data.__visuals)) {
        sceneEngine.applyVisual(id, visual);
      }
    }
    if (data.__materialLib) {
      for (const [id, entry] of Object.entries(data.__materialLib)) {
        sceneEngine.setMaterialLibEntry(id, entry);
      }
    }
    cardSystem.refresh();

    // 相机投影切换后 TransformControls/OrbitControls 持有旧相机引用，经回调重挂
    const cameraSwapCbs: Array<(camera: THREE.Camera) => void> = [];
    cameraEngine.onCameraSwap = (camera) => {
      controlsEngine.controls.object = camera;
      controlsEngine.controls.update();
      cameraSwapCbs.forEach((cb) => cb(camera));
    };

    // click → 卡片触发（编辑态的选中逻辑由 edit/SelectionService 另行监听）
    // 锁定物体不弹卡片（与编辑态拾取同语义；生产态无私有区恒通过）
    const objectClickListeners = new Set<(id: string | null) => void>();
    cleanups.push(() => objectClickListeners.clear());
    const onCanvasClick = (ev: MouseEvent): void => {
      const hit = raycastEngine.pick(
        ev.clientX,
        ev.clientY,
        canvas,
        cameraEngine.camera,
        sceneEngine.scene.children,
        (id) => sceneEngine.isPickable(id) && sceneEngine.getVisual(id)?.locked !== true,
        (obj) => sceneEngine.resolveId(obj),
      );
      if (hit) {
        cardSystem.handleClick(hit.id);
        renderLoop.invalidate();
      }
      for (const listener of [...objectClickListeners]) {
        try {
          listener(hit?.id ?? null);
        } catch (error) {
          console.error('[scene3d] Object click listener failed', error);
        }
      }
    };
    canvas.addEventListener('click', onCanvasClick);
    cleanups.push(() => canvas.removeEventListener('click', onCanvasClick));

    // Debug HUD 状态
    let hud: HTMLElement | null = null;
    let hudUnsub: (() => void) | null = null;
    cleanups.push(() => {
      hudUnsub?.();
      hud?.remove();
      cameraSwapCbs.length = 0;
    });

    // 序列化（v3）：保留区运行态回写 + 分组字典聚合 + __visuals 编辑器视觉层。
    // lookAt 一致性（评审 R2-7）：serialize 时回写 camera.lookAt = controls.target，
    // 消除"相机看向 lookAt、控制器绕 target 转"的初始跳变。
    const serialize = (): SceneData => {
      const groups: SceneData = {
        ...data,
        scene: { ...data.scene },
        camera: {
          ...data.camera,
          type: cameraEngine.type,
          position: cameraEngine.camera.position.toArray(),
          fov: cameraEngine.camera instanceof THREE.PerspectiveCamera ? cameraEngine.camera.fov : data.camera.fov,
          lookAt: controlsEngine.controls.target.toArray(),
        },
        lights: lightEngine.getConfigs(),
        controls: controlsEngine.getConfig(),
        renderer: rendererEngine.getConfig(),
      };
      // 分组字典聚合（保留 key 之外的现有分组按引擎实态重建）
      for (const key of Object.keys(data)) {
        if (!RESERVED_KEYS.has(key)) {
          delete groups[key];
        }
      }
      for (const type of sceneEngine.getGroupNames()) {
        groups[type] = sceneEngine.getNodesWithType(type).map((n) => ({ ...n }));
      }
      const visuals = sceneEngine.getAllVisuals();
      if (Object.keys(visuals).length > 0) {
        groups.__visuals = visuals;
      } else {
        delete groups.__visuals;
      }
      const matLib = sceneEngine.getAllMaterialLib();
      if (Object.keys(matLib).length > 0) {
        groups.__materialLib = matLib;
      } else {
        delete groups.__materialLib;
      }
      return groups;
    };

    let disposed = false;
    const disposeListeners = new Set<() => void>();
    let batchDepth = 0;
    let cardsDirty = false;
    const flushCards = (): void => {
      if (!batchDepth && cardsDirty && !disposed) {
        cardsDirty = false;
        cardSystem.refresh();
      }
    };
    const handle: SceneHandle = {
      update(frag: TreeSceneFragment): UpdateStats {
        if (disposed) {
          throw new Error('Scene is disposed');
        }
        sceneEngine.validateFragment(frag);
        // Validate before mutating any scene state.
        if (frag.renderer) {
          normalizeRenderer({ ...rendererEngine.getConfig(), ...frag.renderer });
        }
        // 保留区
        if (frag.scene) {
          data.scene = { ...data.scene, ...frag.scene };
          sceneEngine.applyEnvironment(data.scene);
          if (frag.scene.environment !== undefined) {
            void environmentEngine
              .apply(
                rendererEngine.renderer,
                sceneEngine.scene,
                data.scene.environment ? { intensity: data.scene.environment.intensity } : null,
              )
              .then(invalidateResources);
          }
        }
        if (frag.lights) {
          data.lights = frag.lights;
          if (frag.renderer?.shadowMapSize !== undefined) {
            lightEngine.defaultShadowMapSize = frag.renderer.shadowMapSize;
          }
          lightEngine.replaceAll(frag.lights);
        }
        if (frag.camera) {
          Object.assign(data.camera, frag.camera);
          if (frag.camera.position) {
            cameraEngine.camera.position.set(...frag.camera.position);
          }
          if (frag.camera.lookAt) {
            cameraEngine.setLookAt(frag.camera.lookAt);
            // OrbitControls 每帧按 target 拉回视线——lookAt 编辑必须同步 target，否则无效且 serialize 丢弃
            controlsEngine.setTarget(frag.camera.lookAt);
          }
          if (frag.camera.type !== undefined) {
            cameraEngine.setProjectionType(frag.camera.type, canvas.clientWidth / Math.max(canvas.clientHeight, 1));
            data.camera.type = cameraEngine.type;
          }
          if (frag.camera.fov !== undefined) {
            cameraEngine.setFov(frag.camera.fov);
          }
          if (frag.camera.near !== undefined || frag.camera.far !== undefined) {
            cameraEngine.setClipping(frag.camera.near, frag.camera.far);
          }
        }
        if (frag.controls) {
          Object.assign(data.controls, frag.controls);
          controlsEngine.applyConfig(frag.controls);
        }
        if (frag.renderer) {
          rendererEngine.applyConfig(frag.renderer);
          data.renderer = rendererEngine.getConfig();
          if (frag.renderer.maxFps !== undefined || frag.renderer.renderMode !== undefined) {
            renderLoop.configurationChanged();
          }
          // Explicit global resolution changes apply to all shadow-capable lights.
          if (frag.renderer.shadowMapSize !== undefined) {
            lightEngine.defaultShadowMapSize = data.renderer.shadowMapSize!;
            for (const light of frag.lights ? [] : lightEngine.getConfigs()) {
              lightEngine.mutate(light.id, { shadowMapSize: data.renderer.shadowMapSize });
            }
          }
        }
        renderLoop.invalidate();
        // 业务区（分组 upsert + remove 先行在 SceneEngine 内）
        const stats = sceneEngine.applyFragment(frag);
        if (extractGroups(frag).length > 0 || frag.remove?.length) {
          cardsDirty = true;
          flushCards();
        }
        return stats;
      },

      serialize,
      getNodeData(id) {
        if (disposed) {
          return null;
        }
        const node = sceneEngine.getNode(id);
        const type = sceneEngine.getNodeType(id);
        return node && type ? { type, node: structuredClone(node) } : null;
      },
      patchNodeParams(id, patch) {
        const current = handle.getNodeData(id);
        if (!current) {
          throw new Error(`Unknown or disposed scene node: ${id}`);
        }
        const values = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
        handle.update({ [current.type]: [{ id, params: { ...current.node.params, ...values } }] });
      },
      batchUpdates(operation) {
        if (disposed) {
          throw new Error('Scene is disposed');
        }
        batchDepth++;
        try {
          return operation();
        } finally {
          batchDepth--;
          flushCards();
        }
      },
      onDispose(callback) {
        if (disposed) {
          callback();
          return () => {};
        }
        disposeListeners.add(callback);
        return () => {
          disposeListeners.delete(callback);
        };
      },

      pick(clientX: number, clientY: number, filter?: (id: string) => boolean): PickResult | null {
        return raycastEngine.pick(
          clientX,
          clientY,
          canvas,
          cameraEngine.camera,
          sceneEngine.scene.children,
          (id) => sceneEngine.isPickable(id) && (filter ? filter(id) : true),
          (obj) => sceneEngine.resolveId(obj),
        );
      },

      setDebug(enabled: boolean): void {
        if (enabled && !hud) {
          hud = createDebugHud(canvas);
          hudUnsub = renderLoop.onFrame(() => {
            if (hud) {
              const s = renderLoop.getStats();
              hud.textContent = `fps: ${s.fps}\ncalls: ${s.calls}\ntris: ${s.triangles}`;
            }
          }, false);
        } else if (!enabled && hud) {
          hudUnsub?.();
          hud.remove();
          hud = null;
          hudUnsub = null;
        }
      },

      onObjectClick(callback) {
        objectClickListeners.add(callback);
        return () => {
          objectClickListeners.delete(callback);
        };
      },

      onCardState(cb) {
        return cardSystem.onState(cb);
      },

      refreshCards() {
        cardSystem.refresh();
        renderLoop.invalidate();
      },

      frameObject(id: string): void {
        const obj = sceneEngine.getObject(id);
        if (obj) {
          const box = sceneEngine.getSkinnedAwareBox(obj);
          controlsEngine.frameBox(box, cameraEngine.camera);
        }
      },

      whenReady(readyOptions = {}): Promise<SceneDiagnostics> {
        return waitForReady(tracker, readyOptions);
      },

      getDiagnostics(): SceneDiagnostics {
        return tracker.snapshot();
      },

      onCameraSwap(cb: (camera: THREE.Camera) => void): () => void {
        cameraSwapCbs.push(cb);
        return () => {
          const i = cameraSwapCbs.indexOf(cb);
          if (i >= 0) {
            cameraSwapCbs.splice(i, 1);
          }
        };
      },

      internals: {
        scene: sceneEngine.scene,

        /** 活引用（getter）：透视/正交切换会替换相机实例，静态捕获会陈旧 */
        get camera() {
          return cameraEngine.camera;
        },
        canvas,
        renderLoop,
        sceneEngine,
        assetEngine,
        lightEngine,
        cameraEngine,
        controlsEngine,
        rendererEngine,
      },

      dispose(): void {
        if (disposed) {
          return;
        }
        disposed = true;
        for (const callback of disposeListeners) {
          try {
            callback();
          } catch (error) {
            console.error('[scene] dispose callback failed', error);
          }
        }
        disposeListeners.clear();
        cleanup();
      },
    };

    renderLoop.start();
    return handle;
  } catch (error) {
    cleanup();
    throw error;
  }
};

import type {
  SceneNode,
  TreeSceneFragment,
  LightConfig,
} from "../../scene/types";
export type Mode = "baseline" | "day" | "night";
export type Quality = "high" | "standard";
type Lamp = { position: [number, number, number]; power: number };
export function presentation(
  mode: Mode,
  quality: Quality,
  nodes: SceneNode[],
  preset: typeof import("./presets.json"),
): TreeSceneFragment {
  const p = preset[mode],
    base = mode === "baseline",
    shadowMapSize = preset.shadow[quality];
  const lights: LightConfig[] = [
    {
      id: "key",
      type: "DirectionalLight",
      position: base ? [6, 10, 4] : [-7, 13, 6],
      color: p.key,
      intensity: p.sun,
      castShadow: !base,
      shadowMapSize,
      shadowBias: -0.00016,
      shadowCameraLeft: -15,
      shadowCameraRight: 15,
      shadowCameraTop: 15,
      shadowCameraBottom: -15,
    },
    {
      id: "fill",
      type: "HemisphereLight",
      color: p.sky,
      groundColor: p.ground,
      intensity: p.hemi,
      shadowMapSize,
    },
    {
      id: "ambient",
      type: "AmbientLight",
      color: "#8899aa",
      intensity: base ? 0.4 : 0,
      shadowMapSize,
    },
  ];
  const root = nodes.find((n) => n.params?.kind === "building");
  for (const n of nodes.filter((o) => o.params?.kind === "level")) {
    const fixtures = (n.params?.lights ?? []) as Lamp[];
    fixtures.forEach(({ position, power }, i) => {
      const [x = 0, y = 0, z = 0] = position.map(
        (v, i) => v + (n.position?.[i] ?? 0),
      );
      const angle = root?.rotation?.[1] ?? 0,
        c = Math.cos(angle),
        s = Math.sin(angle);
      const pt: [number, number, number] = [
        x * c + z * s + (root?.position?.[0] ?? 0),
        y + (root?.position?.[1] ?? 0),
        z * c - x * s + (root?.position?.[2] ?? 0),
      ];
      lights.push({
        id: n.id + "-lamp-" + i,
        type: "PointLight",
        position: pt,
        color: preset.localLight.color,
        intensity: mode === "night" && n.params?.shown !== false ? power : 0,
        distance: preset.localLight.distance,
        decay: preset.localLight.decay,
        shadowMapSize,
      });
    });
  }
  return {
    scene: { background: p.background, environment: { intensity: p.env } },
    lights,
    renderer: { shadowMapSize, shadowMapEnabled: !base, exposure: p.exposure },
  };
}

// A narrow, auditable input grammar. Free-form descriptions are interpreted by the Skill.
export function parseBrief(text) {
  const match =
    /^单层地板长([\d.]+)米，深([\d.]+)米，层高([\d.]+)米，北墙厚([\d.]+)米，门中心距左端([\d.]+)米，门宽([\d.]+)米，高([\d.]+)米，放两把椅子。?$/.exec(
      text.trim(),
    );
  if (!match)
    throw Error(
      "需要确认地板长深、层高、墙厚及门洞尺寸和位置。其他布局请转为建筑 JSON。",
    );
  const [width, depth, height, t, offset, w, h] = match.slice(1).map(Number);
  if (
    ![width, depth, height, t, offset, w, h].every(
      (v) => v > 0 && Number.isFinite(v),
    ) ||
    width < 3 ||
    depth < 3
  )
    throw Error("尺寸无效或空间不足，请确认布置");
  const base = { levelId: "L1" },
    rotation = [0, 0, 0];
  return {
    assumptions: [
      "北为 -Z，仅建指定北墙，墙外沿对齐板边，板厚 0.18 米。",
      "门槛高 0 米。两椅宽深高 0.65、0.64、1.02 米，沿中线对称向内转 0.33 弧度，前移 0.38 米。",
    ],
    document: {
      schemaVersion: 1,
      id: "studio",
      unit: "m",
      levels: [{ id: "L1", name: "一层", height, elevation: 0 }],
      elements: [
        {
          ...base,
          rotation,
          id: "floor",
          kind: "slab",
          position: [0, 0, 0],
          width,
          depth,
          thickness: 0.18,
        },
        {
          ...base,
          rotation,
          id: "wall",
          kind: "wall",
          position: [0, 0, Number(((t - depth) / 2).toFixed(8))],
          path: [
            [-width / 2, 0, 0],
            [width / 2, 0, 0],
          ],
          width: t,
          height,
          close: false,
        },
        {
          ...base,
          id: "entry",
          kind: "door",
          wallId: "wall",
          segment: 0,
          offset,
          sill: 0,
          width: w,
          height: h,
        },
        ...[-1, 1].map((sign) => ({
          ...base,
          rotation: [0, -sign * 0.33, 0],
          id: sign < 0 ? "A" : "B",
          kind: "chair",
          position: [sign * width * 0.22, 0, 0.38],
          width: 0.65,
          depth: 0.64,
          height: 1.02,
        })),
      ],
    },
  };
}

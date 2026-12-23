import { createRequire } from 'node:module';
const localPackage = () =>
  createRequire(import.meta.url)('@a3d/a3d-components/architecture');

export function toArchitectureNodes(
  input,
  { position = [0, 0, 0], rotation = [0, 0, 0] } = {},
  componentPackage = localPackage(),
) {
  const { validateBuilding, resolveParts } = componentPackage;
  const result = validateBuilding(input);
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  const doc = result.document;
  if(input.lighting!==undefined&&(!Array.isArray(input.lighting)||input.lighting.some(l=>!l||!doc.levels.some(a=>a.id===l.levelId)||!Number.isFinite(l.power)||l.power<0||!Array.isArray(l.position)||l.position.length!==3||!l.position.every(Number.isFinite))))throw Error('lighting: 灯位或楼层无效');
  const key = (kind, id) =>
    [doc.id, kind, id].map(encodeURIComponent).join(':');
  const root = key('building', doc.id);
  const nodes = [
    {
      id: root,
      parentId: null,
      position,
      rotation,
      params: { kind: 'building', mode: 'day', quality:'high',styleVersion:2,schemaVersion: 1 },
    },
  ];
  for (const l of doc.levels)
    nodes.push({
      id: key('level', l.id),
      parentId: root,
      position: [0, l.elevation, 0],
      params: { kind: 'level', name: l.name, shown: true, lights:(input.lighting??[]).filter(a=>a.levelId===l.id).map(({position,power})=>({position,power})) },
    });
  for (const { position, rotation, ...part } of resolveParts(doc)) {
    nodes.push({
      id: key(part.kind, part.id),
      parentId: key('level', part.levelId),
      position,
      rotation,
      params: { kind: part.kind, part, detail:'refined' },
    });
  }
  return nodes;
}

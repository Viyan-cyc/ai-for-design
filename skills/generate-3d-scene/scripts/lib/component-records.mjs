import { isDeepStrictEqual } from 'node:util';

// Usage pages are named by export. Reject ambiguous names instead of overwriting a page.
export function resolveRecords(records, indexedDocs, publicExports) {
  const visuals = [], dependencies = [], names = new Set();
  for (const record of records) {
    const spec = record.objects;
    if (!spec) continue;
    const path = '@a3d/a3d-components/' + record.category;
    if (spec.version !== 1 || !spec.items?.length) throw Error('Unsupported object contract');
    const items = new Map(spec.items.map(i => [i.name, i]));
    if (items.size !== spec.items.length || items.size !== record.names.length ||
        new Set(record.names).size !== items.size || record.names.some(n => !items.has(n)))
      throw Error('Inconsistent registered exports');
    const visiting = new Set(), used = new Map();
    function visit(name, pool, role) {
      const item = items.get(name);
      const hits = pool.filter(d => d.name === name && d.importPath === path);
      if (visiting.has(name)) throw Error('Dependency cycle: ' + name);
      if (!item || item.role !== role || hits.length !== 1 || !publicExports.get(name)?.has(path))
        throw Error('Invalid or missing public object: ' + name);
      const doc = hits[0];
      if (doc.role !== role || !Array.isArray(item.dependsOn) ||
          !isDeepStrictEqual(doc.dependsOn, item.dependsOn) || !doc.summary?.trim() ||
          !doc.examples?.some(e => typeof e === 'string' && e.trim()) ||
          (role === 'dependency' && indexedDocs.some(d => d.name === name)))
        throw Error('Invalid object metadata: ' + name);
      const {support = [], ...body} = doc;
      if (used.has(name) && !isDeepStrictEqual(used.get(name), body))
        throw Error('Conflicting support: ' + name);
      used.set(name, body);
      visiting.add(name);
      for (const dep of item.dependsOn)
        visit(dep, role === 'visual' || support.length ? support : pool, 'dependency');
      visiting.delete(name);
    }
    for (const item of items.values()) {
      if (names.has(item.name) || !/^[A-Za-z_$][\w$]*$/.test(item.name)) throw Error('Ambiguous usage page: ' + item.name);
      names.add(item.name);
      if (item.role === 'visual') visit(item.name, indexedDocs, 'visual');
    }
    if (used.size !== items.size) throw Error('Unreachable dependency');
    for (const doc of used.values()) (doc.role === 'visual' ? visuals : dependencies).push(doc);
  }
  return { visuals, dependencies };
}

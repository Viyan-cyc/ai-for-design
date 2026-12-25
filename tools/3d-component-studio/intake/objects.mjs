import { isDeepStrictEqual } from 'node:util';

function check(ok, message) {
  if (!ok) throw Error('多对象契约：' + message);
}
const plain = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const strings = (xs) =>
  Array.isArray(xs) && xs.every((s) => typeof s === 'string' && !!s.trim()) && new Set(xs).size === xs.length;

// Roles are supplied explicitly. Never infer the relationship from naming or base classes.
export function parseObjects(input, names) {
  check(
    plain(input) &&
      input.version === 1 &&
      Array.isArray(input.objects) &&
      Object.keys(input).every((k) => ['version', 'objects'].includes(k)),
    '未知描述格式',
  );
  const byName = new Map();
  for (const item of input.objects) {
    check(
      plain(item) &&
        Object.keys(item).every((k) => ['name', 'role', 'dependsOn', 'controls', 'examples'].includes(k)),
      '非法对象字段',
    );
    const { name, role, dependsOn = [], controls = [], examples = [] } = item;
    check(names.includes(name) && !byName.has(name), '重复或未知导出 ' + name);
    check(['visual', 'dependency'].includes(role), '未知角色 ' + name);
    check([dependsOn, controls, examples].every(strings), '重复或非法列表 ' + name);
    byName.set(name, { name, role, dependsOn, controls, examples });
  }
  check(byName.size === names.length, '缺少导出');
  const ordered = names.map((n) => byName.get(n));
  const done = new Set(),
    visiting = new Set();
  function visit(item) {
    check(!visiting.has(item), '循环依赖 ' + item.name);
    if (done.has(item)) return;
    visiting.add(item);
    for (const dep of item.dependsOn) {
      const target = byName.get(dep);
      check(target?.role === 'dependency', '依赖必须指向已声明的数据对象 ' + dep);
      visit(target);
    }
    visiting.delete(item);
    done.add(item);
  }
  const owners = new Set();
  for (const item of ordered) {
    for (const key of item.controls) {
      check(!owners.has(key), '重复控件归属 ' + key);
      owners.add(key);
    }
    if (item.role === 'visual') visit(item);
  }
  check(done.size === names.length, '存在未使用依赖或缺少视觉对象');
  return ordered;
}

export function makeRecords(plan, api, params) {
  const path = '@a3d/a3d-components/' + plan.category;
  const controls = new Map(params.controls.map((c) => [c.key, c]));
  check(controls.size === params.controls.length, '面板控件名称重复');
  const objects = plan.objects.items.map((item) => {
    const a = api.find((x) => x.name === item.name);
    check(a, '缺少 API ' + item.name);
    const options = item.controls.map((key) => {
      const c = controls.get(key);
      check(c && Object.hasOwn(params.defaults, key), '控件不存在 ' + key);
      return {
        name: key,
        type: typeof params.defaults[key],
        default: JSON.stringify(params.defaults[key]),
        description: [c.label, c.unit].filter(Boolean).join(' '),
      };
    });
    return {
      name: a.name,
      role: item.role,
      kind: a.kind,
      dependsOn: item.dependsOn,
      importPath: path,
      summary: a.description || a.name,
      extends: a.extendsName || '',
      constructor: a.signatures.map((sig) => (a.kind === 'class' ? 'new ' : '') + a.name + sig).join('\n'),
      options,
      dataTypes: a.parameterTypes,
      properties: a.properties,
      methods: a.methods,
      examples: [...new Set([...a.examples, ...item.examples])],
      remarks: a.remarks,
    };
  });
  return JSON.parse(JSON.stringify({ version: 1, id: plan.id, objects }));
}

export function verifyCatalog(records, catalog, previous = []) {
  const { objects } = records;
  const byName = new Map(objects.map((o) => [o.name, o]));
  const samePath = (o) => o.importPath === objects[0].importPath;
  const belongs = (o) => samePath(o) && byName.has(o.name);
  check(Array.isArray(catalog), '索引格式错误');
  const rest = (list) => list.filter((o) => !belongs(o));
  check(isDeepStrictEqual(rest(previous), rest(catalog)), '其他目录记录变化或存在合并项');
  for (const obj of objects) {
    const found = catalog.filter((o) => samePath(o) && o.name === obj.name);
    if (obj.role === 'dependency') {
      check(!found.length, '依赖被错误登记为可视对象 ' + obj.name);
      continue;
    }
    const support = [];
    function add(name) {
      const ref = byName.get(name);
      if (!support.includes(ref)) {
        support.push(ref);
        ref.dependsOn.forEach(add);
      }
    }
    obj.dependsOn.forEach(add);
    check(
      found.length === 1 && isDeepStrictEqual(found[0], { ...obj, support }),
      '导出、依赖或 API 不一致 ' + obj.name,
    );
  }
}

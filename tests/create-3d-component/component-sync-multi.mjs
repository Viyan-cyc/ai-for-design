import assert from 'node:assert/strict';
import { resolveRecords } from '../../skills/generate-3d-scene/scripts/lib/component-records.mjs';

const path = '@a3d/a3d-components/paint';
const make = (name, role, ...dependsOn) => ({
  name, role, dependsOn, kind: name.startsWith('make') ? 'factory' : 'class',
  importPath: path, summary: name, examples: ['use()'],
});
const base = make('Pigment','dependency');
const mix = make('Palette','dependency','Pigment');
const one = make('makeBrush','visual','Palette');
const two = make('Swatch','visual','Palette');
const input = {
  reg: {category:'paint', names:[one,two,mix,base].map(x=>x.name),
    objects:{version:1,items:[two,base,mix,one]}},
  docs: [one,two].map(d=>({...d,support:[mix,base]})),
};
const exportsByName = new Map(input.reg.names.map(n=>[n,new Set([path])]));
function run(x){return resolveRecords([x.reg], x.docs, exportsByName)}
assert.deepEqual(run(input),{visuals:[two,one],dependencies:[mix,base]});
for(const mutate of [
 x=>x.docs[0].support.pop(), x=>x.docs.reverse()[0].support[0].summary='changed',
 x=>x.docs.push(x.docs[0]), x=>x.reg.objects.version++,
 x=>x.reg.names.pop(), x=>x.docs.push(base), x=>x.docs[0].examples=[],
 x=>x.reg.objects.items[1].dependsOn.push('Palette'),
 x=>x.docs[1].importPath+='-invalid', x=>x.docs[1].role='dependency',
]){
 const x=JSON.parse(JSON.stringify(input));
 mutate(x);
 assert.throws(()=>run(x));
}
const cyclic=structuredClone(input);
cyclic.reg.objects.items[1].dependsOn.push('Palette');
assert.throws(()=>run(cyclic),/cycle/);
exportsByName.delete('Palette');
assert.throws(()=>run(input));
console.log('PASS factory, shared nested dependency, ordering, invalid profiles and public exports');

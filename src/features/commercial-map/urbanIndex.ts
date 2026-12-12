import { BufferAttribute, BufferGeometry } from "three";

// Urban batches have non-interleaved Float32 attributes, no groups, skin or morphs.
// Same signed truncation and first occurrence as mergeVertices(g, 1e-6).
// Hash only positions, then compare *all* channels before accepting any match.
export function indexUrbanBatch(source: BufferGeometry) {
  const attributes = Object.entries(source.attributes) as [string, BufferAttribute][];
  const position = source.getAttribute("position");
  const count = position.count;
  const mask = (1 << Math.ceil(Math.log2(count * 2))) - 1;
  const table = new Uint32Array(mask + 1);
  const first = new Uint32Array(count);
  const indices = new Uint32Array(count);
  const quantize = (v: number) => Math.trunc(v * 1e6 + 0.5);
  function same(a: number, b: number) {
    for (let k = 0; k < attributes.length; k++) {
      const { array, itemSize } = attributes[k][1];
      for (let j = 0; j < itemSize; j++)
        if (quantize(array[a * itemSize + j]) !== quantize(array[b * itemSize + j])) return false;
    }
    return true;
  }
  let unique = 0;
  for (let i = 0; i < count; i++) {
    let slot =
      (Math.imul(quantize(position.getX(i)), 73856093) ^
        Math.imul(quantize(position.getY(i)), 19349663) ^
        Math.imul(quantize(position.getZ(i)), 83492791)) &
      mask;
    while (table[slot] && !same(first[table[slot] - 1], i)) slot = (slot + 1) & mask;
    if (!table[slot]) {
      first[unique] = i;
      table[slot] = ++unique;
    }
    indices[i] = table[slot] - 1;
  }
  const result = new BufferGeometry();
  for (const [name, attr] of attributes) {
    const data = new Float32Array(unique * attr.itemSize);
    for (let i = 0; i < unique; i++)
      for (let j = 0; j < attr.itemSize; j++)
        data[i * attr.itemSize + j] = attr.array[first[i] * attr.itemSize + j];
    result.setAttribute(name, new BufferAttribute(data, attr.itemSize));
  }
  result.setIndex(new BufferAttribute(unique < 65536 ? new Uint16Array(indices) : indices, 1));
  result.boundingBox = source.boundingBox;
  result.boundingSphere = source.boundingSphere;
  return result;
}

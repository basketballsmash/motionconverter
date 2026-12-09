// Minimal PMX 2.0 writer for a usable skeleton-only model.
// Bone positions are stored in model space, preserving the source joint spacing.
class BinaryWriter {
  constructor() { this.bytes = []; }
  u8(value) { this.bytes.push(value & 0xff); }
  u16(value) { this.u8(value); this.u8(value >>> 8); }
  i32(value) { this.u32(value); }
  index(value, size) {
    if (size === 1) this.u8(value);
    else if (size === 2) this.u16(value);
    else this.i32(value);
  }
  u32(value) { this.u8(value); this.u8(value >>> 8); this.u8(value >>> 16); this.u8(value >>> 24); }
  f32(value) {
    const buffer = new ArrayBuffer(4);
    new DataView(buffer).setFloat32(0, value, true);
    this.raw(new Uint8Array(buffer));
  }
  raw(values) { for (const value of values) this.u8(value); }
  string(value) {
    const text = String(value);
    this.u32(text.length * 2);
    for (let index = 0; index < text.length; index++) this.u16(text.charCodeAt(index));
  }
  finish() { return new Uint8Array(this.bytes); }
}

export function makeSkeletonPmx(sourceBones, modelName = 'MotionBridge Skeleton') {
  if (!sourceBones?.length) throw new Error('The motion file contains no bones.');
  const writer = new BinaryWriter();
  const boneIndexSize = sourceBones.length > 32767 ? 4 : sourceBones.length > 127 ? 2 : 1;
  writer.raw([0x50, 0x4d, 0x58, 0x20]); // PMX<space>
  writer.f32(2.0);
  writer.u8(8); // header field count
  writer.raw([0, 0, 1, 1, 1, boneIndexSize, 1, 1]);
  writer.string(modelName);
  writer.string(modelName);
  writer.string('Skeleton extracted from a motion file. No mesh is included.');
  writer.string('モーションファイルから抽出した骨格です。メッシュは含まれません。');
  writer.i32(0); // vertices
  writer.i32(0); // surface indices
  writer.i32(0); // textures
  writer.i32(0); // materials
  writer.i32(sourceBones.length);

  sourceBones.forEach((bone, index) => {
    writer.string(bone.name);
    writer.string(bone.name);
    writer.f32(bone.position[0]);
    writer.f32(bone.position[1]);
    writer.f32(bone.position[2]);
    const parent = Number.isInteger(bone.parentIndex) && bone.parentIndex >= 0 && bone.parentIndex < sourceBones.length
      ? bone.parentIndex : -1;
    const child = sourceBones.findIndex((candidate) => candidate.parentIndex === index);
    writer.index(parent, boneIndexSize);
    writer.i32(0); // deform layer
    writer.u16(0x001a | (parent === -1 ? 0x0004 : 0) | (child >= 0 ? 0x0001 : 0)); // flags include indexed tail connections
    if (child >= 0) {
      writer.index(child, boneIndexSize); // indexed tail connection
    } else {
      writer.f32(0); writer.f32(0.02); writer.f32(0);
    }
  });

  writer.i32(0); // morphs
  writer.i32(1); // display frames
  writer.string('骨格');
  writer.string('Bones');
  writer.u8(1); // special frame
  writer.i32(sourceBones.length);
  for (let index = 0; index < sourceBones.length; index++) {
    writer.u8(0); // bone element
    writer.index(index, boneIndexSize);
  }
  writer.i32(0); // rigid bodies
  writer.i32(0); // joints
  return writer.finish();
}

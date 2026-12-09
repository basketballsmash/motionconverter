// Adapted from VMD_FileWriter.js in SystemAnimatorOnline.
// Original: https://github.com/ButzYung/SystemAnimatorOnline
// Copyright Butz Yung / Anime Theme. Licensed under CC BY-NC-SA 4.0.
// Changes: return an ArrayBuffer, accept the model name, and take frame indices.
import Encoding from 'encoding-japanese';
import * as THREE from 'three';

const radians = Math.PI / 180;
const zAxisRotation = (degrees) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), degrees * radians);
const armAxis = { '-1': zAxisRotation(-37.4224), 1: zAxisRotation(37.4224) };
const shoulderAxis = { '-1': zAxisRotation(-6.25), 1: zAxisRotation(6.25) };

function tPoseRotationToAPose(name, rotation) {
  const match = String(name).match(/^([左右])(肩|腕|ひじ|手|.指)(.*)$/);
  if (!match) return rotation;

  const [, side, boneType, suffix] = match;
  if (suffix.includes('捩') || suffix.includes('+')) return rotation;

  const direction = side === '左' ? -1 : 1;
  const q = new THREE.Quaternion().fromArray(rotation);
  const axis = boneType === '肩' ? shoulderAxis : armAxis;

  // Port of SystemAnimatorOnline's convert_T_pose_rotation_to_A_pose.
  q.premultiply(axis[direction]).multiply(axis[-direction]);
  if (boneType === '腕') {
    q.premultiply(armAxis[-direction]);
    if (!suffix) q.premultiply(shoulderAxis[direction]);
  } else if (boneType === '肩' && !suffix) {
    q.premultiply(shoulderAxis[-direction]);
  }

  return q.toArray();
}

const sjis = (text, size) => {
  const chars = Array.from(text || '');
  const encoded = Encoding.convert(Encoding.stringToCode(chars.join('')), { to: 'SJIS', from: 'UNICODE', type: 'array' });
  const out = new Uint8Array(size);
  out.set(new Uint8Array(encoded).subarray(0, size));
  return out;
};
const interpolation = new Uint8Array([20, 20, 20, 20, 20, 20, 20, 20, 107, 107, 107, 107, 107, 107, 107, 107]);

export function makeVmd(keys, modelName = 'MotionBridge', { isTPose = false } = {}) {
  const ordered = [...keys].sort((a, b) => a.frame - b.frame || a.name.localeCompare(b.name));
  const buffer = new ArrayBuffer(50 + 4 + ordered.length * 111 + 4 + 4 + 4);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  bytes.set(new TextEncoder().encode('Vocaloid Motion Data 0002').subarray(0, 30), 0);
  bytes.set(sjis(modelName, 20), 30);
  let offset = 50;
  view.setUint32(offset, ordered.length, true); offset += 4;
  for (const key of ordered) {
    bytes.set(sjis(key.name, 15), offset); offset += 15;
    view.setUint32(offset, key.frame, true); offset += 4;
    key.position.forEach((n, axis) => { view.setFloat32(offset, axis === 2 ? -n : n, true); offset += 4; });
    const rotation = isTPose ? tPoseRotationToAPose(key.name, key.rotation) : key.rotation;
    rotation.forEach((n, axis) => { view.setFloat32(offset, axis < 2 ? -n : n, true); offset += 4; });
    for (let curve = 0; curve < 4; curve++) { bytes.set(interpolation, offset); offset += interpolation.length; }
  }
  // Match SystemAnimatorOnline's VMD layout: empty morph, camera and light sections.
  for (let i = 0; i < 3; i++) { view.setUint32(offset, 0, true); offset += 4; }
  return buffer;
}

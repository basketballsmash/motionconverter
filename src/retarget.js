// The humanoid mapping follows SystemAnimatorOnline's ordered bone mapping,
// adapted here to retarget onto a standalone VRM target with SkeletonUtils.
// Original project: https://github.com/ButzYung/SystemAnimatorOnline
// Licensed under CC BY-NC-SA 4.0; see ../LICENSE for attribution and changes.
import * as THREE from 'three';
import { BVHLoader } from 'three/addons/loaders/BVHLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { retargetClip } from 'three/addons/utils/SkeletonUtils.js';
import { MMDLoader } from '@moeru/three-mmd';
import { VRMLoaderPlugin } from '@pixiv/three-vrm';
import { VRMAnimationLoaderPlugin, createVRMAnimationClip } from '@pixiv/three-vrm-animation';

const humanToMmd = {
  hips: 'センター', spine: '上半身', chest: '上半身2', upperChest: '上半身3', neck: '首', head: '頭',
  leftShoulder: '左肩', leftUpperArm: '左腕', leftLowerArm: '左ひじ', leftHand: '左手首',
  rightShoulder: '右肩', rightUpperArm: '右腕', rightLowerArm: '右ひじ', rightHand: '右手首',
  leftUpperLeg: '左足', leftLowerLeg: '左ひざ', leftFoot: '左足首', leftToes: '左足先EX',
  rightUpperLeg: '右足', rightLowerLeg: '右ひざ', rightFoot: '右足首', rightToes: '右足先EX'
};

const fingerKinds = { thumb: '親', index: '人', middle: '中', mid: '中', ring: '薬', pinky: '小', little: '小' };
const fingerLevels = { metacarpal: 0, proximal: 1, intermediate: 2, distal: 3, '1': 1, '2': 2, '3': 3 };
for (const side of ['left', 'right']) {
  const jpSide = side === 'left' ? '左' : '右';
  for (const [finger, jpFinger] of Object.entries(fingerKinds)) {
    for (const [level, index] of Object.entries(fingerLevels)) {
      const human = `${side}${finger[0].toUpperCase()}${finger.slice(1)}${level[0].toUpperCase()}${level.slice(1)}`;
      // Canonical VRM humanoid names use e.g. leftIndexProximal.
      const canonicalFinger = finger === 'mid' ? 'Middle' : finger === 'little' ? 'Little' : finger[0].toUpperCase() + finger.slice(1);
      const canonicalLevel = level[0].toUpperCase() + level.slice(1);
      const canonical = `${side}${canonicalFinger}${canonicalLevel}`;
      if (finger === 'thumb') {
        const vmdLevel = { metacarpal: 0, proximal: 1, distal: 2 }[level];
        if (vmdLevel === undefined) continue;
        humanToMmd[canonical] = `${jpSide}親指${['０','１','２'][vmdLevel]}`;
      } else if (index > 0) {
        humanToMmd[canonical] = `${jpSide}${jpFinger}指${['','１','２','３'][index]}`;
      }
      void human;
    }
  }
}

const humanBones = Object.keys(humanToMmd);

function normalize(name) {
  return String(name).split(/[|:]/).pop().toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^(mixamorig|armature|skeleton)/, '');
}

function sideOf(name) {
  if (/left|(^|[^a-z])l([^a-z]|$)|l$/.test(name)) return 'left';
  if (/right|(^|[^a-z])r([^a-z]|$)|r$/.test(name)) return 'right';
  if (name.startsWith('l') && !name.startsWith('lower')) return 'left';
  if (name.startsWith('r') && !name.startsWith('root')) return 'right';
  return null;
}

function sourceFinger(rawName, side) {
  const name = normalize(rawName);
  const finger = name.match(/(thumb|index|middle|mid|ring|pinky|little|finger)(\d+|metacarpal|proximal|intermediate|distal)/);
  if (!finger) return null;

  const kinds = { thumb: 'Thumb', index: 'Index', middle: 'Middle', mid: 'Middle', ring: 'Ring', pinky: 'Little', little: 'Little' };
  let kind = kinds[finger[1]];
  let level = finger[2];
  if (finger[1] === 'finger') {
    const digits = level.match(/\d/g) || [];
    const fingerIndex = Number(digits[0]);
    kind = ['Thumb', 'Index', 'Middle', 'Ring', 'Little'][fingerIndex];
    level = digits.length > 1 ? String(Number(digits[1]) + 1) : '1';
  }
  if (!kind) return null;

  if (/^thumb$/i.test(kind)) {
    const levels = { '1': 'Metacarpal', '2': 'Proximal', '3': 'Distal', metacarpal: 'Metacarpal', proximal: 'Proximal', distal: 'Distal' };
    const thumbLevel = levels[level.toLowerCase()];
    return thumbLevel ? `${side}Thumb${thumbLevel}` : null;
  }

  const levels = { '1': 'Proximal', '2': 'Intermediate', '3': 'Distal', proximal: 'Proximal', intermediate: 'Intermediate', distal: 'Distal' };
  const fingerLevel = levels[level.toLowerCase()];
  return fingerLevel ? `${side}${kind}${fingerLevel}` : null;
}

// Match SystemAnimatorOnline's build_rig_map: explicit Mixamo names map to
// humanoid roles, while less common rigs are assigned from their ordered bones.
function collectSourceHumanBones(bones) {
  const mapped = new Map();
  const spineNames = ['spine', 'chest', 'upperChest'];
  const armParts = ['UpperArm', 'LowerArm', 'Hand'];
  const legParts = ['UpperLeg', 'LowerLeg', 'Foot', 'Toes'];
  const counts = { leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 };
  const assign = (role, bone) => { if (role && !mapped.has(role)) mapped.set(role, bone); };

  for (const bone of bones) {
    const rawName = bone.name || '';
    const name = normalize(rawName);
    if (/^j(aim|roll|sec)/i.test(name)) continue;

    // Upstream's built-in Mixamo rig table, including its canonical finger names.
    if (/mixamorig/i.test(rawName) || /mixamo/i.test(rawName)) {
      const explicit = sourceHumanBoneByName(name);
      if (explicit) { assign(explicit, bone); continue; }
    }

    if (/(hip|waist|pelvis|center)/i.test(name) && !mapped.has('hips')) {
      assign('hips', bone);
    } else if (/(waist|spine|chest|torso|abdomen)/i.test(name) || /^ab$/.test(name)) {
      assign(spineNames.find((role) => !mapped.has(role)), bone);
    } else if (/neck/i.test(name)) {
      assign('neck', bone);
    } else if (/head/i.test(name)) {
      assign('head', bone);
    } else {
      const side = sideOf(name);
      if (!side) continue;

      const finger = sourceFinger(rawName, side);
      if (finger && !/twist|share/i.test(name)) {
        assign(finger, bone);
      } else if (/shoulder|clavicle/i.test(name)) {
        assign(`${side}Shoulder`, bone);
      } else if (/(arm|hand)/i.test(name) && !/twist|share/i.test(name)) {
        const countKey = `${side}Arm`;
        const role = armParts[counts[countKey]++];
        if (role) assign(`${side}${role}`, bone);
      } else if (/(leg|thigh|shin|calf|foot|toe)/i.test(name) && !/twist|share/i.test(name)) {
        const countKey = `${side}Leg`;
        const role = legParts[counts[countKey]++];
        if (role) assign(`${side}${role}`, bone);
      }
    }
  }

  // Some BVHs use a generic skeleton/root label instead of naming the hips.
  // Use it as the hips track only when no better hips candidate was found.
  if (!mapped.has('hips')) {
    const root = bones[0];
    if (root && /^(|root|skeleton|armature)$/.test(normalize(root.name || ''))) mapped.set('hips', root);
  }
  return mapped;
}

function sourceHumanBoneByName(name) {
  if (/^hips?$/.test(name)) return 'hips';
  if (/^spine$/.test(name)) return 'spine';
  if (/^spine1$/.test(name)) return 'chest';
  if (/^spine2$/.test(name)) return 'upperChest';
  if (/^neck$/.test(name)) return 'neck';
  if (/^head$/.test(name)) return 'head';

  const side = name.startsWith('left') ? 'left' : name.startsWith('right') ? 'right' : null;
  if (!side) return null;
  const part = name.slice(side.length);
  if (part === 'shoulder') return `${side}Shoulder`;
  if (part === 'arm' || part === 'upperarm') return `${side}UpperArm`;
  if (part === 'forearm' || part === 'lowerarm') return `${side}LowerArm`;
  if (part === 'hand') return `${side}Hand`;
  if (part === 'upleg' || part === 'upperleg') return `${side}UpperLeg`;
  if (part === 'leg' || part === 'lowerleg') return `${side}LowerLeg`;
  if (part === 'foot') return `${side}Foot`;
  if (part === 'toebase' || part === 'toes') return `${side}Toes`;
  return sourceFinger(name, side);
}

function makeVRMLoader({ animation = false } = {}) {
  const loader = new GLTFLoader();
  if (animation) loader.register((parser) => new VRMAnimationLoaderPlugin(parser));
  else loader.register((parser) => new VRMLoaderPlugin(parser));
  return loader;
}

export async function loadTargetModel(file) {
  const extension = file.name.split('.').pop().toLowerCase();
  if (extension === 'pmx' || extension === 'pmd') {
    const objectUrl = URL.createObjectURL(file);
    try {
      const model = await new MMDLoader().loadAsync(objectUrl);
      const bonesByName = new Map(model.mesh.skeleton.bones.map((bone) => [bone.name, bone]));
      const nodes = new Map();
      for (const [humanName, mmdName] of Object.entries(humanToMmd)) {
        const node = bonesByName.get(mmdName);
        if (node) nodes.set(humanName, node);
      }
      if (!nodes.has('hips')) throw new Error('The target MMD model is missing its standard Center bone.');
      model.mesh.updateMatrixWorld(true);
      return { kind: 'mmd', model, object: model.mesh, nodes };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }
  if (extension !== 'vrm') throw new Error('Choose a .vrm, .pmx, or .pmd target model.');
  const gltf = await makeVRMLoader().parseAsync(await file.arrayBuffer(), '');
  const vrm = gltf.userData.vrm;
  if (!vrm?.humanoid) throw new Error('This file does not contain a VRM humanoid rig.');
  vrm.scene.updateMatrixWorld(true);
  const nodes = new Map();
  for (const humanName of humanBones) {
    const node = vrm.humanoid.getNormalizedBoneNode(humanName);
    if (node) nodes.set(humanName, node);
  }
  if (!nodes.has('hips')) throw new Error('The target VRM is missing its required hips bone.');
  return { kind: 'vrm', vrm, object: vrm.scene, nodes };
}

async function loadMotion(file, target) {
  const extension = file.name.split('.').pop().toLowerCase();
  if (extension === 'vrma') {
    if (target.kind !== 'vrm') throw new Error('VRMA input needs a VRM target avatar. Choose a .vrm target for this motion.');
    const gltf = await makeVRMLoader({ animation: true }).parseAsync(await file.arrayBuffer(), '');
    const animation = gltf.userData.vrmAnimations?.[0];
    if (!animation) throw new Error('No VRM Animation was found in this file.');
    return { kind: 'vrma', clip: createVRMAnimationClip(animation, target.vrm), object: target.vrm.scene, skeleton: null };
  }
  if (extension === 'bvh') {
    const text = new TextDecoder().decode(await file.arrayBuffer());
    const parsed = new BVHLoader().parse(text);
    const object = new THREE.Group();
    object.add(parsed.skeleton.bones[0]);
    object.skeleton = parsed.skeleton;
    object.updateMatrixWorld(true);
    return { kind: 'skeletal', clip: parsed.clip, object, skeleton: parsed.skeleton };
  }
  if (extension === 'fbx') {
    const object = new FBXLoader().parse(await file.arrayBuffer(), '');
    const clip = THREE.AnimationClip.findByName(object.animations || [], 'mixamo.com')
      || [...(object.animations || [])].sort((a, b) => b.duration - a.duration)[0];
    if (!clip) throw new Error('This FBX has no animation clip.');
    let skinned;
    const bones = [];
    object.traverse((node) => {
      if (node.isBone) bones.push(node);
      if (!skinned && node.isSkinnedMesh) skinned = node;
    });
    object.updateMatrixWorld(true);
    if (skinned?.skeleton) {
      object.skeleton = skinned.skeleton;
    } else if (bones.length) {
      // Motion-only FBX files often contain an animated armature without a
      // skinned mesh. Retargeting needs the bone hierarchy, not skin weights.
      object.skeleton = new THREE.Skeleton(bones);
      object.skeleton.calculateInverses();
    } else {
      throw new Error('This FBX has no animated bone hierarchy.');
    }
    object.updateMatrixWorld(true);
    return { kind: 'skeletal', clip, object, skeleton: object.skeleton };
  }
  throw new Error('Choose a BVH, FBX, or VRMA motion file.');
}

export async function loadMotionSkeleton(file) {
  const extension = file.name.split('.').pop().toLowerCase();
  if (extension === 'vrma') {
    throw new Error('VRMA files contain humanoid animation but no standalone skeleton. Use a BVH or FBX file to create a PMX skeleton.');
  }
  if (extension !== 'bvh' && extension !== 'fbx') {
    throw new Error('Choose a BVH or FBX motion file to create a PMX skeleton.');
  }
  const motion = await loadMotion(file, { kind: 'skeleton-only' });
  motion.object.updateMatrixWorld(true);
  const sourceHumanBones = collectSourceHumanBones(motion.skeleton.bones);
  const roleByBone = new Map([...sourceHumanBones].map(([human, bone]) => [bone, human]));
  const bones = motion.skeleton.bones.map((bone, originalIndex) => {
    const position = new THREE.Vector3();
    bone.getWorldPosition(position);
    return {
      originalIndex,
      name: humanToMmd[roleByBone.get(bone)] || bone.name || `Bone ${originalIndex}`,
      parentIndex: motion.skeleton.bones.indexOf(bone.parent),
      position: position.toArray()
    };
  });
  const ordered = [];
  const visited = new Set();
  const appendTree = (bone) => {
    if (visited.has(bone.originalIndex)) return;
    visited.add(bone.originalIndex);
    ordered.push(bone);
    for (const child of bones) if (child.parentIndex === bone.originalIndex) appendTree(child);
  };
  for (const bone of bones) if (bone.parentIndex < 0) appendTree(bone);
  for (const bone of bones) appendTree(bone);
  const indexByOriginal = new Map(ordered.map((bone, index) => [bone.originalIndex, index]));
  return ordered.map((bone) => ({
    name: bone.name,
    parentIndex: indexByOriginal.get(bone.parentIndex) ?? -1,
    position: bone.position
  }));
}

function skeletonHeight(bones) {
  const ys = bones.map((bone) => { const p = new THREE.Vector3(); bone.getWorldPosition(p); return p.y; });
  return ys.length ? Math.max(...ys) - Math.min(...ys) : 0;
}

function collectRetargetBones(sourceSkeleton, target) {
  const sourceByHuman = collectSourceHumanBones(sourceSkeleton.bones);
  const names = {};
  const outputNames = new Map();
  for (const [human, targetBone] of target.nodes) {
    const sourceBone = sourceByHuman.get(human);
    if (!sourceBone) continue;
    names[targetBone.name] = sourceBone.name;
    outputNames.set(targetBone.name, target.kind === 'mmd' ? targetBone.name : humanToMmd[human]);
  }
  const hips = sourceByHuman.get('hips');
  return { names, outputNames, hips };
}

function tracksToVmdKeys(clip, outputNames) {
  const frames = new Map();
  const ensure = (name, frame) => {
    const id = `${name}\u0000${frame}`;
    if (!frames.has(id)) frames.set(id, { name, frame, position: [0, 0, 0], rotation: [0, 0, 0, 1] });
    return frames.get(id);
  };
  for (const track of clip.tracks) {
    const match = track.name.match(/\.bones\[([^\]]+)\]\.(position|quaternion)$/);
    if (!match) continue;
    const [, boneName, property] = match;
    const vmdName = outputNames.get(boneName);
    if (!vmdName) continue;
    const stride = property === 'position' ? 3 : 4;
    for (let i = 0; i < track.times.length; i++) {
      const frame = Math.round(track.times[i] * 30);
      const keyName = property === 'quaternion' && vmdName === 'センター' ? '下半身' : vmdName;
      const key = ensure(keyName, frame);
      const values = Array.from(track.values.slice(i * stride, i * stride + stride));
      if (property === 'position') key.position = values;
      else key.rotation = values;
    }
  }
  // SystemAnimatorOnline folds the root/hips rotation into MMD's upper-body
  // track after mapping the hips rotation to 下半身. Keep the lower-body key as
  // well, then compose it into 上半身 in the same quaternion order.
  const byFrame = new Map();
  for (const key of frames.values()) {
    if (key.name === '下半身' || key.name === '上半身') {
      let pair = byFrame.get(key.frame);
      if (!pair) byFrame.set(key.frame, pair = {});
      pair[key.name] = key;
    }
  }
  for (const pair of byFrame.values()) {
    if (!pair['下半身'] || !pair['上半身']) continue;
    const lower = new THREE.Quaternion().fromArray(pair['下半身'].rotation);
    const upper = new THREE.Quaternion().fromArray(pair['上半身'].rotation);
    pair['上半身'].rotation = lower.multiply(upper).normalize().toArray();
  }
  return [...frames.values()].sort((a, b) => a.frame - b.frame || a.name.localeCompare(b.name));
}

function sampleVRMA(clip, target, fps, scale) {
  const mixer = new THREE.AnimationMixer(target.vrm.scene);
  mixer.clipAction(clip).play();
  mixer.setTime(0);
  const refs = new Map([...target.nodes].map(([human, node]) => [human, { p: node.position.clone(), q: node.quaternion.clone() }]));
  const lastFrame = Math.ceil(clip.duration * fps);
  const keys = [];
  for (let frame = 0; frame <= lastFrame; frame++) {
    mixer.setTime(Math.min(frame / fps, clip.duration));
    for (const [human, node] of target.nodes) {
      const ref = refs.get(human);
      const position = node.position.clone().sub(ref.p);
      const rotation = ref.q.clone().invert().multiply(node.quaternion).normalize();
      const time = Math.min(frame / fps, clip.duration);
      const vmdFrame = Math.round(time * 30);
      if (human === 'hips') {
        keys.push({ name: 'センター', frame: vmdFrame, position: position.toArray(), rotation: [0, 0, 0, 1] });
        keys.push({ name: '下半身', frame: vmdFrame, position: [0, 0, 0], rotation: rotation.toArray() });
      } else {
        keys.push({ name: humanToMmd[human], frame: vmdFrame, position: [0, 0, 0], rotation: rotation.toArray() });
      }
    }
  }
  mixer.stopAllAction();
  const unique = new Map();
  for (const key of keys) {
    key.position = key.position.map((value) => value * scale);
    unique.set(`${key.name}\u0000${key.frame}`, key);
  }
  return [...unique.values()];
}

export async function convertToVmdKeys(file, target, { fps = 30, scale = 1, scaleToTarget = true } = {}) {
  const motion = await loadMotion(file, target);
  if (motion.kind === 'vrma') return sampleVRMA(motion.clip, target, fps, scale);

  const mapping = collectRetargetBones(motion.skeleton, target);
  if (!mapping.hips) throw new Error('Could not identify the motion’s hips/root bone.');
  if (!Object.keys(mapping.names).length) throw new Error('No matching humanoid bones were found.');

  motion.object.updateMatrixWorld(true);
  target.object.updateMatrixWorld(true);
  const sourceHeight = skeletonHeight(motion.skeleton.bones);
  const targetHeight = skeletonHeight([...target.nodes.values()]);
  const automaticScale = scaleToTarget && sourceHeight > 1e-5 && targetHeight > 1e-5 ? targetHeight / sourceHeight : 1;
  if (target.kind === 'vrm') {
    target.object.skeleton = new THREE.Skeleton([...target.nodes.values()]);
    target.object.skeleton.calculateInverses();
  }

  const retargeted = retargetClip(target.object, motion.object, motion.clip, {
    fps,
    names: mapping.names,
    hip: mapping.hips.name,
    useFirstFramePosition: true,
    preserveBoneMatrix: false,
    preserveBonePositions: true,
    scale: automaticScale * scale
  });
  const keys = tracksToVmdKeys(retargeted, mapping.outputNames);
  if (!keys.length) throw new Error('The selected motion has no keys for the target VRM bones.');
  return keys;
}

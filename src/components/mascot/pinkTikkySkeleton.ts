import * as THREE from 'three';

export type PinkTikkyBoneName =
  | 'Root'
  | 'Pelvis_Hip'
  | 'Spine_01'
  | 'Spine_02'
  | 'Spine_03_Chest'
  | 'Neck_Joint'
  | 'Head_Bone'
  | 'Ear_L'
  | 'Ear_R'
  | 'Bow_Control_L'
  | 'Jaw_Mouth_Control'
  | 'Eyelid_L'
  | 'Eyelid_R'
  | 'Eye_Look_Target'
  | 'Shoulder_L'
  | 'Elbow_L'
  | 'Wrist_L'
  | 'Fingers_L'
  | 'Shoulder_R'
  | 'Elbow_R'
  | 'Wrist_R'
  | 'Fingers_R'
  | 'Thigh_L'
  | 'Knee_L'
  | 'Ankle_Toe_L'
  | 'Thigh_R'
  | 'Knee_R'
  | 'Ankle_Toe_R'
  | 'Tail_01'
  | 'Tail_02'
  | 'Tail_03'
  | 'Tail_04'
  | 'Tail_05'
  | 'Tail_06'
  | 'Skirt_Front'
  | 'Skirt_Back'
  | 'Skirt_L'
  | 'Skirt_R';

export interface PinkTikkySkeletonRig {
  rootBone: THREE.Bone;
  skeleton: THREE.Skeleton;
  bonesMap: Record<PinkTikkyBoneName, THREE.Bone>;
  skeletonHelper: THREE.SkeletonHelper;
  toggleXRayHelper: (visible: boolean) => void;
  resetPose: () => void;
}

export function createPinkTikkySkeleton(): PinkTikkySkeletonRig {
  const bonesList: THREE.Bone[] = [];
  const bonesMap = {} as Record<PinkTikkyBoneName, THREE.Bone>;
  const initialTransforms = new Map<PinkTikkyBoneName, { pos: THREE.Vector3; rot: THREE.Euler }>();

  const createJoint = (
    name: PinkTikkyBoneName,
    position: [number, number, number],
    parentName?: PinkTikkyBoneName
  ): THREE.Bone => {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(position[0], position[1], position[2]);
    if (parentName && bonesMap[parentName]) {
      bonesMap[parentName].add(bone);
    }
    bonesList.push(bone);
    bonesMap[name] = bone;
    initialTransforms.set(name, { pos: bone.position.clone(), rot: bone.rotation.clone() });
    return bone;
  };

  // 1. แกนกลางลำตัว: สะโพก -> กระดูกสันหลัง 3 ข้อ -> ข้อต่อคอ -> ศีรษะ
  const rootBone = createJoint('Root', [0, 0, 0]);
  createJoint('Pelvis_Hip', [0, 0.088, 0], 'Root');
  createJoint('Spine_01', [0, 0.016, 0], 'Pelvis_Hip');
  createJoint('Spine_02', [0, 0.016, 0], 'Spine_01');
  createJoint('Spine_03_Chest', [0, 0.018, 0], 'Spine_02');
  createJoint('Neck_Joint', [0, 0.02, 0], 'Spine_03_Chest');
  createJoint('Head_Bone', [0, 0.018, 0], 'Neck_Joint');

  // 2. ศีรษะ ใบหู โบว์ ดวงตา เปลือกตา และกรามปาก (Jaw_Mouth_Control)
  createJoint('Ear_L', [0.046, 0.095, 0], 'Head_Bone');
  createJoint('Ear_R', [-0.046, 0.095, 0], 'Head_Bone');
  createJoint('Bow_Control_L', [0.01, -0.008, 0.024], 'Ear_L');
  createJoint('Jaw_Mouth_Control', [0, 0.024, 0.068], 'Head_Bone');
  createJoint('Eyelid_L', [0.026, 0.056, 0.066], 'Head_Bone');
  createJoint('Eyelid_R', [-0.026, 0.056, 0.066], 'Head_Bone');
  createJoint('Eye_Look_Target', [0, 0.052, 0.14], 'Head_Bone');

  // 3. แขนซ้าย-ขวา เชื่อมกับกระดูกหน้าอก (Spine_03_Chest)
  createJoint('Shoulder_L', [0.038, 0.012, 0], 'Spine_03_Chest');
  createJoint('Elbow_L', [0.022, -0.018, 0], 'Shoulder_L');
  createJoint('Wrist_L', [0.018, -0.018, 0], 'Elbow_L');
  createJoint('Fingers_L', [0.008, -0.008, 0], 'Wrist_L');

  createJoint('Shoulder_R', [-0.038, 0.012, 0], 'Spine_03_Chest');
  createJoint('Elbow_R', [-0.022, -0.018, 0], 'Shoulder_R');
  createJoint('Wrist_R', [-0.018, -0.018, 0], 'Elbow_R');
  createJoint('Fingers_R', [-0.008, -0.008, 0], 'Wrist_R');

  // 4. ขาซ้าย-ขวา เชื่อมกับกระดูกเชิงกราน (Pelvis_Hip) อิสระไม่มีแท่นยึด
  createJoint('Thigh_L', [0.022, -0.012, 0], 'Pelvis_Hip');
  createJoint('Knee_L', [0, -0.026, 0], 'Thigh_L');
  createJoint('Ankle_Toe_L', [0, -0.024, 0.006], 'Knee_L');

  createJoint('Thigh_R', [-0.022, -0.012, 0], 'Pelvis_Hip');
  createJoint('Knee_R', [0, -0.026, 0], 'Thigh_R');
  createJoint('Ankle_Toe_R', [0, -0.024, 0.006], 'Knee_R');

  // 5. หาง 6 ข้อต่อ (Tail_01 .. Tail_06) เชื่อมด้านหลังเชิงกราน
  createJoint('Tail_01', [0, -0.004, -0.034], 'Pelvis_Hip');
  createJoint('Tail_02', [0, 0.003, -0.016], 'Tail_01');
  createJoint('Tail_03', [0, 0.006, -0.016], 'Tail_02');
  createJoint('Tail_04', [0, 0.009, -0.015], 'Tail_03');
  createJoint('Tail_05', [0, 0.011, -0.014], 'Tail_04');
  createJoint('Tail_06', [0, 0.012, -0.012], 'Tail_05');

  // 6. กระโปรง 4 ทิศทาง
  createJoint('Skirt_Front', [0, -0.008, 0.038], 'Pelvis_Hip');
  createJoint('Skirt_Back', [0, -0.008, -0.038], 'Pelvis_Hip');
  createJoint('Skirt_L', [0.038, -0.008, 0], 'Pelvis_Hip');
  createJoint('Skirt_R', [-0.038, -0.008, 0], 'Pelvis_Hip');

  rootBone.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bonesList);
  const skeletonHelper = new THREE.SkeletonHelper(rootBone);
  skeletonHelper.visible = false;

  if (skeletonHelper.material instanceof THREE.LineBasicMaterial) {
    skeletonHelper.material.color.setHex(0x00e5ff);
    skeletonHelper.material.depthTest = false;
    skeletonHelper.material.transparent = true;
    skeletonHelper.material.opacity = 0.85;
  }

  const toggleXRayHelper = (visible: boolean) => {
    skeletonHelper.visible = visible;
  };

  const resetPose = () => {
    (Object.keys(bonesMap) as PinkTikkyBoneName[]).forEach((name) => {
      const bone = bonesMap[name];
      const init = initialTransforms.get(name);
      if (bone && init) {
        bone.position.copy(init.pos);
        bone.rotation.copy(init.rot);
      }
    });
    rootBone.updateMatrixWorld(true);
  };

  return { rootBone, skeleton, bonesMap, skeletonHelper, toggleXRayHelper, resetPose };
}
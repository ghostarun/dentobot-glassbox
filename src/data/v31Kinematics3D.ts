import * as THREE from 'three';
import { CORE_MATH, type JointVector5 } from './dentobotData';

export interface FKFrameResult {
  linkName: string;
  matrix: THREE.Matrix4;
  positionMm: [number, number, number];
}

export interface V31FKResult {
  frames: Record<string, THREE.Matrix4>;
  orderedChain: FKFrameResult[];
  tcpMm: [number, number, number];
  burrOriginMm: [number, number, number];
  burrAxisUnit: [number, number, number];
  spindleOriginMm: [number, number, number];
}

export interface V31FKScratch {
  frames: Record<string, THREE.Matrix4>;
  tcpMm: [number, number, number];
  burrOriginMm: [number, number, number];
  burrAxisUnit: [number, number, number];
  spindleOriginMm: [number, number, number];
}

function makeOriginMatrix(xyzM: readonly number[], rpyRad: readonly number[]): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  // URDF rpy = extrinsic X-Y-Z = intrinsic Z-Y-X: Rz(yaw) * Ry(pitch) * Rx(roll)
  const euler = new THREE.Euler(rpyRad[0], rpyRad[1], rpyRad[2], 'ZYX');
  m.makeRotationFromEuler(euler);
  m.setPosition(xyzM[0], xyzM[1], xyzM[2]);
  return m;
}

interface PrecomputedChainStep {
  label: string;
  type: string;
  parent: string;
  child: string;
  jointIdx: number; // 0..4 for J1..J5, -1 for fixed
  originMat: THREE.Matrix4;
  axisVec: THREE.Vector3 | null;
}

const JOINT_LABEL_TO_INDEX: Record<string, number> = {
  J1: 0,
  J2: 1,
  J3: 2,
  J4: 3,
  J5: 4
};

// Pre-allocated static URDF chain transforms & normalized joint axes (zero per-frame allocations)
const PRECOMPUTED_CHAIN: readonly PrecomputedChainStep[] = CORE_MATH.kinematics.v31_serial_chain.map(
  (entry) => ({
    label: entry.label,
    type: entry.type,
    parent: entry.parent,
    child: entry.child,
    jointIdx: JOINT_LABEL_TO_INDEX[entry.label] ?? -1,
    originMat: makeOriginMatrix(entry.origin_xyz_m, entry.origin_rpy_rad),
    axisVec: entry.axis_xyz
      ? new THREE.Vector3(entry.axis_xyz[0], entry.axis_xyz[1], entry.axis_xyz[2]).normalize()
      : null
  })
);

const SCRATCH_MOTION_MAT = new THREE.Matrix4();
const SCRATCH_POS = new THREE.Vector3();
const SCRATCH_Z_AXIS = new THREE.Vector3();
const IDENTITY_MAT = new THREE.Matrix4().identity();

export function createV31FKScratch(): V31FKScratch {
  const frames: Record<string, THREE.Matrix4> = {
    base_link: new THREE.Matrix4().identity()
  };
  for (const step of PRECOMPUTED_CHAIN) {
    frames[step.child] = new THREE.Matrix4().identity();
  }
  return {
    frames,
    tcpMm: [0, 0, 0],
    burrOriginMm: [0, 0, 0],
    burrAxisUnit: [0, 0, 1],
    spindleOriginMm: [0, 0, 0]
  };
}

/**
 * Zero-allocation in-place URDF v3.1 Forward Kinematics for 60-144 Hz WebGL animation loops.
 */
export function computeV31ForwardKinematicsInto(
  jointsSi: JointVector5,
  out: V31FKScratch
): V31FKScratch {
  out.frames.base_link.identity();

  for (let i = 0; i < PRECOMPUTED_CHAIN.length; i++) {
    const step = PRECOMPUTED_CHAIN[i];
    const parentMat = out.frames[step.parent] ?? IDENTITY_MAT;
    const childMat = out.frames[step.child];
    childMat.multiplyMatrices(parentMat, step.originMat);

    if (step.jointIdx >= 0 && step.axisVec) {
      const q = jointsSi[step.jointIdx] ?? 0;
      if (step.type === 'revolute') {
        SCRATCH_MOTION_MAT.makeRotationAxis(step.axisVec, q);
        childMat.multiply(SCRATCH_MOTION_MAT);
      } else if (step.type === 'prismatic') {
        SCRATCH_MOTION_MAT.makeTranslation(
          step.axisVec.x * q,
          step.axisVec.y * q,
          step.axisVec.z * q
        );
        childMat.multiply(SCRATCH_MOTION_MAT);
      }
    }
  }

  const tcpMat = out.frames.dentobot_drill_tcp;
  SCRATCH_POS.setFromMatrixPosition(tcpMat);
  out.tcpMm[0] = SCRATCH_POS.x * 1000;
  out.tcpMm[1] = SCRATCH_POS.y * 1000;
  out.tcpMm[2] = SCRATCH_POS.z * 1000;

  SCRATCH_POS.setFromMatrixPosition(out.frames.burr);
  out.burrOriginMm[0] = SCRATCH_POS.x * 1000;
  out.burrOriginMm[1] = SCRATCH_POS.y * 1000;
  out.burrOriginMm[2] = SCRATCH_POS.z * 1000;

  SCRATCH_POS.setFromMatrixPosition(out.frames['pneumatic_spindle-Copy']);
  out.spindleOriginMm[0] = SCRATCH_POS.x * 1000;
  out.spindleOriginMm[1] = SCRATCH_POS.y * 1000;
  out.spindleOriginMm[2] = SCRATCH_POS.z * 1000;

  SCRATCH_Z_AXIS.set(0, 0, 1).transformDirection(tcpMat).normalize();
  out.burrAxisUnit[0] = SCRATCH_Z_AXIS.x;
  out.burrAxisUnit[1] = SCRATCH_Z_AXIS.y;
  out.burrAxisUnit[2] = SCRATCH_Z_AXIS.z;

  return out;
}

/**
 * Exact URDF Forward Kinematics for DentoBot v3.1 (dentobot-v3-actuators-assumed-20261124).
 * Computes transforms in meters in base_link frame, plus millimeter summaries for UI & 3D stage.
 * Isolated in its own module so core app data has zero Three.js bundle coupling.
 */
export function computeV31ForwardKinematics(jointsSi: JointVector5): V31FKResult {
  const scratch = createV31FKScratch();
  computeV31ForwardKinematicsInto(jointsSi, scratch);

  const orderedChain: FKFrameResult[] = [
    {
      linkName: 'base_link',
      matrix: scratch.frames.base_link.clone(),
      positionMm: [0, 0, 0]
    }
  ];

  for (let i = 0; i < PRECOMPUTED_CHAIN.length; i++) {
    const childName = PRECOMPUTED_CHAIN[i].child;
    const mat = scratch.frames[childName];
    const pos = new THREE.Vector3().setFromMatrixPosition(mat);
    orderedChain.push({
      linkName: childName,
      matrix: mat.clone(),
      positionMm: [pos.x * 1000, pos.y * 1000, pos.z * 1000]
    });
  }

  return {
    frames: scratch.frames,
    orderedChain,
    tcpMm: [...scratch.tcpMm] as [number, number, number],
    burrOriginMm: [...scratch.burrOriginMm] as [number, number, number],
    burrAxisUnit: [...scratch.burrAxisUnit] as [number, number, number],
    spindleOriginMm: [...scratch.spindleOriginMm] as [number, number, number]
  };
}

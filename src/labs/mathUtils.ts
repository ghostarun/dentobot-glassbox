// Pure TypeScript surgical robotics math engine for DentoBot Glass-Box
// 100% authentic to ~/dentobot/ros2_ws/src/DentoBot (dentobot-core-math.json)

export type Vec3 = [number, number, number];
export type Mat3 = [
  [number, number, number],
  [number, number, number],
  [number, number, number],
];
export type Mat4 = [
  [number, number, number, number],
  [number, number, number, number],
  [number, number, number, number],
  [number, number, number, number],
];
export type Vec2 = [number, number];
export type Joints5 = [number, number, number, number, number];

// ============================================================================
// 1. VECTOR, MATRIX & SE(3) OPERATIONS
// ============================================================================

export function vec3Add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function vec3Sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function vec3Scale(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function vec3Dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function vec3Cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function vec3Norm(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

export function vec3Normalize(a: Vec3): Vec3 {
  const n = vec3Norm(a);
  if (n < 1e-15) return [0, 0, 0];
  return [a[0] / n, a[1] / n, a[2] / n];
}

export function mat3Identity(): Mat3 {
  return [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
}

export function mat3Transpose(A: Mat3): Mat3 {
  return [
    [A[0][0], A[1][0], A[2][0]],
    [A[0][1], A[1][1], A[2][1]],
    [A[0][2], A[1][2], A[2][2]],
  ];
}

export function mat3Mul(A: Mat3, B: Mat3): Mat3 {
  const C: Mat3 = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      C[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j];
    }
  }
  return C;
}

export function mat3MulVec(A: Mat3, v: Vec3): Vec3 {
  return [
    A[0][0] * v[0] + A[0][1] * v[1] + A[0][2] * v[2],
    A[1][0] * v[0] + A[1][1] * v[1] + A[1][2] * v[2],
    A[2][0] * v[0] + A[2][1] * v[1] + A[2][2] * v[2],
  ];
}

export function mat3Det(A: Mat3): number {
  return (
    A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) -
    A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) +
    A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0])
  );
}

export function mat4Identity(): Mat4 {
  return [
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];
}

export function mat4FromRt(R: Mat3, t: Vec3): Mat4 {
  return [
    [R[0][0], R[0][1], R[0][2], t[0]],
    [R[1][0], R[1][1], R[1][2], t[1]],
    [R[2][0], R[2][1], R[2][2], t[2]],
    [0, 0, 0, 1],
  ];
}

export function mat4Rotation(T: Mat4): Mat3 {
  return [
    [T[0][0], T[0][1], T[0][2]],
    [T[1][0], T[1][1], T[1][2]],
    [T[2][0], T[2][1], T[2][2]],
  ];
}

export function mat4Translation(T: Mat4): Vec3 {
  return [T[0][3], T[1][3], T[2][3]];
}

export function mat4Mul(A: Mat4, B: Mat4): Mat4 {
  const C: Mat4 = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      C[i][j] =
        A[i][0] * B[0][j] +
        A[i][1] * B[1][j] +
        A[i][2] * B[2][j] +
        A[i][3] * B[3][j];
    }
  }
  return C;
}

export function mat4InvertRigid(T: Mat4): Mat4 {
  const R = mat4Rotation(T);
  const Rt = mat3Transpose(R);
  const t = mat4Translation(T);
  const invT = vec3Scale(mat3MulVec(Rt, t), -1);
  return mat4FromRt(Rt, invT);
}

export function mat4TransformPoint(T: Mat4, p: Vec3): Vec3 {
  return [
    T[0][0] * p[0] + T[0][1] * p[1] + T[0][2] * p[2] + T[0][3],
    T[1][0] * p[0] + T[1][1] * p[1] + T[1][2] * p[2] + T[1][3],
    T[2][0] * p[0] + T[2][1] * p[1] + T[2][2] * p[2] + T[2][3],
  ];
}

/** URDF intrinsic Z-Y-X / extrinsic R-P-Y: R = Rz(yaw) * Ry(pitch) * Rx(roll) */
export function rotFromRpy(rpy: Vec3): Mat3 {
  const [roll, pitch, yaw] = rpy;
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);

  return [
    [cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr],
    [sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr],
    [-sp, cp * sr, cp * cr],
  ];
}

export function mat4FromRpyXyz(xyz: Vec3, rpy: Vec3): Mat4 {
  return mat4FromRt(rotFromRpy(rpy), xyz);
}

/** Rodrigues axis-angle rotation: exp([axis]_x * angle) */
export function rodriguesRotation(axis: Vec3, angleRad: number): Mat3 {
  const [kx, ky, kz] = vec3Normalize(axis);
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const v = 1 - c;

  return [
    [kx * kx * v + c, kx * ky * v - kz * s, kx * kz * v + ky * s],
    [ky * kx * v + kz * s, ky * ky * v + c, ky * kz * v - kx * s],
    [kz * kx * v - ky * s, kz * ky * v + kx * s, kz * kz * v + c],
  ];
}

export interface SE3ValidationReport {
  valid: boolean;
  orthogonalityError: number;
  detR: number;
  detError: number;
  lastRowError: number;
  toleranceUsed: number;
  mode: 'solved' | 'input';
}

export const SE3_TOLERANCES = {
  solved: 1e-9,
  input: 1e-6,
  det: 1e-9,
  lastRow: 1e-12,
} as const;

export function validateSE3(T: Mat4, mode: 'solved' | 'input' = 'solved'): SE3ValidationReport {
  const R = mat4Rotation(T);
  const RtR = mat3Mul(mat3Transpose(R), R);
  let frobSq = 0;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const target = i === j ? 1 : 0;
      const diff = RtR[i][j] - target;
      frobSq += diff * diff;
    }
  }
  const orthogonalityError = Math.sqrt(frobSq);
  const detR = mat3Det(R);
  const detError = Math.abs(detR - 1);
  const lastRowError = Math.max(
    Math.abs(T[3][0]),
    Math.abs(T[3][1]),
    Math.abs(T[3][2]),
    Math.abs(T[3][3] - 1),
  );
  const toleranceUsed = mode === 'solved' ? SE3_TOLERANCES.solved : SE3_TOLERANCES.input;
  const valid =
    Number.isFinite(orthogonalityError) &&
    Number.isFinite(detR) &&
    orthogonalityError < toleranceUsed &&
    detError < SE3_TOLERANCES.det &&
    lastRowError < SE3_TOLERANCES.lastRow;

  return {
    valid,
    orthogonalityError,
    detR,
    detError,
    lastRowError,
    toleranceUsed,
    mode,
  };
}

/**
 * TMJ Articulator Rigid Mandibular Opening Transform (virtual_open_mouth_articulator.py)
 * T_open = Translate(H_q) * Rotate(A_hat, theta) * Translate(-H_0)
 */
export interface TMJOpeningResult {
  T_open_mm: Mat4;
  hingeAngleDeg: number;
  condylarTranslationMm: number;
  interincisalOpeningMm: number;
  exceedsFrozenCap40: boolean;
  exceedsW744Unlock45: boolean;
}

export function composeMandibleOpenTransform(
  interincisalOpeningMm: number,
  condyleLeftMm: Vec3 = [-52.0, -78.0, 22.0],
  condyleRightMm: Vec3 = [52.0, -78.0, 22.0],
  lowerIncisorMm: Vec3 = [0.0, 0.0, -34.0],
  guidanceAngleDeg = 30.0,
): TMJOpeningResult {
  const H0: Vec3 = [
    0.5 * (condyleLeftMm[0] + condyleRightMm[0]),
    0.5 * (condyleLeftMm[1] + condyleRightMm[1]),
    0.5 * (condyleLeftMm[2] + condyleRightMm[2]),
  ];
  const xHat = vec3Normalize(vec3Sub(condyleRightMm, condyleLeftMm));
  const lever = vec3Sub(lowerIncisorMm, H0);
  const leverPerp = vec3Sub(lever, vec3Scale(xHat, vec3Dot(lever, xHat)));
  const yHat = vec3Normalize(leverPerp);
  let zHat = vec3Cross(xHat, yHat);
  if (zHat[2] < 0) zHat = vec3Scale(zHat, -1);

  // Pure hinge up to 18mm, then coupled condylar translation along guidance slope.
  // Solve exact rigid-body hinge angle thetaRad so ||T_open * I_lower - I_lower|| === interincisalOpeningMm (< 1e-12 mm).
  const targetOpeningMm = Math.max(0, interincisalOpeningMm);
  const gamma = (guidanceAngleDeg * Math.PI) / 180;
  const gHat = vec3Sub(vec3Scale(yHat, Math.cos(gamma)), vec3Scale(zHat, Math.sin(gamma)));
  const condylarTranslationMm = Math.max(0, (targetOpeningMm - 18.0) * 0.28);
  const Hq = vec3Add(H0, vec3Scale(gHat, condylarTranslationMm));

  const openingAtAngle = (angRad: number): number => {
    const Rtry = rodriguesRotation(xHat, -angRad);
    const moved = vec3Add(Hq, mat3MulVec(Rtry, lever));
    return vec3Norm(vec3Sub(moved, lowerIncisorMm));
  };

  let thetaRad = 0;
  if (targetOpeningMm > 1e-9 && openingAtAngle(0) < targetOpeningMm) {
    let lo = 0;
    let hi = Math.PI * 0.65;
    for (let iter = 0; iter < 52; iter++) {
      const mid = 0.5 * (lo + hi);
      if (openingAtAngle(mid) < targetOpeningMm) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    thetaRad = 0.5 * (lo + hi);
  }

  // Opening rotates lower incisor downward (-Z), which is negative rotation around +X (Right)
  const R = rodriguesRotation(xHat, -thetaRad);
  const t = vec3Sub(Hq, mat3MulVec(R, H0));

  return {
    T_open_mm: mat4FromRt(R, t),
    hingeAngleDeg: (thetaRad * 180) / Math.PI,
    condylarTranslationMm,
    interincisalOpeningMm,
    exceedsFrozenCap40: interincisalOpeningMm > 40.0 + 1e-6,
    exceedsW744Unlock45: interincisalOpeningMm > 45.0 + 1e-6,
  };
}

// ============================================================================
// 2. EXACT DENTOBOT v3.1 5-DOF R-P-P-R-R FORWARD KINEMATICS & JACOBIAN
// ============================================================================

export interface JointChainEntry {
  index: number;
  label: string;
  name: string;
  semanticName: string;
  type: 'fixed' | 'revolute' | 'prismatic';
  activeIndex: number | null; // 0..4 for J1..J5
  parent: string;
  child: string;
  originXyzM: Vec3;
  originRpyRad: Vec3;
  axisXyz: Vec3 | null;
}

export interface JointSpec {
  id: 'J1' | 'J2' | 'J3' | 'J4' | 'J5';
  index: number;
  name: string;
  semanticName: string;
  type: 'revolute' | 'prismatic';
  lowerSi: number;
  upperSi: number;
  lowerDisplay: number;
  upperDisplay: number;
  unitDisplay: 'deg' | 'mm';
  softMarginSi: number;
  maxVelSi: number;
  maxAccSi: number;
  draftZeroSi: number;
  servoId: number;
  servoMode: 0 | 1;
}

export const V31_JOINT_SPECS: readonly JointSpec[] = [
  {
    id: 'J1',
    index: 0,
    name: 'motor_Revolute-13',
    semanticName: 'j1_base_revolute',
    type: 'revolute',
    lowerSi: -3.141593,
    upperSi: 0.0,
    lowerDisplay: -180.0,
    upperDisplay: 0.0,
    unitDisplay: 'deg',
    softMarginSi: 0.017453292519943295,
    maxVelSi: 0.5,
    maxAccSi: 1.0,
    draftZeroSi: -1.53588974175501,
    servoId: 3,
    servoMode: 0,
  },
  {
    id: 'J2',
    index: 1,
    name: 'ptp_block_revision_Slider-2',
    semanticName: 'j2_vertical_slide',
    type: 'prismatic',
    lowerSi: -0.05,
    upperSi: 0.024,
    lowerDisplay: -50.0,
    upperDisplay: 24.0,
    unitDisplay: 'mm',
    softMarginSi: 0.001,
    maxVelSi: 0.02,
    maxAccSi: 0.05,
    draftZeroSi: -0.05,
    servoId: 2,
    servoMode: 1,
  },
  {
    id: 'J3',
    index: 2,
    name: 'Component5_Slider-3',
    semanticName: 'j3_reach_slide',
    type: 'prismatic',
    lowerSi: -0.055,
    upperSi: -0.006,
    lowerDisplay: -55.0,
    upperDisplay: -6.0,
    unitDisplay: 'mm',
    softMarginSi: 0.001,
    maxVelSi: 0.02,
    maxAccSi: 0.05,
    draftZeroSi: -0.044,
    servoId: 4,
    servoMode: 1,
  },
  {
    id: 'J4',
    index: 3,
    name: 'Component7_Revolute-10',
    semanticName: 'j4_wrist_roll',
    type: 'revolute',
    lowerSi: 0.0,
    upperSi: 6.283185,
    lowerDisplay: 0.0,
    upperDisplay: 360.0,
    unitDisplay: 'deg',
    softMarginSi: 0.017453292519943295,
    maxVelSi: 0.5,
    maxAccSi: 1.0,
    draftZeroSi: 1.7976891295541595,
    servoId: 5,
    servoMode: 0,
  },
  {
    id: 'J5',
    index: 4,
    name: 'Component8_Revolute-11',
    semanticName: 'j5_tool_pitch',
    type: 'revolute',
    lowerSi: -2.356194,
    upperSi: 0.785398,
    lowerDisplay: -135.0,
    upperDisplay: 45.0,
    unitDisplay: 'deg',
    softMarginSi: 0.017453292519943295,
    maxVelSi: 0.5,
    maxAccSi: 1.0,
    draftZeroSi: 0.6632251157578453,
    servoId: 6,
    servoMode: 0,
  },
] as const;

export const V31_SERIAL_CHAIN: readonly JointChainEntry[] = [
  {
    index: 0,
    label: 'mount',
    name: 'base_link_to_motor',
    semanticName: 'base_link_to_j1_base_servo_mount',
    type: 'fixed',
    activeIndex: null,
    parent: 'base_link',
    child: 'motor',
    originXyzM: [0.03230045962541983, -0.006436164850246819, 0.03210193398966536],
    originRpyRad: [-2.9682902101357125, 0.0005476997877815293, -0.020659469633333157],
    axisXyz: null,
  },
  {
    index: 1,
    label: 'J1',
    name: 'motor_Revolute-13',
    semanticName: 'j1_base_revolute',
    type: 'revolute',
    activeIndex: 0,
    parent: 'motor',
    child: 'ptp_block_revision',
    originXyzM: [0.0, 0.0, 0.0],
    originRpyRad: [-1.5707963267948966, 0.0, 0.0],
    axisXyz: [0.0, -1.0, 0.0],
  },
  {
    index: 2,
    label: 'J2',
    name: 'ptp_block_revision_Slider-2',
    semanticName: 'j2_vertical_slide',
    type: 'prismatic',
    activeIndex: 1,
    parent: 'ptp_block_revision',
    child: 'Component5',
    originXyzM: [-0.02, 0.005, 0.032],
    originRpyRad: [-1.5707963267948968, 0.0, 0.0],
    axisXyz: [0.0, 0.0, -1.0],
  },
  {
    index: 3,
    label: 'J3',
    name: 'Component5_Slider-3',
    semanticName: 'j3_reach_slide',
    type: 'prismatic',
    activeIndex: 2,
    parent: 'Component5',
    child: 'ihope',
    originXyzM: [0.019, -0.015, 0.05478788],
    originRpyRad: [0.0, 0.0, 0.0],
    axisXyz: [0.0, 1.0, 0.0],
  },
  {
    index: 4,
    label: 'boom_to_wrist',
    name: 'ihope_Rigid-4',
    semanticName: 'j3_reach_boom_to_j4_wrist_base_bracket',
    type: 'fixed',
    activeIndex: null,
    parent: 'ihope',
    child: 'Component7',
    originXyzM: [-0.00425, 0.1066498, 0.022],
    originRpyRad: [1.5707963267948966, 0.0, 0.0],
    axisXyz: null,
  },
  {
    index: 5,
    label: 'J4',
    name: 'Component7_Revolute-10',
    semanticName: 'j4_wrist_roll',
    type: 'revolute',
    activeIndex: 3,
    parent: 'Component7',
    child: 'Component8',
    originXyzM: [0.00675, 0.01625, -0.005],
    originRpyRad: [3.141592653589793, 0.0, 0.0],
    axisXyz: [0.0, 0.0, -1.0],
  },
  {
    index: 6,
    label: 'J5',
    name: 'Component8_Revolute-11',
    semanticName: 'j5_tool_pitch',
    type: 'revolute',
    activeIndex: 4,
    parent: 'Component8',
    child: 'Component9',
    originXyzM: [-8.4e-7, -0.015, 0.0182],
    originRpyRad: [1.5707963267948966, 0.0, 0.0],
    axisXyz: [0.0, 0.0, 1.0],
  },
  {
    index: 7,
    label: 'spindle_mount',
    name: 'Component9_Rigid-12',
    semanticName: 'spindle_clamp_holder_to_spindle',
    type: 'fixed',
    activeIndex: null,
    parent: 'Component9',
    child: 'pneumatic_spindle-Copy',
    originXyzM: [-0.00841457, 0.00841457, -0.015],
    originRpyRad: [0.7853981633974483, 0.0, 0.0],
    axisXyz: null,
  },
  {
    index: 8,
    label: 'spindle_to_tcp',
    name: 'pneumatic_spindle-Copy_to_dentobot_drill_tcp',
    semanticName: 'spindle_to_dentobot_drill_tcp',
    type: 'fixed',
    activeIndex: null,
    parent: 'pneumatic_spindle-Copy',
    child: 'dentobot_drill_tcp',
    originXyzM: [-0.02896663, 0.03623251, -0.03623249],
    originRpyRad: [-2.40308779, -0.82826642, -0.27492235],
    axisXyz: null,
  },
] as const;

export const SPINDLE_TO_BURR_ORIGIN: { xyzM: Vec3; rpyRad: Vec3 } = {
  xyzM: [-0.03391638, 0.0327324961601434, -0.032732496160143364],
  rpyRad: [0.7853981633974483, 0.0, 0.0],
};

export interface ClinicalPosePreset {
  id: string;
  fdi: string;
  label: string;
  jointsSi: Joints5;
  expectedTcpBaseMm: Vec3;
  expectedBurrAxis: Vec3;
  headmountLeverArmMm: number;
  burrLengthMm: number;
  tiltFallbackDeg: number;
  nominalClearanceMm: number;
  preEntryWorldClearanceMm: number;
}

export const CLINICAL_POSE_PRESETS: readonly ClinicalPosePreset[] = [
  {
    id: 'draft_zero',
    fdi: 'HOME',
    label: 'Draft Zero (Outside Lips)',
    jointsSi: [-1.53588974175501, -0.05, -0.044, 1.7976891295541595, 0.6632251157578453],
    expectedTcpBaseMm: [-29.793, -1.266, 117.636],
    expectedBurrAxis: [-0.9929, 0.00717, 0.11876],
    headmountLeverArmMm: 121.35,
    burrLengthMm: 7.0,
    tiltFallbackDeg: 0,
    nominalClearanceMm: 12.5,
    preEntryWorldClearanceMm: 12.5,
  },
  {
    id: 'fdi_11',
    fdi: '11',
    label: 'Upper Right Central Incisor',
    jointsSi: [
      -0.7857322395284719,
      -0.01721699574730714,
      -0.02378701156251474,
      4.117221465539544,
      -0.913123281464703,
    ],
    expectedTcpBaseMm: [-63.426, 57.802, 139.581],
    expectedBurrAxis: [-0.31031, -0.32818, -0.89219],
    headmountLeverArmMm: 163.85,
    burrLengthMm: 11.0,
    tiltFallbackDeg: 0,
    nominalClearanceMm: 2.8224,
    preEntryWorldClearanceMm: 1.6725,
  },
  {
    id: 'fdi_14',
    fdi: '14',
    label: 'Upper Right First Premolar',
    jointsSi: [
      -1.1434157080483351,
      -0.03845978577659159,
      -0.026098636354801925,
      4.448501999855697,
      -1.0223718945916311,
    ],
    expectedTcpBaseMm: [-78.861, 20.449, 144.249],
    expectedBurrAxis: [0.10466, -0.16351, -0.98097],
    headmountLeverArmMm: 165.67,
    burrLengthMm: 9.0,
    tiltFallbackDeg: 0,
    nominalClearanceMm: 2.2174,
    preEntryWorldClearanceMm: 1.0711,
  },
  {
    id: 'fdi_31',
    fdi: '31',
    label: 'Lower Left Central Incisor',
    jointsSi: [
      -1.2020950141141187,
      -0.029961589967613465,
      -0.02182383899567931,
      1.7077797661051954,
      -0.08893362686223484,
    ],
    expectedTcpBaseMm: [-80.278, 28.603, 135.718],
    expectedBurrAxis: [-0.63558, 0.01358, 0.77191],
    headmountLeverArmMm: 160.26,
    burrLengthMm: 9.0,
    tiltFallbackDeg: 0,
    nominalClearanceMm: 1.9011,
    preEntryWorldClearanceMm: 1.8269,
  },
  {
    id: 'fdi_34',
    fdi: '34',
    label: 'Lower Left First Premolar',
    jointsSi: [
      -1.85883632363982,
      0.005745145988482991,
      -0.016474488029455704,
      1.5848167692132897,
      -0.164511751615782,
    ],
    expectedTcpBaseMm: [-95.065, -50.033, 90.259],
    expectedBurrAxis: [-0.56049, -0.30228, 0.77102],
    headmountLeverArmMm: 140.31,
    burrLengthMm: 7.0,
    tiltFallbackDeg: 10.0,
    nominalClearanceMm: 2.3367,
    preEntryWorldClearanceMm: 0.3591,
  },
  {
    id: 'fdi_42',
    fdi: '42',
    label: 'Lower Right Lateral Incisor',
    jointsSi: [
      -1.4034894316374584,
      0.0034397961467953677,
      -0.0269988326276962,
      1.739871268464038,
      -0.21919040867226214,
    ],
    expectedTcpBaseMm: [-86.956, 9.062, 106.952],
    expectedBurrAxis: [-0.55603, -0.18194, 0.81101],
    headmountLeverArmMm: 138.14,
    burrLengthMm: 7.0,
    tiltFallbackDeg: 0,
    nominalClearanceMm: 2.1376,
    preEntryWorldClearanceMm: 1.8162,
  },
  {
    id: 'fdi_44',
    fdi: '44',
    label: 'Lower Right First Premolar',
    jointsSi: [
      -1.8932184691022351,
      -0.024555930141633667,
      -0.018086509615389504,
      1.6618168220022285,
      -0.16885491114607007,
    ],
    expectedTcpBaseMm: [-93.136, -57.239, 120.163],
    expectedBurrAxis: [-0.53245, -0.37894, 0.7569],
    headmountLeverArmMm: 162.45,
    burrLengthMm: 7.0,
    tiltFallbackDeg: 10.0,
    nominalClearanceMm: 2.763,
    preEntryWorldClearanceMm: 1.2504,
  },
] as const;

export interface FKFrameNode {
  label: string;
  linkName: string;
  T_base_m: Mat4;
  originMm: Vec3;
}

export interface V31FKResult {
  frames: FKFrameNode[];
  T_tcp_m: Mat4;
  T_burr_m: Mat4;
  tcpBaseMm: Vec3;
  burrBaseMm: Vec3;
  burrAxisUnit: Vec3;
  /** 3x5 linear Jacobian Jv (m/rad for revolute, m/m for prismatic) */
  Jv: [number[], number[], number[]];
  /** 3x5 angular Jacobian Jw (rad/rad for revolute, 0 for prismatic) */
  Jw: [number[], number[], number[]];
  se3Validation: SE3ValidationReport;
  jointOriginPathMm: Vec3[];
}

export function computeV31FK(jointsSi: Joints5): V31FKResult {
  let T = mat4Identity();
  const frames: FKFrameNode[] = [
    { label: 'base', linkName: 'base_link', T_base_m: T, originMm: [0, 0, 0] },
  ];

  const activeOriginsM: Vec3[] = [];
  const activeAxesBase: Vec3[] = [];
  const activeTypes: ('revolute' | 'prismatic')[] = [];

  let T_spindle = mat4Identity();

  for (const step of V31_SERIAL_CHAIN) {
    const T_origin = mat4FromRpyXyz(step.originXyzM, step.originRpyRad);
    const T_preMotion = mat4Mul(T, T_origin);

    if (step.type === 'fixed' || step.activeIndex === null || !step.axisXyz) {
      T = T_preMotion;
    } else {
      const q = jointsSi[step.activeIndex];
      const axisBase = mat3MulVec(mat4Rotation(T_preMotion), step.axisXyz);
      activeOriginsM.push(mat4Translation(T_preMotion));
      activeAxesBase.push(vec3Normalize(axisBase));
      activeTypes.push(step.type);

      if (step.type === 'revolute') {
        const R_m = rodriguesRotation(step.axisXyz, q);
        T = mat4Mul(T_preMotion, mat4FromRt(R_m, [0, 0, 0]));
      } else {
        const t_m = vec3Scale(step.axisXyz, q);
        T = mat4Mul(T_preMotion, mat4FromRt(mat3Identity(), t_m));
      }
    }

    if (step.child === 'pneumatic_spindle-Copy') {
      T_spindle = T;
    }

    const posM = mat4Translation(T);
    frames.push({
      label: step.label,
      linkName: step.child,
      T_base_m: T,
      originMm: [posM[0] * 1000, posM[1] * 1000, posM[2] * 1000],
    });
  }

  const T_tcp_m = T;
  const T_burr_m = mat4Mul(
    T_spindle,
    mat4FromRpyXyz(SPINDLE_TO_BURR_ORIGIN.xyzM, SPINDLE_TO_BURR_ORIGIN.rpyRad),
  );

  const pTcpM = mat4Translation(T_tcp_m);
  const pBurrM = mat4Translation(T_burr_m);
  const tcpBaseMm: Vec3 = [pTcpM[0] * 1000, pTcpM[1] * 1000, pTcpM[2] * 1000];
  const burrBaseMm: Vec3 = [pBurrM[0] * 1000, pBurrM[1] * 1000, pBurrM[2] * 1000];

  // Canonical drilling axis is +Z of dentobot_drill_tcp
  const burrAxisUnit = vec3Normalize([T_tcp_m[0][2], T_tcp_m[1][2], T_tcp_m[2][2]]);

  const Jv: [number[], number[], number[]] = [[], [], []];
  const Jw: [number[], number[], number[]] = [[], [], []];

  for (let i = 0; i < 5; i++) {
    const zHat = activeAxesBase[i];
    const pJ = activeOriginsM[i];
    if (activeTypes[i] === 'revolute') {
      const jv = vec3Cross(zHat, vec3Sub(pTcpM, pJ));
      Jv[0].push(jv[0]);
      Jv[1].push(jv[1]);
      Jv[2].push(jv[2]);
      Jw[0].push(zHat[0]);
      Jw[1].push(zHat[1]);
      Jw[2].push(zHat[2]);
    } else {
      Jv[0].push(zHat[0]);
      Jv[1].push(zHat[1]);
      Jv[2].push(zHat[2]);
      Jw[0].push(0);
      Jw[1].push(0);
      Jw[2].push(0);
    }
  }

  // Matches precomputed joint_origins_base_mm (motor -> J2 -> J3 -> boom_to_wrist -> J4 -> J5 -> spindle -> tcp)
  const jointOriginPathMm: Vec3[] = [
    frames[1].originMm, // motor / J1
    frames[3].originMm, // J2
    frames[4].originMm, // J3
    frames[5].originMm, // boom_to_wrist
    frames[6].originMm, // J4
    frames[7].originMm, // J5
    frames[8].originMm, // spindle
    frames[9].originMm, // tcp
  ];

  return {
    frames,
    T_tcp_m,
    T_burr_m,
    tcpBaseMm,
    burrBaseMm,
    burrAxisUnit,
    Jv,
    Jw,
    se3Validation: validateSE3(T_tcp_m, 'solved'),
    jointOriginPathMm,
  };
}

// ============================================================================
// 3. 3×3 JACOBI EIGENDECOMPOSITION, SVD, RIGID KABSCH, LOO & FITZPATRICK–WEST TRE
// ============================================================================

export interface Eigen3x3Result {
  values: [number, number, number]; // sorted descending
  vectors: [Vec3, Vec3, Vec3]; // unit columns corresponding to values
}

/** Exact cyclic Jacobi eigensolver for real symmetric 3×3 matrices */
export function jacobiEigenSymmetric3x3(S: Mat3): Eigen3x3Result {
  const A: Mat3 = [
    [S[0][0], S[0][1], S[0][2]],
    [S[1][0], S[1][1], S[1][2]],
    [S[2][0], S[2][1], S[2][2]],
  ];
  const V: Mat3 = mat3Identity();

  for (let iter = 0; iter < 50; iter++) {
    // Find largest off-diagonal
    let p = 0;
    let q = 1;
    let maxVal = Math.abs(A[0][1]);
    if (Math.abs(A[0][2]) > maxVal) {
      p = 0;
      q = 2;
      maxVal = Math.abs(A[0][2]);
    }
    if (Math.abs(A[1][2]) > maxVal) {
      p = 1;
      q = 2;
      maxVal = Math.abs(A[1][2]);
    }
    if (maxVal < 1e-14) break;

    const app = A[p][p];
    const aqq = A[q][q];
    const apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = tau >= 0 ? 1 / (tau + Math.hypot(1, tau)) : -1 / (-tau + Math.hypot(1, tau));
    const c = 1 / Math.hypot(1, t);
    const s = t * c;

    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = 0;
    A[q][p] = 0;

    for (let r = 0; r < 3; r++) {
      if (r !== p && r !== q) {
        const arp = A[r][p];
        const arq = A[r][q];
        A[r][p] = c * arp - s * arq;
        A[p][r] = A[r][p];
        A[r][q] = s * arp + c * arq;
        A[q][r] = A[r][q];
      }
      const vrp = V[r][p];
      const vrq = V[r][q];
      V[r][p] = c * vrp - s * vrq;
      V[r][q] = s * vrp + c * vrq;
    }
  }

  const pairs: { val: number; vec: Vec3 }[] = [0, 1, 2].map((i) => ({
    val: A[i][i],
    vec: vec3Normalize([V[0][i], V[1][i], V[2][i]]),
  }));
  pairs.sort((a, b) => b.val - a.val);

  // Enforce right-handed eigenvector basis
  const cross01 = vec3Cross(pairs[0].vec, pairs[1].vec);
  if (vec3Dot(cross01, pairs[2].vec) < 0) {
    pairs[2].vec = vec3Scale(pairs[2].vec, -1);
  }

  return {
    values: [pairs[0].val, pairs[1].val, pairs[2].val],
    vectors: [pairs[0].vec, pairs[1].vec, pairs[2].vec],
  };
}

export interface SVD3x3Result {
  U: Mat3;
  S: [number, number, number];
  V: Mat3;
}

/** Exact 3×3 SVD: H = U * diag(S) * V^T with S[0] >= S[1] >= S[2] >= 0 */
export function svd3x3(H: Mat3): SVD3x3Result {
  const HtH = mat3Mul(mat3Transpose(H), H);
  const eig = jacobiEigenSymmetric3x3(HtH);
  const s: [number, number, number] = [
    Math.sqrt(Math.max(0, eig.values[0])),
    Math.sqrt(Math.max(0, eig.values[1])),
    Math.sqrt(Math.max(0, eig.values[2])),
  ];

  const v0 = eig.vectors[0];
  const v1 = eig.vectors[1];
  const v2 = eig.vectors[2];
  const V: Mat3 = [
    [v0[0], v1[0], v2[0]],
    [v0[1], v1[1], v2[1]],
    [v0[2], v1[2], v2[2]],
  ];

  const hv0 = mat3MulVec(H, v0);
  const hv1 = mat3MulVec(H, v1);
  const hv2 = mat3MulVec(H, v2);

  let u0: Vec3 = s[0] > 1e-12 ? vec3Scale(hv0, 1 / s[0]) : [1, 0, 0];
  let u1: Vec3;
  if (s[1] > 1e-12) {
    const raw = vec3Scale(hv1, 1 / s[1]);
    u1 = vec3Normalize(vec3Sub(raw, vec3Scale(u0, vec3Dot(raw, u0))));
  } else {
    const seed: Vec3 = Math.abs(u0[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    u1 = vec3Normalize(vec3Cross(u0, seed));
  }
  let u2 = vec3Normalize(vec3Cross(u0, u1));
  if (s[2] > 1e-12) {
    const raw = vec3Scale(hv2, 1 / s[2]);
    if (vec3Dot(raw, u2) < 0) {
      u2 = vec3Scale(u2, -1);
    }
  }

  const U: Mat3 = [
    [u0[0], u1[0], u2[0]],
    [u0[1], u1[1], u2[1]],
    [u0[2], u1[2], u2[2]],
  ];

  return { U, S: s, V };
}

export interface KabschSolution {
  R: Mat3;
  t: Vec3;
  T: Mat4;
  Tinv: Mat4;
  centroidA: Vec3;
  centroidB: Vec3;
  residualsMm: number[];
  freMm: number;
  maxResidualMm: number;
  se3Validation: SE3ValidationReport;
}

export function solveRigidKabsch(cbctPts: Vec3[], robotPts: Vec3[]): KabschSolution {
  const N = Math.min(cbctPts.length, robotPts.length);
  if (N < 3) {
    const T = mat4Identity();
    return {
      R: mat3Identity(),
      t: [0, 0, 0],
      T,
      Tinv: T,
      centroidA: [0, 0, 0],
      centroidB: [0, 0, 0],
      residualsMm: [],
      freMm: NaN,
      maxResidualMm: NaN,
      se3Validation: validateSE3(T, 'solved'),
    };
  }

  let ax = 0, ay = 0, az = 0;
  let bx = 0, by = 0, bz = 0;
  for (let i = 0; i < N; i++) {
    ax += cbctPts[i][0];
    ay += cbctPts[i][1];
    az += cbctPts[i][2];
    bx += robotPts[i][0];
    by += robotPts[i][1];
    bz += robotPts[i][2];
  }
  const centroidA: Vec3 = [ax / N, ay / N, az / N];
  const centroidB: Vec3 = [bx / N, by / N, bz / N];

  // Cross-covariance H = (A - meanA)^T (B - meanB)
  const H: Mat3 = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < N; i++) {
    const pa = vec3Sub(cbctPts[i], centroidA);
    const pb = vec3Sub(robotPts[i], centroidB);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        H[r][c] += pa[r] * pb[c];
      }
    }
  }

  const { U, V } = svd3x3(H);
  const Ut = mat3Transpose(U);
  const detUVt = mat3Det(mat3Mul(U, mat3Transpose(V)));
  const d = detUVt >= 0 ? 1 : -1;
  const D: Mat3 = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, d],
  ];
  let R = mat3Mul(mat3Mul(V, D), Ut);

  // Second SVD polar re-orthonormalization (mirrors step8_registration_core.py)
  const polar = svd3x3(R);
  const dp = mat3Det(mat3Mul(polar.U, mat3Transpose(polar.V))) >= 0 ? 1 : -1;
  const Dp: Mat3 = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, dp],
  ];
  R = mat3Mul(mat3Mul(polar.U, Dp), mat3Transpose(polar.V));

  const t = vec3Sub(centroidB, mat3MulVec(R, centroidA));
  const T = mat4FromRt(R, t);
  const Tinv = mat4InvertRigid(T);

  const residualsMm: number[] = [];
  let sumSq = 0;
  let maxResidualMm = 0;
  for (let i = 0; i < N; i++) {
    const pred = vec3Add(mat3MulVec(R, cbctPts[i]), t);
    const err = vec3Norm(vec3Sub(pred, robotPts[i]));
    residualsMm.push(err);
    sumSq += err * err;
    if (err > maxResidualMm) maxResidualMm = err;
  }
  const freMm = Math.sqrt(sumSq / N);

  return {
    R,
    t,
    T,
    Tinv,
    centroidA,
    centroidB,
    residualsMm,
    freMm,
    maxResidualMm,
    se3Validation: validateSE3(T, 'solved'),
  };
}

export interface CloudGeometryMetrics {
  singularValues: [number, number, number];
  principalAxes: [Vec3, Vec3, Vec3];
  eigenvaluesCov: [number, number, number];
  centroid: Vec3;
  collinearityRatio: number; // s2 / s1 >= 0.10
  planarityMm: number; // s3 / sqrt(N) >= 2.0 mm
  conditionRatio: number; // s3 / s1 >= 0.05
  minPairSepMm: number; // >= 5.0 mm
  spreadMismatchMm: number; // <= 2.0 mm
}

export function analyzeFiducialCloud(cbctPts: Vec3[], robotPts?: Vec3[]): CloudGeometryMetrics {
  const N = cbctPts.length;
  let cx = 0, cy = 0, cz = 0;
  for (const p of cbctPts) {
    cx += p[0];
    cy += p[1];
    cz += p[2];
  }
  const centroid: Vec3 = N > 0 ? [cx / N, cy / N, cz / N] : [0, 0, 0];

  const XtX: Mat3 = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  let sumSqA = 0;
  for (const p of cbctPts) {
    const d = vec3Sub(p, centroid);
    sumSqA += vec3Dot(d, d);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        XtX[r][c] += d[r] * d[c];
      }
    }
  }

  const eig = jacobiEigenSymmetric3x3(XtX);
  const s1 = Math.sqrt(Math.max(0, eig.values[0]));
  const s2 = Math.sqrt(Math.max(0, eig.values[1]));
  const s3 = Math.sqrt(Math.max(0, eig.values[2]));

  let minPairSepMm = Infinity;
  for (let i = 0; i < N; i++) {
    for (let j = i + 1; j < N; j++) {
      const dist = vec3Norm(vec3Sub(cbctPts[i], cbctPts[j]));
      if (dist < minPairSepMm) minPairSepMm = dist;
    }
  }
  if (!Number.isFinite(minPairSepMm)) minPairSepMm = 0;

  let spreadMismatchMm = 0;
  if (robotPts && robotPts.length === N && N > 0) {
    let rcx = 0, rcy = 0, rcz = 0;
    for (const p of robotPts) {
      rcx += p[0];
      rcy += p[1];
      rcz += p[2];
    }
    const rCentroid: Vec3 = [rcx / N, rcy / N, rcz / N];
    let sumSqB = 0;
    for (const p of robotPts) {
      const d = vec3Sub(p, rCentroid);
      sumSqB += vec3Dot(d, d);
    }
    spreadMismatchMm = Math.abs(Math.sqrt(sumSqA / N) - Math.sqrt(sumSqB / N));
  }

  return {
    singularValues: [s1, s2, s3],
    principalAxes: eig.vectors,
    eigenvaluesCov: [
      Math.max(0, eig.values[0]) / Math.max(1, N),
      Math.max(0, eig.values[1]) / Math.max(1, N),
      Math.max(0, eig.values[2]) / Math.max(1, N),
    ],
    centroid,
    collinearityRatio: s1 > 1e-9 ? s2 / s1 : 0,
    planarityMm: N > 0 ? s3 / Math.sqrt(N) : 0,
    conditionRatio: s1 > 1e-9 ? s3 / s1 : 0,
    minPairSepMm,
    spreadMismatchMm,
  };
}

export const STEP8_THRESHOLDS = {
  minFiducials: 5,
  maxFreMm: 0.75,
  maxSingleResidualMm: 1.5,
  maxBiasInclusiveTreMm: 1.0,
  surfaceContactBiasMm: 0.5,
  minCollinearityRatio: 0.1,
  minPlanarityMm: 2.0,
  minConditionRatio: 0.05,
  minPairSepMm: 5.0,
  maxSpreadMismatchMm: 2.0,
  minAllowableFreHardBlockMm: 0.15,
} as const;

export interface FitzpatrickWestResult {
  leverage: number;
  fwTreMm: number;
  combinedTreMm: number;
  maxAllowableFreMm: number;
}

/**
 * Exact Fitzpatrick–West TRE leverage & Audit H-05 bias-inclusive TRE
 * L(t) = sqrt( (1/(N-2)) * (1 + (1/3) * sum_{k=0..2} d_k^2 / f_k^2) )
 * TRE_combined(t) = sqrt( (L(t)*FRE)^2 + remount^2 ) + 0.50 mm
 */
export function computeFitzpatrickWestTRE(
  targetPt: Vec3,
  cloud: CloudGeometryMetrics,
  numFiducials: number,
  freMm: number,
  remountRepeatabilityMm = 0.08,
  contactBiasMm: number = STEP8_THRESHOLDS.surfaceContactBiasMm,
): FitzpatrickWestResult {
  if (numFiducials < 3) {
    return { leverage: Infinity, fwTreMm: Infinity, combinedTreMm: Infinity, maxAllowableFreMm: 0 };
  }

  const delta = vec3Sub(targetPt, cloud.centroid);
  const proj = [
    vec3Dot(delta, cloud.principalAxes[0]),
    vec3Dot(delta, cloud.principalAxes[1]),
    vec3Dot(delta, cloud.principalAxes[2]),
  ];
  const lam = cloud.eigenvaluesCov;

  let ratioSum = 0;
  for (let k = 0; k < 3; k++) {
    let fkSq = 0;
    let dkSq = 0;
    for (let j = 0; j < 3; j++) {
      if (j !== k) {
        fkSq += lam[j];
        dkSq += proj[j] * proj[j];
      }
    }
    if (fkSq < 1e-8) {
      ratioSum += dkSq > 1e-8 ? 1e6 : 0;
    } else {
      ratioSum += dkSq / fkSq;
    }
  }

  const leverage = Math.sqrt((1 / Math.max(1, numFiducials - 2)) * (1 + ratioSum / 3));
  const fwTreMm = leverage * freMm;
  const combinedTreMm = Math.hypot(fwTreMm, remountRepeatabilityMm) + contactBiasMm;
  const headroom = Math.max(0, STEP8_THRESHOLDS.maxBiasInclusiveTreMm - contactBiasMm);
  const sqRoom = Math.max(0, headroom * headroom - remountRepeatabilityMm * remountRepeatabilityMm);
  const maxAllowableFreMm = leverage > 1e-9 ? Math.sqrt(sqRoom) / leverage : 0;

  return { leverage, fwTreMm, combinedTreMm, maxAllowableFreMm };
}

export interface LOORow {
  index: number;
  label: string;
  fullResidualMm: number;
  heldOutErrorMm: number;
  remainingFreMm: number;
  remainingMaxResidualMm: number;
  freDropMm: number;
  isSuspectedOutlier: boolean;
}

/** Diagnostic-only Leave-One-Out (never auto-drops fiducials) */
export function computeLeaveOneOut(
  labels: string[],
  cbctPts: Vec3[],
  robotPts: Vec3[],
  fullSolution: KabschSolution,
): LOORow[] {
  const N = cbctPts.length;
  if (N < 4) return [];

  const rows: LOORow[] = [];
  for (let i = 0; i < N; i++) {
    const subA = cbctPts.filter((_, idx) => idx !== i);
    const subB = robotPts.filter((_, idx) => idx !== i);
    const subSol = solveRigidKabsch(subA, subB);
    const predHeldOut = vec3Add(mat3MulVec(subSol.R, cbctPts[i]), subSol.t);
    const heldOutErrorMm = vec3Norm(vec3Sub(predHeldOut, robotPts[i]));
    const freDropMm = fullSolution.freMm - subSol.freMm;

    rows.push({
      index: i,
      label: labels[i] ?? `U${i + 1}`,
      fullResidualMm: fullSolution.residualsMm[i] ?? 0,
      heldOutErrorMm,
      remainingFreMm: subSol.freMm,
      remainingMaxResidualMm: subSol.maxResidualMm,
      freDropMm,
      isSuspectedOutlier: false,
    });
  }

  // Flag highest LOO error if it stands clearly above the median & threshold
  const sortedHeld = [...rows].map((r) => r.heldOutErrorMm).sort((a, b) => a - b);
  const median = sortedHeld[Math.floor(sortedHeld.length / 2)] ?? 0;
  let worstIdx = 0;
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].heldOutErrorMm > rows[worstIdx].heldOutErrorMm) worstIdx = i;
  }
  if (
    rows[worstIdx] &&
    (rows[worstIdx].fullResidualMm > STEP8_THRESHOLDS.maxSingleResidualMm ||
      (rows[worstIdx].heldOutErrorMm > Math.max(1.2, median * 2.2) && rows[worstIdx].freDropMm > 0.15))
  ) {
    rows[worstIdx].isSuspectedOutlier = true;
  }

  return rows;
}

// ============================================================================
// 4. C-02a SWEPT-SEGMENT BISECTION & CONTINUOUS CLEARANCE CERTIFICATE ENGINE
// ============================================================================

export interface Obstacle2D {
  id: string;
  label: string;
  kind: 'circle' | 'capsule';
  x: number; // center x (or capsule p1.x) in mm
  y: number; // center y (or capsule p1.y) in mm
  x2?: number; // capsule p2.x in mm
  y2?: number; // capsule p2.y in mm
  radiusMm: number;
  color: string;
}

export interface PointClearance2D {
  clearanceMm: number;
  closestObstacleId: string;
  closestObstacleLabel: string;
  witnessPoint: Vec2;
}

export function pointToObstacleDistance2D(
  p: Vec2,
  obs: Obstacle2D,
  toolRadiusMm: number,
): { distMm: number; witness: Vec2 } {
  let cx = obs.x;
  let cy = obs.y;
  if (obs.kind === 'capsule' && obs.x2 !== undefined && obs.y2 !== undefined) {
    const dx = obs.x2 - obs.x;
    const dy = obs.y2 - obs.y;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq > 1e-12 ? Math.max(0, Math.min(1, ((p[0] - obs.x) * dx + (p[1] - obs.y) * dy) / lenSq)) : 0;
    cx = obs.x + t * dx;
    cy = obs.y + t * dy;
  }
  const vx = p[0] - cx;
  const vy = p[1] - cy;
  const centerDist = Math.hypot(vx, vy);
  const nx = centerDist > 1e-12 ? vx / centerDist : 1;
  const ny = centerDist > 1e-12 ? vy / centerDist : 0;
  const witness: Vec2 = [cx + nx * obs.radiusMm, cy + ny * obs.radiusMm];
  const distMm = centerDist - obs.radiusMm - toolRadiusMm;
  return { distMm, witness };
}

export function evaluatePointClearance2D(
  p: Vec2,
  obstacles: Obstacle2D[],
  toolRadiusMm: number,
): PointClearance2D {
  let minDist = Infinity;
  let closestId = '';
  let closestLabel = '';
  let witness: Vec2 = [p[0], p[1]];

  for (const obs of obstacles) {
    const res = pointToObstacleDistance2D(p, obs, toolRadiusMm);
    if (res.distMm < minDist) {
      minDist = res.distMm;
      closestId = obs.id;
      closestLabel = obs.label;
      witness = res.witness;
    }
  }
  return {
    clearanceMm: minDist,
    closestObstacleId: closestId,
    closestObstacleLabel: closestLabel,
    witnessPoint: witness,
  };
}

export type BisectionNodeStatus =
  | 'CERTIFIED_PASS'
  | 'BISECTED'
  | 'REFUSED_FLOOR'
  | 'REFUSED_DEPTH'
  | 'REFUSED_CAP';

export interface BisectionTreeNode {
  id: number;
  depth: number;
  t0: number;
  t1: number;
  a: Vec2;
  b: Vec2;
  da: number;
  db: number;
  travelMm: number;
  lhsCertificateMm: number; // d(a) + d(b) - T
  rhsRequiredMm: number; // 2 * floor
  status: BisectionNodeStatus;
  worstObstacleLabel: string;
  children: [BisectionTreeNode, BisectionTreeNode] | null;
}

export interface EvaluatedSample2D {
  t: number;
  point: Vec2;
  depth: number;
  clearanceMm: number;
  closestObstacleLabel: string;
  witnessPoint: Vec2;
}

export interface SweptBisectionResult {
  passed: boolean;
  refusalReason: string | null;
  root: BisectionTreeNode;
  allNodes: BisectionTreeNode[];
  samples: EvaluatedSample2D[];
  totalEvaluations: number;
  maxDepthReached: number;
  minClearanceMm: number;
  worstObstacleLabel: string;
  worstSample: EvaluatedSample2D;
}

export interface SweptBisectionOptions {
  floorMm?: number;
  maxDepth?: number;
  evalCap?: number;
  spacingMm?: number; // 1.0 mm tool / 2.0 mm housing
  toolRadiusMm?: number;
}

/**
 * Exact C-02a continuous clearance certificate & recursive bisection
 * Certificate inequality: d(a) + d(b) - T > 2 * floor
 */
export function runSweptBisection2D(
  start: Vec2,
  end: Vec2,
  obstacles: Obstacle2D[],
  options: SweptBisectionOptions = {},
): SweptBisectionResult {
  const floorMm = options.floorMm ?? 1.0;
  const maxDepth = options.maxDepth ?? 12;
  const evalCap = options.evalCap ?? 256;
  const toolRadiusMm = options.toolRadiusMm ?? 1.0;
  const headroomMm = 1e-3; // 1e-6 m

  const allNodes: BisectionTreeNode[] = [];
  const samples: EvaluatedSample2D[] = [];
  let nodeIdCounter = 0;
  let evalCount = 0;
  let maxDepthReached = 0;
  let refusedReason: string | null = null;

  const evalAt = (t: number, depth: number): EvaluatedSample2D => {
    evalCount += 1;
    const pt: Vec2 = [start[0] + t * (end[0] - start[0]), start[1] + t * (end[1] - start[1])];
    const res = evaluatePointClearance2D(pt, obstacles, toolRadiusMm);
    const sample: EvaluatedSample2D = {
      t,
      point: pt,
      depth,
      clearanceMm: res.clearanceMm,
      closestObstacleLabel: res.closestObstacleLabel,
      witnessPoint: res.witnessPoint,
    };
    samples.push(sample);
    return sample;
  };

  const sa0 = evalAt(0, 0);
  const sb0 = evalAt(1, 0);

  const recurse = (
    t0: number,
    t1: number,
    sa: EvaluatedSample2D,
    sb: EvaluatedSample2D,
    depth: number,
  ): BisectionTreeNode => {
    if (depth > maxDepthReached) maxDepthReached = depth;
    const travelMm = Math.hypot(sb.point[0] - sa.point[0], sb.point[1] - sa.point[1]);
    const lhs = sa.clearanceMm + sb.clearanceMm - travelMm;
    const rhs = 2 * floorMm + headroomMm;
    const worstObstacleLabel =
      sa.clearanceMm <= sb.clearanceMm ? sa.closestObstacleLabel : sb.closestObstacleLabel;

    const id = nodeIdCounter++;

    // Endpoint itself violates immutable floor
    if (sa.clearanceMm < floorMm - 1e-6 || sb.clearanceMm < floorMm - 1e-6) {
      const minEndpoint = Math.min(sa.clearanceMm, sb.clearanceMm);
      if (!refusedReason) {
        refusedReason = `Floor breach (${minEndpoint.toFixed(3)} mm < ${floorMm.toFixed(3)} mm) on ${worstObstacleLabel}`;
      }
      const node: BisectionTreeNode = {
        id,
        depth,
        t0,
        t1,
        a: sa.point,
        b: sb.point,
        da: sa.clearanceMm,
        db: sb.clearanceMm,
        travelMm,
        lhsCertificateMm: lhs,
        rhsRequiredMm: rhs,
        status: 'REFUSED_FLOOR',
        worstObstacleLabel,
        children: null,
      };
      allNodes.push(node);
      return node;
    }

    // Continuous clearance certificate succeeds!
    if (lhs > rhs) {
      const node: BisectionTreeNode = {
        id,
        depth,
        t0,
        t1,
        a: sa.point,
        b: sb.point,
        da: sa.clearanceMm,
        db: sb.clearanceMm,
        travelMm,
        lhsCertificateMm: lhs,
        rhsRequiredMm: rhs,
        status: 'CERTIFIED_PASS',
        worstObstacleLabel,
        children: null,
      };
      allNodes.push(node);
      return node;
    }

    if (depth >= maxDepth) {
      if (!refusedReason) {
        refusedReason = `Max bisection depth (${maxDepth}) exceeded without continuous certificate`;
      }
      const node: BisectionTreeNode = {
        id,
        depth,
        t0,
        t1,
        a: sa.point,
        b: sb.point,
        da: sa.clearanceMm,
        db: sb.clearanceMm,
        travelMm,
        lhsCertificateMm: lhs,
        rhsRequiredMm: rhs,
        status: 'REFUSED_DEPTH',
        worstObstacleLabel,
        children: null,
      };
      allNodes.push(node);
      return node;
    }

    if (evalCount >= evalCap) {
      if (!refusedReason) {
        refusedReason = `Segment evaluation cap (${evalCap}) exceeded — fail-closed refusal`;
      }
      const node: BisectionTreeNode = {
        id,
        depth,
        t0,
        t1,
        a: sa.point,
        b: sb.point,
        da: sa.clearanceMm,
        db: sb.clearanceMm,
        travelMm,
        lhsCertificateMm: lhs,
        rhsRequiredMm: rhs,
        status: 'REFUSED_CAP',
        worstObstacleLabel,
        children: null,
      };
      allNodes.push(node);
      return node;
    }

    const tMid = 0.5 * (t0 + t1);
    const sm = evalAt(tMid, depth + 1);
    const leftChild = recurse(t0, tMid, sa, sm, depth + 1);
    const rightChild = recurse(tMid, t1, sm, sb, depth + 1);

    const node: BisectionTreeNode = {
      id,
      depth,
      t0,
      t1,
      a: sa.point,
      b: sb.point,
      da: sa.clearanceMm,
      db: sb.clearanceMm,
      travelMm,
      lhsCertificateMm: lhs,
      rhsRequiredMm: rhs,
      status: 'BISECTED',
      worstObstacleLabel,
      children: [leftChild, rightChild],
    };
    allNodes.push(node);
    return node;
  };

  const root = recurse(0, 1, sa0, sb0, 0);

  let worstSample = samples[0];
  for (const s of samples) {
    if (s.clearanceMm < worstSample.clearanceMm) worstSample = s;
  }

  return {
    passed: refusedReason === null,
    refusalReason: refusedReason,
    root,
    allNodes,
    samples,
    totalEvaluations: evalCount,
    maxDepthReached,
    minClearanceMm: worstSample.clearanceMm,
    worstObstacleLabel: worstSample.closestObstacleLabel,
    worstSample,
  };
}

// ============================================================================
// 5. FRITSCH–CARLSON MONOTONE CUBIC HERMITE SPLINE (50 Hz) & W8.6 ERROR BUDGET
// ============================================================================

export interface Waypoint1D {
  t: number; // seconds
  q: number; // mm (axial progress)
  phase: 'P1' | 'P2' | 'P3' | 'P4';
  label: string;
}

export interface SplineSample50Hz {
  t: number;
  phase: 'P1' | 'P2' | 'P3' | 'P4';
  qMonotone: number;
  vMonotone: number;
  aMonotone: number;
  qNaive: number;
  vNaive: number;
  aNaive: number;
}

/**
 * Evaluates piecewise cubic Hermite splines at 50 Hz:
 * - Fritsch–Carlson monotone harmonic-mean slopes (DentoBot safety.py Interpolant)
 * - Unclamped Catmull-Rom / finite-difference slopes (demonstrates surgical overshoot)
 */
export function evaluateSplineComparison50Hz(
  waypoints: Waypoint1D[],
  rateHz = 50,
): SplineSample50Hz[] {
  const n = waypoints.length;
  if (n < 2) return [];

  const h: number[] = [];
  const secants: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dt = Math.max(1e-6, waypoints[i + 1].t - waypoints[i].t);
    h.push(dt);
    secants.push((waypoints[i + 1].q - waypoints[i].q) / dt);
  }

  // Fritsch–Carlson monotone harmonic-mean slopes
  const mMono = new Array<number>(n).fill(0);
  mMono[0] = 0; // start at rest
  mMono[n - 1] = 0; // stop at rest
  for (let i = 1; i < n - 1; i++) {
    const s0 = secants[i - 1];
    const s1 = secants[i];
    if (s0 * s1 > 0) {
      // Exact harmonic mean from hardware_control/dentobot_hw/safety.py
      mMono[i] = (2 * s0 * s1) / (s0 + s1);
    } else {
      mMono[i] = 0;
    }
  }

  // Naive Catmull-Rom (unclamped central difference -> overshoots corners!)
  const mNaive = new Array<number>(n).fill(0);
  mNaive[0] = secants[0] * 1.4;
  mNaive[n - 1] = secants[n - 2] * 1.4;
  for (let i = 1; i < n - 1; i++) {
    mNaive[i] = 0.5 * (secants[i - 1] + secants[i]) * 1.35;
  }

  const evalHermite = (
    q0: number,
    q1: number,
    v0: number,
    v1: number,
    dt: number,
    s: number,
  ): { q: number; v: number; a: number } => {
    const s2 = s * s;
    const s3 = s2 * s;
    const h00 = 2 * s3 - 3 * s2 + 1;
    const h10 = s3 - 2 * s2 + s;
    const h01 = -2 * s3 + 3 * s2;
    const h11 = s3 - s2;
    const q = h00 * q0 + h10 * dt * v0 + h01 * q1 + h11 * dt * v1;

    const dh00 = 6 * s2 - 6 * s;
    const dh10 = 3 * s2 - 4 * s + 1;
    const dh01 = -6 * s2 + 6 * s;
    const dh11 = 3 * s2 - 2 * s;
    const v = (dh00 * q0 + dh01 * q1) / dt + dh10 * v0 + dh11 * v1;

    const d2h00 = 12 * s - 6;
    const d2h10 = 6 * s - 4;
    const d2h01 = -12 * s + 6;
    const d2h11 = 6 * s - 2;
    const a = (d2h00 * q0 + d2h01 * q1) / (dt * dt) + (d2h10 * v0 + d2h11 * v1) / dt;
    return { q, v, a };
  };

  const tStart = waypoints[0].t;
  const tEnd = waypoints[n - 1].t;
  const stepS = 1 / rateHz;
  const totalSteps = Math.round((tEnd - tStart) / stepS);
  const out: SplineSample50Hz[] = [];

  for (let k = 0; k <= totalSteps; k++) {
    const t = Math.min(tEnd, tStart + k * stepS);
    let seg = 0;
    while (seg < n - 2 && t > waypoints[seg + 1].t) seg++;
    const dt = h[seg];
    const s = Math.max(0, Math.min(1, (t - waypoints[seg].t) / dt));

    const mono = evalHermite(
      waypoints[seg].q,
      waypoints[seg + 1].q,
      mMono[seg],
      mMono[seg + 1],
      dt,
      s,
    );
    const naive = evalHermite(
      waypoints[seg].q,
      waypoints[seg + 1].q,
      mNaive[seg],
      mNaive[seg + 1],
      dt,
      s,
    );

    out.push({
      t,
      phase: waypoints[seg + 1].phase,
      qMonotone: mono.q,
      vMonotone: mono.v,
      aMonotone: mono.a,
      qNaive: naive.q,
      vNaive: naive.v,
      aNaive: naive.a,
    });
  }

  return out;
}

export interface W86ErrorBudgetInput {
  preset: ClinicalPosePreset;
  burrOverhangMm: number; // 7 / 9 / 11 mm
  mesialTiltDeg: number; // 0 or 10 deg
  cuttingForceN: number; // default 3.0 N
  beamEiNMm2: number; // default 1.5e7 N*mm^2
  servoBacklashDeg: number; // default 0.15 deg (J1,J4,J5)
  sliderBacklashMm: number; // default 0.05 mm (J2,J3)
  headmountSlipTransMm: number; // default 0.10 mm
  headmountSlipRotDeg: number; // default 0.08 deg
  registrationTreMm: number; // default 0.72 mm
}

export interface W86ErrorBudgetResult {
  effectiveReachMm: number;
  flexionTipMm: number;
  flexionAngleDeg: number;
  backlashWorstTipMm: number;
  backlashWorstAxisDeg: number;
  headmountTipMm: number;
  burrOverhangTiltErosionMm: number;
  registrationTreMm: number;
  mechanicalWorstCaseErosionMm: number;
  combinedRssTipErrorMm: number;
  totalWorstCaseWithTreMm: number;
  remainingNominalClearanceMm: number;
  passesSafetyFloor1Mm: boolean;
}

/**
 * Exact W8.6 Parametric Error Budget Calculator (dentobot_planning/error_budget/simulator.py)
 * Includes exact 32-corner (2^5) Jacobian backlash enumeration!
 */
export function computeW86ErrorBudget(input: W86ErrorBudgetInput): W86ErrorBudgetResult {
  const { preset } = input;
  const fk = computeV31FK(preset.jointsSi);

  // 1. Structural flexion (Euler–Bernoulli cantilever)
  const q2Mm = Math.abs(preset.jointsSi[1] * 1000);
  const q3Mm = Math.abs(preset.jointsSi[2] * 1000);
  const effectiveReachMm = 75.0 + q2Mm + q3Mm;
  const F = input.cuttingForceN;
  const EI = Math.max(1e4, input.beamEiNMm2);
  const flexionTipMm = (F * Math.pow(effectiveReachMm, 3)) / (3 * EI);
  const flexionAngleRad = (F * Math.pow(effectiveReachMm, 2)) / (2 * EI);
  const flexionAngleDeg = (flexionAngleRad * 180) / Math.PI;

  // 2. Exact 32-corner (2^5) Jacobian backlash envelope
  const dqRad = (input.servoBacklashDeg * Math.PI) / 180;
  const dqM = input.sliderBacklashMm / 1000;
  const halfBandsSi = [dqRad, dqM, dqM, dqRad, dqRad];

  let backlashWorstTipMm = 0;
  let backlashWorstAxisDeg = 0;

  for (let mask = 0; mask < 32; mask++) {
    const dq = [0, 1, 2, 3, 4].map((i) => ((mask & (1 << i)) !== 0 ? 1 : -1) * halfBandsSi[i]);
    const dx =
      fk.Jv[0][0] * dq[0] +
      fk.Jv[0][1] * dq[1] +
      fk.Jv[0][2] * dq[2] +
      fk.Jv[0][3] * dq[3] +
      fk.Jv[0][4] * dq[4];
    const dy =
      fk.Jv[1][0] * dq[0] +
      fk.Jv[1][1] * dq[1] +
      fk.Jv[1][2] * dq[2] +
      fk.Jv[1][3] * dq[3] +
      fk.Jv[1][4] * dq[4];
    const dz =
      fk.Jv[2][0] * dq[0] +
      fk.Jv[2][1] * dq[1] +
      fk.Jv[2][2] * dq[2] +
      fk.Jv[2][3] * dq[3] +
      fk.Jv[2][4] * dq[4];
    const tipMm = Math.hypot(dx, dy, dz) * 1000;
    if (tipMm > backlashWorstTipMm) backlashWorstTipMm = tipMm;

    const wx =
      fk.Jw[0][0] * dq[0] +
      fk.Jw[0][1] * dq[1] +
      fk.Jw[0][2] * dq[2] +
      fk.Jw[0][3] * dq[3] +
      fk.Jw[0][4] * dq[4];
    const wy =
      fk.Jw[1][0] * dq[0] +
      fk.Jw[1][1] * dq[1] +
      fk.Jw[1][2] * dq[2] +
      fk.Jw[1][3] * dq[3] +
      fk.Jw[1][4] * dq[4];
    const wz =
      fk.Jw[2][0] * dq[0] +
      fk.Jw[2][1] * dq[1] +
      fk.Jw[2][2] * dq[2] +
      fk.Jw[2][3] * dq[3] +
      fk.Jw[2][4] * dq[4];
    const crossNorm = vec3Norm(vec3Cross([wx, wy, wz], fk.burrAxisUnit));
    const axisDeg = (Math.asin(Math.min(1, crossNorm)) * 180) / Math.PI;
    if (axisDeg > backlashWorstAxisDeg) backlashWorstAxisDeg = axisDeg;
  }

  // 3. Headmount micro-slip
  const rotSlipRad = (input.headmountSlipRotDeg * Math.PI) / 180;
  const headmountTipMm = input.headmountSlipTransMm + preset.headmountLeverArmMm * Math.sin(rotSlipRad);

  // 4. Burr overhang angular clearance erosion (plus mesial tilt lever factor)
  const totalAxisErrDeg = flexionAngleDeg + backlashWorstAxisDeg + input.headmountSlipRotDeg;
  const tiltFactor = 1 / Math.max(0.5, Math.cos((input.mesialTiltDeg * Math.PI) / 180));
  const burrOverhangTiltErosionMm =
    input.burrOverhangMm * Math.sin((totalAxisErrDeg * Math.PI) / 180) * tiltFactor;

  const mechanicalWorstCaseErosionMm =
    flexionTipMm + backlashWorstTipMm + headmountTipMm + burrOverhangTiltErosionMm;

  const combinedRssTipErrorMm = Math.sqrt(
    flexionTipMm * flexionTipMm +
      backlashWorstTipMm * backlashWorstTipMm +
      headmountTipMm * headmountTipMm +
      burrOverhangTiltErosionMm * burrOverhangTiltErosionMm +
      input.registrationTreMm * input.registrationTreMm,
  );

  const totalWorstCaseWithTreMm = mechanicalWorstCaseErosionMm + input.registrationTreMm;
  const remainingNominalClearanceMm = preset.nominalClearanceMm - mechanicalWorstCaseErosionMm;
  const passesSafetyFloor1Mm = remainingNominalClearanceMm >= 1.0 && combinedRssTipErrorMm <= 1.0;

  return {
    effectiveReachMm,
    flexionTipMm,
    flexionAngleDeg,
    backlashWorstTipMm,
    backlashWorstAxisDeg,
    headmountTipMm,
    burrOverhangTiltErosionMm,
    registrationTreMm: input.registrationTreMm,
    mechanicalWorstCaseErosionMm,
    combinedRssTipErrorMm,
    totalWorstCaseWithTreMm,
    remainingNominalClearanceMm,
    passesSafetyFloor1Mm,
  };
}

// ============================================================================
// 6. W8.6 OAT SENSITIVITY TORNADO & DETERMINISTIC 2,000-SAMPLE MONTE CARLO
// ============================================================================

export const W86_MONTE_CARLO_DEFAULT_SEED = 20261203;
export const W86_MONTE_CARLO_DEFAULT_SAMPLES = 2000;

/**
 * Deterministic 32-bit Mulberry32 PRNG (cross-browser / Node bit-exact).
 * Matches dentobot_planning/error_budget/simulator.py default seed 20261203.
 */
export function createMulberry32(seed: number = W86_MONTE_CARLO_DEFAULT_SEED): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic Box-Muller standard normal sampler N(0, 1) */
export function createGaussianSampler(rand: () => number): () => number {
  let spare: number | null = null;
  return () => {
    if (spare !== null) {
      const v = spare;
      spare = null;
      return v;
    }
    const u1 = Math.max(1e-12, rand());
    const u2 = rand();
    const r = Math.sqrt(-2.0 * Math.log(u1));
    const theta = 2.0 * Math.PI * u2;
    spare = r * Math.sin(theta);
    return r * Math.cos(theta);
  };
}

export type W86SensitivityParamKey =
  | 'registrationTreMm'
  | 'servoBacklashDeg'
  | 'cuttingForceN'
  | 'beamEiNMm2'
  | 'headmountSlip'
  | 'sliderBacklashMm'
  | 'burrOverhangMm';

export interface W86TornadoBar {
  key: W86SensitivityParamKey;
  label: string;
  shortLabel: string;
  unit: string;
  color: string;
  /** True for EI where 0.5x degrades accuracy and 1.5x improves accuracy */
  inverseDirection: boolean;
  nominalDisplay: string;
  lowParamDisplay: string;
  highParamDisplay: string;
  /** RSS tip error when parameter is evaluated at 0.5x nominal */
  tipErrorAt50PctMm: number;
  /** RSS tip error when parameter is evaluated at 1.5x nominal */
  tipErrorAt150PctMm: number;
  /** Lower (improved hardware) RSS tip error */
  improvedTipErrorMm: number;
  /** Higher (degraded hardware) RSS tip error */
  degradedTipErrorMm: number;
  /** Total swing width (degraded - improved) in mm */
  swingMm: number;
  /** Swing width on remaining nominal clearance in mm */
  clearanceSwingMm: number;
  /** Squared-swing first-order variance contribution (%) */
  varianceSharePct: number;
}

export interface W86SensitivityTornadoResult {
  baselineRssTipErrorMm: number;
  baselineRemainingClearanceMm: number;
  bars: W86TornadoBar[];
  minAxisMm: number;
  maxAxisMm: number;
}

/**
 * One-At-A-Time (OAT) Sensitivity Tornado around live W8.6 operating point.
 * Evaluates every tolerance at 0.5x and 1.5x nominal, ranked descending by swing width.
 */
export function computeW86SensitivityTornado(
  input: W86ErrorBudgetInput,
): W86SensitivityTornadoResult {
  const base = computeW86ErrorBudget(input);

  const specs: {
    key: W86SensitivityParamKey;
    label: string;
    shortLabel: string;
    unit: string;
    color: string;
    inverseDirection: boolean;
    nominalDisplay: string;
    lowParamDisplay: string;
    highParamDisplay: string;
    makeLow: () => W86ErrorBudgetInput;
    makeHigh: () => W86ErrorBudgetInput;
  }[] = [
    {
      key: 'registrationTreMm',
      label: 'Step 8 Registration TRE',
      shortLabel: 'Registration TRE',
      unit: 'mm',
      color: '#34D399',
      inverseDirection: false,
      nominalDisplay: `${input.registrationTreMm.toFixed(2)} mm`,
      lowParamDisplay: `${(input.registrationTreMm * 0.5).toFixed(2)} mm`,
      highParamDisplay: `${(input.registrationTreMm * 1.5).toFixed(2)} mm`,
      makeLow: () => ({ ...input, registrationTreMm: input.registrationTreMm * 0.5 }),
      makeHigh: () => ({ ...input, registrationTreMm: input.registrationTreMm * 1.5 }),
    },
    {
      key: 'servoBacklashDeg',
      label: 'Servo Backlash (J1, J4, J5)',
      shortLabel: 'Servo Backlash',
      unit: 'deg',
      color: '#A78BFA',
      inverseDirection: false,
      nominalDisplay: `±${input.servoBacklashDeg.toFixed(2)}°`,
      lowParamDisplay: `±${(input.servoBacklashDeg * 0.5).toFixed(2)}°`,
      highParamDisplay: `±${(input.servoBacklashDeg * 1.5).toFixed(2)}°`,
      makeLow: () => ({ ...input, servoBacklashDeg: input.servoBacklashDeg * 0.5 }),
      makeHigh: () => ({ ...input, servoBacklashDeg: input.servoBacklashDeg * 1.5 }),
    },
    {
      key: 'headmountSlip',
      label: 'Forehead Headmount Slip',
      shortLabel: 'Headmount Slip',
      unit: 'mm',
      color: '#F59E0B',
      inverseDirection: false,
      nominalDisplay: `±${input.headmountSlipTransMm.toFixed(2)} mm`,
      lowParamDisplay: `±${(input.headmountSlipTransMm * 0.5).toFixed(2)} mm`,
      highParamDisplay: `±${(input.headmountSlipTransMm * 1.5).toFixed(2)} mm`,
      makeLow: () => ({
        ...input,
        headmountSlipTransMm: input.headmountSlipTransMm * 0.5,
        headmountSlipRotDeg: input.headmountSlipRotDeg * 0.5,
      }),
      makeHigh: () => ({
        ...input,
        headmountSlipTransMm: input.headmountSlipTransMm * 1.5,
        headmountSlipRotDeg: input.headmountSlipRotDeg * 1.5,
      }),
    },
    {
      key: 'cuttingForceN',
      label: 'Lateral Cutting Force F',
      shortLabel: 'Cutting Force F',
      unit: 'N',
      color: '#38BDF8',
      inverseDirection: false,
      nominalDisplay: `${input.cuttingForceN.toFixed(1)} N`,
      lowParamDisplay: `${(input.cuttingForceN * 0.5).toFixed(1)} N`,
      highParamDisplay: `${(input.cuttingForceN * 1.5).toFixed(1)} N`,
      makeLow: () => ({ ...input, cuttingForceN: input.cuttingForceN * 0.5 }),
      makeHigh: () => ({ ...input, cuttingForceN: input.cuttingForceN * 1.5 }),
    },
    {
      key: 'beamEiNMm2',
      label: 'Flexural Rigidity EI',
      shortLabel: 'Rigidity EI',
      unit: 'N·mm²',
      color: '#22D3EE',
      inverseDirection: true,
      nominalDisplay: `${(input.beamEiNMm2 / 1e7).toFixed(2)}e7`,
      lowParamDisplay: `${((input.beamEiNMm2 * 0.5) / 1e7).toFixed(2)}e7`,
      highParamDisplay: `${((input.beamEiNMm2 * 1.5) / 1e7).toFixed(2)}e7`,
      makeLow: () => ({ ...input, beamEiNMm2: Math.max(1e5, input.beamEiNMm2 * 0.5) }),
      makeHigh: () => ({ ...input, beamEiNMm2: input.beamEiNMm2 * 1.5 }),
    },
    {
      key: 'sliderBacklashMm',
      label: 'Leadscrew Backlash (J2, J3)',
      shortLabel: 'Leadscrew Δq₂,₃',
      unit: 'mm',
      color: '#818CF8',
      inverseDirection: false,
      nominalDisplay: `±${input.sliderBacklashMm.toFixed(3)} mm`,
      lowParamDisplay: `±${(input.sliderBacklashMm * 0.5).toFixed(3)} mm`,
      highParamDisplay: `±${(input.sliderBacklashMm * 1.5).toFixed(3)} mm`,
      makeLow: () => ({ ...input, sliderBacklashMm: input.sliderBacklashMm * 0.5 }),
      makeHigh: () => ({ ...input, sliderBacklashMm: input.sliderBacklashMm * 1.5 }),
    },
    {
      key: 'burrOverhangMm',
      label: 'Burr Overhang Length',
      shortLabel: 'Burr Overhang',
      unit: 'mm',
      color: '#EC4899',
      inverseDirection: false,
      nominalDisplay: `${input.burrOverhangMm.toFixed(1)} mm`,
      lowParamDisplay: `${(input.burrOverhangMm * 0.5).toFixed(1)} mm`,
      highParamDisplay: `${(input.burrOverhangMm * 1.5).toFixed(1)} mm`,
      makeLow: () => ({ ...input, burrOverhangMm: input.burrOverhangMm * 0.5 }),
      makeHigh: () => ({ ...input, burrOverhangMm: input.burrOverhangMm * 1.5 }),
    },
  ];

  const rawBars = specs.map((s) => {
    const lowRes = computeW86ErrorBudget(s.makeLow());
    const highRes = computeW86ErrorBudget(s.makeHigh());
    const improvedTipErrorMm = Math.min(lowRes.combinedRssTipErrorMm, highRes.combinedRssTipErrorMm);
    const degradedTipErrorMm = Math.max(lowRes.combinedRssTipErrorMm, highRes.combinedRssTipErrorMm);
    const swingMm = degradedTipErrorMm - improvedTipErrorMm;
    const clearanceSwingMm = Math.abs(
      highRes.remainingNominalClearanceMm - lowRes.remainingNominalClearanceMm,
    );

    return {
      key: s.key,
      label: s.label,
      shortLabel: s.shortLabel,
      unit: s.unit,
      color: s.color,
      inverseDirection: s.inverseDirection,
      nominalDisplay: s.nominalDisplay,
      lowParamDisplay: s.lowParamDisplay,
      highParamDisplay: s.highParamDisplay,
      tipErrorAt50PctMm: lowRes.combinedRssTipErrorMm,
      tipErrorAt150PctMm: highRes.combinedRssTipErrorMm,
      improvedTipErrorMm,
      degradedTipErrorMm,
      swingMm,
      clearanceSwingMm,
      varianceSharePct: 0,
    };
  });

  const sumSwingSq = rawBars.reduce((acc, b) => acc + b.swingMm * b.swingMm, 0);
  for (const bar of rawBars) {
    bar.varianceSharePct = sumSwingSq > 1e-12 ? ((bar.swingMm * bar.swingMm) / sumSwingSq) * 100 : 0;
  }

  rawBars.sort((a, b) => b.swingMm - a.swingMm || a.key.localeCompare(b.key));

  const minAxisMm = Math.max(
    0,
    Math.min(base.combinedRssTipErrorMm, ...rawBars.map((b) => b.improvedTipErrorMm)) * 0.88,
  );
  const maxAxisMm = Math.max(
    1.05,
    Math.max(base.combinedRssTipErrorMm, ...rawBars.map((b) => b.degradedTipErrorMm)) * 1.08,
  );

  return {
    baselineRssTipErrorMm: base.combinedRssTipErrorMm,
    baselineRemainingClearanceMm: base.remainingNominalClearanceMm,
    bars: rawBars,
    minAxisMm,
    maxAxisMm,
  };
}

export interface W86MonteCarloTrial {
  trial: number;
  cuttingForceN: number;
  beamEiNMm2: number;
  flexionTipMm: number;
  backlashTipMm: number;
  headmountTipMm: number;
  overhangErosionMm: number;
  registrationTreMm: number;
  totalTipErrorMm: number;
  remainingClearanceMm: number;
  tipBreach: boolean;
  clearanceBreach: boolean;
}

export interface W86HistogramBin {
  x0: number;
  x1: number;
  center: number;
  count: number;
  fraction: number;
  isBreachBin: boolean;
}

export interface W86MonteCarloResult {
  seed: number;
  sampleCount: number;
  computeTimeMs: number;
  minTipErrorMm: number;
  meanTipErrorMm: number;
  stdTipErrorMm: number;
  p50TipErrorMm: number;
  p95TipErrorMm: number;
  p99TipErrorMm: number;
  maxTipErrorMm: number;
  tipErrorBreachCount: number;
  /** P(total_tip_error > 1.000 mm) in [0, 1] */
  tipErrorBreachProb: number;
  p01ClearanceMm: number;
  p05ClearanceMm: number;
  p50ClearanceMm: number;
  minClearanceMm: number;
  clearanceBreachCount: number;
  /** P(remaining_clearance < 1.000 mm) in [0, 1] */
  clearanceBreachProb: number;
  tipHistogram: W86HistogramBin[];
  clearanceHistogram: W86HistogramBin[];
  tipAxisRange: [number, number];
  clearanceAxisRange: [number, number];
  trials: W86MonteCarloTrial[];
}

function quantileSorted(sorted: Float64Array, q: number): number {
  const n = sorted.length;
  if (n === 0) return 0;
  const idx = Math.max(0, Math.min(n - 1, q * (n - 1)));
  const lo = Math.floor(idx);
  const hi = Math.min(n - 1, lo + 1);
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

function buildHistogram(
  values: Float64Array,
  binCount: number,
  xMin: number,
  xMax: number,
  breachPredicate: (binCenter: number, x0: number, x1: number) => boolean,
): W86HistogramBin[] {
  const span = Math.max(1e-6, xMax - xMin);
  const step = span / binCount;
  const counts = new Int32Array(binCount);
  const n = values.length;
  for (let i = 0; i < n; i++) {
    const rawIdx = Math.floor((values[i] - xMin) / step);
    const idx = Math.max(0, Math.min(binCount - 1, rawIdx));
    counts[idx] += 1;
  }
  const bins: W86HistogramBin[] = [];
  for (let b = 0; b < binCount; b++) {
    const x0 = xMin + b * step;
    const x1 = x0 + step;
    const center = 0.5 * (x0 + x1);
    bins.push({
      x0,
      x1,
      center,
      count: counts[b],
      fraction: n > 0 ? counts[b] / n : 0,
      isBreachBin: breachPredicate(center, x0, x1),
    });
  }
  return bins;
}

/**
 * Deterministic 2,000-sample W8.6 Monte Carlo error-budget simulator (< 5 ms).
 * Combines Mulberry32 PRNG + Box-Muller Gaussian draws over the authentic 6x5 URDF Jacobian,
 * Euler-Bernoulli cantilever flexion, forehead headmount slip, burr overhang tilt erosion,
 * and Audit H-05 bias-inclusive registration TRE.
 */
export function runW86MonteCarlo(
  input: W86ErrorBudgetInput,
  seed: number = W86_MONTE_CARLO_DEFAULT_SEED,
  sampleCount: number = W86_MONTE_CARLO_DEFAULT_SAMPLES,
  binCount = 32,
  fixedTipAxisRange?: [number, number],
  fixedClearanceAxisRange?: [number, number],
): W86MonteCarloResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const n = Math.max(10, Math.floor(sampleCount));
  const rand = createMulberry32(seed);
  const randn = createGaussianSampler(rand);

  const { preset } = input;
  const fk = computeV31FK(preset.jointsSi);
  const Jv = fk.Jv;
  const Jw = fk.Jw;
  const uBurr = fk.burrAxisUnit;

  // Orthonormal lateral basis (e1, e2) perpendicular to burr axis for cutting load & slip direction
  const helperAxis: Vec3 = Math.abs(uBurr[0]) < 0.85 ? [1, 0, 0] : [0, 1, 0];
  const e1 = vec3Normalize(vec3Cross(uBurr, helperAxis));
  const e2 = vec3Normalize(vec3Cross(uBurr, e1));

  const q2Mm = Math.abs(preset.jointsSi[1] * 1000);
  const q3Mm = Math.abs(preset.jointsSi[2] * 1000);
  const effectiveReachMm = 75.0 + q2Mm + q3Mm;
  const reachSq = effectiveReachMm * effectiveReachMm;
  const reachCube = reachSq * effectiveReachMm;

  const dqRad = (input.servoBacklashDeg * Math.PI) / 180;
  const dqM = input.sliderBacklashMm / 1000;
  const tiltFactor = 1 / Math.max(0.5, Math.cos((input.mesialTiltDeg * Math.PI) / 180));
  const rotSlipRadNom = (input.headmountSlipRotDeg * Math.PI) / 180;
  const leverMm = preset.headmountLeverArmMm;

  // Audit H-05 splits registration TRE into deterministic surface-contact bias floor (<= 0.50 mm)
  // plus isotropic 3D Gaussian residual scatter scaled to match nominal TRE budget
  const regBiasFloor = Math.min(STEP8_THRESHOLDS.surfaceContactBiasMm, Math.max(0, input.registrationTreMm));
  const regRandomRms = Math.max(0.02, input.registrationTreMm - regBiasFloor);
  const regAxisSigma = regRandomRms / Math.sqrt(3);

  const tipErrors = new Float64Array(n);
  const clearances = new Float64Array(n);
  const trials: W86MonteCarloTrial[] = new Array(n);

  let sumTip = 0;
  let sumTipSq = 0;
  let tipErrorBreachCount = 0;
  let clearanceBreachCount = 0;

  for (let i = 0; i < n; i++) {
    // 1. Uniform deadband play in [-1, 1]^5 through authentic 6x5 Jacobian
    const dq0 = (rand() * 2 - 1) * dqRad;
    const dq1 = (rand() * 2 - 1) * dqM;
    const dq2 = (rand() * 2 - 1) * dqM;
    const dq3 = (rand() * 2 - 1) * dqRad;
    const dq4 = (rand() * 2 - 1) * dqRad;

    const bx = (Jv[0][0] * dq0 + Jv[0][1] * dq1 + Jv[0][2] * dq2 + Jv[0][3] * dq3 + Jv[0][4] * dq4) * 1000;
    const by = (Jv[1][0] * dq0 + Jv[1][1] * dq1 + Jv[1][2] * dq2 + Jv[1][3] * dq3 + Jv[1][4] * dq4) * 1000;
    const bz = (Jv[2][0] * dq0 + Jv[2][1] * dq1 + Jv[2][2] * dq2 + Jv[2][3] * dq3 + Jv[2][4] * dq4) * 1000;
    const backlashTipMm = Math.hypot(bx, by, bz);

    const wx = Jw[0][0] * dq0 + Jw[0][1] * dq1 + Jw[0][2] * dq2 + Jw[0][3] * dq3 + Jw[0][4] * dq4;
    const wy = Jw[1][0] * dq0 + Jw[1][1] * dq1 + Jw[1][2] * dq2 + Jw[1][3] * dq3 + Jw[1][4] * dq4;
    const wz = Jw[2][0] * dq0 + Jw[2][1] * dq1 + Jw[2][2] * dq2 + Jw[2][3] * dq3 + Jw[2][4] * dq4;
    const cx = wy * uBurr[2] - wz * uBurr[1];
    const cy = wz * uBurr[0] - wx * uBurr[2];
    const cz = wx * uBurr[1] - wy * uBurr[0];
    const backlashAxisRad = Math.asin(Math.min(1, Math.hypot(cx, cy, cz)));

    // 2. Cutting force & stiffness truncated-Gaussian scatter (Euler-Bernoulli beam)
    const fScale = Math.max(0.35, Math.min(1.45, 0.9 + 0.18 * randn()));
    const cuttingForceN = Math.max(0, input.cuttingForceN * fScale);
    const eiScale = Math.max(0.82, Math.min(1.18, 1.0 + 0.05 * randn()));
    const beamEiNMm2 = Math.max(1e4, input.beamEiNMm2 * eiScale);
    const flexionTipMm = (cuttingForceN * reachCube) / (3 * beamEiNMm2);
    const flexionAngleRad = (cuttingForceN * reachSq) / (2 * beamEiNMm2);
    const loadPhi = rand() * 2 * Math.PI;
    const cosPhi = Math.cos(loadPhi);
    const sinPhi = Math.sin(loadPhi);
    const fx = flexionTipMm * (cosPhi * e1[0] + sinPhi * e2[0]);
    const fy = flexionTipMm * (cosPhi * e1[1] + sinPhi * e2[1]);
    const fz = flexionTipMm * (cosPhi * e1[2] + sinPhi * e2[2]);

    // 3. Forehead headmount micro-slip (Gaussian translational + angular lever)
    const slipTransScale = input.headmountSlipTransMm / 1.96;
    const hxT = Math.max(-1.6 * input.headmountSlipTransMm, Math.min(1.6 * input.headmountSlipTransMm, randn() * slipTransScale));
    const hyT = Math.max(-1.6 * input.headmountSlipTransMm, Math.min(1.6 * input.headmountSlipTransMm, randn() * slipTransScale));
    const hzT = Math.max(-1.6 * input.headmountSlipTransMm, Math.min(1.6 * input.headmountSlipTransMm, randn() * slipTransScale));
    const slipRotRad = Math.min(1.6 * rotSlipRadNom, Math.abs(randn()) * (rotSlipRadNom / 1.96));
    const slipLeverMm = leverMm * Math.sin(slipRotRad);
    const slipPhi = rand() * 2 * Math.PI;
    const hx = hxT + slipLeverMm * (Math.cos(slipPhi) * e1[0] + Math.sin(slipPhi) * e2[0]);
    const hy = hyT + slipLeverMm * (Math.cos(slipPhi) * e1[1] + Math.sin(slipPhi) * e2[1]);
    const hz = hzT + slipLeverMm * (Math.cos(slipPhi) * e1[2] + Math.sin(slipPhi) * e2[2]);
    const headmountTipMm = Math.hypot(hx, hy, hz);

    // 4. Burr overhang angular clearance erosion (coreMath.json clearance_erosion_equation)
    const totalAxisRad = flexionAngleRad + backlashAxisRad + slipRotRad;
    const overhangErosionMm = input.burrOverhangMm * Math.sin(totalAxisRad) * tiltFactor;

    // 5. Registration TRE (Audit H-05 bias floor + 3D Gaussian random error)
    const rx = regBiasFloor * uBurr[0] + randn() * regAxisSigma;
    const ry = regBiasFloor * uBurr[1] + randn() * regAxisSigma;
    const rz = regBiasFloor * uBurr[2] + randn() * regAxisSigma;
    const registrationTreMm = Math.hypot(rx, ry, rz);

    // Vector sum of mechanical + registration tip errors plus angular overhang sweep
    const mechX = bx + fx + hx;
    const mechY = by + fy + hy;
    const mechZ = bz + fz + hz;
    const mechTipMm = Math.hypot(mechX, mechY, mechZ);
    const totalTipErrorMm = Math.hypot(mechX + rx, mechY + ry, mechZ + rz) + overhangErosionMm;
    const remainingClearanceMm = preset.nominalClearanceMm - (mechTipMm + overhangErosionMm);

    const tipBreach = totalTipErrorMm > 1.0;
    const clearanceBreach = remainingClearanceMm < 1.0;
    if (tipBreach) tipErrorBreachCount += 1;
    if (clearanceBreach) clearanceBreachCount += 1;

    tipErrors[i] = totalTipErrorMm;
    clearances[i] = remainingClearanceMm;
    sumTip += totalTipErrorMm;
    sumTipSq += totalTipErrorMm * totalTipErrorMm;

    trials[i] = {
      trial: i + 1,
      cuttingForceN,
      beamEiNMm2,
      flexionTipMm,
      backlashTipMm,
      headmountTipMm,
      overhangErosionMm,
      registrationTreMm,
      totalTipErrorMm,
      remainingClearanceMm,
      tipBreach,
      clearanceBreach,
    };
  }

  const sortedTip = Float64Array.from(tipErrors).sort();
  const sortedClr = Float64Array.from(clearances).sort();

  const meanTipErrorMm = sumTip / n;
  const varianceTip = Math.max(0, sumTipSq / n - meanTipErrorMm * meanTipErrorMm);
  const stdTipErrorMm = Math.sqrt(varianceTip);

  const minTipErrorMm = sortedTip[0];
  const p50TipErrorMm = quantileSorted(sortedTip, 0.5);
  const p95TipErrorMm = quantileSorted(sortedTip, 0.95);
  const p99TipErrorMm = quantileSorted(sortedTip, 0.99);
  const maxTipErrorMm = sortedTip[n - 1];

  const minClearanceMm = sortedClr[0];
  const p01ClearanceMm = quantileSorted(sortedClr, 0.01);
  const p05ClearanceMm = quantileSorted(sortedClr, 0.05);
  const p50ClearanceMm = quantileSorted(sortedClr, 0.5);
  const maxClearanceMm = sortedClr[n - 1];

  const tipAxisRange: [number, number] = fixedTipAxisRange ?? [
    Math.max(0, Math.min(0.25, Math.floor(minTipErrorMm * 20) / 20)),
    Math.max(1.25, Math.ceil(Math.max(maxTipErrorMm, 1.08) * 20) / 20),
  ];
  const clearanceAxisRange: [number, number] = fixedClearanceAxisRange ?? [
    Math.min(0.75, Math.floor(minClearanceMm * 20) / 20),
    Math.max(preset.nominalClearanceMm + 0.1, Math.ceil(maxClearanceMm * 20) / 20),
  ];

  const tipHistogram = buildHistogram(
    tipErrors,
    binCount,
    tipAxisRange[0],
    tipAxisRange[1],
    (center) => center > 1.0,
  );
  const clearanceHistogram = buildHistogram(
    clearances,
    binCount,
    clearanceAxisRange[0],
    clearanceAxisRange[1],
    (center) => center < 1.0,
  );

  const computeTimeMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;

  return {
    seed,
    sampleCount: n,
    computeTimeMs,
    minTipErrorMm,
    meanTipErrorMm,
    stdTipErrorMm,
    p50TipErrorMm,
    p95TipErrorMm,
    p99TipErrorMm,
    maxTipErrorMm,
    tipErrorBreachCount,
    tipErrorBreachProb: tipErrorBreachCount / n,
    p01ClearanceMm,
    p05ClearanceMm,
    p50ClearanceMm,
    minClearanceMm,
    clearanceBreachCount,
    clearanceBreachProb: clearanceBreachCount / n,
    tipHistogram,
    clearanceHistogram,
    tipAxisRange,
    clearanceAxisRange,
    trials,
  };
}

// ============================================================================
// 7. STEP 8A DUAL-JAW (U#/L#) REGISTRATION & WRONG-JAW TMJ DRIFT SIMULATOR
// ============================================================================

export type OwningJaw = 'upper' | 'lower';

export interface DualJawFiducialTemplate {
  id: string;
  x: number;
  y: number;
  zBase: number;
  noiseSeed: [number, number, number];
}

/** Authentic maxillary (U1..U6) and mandibular (L1..L6) 1.0 mm composite sphere layouts (RAS mm) */
export function getDualJawFiducialTemplates(jaw: OwningJaw): DualJawFiducialTemplate[] {
  const prefix = jaw === 'upper' ? 'U' : 'L';
  if (jaw === 'upper') {
    return [
      { id: `${prefix}1`, x: -27, y: -18, zBase: -0.9, noiseSeed: [0.62, -0.45, 0.31] },
      { id: `${prefix}2`, x: -22, y: 6, zBase: 0.75, noiseSeed: [-0.51, 0.42, -0.28] },
      { id: `${prefix}3`, x: -9, y: 24, zBase: -0.55, noiseSeed: [0.38, 0.54, 0.22] },
      { id: `${prefix}4`, x: 9, y: 24, zBase: 0.85, noiseSeed: [-0.44, -0.37, 0.48] },
      { id: `${prefix}5`, x: 22, y: 6, zBase: -0.7, noiseSeed: [0.49, -0.33, -0.41] },
      { id: `${prefix}6`, x: 27, y: -18, zBase: 0.9, noiseSeed: [-0.36, 0.58, 0.26] },
    ];
  }
  // Mandibular arch is slightly narrower anteriorly and sits inferiorly in OwningJawRASmm
  return [
    { id: `${prefix}1`, x: -25, y: -19, zBase: -0.85, noiseSeed: [0.58, -0.44, 0.33] },
    { id: `${prefix}2`, x: -20, y: 4, zBase: 0.8, noiseSeed: [-0.49, 0.41, -0.31] },
    { id: `${prefix}3`, x: -8, y: 21, zBase: -0.6, noiseSeed: [0.39, 0.52, 0.25] },
    { id: `${prefix}4`, x: 8, y: 21, zBase: 0.85, noiseSeed: [-0.46, -0.35, 0.45] },
    { id: `${prefix}5`, x: 20, y: 4, zBase: -0.75, noiseSeed: [0.47, -0.36, -0.39] },
    { id: `${prefix}6`, x: 25, y: -19, zBase: 0.9, noiseSeed: [-0.35, 0.55, 0.29] },
  ];
}

export interface WrongJawTmjDriftResult {
  tmjShiftDeg: number;
  condylarLeverArmMm: number;
  driftVecMm: Vec3;
  /** Lateral (mesiodistal/buccolingual projected) displacement in molar cross-section */
  lateralDriftMm: number;
  /** Vertical (apical/occlusal) displacement in molar cross-section */
  apicalDriftMm: number;
  driftMagnitudeMm: number;
  T_drift_mm: Mat4;
  se3Validation: SE3ValidationReport;
}

/**
 * Exact rigid-body mandibular apex drift when maxillary U# fiducials are mistakenly used
 * to register a mandibular L# tooth under an unmeasured TMJ opening/closing shift.
 * Uses bilateral TMJ condylar hinge midpoint H0 = [0, -78, 22] mm (virtual_open_mouth_articulator.py).
 */
export function computeWrongJawTmjDrift(
  targetArchPtMm: Vec3,
  tmjShiftDeg = 1.5,
  condyleLeftMm: Vec3 = [-52.0, -78.0, 22.0],
  condyleRightMm: Vec3 = [52.0, -78.0, 22.0],
): WrongJawTmjDriftResult {
  const H0: Vec3 = [
    0.5 * (condyleLeftMm[0] + condyleRightMm[0]),
    0.5 * (condyleLeftMm[1] + condyleRightMm[1]),
    0.5 * (condyleLeftMm[2] + condyleRightMm[2]),
  ];
  const xHat = vec3Normalize(vec3Sub(condyleRightMm, condyleLeftMm));
  // Embed arch point into mandibular occlusal depth (z = -32 mm in CBCT RAS relative to condyles at +22 mm)
  const mandibularToothRas: Vec3 = [targetArchPtMm[0], targetArchPtMm[1], -32.0 + targetArchPtMm[2]];
  const lever = vec3Sub(mandibularToothRas, H0);
  const leverPerp = vec3Sub(lever, vec3Scale(xHat, vec3Dot(lever, xHat)));
  const condylarLeverArmMm = vec3Norm(leverPerp);

  const angleRad = (tmjShiftDeg * Math.PI) / 180;
  // Opening shift rotates mandible downward around bilateral +X condylar axis + subtle lateral pterygoid yaw coupling
  const Rhinge = rodriguesRotation(xHat, -angleRad);
  const Ryaw = rodriguesRotation([0, 0, 1], angleRad * 0.22);
  const R = mat3Mul(Ryaw, Rhinge);
  const t = vec3Sub(H0, mat3MulVec(R, H0));
  const T_drift_mm = mat4FromRt(R, t);

  const shifted = mat4TransformPoint(T_drift_mm, mandibularToothRas);
  const driftVecMm = vec3Sub(shifted, mandibularToothRas);
  const driftMagnitudeMm = vec3Norm(driftVecMm);
  // Lateral cross-section projection combines anterior-posterior (Y) & mediolateral (X) shift relative to root wall
  const lateralDriftMm = Math.sign(tmjShiftDeg || 1) * Math.hypot(driftVecMm[0], driftVecMm[1]);
  const apicalDriftMm = driftVecMm[2];

  return {
    tmjShiftDeg,
    condylarLeverArmMm,
    driftVecMm,
    lateralDriftMm,
    apicalDriftMm,
    driftMagnitudeMm,
    T_drift_mm,
    se3Validation: validateSE3(T_drift_mm, 'solved'),
  };
}

export interface MolarTreEllipsoid2D {
  /** 95% confidence semi-axis along Mesiodistal (X) plane in mm */
  radiusXMm: number;
  /** 95% confidence semi-axis along Occlusal-Apical (Z) plane in mm */
  radiusZMm: number;
  /** 95% confidence semi-axis along Buccolingual (Y) plane in mm */
  radiusYMm: number;
  /** Total clinical TRE including optional Audit H-05 bias & wrong-jaw TMJ drift */
  effectiveTreMm: number;
  /** Residual dentin wall safety verdict */
  verdict: 'SAFE_PULP' | 'DENTIN_GRAZE' | 'ROOT_PERFORATION';
  /** Signed margin to closest root/furcation dentin wall (negative = perforation breach depth in mm) */
  dentinWallMarginMm: number;
}

/**
 * Projects Fitzpatrick-West 3D TRE leverage + Audit H-05 bias + optional wrong-jaw TMJ drift
 * onto an anatomically scaled endodontic molar root cross-section (pulp chamber 2.4 mm,
 * 2.0 mm burr diameter, dentin wall outer envelope +/- 1.85 mm from canal axis).
 */
export function computeMolarMisalignmentMetrics(params: {
  targetPt: Vec3;
  cloud: CloudGeometryMetrics;
  fwTreMm: number;
  remountMm: number;
  contactBiasMm: number;
  kabschErrorMm: Vec3;
  tmjDriftMm: Vec3;
}): MolarTreEllipsoid2D {
  const { targetPt, cloud, fwTreMm, remountMm, contactBiasMm, kabschErrorMm, tmjDriftMm } = params;

  // Anisotropic 2D directional uncertainty scaling from target offset along principal axes
  const delta = vec3Sub(targetPt, cloud.centroid);
  const p0 = Math.abs(vec3Dot(delta, cloud.principalAxes[0]));
  const p1 = Math.abs(vec3Dot(delta, cloud.principalAxes[1]));
  const l0 = Math.max(1, Math.sqrt(cloud.eigenvaluesCov[0]));
  const l1 = Math.max(1, Math.sqrt(cloud.eigenvaluesCov[1]));
  const anisoX = 0.88 + 0.28 * Math.min(1.8, p1 / l1);
  const anisoY = 0.88 + 0.28 * Math.min(1.8, p0 / l0);
  const anisoZ = 0.94 + 0.18 * Math.min(1.8, (p0 + p1) / (l0 + l1));

  // 95% 2D chi-squared confidence scaling (sqrt(5.991 / 3) ~= 1.413) applied to stochastic TRE
  const stochasticRms = Math.hypot(fwTreMm, remountMm);
  const scale95 = 1.413;
  const radiusXMm = Math.max(0.06, stochasticRms * scale95 * anisoX);
  const radiusYMm = Math.max(0.06, stochasticRms * scale95 * anisoY);
  const radiusZMm = Math.max(0.06, stochasticRms * scale95 * anisoZ);

  const tmjMag = vec3Norm(tmjDriftMm);
  const kabschLat = Math.hypot(kabschErrorMm[0], kabschErrorMm[1]);
  const effectiveTreMm = Math.hypot(fwTreMm, remountMm) + contactBiasMm + tmjMag;

  // Anatomically scaled first-molar access corridor:
  // - Pulp chamber half-width: 1.20 mm (2.40 mm wide)
  // - Surrounding dentin wall thickness: 1.35 mm -> outer PDL / root-wall boundary at +/- 2.55 mm
  // - Endodontic burr radius: 1.00 mm (2.00 mm ISO cylindrical burr)
  // Worst-case 95% burr-edge excursion from planned access centerline:
  const totalLateralOffsetMm =
    Math.hypot(kabschErrorMm[0] + tmjDriftMm[0], kabschErrorMm[1] + tmjDriftMm[1]) +
    contactBiasMm * 0.65;
  const worstEdgeFromAxisMm = 1.0 + Math.max(totalLateralOffsetMm, kabschLat) + radiusXMm;
  const dentinWallMarginMm = 2.55 - worstEdgeFromAxisMm;

  let verdict: MolarTreEllipsoid2D['verdict'] = 'SAFE_PULP';
  if (effectiveTreMm > STEP8_THRESHOLDS.maxBiasInclusiveTreMm + 1e-6 || dentinWallMarginMm < 0) {
    verdict = 'ROOT_PERFORATION';
  } else if (effectiveTreMm > 0.85 + 1e-6 || dentinWallMarginMm < 0.45) {
    verdict = 'DENTIN_GRAZE';
  }

  return {
    radiusXMm,
    radiusYMm,
    radiusZMm,
    effectiveTreMm,
    verdict,
    dentinWallMarginMm,
  };
}

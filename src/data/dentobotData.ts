import rawCoreMath from './coreMath.json';

export type CoreMathData = typeof rawCoreMath;
export const CORE_MATH: CoreMathData = rawCoreMath;

export type JointVector5 = [number, number, number, number, number];

export interface JointMeta {
  index: number;
  label: 'J1' | 'J2' | 'J3' | 'J4' | 'J5';
  name: string;
  semanticName: string;
  type: 'revolute' | 'prismatic';
  lowerSi: number;
  upperSi: number;
  lowerDisplay: number;
  upperDisplay: number;
  unitDisplay: 'deg' | 'mm';
  draftZeroSi: number;
  servoId: number;
  servoMode: number;
}

export const ACTIVE_JOINTS: JointMeta[] = CORE_MATH.kinematics.v31_serial_chain
  .filter((j): j is Extract<(typeof CORE_MATH.kinematics.v31_serial_chain)[number], { limits_si: object }> =>
    j.type === 'revolute' || j.type === 'prismatic'
  )
  .map((j, idx) => ({
    index: idx,
    label: j.label as JointMeta['label'],
    name: j.name,
    semanticName: j.semantic_name,
    type: j.type as 'revolute' | 'prismatic',
    lowerSi: j.limits_si.lower,
    upperSi: j.limits_si.upper,
    lowerDisplay: j.limits_display.lower,
    upperDisplay: j.limits_display.upper,
    unitDisplay: j.limits_display.unit as 'deg' | 'mm',
    draftZeroSi: j.draft_zero_si,
    servoId: j.servo_id,
    servoMode: j.servo_mode
  }));

export function formatJointDisplay(meta: JointMeta, valueSi: number): string {
  if (meta.type === 'revolute') {
    const deg = (valueSi * 180) / Math.PI;
    return `${deg >= 0 ? '+' : ''}${deg.toFixed(1)}°`;
  }
  const mm = valueSi * 1000;
  return `${mm >= 0 ? '+' : ''}${mm.toFixed(1)} mm`;
}

// ---------- Hardware Co-Design Profiles (v3.1 Frozen -> Housing -3 mm -> v3.2 Frustum) ----------

export type HardwareProfileId = 'v31_frozen' | 'v31_minus3mm' | 'v32_frustum';
export type BurrLengthPresetMm = 7 | 9 | 11;

export interface HardwareProfileMeta {
  id: HardwareProfileId;
  shortLabel: string;
  fullLabel: string;
  urdfProfileId: string;
  spindleRadiusStudio: number; // studio units (100 mm = 1.0)
  housingSummary: string;
}

export const HARDWARE_PROFILES: readonly HardwareProfileMeta[] = [
  {
    id: 'v31_frozen',
    shortLabel: 'v3.1 Frozen (18 Actuators)',
    fullLabel: 'DentoBot v3.1 Frozen CAD (pneumatic_spindle-Copy · 13.6 mm Ø)',
    urdfProfileId: 'dentobot-v3-actuators-assumed-20261124',
    spindleRadiusStudio: 0.068,
    housingSummary: 'Monolithic 13.6 mm Ø spindle housing · 18 actuator collision bodies'
  },
  {
    id: 'v31_minus3mm',
    shortLabel: 'v3.1 Housing −3 mm',
    fullLabel: 'Study Housing −3.0 mm Radial Slimming (20261203)',
    urdfProfileId: 'dentobot-v3-actuators-study-housing-minus3mm-20261203',
    spindleRadiusStudio: 0.038,
    housingSummary: '−3.0 mm radial housing collider reduction (+3.000 mm lip_slab headroom)'
  },
  {
    id: 'v32_frustum',
    shortLabel: 'v3.2 Tapered Frustum (6.2→4.5 mm)',
    fullLabel: 'DentoBot v3.2 Contra-Angle Frustum (aerotor_stem 6.2→4.5 mm + 12.5 mm head)',
    urdfProfileId: 'dentobot-v3p2-parametric-ee-frustum',
    spindleRadiusStudio: 0.0265,
    housingSummary: '95 mm tapered frustum stem (6.2→4.5 mm Ø) + 12.5×13.65 mm contra-angle head'
  }
] as const;

// ---------- Scenario Presets ----------

export type VerdictType = 'STANDBY' | 'PASS' | 'REFUSE' | 'UNLOCK';

export interface ScenarioPreset {
  id: string;
  shortLabel: string;
  title: string;
  fdi: string | null;
  toothLabel: string;
  jointsSi: JointVector5;
  jawOpeningMm: number;
  minClearanceMm: number;
  floorMm: number;
  verdict: VerdictType;
  badgeText: string;
  blockingPair: string | null;
  deficitMm: number | null;
  burrLengthMm: number;
  tiltNote: string;
  receiptId: string;
  drilledMm: string;
  narrative: string;
  calloutMetric: string;
}

const studyByFdi = Object.fromEntries(
  CORE_MATH.kinematics.precomputed_v31_poses.study_teeth_council_a1.map((t) => [t.fdi, t])
);

export const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    id: 'draft_zero',
    shortLabel: 'Home / Draft Zero',
    title: 'Mouth-Front Draft Zero (Safe Standby)',
    fdi: null,
    toothLabel: 'Mouth-Front Reference Pose',
    jointsSi: CORE_MATH.kinematics.precomputed_v31_poses.draft_zero.joints_si as JointVector5,
    jawOpeningMm: 40.0,
    minClearanceMm: 4.82,
    floorMm: 1.0,
    verdict: 'STANDBY',
    badgeText: 'SAFE STANDBY · TORQUE OFF',
    blockingPair: null,
    deficitMm: null,
    burrLengthMm: 7.0,
    tiltNote: 'Forehead seat 50.6 mm normal standoff (+10° yaw)',
    receiptId: 'dentobot-v3-actuators-assumed-20261124',
    drilledMm: '0.00 mm (Sim-Only)',
    narrative:
      'Canonical mouth-front start pose (-88°, -50 mm, -44 mm, +103°, +38°) with all 18 v3.1 actuator & transmission collision bodies active.',
    calloutMetric: '5-DOF R-P-P-R-R · 30 URDF Links'
  },
  {
    id: 'fdi_11',
    shortLabel: 'FDI 11 · GUARD PASS',
    title: 'FDI 11 — Upper Right Central Incisor (GUARD-RESMOKE-03 PASS)',
    fdi: '11',
    toothLabel: 'Upper Right Central Incisor',
    jointsSi: studyByFdi['11'].joints_si as JointVector5,
    jawOpeningMm: 40.0,
    minClearanceMm: 1.673,
    floorMm: 1.0,
    verdict: 'PASS',
    badgeText: 'GUARD-RESMOKE-03 PASS · p50 40.4 ms',
    blockingPair: null,
    deficitMm: null,
    burrLengthMm: 11.0,
    tiltNote: '11.0 mm upper-central burr clears crown collet (7 mm CAD burr truncates at 6.25/10.21 mm)',
    receiptId: 'GUARD-RESMOKE-03 · 342/342 checks',
    drilledMm: '10.21 mm (Sim Verified)',
    narrative:
      'Certified-far AABB + swept-segment bisection proves 342/342 checks pass with 0 false refusals at 40.4 ms median latency (58.6 ms p95).',
    calloutMetric: '1.673 mm Pre-Entry Clearance · 0 False Refusals'
  },
  {
    id: 'fdi_31',
    shortLabel: 'FDI 31 · 0.088 mm Refusal',
    title: 'FDI 31 — The 0.088 mm Honest Fail-Closed Refusal',
    fdi: '31',
    toothLabel: 'Lower Left Central Incisor',
    jointsSi: studyByFdi['31'].joints_si as JointVector5,
    jawOpeningMm: 40.0,
    minClearanceMm: 0.088,
    floorMm: 1.0,
    verdict: 'REFUSE',
    badgeText: 'FAIL-CLOSED REFUSAL · 0.088 mm < 1.000 mm',
    blockingPair: 'pneumatic_spindle-Copy ↔ dentobot_mouth_barrier_lip_slab',
    deficitMm: 0.912,
    burrLengthMm: 7.0,
    tiltNote: '55 evaluated, 0 survivors, 44 blocked at Home · 0.088 mm min clearance (0.912 mm below 1.000 mm floor)',
    receiptId: 'V31-STEP6-PASS-31-20261126T113115Z',
    drilledMm: '0.00 mm (LOCKED)',
    narrative:
      'The centerpiece of DentoBot safety: instead of hiding collision meshes or relaxing thresholds, the C++ guard measures 0.088 mm spindle-to-lip-slab clearance (0.912 mm deficit below the 1.000 mm floor) at 40.0 mm opening and locks out motion fail-closed.',
    calloutMetric: '0.088 mm Min Clr (0.912 mm Deficit) · 0/55 Survivors'
  },
  {
    id: 'fdi_34',
    shortLabel: 'FDI 34 · 10° Mesial Tilt',
    title: 'FDI 34 — Lower Left First Premolar (10° Mesial Tilt + Lockout)',
    fdi: '34',
    toothLabel: 'Lower Left First Premolar',
    jointsSi: studyByFdi['34'].joints_si as JointVector5,
    jawOpeningMm: 40.0,
    minClearanceMm: 0.088,
    floorMm: 1.0,
    verdict: 'REFUSE',
    badgeText: 'FAIL-CLOSED LOCKOUT · fast_tier_empty',
    blockingPair: 'pneumatic_spindle-Copy ↔ dentobot_mouth_barrier_lip_slab',
    deficitMm: 0.912,
    burrLengthMm: 7.0,
    tiltNote: '10.0° mesial tilt fallback preset · 0.088 mm min clearance (0.912 mm deficit) · 50 blocked at Home, 5 unreachable',
    receiptId: 'V31-STEP6-FAIL-34-20261126T121021Z',
    drilledMm: '0.00 mm (planner_executed: false)',
    narrative:
      'Native lockout proof: 0.088 mm min clearance (0.912 mm below 1.000 mm floor) triggers fast_tier_empty before ROS motion, preserving 33/33 scene nodes and recording joint_path: false.',
    calloutMetric: '0.088 mm Min Clr (0.912 mm Deficit) · 50 Blocked'
  },
  {
    id: 'w744_unlock',
    shortLabel: 'W7.44 · 45.0 mm Unlock',
    title: 'W7.44 Hardware Feedback Loop — 45.0 mm Opening Unlock (FDI 42 / 34 / 44)',
    fdi: '42',
    toothLabel: 'Lower Right Lateral Incisor (W7.44 Study)',
    jointsSi: studyByFdi['42'].joints_si as JointVector5,
    jawOpeningMm: 45.0,
    minClearanceMm: 1.791,
    floorMm: 1.0,
    verdict: 'UNLOCK',
    badgeText: 'W7.44 STUDY UNLOCK · 28 CLEAN SURVIVORS',
    blockingPair: null,
    deficitMm: null,
    burrLengthMm: 7.0,
    tiltNote: 'Offline advisor study only (clinical default locked at 40.0 mm; 46.0 mm hard ceiling)',
    receiptId: 'W7.44-STUDY-45MM · FDI 42 (28) / 34 (12) / 44 (12)',
    drilledMm: '6.00 / 6.00 mm (7.0 mm Corridor)',
    narrative:
      'Software-to-hardware feedback loop: increasing jaw opening from 40.0 mm to 45.0 mm clears the lip_slab bottleneck across FDI 42 (28 survivors, 1.791 mm), FDI 34 (12 survivors, 1.156 mm), and FDI 44 (12 survivors, 1.565 mm).',
    calloutMetric: '52 Total Survivors Unlocked Across 3 Lower Teeth'
  }
];

export const EXTRA_STUDY_SCENARIOS: ScenarioPreset[] = [
  {
    id: 'fdi_14',
    shortLabel: 'FDI 14 · Upper Premolar',
    title: 'FDI 14 — Upper Right First Premolar (0.780 mm Min Clr · 0.220 mm Deficit)',
    fdi: '14',
    toothLabel: 'Upper Right First Premolar',
    jointsSi: studyByFdi['14'].joints_si as JointVector5,
    jawOpeningMm: 40.0,
    minClearanceMm: 0.78,
    floorMm: 1.0,
    verdict: 'REFUSE',
    badgeText: 'FAIL-CLOSED REFUSAL · 0.780 mm < 1.000 mm (0.220 mm DEFICIT)',
    blockingPair: 'pneumatic_spindle-Copy ↔ dentobot_mouth_barrier_lip_slab',
    deficitMm: 0.22,
    burrLengthMm: 9.0,
    tiltNote: '46 blocked / 9 unreachable at 40.0 mm · motivates v3.2 frustum / housing-minus3mm study',
    receiptId: 'GOLDEN-V4-STEP6-FDI14 · 0.000000 mm parity',
    drilledMm: '0.00 mm (LOCKED)',
    narrative:
      'Upper posterior premolar benchmark: spindle housing reaches 0.780 mm min clearance to lip_slab at pre_entry (0.220 mm deficit below the 1.000 mm floor, +14 target-tooth hits), driving the v3.2 frustum housing redesign.',
    calloutMetric: '0.780 mm Min Clr (0.220 mm Deficit) · 46 Blocked'
  },
  {
    id: 'fdi_11_40mm',
    shortLabel: 'FDI 11 · 40 mm (7 mm Burr)',
    title: 'FDI 11 — Frozen 40.0 mm Clinical Policy (7.0 mm Short-Burr Collet Refusal)',
    fdi: '11',
    toothLabel: 'Upper Right Central Incisor (Frozen 7 mm Burr)',
    jointsSi: studyByFdi['11'].joints_si as JointVector5,
    jawOpeningMm: 40.0,
    minClearanceMm: 0.42,
    floorMm: 1.0,
    verdict: 'REFUSE',
    badgeText: 'FAIL-CLOSED REFUSAL · 7 mm SHORT-BURR COLLET HIT',
    blockingPair: 'pneumatic_spindle-Copy (collet) ↔ crown_fdi_11 (6.25 / 10.21 mm)',
    deficitMm: 0.58,
    burrLengthMm: 7.0,
    tiltNote: 'Clears Home/Entry (1.275 mm), then 7.0 mm CAD burr lets collet breach 1.000 mm floor at 6.25 / 10.21 mm depth',
    receiptId: 'GOLDEN-V4-STEP6-FDI11-7MM · 16 blocked / 39 unreach.',
    drilledMm: '0.00 mm (LOCKED)',
    narrative:
      'With the frozen 7.0 mm CAD burr at 40.0 mm opening, FDI 11 clears lip_slab at Home (1.275 mm) but spindle collet hits the crown at 6.25 / 10.21 mm (0.420 mm min clearance, 0.580 mm deficit). Switching to the 11 mm burr unlocks GUARD-RESMOKE-03 PASS.',
    calloutMetric: '0.420 mm Min Clr (0.580 mm Deficit) · Needs 11 mm Burr'
  },
  {
    id: 'fdi_31_w744',
    shortLabel: 'FDI 31 · W7.44 45 mm',
    title: 'FDI 31 — W7.44 45.0 mm Study (Clears lip_slab to 1.812 mm · Isolates 9 mm Burr)',
    fdi: '31',
    toothLabel: 'Lower Left Central Incisor (W7.44 45 mm Study)',
    jointsSi: studyByFdi['31'].joints_si as JointVector5,
    jawOpeningMm: 45.0,
    minClearanceMm: 1.812,
    floorMm: 1.0,
    verdict: 'REFUSE',
    badgeText: 'LIP-SLAB CLEARED (1.812 mm) · 7 mm COLLET ISOLATED',
    blockingPair: 'pneumatic_spindle-Copy (collet) ↔ crown_fdi_31 (6.75 / 8.31 mm · 9 mm burr req.)',
    deficitMm: null,
    burrLengthMm: 7.0,
    tiltNote: '45.0 mm clears Home & Pre-Entry (1.812 mm), isolating 7 mm short-burr collet truncation → switch to 9 mm burr!',
    receiptId: 'W7.44-STUDY-45MM · FDI 31 (Isolates 9 mm Burr)',
    drilledMm: '0.00 mm (Switch to 9 mm Burr)',
    narrative:
      'At 45.0 mm W7.44 opening, FDI 31 clears lip_slab cleanly at Home & Pre-Entry (1.812 mm), isolating the remaining 7.0 mm short-burr collet contact at 6.75 / 8.31 mm. Select the 9 mm burr above to complete the unlock!',
    calloutMetric: '1.812 mm Lip-Slab Clr · Switch 7→9 mm Burr to Pass'
  },
  {
    id: 'fdi_42_40mm',
    shortLabel: 'FDI 42 · 40 mm Refusal',
    title: 'FDI 42 — Lower Right Lateral Incisor (Frozen 40.0 mm Fail-Closed Refusal)',
    fdi: '42',
    toothLabel: 'Lower Right Lateral Incisor (40.0 mm Locked)',
    jointsSi: studyByFdi['42'].joints_si as JointVector5,
    jawOpeningMm: 40.0,
    minClearanceMm: 0.088,
    floorMm: 1.0,
    verdict: 'REFUSE',
    badgeText: 'FAIL-CLOSED REFUSAL · 0.088 mm < 1.000 mm',
    blockingPair: 'pneumatic_spindle-Copy ↔ dentobot_mouth_barrier_lip_slab',
    deficitMm: 0.912,
    burrLengthMm: 7.0,
    tiltNote: '52 blocked at Home, 3 unreachable at 40.0 mm · 0.088 mm min clearance (0.912 mm below 1.000 mm floor)',
    receiptId: 'GOLDEN-V4-STEP6-FDI42-40MM · 0/55 survivors',
    drilledMm: '0.00 mm (LOCKED)',
    narrative:
      'At locked 40.0 mm clinical opening, FDI 42 reaches 0.088 mm min clearance to lip_slab at Home (0.912 mm deficit below the 1.000 mm floor; 52 blocked at Home, 3 unreachable). Unlocks 28 clean survivors at 45.0 mm or with v3.2 Frustum.',
    calloutMetric: '0.088 mm Min Clr (0.912 mm Deficit) · 0/55 Survivors'
  },
  {
    id: 'fdi_44_40mm',
    shortLabel: 'FDI 44 · 40 mm Refusal',
    title: 'FDI 44 — Lower Right First Premolar (Frozen 40.0 mm Fail-Closed Refusal)',
    fdi: '44',
    toothLabel: 'Lower Right First Premolar (40.0 mm Locked)',
    jointsSi: studyByFdi['44'].joints_si as JointVector5,
    jawOpeningMm: 40.0,
    minClearanceMm: 0.088,
    floorMm: 1.0,
    verdict: 'REFUSE',
    badgeText: 'FAIL-CLOSED REFUSAL · 0.088 mm < 1.000 mm',
    blockingPair: 'pneumatic_spindle-Copy ↔ dentobot_mouth_barrier_lip_slab',
    deficitMm: 0.912,
    burrLengthMm: 7.0,
    tiltNote: '10.0° mesial tilt · 52 blocked at Home, 3 unreachable at 40.0 mm · 0.088 mm min clearance (0.912 mm deficit)',
    receiptId: 'GOLDEN-V4-STEP6-FDI44-40MM · 0/55 survivors',
    drilledMm: '0.00 mm (LOCKED)',
    narrative:
      'At locked 40.0 mm clinical opening, FDI 44 (10° mesial tilt) reaches 0.088 mm min clearance to lip_slab at Home (0.912 mm deficit below the 1.000 mm floor; 52 blocked at Home, 3 unreachable). Unlocks 12 survivors at 45.0 mm or with v3.2 Frustum.',
    calloutMetric: '0.088 mm Min Clr (0.912 mm Deficit) · 0/55 Survivors'
  },
  {
    id: 'fdi_42',
    shortLabel: 'FDI 42 · Lower Incisor',
    title: 'FDI 42 — Lower Right Lateral Incisor (W7.44 45.0 mm Unlock: 28 Survivors)',
    fdi: '42',
    toothLabel: 'Lower Right Lateral Incisor',
    jointsSi: studyByFdi['42'].joints_si as JointVector5,
    jawOpeningMm: 45.0,
    minClearanceMm: 1.791,
    floorMm: 1.0,
    verdict: 'UNLOCK',
    badgeText: 'W7.44 STUDY UNLOCK · 1.791 mm (28 SURVIVORS)',
    blockingPair: null,
    deficitMm: null,
    burrLengthMm: 7.0,
    tiltNote: 'Refused at 40.0 mm (0.088 mm min clr / 0.912 mm deficit); unlocked at 45.0 mm (7.0 mm corridor)',
    receiptId: 'W7.44-STUDY-45MM · FDI 42 (28 survivors)',
    drilledMm: '6.00 / 6.00 mm (Sim Verified)',
    narrative:
      'At locked 40.0 mm opening FDI 42 is refused at Home (0.088 mm min clearance, 0.912 mm below 1.000 mm floor); at 45.0 mm W7.44 study opening it achieves 28 clean PASS survivors with 1.791 mm min clearance.',
    calloutMetric: '1.791 mm Clearance @ 45.0 mm · 28 Survivors'
  },
  {
    id: 'fdi_44',
    shortLabel: 'FDI 44 · Lower Premolar',
    title: 'FDI 44 — Lower Right First Premolar (10° Tilt · W7.44 Unlock: 12 Survivors)',
    fdi: '44',
    toothLabel: 'Lower Right First Premolar',
    jointsSi: studyByFdi['44'].joints_si as JointVector5,
    jawOpeningMm: 45.0,
    minClearanceMm: 1.565,
    floorMm: 1.0,
    verdict: 'UNLOCK',
    badgeText: 'W7.44 STUDY UNLOCK · 1.565 mm (12 SURVIVORS)',
    blockingPair: null,
    deficitMm: null,
    burrLengthMm: 7.0,
    tiltNote: '10.0° mesial tilt fallback · refused at 40.0 mm (0.088 mm min clr / 0.912 mm deficit), unlocked at 45.0 mm',
    receiptId: 'W7.44-STUDY-45MM · FDI 44 (12 survivors)',
    drilledMm: '6.16 / 6.16 mm (Sim Verified)',
    narrative:
      'Lower right first premolar with 10.0° mesial tilt: refused fail-closed at 40.0 mm (0.088 mm min clearance, 0.912 mm deficit), then unlocked at 45.0 mm with 12 clean PASS survivors and 1.565 mm min clearance.',
    calloutMetric: '1.565 mm Clearance @ 45.0 mm · 12 Survivors'
  },
  {
    id: 'fdi_34_w744',
    shortLabel: 'FDI 34 · W7.44 45 mm',
    title: 'FDI 34 — Lower Left First Premolar (W7.44 45.0 mm Unlock: 12 Survivors)',
    fdi: '34',
    toothLabel: 'Lower Left First Premolar (W7.44 Study)',
    jointsSi: studyByFdi['34'].joints_si as JointVector5,
    jawOpeningMm: 45.0,
    minClearanceMm: 1.156,
    floorMm: 1.0,
    verdict: 'UNLOCK',
    badgeText: 'W7.44 STUDY UNLOCK · 1.156 mm (12 SURVIVORS)',
    blockingPair: null,
    deficitMm: null,
    burrLengthMm: 7.0,
    tiltNote: '10.0° mesial tilt · refused at 40.0 mm (0.088 mm min clr / 0.912 mm deficit), unlocked at 45.0 mm (2.0 mm corridor)',
    receiptId: 'W7.44-STUDY-45MM · FDI 34 (12 survivors)',
    drilledMm: '6.29 / 6.29 mm (Sim Verified)',
    narrative:
      'Lower left first premolar with 10.0° mesial tilt: refused fail-closed at 40.0 mm (0.088 mm min clearance, 0.912 mm deficit), then unlocked at 45.0 mm W7.44 study opening with 12 clean PASS survivors and 1.156 mm min clearance.',
    calloutMetric: '1.156 mm Clearance @ 45.0 mm · 12 Survivors'
  },
  {
    id: 'fdi_44_w744',
    shortLabel: 'FDI 44 · W7.44 45 mm',
    title: 'FDI 44 — Lower Right First Premolar (W7.44 45.0 mm Unlock: 12 Survivors)',
    fdi: '44',
    toothLabel: 'Lower Right First Premolar (W7.44 Study)',
    jointsSi: studyByFdi['44'].joints_si as JointVector5,
    jawOpeningMm: 45.0,
    minClearanceMm: 1.565,
    floorMm: 1.0,
    verdict: 'UNLOCK',
    badgeText: 'W7.44 STUDY UNLOCK · 1.565 mm (12 SURVIVORS)',
    blockingPair: null,
    deficitMm: null,
    burrLengthMm: 7.0,
    tiltNote: '10.0° mesial tilt · refused at 40.0 mm (0.088 mm min clr / 0.912 mm deficit), unlocked at 45.0 mm (2.5 mm corridor)',
    receiptId: 'W7.44-STUDY-45MM · FDI 44 (12 survivors)',
    drilledMm: '6.16 / 6.16 mm (Sim Verified)',
    narrative:
      'Lower right first premolar with 10.0° mesial tilt: refused fail-closed at 40.0 mm (0.088 mm min clearance, 0.912 mm deficit), then unlocked at 45.0 mm W7.44 study opening with 12 clean PASS survivors and 1.565 mm min clearance.',
    calloutMetric: '1.565 mm Clearance @ 45.0 mm · 12 Survivors'
  }
];

export const ALL_SCENARIO_PRESETS: ScenarioPreset[] = [
  ...SCENARIO_PRESETS,
  ...EXTRA_STUDY_SCENARIOS
];

export function findScenarioPreset(id: string): ScenarioPreset {
  const norm = id.trim().toLowerCase();
  return ALL_SCENARIO_PRESETS.find((p) => p.id === norm) ?? SCENARIO_PRESETS[2];
}

export interface StudyToothMarker {
  fdi: string;
  label: string;
  jaw: 'upper' | 'lower';
  tcpBaseMm: [number, number, number];
  burrAxisUnit: [number, number, number];
  jointsSi: JointVector5;
  burrLengthMm: number;
  nominalClearanceMm: number;
  preEntryClearanceMm: number;
  leverArmMm: number;
  verdict40: string;
  mechanism40: string;
  w744Study45: string;
  w744Pass: boolean;
  w744MinClearanceMm: number | null;
  presetId: string;
  presetId40: string;
  presetId45: string;
}

export const STUDY_TEETH_DATA: StudyToothMarker[] = [
  {
    fdi: '11',
    label: 'Upper right central incisor',
    jaw: 'upper',
    tcpBaseMm: studyByFdi['11'].tcp_base_mm as [number, number, number],
    burrAxisUnit: studyByFdi['11'].burr_axis_unit as [number, number, number],
    jointsSi: studyByFdi['11'].joints_si as JointVector5,
    burrLengthMm: 11.0,
    nominalClearanceMm: 2.8224,
    preEntryClearanceMm: 1.6725,
    leverArmMm: 163.85,
    verdict40: 'Refused (16 blocked / 39 unreach.)',
    mechanism40: 'Clears Home/Entry (1.275 mm), then 7.0 mm short burr lets collet breach floor (0.420 mm clr / 0.580 mm deficit at 6.25/10.21 mm)',
    w744Study45: 'GUARD-RESMOKE-03 Lock+Plunge PASS (p50 40.4 ms, 342/342 checks); 11 mm burr fixes short-burr collet',
    w744Pass: true,
    w744MinClearanceMm: 1.673,
    presetId: 'fdi_11',
    presetId40: 'fdi_11_40mm',
    presetId45: 'fdi_11'
  },
  {
    fdi: '14',
    label: 'Upper right first premolar',
    jaw: 'upper',
    tcpBaseMm: studyByFdi['14'].tcp_base_mm as [number, number, number],
    burrAxisUnit: studyByFdi['14'].burr_axis_unit as [number, number, number],
    jointsSi: studyByFdi['14'].joints_si as JointVector5,
    burrLengthMm: 9.0,
    nominalClearanceMm: 2.2174,
    preEntryClearanceMm: 1.0711,
    leverArmMm: 165.67,
    verdict40: 'Refused (46 blocked / 9 unreach.)',
    mechanism40: 'Spindle housing reaches 0.780 mm min clearance to lip_slab at pre_entry (0.220 mm deficit below 1.000 mm floor; +14 tooth hits)',
    w744Study45: 'Requires longer burr / housing clearance redesign (study-housing-minus3mm / v3.2 frustum profile)',
    w744Pass: false,
    w744MinClearanceMm: null,
    presetId: 'fdi_14',
    presetId40: 'fdi_14',
    presetId45: 'fdi_14'
  },
  {
    fdi: '31',
    label: 'Lower left central incisor',
    jaw: 'lower',
    tcpBaseMm: studyByFdi['31'].tcp_base_mm as [number, number, number],
    burrAxisUnit: studyByFdi['31'].burr_axis_unit as [number, number, number],
    jointsSi: studyByFdi['31'].joints_si as JointVector5,
    burrLengthMm: 9.0,
    nominalClearanceMm: 1.9011,
    preEntryClearanceMm: 1.8269,
    leverArmMm: 160.26,
    verdict40: 'Refused (44 Home / 11 other)',
    mechanism40: 'Spindle housing reaches 0.088 mm min clearance to lip_slab at Home (0.912 mm deficit below 1.000 mm floor; V31-STEP6-PASS-31)',
    w744Study45: 'Clears Home & Pre-Entry (1.812 mm), then hits 7 mm short-burr collet (6.75 / 8.31 mm) → needs 9 mm burr',
    w744Pass: false,
    w744MinClearanceMm: 1.812,
    presetId: 'fdi_31',
    presetId40: 'fdi_31',
    presetId45: 'fdi_31_w744'
  },
  {
    fdi: '34',
    label: 'Lower left first premolar',
    jaw: 'lower',
    tcpBaseMm: studyByFdi['34'].tcp_base_mm as [number, number, number],
    burrAxisUnit: studyByFdi['34'].burr_axis_unit as [number, number, number],
    jointsSi: studyByFdi['34'].joints_si as JointVector5,
    burrLengthMm: 7.0,
    nominalClearanceMm: 2.3367,
    preEntryClearanceMm: 0.3591,
    leverArmMm: 140.31,
    verdict40: 'Refused (50 Home / 5 unreach.)',
    mechanism40: 'Spindle housing reaches 0.088 mm min clearance to lip_slab at Home (0.912 mm deficit below 1.000 mm floor; fast_tier_empty)',
    w744Study45: '12 clean PASS survivors (min_clr 1.156 mm, 2.0 mm corridor, 6.29 / 6.29 mm)',
    w744Pass: true,
    w744MinClearanceMm: 1.156,
    presetId: 'fdi_34',
    presetId40: 'fdi_34',
    presetId45: 'fdi_34_w744'
  },
  {
    fdi: '42',
    label: 'Lower right lateral incisor',
    jaw: 'lower',
    tcpBaseMm: studyByFdi['42'].tcp_base_mm as [number, number, number],
    burrAxisUnit: studyByFdi['42'].burr_axis_unit as [number, number, number],
    jointsSi: studyByFdi['42'].joints_si as JointVector5,
    burrLengthMm: 7.0,
    nominalClearanceMm: 2.1376,
    preEntryClearanceMm: 1.8162,
    leverArmMm: 138.14,
    verdict40: 'Refused (52 Home / 3 unreach.)',
    mechanism40: 'Spindle housing reaches 0.088 mm min clearance to lip_slab at Home (0.912 mm deficit below 1.000 mm floor; J5 yaw < 1.000 mm past +2.5°)',
    w744Study45: '28 clean PASS survivors (min_clr 1.791 mm, 7.0 mm corridor, 6.00 / 6.00 mm)',
    w744Pass: true,
    w744MinClearanceMm: 1.791,
    presetId: 'fdi_42',
    presetId40: 'fdi_42_40mm',
    presetId45: 'w744_unlock'
  },
  {
    fdi: '44',
    label: 'Lower right first premolar',
    jaw: 'lower',
    tcpBaseMm: studyByFdi['44'].tcp_base_mm as [number, number, number],
    burrAxisUnit: studyByFdi['44'].burr_axis_unit as [number, number, number],
    jointsSi: studyByFdi['44'].joints_si as JointVector5,
    burrLengthMm: 7.0,
    nominalClearanceMm: 2.763,
    preEntryClearanceMm: 1.2504,
    leverArmMm: 162.45,
    verdict40: 'Refused (52 Home / 3 unreach.)',
    mechanism40: 'Spindle housing reaches 0.088 mm min clearance to lip_slab at Home (0.912 mm deficit below 1.000 mm floor)',
    w744Study45: '12 clean PASS survivors (min_clr 1.565 mm, 2.5 mm corridor, 6.16 / 6.16 mm)',
    w744Pass: true,
    w744MinClearanceMm: 1.565,
    presetId: 'fdi_44',
    presetId40: 'fdi_44_40mm',
    presetId45: 'fdi_44_w744'
  }
];

// ---------- Act 1: Iceberg Metrics & Commit Velocity ----------

export interface IcebergMetric {
  id: string;
  value: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  label: string;
  sublabel: string;
  accent: 'cyan' | 'emerald' | 'amber' | 'crimson';
}

export const ICEBERG_METRICS: IcebergMetric[] = [
  {
    id: 'commits',
    value: 3882,
    label: 'Git Commits',
    sublabel: '24 Jul – 10 Dec 2026 (~4.5 mo)',
    accent: 'cyan'
  },
  {
    id: 'loc',
    value: 797436,
    label: 'Executable LOC',
    sublabel: '1,045,389 total tracked lines · 3,256 files',
    accent: 'cyan'
  },
  {
    id: 'tests',
    value: 11288,
    label: 'Automated Tests',
    sublabel: '11,132 Python + 156 C++ GoogleTests',
    accent: 'emerald'
  },
  {
    id: 'latency',
    value: 40.4,
    decimals: 1,
    suffix: ' ms',
    label: 'C++ Guard p50 Latency',
    sublabel: 'p95 58.6 ms · 342/342 checks · 0 false refusals',
    accent: 'emerald'
  },
  {
    id: 'floor',
    value: 0.088,
    decimals: 3,
    suffix: ' mm',
    label: 'Honest Refusal Precision',
    sublabel: 'Fail-closed against immutable 1.000 mm floor',
    accent: 'crimson'
  }
];

export const COMMIT_VELOCITY = [
  { month: 'Jul', commits: 12 },
  { month: 'Aug', commits: 50 },
  { month: 'Sep', commits: 117 },
  { month: 'Oct', commits: 1720 },
  { month: 'Nov', commits: 1235 },
  { month: 'Dec 1–10', commits: 748 }
];

export const SUBSYSTEM_FOOTPRINT = [
  { name: 'Testing & Verification', lines: 399142, files: 916, color: '#34D399' },
  { name: 'DENTOWorkflow (328 modules)', lines: 298521, files: 414, color: '#38BDF8' },
  { name: 'Workspace & 50-CBCT Proof', lines: 260282, files: 1384, color: '#818CF8' },
  { name: 'Hardware HAL & C0–C11', lines: 37520, files: 161, color: '#F59E0B' },
  { name: 'Profiles + C++ MoveIt Guard', lines: 24343, files: 219, color: '#FB7185' }
];

// ---------- Act 2: End-to-End Clinical Pipeline (Steps 0–10 + Post) ----------

export interface WorkflowStep {
  step: string;
  shortTitle: string;
  fullTitle: string;
  clinicianStage: string;
  modules: string[];
  inputs: string;
  mathGates: string[];
  failureGuard: string;
  highlightBadge: string;
}

export const CLINICAL_WORKFLOW_STEPS: WorkflowStep[] = [
  {
    step: '0',
    shortTitle: 'Case',
    fullTitle: '0 · Sealed .dentocase Archive & Library',
    clinicianStage: '1 · Case Open',
    modules: ['DENTOCaseBundle.py', 'dentobot_case/'],
    inputs: 'Versioned .dentocase (v3.0/v4.0/v4.1) with case.mrb, manifest.json & checksums.sha256',
    mathGates: ['SHA-256 tamper verification on load', 'Cross-profile v3.1/v1 overwrite guard'],
    failureGuard: 'Refuses tampered archives or legacy pre-18-Sep-2026 jaw-opening formats before scene load.',
    highlightBadge: 'SHA-256 Sealed'
  },
  {
    step: '1',
    shortTitle: 'CBCT Scan',
    fullTitle: '1 · Patient CBCT Volume & MPR Context',
    clinicianStage: '2 · CBCT & Targets',
    modules: ['widget_scan_context.py', 'cbct_display_policy.py'],
    inputs: 'Patient CBCT DICOM / NIfTI volume in canonical RAS (+X Right, +Y Anterior, +Z Superior, mm)',
    mathGates: ['Voxel spacing & RAS orientation audit', 'Explicit scan-context lock'],
    failureGuard: 'Prevents stale volume swaps from silently invalidating downstream tooth segmentations.',
    highlightBadge: 'RAS mm Lock'
  },
  {
    step: '2',
    shortTitle: '60-Label AI',
    fullTitle: '2A/2B/2C · Isolated TotalSegmentator & Clinician Review',
    clinicianStage: '2 · CBCT & Targets',
    modules: ['widget_segmentation.py', 'dentobot_inference/segmentation.py'],
    inputs: 'CBCT volume dispatched to isolated external Linux PyTorch venv (cuda:0 or explicit cpu)',
    mathGates: ['TotalSegmentator 2.16 tasks 298 → 115 → 113 (60 labels)', 'Cache-only weight guard (zero runtime downloads)'],
    failureGuard: 'Zero AI libs inside Slicer; explicit --device contract; clinician 2B Reviewed sign-off mandatory.',
    highlightBadge: '60 Labels · 2B Gate'
  },
  {
    step: '3',
    shortTitle: 'TMJ 40 mm',
    fullTitle: '3 · Virtual Bilateral TMJ Mouth Opening',
    clinicianStage: '2 · CBCT & Targets',
    modules: ['case_foundation_opening_preview.py', 'cbct_opening_policy.py'],
    inputs: 'Closed-mouth mandible mesh rotated around bilateral TMJ hinge axis',
    mathGates: ['Locked clinical default: 40.0 mm incisor gap', 'Hard production ceiling: 46.0 mm (preview 20–60 mm)'],
    failureGuard: 'Uncommitted preview blocks Step 4A; switching to 2D-only auto-discards preview to stop double-mandible ghosting.',
    highlightBadge: '40.0 mm Locked'
  },
  {
    step: '4',
    shortTitle: 'C_traj Gate',
    fullTitle: '4A/4B · Zero-Click Auto-Trajectory & Support Arch',
    clinicianStage: '2 · CBCT & Targets',
    modules: ['DENTOAutoTrajectory.py', 'DENTOTrajectoryGeometry.py', 'DENTOEntryHeight.py'],
    inputs: 'Target FDI tooth, pulp status (P●/P○/P?), PCA axis tilt × azimuth fan (up to 6 trajectories/tooth)',
    mathGates: [
      'C_traj = min(C_seg, C_path, C_plan) — GREEN ≥ 0.80, AMBER ≥ 0.50, RED < 0.50',
      'Locked 90° TCP constant (DC-7=A)'
    ],
    failureGuard: 'Hard-Red gate blocks auto-accept if clearance < 1.000 mm, critical nerve/sinus violated, or opening > 40.0 mm.',
    highlightBadge: 'C_traj Hard-Red'
  },
  {
    step: '5',
    shortTitle: 'Fiducials',
    fullTitle: '5A/5B/5C · Dual-Jaw Composite Fiducials & STL Template',
    clinicianStage: '3 · Simulation Studio',
    modules: ['widget_step5_fiducials.py', 'DENTOTemplateGeometry.py', 'DENTOGuideGeometry.py'],
    inputs: 'Per-jaw U# / L# 1.0 mm composite spheres with opt-in 3.0 mm ROI CBCT HU-centroid snap',
    mathGates: ['3D spread-point geometry advisor', 'Shared Step8RegistrationSession JSON persistence (zero drift)'],
    failureGuard: 'Final Geometry Verification enforces zero FAIL rows before STL export; 5C stays independent of optional template.',
    highlightBadge: '1.0 mm U#/L# Spheres'
  },
  {
    step: '6',
    shortTitle: 'FCL + C++ Guard',
    fullTitle: '6A Fast Screen → 6B Guarded Production MoveIt Plan',
    clinicianStage: '3 · Simulation Studio',
    modules: ['DENTOStep6Planning.py', 'feasibility_advisor.py', 'collision_guard.cpp'],
    inputs: 'Forehead Base (50.6 mm standoff), immutable SHA-256 task snapshot, 18 actuator collision bodies',
    mathGates: [
      'Immutable ≥ 1.000 mm clearance floor + 1.0 mm MoveIt robot padding',
      'Certified-far AABB + swept-segment bisection (1 mm tool / 2 mm housing)'
    ],
    failureGuard: '6A never grants motion authority; zero survivors keeps Accept & Drill Preview permanently disabled (0 mm drilled).',
    highlightBadge: 'p50 40.4 ms Guard'
  },
  {
    step: '7',
    shortTitle: '4-View & 7B',
    fullTitle: '7A 4-View Drill Preview & 7B Failure Review Forensics',
    clinicianStage: '4 · Preview & Guarded Plan',
    modules: ['widget_step6_drill_preview.py', 'widget_step6_stage_7b.py', 'failure_panel_diagnostics.py'],
    inputs: 'Passing 6-step guarded sequence (7A) or quarantined refusal evidence (7B)',
    mathGates: ['4 synchronized 3D views (0.5x–8x playback)', '7B ghost pose + First Contact / Worst jump + exact deficit mm'],
    failureGuard: 'Diagnostic-only isolation: 7B can NEVER unlock Accept, Play, or hardware execution.',
    highlightBadge: 'Quarantined 7B'
  },
  {
    step: '8',
    shortTitle: 'Kabsch TRE',
    fullTitle: '8A Dual-Jaw Kabsch Registration & 8B Kinematics Sim',
    clinicianStage: '5 · Registration',
    modules: ['widget_step8_wizard.py', 'step8_registration_core.py', 'step8_touch_tool.py'],
    inputs: '≥ 5 tactile touches on U#/L# 1.0 mm composite spheres (Setup → Mark → Touch → Review → Accept)',
    mathGates: [
      'Proper Rigid Kabsch SVD (det = +1, no scale/reflection)',
      'FRE ≤ 0.75 mm, Fitzpatrick–West analytical TRE ≤ 1.00 mm, LOO outlier residuals'
    ],
    failureGuard: 'Hard-blocks < 5 spheres; auto-drop forbidden; SHA-256 signed receipt re-solved to 1e-6 mm on reload.',
    highlightBadge: 'FRE ≤ 0.75 mm'
  },
  {
    step: '9',
    shortTitle: 'SimBus HAL',
    fullTitle: '9 · Optional Fake-Hardware Pure Sim & Gamepad Jog',
    clinicianStage: '5 · Registration',
    modules: ['widget_step9_fake_hw_sim.py', 'dentobot_hw/sim_bus.py'],
    inputs: 'EEPROM-seeded SimBus (measured STS3215 dumps) + 50 Hz Fritsch–Carlson monotone cubic executor',
    mathGates: ['Strictly SIM_ONLY namespace (/dentobot_hw_sim)', 'Opt-in haptics default OFF at every startup'],
    failureGuard: 'Step 10 never reads or trusts Step 9 evidence (direct 8 → 10 clinical authority path).',
    highlightBadge: 'SIM_ONLY Sandbox'
  },
  {
    step: '10',
    shortTitle: '7-Gate HW',
    fullTitle: '10A Blocking 7-Gate HW Handshake → 10B Measured Twin',
    clinicianStage: '6 · Execution Monitor',
    modules: ['widget_step10_hw_handshake.py', 'widget_step10_realtime_view.py'],
    inputs: '7 readiness gates (H1–H9 + E-stop + bench sign-off + fresh REAL_HARDWARE receipt)',
    mathGates: ['0.25 s serial watchdog + deadman pedal + pneumatic pressure interlock', '50 Hz encoder tracking monitor'],
    failureGuard: 'Fail-closed lock in current build: Connect Physical disabled, zero serial/socket imports, auto-close on any stale check.',
    highlightBadge: 'Fail-Closed Lock'
  }
];

// ---------- Act 4: Safety & Architecture Blueprint Nodes ----------

export interface ArchNode {
  id: string;
  title: string;
  subtitle: string;
  layer: 'frontend' | 'bridge' | 'supervisor' | 'guard' | 'ai' | 'hardware';
  badge: string;
  accent: 'cyan' | 'emerald' | 'amber' | 'crimson';
  latency: string;
  failClosedContract: string;
  verifiedEvidence: string;
  keySpecs: string[];
}

export const ARCHITECTURE_NODES: ArchNode[] = [
  {
    id: 'dentostudio',
    title: 'DentoStudio (SlicerCAT)',
    subtitle: 'Zero-ROS Branded Clinical Shell',
    layer: 'frontend',
    badge: 'Q-W8-P3-ARCH-01 = AAA',
    accent: 'cyan',
    latency: '60 fps Qt / 3D MPR',
    failClosedContract: 'CMakeLists.txt refuses to configure if SlicerROS2 is bundled; zero AI libs & zero serial drivers inside UI.',
    verifiedEvidence: '976 manifest-locked GUI controls (Testing/gui_button_manifest.csv) · 6-stage clinician rail + session-only R&D toggle.',
    keySpecs: [
      'Standalone C++ SlicerCAT pattern (NousNav architecture)',
      'Zero SlicerROS2 compile coupling',
      '3 QSS themes (Dark / Light / High-Contrast)',
      'Deterministic zero-LLM DC-6 report & handover exporter'
    ]
  },
  {
    id: 'relay',
    title: '127.0.0.1:47811 JSON Relay',
    subtitle: 'dentobot_json_relay.py · 9 ROS 2 Topics',
    layer: 'bridge',
    badge: '20 Hz TF · 0.5 s HB',
    accent: 'cyan',
    latency: '0.5 s heartbeat / 2.0 s drop',
    failClosedContract: 'Zero-synthesis transport: 1 loopback client only; disconnect purges cache and NEVER synthesizes hold/zero commands.',
    verifiedEvidence: 'Protocol dentobot.localhost_json_bridge.v1 · 20 Hz base_link→TCP stream rejected if age > 0.25 s.',
    keySpecs: [
      'Numeric loopback 127.0.0.1:47811 only (8 MB max frame)',
      '1:1 mapping onto exact 9 ROS 2 topics',
      '0.5 s max outbound queue age',
      'Rejects stale ee_pose samples > 0.25 s'
    ]
  },
  {
    id: 'supervisor',
    title: 'Native Backend Supervisor',
    subtitle: 'Docker-Free ROS 2 Jazzy Orchestrator',
    layer: 'supervisor',
    badge: 'DEGRADED_GUARD_DOWN',
    accent: 'amber',
    latency: '0.5 s poll · 5.0 s freshness',
    failClosedContract: 'Latched guard failure: if collision_guard exits or fails health checks, latches DEGRADED_GUARD_DOWN until full restart.',
    verifiedEvidence: 'tools/native_backend/dentobot_backend_supervisor.py · eliminates Docker & WSLg GPU pass-through friction.',
    keySpecs: [
      'Supervises collision_guard, planner, ros_json_relay',
      'States: STARTING → READY → DEGRADED_GUARD_DOWN → STOPPED',
      'Client planners refuse unless status file is READY & ≤ 5.0 s fresh',
      'Isolated OS process groups with 5.0 s clean teardown'
    ]
  },
  {
    id: 'guard',
    title: 'C++ MoveIt Collision Guard',
    subtitle: 'collision_guard.cpp + 7 Pure C++ Headers',
    layer: 'guard',
    badge: 'p50 40.4 ms · 156 GTests',
    accent: 'emerald',
    latency: 'p50 40.4 ms / p95 58.6 ms',
    failClosedContract: 'Immutable 1.000 mm floor; any NaN/Inf/empty mesh/non-rigid transform immediately refuses; allow_trajectory_execution: False.',
    verifiedEvidence: 'GUARD-RESMOKE-03 (30 Nov 2026): 342/342 checks, 0 false refusals · 156 C++ GoogleTest cases across 7 suites.',
    keySpecs: [
      'Certified-far AABB lower bound (≥ 10 mm) skips distant pairs with proof',
      'Swept-segment bisection (C-02a): 1.0 mm tool / 2.0 mm housing, depth ≤ 12',
      'Continuous certificate: d(a) + d(b) - T > 2 × 1.000 mm',
      'Independent MoveIt PlanningScene with 18 actuator collision links'
    ]
  },
  {
    id: 'ai',
    title: 'Isolated AI Inference Venv',
    subtitle: 'dentobot_inference · TotalSegmentator 2.16',
    layer: 'ai',
    badge: 'Tasks 298→115→113',
    accent: 'cyan',
    latency: 'CUDA 13.0 RTX / Explicit CPU',
    failClosedContract: 'Cache-only weight guard (never downloads at runtime); explicit --device contract (no silent CPU fallback).',
    verifiedEvidence: 'File-backed NIfTI+JSON handoff · 60 anatomical labels (teeth, maxilla, mandible, nerve canals, sinuses).',
    keySpecs: [
      'Completely decoupled external Linux Python venv',
      'Zero PyTorch/CUDA imports in Slicer UI process',
      'Isolated per-run staging folders with audit manifests',
      'Requires clinician 2B Reviewed sign-off before Step 3/4'
    ]
  },
  {
    id: 'hardware',
    title: 'Quarantined Hardware Bus',
    subtitle: '5× Feetech STS3215 (IDs 2–6) + Sim-First HAL',
    layer: 'hardware',
    badge: 'READ-ONLY · TORQUE OFF',
    accent: 'crimson',
    latency: '50 Hz Executor · 1 Mbps STS',
    failClosedContract: 'HardwareBackend is an unconstructible refusal stub; read_servo_bus.py permits ONLY PING (0x01) + READ (0x02) opcodes.',
    verifiedEvidence: 'Live bus snapshot (24 Nov 2026): 5× STS3215 FW 3.9, 12.2–12.3 V, 31–34 °C · caught real ID 2 vs ID 4 EEPROM mismatch (D6).',
    keySpecs: [
      '3 position-mode (IDs 3,5,6) + 2 wheel-mode (IDs 2,4) matching 3R+2P',
      'hw_prep: E-stop, 0.25 s serial watchdog, foot-pedal deadman, air interlock',
      '50 Hz Fritsch–Carlson monotone cubic trajectory executor',
      'C0–C11 commissioning separates sim vs physical SHA-256 receipts'
    ]
  }
];

// ---------- Act 5: C0–C11 Commissioning Ladder ----------

export interface CommissioningStage {
  code: string;
  name: string;
  gateSummary: string;
  powerCycleExpires: boolean;
  category: 'preflight' | 'calibration' | 'safety' | 'certificate';
}

export const COMMISSIONING_STAGES: CommissioningStage[] = [
  { code: 'C0', name: 'Safety Preflight', gateSummary: 'E-stop circuit, workspace clear, torque OFF, SHA-pinned freeze fence.', powerCycleExpires: false, category: 'preflight' },
  { code: 'C1', name: 'Bus Inventory', gateSummary: 'Read-only PING/READ verifies 5× STS3215 (IDs 2–6, FW 3.9, 12.2–12.3 V).', powerCycleExpires: false, category: 'preflight' },
  { code: 'C2', name: 'EEPROM Audit', gateSummary: 'Audits servo mode, angle limits & voltage windows (caught D6 ID 2 vs 4).', powerCycleExpires: false, category: 'preflight' },
  { code: 'C3', name: 'Joint Map', gateSummary: 'Verifies physical actuator ID ↔ URDF J1..J5 sign & axis polarity.', powerCycleExpires: false, category: 'calibration' },
  { code: 'C4', name: 'Scale & Lead', gateSummary: 'Measures leadscrew pitch (8 mm/rev on J2/J3) & encoder counts/rev (4096).', powerCycleExpires: false, category: 'calibration' },
  { code: 'C5', name: 'Hard Limits', gateSummary: 'Confirms soft margins (1° / 1 mm) inside mechanical end-stops.', powerCycleExpires: false, category: 'safety' },
  { code: 'C6', name: 'Homing Zero', gateSummary: 'Establishes repeatable mechanical home; expires immediately on power cycle.', powerCycleExpires: true, category: 'calibration' },
  { code: 'C7', name: 'Characterisation', gateSummary: 'Measures backlash half-bands (0.15° / 0.05 mm), thermal & load profiles.', powerCycleExpires: false, category: 'calibration' },
  { code: 'C8', name: 'Fault Injection', gateSummary: 'Proves stall (60% load × 3 cycles), watchdog (0.25 s) & E-stop latch.', powerCycleExpires: false, category: 'safety' },
  { code: 'C9', name: 'Graph-Paper Calib', gateSummary: 'LM least-squares (xtol 1e-12) + SVD rank gate closed-loop TCP accuracy.', powerCycleExpires: true, category: 'calibration' },
  { code: 'C10', name: 'Integration Cert', gateSummary: 'Issues SHA-256 signed physical certificate (cal-vN, max age ≤ 7 days).', powerCycleExpires: true, category: 'certificate' },
  { code: 'C11', name: 'Daily Drift Check', gateSummary: 'Pre-session repeatability check; blocks if sim receipt impersonates physical.', powerCycleExpires: true, category: 'certificate' }
];

// ---------- Act 6 & Presenter Mode Speaker Notes ----------

export interface KeynoteActMeta {
  index: number;
  id: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  durationHint: string;
  speakerHook: string;
  talkingPoints: string[];
  profNiravQA: { q: string; a: string };
}

export const KEYNOTE_ACTS: KeynoteActMeta[] = [
  {
    index: 0,
    id: 'act-1',
    shortLabel: '01 · Iceberg',
    title: 'The Invisible Iceberg',
    subtitle: '5 Servos on a Bench. ~800,000 Lines of Verifiable Surgical Safety Beneath.',
    durationHint: '2 min',
    speakerHook:
      'Open with the visual contrast: people see 5 Feetech servos and two leadscrews, but hardware only creates workspace — software intelligence creates the safety boundary.',
    talkingPoints: [
      'Built in 4.5 months (24 Jul – 10 Dec 2026): 3,882 commits, 797,436 executable LOC across 3,256 tracked files.',
      'Verification isn’t an afterthought: 11,132 Python tests + 156 C++ GoogleTests + 976 manifest-locked GUI controls.',
      'Real-time safety at 40.4 ms median (58.6 ms p95) with zero false refusals across 342 checks.'
    ],
    profNiravQA: {
      q: 'Why so many tests and lines of code for a 5-DOF research prototype?',
      a: 'Because turning a 5-DOF arm into a medical system means proving fail-closed behavior at every boundary — CBCT integrity, AI isolation, C++ collision completeness, Kabsch registration residuals, and hardware interlocks.'
    }
  },
  {
    index: 1,
    id: 'act-2',
    shortLabel: '02 · Pipeline',
    title: 'End-to-End Clinical Pipeline',
    subtitle: 'Steps 0 → 10: From SHA-256 Sealed .dentocase to Fail-Closed Hardware Handshake',
    durationHint: '3 min',
    speakerHook:
      'Walk horizontally across Steps 0 to 10, emphasizing how the Clinician 6-Stage Rail hides Slicer complexity while enforcing hard mathematical gates at every transition.',
    talkingPoints: [
      'Step 2 isolates TotalSegmentator (tasks 298→115→113, 60 labels) in an external CUDA venv — zero AI libs inside Slicer.',
      'Step 3 locks TMJ mouth opening at 40.0 mm (hard ceiling 46.0 mm); Step 4 gates Auto-Trajectory with C_traj = min(C_seg, C_path, C_plan).',
      'Step 5C & Step 8A share one exact JSON session for 1.0 mm composite spheres, solving proper rigid Kabsch SVD + Fitzpatrick–West TRE.'
    ],
    profNiravQA: {
      q: 'How do you prevent registration drift or a bad fiducial touch from corrupting the drill axis?',
      a: 'Step 8A requires ≥ 5 spheres (6–8 recommended), enforces FRE ≤ 0.75 mm and bias-inclusive TRE ≤ 1.00 mm, computes Leave-One-Out residuals to flag outliers without auto-dropping, and re-solves the SHA-256 receipt to 1e-6 mm on reload.'
    }
  },
  {
    index: 2,
    id: 'act-3',
    shortLabel: '03 · 3D Stage',
    title: 'Live 3D Glass-Box Theatre',
    subtitle: 'Real URDF 5-DOF Kinematics, 0.088 mm Honest Refusal & 45.0 mm Feedback Unlock',
    durationHint: '4 min',
    speakerHook:
      'Click FDI 31 first and hit Play Trajectory! Let the audience watch the real 5-DOF arm freeze fail-closed at 0.088 mm on the lip_slab, then click W7.44 45.0 mm Unlock to show the software-to-hardware feedback loop.',
    talkingPoints: [
      'Every joint position in this 3D stage is computed directly from the authentic v3.1 URDF serial chain (R-P-P-R-R) in coreMath.json.',
      'FDI 31 Golden Demo: when we upgraded from clean CAD v1 to honest v3.1 (+18 actuator collision links), the guard caught a 0.088 mm spindle-to-lip-slab conflict at Home.',
      'Instead of weakening the 1.000 mm floor, DentoBot refuses motion (0 mm drilled) and hands mechanical engineers exact redesign targets (45.0 mm study unlocks 52 survivors across FDI 42/34/44).'
    ],
    profNiravQA: {
      q: 'Why celebrate a 0/6 refusal at 40.0 mm instead of tuning the demo to pass?',
      a: 'Anyone can make a simulation pass by shrinking collision meshes or loosening a threshold. Catching a 0.088 mm mechanical bottleneck BEFORE cutting metal or touching a phantom is the single highest-value proof of a safety-critical architecture.'
    }
  },
  {
    index: 3,
    id: 'act-4',
    shortLabel: '04 · Safety Arch',
    title: 'Safety & Architecture Blueprint',
    subtitle: 'Zero-ROS SlicerCAT · Loopback Relay · Native Supervisor · C++ Collision Guard',
    durationHint: '3 min',
    speakerHook:
      'Click the Native Backend Supervisor and C++ Collision Guard nodes to explain how we removed Docker & SlicerROS2 while actually strengthening fail-closed guarantees.',
    talkingPoints: [
      'DentoStudio (SlicerCAT) refuses to even CMake-configure if SlicerROS2 is bundled; it talks over 127.0.0.1:47811 with a 0.5 s heartbeat and zero command synthesis.',
      'Docker-free Native Supervisor latches DEGRADED_GUARD_DOWN if the C++ guard ever exits — planners refuse unless status is READY and ≤ 5.0 s fresh.',
      'Certified-far AABB + swept-segment bisection (1 mm tool / 2 mm housing) cuts guard latency to 40.4 ms p50 with a mathematical completeness proof.'
    ],
    profNiravQA: {
      q: 'What happens if the C++ collision guard crashes mid-planning or the relay drops a packet?',
      a: 'Both paths fail closed: the relay drops all cached status after 2.0 s without synthesizing a hold command, and the native supervisor latches DEGRADED_GUARD_DOWN until a full clean restart.'
    }
  },
  {
    index: 4,
    id: 'act-5',
    shortLabel: '05 · Proof Matrix',
    title: '6-Tooth Parity & C0–C11 Commissioning',
    subtitle: '0.000000 mm Native-to-Host Parity & Physical-vs-Sim Receipt Isolation',
    durationHint: '2.5 min',
    speakerHook:
      'Toggle between 40.0 mm Locked Clinical and W7.44 45.0 mm Study on the 6-tooth matrix, then point to C2 (where read-only bus scan already caught the real ID 2 vs ID 4 EEPROM mismatch).',
    talkingPoints: [
      'All 6 study teeth (FDI 11, 14, 31, 34, 42, 44) achieve 0.000000 mm native-to-host parity across receipts.',
      'Read-only bus scan on /dev/ttyUSB0 (1 Mbps STS) already profiled all 5 physical STS3215 actuators (IDs 2–6) with torque OFF and caught a real EEPROM angle-limit discrepancy (D6).',
      'C0–C11 commissioning enforces SHA-256 receipts (≤ 7 days), power-cycle homing expiry (C6/C9/C10/C11), and strict sim-vs-physical isolation.'
    ],
    profNiravQA: {
      q: 'How close are you to energizing the physical bench?',
      a: 'The read-only telemetry, SimBus EEPROM seeding, and C0–C11 stage gates are already built and tested. Physical execution stays locked behind allow_trajectory_execution: False until C2 EEPROM alignment, C9 graph-paper calibration, and bench sign-off receipts pass.'
    }
  },
  {
    index: 5,
    id: 'act-6',
    shortLabel: '06 · Algorithm Lab',
    title: 'Interactive Glass-Box Verification',
    subtitle: 'Inspect the Live Math: Kinematics, Kabsch SVD, Certified-Far Guard & W8.6 Error Budget',
    durationHint: '1.5 min + Live Q&A',
    speakerHook:
      'Deliver the closing thesis and invite Prof. Nirav & peers straight into the Explorable Algorithm Lab to drag sliders and verify every equation interactively.',
    talkingPoints: [
      'Closing Thesis: A surgical robot is not motors with a GUI — it is verifiable software intelligence governing geometry down to 0.088 mm before a single actuator is energized.',
      'Press "Enter Explorable Algorithm Lab" to inspect live URDF FK, Kabsch SVD + Fitzpatrick–West TRE, C++ Guard Swept Bisection, and W8.6 2,000-sample Monte Carlo error budgets.',
      'Use arrow keys (←/→) or press P anytime to toggle these presenter notes.'
    ],
    profNiravQA: {
      q: 'Can we perturb a fiducial or increase cutting load live right now?',
      a: 'Yes! Click directly into the Explorable Algorithm Lab — every module runs real client-side math seeded directly from DentoBot’s coreMath.json.'
    }
  }
];

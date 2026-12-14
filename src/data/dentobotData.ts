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
export type BurrLengthPresetMm = 7 | 10 | 12 | 15 | 18;

export const COMMERCIAL_BURR_PROFILES_MM: readonly BurrLengthPresetMm[] = [7, 10, 12, 15, 18] as const;
export const HARD_CLINICAL_OPENING_CAP_MM = 40.0;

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
    shortLabel: 'FDI 11 · Synthetic Pose',
    title: 'FDI 11 — Upper Right Central Incisor (Synthetic Engineering Geometry Study)',
    fdi: '11',
    toothLabel: 'Upper Right Central Incisor (Synthetic Study)',
    jointsSi: studyByFdi['11'].joints_si as JointVector5,
    jawOpeningMm: 40.0,
    minClearanceMm: 1.673,
    floorMm: 1.0,
    verdict: 'PASS',
    badgeText: 'SYNTHETIC STUDY PASS · p50 40.4 ms',
    blockingPair: null,
    deficitMm: null,
    burrLengthMm: 12.0,
    tiltNote: 'Synthetic engineering geometry study (not clinical validation — dentist trajectories pending)',
    receiptId: 'MoveIt2 /compute_fk <= 7.7e-8 mm · 342/342 checks',
    drilledMm: 'Sim-Only Geometry Study',
    narrative:
      'Synthetic engineering geometry benchmark on FDI 11: certified-far AABB + swept-segment bisection completes 342/342 checks with 0 false refusals at 40.4 ms median latency (58.6 ms p95). Not a clinical reachability claim.',
    calloutMetric: '1.673 mm Pre-Entry Clearance · 0 False Refusals'
  },
  {
    id: 'fdi_31',
    shortLabel: 'FDI 31 · 0.088 mm Graze',
    title: 'FDI 31 — Historical 0.088 mm Home-Pose Lip-Slab Graze (Synthetic Study)',
    fdi: '31',
    toothLabel: 'Lower Left Central Incisor (Synthetic Study)',
    jointsSi: studyByFdi['31'].joints_si as JointVector5,
    jawOpeningMm: 40.0,
    minClearanceMm: 0.912,
    floorMm: 1.0,
    verdict: 'REFUSE',
    badgeText: 'FAIL-CLOSED REFUSAL · 0.088 mm HOME GRAZE',
    blockingPair: 'pneumatic_spindle-Copy ↔ dentobot_mouth_barrier_lip_slab (Home @ 16.2 mm)',
    deficitMm: 0.088,
    burrLengthMm: 7.0,
    tiltNote: 'Spindle grazed lip_slab by 0.088 mm at Home (2 bisection steps); PE/EN/TG stayed +7.93 to +9.89 mm clear',
    receiptId: 'V31-STEP6-PASS-31-20261126T113115Z',
    drilledMm: '0.00 mm (FAIL-CLOSED LOCK)',
    narrative:
      'Authentic fail-closed refusal: at Home (16.2 mm standoff, 40.0 mm hard clinical opening cap), the v3.1 spindle grazed the lip_slab safety envelope by 0.088 mm (0.912 mm clearance vs immutable 1.000 mm floor; PE/EN/TG stayed +7.93 to +9.89 mm clear). Synthetic engineering study — not clinical validation.',
    calloutMetric: '0.088 mm Home Graze (0.912 mm Clr) · PE/EN/TG +7.93..+9.89 mm'
  },
  {
    id: 'fdi_34',
    shortLabel: 'FDI 34 · 10° Tilt Study',
    title: 'FDI 34 — Lower Left First Premolar (Synthetic 10° Tilt Geometry Study)',
    fdi: '34',
    toothLabel: 'Lower Left First Premolar (Synthetic Study)',
    jointsSi: studyByFdi['34'].joints_si as JointVector5,
    jawOpeningMm: 40.0,
    minClearanceMm: 0.359,
    floorMm: 1.0,
    verdict: 'REFUSE',
    badgeText: 'SYNTHETIC LOCKOUT · fast_tier_empty',
    blockingPair: 'pneumatic_spindle-Copy ↔ dentobot_mouth_barrier_lip_slab',
    deficitMm: 0.641,
    burrLengthMm: 7.0,
    tiltNote: '10.0° mesial tilt synthetic pose · 50 blocked at Home, 5 unreachable (no clinical reachability claim)',
    receiptId: 'V31-STEP6-FAIL-34-20261126T121021Z',
    drilledMm: '0.00 mm (planner_executed: false)',
    narrative:
      'Synthetic engineering lockout proof: fast_tier_empty refuses motion before ROS execution, preserving 33/33 scene nodes and recording joint_path: false. Dentist-defined trajectories & clinical validation pending.',
    calloutMetric: 'fast_tier_empty Lockout · 50 Blocked · 0.00 mm Executed'
  },
  {
    id: 'w744_unlock',
    shortLabel: 'FDI 42 · Sensitivity Study',
    title: 'FDI 42 — Non-Clinical Sensitivity Exploration (> 40.0 mm Diagnostic Only)',
    fdi: '42',
    toothLabel: 'Lower Right Lateral Incisor (Non-Clinical Sensitivity)',
    jointsSi: studyByFdi['42'].joints_si as JointVector5,
    jawOpeningMm: 45.0,
    minClearanceMm: 1.791,
    floorMm: 1.0,
    verdict: 'UNLOCK',
    badgeText: 'NON-CLINICAL SENSITIVITY (> 40 mm CAP) · DIAGNOSTIC ONLY',
    blockingPair: null,
    deficitMm: null,
    burrLengthMm: 7.0,
    tiltNote: 'Strictly non-clinical historical diagnostic (> 40.0 mm hard clinical opening cap); never a valid clinical setting',
    receiptId: 'Non-Clinical Sensitivity Study · Step 3 Hard Cap = 40.0 mm',
    drilledMm: 'Diagnostic Geometry Only',
    narrative:
      'Non-clinical sensitivity exploration only (40.0 mm is the hard clinical opening cap in Step 3): demonstrates how aperture geometry affects spindle-to-lip-slab margin without relaxing the 1.000 mm collision floor. Not a clinical capability claim.',
    calloutMetric: 'Diagnostic Only · Hard Clinical Cap Locked at 40.0 mm'
  }
];

export const EXTRA_STUDY_SCENARIOS: ScenarioPreset[] = [
  {
    id: 'fdi_14',
    shortLabel: 'FDI 14 · Upper Premolar',
    title: 'FDI 14 — Upper Right First Premolar (Synthetic Engineering Study)',
    fdi: '14',
    toothLabel: 'Upper Right First Premolar (Synthetic Study)',
    jointsSi: studyByFdi['14'].joints_si as JointVector5,
    jawOpeningMm: 40.0,
    minClearanceMm: 0.78,
    floorMm: 1.0,
    verdict: 'REFUSE',
    badgeText: 'SYNTHETIC REFUSAL · 0.780 mm < 1.000 mm',
    blockingPair: 'pneumatic_spindle-Copy ↔ dentobot_mouth_barrier_lip_slab',
    deficitMm: 0.22,
    burrLengthMm: 10.0,
    tiltNote: '46 blocked / 9 unreachable at 40.0 mm synthetic pose · dentist trajectories pending',
    receiptId: 'Synthetic Geometry Benchmark · Scoped FK <= 7.7e-8 mm',
    drilledMm: '0.00 mm (LOCKED)',
    narrative:
      'Synthetic upper premolar benchmark: at locked 40.0 mm opening, spindle housing reaches 0.780 mm clearance to lip_slab (0.220 mm below the immutable 1.000 mm floor). Engineering geometry study only — not clinical validation.',
    calloutMetric: '0.780 mm Clr (0.220 mm Deficit) · Synthetic Study'
  },
  {
    id: 'fdi_11_40mm',
    shortLabel: 'FDI 11 · 40 mm (7 mm Tool)',
    title: 'FDI 11 — 40.0 mm Hard Cap (7.0 mm Tool Collet Refusal — Synthetic)',
    fdi: '11',
    toothLabel: 'Upper Right Central Incisor (7 mm Tool Study)',
    jointsSi: studyByFdi['11'].joints_si as JointVector5,
    jawOpeningMm: 40.0,
    minClearanceMm: 0.42,
    floorMm: 1.0,
    verdict: 'REFUSE',
    badgeText: 'FAIL-CLOSED REFUSAL · 7 mm TOOL COLLET',
    blockingPair: 'pneumatic_spindle-Copy (collet) ↔ crown_fdi_11 (synthetic geometry)',
    deficitMm: 0.58,
    burrLengthMm: 7.0,
    tiltNote: 'Synthetic geometry check comparing 7 mm vs 10/12/15/18 mm commercial tool profiles',
    receiptId: 'Synthetic Tool-Profile Check · 5/5 Profiles < 0.001 mm FK',
    drilledMm: '0.00 mm (LOCKED)',
    narrative:
      'With the 7.0 mm tool profile at 40.0 mm opening, collet clearance drops below the 1.000 mm floor on the synthetic FDI 11 geometry. Switch across the 5 commercial tool profiles (7/10/12/15/18 mm) to inspect kinematic reach.',
    calloutMetric: '0.420 mm Clr (0.580 mm Deficit) · 7 mm Tool'
  },
  {
    id: 'fdi_31_w744',
    shortLabel: 'FDI 31 · Sensitivity (> 40 mm)',
    title: 'FDI 31 — Non-Clinical Sensitivity Exploration (> 40.0 mm Diagnostic)',
    fdi: '31',
    toothLabel: 'Lower Left Central Incisor (Non-Clinical Sensitivity)',
    jointsSi: studyByFdi['31'].joints_si as JointVector5,
    jawOpeningMm: 45.0,
    minClearanceMm: 1.812,
    floorMm: 1.0,
    verdict: 'REFUSE',
    badgeText: 'NON-CLINICAL DIAGNOSTIC (> 40 mm CAP)',
    blockingPair: 'pneumatic_spindle-Copy (collet) ↔ crown_fdi_31 (7 mm synthetic check)',
    deficitMm: null,
    burrLengthMm: 7.0,
    tiltNote: 'Non-clinical historical diagnostic (> 40.0 mm hard clinical cap) · not clinical reachability',
    receiptId: 'Non-Clinical Sensitivity Study · Hard Cap = 40.0 mm',
    drilledMm: '0.00 mm (Diagnostic Only)',
    narrative:
      'Historical non-clinical sensitivity check (> 40.0 mm hard clinical cap): isolates lip-slab vs collet geometry on synthetic FDI 31. Clinical opening remains strictly locked at 40.0 mm.',
    calloutMetric: 'Diagnostic Only · Hard Clinical Cap = 40.0 mm'
  },
  {
    id: 'fdi_42_40mm',
    shortLabel: 'FDI 42 · 40 mm Synthetic',
    title: 'FDI 42 — Lower Right Lateral Incisor (40.0 mm Hard Cap Synthetic Study)',
    fdi: '42',
    toothLabel: 'Lower Right Lateral Incisor (40.0 mm Locked)',
    jointsSi: studyByFdi['42'].joints_si as JointVector5,
    jawOpeningMm: 40.0,
    minClearanceMm: 0.62,
    floorMm: 1.0,
    verdict: 'REFUSE',
    badgeText: 'SYNTHETIC REFUSAL · 40.0 mm HARD CAP',
    blockingPair: 'pneumatic_spindle-Copy ↔ dentobot_mouth_barrier_lip_slab',
    deficitMm: 0.38,
    burrLengthMm: 7.0,
    tiltNote: 'Synthetic geometry check at locked 40.0 mm cap (52 blocked at Home, 3 unreachable); dentist trajectories pending',
    receiptId: 'Synthetic Geometry Study · 40.0 mm Hard Cap',
    drilledMm: '0.00 mm (LOCKED)',
    narrative:
      'At locked 40.0 mm clinical opening, synthetic FDI 42 candidates are refused fail-closed at Home against the immutable 1.000 mm floor. Engineering geometry study only — not clinical validation.',
    calloutMetric: 'Fail-Closed at 40.0 mm · Synthetic Geometry Study'
  },
  {
    id: 'fdi_44_40mm',
    shortLabel: 'FDI 44 · 40 mm Synthetic',
    title: 'FDI 44 — Lower Right First Premolar (40.0 mm Hard Cap Synthetic Study)',
    fdi: '44',
    toothLabel: 'Lower Right First Premolar (40.0 mm Locked)',
    jointsSi: studyByFdi['44'].joints_si as JointVector5,
    jawOpeningMm: 40.0,
    minClearanceMm: 0.58,
    floorMm: 1.0,
    verdict: 'REFUSE',
    badgeText: 'SYNTHETIC REFUSAL · 40.0 mm HARD CAP',
    blockingPair: 'pneumatic_spindle-Copy ↔ dentobot_mouth_barrier_lip_slab',
    deficitMm: 0.42,
    burrLengthMm: 7.0,
    tiltNote: '10.0° mesial tilt synthetic pose at locked 40.0 mm cap (52 blocked at Home, 3 unreachable)',
    receiptId: 'Synthetic Geometry Study · 40.0 mm Hard Cap',
    drilledMm: '0.00 mm (LOCKED)',
    narrative:
      'Synthetic FDI 44 (10° mesial tilt) benchmark refused fail-closed at locked 40.0 mm clinical opening. Engineering geometry study only — not clinical reachability.',
    calloutMetric: 'Fail-Closed at 40.0 mm · Synthetic Geometry Study'
  },
  {
    id: 'fdi_42',
    shortLabel: 'FDI 42 · Sensitivity (> 40 mm)',
    title: 'FDI 42 — Non-Clinical Sensitivity Exploration (> 40.0 mm Diagnostic)',
    fdi: '42',
    toothLabel: 'Lower Right Lateral Incisor (Non-Clinical Sensitivity)',
    jointsSi: studyByFdi['42'].joints_si as JointVector5,
    jawOpeningMm: 45.0,
    minClearanceMm: 1.791,
    floorMm: 1.0,
    verdict: 'UNLOCK',
    badgeText: 'NON-CLINICAL SENSITIVITY (> 40 mm CAP)',
    blockingPair: null,
    deficitMm: null,
    burrLengthMm: 7.0,
    tiltNote: 'Non-clinical historical diagnostic (> 40.0 mm hard clinical cap); not clinical validation',
    receiptId: 'Non-Clinical Sensitivity Study · Hard Cap = 40.0 mm',
    drilledMm: 'Diagnostic Geometry Only',
    narrative:
      'Non-clinical sensitivity exploration on synthetic FDI 42 (> 40.0 mm hard clinical cap). Demonstrates aperture sensitivity only; clinical opening stays locked at 40.0 mm.',
    calloutMetric: '1.791 mm @ 45 mm Diagnostic · Non-Clinical'
  },
  {
    id: 'fdi_44',
    shortLabel: 'FDI 44 · Sensitivity (> 40 mm)',
    title: 'FDI 44 — Non-Clinical Sensitivity Exploration (> 40.0 mm Diagnostic)',
    fdi: '44',
    toothLabel: 'Lower Right First Premolar (Non-Clinical Sensitivity)',
    jointsSi: studyByFdi['44'].joints_si as JointVector5,
    jawOpeningMm: 45.0,
    minClearanceMm: 1.565,
    floorMm: 1.0,
    verdict: 'UNLOCK',
    badgeText: 'NON-CLINICAL SENSITIVITY (> 40 mm CAP)',
    blockingPair: null,
    deficitMm: null,
    burrLengthMm: 7.0,
    tiltNote: '10.0° tilt non-clinical historical diagnostic (> 40.0 mm hard clinical cap)',
    receiptId: 'Non-Clinical Sensitivity Study · Hard Cap = 40.0 mm',
    drilledMm: 'Diagnostic Geometry Only',
    narrative:
      'Non-clinical sensitivity exploration on synthetic FDI 44 (> 40.0 mm hard clinical cap). Demonstrates aperture sensitivity only; dentist trajectories pending.',
    calloutMetric: '1.565 mm @ 45 mm Diagnostic · Non-Clinical'
  },
  {
    id: 'fdi_34_w744',
    shortLabel: 'FDI 34 · Sensitivity (> 40 mm)',
    title: 'FDI 34 — Non-Clinical Sensitivity Exploration (> 40.0 mm Diagnostic)',
    fdi: '34',
    toothLabel: 'Lower Left First Premolar (Non-Clinical Sensitivity)',
    jointsSi: studyByFdi['34'].joints_si as JointVector5,
    jawOpeningMm: 45.0,
    minClearanceMm: 1.156,
    floorMm: 1.0,
    verdict: 'UNLOCK',
    badgeText: 'NON-CLINICAL SENSITIVITY (> 40 mm CAP)',
    blockingPair: null,
    deficitMm: null,
    burrLengthMm: 7.0,
    tiltNote: '10.0° tilt non-clinical historical diagnostic (> 40.0 mm hard clinical cap)',
    receiptId: 'Non-Clinical Sensitivity Study · Hard Cap = 40.0 mm',
    drilledMm: 'Diagnostic Geometry Only',
    narrative:
      'Non-clinical sensitivity exploration on synthetic FDI 34 (> 40.0 mm hard clinical cap). Clinical opening stays strictly capped at 40.0 mm.',
    calloutMetric: '1.156 mm @ 45 mm Diagnostic · Non-Clinical'
  },
  {
    id: 'fdi_44_w744',
    shortLabel: 'FDI 44 · Sensitivity (> 40 mm)',
    title: 'FDI 44 — Non-Clinical Sensitivity Exploration (> 40.0 mm Diagnostic)',
    fdi: '44',
    toothLabel: 'Lower Right First Premolar (Non-Clinical Sensitivity)',
    jointsSi: studyByFdi['44'].joints_si as JointVector5,
    jawOpeningMm: 45.0,
    minClearanceMm: 1.565,
    floorMm: 1.0,
    verdict: 'UNLOCK',
    badgeText: 'NON-CLINICAL SENSITIVITY (> 40 mm CAP)',
    blockingPair: null,
    deficitMm: null,
    burrLengthMm: 7.0,
    tiltNote: '10.0° tilt non-clinical historical diagnostic (> 40.0 mm hard clinical cap)',
    receiptId: 'Non-Clinical Sensitivity Study · Hard Cap = 40.0 mm',
    drilledMm: 'Diagnostic Geometry Only',
    narrative:
      'Non-clinical sensitivity exploration on synthetic FDI 44 (> 40.0 mm hard clinical cap). Clinical opening stays strictly capped at 40.0 mm.',
    calloutMetric: '1.565 mm @ 45 mm Diagnostic · Non-Clinical'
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
    label: 'Upper right central incisor (Synthetic Study)',
    jaw: 'upper',
    tcpBaseMm: studyByFdi['11'].tcp_base_mm as [number, number, number],
    burrAxisUnit: studyByFdi['11'].burr_axis_unit as [number, number, number],
    jointsSi: studyByFdi['11'].joints_si as JointVector5,
    burrLengthMm: 12.0,
    nominalClearanceMm: 2.8224,
    preEntryClearanceMm: 1.6725,
    leverArmMm: 163.85,
    verdict40: 'Refused w/ 7 mm tool (synthetic)',
    mechanism40: 'Synthetic geometry check: clears Home/Entry, then 7.0 mm tool collet breaches 1.000 mm floor (0.420 mm clr)',
    w744Study45: 'Synthetic study pass with longer commercial tool profile (342/342 checks, p50 40.4 ms) — not clinical validation',
    w744Pass: true,
    w744MinClearanceMm: 1.673,
    presetId: 'fdi_11',
    presetId40: 'fdi_11_40mm',
    presetId45: 'fdi_11'
  },
  {
    fdi: '14',
    label: 'Upper right first premolar (Synthetic Study)',
    jaw: 'upper',
    tcpBaseMm: studyByFdi['14'].tcp_base_mm as [number, number, number],
    burrAxisUnit: studyByFdi['14'].burr_axis_unit as [number, number, number],
    jointsSi: studyByFdi['14'].joints_si as JointVector5,
    burrLengthMm: 10.0,
    nominalClearanceMm: 2.2174,
    preEntryClearanceMm: 1.0711,
    leverArmMm: 165.67,
    verdict40: 'Refused at 40.0 mm (synthetic)',
    mechanism40: 'Synthetic benchmark: spindle housing reaches 0.780 mm clearance to lip_slab at pre_entry (0.220 mm deficit)',
    w744Study45: 'Synthetic geometry diagnostic only — dentist-defined trajectories & clinical validation pending',
    w744Pass: false,
    w744MinClearanceMm: null,
    presetId: 'fdi_14',
    presetId40: 'fdi_14',
    presetId45: 'fdi_14'
  },
  {
    fdi: '31',
    label: 'Lower left central incisor (Synthetic Study)',
    jaw: 'lower',
    tcpBaseMm: studyByFdi['31'].tcp_base_mm as [number, number, number],
    burrAxisUnit: studyByFdi['31'].burr_axis_unit as [number, number, number],
    jointsSi: studyByFdi['31'].joints_si as JointVector5,
    burrLengthMm: 10.0,
    nominalClearanceMm: 1.9011,
    preEntryClearanceMm: 1.8269,
    leverArmMm: 160.26,
    verdict40: 'Refused at Home (0.088 mm graze)',
    mechanism40: 'Spindle grazed lip_slab by 0.088 mm at Home (16.2 mm standoff, 2 bisection steps); PE/EN/TG stayed +7.93 to +9.89 mm clear',
    w744Study45: 'Non-clinical aperture sensitivity diagnostic only (> 40.0 mm hard clinical cap); dentist trajectories pending',
    w744Pass: false,
    w744MinClearanceMm: 1.812,
    presetId: 'fdi_31',
    presetId40: 'fdi_31',
    presetId45: 'fdi_31_w744'
  },
  {
    fdi: '34',
    label: 'Lower left first premolar (Synthetic Study)',
    jaw: 'lower',
    tcpBaseMm: studyByFdi['34'].tcp_base_mm as [number, number, number],
    burrAxisUnit: studyByFdi['34'].burr_axis_unit as [number, number, number],
    jointsSi: studyByFdi['34'].joints_si as JointVector5,
    burrLengthMm: 7.0,
    nominalClearanceMm: 2.3367,
    preEntryClearanceMm: 0.3591,
    leverArmMm: 140.31,
    verdict40: 'Refused at Home (fast_tier_empty)',
    mechanism40: 'Synthetic 10° tilt lockout at locked 40.0 mm cap (50 blocked at Home, 5 unreachable; planner_executed: false)',
    w744Study45: 'Non-clinical > 40 mm aperture sensitivity diagnostic only (1.156 mm) — not clinical reachability',
    w744Pass: true,
    w744MinClearanceMm: 1.156,
    presetId: 'fdi_34',
    presetId40: 'fdi_34',
    presetId45: 'fdi_34_w744'
  },
  {
    fdi: '42',
    label: 'Lower right lateral incisor (Synthetic Study)',
    jaw: 'lower',
    tcpBaseMm: studyByFdi['42'].tcp_base_mm as [number, number, number],
    burrAxisUnit: studyByFdi['42'].burr_axis_unit as [number, number, number],
    jointsSi: studyByFdi['42'].joints_si as JointVector5,
    burrLengthMm: 7.0,
    nominalClearanceMm: 2.1376,
    preEntryClearanceMm: 1.8162,
    leverArmMm: 138.14,
    verdict40: 'Refused at Home (40.0 mm cap)',
    mechanism40: 'Synthetic geometry refused fail-closed at locked 40.0 mm clinical opening cap (52 Home / 3 unreachable)',
    w744Study45: 'Non-clinical > 40 mm aperture sensitivity diagnostic only (1.791 mm) — not clinical reachability',
    w744Pass: true,
    w744MinClearanceMm: 1.791,
    presetId: 'fdi_42',
    presetId40: 'fdi_42_40mm',
    presetId45: 'w744_unlock'
  },
  {
    fdi: '44',
    label: 'Lower right first premolar (Synthetic Study)',
    jaw: 'lower',
    tcpBaseMm: studyByFdi['44'].tcp_base_mm as [number, number, number],
    burrAxisUnit: studyByFdi['44'].burr_axis_unit as [number, number, number],
    jointsSi: studyByFdi['44'].joints_si as JointVector5,
    burrLengthMm: 7.0,
    nominalClearanceMm: 2.763,
    preEntryClearanceMm: 1.2504,
    leverArmMm: 162.45,
    verdict40: 'Refused at Home (40.0 mm cap)',
    mechanism40: 'Synthetic 10° tilt geometry refused fail-closed at locked 40.0 mm clinical opening cap (52 Home / 3 unreachable)',
    w744Study45: 'Non-clinical > 40 mm aperture sensitivity diagnostic only (1.565 mm) — not clinical reachability',
    w744Pass: true,
    w744MinClearanceMm: 1.565,
    presetId: 'fdi_44',
    presetId40: 'fdi_44_40mm',
    presetId45: 'fdi_44_w744'
  }
];

// ---------- Act 1: Physical Accuracy & Safety Bounds (Zero Vanity LOC Metrics) ----------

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
    id: 'fk_parity',
    value: 0.001,
    decimals: 3,
    prefix: '< ',
    suffix: ' mm',
    label: '5/5 Tool Profile FK Parity',
    sublabel: 'MoveIt2 /compute_fk <= 7.7e-8 mm · 7/10/12/15/18 mm',
    accent: 'cyan'
  },
  {
    id: 'guard_floor',
    value: 1.0,
    decimals: 3,
    suffix: ' mm',
    label: 'Immutable C++ Guard Floor',
    sublabel: 'p50 40.4 ms · ~1e-14 mm FCL parity · fail-closed',
    accent: 'emerald'
  },
  {
    id: 'reg_tre',
    value: 1.0,
    decimals: 2,
    prefix: '≤ ',
    suffix: ' mm',
    label: 'Registration TRE & Drift Gate',
    sublabel: 'FRE ≤ 0.75 mm · auto-refuses > 1.00 mm opening drift',
    accent: 'cyan'
  },
  {
    id: 'tcp_tube',
    value: 0.5,
    decimals: 2,
    prefix: '≤ ',
    suffix: ' mm',
    label: '50 Hz Real-Bus TCP Tube',
    sublabel: '15–20 Hz async FCL guard · STEP10B=False build lock',
    accent: 'emerald'
  },
  {
    id: 'opening_cap',
    value: 40.0,
    decimals: 1,
    suffix: ' mm',
    label: 'Hard Clinical Opening Cap',
    sublabel: 'Template OFF default · 3D fiducial pick <= 0.027 mm',
    accent: 'amber'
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
    fullTitle: '3 · Virtual Bilateral TMJ Mouth Opening (Hard 40.0 mm Cap)',
    clinicianStage: '2 · CBCT & Targets',
    modules: ['case_foundation_opening_preview.py', 'cbct_opening_policy.py'],
    inputs: 'Closed-mouth mandible mesh rotated around bilateral TMJ hinge axis',
    mathGates: ['Hard clinical cap: 40.0 mm incisor gap (sole opening authority)', 'Any > 40.0 mm exploration strictly non-clinical diagnostic'],
    failureGuard: 'Uncommitted preview blocks Step 4A; switching to 2D-only auto-discards preview to stop double-mandible ghosting.',
    highlightBadge: '40.0 mm Hard Cap'
  },
  {
    step: '4',
    shortTitle: 'C_traj Gate',
    fullTitle: '4A/4B · Zero-Click Auto-Trajectory & Blind Study Hooks',
    clinicianStage: '2 · CBCT & Targets',
    modules: ['DENTOAutoTrajectory.py', 'DENTOTrajectoryGeometry.py', 'DENTOEntryHeight.py'],
    inputs: 'Target FDI tooth, pulp status (P●/P○/P?), PCA axis tilt × azimuth fan (up to 6 trajectories/tooth)',
    mathGates: [
      'C_traj = min(C_seg, C_path, C_plan) — GREEN ≥ 0.80, AMBER ≥ 0.50, RED < 0.50',
      '90° Touch-Tool Transform + Blind-Study evaluation hooks (dentist trajectories pending)'
    ],
    failureGuard: 'Hard-Red gate blocks auto-accept if clearance < 1.000 mm, critical nerve/sinus violated, or opening > 40.0 mm.',
    highlightBadge: 'C_traj Hard-Red'
  },
  {
    step: '5',
    shortTitle: 'Fiducials',
    fullTitle: '5C · Authoritative 3D Opened-Jaw Fiducials (Template DEFAULT OFF)',
    clinicianStage: '3 · Simulation Studio',
    modules: ['widget_step5_fiducials.py', 'DENTOGuideGeometry.py'],
    inputs: 'Direct 4A → 5C → 6 flow (Template DEFAULT OFF): per-jaw U#/L# 1.0 mm spheres with <= 0.027 mm 3D pick + safe CBCT snap (<= 1.5 mm, 1-click revert)',
    mathGates: ['3D spread-point geometry advisor', 'Shared Step8RegistrationSession JSON persistence (zero drift)'],
    failureGuard: 'Final Geometry Verification enforces zero FAIL rows; optional template remains decoupled and OFF by default.',
    highlightBadge: 'Template OFF · <= 0.027 mm'
  },
  {
    step: '6',
    shortTitle: 'FCL + C++ Guard',
    fullTitle: '6A Fast Screen → 6B Guarded MoveIt Plan (5 Commercial Tool Profiles)',
    clinicianStage: '3 · Simulation Studio',
    modules: ['DENTOStep6Planning.py', 'feasibility_advisor.py', 'collision_guard.cpp'],
    inputs: 'Forehead Base (50.6 mm standoff), immutable SHA-256 task snapshot, 5/5 tool profiles (7/10/12/15/18 mm, ~5.5 s automated switch)',
    mathGates: [
      'Immutable ≥ 1.000 mm clearance floor + ~1e-14 mm C++ FCL parity',
      'Certified-far AABB + swept-segment bisection (1 mm tool / 2 mm housing)'
    ],
    failureGuard: '6A never grants motion authority; zero survivors keeps Accept & Drill Preview permanently disabled (0 mm drilled).',
    highlightBadge: '5/5 Tools · p50 40.4 ms'
  },
  {
    step: '7',
    shortTitle: '4-View & 7B',
    fullTitle: '7A 4-View Drill Preview & 7B Failure Review Forensics',
    clinicianStage: '4 · Preview & Guarded Plan',
    modules: ['widget_step6_drill_preview.py', 'widget_step6_stage_7b.py', 'failure_panel_diagnostics.py'],
    inputs: 'Passing 6-step guarded sequence (7A) or quarantined refusal evidence (7B)',
    mathGates: ['4 synchronized 3D views (0.5x–8x playback)', '7B ghost pose + First Contact / Worst jump + exact graze/deficit mm'],
    failureGuard: 'Diagnostic-only isolation: 7B can NEVER unlock Accept, Play, or hardware execution.',
    highlightBadge: 'Quarantined 7B'
  },
  {
    step: '8',
    shortTitle: 'Kabsch & Drift',
    fullTitle: '8A Dual-Jaw Kabsch + Post-Reg Drift Gate & 8B Pure Kinematics Sim',
    clinicianStage: '5 · Registration',
    modules: ['widget_step8_wizard.py', 'step8_registration_core.py', 'step8_touch_tool.py'],
    inputs: '≥ 5 tactile touches on U#/L# 1.0 mm spheres + pure Python+NumPy v3.1 kinematics simulation (no dynamics)',
    mathGates: [
      'Proper Rigid Kabsch SVD (det = +1), FRE ≤ 0.75 mm, bias-inclusive TRE ≤ 1.00 mm',
      'Post-registration replanning auto-refuses > 1.00 mm implied-opening drift'
    ],
    failureGuard: 'Hard-blocks < 5 spheres; auto-drop forbidden; > 1.00 mm implied-opening drift forces fail-closed refusal.',
    highlightBadge: 'Auto-Refuse > 1.00 mm'
  },
  {
    step: '9',
    shortTitle: 'SimBus + RealBus',
    fullTitle: '9 · Unified Motor-Bus Driver (SimBus / OBSERVE) & Track H Error Sim',
    clinicianStage: '5 · Registration',
    modules: ['widget_step9_fake_hw_sim.py', 'dentobot_hw/realbus.py', 'dentobot_hw/sim_bus.py'],
    inputs: 'EEPROM-seeded SimBus + realbus OBSERVE mode, 50 Hz <= 0.50 mm TCP tube, 15–20 Hz async FCL guard',
    mathGates: ['Quantization-aware encoder-jitter tolerance', '50 Hz Fritsch–Carlson monotone cubic executor'],
    failureGuard: 'Step 10 never reads or trusts Step 9 sim evidence; powered arming stays locked in build.',
    highlightBadge: '50 Hz <= 0.50 mm Tube'
  },
  {
    step: '10',
    shortTitle: '10A Handshake',
    fullTitle: '10A Read-Only 7-Gate HW Handshake → 10B Locked in Build',
    clinicianStage: '6 · Execution Monitor',
    modules: ['widget_step10_hw_handshake.py', 'widget_step10_realtime_view.py'],
    inputs: 'Read-only bus telemetry & readiness gates (physical bench commissioning pending)',
    mathGates: ['0.25 s serial watchdog + deadman pedal + pneumatic pressure interlock', '75/75 live-guarded stress run (85 min, 0 restarts)'],
    failureGuard: 'Fail-closed build lock (STEP10B=False): powered execution disabled until physical bench commissioning completes.',
    highlightBadge: 'STEP10B=False Lock'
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
    title: 'Active PoC: 3D Slicer 5.10 + ROS 2',
    subtitle: 'Current Live Clinical PoC Runtime (slicer_ros2)',
    layer: 'frontend',
    badge: 'ACTIVE POC RUNTIME',
    accent: 'cyan',
    latency: '60 fps Qt / 3D MPR · 0.46 s export',
    failClosedContract: 'Active PoC runs directly on 3D Slicer 5.10 + slicer_ros2 with Template DEFAULT OFF (4A → 5C → 6) and Step 10B locked False.',
    verifiedEvidence: '75/75 live-guarded automated stress run (85 min, 0 restarts, flat 0.46 s median export) · 3-PID save-close-reopen parity 1.4e-14 mm.',
    keySpecs: [
      'Active PoC: 3D Slicer 5.10 + slicer_ros2 runtime',
      '3 themes (Dark / Light / High-Contrast) + Diagnostics Hub',
      'Deterministic zero-LLM export report bundles',
      'Isolated Parallel Prototype: DentoStudio (SlicerCAT, post-PoC evaluation branch — not live PoC)'
    ]
  },
  {
    id: 'relay',
    title: 'DentoStudio Prototype (Post-PoC)',
    subtitle: 'Isolated Parallel SlicerCAT + :47811 Bridge Branch',
    layer: 'bridge',
    badge: 'ISOLATED PROTOTYPE',
    accent: 'amber',
    latency: '0.5 s heartbeat / 2.0 s drop',
    failClosedContract: 'Strictly isolated parallel prototype gated for post-PoC adoption only after head-to-head comparison studies; zero command synthesis on :47811.',
    verifiedEvidence: 'All 5 slices (B3.1–B3.5 @ 031f7ba6a) closed — 9/9 vs 4/9 legacy in deterministic head-to-head harness; 0 SlicerROS2 coupling in prototype branch.',
    keySpecs: [
      'Not the active PoC runtime — isolated evaluation branch',
      'Numeric loopback 127.0.0.1:47811 zero-synthesis relay',
      'Rejects stale ee_pose samples > 0.25 s',
      'Gated behind head-to-head comparison before any PoC swap'
    ]
  },
  {
    id: 'supervisor',
    title: 'Native Backend Supervisor',
    subtitle: 'ROS 2 Jazzy Process & Guard Watchdog',
    layer: 'supervisor',
    badge: 'DEGRADED_GUARD_DOWN',
    accent: 'amber',
    latency: '0.5 s poll · 5.0 s freshness',
    failClosedContract: 'Latched guard failure: if collision_guard exits or fails health checks, latches DEGRADED_GUARD_DOWN until full restart.',
    verifiedEvidence: 'tools/native_backend/dentobot_backend_supervisor.py · 5/5 commercial tool profiles switch cleanly (~5.5 s) with live guard heartbeat.',
    keySpecs: [
      'Supervises collision_guard, planner & telemetry services',
      'States: STARTING → READY → DEGRADED_GUARD_DOWN → STOPPED',
      'Client planners refuse unless status file is READY & ≤ 5.0 s fresh',
      'Isolated OS process groups with 5.0 s clean teardown'
    ]
  },
  {
    id: 'guard',
    title: 'C++ MoveIt Collision Guard',
    subtitle: 'collision_guard.cpp + Pure C++ Geometry Headers',
    layer: 'guard',
    badge: 'p50 40.4 ms · ~1e-14 mm FCL',
    accent: 'emerald',
    latency: 'p50 40.4 ms / 15–20 Hz async',
    failClosedContract: 'Immutable 1.000 mm floor; any NaN/Inf/empty mesh/non-rigid transform immediately refuses; physical execution locked False.',
    verifiedEvidence: 'Compiled guard verified 1.000064 mm PASS / 0.999039 mm REFUSED (8/8 Jazzy ctest, -33.3% ClearApproach queries) · MoveIt2 /compute_fk <= 7.7e-8 mm across 5/5 tools (7–18 mm).',
    keySpecs: [
      'Certified-far AABB lower bound (≥ 10 mm) skips distant pairs with proof',
      'Swept-segment bisection (C-02a): 1.0 mm tool / 2.0 mm housing, depth ≤ 12',
      'Continuous certificate: d(a) + d(b) - T > 2 × 1.000 mm',
      '15–20 Hz async FCL guard integrated with unified realbus execution path'
    ]
  },
  {
    id: 'ai',
    title: 'Isolated AI Inference Venv',
    subtitle: 'dentobot_inference · TotalSegmentator 2.16',
    layer: 'ai',
    badge: '60 Labels · External Venv',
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
    title: 'Unified RealBus + SimBus HAL',
    subtitle: '5× Feetech STS3215 (IDs 2–6) · SimBus Verified',
    layer: 'hardware',
    badge: 'SIMBUS VERIFIED · ARMING LOCKED',
    accent: 'crimson',
    latency: '50 Hz <= 0.50 mm TCP Tube',
    failClosedContract: 'Software-verified on SimBus; physical arming locked in build (STEP10B=False); read-only OBSERVE allows PING (0x01) + READ (0x02) only.',
    verifiedEvidence: 'Unified realbus driver with single-axis proof, quantization-aware encoder-jitter tolerance, and 50 Hz <= 0.50 mm TCP tube; physical bench commissioning pending.',
    keySpecs: [
      '3 position-mode (IDs 3,5,6) + 2 wheel-mode (IDs 2,4) matching 3R+2P',
      'Read-only Step 10A handshake + E-stop, 0.25 s watchdog, deadman pedal',
      '50 Hz Fritsch–Carlson monotone cubic trajectory executor',
      'C0–C11 commissioning: software-verified on SimBus; physical bench pending'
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
    shortLabel: '01 · Bounds',
    title: 'Verified Physical Accuracy & Safety Bounds',
    subtitle: 'Scoped Kinematics Parity, Fail-Closed Collision Geometry & Registration Safety Gates',
    durationHint: '2 min',
    speakerHook:
      'Lead with verifiable physical bounds rather than software volume: < 0.001 mm FK parity across 5 tool profiles, 1.000 mm immutable collision floor, <= 1.00 mm TRE & opening-drift refusal, and <= 0.50 mm 50 Hz TCP tracking.',
    talkingPoints: [
      '5/5 commercial tool profiles (7 / 10 / 12 / 15 / 18 mm) verified at <= 7.7e-8 mm MoveIt2 /compute_fk parity with ~5.5 s automated switching.',
      'Immutable 1.000 mm C++ collision floor (~1e-14 mm FCL parity, 40.4 ms median latency) + 75/75 live-guarded automated stress run (85 min, 0 restarts).',
      'Software-verified on SimBus; physical arming stays locked in build (STEP10B=False) while physical bench commissioning & dentist trajectory validation are pending.'
    ],
    profNiravQA: {
      q: 'Which parts are physically validated vs software-verified today?',
      a: 'Kinematics (< 0.001 mm FK parity), C++ FCL guard (~1e-14 mm), Kabsch/opening-drift gates, and SimBus/OBSERVE motor telemetry are software-verified. Physical bench commissioning and clinician-defined trajectories remain explicitly pending.'
    }
  },
  {
    index: 1,
    id: 'act-2',
    shortLabel: '02 · Pipeline',
    title: 'End-to-End Engineering Pipeline',
    subtitle: 'Steps 0 → 10: Template-Off 3D Fiducials, 40.0 mm Hard Cap & Opening-Drift Refusal',
    durationHint: '3 min',
    speakerHook:
      'Walk the active PoC pipeline on 3D Slicer 5.10 + ROS 2: Template is now DEFAULT OFF (4A → 5C → 6), opening is hard-capped at 40.0 mm, and post-registration replanning auto-refuses > 1.00 mm opening drift.',
    talkingPoints: [
      'Step 3 is the sole opening authority with a hard 40.0 mm clinical cap; Step 5C uses authoritative 3D opened-jaw fiducial picking (<= 0.027 mm) with safe CBCT snap (<= 1.5 mm, 1-click revert).',
      'Step 8A enforces dual-jaw Kabsch SVD (FRE ≤ 0.75 mm, TRE ≤ 1.00 mm) and auto-refuses > 1.00 mm implied-opening drift; Step 8B runs pure Python+NumPy kinematics simulation (no dynamics).',
      'Step 9/10 run the unified realbus driver (OBSERVE, 50 Hz <= 0.50 mm TCP tube, 15–20 Hz async FCL guard) with Step 10B powered execution locked False in build.'
    ],
    profNiravQA: {
      q: 'How do you prevent unmeasured jaw opening shift from corrupting registration?',
      a: 'Step 8A isolates U#/L# per-jaw frames, enforces FRE ≤ 0.75 mm and bias-inclusive TRE ≤ 1.00 mm, and post-registration replanning automatically refuses any > 1.00 mm implied-opening drift.'
    }
  },
  {
    index: 2,
    id: 'act-3',
    shortLabel: '03 · 3D URDF',
    title: 'Live 3D URDF v3.1 & 5 Tool Profiles',
    subtitle: 'Interactive 5-DOF R-P-P-R-R Kinematics, 7/10/12/15/18 mm Tools & Synthetic Geometry Study',
    durationHint: '4 min',
    speakerHook:
      'Switch across all 5 commercial tool profiles (7/10/12/15/18 mm) and jog J1–J5 live. All tooth poses are strictly synthetic engineering geometry benchmarks — never clinical reachability claims.',
    talkingPoints: [
      'Every joint position in this 3D stage is computed directly from the URDF v3.1 serial chain (R-P-P-R-R) in coreMath.json.',
      'FDI 31 historical Home refusal: spindle grazed lip_slab by 0.088 mm at Home (16.2 mm standoff, 2 bisection steps), while PE/EN/TG stayed +7.93 to +9.89 mm clear.',
      '40.0 mm is the hard clinical opening cap; dragging the slider past 40.0 mm is flagged as non-clinical sensitivity exploration only.'
    ],
    profNiravQA: {
      q: 'Are these tooth trajectories validated clinical endodontic access paths?',
      a: 'No — these are synthetic engineering geometry studies used strictly to stress-test kinematics and the C++ collision guard. Clinician-defined trajectories and clinical validation are pending.'
    }
  },
  {
    index: 3,
    id: 'act-4',
    shortLabel: '04 · Safety Arch',
    title: 'Active PoC vs Isolated Prototype Architecture',
    subtitle: '3D Slicer 5.10 + ROS 2 Active PoC · C++ Collision Guard · Unified RealBus (Arming Locked)',
    durationHint: '3 min',
    speakerHook:
      'Keep runtime boundaries crystal clear: 3D Slicer 5.10 + slicer_ros2 is the active PoC runtime, while standalone DentoStudio (SlicerCAT + :47811) is an isolated parallel prototype gated for post-PoC evaluation.',
    talkingPoints: [
      'Active PoC: 3D Slicer 5.10 + slicer_ros2 passed a 75/75 live-guarded automated stress run (85 min, 0 restarts, flat 0.46 s median export).',
      'Isolated Prototype: DentoStudio (4-zone Astra shell + Proof Drawer) stays in a separate evaluation branch until head-to-head comparison studies conclude.',
      'C++ Collision Guard enforces the immutable 1.000 mm floor (~1e-14 mm FCL parity, 40.4 ms median latency) and 15–20 Hz async protection alongside realbus.'
    ],
    profNiravQA: {
      q: 'Is DentoStudio running the live PoC right now?',
      a: 'No. The active PoC runs on 3D Slicer 5.10 + slicer_ros2. DentoStudio is an isolated post-PoC prototype branch that will only be considered after head-to-head evaluation.'
    }
  },
  {
    index: 4,
    id: 'act-5',
    shortLabel: '05 · Verification',
    title: 'Scoped Verification Parity & C0–C11 Ladder',
    subtitle: 'Scoped Numeric Parity Receipts & SimBus-Verified Commissioning Gates (Physical Bench Pending)',
    durationHint: '2.5 min',
    speakerHook:
      'Cite exact scoped verification bounds rather than blanket claims: MoveIt2 FK <= 7.7e-8 mm, C++ FCL ~1e-14 mm, and 3-PID reload 1.4e-14 mm. C0–C11 is software-verified on SimBus with physical bench commissioning pending.',
    talkingPoints: [
      'Scoped numeric parity: MoveIt2 /compute_fk <= 7.7e-8 mm across 5/5 tool profiles, C++ FCL ~1e-14 mm, 3-PID save-close-reopen 1.4e-14 mm.',
      'Read-only bus observer (OBSERVE / PING+READ) profiled all 5 STS3215 servos with torque OFF and caught a physical EEPROM angle-limit mismatch (ID 2 vs ID 4).',
      'C0–C11 commissioning gates are software-verified on SimBus; physical bench commissioning remains explicitly pending with STEP10B=False locked in build.'
    ],
    profNiravQA: {
      q: 'Is the physical bench cleared for powered trajectory execution?',
      a: 'No. C0–C11 is software-verified on SimBus and read-only telemetry/single-axis proof are implemented, while physical bench commissioning stays pending with powered arming locked False in build.'
    }
  },
  {
    index: 5,
    id: 'act-6',
    shortLabel: '06 · Labs',
    title: 'Interactive Algorithm Verification Labs',
    subtitle: 'Live Browser Verification: 5-DOF FK, Kabsch & Drift Gate, C-02a Bisection & Monte Carlo',
    durationHint: '1.5 min + Live Q&A',
    speakerHook:
      'Jump straight into the 4 core interactive labs to perturb joint angles, registration drift, swept segments, or flexural rigidity EI live.',
    talkingPoints: [
      'Lab 01: 9-transform URDF v3.1 FK & Rodrigues TMJ coupling (40.0 mm hard clinical cap).',
      'Lab 02: Dual-jaw Kabsch SVD, Fitzpatrick–West TRE, 10× molar root overlay & > 1.00 mm opening-drift auto-refusal gate.',
      'Lab 03 & Lab 04: C-02a anti-tunneling bisection + deterministic 2,000-sample Monte Carlo & OAT Sensitivity Tornado.'
    ],
    profNiravQA: {
      q: 'Can we perturb opening drift or cutting load live right now?',
      a: 'Yes — open Lab Companion Mode to toggle > 1.00 mm opening-drift auto-refusal in Lab 02 or drag flexural rigidity EI and backlash sliders live in Lab 04.'
    }
  }
];

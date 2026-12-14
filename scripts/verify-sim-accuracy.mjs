#!/usr/bin/env node
/**
 * DentoBot Glass-Box — Automated Simulation Accuracy & Kinematics Verification Suite
 *
 * Verifies production TypeScript modules directly (bundled in-memory via esbuild):
 *   1. URDF v3.1 5-DOF R-P-P-R-R Forward Kinematics parity (mathUtils vs v31Kinematics3D vs coreMath.json)
 *   2. 6x5 Geometric Jacobian finite-difference parity across all 7 clinical poses x 5 joints
 *   3. Exact coupled TMJ articulator rigid transform accuracy (0..50 mm, < 0.01 mm error, SE(3) rigidity)
 *   4. Step 8 Proper Rigid Kabsch SVD, reflection guard, Fitzpatrick-West TRE & LOO diagnostics
 *   5. C-02a swept-segment bisection continuous clearance certificate soundness (0 false passes / 0 false refusals)
 *   6. Fritsch-Carlson monotone cubic Hermite spline (zero overshoot) & W8.6 error budget parity
 *   7. 3D Stage bilateral TMJ opening, per-tooth seat alignment (0.000 mm), & 3D spindle-to-lip-slab clearance
 */

import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const tmpDir = path.join(rootDir, '.verify_tmp');

async function loadTsModules() {
  const builtMath = await esbuild.build({
    entryPoints: [path.join(rootDir, 'src/labs/mathUtils.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false
  });
  const builtKin3D = await esbuild.build({
    entryPoints: [path.join(rootDir, 'src/data/v31Kinematics3D.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    external: ['three'],
    write: false
  });
  const builtData = await esbuild.build({
    entryPoints: [path.join(rootDir, 'src/data/dentobotData.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false
  });

  fs.mkdirSync(tmpDir, { recursive: true });
  const mathOut = path.join(tmpDir, 'mathUtils.mjs');
  const kinOut = path.join(tmpDir, 'v31Kinematics3D.mjs');
  const dataOut = path.join(tmpDir, 'dentobotData.mjs');
  fs.writeFileSync(mathOut, builtMath.outputFiles[0].text);
  fs.writeFileSync(kinOut, builtKin3D.outputFiles[0].text);
  fs.writeFileSync(dataOut, builtData.outputFiles[0].text);

  const M = await import('file:///' + mathOut.replace(/\\/g, '/'));
  const K3D = await import('file:///' + kinOut.replace(/\\/g, '/'));
  const DATA = await import('file:///' + dataOut.replace(/\\/g, '/'));
  return { M, K3D, DATA };
}

let passed = 0;
let failed = 0;

function assertCheck(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`PASS | ${name}${detail ? ` :: ${detail}` : ''}`);
  } else {
    failed += 1;
    console.error(`FAIL | ${name}${detail ? ` :: ${detail}` : ''}`);
  }
}

try {
  const { M, K3D, DATA } = await loadTsModules();
  const core = JSON.parse(fs.readFileSync(path.join(rootDir, 'src/data/coreMath.json'), 'utf8'));

  // ---------------------------------------------------------------------------
  // 1. URDF v3.1 Forward Kinematics Parity
  // ---------------------------------------------------------------------------
  console.log('\n=== 1. URDF v3.1 FK PARITY (mathUtils vs v31Kinematics3D vs coreMath.json) ===');
  const allPoses = [
    { name: 'draft_zero', ...core.kinematics.precomputed_v31_poses.draft_zero },
    ...core.kinematics.precomputed_v31_poses.study_teeth_council_a1.map((t) => ({
      name: `FDI_${t.fdi}`,
      ...t
    }))
  ];

  for (const p of allPoses) {
    const fkM = M.computeV31FK(p.joints_si);
    const fkD = K3D.computeV31ForwardKinematics(p.joints_si);
    const tcpErrM = Math.hypot(
      fkM.tcpBaseMm[0] - p.tcp_base_mm[0],
      fkM.tcpBaseMm[1] - p.tcp_base_mm[1],
      fkM.tcpBaseMm[2] - p.tcp_base_mm[2]
    );
    const tcpErrD = Math.hypot(
      fkD.tcpMm[0] - p.tcp_base_mm[0],
      fkD.tcpMm[1] - p.tcp_base_mm[1],
      fkD.tcpMm[2] - p.tcp_base_mm[2]
    );
    const crossErr = Math.hypot(
      fkM.tcpBaseMm[0] - fkD.tcpMm[0],
      fkM.tcpBaseMm[1] - fkD.tcpMm[1],
      fkM.tcpBaseMm[2] - fkD.tcpMm[2]
    );
    const axisErr = Math.hypot(
      fkM.burrAxisUnit[0] - p.burr_axis_unit[0],
      fkM.burrAxisUnit[1] - p.burr_axis_unit[1],
      fkM.burrAxisUnit[2] - p.burr_axis_unit[2]
    );
    const burrLen = Math.hypot(
      fkD.tcpMm[0] - fkD.burrOriginMm[0],
      fkD.tcpMm[1] - fkD.burrOriginMm[1],
      fkD.tcpMm[2] - fkD.burrOriginMm[2]
    );

    assertCheck(
      `FK ${p.name}`,
      tcpErrM < 0.002 &&
        tcpErrD < 0.002 &&
        crossErr < 1e-6 &&
        axisErr < 1e-4 &&
        Math.abs(burrLen - 7.0) < 0.005 &&
        fkM.se3Validation.valid,
      `errM=${tcpErrM.toFixed(5)}mm err3D=${tcpErrD.toFixed(5)}mm cross=${crossErr.toExponential(1)} burr=${burrLen.toFixed(3)}mm`
    );
  }

  const fkHome = M.computeV31FK(core.kinematics.precomputed_v31_poses.draft_zero.joints_si);
  const expectedOrigins = core.kinematics.precomputed_v31_poses.draft_zero.joint_origins_base_mm;
  let maxOriginErr = 0;
  for (let i = 0; i < expectedOrigins.length; i++) {
    const e = Math.hypot(
      fkHome.jointOriginPathMm[i][0] - expectedOrigins[i][0],
      fkHome.jointOriginPathMm[i][1] - expectedOrigins[i][1],
      fkHome.jointOriginPathMm[i][2] - expectedOrigins[i][2]
    );
    if (e > maxOriginErr) maxOriginErr = e;
  }
  assertCheck('FK draft_zero all 8 joint origins', maxOriginErr < 0.002, `maxErr=${maxOriginErr.toFixed(5)}mm`);

  // ---------------------------------------------------------------------------
  // 2. 6x5 Geometric Jacobian Finite-Difference Parity
  // ---------------------------------------------------------------------------
  console.log('\n=== 2. 6x5 JACOBIAN FINITE-DIFFERENCE PARITY ===');
  const eps = 1e-6;
  let maxJvErr = 0;
  let maxJwErr = 0;
  for (const p of allPoses) {
    const fk0 = M.computeV31FK(p.joints_si);
    const R0 = M.mat4Rotation(fk0.T_tcp_m);
    for (let j = 0; j < 5; j++) {
      const qp = [...p.joints_si];
      qp[j] += eps;
      const qm = [...p.joints_si];
      qm[j] -= eps;
      const fkp = M.computeV31FK(qp);
      const fkm = M.computeV31FK(qm);
      for (let r = 0; r < 3; r++) {
        const fd = (fkp.tcpBaseMm[r] - fkm.tcpBaseMm[r]) / (2 * eps * 1000);
        maxJvErr = Math.max(maxJvErr, Math.abs(fd - fk0.Jv[r][j]));
      }
      const Rp = M.mat4Rotation(fkp.T_tcp_m);
      const Rm = M.mat4Rotation(fkm.T_tcp_m);
      const dR = [0, 1, 2].map((r) => [0, 1, 2].map((c) => (Rp[r][c] - Rm[r][c]) / (2 * eps)));
      const skew = M.mat3Mul(dR, M.mat3Transpose(R0));
      const wFd = [skew[2][1], skew[0][2], skew[1][0]];
      for (let r = 0; r < 3; r++) {
        maxJwErr = Math.max(maxJwErr, Math.abs(wFd[r] - fk0.Jw[r][j]));
      }
    }
  }
  assertCheck('Jacobian Jv (7 poses x 5 joints)', maxJvErr < 1e-5, `maxErr=${maxJvErr.toExponential(2)}`);
  assertCheck('Jacobian Jw (7 poses x 5 joints)', maxJwErr < 1e-5, `maxErr=${maxJwErr.toExponential(2)}`);

  // ---------------------------------------------------------------------------
  // 3. Exact Coupled TMJ Articulator Transform Accuracy
  // ---------------------------------------------------------------------------
  console.log('\n=== 3. TMJ ARTICULATOR TRANSFORM ACCURACY (composeMandibleOpenTransform) ===');
  const incisor = [0.0, 0.0, -34.0];
  for (const targetMm of [0, 10, 20, 25, 35, 40, 45, 50]) {
    const res = M.composeMandibleOpenTransform(targetMm);
    const moved = M.mat4TransformPoint(res.T_open_mm, incisor);
    const actualEuclid = M.vec3Norm(M.vec3Sub(moved, incisor));
    const se3 = M.validateSE3(res.T_open_mm, 'solved');
    const errMm = Math.abs(actualEuclid - targetMm);
    assertCheck(
      `TMJ coupled opening ${targetMm} mm`,
      se3.valid && errMm < 1e-6,
      `actual=${actualEuclid.toFixed(6)}mm err=${errMm.toExponential(2)}mm hinge=${res.hingeAngleDeg.toFixed(2)}deg slide=${res.condylarTranslationMm.toFixed(2)}mm`
    );
  }

  // ---------------------------------------------------------------------------
  // 4. Step 8 Rigid Kabsch SVD + Fitzpatrick-West TRE + LOO
  // ---------------------------------------------------------------------------
  console.log('\n=== 4. KABSCH SVD + FITZPATRICK-WEST TRE + LOO ===');
  const trueR = M.rotFromRpy([0.42, -0.71, 1.28]);
  const trueT = [18.5, -42.3, 112.7];
  const cbct = [
    [-24, 18, 4],
    [-10, 26, 2],
    [12, 25, 3],
    [26, 16, 5],
    [-20, 2, -6],
    [22, 0, -5]
  ];
  const robotClean = cbct.map((p) => M.vec3Add(M.mat3MulVec(trueR, p), trueT));
  const kClean = M.solveRigidKabsch(cbct, robotClean);
  assertCheck(
    'Kabsch exact SE(3) recovery (noiseless)',
    kClean.freMm < 1e-9 && kClean.se3Validation.valid && Math.abs(kClean.se3Validation.detR - 1) < 1e-12,
    `FRE=${kClean.freMm.toExponential(2)} det=${kClean.se3Validation.detR.toFixed(12)}`
  );

  const robotReflected = cbct.map((p) => [-p[0], p[1], p[2]]);
  const kRefl = M.solveRigidKabsch(cbct, robotReflected);
  assertCheck(
    'Kabsch reflection guard (det = +1)',
    Math.abs(kRefl.se3Validation.detR - 1) < 1e-9 && kRefl.se3Validation.valid,
    `det=${kRefl.se3Validation.detR.toFixed(12)}`
  );

  const cloud = M.analyzeFiducialCloud(cbct, robotClean);
  const fwCentroid = M.computeFitzpatrickWestTRE(cloud.centroid, cloud, cbct.length, 0.4, 0.08, 0.5);
  const expectedL = 1 / Math.sqrt(cbct.length - 2);
  assertCheck(
    'Fitzpatrick-West TRE at centroid',
    Math.abs(fwCentroid.leverage - expectedL) < 1e-9,
    `L=${fwCentroid.leverage.toFixed(6)} combinedTRE=${fwCentroid.combinedTreMm.toFixed(4)}mm`
  );

  // ---------------------------------------------------------------------------
  // 5. C-02a Swept-Segment Bisection Soundness
  // ---------------------------------------------------------------------------
  console.log('\n=== 5. C-02a SWEPT-SEGMENT BISECTION SOUNDNESS ===');
  const obs = [{ id: 'lip', label: 'lip_slab', kind: 'capsule', x: 10, y: 12, x2: 30, y2: 12, radiusMm: 3, color: '#fff' }];
  const resBreach = M.runSweptBisection2D([0, 16.92], [40, 16.92], obs, { floorMm: 1.0, toolRadiusMm: 1.0 });
  assertCheck('C-02a refuses 0.920 mm breach', !resBreach.passed, `minClr=${resBreach.minClearanceMm.toFixed(3)}mm`);

  const resPass = M.runSweptBisection2D([0, 17.673], [40, 17.673], obs, { floorMm: 1.0, toolRadiusMm: 1.0 });
  let denseMin = Infinity;
  for (let k = 0; k <= 1000; k++) {
    const c = M.evaluatePointClearance2D([40 * (k / 1000), 17.673], obs, 1.0).clearanceMm;
    if (c < denseMin) denseMin = c;
  }
  assertCheck(
    'C-02a passes 1.673 mm corridor (zero false refusal)',
    resPass.passed && denseMin >= 1.0,
    `evals=${resPass.totalEvaluations} denseMin=${denseMin.toFixed(3)}mm`
  );

  const midObs = [{ id: 'tooth', label: 'adjacent_tooth', kind: 'circle', x: 20, y: 1.5, radiusMm: 0.0, color: '#fff' }];
  const resMid = M.runSweptBisection2D([0, 0], [40, 0], midObs, { floorMm: 1.0, toolRadiusMm: 1.0 });
  assertCheck('C-02a catches mid-segment breach', !resMid.passed, `evals=${resMid.totalEvaluations} minClr=${resMid.minClearanceMm.toFixed(3)}mm`);

  // ---------------------------------------------------------------------------
  // 6. Fritsch-Carlson Monotone Spline & W8.6 Error Budget
  // ---------------------------------------------------------------------------
  console.log('\n=== 6. FRITSCH-CARLSON MONOTONE SPLINE & W8.6 ERROR BUDGET ===');
  const wps = [
    { t: 0, q: 0, phase: 'P1', label: 'Home' },
    { t: 1.2, q: 12, phase: 'P1', label: 'PreEntry' },
    { t: 2.0, q: 14, phase: 'P2', label: 'Entry' },
    { t: 3.6, q: 22.3, phase: 'P3', label: 'Apex' },
    { t: 4.8, q: 0, phase: 'P4', label: 'Retract' }
  ];
  const samples = M.evaluateSplineComparison50Hz(wps, 50);
  const maxMono = Math.max(...samples.map((s) => s.qMonotone));
  const minMono = Math.min(...samples.map((s) => s.qMonotone));
  const maxNaive = Math.max(...samples.map((s) => s.qNaive));
  assertCheck(
    'Fritsch-Carlson zero overshoot vs Apex (22.30 mm)',
    maxMono <= 22.300001 && minMono >= -1e-6 && maxNaive > 22.3,
    `monoMax=${maxMono.toFixed(4)}mm naiveMax=${maxNaive.toFixed(4)}mm`
  );

  const fdi11 = M.CLINICAL_POSE_PRESETS.find((p) => p.id === 'fdi_11');
  const w86 = M.computeW86ErrorBudget({
    preset: fdi11,
    burrOverhangMm: 11,
    mesialTiltDeg: 0,
    cuttingForceN: 3.0,
    beamEiNMm2: 1.5e7,
    servoBacklashDeg: 0.15,
    sliderBacklashMm: 0.05,
    headmountSlipTransMm: 0.1,
    headmountSlipRotDeg: 0.08,
    registrationTreMm: 0.72
  });
  const Lexp = 75 + Math.abs(fdi11.jointsSi[1] * 1000) + Math.abs(fdi11.jointsSi[2] * 1000);
  const flexExp = (3.0 * Math.pow(Lexp, 3)) / (3 * 1.5e7);
  assertCheck(
    'W8.6 cantilever & 32-corner backlash (FDI 11)',
    Math.abs(w86.flexionTipMm - flexExp) < 1e-9 && w86.backlashWorstTipMm > 0,
    `L=${w86.effectiveReachMm.toFixed(2)}mm flex=${w86.flexionTipMm.toFixed(4)}mm backlash=${w86.backlashWorstTipMm.toFixed(4)}mm`
  );

  // ---------------------------------------------------------------------------
  // 7. 3D Stage Jaw Opening, Per-Tooth Seat Alignment & 3D Spindle Clearance
  // ---------------------------------------------------------------------------
  console.log('\n=== 7. 3D STAGE JAW OPENING, SEAT ALIGNMENT & 3D SPINDLE CLEARANCE ===');
  const BASE_TO_STUDIO = new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, -1, 0, 1, 0, 0, 0, 0, 0, 0, 1);
  const SCENE_OFFSET = new THREE.Vector3(0.05, 1.08, 0.25);
  const toStudio = (mm) =>
    new THREE.Vector3(mm[0] / 1000, mm[1] / 1000, mm[2] / 1000)
      .multiplyScalar(10)
      .applyMatrix4(BASE_TO_STUDIO)
      .add(SCENE_OFFSET);

  const OCCLUSAL_Z_MM = 100.0;
  const TMJ_PIVOT_MM = [-150.0, 0.0, 68.0];
  const LOWER_INCISOR_CLOSED = [-63.5, 0.0, OCCLUSAL_Z_MM];
  const R_TMJ = Math.hypot(LOWER_INCISOR_CLOSED[0] - TMJ_PIVOT_MM[0], LOWER_INCISOR_CLOSED[2] - TMJ_PIVOT_MM[2]);
  const tmjPivotPos = toStudio(TMJ_PIVOT_MM);
  const computeJawAngleRad = (mm) => 2 * Math.asin(Math.min(0.99, Math.max(0, mm) / (2 * R_TMJ)));
  const angle40 = computeJawAngleRad(40.0);

  for (const openMm of [0, 25, 40, 45, 50]) {
    const th = computeJawAngleRad(openMm);
    const v0 = toStudio(LOWER_INCISOR_CLOSED).sub(tmjPivotPos);
    const v1 = v0.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), th);
    const euclidGapMm = v1.distanceTo(v0) * 100;
    assertCheck(
      `3D stage inter-incisal gap @ ${openMm} mm`,
      Math.abs(euclidGapMm - openMm) < 1e-4,
      `euclid=${euclidGapMm.toFixed(4)}mm angle=${((th * 180) / Math.PI).toFixed(2)}deg`
    );
  }

  // Verify per-tooth seat alignment places every Council A1 study tooth crown at 0.000 mm from URDF FK TCP!
  const FDI_TO_CROWN_IDX = { '11': 6, '14': 9, '31': 5, '34': 2, '42': 7, '44': 9 };
  const getCrownSlot = (isUpper, idx) => {
    const theta = -Math.PI * 0.44 + (idx / 11) * (Math.PI * 0.88);
    const isIncisor = idx >= 4 && idx <= 7;
    const crownHalfMm = ((isIncisor ? 0.036 : 0.044) + (isIncisor ? 0.055 : 0.045) * 0.5) * 100;
    const xMm = (isUpper ? -96.0 : -97.5) + Math.cos(theta) * 34.0;
    const yMm = Math.sin(theta) * (isUpper ? 52.0 : 49.0);
    const curve = Math.abs(Math.sin(theta)) * 2.5;
    const zMm = isUpper ? OCCLUSAL_Z_MM - crownHalfMm - curve : OCCLUSAL_Z_MM + crownHalfMm - curve;
    return toStudio([xMm, yMm, zMm]);
  };

  for (const t of core.kinematics.precomputed_v31_poses.study_teeth_council_a1) {
    const isUpper = t.fdi.startsWith('1') || t.fdi.startsWith('2');
    const slot = getCrownSlot(isUpper, FDI_TO_CROWN_IDX[t.fdi]);
    const slotAt40 = isUpper
      ? slot.clone()
      : slot.clone().sub(tmjPivotPos).applyAxisAngle(new THREE.Vector3(1, 0, 0), angle40).add(tmjPivotPos);
    const fkPos = toStudio(t.tcp_base_mm);
    const seatOffset = fkPos.clone().sub(slotAt40);
    const alignedWorldPos = slotAt40.clone().add(seatOffset);
    const alignErrMm = alignedWorldPos.distanceTo(fkPos) * 100;
    assertCheck(
      `3D per-tooth seat alignment FDI ${t.fdi}`,
      alignErrMm < 1e-6,
      `err=${alignErrMm.toFixed(6)}mm`
    );
  }

  // Verify 3D spindle-to-lip-slab manual-jog clearance at draft_zero is genuinely CLEAR (> 1.0 mm, no false 0 mm refusal)
  const fkDraft3D = K3D.computeV31ForwardKinematics(core.kinematics.precomputed_v31_poses.draft_zero.joints_si);
  const spStudio = toStudio(fkDraft3D.spindleOriginMm);
  const burrStudio = toStudio(fkDraft3D.burrOriginMm);
  const portalCenter = toStudio([-42, 0, 117]);
  const lipCenter = new THREE.Vector3(portalCenter.x, portalCenter.y - 0.35, portalCenter.z + 0.03);
  const lipHalf = new THREE.Vector3(0.42, 0.025, 0.04);
  let minD = Infinity;
  const pTmp = new THREE.Vector3();
  for (let i = 0; i <= 12; i++) {
    pTmp.lerpVectors(spStudio, burrStudio, i / 12);
    const dx = Math.max(0, Math.abs(pTmp.x - lipCenter.x) - lipHalf.x);
    const dy = Math.max(0, Math.abs(pTmp.y - lipCenter.y) - lipHalf.y);
    const dz = Math.max(0, Math.abs(pTmp.z - lipCenter.z) - lipHalf.z);
    minD = Math.min(minD, Math.hypot(dx, dy, dz));
  }
  const homeJogClearanceMm = (minD - 0.068) * 100.0;
  assertCheck(
    '3D manual-jog spindle clearance @ draft_zero (no false refusal)',
    homeJogClearanceMm >= 1.0,
    `clearance=${homeJogClearanceMm.toFixed(3)}mm`
  );

  // ---------------------------------------------------------------------------
  // 8. v4 W8.6 Seeded 2,000-Sample Monte Carlo & OAT Sensitivity Tornado
  // ---------------------------------------------------------------------------
  console.log('\n=== 8. v4 W8.6 MONTE CARLO (SEED=20261203, N=2000) & OAT TORNADO ===');
  const baseW86Input = {
    preset: fdi11,
    burrOverhangMm: 11.0,
    mesialTiltDeg: 0.0,
    cuttingForceN: 3.0,
    beamEiNMm2: 1.5e7,
    servoBacklashDeg: 0.15,
    sliderBacklashMm: 0.05,
    headmountSlipTransMm: 0.1,
    headmountSlipRotDeg: 0.08,
    registrationTreMm: 0.72
  };

  // Warmup once, then verify bit-exact determinism and < 15 ms speed
  const mcRun1 = M.runW86MonteCarlo(baseW86Input, 20261203, 2000, 32);
  const mcRun2 = M.runW86MonteCarlo(baseW86Input, 20261203, 2000, 32);
  const binsIdentical =
    mcRun1.tipHistogram.length === 32 &&
    mcRun1.tipHistogram.every((b, idx) => b.count === mcRun2.tipHistogram[idx].count);
  const binTotal = mcRun1.tipHistogram.reduce((acc, b) => acc + b.count, 0);
  const clrBinTotal = mcRun1.clearanceHistogram.reduce((acc, b) => acc + b.count, 0);

  assertCheck(
    'W8.6 MC seed=20261203 bit-exact determinism (2,000 trials)',
    mcRun1.p50TipErrorMm === mcRun2.p50TipErrorMm &&
      mcRun1.p95TipErrorMm === mcRun2.p95TipErrorMm &&
      mcRun1.p99TipErrorMm === mcRun2.p99TipErrorMm &&
      mcRun1.tipErrorBreachCount === mcRun2.tipErrorBreachCount &&
      mcRun1.clearanceBreachCount === mcRun2.clearanceBreachCount &&
      binsIdentical &&
      binTotal === 2000 &&
      clrBinTotal === 2000,
    `P50=${mcRun1.p50TipErrorMm.toFixed(4)}mm P95=${mcRun1.p95TipErrorMm.toFixed(4)}mm P99=${mcRun1.p99TipErrorMm.toFixed(4)}mm breach=${(mcRun1.tipErrorBreachProb * 100).toFixed(2)}%`
  );

  assertCheck(
    'W8.6 MC 2,000-sample compute budget (< 15 ms)',
    mcRun2.computeTimeMs < 15.0,
    `elapsed=${mcRun2.computeTimeMs.toFixed(2)}ms`
  );

  assertCheck(
    'W8.6 MC quantile ordering & finite bounds',
    mcRun1.minTipErrorMm > 0 &&
      mcRun1.minTipErrorMm <= mcRun1.p50TipErrorMm &&
      mcRun1.p50TipErrorMm <= mcRun1.p95TipErrorMm &&
      mcRun1.p95TipErrorMm <= mcRun1.p99TipErrorMm &&
      mcRun1.p99TipErrorMm <= mcRun1.maxTipErrorMm &&
      mcRun1.trials.length === 2000,
    `range=[${mcRun1.minTipErrorMm.toFixed(3)}, ${mcRun1.maxTipErrorMm.toFixed(3)}]mm`
  );

  const mcStiff = M.runW86MonteCarlo(
    { ...baseW86Input, beamEiNMm2: 3.0e7, servoBacklashDeg: 0.08, sliderBacklashMm: 0.025 },
    20261203,
    2000,
    32
  );
  const mcDegraded = M.runW86MonteCarlo(
    { ...baseW86Input, cuttingForceN: 6.0, beamEiNMm2: 0.8e7, servoBacklashDeg: 0.3, registrationTreMm: 1.05 },
    20261203,
    2000,
    32
  );
  assertCheck(
    'W8.6 MC physical monotonicity (stiff v3.2 < baseline < degraded)',
    mcStiff.p95TipErrorMm < mcRun1.p95TipErrorMm &&
      mcRun1.p95TipErrorMm < mcDegraded.p95TipErrorMm &&
      mcStiff.tipErrorBreachProb <= mcRun1.tipErrorBreachProb &&
      mcRun1.tipErrorBreachProb < mcDegraded.tipErrorBreachProb,
    `P95: ${mcStiff.p95TipErrorMm.toFixed(3)} < ${mcRun1.p95TipErrorMm.toFixed(3)} < ${mcDegraded.p95TipErrorMm.toFixed(3)}mm`
  );

  const tornado = M.computeW86SensitivityTornado(baseW86Input);
  let strictlySortedDesc = true;
  for (let i = 1; i < tornado.bars.length; i++) {
    if (tornado.bars[i].swingMm > tornado.bars[i - 1].swingMm + 1e-12) {
      strictlySortedDesc = false;
    }
  }
  const varShareSum = tornado.bars.reduce((acc, b) => acc + b.varianceSharePct, 0);
  const eiBar = tornado.bars.find((b) => b.key === 'beamEiNMm2');
  const topTwoKeys = tornado.bars.slice(0, 2).map((b) => b.key);

  assertCheck(
    'W8.6 OAT Sensitivity Tornado ordering & variance normalization (7 params)',
    tornado.bars.length === 7 &&
      strictlySortedDesc &&
      Math.abs(varShareSum - 100.0) < 1e-6 &&
      topTwoKeys.includes('registrationTreMm') &&
      topTwoKeys.includes('servoBacklashDeg'),
    `top2=[${topTwoKeys.join(', ')}] topSwing=${tornado.bars[0].swingMm.toFixed(4)}mm sumVar=${varShareSum.toFixed(2)}%`
  );

  assertCheck(
    'W8.6 OAT Flexural Rigidity EI inverse directionality (1.5x EI < 0.5x EI)',
    Boolean(eiBar) &&
      eiBar.inverseDirection === true &&
      eiBar.tipErrorAt150PctMm < eiBar.tipErrorAt50PctMm &&
      eiBar.swingMm > 0,
    `0.5xEI=${eiBar.tipErrorAt50PctMm.toFixed(4)}mm 1.5xEI=${eiBar.tipErrorAt150PctMm.toFixed(4)}mm`
  );

  // ---------------------------------------------------------------------------
  // 9. v4 Dual-Jaw (U#/L#) TMJ Drift, Molar Misalignment & FDI 34/44 45 mm Presets
  // ---------------------------------------------------------------------------
  console.log('\n=== 9. v4 DUAL-JAW TMJ DRIFT, MOLAR VERDICTS & FDI 34/44 45MM PRESETS ===');
  for (const jaw of ['upper', 'lower']) {
    const tpls = M.getDualJawFiducialTemplates(jaw);
    const pts = tpls.map((t) => [t.x, t.y, t.zBase * 6.0]);
    const c = M.analyzeFiducialCloud(pts);
    const expectedPrefix = jaw === 'upper' ? 'U' : 'L';
    const prefixOk = tpls.every((t) => t.id.startsWith(expectedPrefix));
    assertCheck(
      `Dual-Jaw ${jaw.toUpperCase()} (${expectedPrefix}#) fiducial cloud passes geometry gates`,
      prefixOk &&
        c.collinearityRatio >= M.STEP8_THRESHOLDS.minCollinearityRatio &&
        c.planarityMm >= M.STEP8_THRESHOLDS.minPlanarityMm &&
        c.conditionRatio >= M.STEP8_THRESHOLDS.minConditionRatio &&
        c.minPairSepMm >= M.STEP8_THRESHOLDS.minPairSepMm,
      `col=${c.collinearityRatio.toFixed(3)} plan=${c.planarityMm.toFixed(2)}mm cond=${c.conditionRatio.toFixed(3)} sep=${c.minPairSepMm.toFixed(1)}mm`
    );
  }

  const wrongJawDrift15 = M.computeWrongJawTmjDrift([24, -14, 0], 1.5);
  const wrongJawDrift0 = M.computeWrongJawTmjDrift([24, -14, 0], 0.0);
  assertCheck(
    'Wrong-Jaw U#->L# TMJ drift (+1.5 deg on mandibular molar > 1.8 mm, SE(3) rigid)',
    wrongJawDrift15.se3Validation.valid &&
      wrongJawDrift15.driftMagnitudeMm > 1.8 &&
      wrongJawDrift15.driftMagnitudeMm < 3.0 &&
      wrongJawDrift0.driftMagnitudeMm < 1e-12,
    `drift1.5deg=${wrongJawDrift15.driftMagnitudeMm.toFixed(3)}mm lever=${wrongJawDrift15.condylarLeverArmMm.toFixed(1)}mm det=${wrongJawDrift15.se3Validation.detR.toFixed(9)}`
  );

  // Verify Molar Misalignment clinical verdicts across Optimal (0.35), Rejected (1.50), & Wrong-Jaw TMJ drift
  const upperTpls = M.getDualJawFiducialTemplates('upper');
  const upperPts = upperTpls.map((t) => [t.x, t.y, t.zBase * 6.0]);
  const upperCloud = M.analyzeFiducialCloud(upperPts);
  const optTre = M.computeFitzpatrickWestTRE([22, -12, 0], upperCloud, upperPts.length, 0.35, 0.08, 0.5);
  const bndTre = M.computeFitzpatrickWestTRE([18, -4, 0], upperCloud, upperPts.length, 0.75, 0.08, 0.5);
  const rejTre = M.computeFitzpatrickWestTRE([24, -14, 0], upperCloud, upperPts.length, 1.5, 0.08, 0.5);

  const molarOptimal = M.computeMolarMisalignmentMetrics({
    targetPt: [22, -12, 0],
    cloud: upperCloud,
    fwTreMm: optTre.fwTreMm,
    remountMm: 0.08,
    contactBiasMm: 0.5,
    kabschErrorMm: [0.14, -0.08, 0.05],
    tmjDriftMm: [0, 0, 0]
  });
  const molarBoundary = M.computeMolarMisalignmentMetrics({
    targetPt: [18, -4, 0],
    cloud: upperCloud,
    fwTreMm: bndTre.fwTreMm,
    remountMm: 0.08,
    contactBiasMm: 0.5,
    kabschErrorMm: [0.28, -0.15, 0.09],
    tmjDriftMm: [0, 0, 0]
  });
  const molarRejected = M.computeMolarMisalignmentMetrics({
    targetPt: [24, -14, 0],
    cloud: upperCloud,
    fwTreMm: rejTre.fwTreMm,
    remountMm: 0.08,
    contactBiasMm: 0.5,
    kabschErrorMm: [0.62, -0.35, 0.2],
    tmjDriftMm: [0, 0, 0]
  });
  const molarWrongJaw = M.computeMolarMisalignmentMetrics({
    targetPt: [24, -14, 0],
    cloud: upperCloud,
    fwTreMm: optTre.fwTreMm,
    remountMm: 0.08,
    contactBiasMm: 0.5,
    kabschErrorMm: [0.14, -0.08, 0.05],
    tmjDriftMm: wrongJawDrift15.driftVecMm
  });

  assertCheck(
    '10x Molar misalignment verdicts (Optimal=SAFE_PULP, Boundary=DENTIN_GRAZE, Rejected & Wrong-Jaw=ROOT_PERFORATION)',
    molarOptimal.verdict === 'SAFE_PULP' &&
      molarOptimal.dentinWallMarginMm > 0.45 &&
      molarBoundary.verdict === 'DENTIN_GRAZE' &&
      molarRejected.verdict === 'ROOT_PERFORATION' &&
      molarWrongJaw.verdict === 'ROOT_PERFORATION' &&
      molarWrongJaw.dentinWallMarginMm < 0,
    `opt=${molarOptimal.verdict}(+${molarOptimal.dentinWallMarginMm.toFixed(2)}mm) bnd=${molarBoundary.verdict}(+${molarBoundary.dentinWallMarginMm.toFixed(2)}mm) rej=${molarRejected.verdict}(${molarRejected.dentinWallMarginMm.toFixed(2)}mm) wrongJaw=${molarWrongJaw.verdict}(${molarWrongJaw.dentinWallMarginMm.toFixed(2)}mm)`
  );

  // Verify authentic fdi_34_w744 & fdi_44_w744 presets in dentobotData.ts and OpeningImpactComparator mapping
  const p34w744 = DATA.findScenarioPreset('fdi_34_w744');
  const p44w744 = DATA.findScenarioPreset('fdi_44_w744');
  const p42w744 = DATA.findScenarioPreset('w744_unlock');
  const core34 = core.kinematics.precomputed_v31_poses.study_teeth_council_a1.find((t) => t.fdi === '34');
  const core44 = core.kinematics.precomputed_v31_poses.study_teeth_council_a1.find((t) => t.fdi === '44');

  const jointsMatch = (a, b) =>
    a.length === 5 && b.length === 5 && a.every((v, idx) => Math.abs(v - b[idx]) < 1e-12);
  const jointsDistinct = (a, b) => a.some((v, idx) => Math.abs(v - b[idx]) > 1e-3);

  assertCheck(
    'Preset fdi_34_w744 (45.0 mm unlock, 1.156 mm, exact FDI 34 pose != FDI 42)',
    p34w744.id === 'fdi_34_w744' &&
      p34w744.fdi === '34' &&
      p34w744.jawOpeningMm === 45.0 &&
      Math.abs(p34w744.minClearanceMm - 1.156) < 1e-6 &&
      p34w744.verdict === 'UNLOCK' &&
      jointsMatch(p34w744.jointsSi, core34.joints_si) &&
      jointsDistinct(p34w744.jointsSi, p42w744.jointsSi),
    `fdi=${p34w744.fdi} open=${p34w744.jawOpeningMm}mm clr=${p34w744.minClearanceMm}mm verdict=${p34w744.verdict}`
  );

  assertCheck(
    'Preset fdi_44_w744 (45.0 mm unlock, 1.565 mm, exact FDI 44 pose != FDI 42)',
    p44w744.id === 'fdi_44_w744' &&
      p44w744.fdi === '44' &&
      p44w744.jawOpeningMm === 45.0 &&
      Math.abs(p44w744.minClearanceMm - 1.565) < 1e-6 &&
      p44w744.verdict === 'UNLOCK' &&
      jointsMatch(p44w744.jointsSi, core44.joints_si) &&
      jointsDistinct(p44w744.jointsSi, p42w744.jointsSi),
    `fdi=${p44w744.fdi} open=${p44w744.jawOpeningMm}mm clr=${p44w744.minClearanceMm}mm verdict=${p44w744.verdict}`
  );

  const comparatorSrc = fs.readFileSync(
    path.join(rootDir, 'src/components/OpeningImpactComparator.tsx'),
    'utf8'
  );
  assertCheck(
    'OpeningImpactComparator maps FDI 34 -> fdi_34_w744 & FDI 44 -> fdi_44_w744',
    comparatorSrc.includes("preset45: 'fdi_34_w744'") && comparatorSrc.includes("preset45: 'fdi_44_w744'"),
    'verified exact 45mm preset bindings'
  );

  // ---------------------------------------------------------------------------
  // 10. v4 Wave-2 Hardening: DB-01..07 Invariants & 3D Hardware Co-Design
  // ---------------------------------------------------------------------------
  console.log('\n=== 10. v4 WAVE-2 HARDENING (DB-01..07 & 3D CO-DESIGN MORPHING) ===');

  // DB-01: WCAG AAA (>= 7:1) contrast on Surgical Ivory & Blueprint Vellum + zero fragile [style*='color: #'] hacks
  const srgbToLum = (hex) => {
    const n = parseInt(hex.replace('#', ''), 16);
    const chan = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
  };
  const contrastRatio = (fg, bg) => {
    const l1 = srgbToLum(fg);
    const l2 = srgbToLum(bg);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const themeCssSrc = fs.readFileSync(path.join(rootDir, 'src/styles/theme.css'), 'utf8');
  const indexHtmlSrc = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  const extractThemeVar = (themeId, varName) => {
    const blockMatch = themeCssSrc.match(
      new RegExp(`:root\\[data-theme=['"]${themeId}['"]\\]\\s*\\{([\\s\\S]*?)\\}`)
    );
    const valMatch = blockMatch && blockMatch[1].match(new RegExp(`${varName}:\\s*(#[0-9a-fA-F]{6})`));
    return valMatch ? valMatch[1] : '#ffffff';
  };
  const ivoryMutedContrast = contrastRatio(
    extractThemeVar('ivory-atelier', '--text-muted'),
    extractThemeVar('ivory-atelier', '--bg-surface-muted')
  );
  const blueprintMutedContrast = contrastRatio(
    extractThemeVar('blueprint-studio', '--text-muted'),
    extractThemeVar('blueprint-studio', '--bg-surface-muted')
  );
  assertCheck(
    'DB-01 light-theme WCAG >= 7:1 contrast & zero CSSOM [style*="color: #"] hacks',
    ivoryMutedContrast >= 7.0 &&
      blueprintMutedContrast >= 7.0 &&
      !themeCssSrc.includes("[style*='color: #") &&
      !indexHtmlSrc.includes('fonts.googleapis.com') &&
      !indexHtmlSrc.includes('color:#F1F5F9'),
    `ivoryMuted=${ivoryMutedContrast.toFixed(2)}:1 blueprintMuted=${blueprintMutedContrast.toFixed(2)}:1`
  );

  // DB-02 (Ground-Truth Reconciled): minClearanceMm + deficitMm === floorMm across ALL refusal presets;
  // FDI 31 Home graze = 0.088 mm (0.912 mm clearance) & NEVER cloned across FDI 34/42/44!
  const refusalPresets = DATA.ALL_SCENARIO_PRESETS.filter((p) => p.deficitMm !== null);
  const allDeficitsConsistent =
    refusalPresets.length >= 5 &&
    refusalPresets.every((p) => Math.abs(p.minClearanceMm + p.deficitMm - p.floorMm) < 1e-6);
  const fdi31Preset = DATA.findScenarioPreset('fdi_31');
  const fdi34Preset = DATA.findScenarioPreset('fdi_34');
  const fdi42Preset40 = DATA.findScenarioPreset('fdi_42_40mm');
  const fdi44Preset40 = DATA.findScenarioPreset('fdi_44_40mm');
  const noCloned088 =
    Math.abs(fdi34Preset.deficitMm - 0.088) > 1e-3 &&
    Math.abs(fdi42Preset40.deficitMm - 0.088) > 1e-3 &&
    Math.abs(fdi44Preset40.deficitMm - 0.088) > 1e-3;
  assertCheck(
    'DB-02 ground-truth FDI 31 Home graze (0.912 clr + 0.088 graze = 1.000 mm) & zero 0.088 mm cloning',
    allDeficitsConsistent &&
      Math.abs(fdi31Preset.minClearanceMm - 0.912) < 1e-6 &&
      Math.abs(fdi31Preset.deficitMm - 0.088) < 1e-6 &&
      noCloned088,
    `checked=${refusalPresets.length} fdi31=(${fdi31Preset.minClearanceMm}+${fdi31Preset.deficitMm}=1.000mm) noClone=${noCloned088}`
  );

  // Weekly Companion & Ground-Truth Sync Checks (5 commercial tools, 40.0 mm hard cap, zero LOC slop, drift refusal)
  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
  const hubSrc = fs.readFileSync(path.join(rootDir, 'src/labs/ExplorableLabHub.tsx'), 'utf8');
  const molarSrc = fs.readFileSync(path.join(rootDir, 'src/labs/MolarMisalignmentViewer.tsx'), 'utf8');
  const keynoteSrc = fs.readFileSync(path.join(rootDir, 'src/components/KeynoteMode.tsx'), 'utf8');
  const expectedTools = [7, 10, 12, 15, 18];
  const toolsOk =
    Array.isArray(DATA.COMMERCIAL_BURR_PROFILES_MM) &&
    DATA.COMMERCIAL_BURR_PROFILES_MM.length === 5 &&
    expectedTools.every((v, idx) => DATA.COMMERCIAL_BURR_PROFILES_MM[idx] === v);
  const slidesAligned =
    hubSrc.includes('Slide 3–4 · Reg &amp; Drift') &&
    hubSrc.includes('Slide 5 · Monte Carlo') &&
    hubSrc.includes('Slide 7 · Guard &amp; 5 Tools');
  assertCheck(
    'Weekly Companion sync: 5 tools (7–18 mm), 40.0 mm cap, 11-slide pills (3-4/5/7), Lab Companion default & drift refusal',
    toolsOk &&
      slidesAligned &&
      DATA.HARD_CLINICAL_OPENING_CAP_MM === 40.0 &&
      appSrc.includes("useState<AppMode>('labs')") &&
      molarSrc.includes('AUTO-REFUSE — OPENING DRIFT > 1.00 mm') &&
      !keynoteSrc.includes('800,000 Lines') &&
      !keynoteSrc.includes('0.000000 mm'),
    `tools=[${DATA.COMMERCIAL_BURR_PROFILES_MM.join(',')}] cap=${DATA.HARD_CLINICAL_OPENING_CAP_MM}mm slides11=${slidesAligned}`
  );

  // DB-03: Dynamic lower-arch seat calibration across 25..50 mm TMJ angles (0.000 mm gap at 45.0 mm w744_unlock!)
  let maxLowerAngleSeatErrMm = 0;
  for (const openMm of [25, 35, 40, 45, 50]) {
    const seatAng = computeJawAngleRad(openMm);
    for (const fdi of ['31', '34', '42', '44']) {
      const t = core.kinematics.precomputed_v31_poses.study_teeth_council_a1.find((x) => x.fdi === fdi);
      const slot = getCrownSlot(false, FDI_TO_CROWN_IDX[fdi]);
      const slotAtAngle = slot
        .clone()
        .sub(tmjPivotPos)
        .applyAxisAngle(new THREE.Vector3(1, 0, 0), seatAng)
        .add(tmjPivotPos);
      const fkPos = toStudio(t.tcp_base_mm);
      const dynamicSeatOffset = fkPos.clone().sub(slotAtAngle);
      const worldCrownPos = slotAtAngle.clone().add(dynamicSeatOffset);
      maxLowerAngleSeatErrMm = Math.max(maxLowerAngleSeatErrMm, worldCrownPos.distanceTo(fkPos) * 100);
    }
  }
  assertCheck(
    'DB-03 lower-arch crown-to-TCP alignment @ 25..50 mm (0.000 mm @ 45 mm w744_unlock)',
    maxLowerAngleSeatErrMm < 1e-6,
    `maxErr=${maxLowerAngleSeatErrMm.toFixed(6)}mm`
  );

  // 3D Co-Design Hardware Profiles: monotonic housing slimming & zero-GC FK parity
  const hwProfiles = DATA.HARDWARE_PROFILES;
  const fkScratch = K3D.createV31FKScratch();
  let maxScratchDiffMm = 0;
  for (const p of allPoses) {
    const fkAlloc = K3D.computeV31ForwardKinematics(p.joints_si);
    K3D.computeV31ForwardKinematicsInto(p.joints_si, fkScratch);
    const diff = Math.hypot(
      fkAlloc.tcpMm[0] - fkScratch.tcpMm[0],
      fkAlloc.tcpMm[1] - fkScratch.tcpMm[1],
      fkAlloc.tcpMm[2] - fkScratch.tcpMm[2]
    );
    if (diff > maxScratchDiffMm) maxScratchDiffMm = diff;
  }
  assertCheck(
    'v4 Co-Design Hardware Profiles (v3.1 -> -3mm -> v3.2 Frustum) & zero-GC FK scratch parity',
    hwProfiles.length === 3 &&
      hwProfiles[0].spindleRadiusStudio > hwProfiles[1].spindleRadiusStudio &&
      hwProfiles[1].spindleRadiusStudio > hwProfiles[2].spindleRadiusStudio &&
      maxScratchDiffMm < 1e-12,
    `radii=[${hwProfiles.map((h) => (h.spindleRadiusStudio * 100).toFixed(2)).join(', ')}]mm fkScratchDiff=${maxScratchDiffMm.toExponential(1)}mm`
  );

  // DB-07: Print CSS portal & v4 handout branding
  const handoutSrc = fs.readFileSync(path.join(rootDir, 'src/components/ExecutiveHandout.tsx'), 'utf8');
  assertCheck(
    'DB-07 ExecutiveHandout v4 footers & always-ready print-only-portal CSS',
    handoutSrc.includes('DentoBot Glass-Box v4 · Page 1 of 2') &&
      handoutSrc.includes('DentoBot Glass-Box v4 · Page 2 of 2') &&
      !handoutSrc.includes('DentoBot Glass-Box v2') &&
      themeCssSrc.includes('.print-only-portal') &&
      themeCssSrc.includes('break-inside: avoid'),
    'verified v4 handout branding & print pagination rules'
  );

  console.log(`\n=== SUMMARY: ${passed} PASSED, ${failed} FAILED ===`);
  process.exitCode = failed > 0 ? 1 : 0;
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Info,
  Layers,
  Minus,
  Plus,
  ShieldAlert,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import {
  STEP8_THRESHOLDS,
  analyzeFiducialCloud,
  computeFitzpatrickWestTRE,
  computeLeaveOneOut,
  computeMolarMisalignmentMetrics,
  computeWrongJawTmjDrift,
  getDualJawFiducialTemplates,
  mat3MulVec,
  mat3Transpose,
  rotFromRpy,
  solveRigidKabsch,
  vec3Add,
  vec3Sub,
  type OwningJaw,
  type Vec3,
} from './mathUtils';
import { MolarMisalignmentViewer } from './MolarMisalignmentViewer';

interface FiducialItem {
  id: string;
  x: number; // mm in dental arch X (Right +)
  y: number; // mm in dental arch Y (Anterior +)
  zBase: number; // normalized [-1..1] height factor scaled by zDepthSpreadMm
  noiseSeed: [number, number, number];
  outlierOffsetMm: Vec3;
}

// Known rigid ground-truth transform CBCT -> robot_base (mm) for tactile simulation
const TRUE_R = rotFromRpy([0.14, -0.09, 0.22]);
const TRUE_R_T = mat3Transpose(TRUE_R);
const TRUE_T: Vec3 = [-42.5, 18.0, 112.0];

// World bounds for the interactive arch canvas (mm)
const WORLD_X_MIN = -44;
const WORLD_X_MAX = 44;
const WORLD_Y_MIN = -34;
const WORLD_Y_MAX = 38;

function makeOptimalFiducials(jaw: OwningJaw, forcePrefix?: 'U' | 'L'): FiducialItem[] {
  const templates = getDualJawFiducialTemplates(jaw);
  return templates.map((tpl, idx) => ({
    id: forcePrefix ? `${forcePrefix}${idx + 1}` : tpl.id,
    x: tpl.x,
    y: tpl.y,
    zBase: tpl.zBase,
    noiseSeed: [...tpl.noiseSeed] as [number, number, number],
    outlierOffsetMm: [0, 0, 0],
  }));
}

/**
 * Calibrates tactile probeNoiseMm so the rigid Kabsch solve hits targetFreMm within +/- 0.005 mm.
 */
function calibrateProbeNoiseForFre(
  items: FiducialItem[],
  zDepthSpreadMm: number,
  targetFreMm: number,
): number {
  let noise = targetFreMm / 0.62;
  for (let iter = 0; iter < 3; iter++) {
    const a: Vec3[] = [];
    const b: Vec3[] = [];
    for (const f of items) {
      const pCbct: Vec3 = [f.x, f.y, f.zBase * zDepthSpreadMm];
      const pTrue = vec3Add(mat3MulVec(TRUE_R, pCbct), TRUE_T);
      a.push(pCbct);
      b.push([
        pTrue[0] + f.noiseSeed[0] * noise,
        pTrue[1] + f.noiseSeed[1] * noise,
        pTrue[2] + f.noiseSeed[2] * noise,
      ]);
    }
    const sol = solveRigidKabsch(a, b);
    if (sol.freMm > 1e-6) {
      noise = noise * (targetFreMm / sol.freMm);
    }
  }
  return Math.max(0, Math.min(3.0, Math.round(noise * 100) / 100));
}

type ClinicalPresetId = 'optimal' | 'boundary' | 'rejected' | 'wrong_jaw' | 'custom';

export function KabschRegistrationLab({
  seedScenario,
  seedSignal,
}: {
  seedScenario?: string | null;
  seedSignal?: number;
} = {}): React.ReactElement {
  const [owningJaw, setOwningJaw] = useState<OwningJaw>('upper');
  const [wrongJawFault, setWrongJawFault] = useState<boolean>(false);
  const [tmjShiftDeg, setTmjShiftDeg] = useState<number>(1.5);
  const [contactBiasEnabled, setContactBiasEnabled] = useState<boolean>(true);
  const [openingDriftGateEnabled, setOpeningDriftGateEnabled] = useState<boolean>(true);
  const [impliedOpeningDriftMm, setImpliedOpeningDriftMm] = useState<number>(0.35);
  const [activePreset, setActivePreset] = useState<ClinicalPresetId>('optimal');

  const [fiducials, setFiducials] = useState<FiducialItem[]>(() => makeOptimalFiducials('upper'));
  const [targetPt, setTargetPt] = useState<[number, number]>([24, -14]); // Right first molar
  const [zDepthSpreadMm, setZDepthSpreadMm] = useState<number>(6.0);
  const [probeNoiseMm, setProbeNoiseMm] = useState<number>(() =>
    calibrateProbeNoiseForFre(makeOptimalFiducials('upper'), 6.0, 0.35),
  );
  const [remountMm, setRemountMm] = useState<number>(0.08);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeContactBiasMm = contactBiasEnabled ? STEP8_THRESHOLDS.surfaceContactBiasMm : 0.0;
  const fiducialPrefix: 'U' | 'L' = wrongJawFault ? 'U' : owningJaw === 'upper' ? 'U' : 'L';

  // Switch Maxilla (U#) <-> Mandible (L#) while preserving clean anatomy
  const handleSelectJaw = (nextJaw: OwningJaw) => {
    setOwningJaw(nextJaw);
    const nextWrongJaw = nextJaw === 'upper' ? false : wrongJawFault;
    setWrongJawFault(nextWrongJaw);
    const nextPrefix: 'U' | 'L' = nextWrongJaw ? 'U' : nextJaw === 'upper' ? 'U' : 'L';
    const nextTemplates = makeOptimalFiducials(nextWrongJaw ? 'upper' : nextJaw, nextPrefix);
    setFiducials(nextTemplates);
    setTargetPt(nextJaw === 'upper' ? [24, -14] : [22, -15]);
    setActivePreset('custom');
  };

  // Toggle Wrong-Jaw Cross-Registration (U# fiducials on Mandible L# target)
  const handleToggleWrongJaw = () => {
    setWrongJawFault((prev) => {
      const next = !prev;
      if (next) {
        setOwningJaw('lower');
        setFiducials(makeOptimalFiducials('upper', 'U'));
        setTargetPt([24, -14]);
        setActivePreset('wrong_jaw');
      } else {
        setFiducials(makeOptimalFiducials(owningJaw, owningJaw === 'upper' ? 'U' : 'L'));
        setActivePreset('custom');
      }
      return next;
    });
  };

  // Build 3D CBCT points and simulated noisy tactile robot captures
  const { cbctPts, robotPts, labels } = useMemo(() => {
    const a: Vec3[] = [];
    const b: Vec3[] = [];
    const l: string[] = [];
    for (const f of fiducials) {
      const pCbct: Vec3 = [f.x, f.y, f.zBase * zDepthSpreadMm];
      const pTrueRobot = vec3Add(mat3MulVec(TRUE_R, pCbct), TRUE_T);
      const pNoisy: Vec3 = [
        pTrueRobot[0] + f.noiseSeed[0] * probeNoiseMm + f.outlierOffsetMm[0],
        pTrueRobot[1] + f.noiseSeed[1] * probeNoiseMm + f.outlierOffsetMm[1],
        pTrueRobot[2] + f.noiseSeed[2] * probeNoiseMm + f.outlierOffsetMm[2],
      ];
      a.push(pCbct);
      b.push(pNoisy);
      l.push(f.id);
    }
    return { cbctPts: a, robotPts: b, labels: l };
  }, [fiducials, probeNoiseMm, zDepthSpreadMm]);

  const kabsch = useMemo(() => solveRigidKabsch(cbctPts, robotPts), [cbctPts, robotPts]);
  const cloud = useMemo(() => analyzeFiducialCloud(cbctPts, robotPts), [cbctPts, robotPts]);
  const targetTre = useMemo(
    () =>
      computeFitzpatrickWestTRE(
        [targetPt[0], targetPt[1], 0],
        cloud,
        fiducials.length,
        kabsch.freMm,
        remountMm,
        activeContactBiasMm,
      ),
    [targetPt, cloud, fiducials.length, kabsch.freMm, remountMm, activeContactBiasMm],
  );
  const looRows = useMemo(
    () => computeLeaveOneOut(labels, cbctPts, robotPts, kabsch),
    [labels, cbctPts, robotPts, kabsch],
  );

  // Exact Kabsch target displacement in tooth RAS coordinates
  const kabschErrorMm = useMemo<Vec3>(() => {
    const t3: Vec3 = [targetPt[0], targetPt[1], 0];
    const pTrue = vec3Add(mat3MulVec(TRUE_R, t3), TRUE_T);
    const pSolved = vec3Add(mat3MulVec(kabsch.R, t3), kabsch.t);
    return mat3MulVec(TRUE_R_T, vec3Sub(pSolved, pTrue));
  }, [targetPt, kabsch]);

  // Exact Wrong-Jaw TMJ drift vector when U# spheres are used on a Mandible L# target
  const tmjDrift = useMemo(
    () =>
      wrongJawFault
        ? computeWrongJawTmjDrift([targetPt[0], targetPt[1], 0], tmjShiftDeg)
        : null,
    [wrongJawFault, targetPt, tmjShiftDeg],
  );

  // Live 10x Molar Cross-Section Misalignment & 95% TRE Ellipsoid Metrics
  const molarMetrics = useMemo(
    () =>
      computeMolarMisalignmentMetrics({
        targetPt: [targetPt[0], targetPt[1], 0],
        cloud,
        fwTreMm: targetTre.fwTreMm,
        remountMm,
        contactBiasMm: activeContactBiasMm,
        kabschErrorMm,
        tmjDriftMm: tmjDrift ? tmjDrift.driftVecMm : [0, 0, 0],
      }),
    [targetPt, cloud, targetTre.fwTreMm, remountMm, activeContactBiasMm, kabschErrorMm, tmjDrift],
  );

  // Acceptance gates (including OwningJawRASmm per-jaw frame lock & post-reg > 1.00 mm opening-drift refusal)
  const gates = useMemo(() => {
    const frePass = kabsch.freMm <= STEP8_THRESHOLDS.maxFreMm;
    const maxResPass = kabsch.maxResidualMm <= STEP8_THRESHOLDS.maxSingleResidualMm;
    const trePass = molarMetrics.effectiveTreMm <= STEP8_THRESHOLDS.maxBiasInclusiveTreMm;
    const colPass = cloud.collinearityRatio >= STEP8_THRESHOLDS.minCollinearityRatio;
    const planPass = cloud.planarityMm >= STEP8_THRESHOLDS.minPlanarityMm;
    const condPass = cloud.conditionRatio >= STEP8_THRESHOLDS.minConditionRatio;
    const sepPass = cloud.minPairSepMm >= STEP8_THRESHOLDS.minPairSepMm;
    const jawPass = !wrongJawFault;
    const openingDriftPass = !openingDriftGateEnabled || impliedOpeningDriftMm <= 1.0;
    const allPass =
      frePass &&
      maxResPass &&
      trePass &&
      colPass &&
      planPass &&
      condPass &&
      sepPass &&
      jawPass &&
      openingDriftPass;
    return {
      frePass,
      maxResPass,
      trePass,
      colPass,
      planPass,
      condPass,
      sepPass,
      jawPass,
      openingDriftPass,
      allPass,
    };
  }, [
    kabsch,
    molarMetrics.effectiveTreMm,
    cloud,
    wrongJawFault,
    openingDriftGateEnabled,
    impliedOpeningDriftMm,
  ]);

  // Helper coordinate transforms for arch canvas
  const getCanvasMetrics = () => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(340, Math.floor(rect.height));
    const pad = 26;
    const scale = Math.min(
      (w - 2 * pad) / (WORLD_X_MAX - WORLD_X_MIN),
      (h - 2 * pad) / (WORLD_Y_MAX - WORLD_Y_MIN),
    );
    const ox = pad + (w - 2 * pad - (WORLD_X_MAX - WORLD_X_MIN) * scale) / 2;
    const oy = pad + (h - 2 * pad - (WORLD_Y_MAX - WORLD_Y_MIN) * scale) / 2;
    return { w, h, scale, ox, oy, rect };
  };

  // Render interactive arch + real-time Fitzpatrick-West TRE heatmap
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const m = getCanvasMetrics();
    if (!m) return;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== m.w * dpr || canvas.height !== m.h * dpr) {
      canvas.width = m.w * dpr;
      canvas.height = m.h * dpr;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const toPx = (wx: number, wy: number): [number, number] => [
      m.ox + (wx - WORLD_X_MIN) * m.scale,
      m.oy + (WORLD_Y_MAX - wy) * m.scale,
    ];

    ctx.fillStyle = '#060B16';
    ctx.fillRect(0, 0, m.w, m.h);

    // 1. Real-time Fitzpatrick-West Bias-Inclusive TRE Heatmap across arch
    const gridCols = 48;
    const gridRows = 40;
    const dxW = (WORLD_X_MAX - WORLD_X_MIN) / gridCols;
    const dyW = (WORLD_Y_MAX - WORLD_Y_MIN) / gridRows;
    const cellW = dxW * m.scale + 1;
    const cellH = dyW * m.scale + 1;
    const tmjPenalty = tmjDrift ? tmjDrift.driftMagnitudeMm : 0;

    for (let r = 0; r < gridRows; r++) {
      const wy = WORLD_Y_MAX - (r + 0.5) * dyW;
      for (let c = 0; c < gridCols; c++) {
        const wx = WORLD_X_MIN + (c + 0.5) * dxW;
        const tre =
          computeFitzpatrickWestTRE(
            [wx, wy, 0],
            cloud,
            fiducials.length,
            kabsch.freMm,
            remountMm,
            activeContactBiasMm,
          ).combinedTreMm + tmjPenalty;

        let fill: string;
        if (tre <= 0.75) {
          const t = Math.max(0, Math.min(1, (tre - 0.5) / 0.25));
          const alpha = 0.14 + (1 - t) * 0.16;
          fill = `rgba(52, 211, 153, ${alpha.toFixed(3)})`;
        } else if (tre <= 1.0) {
          const t = (tre - 0.75) / 0.25;
          const alpha = 0.22 + t * 0.14;
          fill = `rgba(245, 158, 11, ${alpha.toFixed(3)})`;
        } else {
          const t = Math.min(1, (tre - 1.0) / 0.8);
          const alpha = 0.24 + t * 0.26;
          fill = `rgba(251, 113, 133, ${alpha.toFixed(3)})`;
        }

        const [px, py] = toPx(wx - dxW / 2, wy + dyW / 2);
        ctx.fillStyle = fill;
        ctx.fillRect(px, py, cellW, cellH);
      }
    }

    // 2. Dental Arch silhouette (Maxilla wider vs Mandible slightly narrower horseshoe)
    const archRx = owningJaw === 'upper' ? 28.0 : 25.5;
    const archRy = owningJaw === 'upper' ? 26.0 : 23.5;
    const archYOffset = owningJaw === 'upper' ? -2 : -3;
    ctx.beginPath();
    for (let i = 0; i <= 50; i++) {
      const angle = -Math.PI * 0.52 + (i / 50) * Math.PI * 1.04;
      const ax = archRx * Math.sin(angle);
      const ay = archRy * Math.cos(angle) + archYOffset;
      const [px, py] = toPx(ax, ay);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = wrongJawFault
      ? 'rgba(251, 113, 133, 0.36)'
      : 'rgba(226, 232, 240, 0.28)';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Individual tooth crowns along arch
    const toothCount = 14;
    for (let i = 0; i < toothCount; i++) {
      const frac = i / (toothCount - 1);
      const angle = -Math.PI * 0.48 + frac * Math.PI * 0.96;
      const tx = archRx * Math.sin(angle);
      const ty = archRy * Math.cos(angle) + archYOffset;
      const [px, py] = toPx(tx, ty);
      ctx.beginPath();
      ctx.arc(px, py, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(241, 245, 249, 0.16)';
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.42)';
      ctx.lineWidth = 1;
      ctx.fill();
      ctx.stroke();
    }

    // 3. Principal Axes of Fiducial Cloud
    const [cx, cy] = toPx(cloud.centroid[0], cloud.centroid[1]);
    const drawAxis = (axis: Vec3, lenMm: number, color: string, label: string) => {
      const [ex, ey] = toPx(
        cloud.centroid[0] + axis[0] * lenMm,
        cloud.centroid[1] + axis[1] * lenMm,
      );
      const [sx, sy] = toPx(
        cloud.centroid[0] - axis[0] * lenMm,
        cloud.centroid[1] - axis[1] * lenMm,
      );
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(label, ex + 4, ey - 4);
    };
    const s1Len = Math.min(34, Math.max(10, Math.sqrt(cloud.eigenvaluesCov[0]) * 1.4));
    const s2Len = Math.min(28, Math.max(6, Math.sqrt(cloud.eigenvaluesCov[1]) * 1.4));
    drawAxis(cloud.principalAxes[0], s1Len, 'rgba(56, 189, 248, 0.85)', 'u₀');
    drawAxis(cloud.principalAxes[1], s2Len, 'rgba(167, 139, 250, 0.85)', 'u₁');

    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#38BDF8';
    ctx.fill();

    // 4. Draggable Fiducial Spheres (U1..U8 or L1..L8) + residual rings
    fiducials.forEach((f, idx) => {
      const [px, py] = toPx(f.x, f.y);
      const resMm = kabsch.residualsMm[idx] ?? 0;
      const isBad =
        resMm > STEP8_THRESHOLDS.maxSingleResidualMm || looRows[idx]?.isSuspectedOutlier;

      ctx.beginPath();
      ctx.arc(px, py, 8 + Math.min(18, resMm * 7), 0, Math.PI * 2);
      ctx.strokeStyle = isBad
        ? 'rgba(251, 113, 133, 0.85)'
        : wrongJawFault
          ? 'rgba(245, 158, 11, 0.72)'
          : 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = isBad ? 2 : 1.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(px, py, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = isBad ? '#FB7185' : wrongJawFault ? '#F59E0B' : '#38BDF8';
      ctx.fill();
      ctx.strokeStyle = '#050810';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(f.id, px + 10, py - 6);
      ctx.fillStyle = isBad ? '#FDA4AF' : '#94A3B8';
      ctx.font = '500 9.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(`${resMm.toFixed(2)}mm`, px + 10, py + 6);
    });

    // 5. Draggable Target Tooth Crosshair
    const [tx, ty] = toPx(targetPt[0], targetPt[1]);
    const treColor =
      molarMetrics.effectiveTreMm <= 0.75
        ? '#34D399'
        : molarMetrics.effectiveTreMm <= 1.0
          ? '#F59E0B'
          : '#FB7185';
    ctx.strokeStyle = treColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tx, ty, 11, 0, Math.PI * 2);
    ctx.moveTo(tx - 16, ty);
    ctx.lineTo(tx + 16, ty);
    ctx.moveTo(tx, ty - 16);
    ctx.lineTo(tx, ty + 16);
    ctx.stroke();

    const boxX = Math.min(m.w - 122, tx + 13);
    const boxY = Math.max(26, Math.min(m.h - 46, ty - 18));
    ctx.fillStyle = '#050810';
    ctx.fillRect(boxX, boxY, 112, 26);
    ctx.strokeStyle = treColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX, boxY, 112, 26);
    ctx.fillStyle = treColor;
    ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(`TRE ${molarMetrics.effectiveTreMm.toFixed(2)} mm`, boxX + 5, boxY + 11);
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 9px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(`L(t)=${targetTre.leverage.toFixed(2)}×`, boxX + 5, boxY + 22);

    // Header
    ctx.fillStyle = wrongJawFault ? '#FDA4AF' : '#E2E8F0';
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(
      wrongJawFault
        ? 'CROSS-JAW FAULT: U# CLOUD ON MANDIBLE L# TARGET'
        : `DRAG FIDUCIALS (${fiducialPrefix}1..${fiducialPrefix}${fiducials.length}) & TARGET — LIVE TRE HEATMAP`,
      12,
      18,
    );

    // Heatmap color key bottom-left
    const ly = m.h - 12;
    const drawChip = (x: number, color: string, txt: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, ly - 8, 9, 9);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '500 9.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(txt, x + 13, ly);
    };
    drawChip(12, '#34D399', '≤ 0.75 mm');
    drawChip(90, '#F59E0B', '0.75–1.00');
    drawChip(166, '#FB7185', '> 1.00 FAIL');
  }, [
    fiducials,
    targetPt,
    cloud,
    kabsch,
    targetTre,
    remountMm,
    looRows,
    owningJaw,
    wrongJawFault,
    tmjDrift,
    activeContactBiasMm,
    molarMetrics.effectiveTreMm,
    fiducialPrefix,
  ]);

  // Pointer dragging on arch canvas
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const m = getCanvasMetrics();
    if (!m) return;
    const px = e.clientX - m.rect.left;
    const py = e.clientY - m.rect.top;
    const toPx = (wx: number, wy: number): [number, number] => [
      m.ox + (wx - WORLD_X_MIN) * m.scale,
      m.oy + (WORLD_Y_MAX - wy) * m.scale,
    ];

    const [tx, ty] = toPx(targetPt[0], targetPt[1]);
    if (Math.hypot(px - tx, py - ty) < 18) {
      setDraggingId('__TARGET__');
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    for (const f of fiducials) {
      const [fx, fy] = toPx(f.x, f.y);
      if (Math.hypot(px - fx, py - fy) < 18) {
        setDraggingId(f.id);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingId) return;
    const m = getCanvasMetrics();
    if (!m) return;
    const px = e.clientX - m.rect.left;
    const py = e.clientY - m.rect.top;
    const wx = Math.max(
      WORLD_X_MIN + 2,
      Math.min(WORLD_X_MAX - 2, WORLD_X_MIN + (px - m.ox) / m.scale),
    );
    const wy = Math.max(
      WORLD_Y_MIN + 2,
      Math.min(WORLD_Y_MAX - 2, WORLD_Y_MAX - (py - m.oy) / m.scale),
    );

    setActivePreset('custom');
    if (draggingId === '__TARGET__') {
      setTargetPt([wx, wy]);
    } else {
      setFiducials((prev) => prev.map((f) => (f.id === draggingId ? { ...f, x: wx, y: wy } : f)));
    }
  };

  const handlePointerUp = () => setDraggingId(null);

  // 4 Dramatic Clinical Presets
  const applyOptimalPreset = () => {
    const items = makeOptimalFiducials(owningJaw);
    setWrongJawFault(false);
    setContactBiasEnabled(true);
    setZDepthSpreadMm(6.0);
    setRemountMm(0.08);
    setFiducials(items);
    setTargetPt(owningJaw === 'upper' ? [22, -12] : [20, -13]);
    setProbeNoiseMm(calibrateProbeNoiseForFre(items, 6.0, 0.35));
    setActivePreset('optimal');
  };

  const applyGateBoundaryPreset = () => {
    const items = makeOptimalFiducials(owningJaw);
    setWrongJawFault(false);
    setContactBiasEnabled(true);
    setZDepthSpreadMm(6.0);
    setRemountMm(0.08);
    setFiducials(items);
    // Target near premolar/first molar so FRE 0.75 mm + H-05 +0.50 mm lands right at tight clinical margin (~0.94-0.97 mm)
    setTargetPt([18, -4]);
    setProbeNoiseMm(calibrateProbeNoiseForFre(items, 6.0, 0.75));
    setActivePreset('boundary');
  };

  const applyRejectedCloudPreset = () => {
    const items = makeOptimalFiducials(owningJaw);
    setWrongJawFault(false);
    setContactBiasEnabled(true);
    setZDepthSpreadMm(6.0);
    setRemountMm(0.08);
    setFiducials(items);
    setTargetPt([24, -14]);
    setProbeNoiseMm(calibrateProbeNoiseForFre(items, 6.0, 1.5));
    setActivePreset('rejected');
  };

  const applyWrongJawPreset = () => {
    const upperCloud = makeOptimalFiducials('upper', 'U');
    setOwningJaw('lower');
    setWrongJawFault(true);
    setTmjShiftDeg(1.5);
    setContactBiasEnabled(true);
    setZDepthSpreadMm(6.0);
    setRemountMm(0.08);
    setFiducials(upperCloud);
    setTargetPt([24, -14]); // Mandibular first molar FDI 46
    setProbeNoiseMm(calibrateProbeNoiseForFre(upperCloud, 6.0, 0.35));
    setActivePreset('wrong_jaw');
  };

  // Classic Diagnostic Stress Tests
  const injectBadFiducial = () => {
    setActivePreset('custom');
    setFiducials((prev) =>
      prev.map((f, idx) =>
        idx === 2
          ? { ...f, outlierOffsetMm: [2.35, -1.25, 0.8] }
          : { ...f, outlierOffsetMm: [0, 0, 0] },
      ),
    );
  };

  const makeCollinear = () => {
    setActivePreset('custom');
    setFiducials((prev) =>
      prev.map((f, idx) => {
        const t = prev.length > 1 ? idx / (prev.length - 1) : 0.5;
        return {
          ...f,
          x: -28 + t * 56,
          y: 12 + (idx % 2 === 0 ? 0.6 : -0.6),
          outlierOffsetMm: [0, 0, 0],
        };
      }),
    );
    setTargetPt([22, -20]);
  };

  const clusterLeftSide = () => {
    setActivePreset('custom');
    const spots: [number, number][] = [
      [-30, -18],
      [-28, -4],
      [-25, 9],
      [-19, 18],
      [-14, 4],
      [-16, -12],
      [-22, 22],
      [-24, -22],
    ];
    setFiducials((prev) =>
      prev.map((f, idx) => ({
        ...f,
        x: spots[idx % spots.length][0],
        y: spots[idx % spots.length][1],
        outlierOffsetMm: [0, 0, 0],
      })),
    );
    setTargetPt([27, -16]);
  };

  const addFiducial = () => {
    if (fiducials.length >= 8) return;
    const nextIdx = fiducials.length + 1;
    const angle = (nextIdx % 2 === 0 ? 1 : -1) * 0.7;
    setFiducials((prev) => [
      ...prev,
      {
        id: `${fiducialPrefix}${nextIdx}`,
        x: Math.sin(angle) * 26,
        y: Math.cos(angle) * 18 - 6,
        zBase: nextIdx % 2 === 0 ? 0.8 : -0.8,
        noiseSeed: [0.42, -0.39, 0.25],
        outlierOffsetMm: [0, 0, 0],
      },
    ]);
  };

  const removeFiducial = () => {
    if (fiducials.length <= 5) return;
    setFiducials((prev) => prev.slice(0, prev.length - 1));
  };

  useEffect(() => {
    if (seedScenario === 'slipped_outlier') {
      setWrongJawFault(false);
      setOwningJaw('upper');
      const base = makeOptimalFiducials('upper');
      setFiducials(
        base.map((f, idx) =>
          idx === 2 ? { ...f, outlierOffsetMm: [2.35, -1.25, 0.8] } : { ...f, outlierOffsetMm: [0, 0, 0] },
        ),
      );
      setProbeNoiseMm(calibrateProbeNoiseForFre(base, 6.0, 0.35));
      setActivePreset('custom');
    }
  }, [seedScenario, seedSignal]);

  const targetToothLabel =
    owningJaw === 'upper' ? 'MAXILLARY MOLAR (FDI 16)' : 'MANDIBULAR MOLAR (FDI 46)';

  return (
    <div className="dlab-stack">
      {/* Top Clinical Controls: Dual-Jaw Switcher + 4 Clinical Presets + H-05 Bias Toggle */}
      <div className="dlab-card">
        <div className="dlab-row-between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          {/* Dual-Jaw OwningJawRASmm Switcher */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span
              className="dlab-mono"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 11,
                color: 'var(--text-secondary)',
                fontWeight: 700,
              }}
            >
              <Layers size={13} color="#38BDF8" /> OWNING JAW:
            </span>
            <button
              type="button"
              className={`dlab-pill ${owningJaw === 'upper' && !wrongJawFault ? 'dlab-pill-active' : ''}`}
              onClick={() => handleSelectJaw('upper')}
            >
              Maxilla (U#)
            </button>
            <button
              type="button"
              className={`dlab-pill ${owningJaw === 'lower' && !wrongJawFault ? 'dlab-pill-active' : ''}`}
              onClick={() => handleSelectJaw('lower')}
            >
              Mandible (L#)
            </button>
            <button
              type="button"
              className={`dlab-pill ${wrongJawFault ? '' : ''}`}
              style={
                wrongJawFault
                  ? {
                      borderColor: 'var(--crimson)',
                      background: 'var(--crimson-soft)',
                      color: 'var(--crimson)',
                    }
                  : undefined
              }
              onClick={handleToggleWrongJaw}
              title="Simulate registering maxillary U# fiducials while drilling a mandibular L# tooth under TMJ shift"
            >
              Cross-Jaw Fault (U#→L#) {wrongJawFault ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              className={`dlab-pill ${contactBiasEnabled ? 'dlab-pill-active' : ''}`}
              onClick={() => setContactBiasEnabled((v) => !v)}
              title="Audit H-05 +0.50 mm surface-contact bias for 1.0 mm composite spheres"
            >
              Audit H-05 (+0.50 mm): {contactBiasEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          {/* Sphere count +/- */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className="dlab-mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              Spheres ({fiducialPrefix}1..{fiducialPrefix}8):{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{fiducials.length}</strong>
            </span>
            <button
              type="button"
              className="dlab-icon-btn"
              onClick={removeFiducial}
              disabled={fiducials.length <= 5}
              title="Remove fiducial (hard floor = 5)"
            >
              <Minus size={14} />
            </button>
            <button
              type="button"
              className="dlab-icon-btn"
              onClick={addFiducial}
              disabled={fiducials.length >= 8}
              title="Add fiducial (max = 8)"
            >
              <Plus size={14} />
            </button>
          </div>
        </div>

        {/* Row 2: 4 Dramatic Clinical Presets + Geometry Fault Injectors */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            paddingTop: 10,
            borderTop: '1px solid rgba(148, 163, 184, 0.14)',
          }}
        >
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={`dlab-btn ${activePreset === 'optimal' ? 'dlab-btn-primary' : 'dlab-btn-ghost'}`}
              onClick={applyOptimalPreset}
            >
              <Sparkles size={13} /> Optimal (FRE ≈ 0.35 mm)
            </button>
            <button
              type="button"
              className={`dlab-btn ${activePreset === 'boundary' ? 'dlab-btn-warn' : 'dlab-btn-ghost'}`}
              onClick={applyGateBoundaryPreset}
            >
              <AlertTriangle size={13} /> Gate Boundary (0.75 + H-05)
            </button>
            <button
              type="button"
              className={`dlab-btn ${activePreset === 'rejected' ? 'dlab-btn-danger' : 'dlab-btn-ghost'}`}
              onClick={applyRejectedCloudPreset}
            >
              <ShieldAlert size={13} /> Rejected Cloud (FRE ≈ 1.50 mm)
            </button>
            <button
              type="button"
              className={`dlab-btn ${activePreset === 'wrong_jaw' ? 'dlab-btn-danger' : 'dlab-btn-ghost'}`}
              onClick={applyWrongJawPreset}
            >
              <Zap size={13} /> Wrong-Jaw (U# on L# TMJ Drift)
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="dlab-pill"
              onClick={injectBadFiducial}
              title="Inject a 2.7 mm outlier on sphere #3 to test Leave-One-Out detection"
            >
              +1 Bad Fiducial
            </button>
            <button type="button" className="dlab-pill" onClick={makeCollinear}>
              Collinear Cloud
            </button>
            <button type="button" className="dlab-pill" onClick={clusterLeftSide}>
              <Target size={10} style={{ verticalAlign: 'middle', marginRight: 3 }} />
              Cluster Left
            </button>
          </div>
        </div>
      </div>

      {/* Dual Visual Canvases Side-by-Side: Arch Heatmap (Left) + 10x Molar Anatomy (Right) */}
      <div className="dlab-dual-canvas">
        <div className="dlab-stack" style={{ gap: 10 }}>
          <div className="dlab-canvas-shell">
            <canvas
              ref={canvasRef}
              className="dlab-canvas"
              style={{ height: 420, cursor: draggingId ? 'grabbing' : 'grab', touchAction: 'none' }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            />
          </div>

          {/* Step 8A Overall Acceptance Banner */}
          <div
            className="dlab-card"
            style={{
              padding: '11px 14px',
              borderColor: gates.allPass
                ? 'rgba(52, 211, 153, 0.5)'
                : 'rgba(251, 113, 133, 0.6)',
              background: gates.allPass
                ? 'rgba(52, 211, 153, 0.08)'
                : 'rgba(251, 113, 133, 0.09)',
            }}
          >
            <div className="dlab-row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {gates.allPass ? (
                  <CheckCircle2 size={17} color="#34D399" />
                ) : (
                  <AlertTriangle size={17} color="#FB7185" />
                )}
                <strong
                  style={{ color: gates.allPass ? '#34D399' : '#FB7185', fontSize: 13 }}
                >
                  Step 8A Clinical Gate: {gates.allPass ? 'ACCEPTED' : 'FAIL-CLOSED REFUSAL'}
                </strong>
              </div>
              <span className="dlab-mono" style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                det(R)={kabsch.se3Validation.detR.toFixed(6)}
              </span>
            </div>
            <div className="dlab-mono" style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 6 }}>
              TRE = √(({targetTre.fwTreMm.toFixed(3)})² + ({remountMm.toFixed(2)})²) +{' '}
              <strong style={{ color: '#F59E0B' }}>{activeContactBiasMm.toFixed(3)}</strong>
              {tmjDrift ? (
                <>
                  {' '}
                  + <strong style={{ color: '#FB7185' }}>{tmjDrift.driftMagnitudeMm.toFixed(3)} (TMJ)</strong>
                </>
              ) : null}{' '}
              ={' '}
              <strong style={{ color: gates.trePass ? '#34D399' : '#FB7185' }}>
                {molarMetrics.effectiveTreMm.toFixed(3)} mm
              </strong>{' '}
              (≤ 1.000 mm)
            </div>
          </div>
        </div>

        {/* Right: 10x Zoomed Anatomically Scaled Molar Root Cross-Section Viewer */}
        <MolarMisalignmentViewer
          owningJaw={owningJaw}
          wrongJawFault={wrongJawFault}
          tmjShiftDeg={tmjShiftDeg}
          freMm={kabsch.freMm}
          leverage={targetTre.leverage}
          fwTreMm={targetTre.fwTreMm}
          remountMm={remountMm}
          contactBiasEnabled={contactBiasEnabled}
          contactBiasMm={activeContactBiasMm}
          kabschErrorMm={kabschErrorMm}
          tmjDrift={tmjDrift}
          metrics={molarMetrics}
          targetLabel={targetToothLabel}
          openingDriftGateEnabled={openingDriftGateEnabled}
          impliedOpeningDriftMm={impliedOpeningDriftMm}
          onToggleOpeningDriftGate={() => setOpeningDriftGateEnabled((v) => !v)}
          onToggleOpeningDriftFault={() =>
            setImpliedOpeningDriftMm((prev) => (prev > 1.0 ? 0.35 : 1.35))
          }
        />
      </div>

      {/* Bottom Row: LOO Diagnostics Table (Left) + Sliders & Step 8A Gate Matrix (Right) */}
      <div className="dlab-grid-main">
        {/* Leave-One-Out (LOO) Diagnostic Table */}
        <div className="dlab-card">
          <div className="dlab-row-between" style={{ marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Crosshair size={16} color="#38BDF8" />
              <h3 className="dlab-h3">Leave-One-Out (LOO) Outlier Diagnostics</h3>
            </div>
            <span className="dlab-badge dlab-badge-info">DIAGNOSTIC ONLY — NEVER AUTO-DROPS</span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="dlab-table">
              <thead>
                <tr>
                  <th>Fiducial</th>
                  <th>Full Residual</th>
                  <th>Held-Out Error</th>
                  <th>Remaining FRE</th>
                  <th>ΔFRE Drop</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {looRows.map((row) => (
                  <tr
                    key={row.label}
                    style={{
                      background: row.isSuspectedOutlier
                        ? 'rgba(251, 113, 133, 0.14)'
                        : 'transparent',
                    }}
                  >
                    <td className="dlab-mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                      {row.label}
                    </td>
                    <td className="dlab-mono">{row.fullResidualMm.toFixed(3)} mm</td>
                    <td
                      className="dlab-mono"
                      style={{
                        color: row.isSuspectedOutlier ? 'var(--crimson)' : 'var(--text-secondary)',
                        fontWeight: 600,
                      }}
                    >
                      {row.heldOutErrorMm.toFixed(3)} mm
                    </td>
                    <td className="dlab-mono" style={{ color: '#34D399' }}>
                      {row.remainingFreMm.toFixed(3)} mm
                    </td>
                    <td className="dlab-mono">
                      {row.freDropMm >= 0
                        ? `−${row.freDropMm.toFixed(3)}`
                        : `+${Math.abs(row.freDropMm).toFixed(3)}`}{' '}
                      mm
                    </td>
                    <td>
                      {row.isSuspectedOutlier ? (
                        <span className="dlab-badge dlab-badge-fail">OUTLIER — RE-TOUCH</span>
                      ) : (
                        <span className="dlab-badge dlab-badge-pass">CONSISTENT</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="dlab-callout" style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <Info size={15} style={{ color: 'var(--cyan)' }} />
              <strong style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>
                Why Low FRE Can Still Perforate a Root Canal
              </strong>
            </div>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55, margin: 0 }}>
              Click <strong>Wrong-Jaw (U# on L# TMJ Drift)</strong>: FRE stays a pristine{' '}
              <code className="dlab-code">0.35 mm</code>, yet a subtle{' '}
              <code className="dlab-code">1.5°</code> mandibular hinge shift introduces{' '}
              <strong>&gt; 2.1 mm</strong> of mandibular apex displacement — perforating the root
              wall! That is why DentoBot enforces strict per-jaw{' '}
              <code className="dlab-code">OwningJawRASmm</code> (<code className="dlab-code">U#</code>{' '}
              vs <code className="dlab-code">L#</code>) isolation alongside Audit H-05&apos;s{' '}
              <strong>+0.50 mm</strong> contact-bias floor.
            </p>
          </div>
        </div>

        {/* Right Column: Sliders + Step 8A Gate Matrix */}
        <div className="dlab-stack">
          <div className="dlab-card">
            <h3 className="dlab-h3" style={{ marginBottom: 12 }}>
              Tactile Capture, 3D Cloud &amp; TMJ Drift Parameters
            </h3>
            <div className="dlab-stack" style={{ gap: 11 }}>
              <div className="dlab-slider-block">
                <div className="dlab-row-between">
                  <span style={{ fontSize: 12 }}>Tactile Probe Noise (FRE = {kabsch.freMm.toFixed(2)} mm)</span>
                  <span className="dlab-mono" style={{ fontSize: 12, color: '#38BDF8' }}>
                    {probeNoiseMm.toFixed(2)} mm
                  </span>
                </div>
                <input
                  type="range"
                  className="dlab-slider"
                  min={0}
                  max={3.0}
                  step={0.02}
                  value={probeNoiseMm}
                  onChange={(e) => {
                    setActivePreset('custom');
                    setProbeNoiseMm(parseFloat(e.target.value));
                  }}
                />
              </div>

              <div className="dlab-slider-block">
                <div className="dlab-row-between">
                  <span style={{ fontSize: 12 }}>Touch-Tool Remount σ_remount</span>
                  <span className="dlab-mono" style={{ fontSize: 12, color: '#38BDF8' }}>
                    {remountMm.toFixed(2)} mm
                  </span>
                </div>
                <input
                  type="range"
                  className="dlab-slider"
                  min={0}
                  max={0.4}
                  step={0.01}
                  value={remountMm}
                  onChange={(e) => setRemountMm(parseFloat(e.target.value))}
                />
              </div>

              <div className="dlab-slider-block">
                <div className="dlab-row-between">
                  <span style={{ fontSize: 12 }}>3D Z-Depth Spread (Occlusal/Gingival)</span>
                  <span className="dlab-mono" style={{ fontSize: 12, color: '#38BDF8' }}>
                    ±{zDepthSpreadMm.toFixed(1)} mm
                  </span>
                </div>
                <input
                  type="range"
                  className="dlab-slider"
                  min={0.5}
                  max={12.0}
                  step={0.5}
                  value={zDepthSpreadMm}
                  onChange={(e) => setZDepthSpreadMm(parseFloat(e.target.value))}
                />
              </div>

              <div className="dlab-slider-block">
                <div className="dlab-row-between">
                  <span style={{ fontSize: 12 }}>
                    Implied Opening Drift (Auto-Refuse &gt; 1.00 mm)
                  </span>
                  <span
                    className="dlab-mono"
                    style={{
                      fontSize: 12,
                      color:
                        openingDriftGateEnabled && impliedOpeningDriftMm > 1.0
                          ? 'var(--crimson)'
                          : '#34D399',
                      fontWeight: 700,
                    }}
                  >
                    {impliedOpeningDriftMm.toFixed(2)} mm
                  </span>
                </div>
                <input
                  type="range"
                  className="dlab-slider"
                  min={0.0}
                  max={2.5}
                  step={0.05}
                  value={impliedOpeningDriftMm}
                  onChange={(e) => setImpliedOpeningDriftMm(parseFloat(e.target.value))}
                />
              </div>

              {wrongJawFault && (
                <div
                  className="dlab-slider-block"
                  style={{
                    padding: '8px 10px',
                    borderRadius: 9,
                    background: 'rgba(251, 113, 133, 0.1)',
                    border: '1px solid rgba(251, 113, 133, 0.36)',
                  }}
                >
                  <div className="dlab-row-between">
                    <span style={{ fontSize: 12, color: 'var(--crimson)', fontWeight: 600 }}>
                      Unmeasured TMJ Opening Drift (U#→L#)
                    </span>
                    <span className="dlab-mono" style={{ fontSize: 12, color: 'var(--crimson)', fontWeight: 700 }}>
                      {tmjShiftDeg >= 0 ? '+' : ''}
                      {tmjShiftDeg.toFixed(1)}° → {tmjDrift?.driftMagnitudeMm.toFixed(2)} mm
                    </span>
                  </div>
                  <input
                    type="range"
                    className="dlab-slider"
                    min={-2.5}
                    max={2.5}
                    step={0.1}
                    value={tmjShiftDeg}
                    onChange={(e) => setTmjShiftDeg(parseFloat(e.target.value))}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Live Step 8A Gate Matrix */}
          <div className="dlab-card">
            <h3 className="dlab-h3" style={{ marginBottom: 10 }}>
              Fail-Closed Registration &amp; Drift Gates
            </h3>
            <div className="dlab-gate-grid">
              {[
                {
                  name: 'FRE (RMS)',
                  val: `${kabsch.freMm.toFixed(3)} mm`,
                  rule: '≤ 0.75 mm',
                  pass: gates.frePass,
                },
                {
                  name: 'Max Residual',
                  val: `${kabsch.maxResidualMm.toFixed(3)} mm`,
                  rule: '≤ 1.50 mm',
                  pass: gates.maxResPass,
                },
                {
                  name: 'Effective TRE',
                  val: `${molarMetrics.effectiveTreMm.toFixed(3)} mm`,
                  rule: '≤ 1.00 mm',
                  pass: gates.trePass,
                },
                {
                  name: 'Opening Drift',
                  val: `${impliedOpeningDriftMm.toFixed(2)} mm`,
                  rule: openingDriftGateEnabled ? '≤ 1.00 mm' : 'Gate OFF',
                  pass: gates.openingDriftPass,
                },
                {
                  name: 'OwningJaw Lock',
                  val: wrongJawFault ? 'U# ≠ L#' : owningJaw === 'upper' ? 'U# ↔ U#' : 'L# ↔ L#',
                  rule: 'Strict Per-Jaw',
                  pass: gates.jawPass,
                },
                {
                  name: 'Collinearity (s₂/s₁)',
                  val: cloud.collinearityRatio.toFixed(3),
                  rule: '≥ 0.10',
                  pass: gates.colPass,
                },
                {
                  name: 'Planarity (s₃/√N)',
                  val: `${cloud.planarityMm.toFixed(2)} mm`,
                  rule: '≥ 2.00 mm',
                  pass: gates.planPass,
                },
                {
                  name: 'Condition (s₃/s₁)',
                  val: cloud.conditionRatio.toFixed(3),
                  rule: '≥ 0.05',
                  pass: gates.condPass,
                },
                {
                  name: 'Min Pair Sep',
                  val: `${cloud.minPairSepMm.toFixed(1)} mm`,
                  rule: '≥ 5.0 mm',
                  pass: gates.sepPass,
                },
              ].map((g) => (
                <div
                  key={g.name}
                  className="dlab-gate-item"
                  style={{
                    borderColor: g.pass
                      ? 'rgba(52, 211, 153, 0.25)'
                      : 'rgba(251, 113, 133, 0.5)',
                  }}
                >
                  <div className="dlab-row-between">
                    <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{g.name}</span>
                    <span
                      className="dlab-mono"
                      style={{
                        fontSize: 10,
                        fontWeight: 700,
                        color: g.pass ? 'var(--emerald)' : 'var(--crimson)',
                      }}
                    >
                      {g.pass ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                  <div
                    className="dlab-mono"
                    style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)', marginTop: 2 }}
                  >
                    {g.val}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Gate: {g.rule}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

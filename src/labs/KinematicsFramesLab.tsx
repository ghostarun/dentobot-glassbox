import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Compass,
  Info,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  CLINICAL_POSE_PRESETS,
  V31_JOINT_SPECS,
  composeMandibleOpenTransform,
  computeV31FK,
  mat4FromRpyXyz,
  mat4Identity,
  mat4Mul,
  mat4TransformPoint,
  validateSE3,
  type Joints5,
  type Mat4,
  type Vec3,
} from './mathUtils';

type ChainStageId = 'cbct_ras' | 'owning_jaw' | 'mouth_portal' | 'base_link' | 'drill_tcp';

const CHAIN_STAGES: {
  id: ChainStageId;
  title: string;
  units: string;
  role: string;
}[] = [
  {
    id: 'cbct_ras',
    title: 'CBCT RAS',
    units: 'mm',
    role: '3D Slicer world & maxillary reference (+X Right, +Y Anterior, +Z Superior)',
  },
  {
    id: 'owning_jaw',
    title: 'OwningJaw',
    units: 'mm',
    role: 'Mandible articulated via Rodrigues TMJ hinge + condylar translation',
  },
  {
    id: 'mouth_portal',
    title: 'MouthPortal',
    units: 'mm',
    role: 'SVD plane through 4 canine cusps (FDI 13, 23, 33, 43); OptraGate 70×60 mm',
  },
  {
    id: 'base_link',
    title: 'base_link',
    units: 'm (ROS)',
    role: 'Massless forehead bracket seat (+50.6 mm off forehead plane, +10° normal yaw)',
  },
  {
    id: 'drill_tcp',
    title: 'dentobot_drill_tcp',
    units: 'm (ROS)',
    role: 'Non-spinning planning TCP at burr tip (+Z = physical drilling axis)',
  },
];

// Representative forehead-to-CBCT transform (mm) for inspector intuition
const T_BASE_FROM_CBCT_MM: Mat4 = mat4FromRpyXyz([0.0, -52.0, 98.0], [0.0, 0.174533, 0.0]);
const T_PORTAL_FROM_CBCT_MM: Mat4 = mat4FromRpyXyz([0.0, 26.0, -18.0], [0.12, 0.0, 0.0]);

function formatNum(v: number, digits = 3): string {
  const clean = Math.abs(v) < 1e-12 ? 0 : v;
  return (clean >= 0 ? ' ' : '') + clean.toFixed(digits);
}

function formatSci(v: number): string {
  if (v === 0) return '0.00e+0';
  return v.toExponential(2);
}

export function KinematicsFramesLab({
  onJumpTo3D,
}: {
  onJumpTo3D?: (presetId: string) => void;
}): React.ReactElement {
  const [activePresetId, setActivePresetId] = useState<string>('draft_zero');
  const [jointsSi, setJointsSi] = useState<Joints5>([...CLINICAL_POSE_PRESETS[0].jointsSi]);
  const [jawOpeningMm, setJawOpeningMm] = useState<number>(38.0);
  const [selectedStage, setSelectedStage] = useState<ChainStageId>('drill_tcp');
  const [injectH04Offset, setInjectH04Offset] = useState<boolean>(false);

  const sideCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const topCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const fk = useMemo(() => computeV31FK(jointsSi), [jointsSi]);
  const tmj = useMemo(() => composeMandibleOpenTransform(jawOpeningMm), [jawOpeningMm]);

  const activePreset = useMemo(
    () => CLINICAL_POSE_PRESETS.find((p) => p.id === activePresetId) ?? CLINICAL_POSE_PRESETS[0],
    [activePresetId],
  );

  // Stage matrix for the 4x4 SE(3) inspector
  const stageMatrixInfo = useMemo(() => {
    const T_tcp_mm: Mat4 = [
      [fk.T_tcp_m[0][0], fk.T_tcp_m[0][1], fk.T_tcp_m[0][2], fk.tcpBaseMm[0]],
      [fk.T_tcp_m[1][0], fk.T_tcp_m[1][1], fk.T_tcp_m[1][2], fk.tcpBaseMm[1]],
      [fk.T_tcp_m[2][0], fk.T_tcp_m[2][1], fk.T_tcp_m[2][2], fk.tcpBaseMm[2]],
      [0, 0, 0, 1],
    ];
    switch (selectedStage) {
      case 'cbct_ras':
        return {
          matrix: mat4Identity(),
          caption: 'T_world (CBCT RAS Identity, mm)',
          unitsLabel: 'mm',
        };
      case 'owning_jaw':
        return {
          matrix: tmj.T_open_mm,
          caption: `T_mandible_open (TMJ θ = ${tmj.hingeAngleDeg.toFixed(1)}°, condyle Δ = ${tmj.condylarTranslationMm.toFixed(1)} mm)`,
          unitsLabel: 'mm',
        };
      case 'mouth_portal':
        return {
          matrix: T_PORTAL_FROM_CBCT_MM,
          caption: 'T_mouth_portal_from_cbct (4-canine SVD plane, mm)',
          unitsLabel: 'mm',
        };
      case 'base_link':
        return {
          matrix: T_BASE_FROM_CBCT_MM,
          caption: 'T_base_link_from_cbct (Forehead Seat / Step 8 Kabsch SE(3), mm)',
          unitsLabel: 'mm',
        };
      case 'drill_tcp':
      default: {
        // If user tests Audit H-04 double-burr injection, show the refused +7mm Z shift
        const T_h04 = injectH04Offset
          ? mat4Mul(T_tcp_mm, mat4FromRpyXyz([0, 0, 7.0], [0, 0, 0]))
          : T_tcp_mm;
        return {
          matrix: T_h04,
          caption: injectH04Offset
            ? 'REFUSED: T_base_to_tcp · Tz(+7.0 mm) [Audit H-04 Double-Burr Violation]'
            : 'T_base_to_dentobot_drill_tcp (9-Transform URDF v3.1 Chain, mm)',
          unitsLabel: 'mm',
        };
      }
    }
  }, [fk, tmj, selectedStage, injectH04Offset]);

  const se3Check = useMemo(
    () => validateSE3(stageMatrixInfo.matrix, 'solved'),
    [stageMatrixInfo],
  );

  // Dual orthographic Canvas drawing (Side XZ + Top XY)
  useEffect(() => {
    const drawSideXZ = () => {
      const canvas = sideCanvasRef.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(260, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Background
      ctx.fillStyle = '#060B16';
      ctx.fillRect(0, 0, w, h);

      // World bounds in base_link mm: X in [-155, 145], Z in [-20, 215]
      // Anatomically upright: -Z_base is SUPERIOR (up, forehead at top), +Z_base is INFERIOR (down, jaw below)
      const xMin = -155;
      const xMax = 145;
      const zMin = -20;
      const zMax = 215;
      const pad = 28;
      const scale = Math.min((w - 2 * pad) / (xMax - xMin), (h - 2 * pad) / (zMax - zMin));
      const ox = pad + (w - 2 * pad - (xMax - xMin) * scale) / 2;
      const oy = pad + (h - 2 * pad - (zMax - zMin) * scale) / 2;

      const toPx = (xMm: number, zMm: number): [number, number] => [
        ox + (xMm - xMin) * scale,
        oy + (zMm - zMin) * scale,
      ];

      // Subtle millimeter grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      for (let gx = -120; gx <= 140; gx += 20) {
        const [px] = toPx(gx, 0);
        ctx.beginPath();
        ctx.moveTo(px, pad / 2);
        ctx.lineTo(px, h - pad / 2);
        ctx.stroke();
      }
      for (let gz = 0; gz <= 200; gz += 20) {
        const [, py] = toPx(0, gz);
        ctx.beginPath();
        ctx.moveTo(pad / 2, py);
        ctx.lineTo(w - pad / 2, py);
        ctx.stroke();
      }

      // Origin axes at base_link (0, 0)
      const [bx, bz] = toPx(0, 0);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(bx, pad);
      ctx.lineTo(bx, h - pad);
      ctx.moveTo(pad, bz);
      ctx.lineTo(w - pad, bz);
      ctx.stroke();
      ctx.setLineDash([]);

      // Forehead mount bracket visual block at base_link (top of sagittal view, z ≈ 0)
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.5;
      const [fx0, fz0] = toPx(-18, -10);
      const [fx1, fz1] = toPx(18, 25);
      ctx.fillRect(fx0, fz0, fx1 - fx0, fz1 - fz0);
      ctx.strokeRect(fx0, fz0, fx1 - fx0, fz1 - fz0);

      // Schematic Maxilla & Articulated Mandible in upright base_link sagittal plane
      // Smaller Z_base = superior (upper jaw ~82..100 mm), larger Z_base = inferior (lower jaw opens >100 mm)
      const upperJawPts: Vec3[] = [
        [-108, 0, 84],
        [-78, 0, 82],
        [-60, 0, 88],
        [-62, 0, 100],
        [-84, 0, 98],
        [-108, 0, 96],
      ];
      ctx.beginPath();
      upperJawPts.forEach((p, idx) => {
        const [px, py] = toPx(p[0], p[2]);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.fill();
      ctx.stroke();

      // Articulated Mandible via exact Rodrigues TMJ angle + condylar slide!
      // At 0 mm opening, lower incisal tip [-63.5, 100] meets upper incisal tip [-62, 100].
      const pivotX = -150;
      const pivotZ = 68;
      const thetaRad = (tmj.hingeAngleDeg * Math.PI) / 180;
      const slideX = tmj.condylarTranslationMm * Math.cos(Math.PI / 6);
      const slideZ = tmj.condylarTranslationMm * Math.sin(Math.PI / 6);
      const lowerJawLocal: [number, number][] = [
        [-106, 100],
        [-76, 100],
        [-63.5, 100],
        [-65, 114],
        [-90, 118],
        [-114, 110],
      ];
      let lowerTipOpenX = -63.5;
      let lowerTipOpenZ = 100;
      ctx.beginPath();
      lowerJawLocal.forEach(([lx, lz], idx) => {
        const dx = lx - pivotX;
        const dz = lz - pivotZ;
        // Opening rotates anterior downward (+Z_base) and slightly posterior (-X_base)
        const rx = pivotX + slideX + dx * Math.cos(thetaRad) - dz * Math.sin(thetaRad);
        const rz = pivotZ + slideZ + dx * Math.sin(thetaRad) + dz * Math.cos(thetaRad);
        if (idx === 2) {
          lowerTipOpenX = rx;
          lowerTipOpenZ = rz;
        }
        const [px, py] = toPx(rx, rz);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fillStyle = tmj.exceedsW744Unlock45
        ? 'rgba(251, 113, 133, 0.18)'
        : tmj.exceedsFrozenCap40
          ? 'rgba(245, 158, 11, 0.18)'
          : 'rgba(52, 211, 153, 0.14)';
      ctx.strokeStyle = tmj.exceedsW744Unlock45
        ? '#FB7185'
        : tmj.exceedsFrozenCap40
          ? '#F59E0B'
          : '#34D399';
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();

      // MouthPortal aperture bar (anterior to incisors, tracking exact vertical incisal gap)
      const [mpx, mpTop] = toPx(-46, 100);
      const [, mpBot] = toPx(-46, Math.max(100, lowerTipOpenZ));
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(mpx, mpTop);
      ctx.lineTo(mpx, mpBot);
      ctx.stroke();
      ctx.fillStyle = '#F59E0B';
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(`Portal ${jawOpeningMm.toFixed(0)}mm`, mpx + 6, (mpTop + mpBot) / 2 + 3);
      void lowerTipOpenX;

      // Draw exact 5-DOF robot link chain from base_link through every joint origin
      const pts: Vec3[] = [[0, 0, 0], ...fk.jointOriginPathMm];
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, y0] = toPx(pts[i][0], pts[i][2]);
        const [x1, y1] = toPx(pts[i + 1][0], pts[i + 1][2]);
        const isSpindle = i >= pts.length - 2;
        ctx.strokeStyle = isSpindle ? '#38BDF8' : i === 2 || i === 3 ? '#A78BFA' : '#64748B';
        ctx.lineWidth = isSpindle ? 4.5 : 3.2;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }

      // Joint nodes
      const nodeLabels = ['base', 'J1', 'J2', 'J3', 'boom', 'J4', 'J5', 'spindle', 'TCP'];
      pts.forEach((p, idx) => {
        const [px, py] = toPx(p[0], p[2]);
        const isTcp = idx === pts.length - 1;
        ctx.beginPath();
        ctx.arc(px, py, isTcp ? 5.5 : 3.6, 0, Math.PI * 2);
        ctx.fillStyle = isTcp ? '#34D399' : idx === 0 ? '#38BDF8' : '#E2E8F0';
        ctx.fill();
        ctx.strokeStyle = '#050810';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        if (idx === 0 || idx === 1 || idx === 3 || idx === 6 || isTcp) {
          ctx.fillStyle = isTcp ? '#34D399' : '#94A3B8';
          ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
          ctx.fillText(nodeLabels[idx], px + 7, py - 5);
        }
      });

      // Burr axis (+Z vector of dentobot_drill_tcp)
      const tcp = fk.tcpBaseMm;
      const axisLen = 22;
      const tipEnd: Vec3 = [
        tcp[0] + fk.burrAxisUnit[0] * axisLen,
        tcp[1] + fk.burrAxisUnit[1] * axisLen,
        tcp[2] + fk.burrAxisUnit[2] * axisLen,
      ];
      const [tx0, ty0] = toPx(tcp[0], tcp[2]);
      const [tx1, ty1] = toPx(tipEnd[0], tipEnd[2]);
      ctx.strokeStyle = injectH04Offset ? '#FB7185' : '#34D399';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(tx0, ty0);
      ctx.lineTo(tx1, ty1);
      ctx.stroke();

      // View label
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText('SIDE SAGITTAL VIEW (base_link X–Z, mm)', 12, 18);
      ctx.fillStyle = '#64748B';
      ctx.font = '500 10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText('+X →', w - 42, h - 10);
      ctx.fillText('↑ +Z', 10, 36);
    };

    const drawTopXY = () => {
      const canvas = topCanvasRef.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(260, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.fillStyle = '#060B16';
      ctx.fillRect(0, 0, w, h);

      const xMin = -135;
      const xMax = 145;
      const yMin = -95;
      const yMax = 95;
      const pad = 28;
      const scale = Math.min((w - 2 * pad) / (xMax - xMin), (h - 2 * pad) / (yMax - yMin));
      const ox = pad + (w - 2 * pad - (xMax - xMin) * scale) / 2;
      const oy = pad + (h - 2 * pad - (yMax - yMin) * scale) / 2;

      const toPx = (xMm: number, yMm: number): [number, number] => [
        ox + (xMm - xMin) * scale,
        oy + (yMax - yMm) * scale,
      ];

      // Grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      for (let gx = -120; gx <= 140; gx += 20) {
        const [px] = toPx(gx, 0);
        ctx.beginPath();
        ctx.moveTo(px, pad / 2);
        ctx.lineTo(px, h - pad / 2);
        ctx.stroke();
      }
      for (let gy = -80; gy <= 80; gy += 20) {
        const [, py] = toPx(0, gy);
        ctx.beginPath();
        ctx.moveTo(pad / 2, py);
        ctx.lineTo(w - pad / 2, py);
        ctx.stroke();
      }

      // Dental arch U-curve in base_link X–Y
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = -Math.PI * 0.45 + (i / 40) * Math.PI * 0.9;
        const ax = -62 - 42 * (1 - Math.cos(a));
        const ay = 52 * Math.sin(a);
        const [px, py] = toPx(ax, ay);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.stroke();

      // OptraGate 70mm mouth portal line
      const [ox0, oy0] = toPx(-46, -35);
      const [ox1, oy1] = toPx(-46, 35);
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(ox0, oy0);
      ctx.lineTo(ox1, oy1);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#F59E0B';
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText('OptraGate 70mm', ox0 - 20, oy1 - 6);

      // Study teeth dots in base_link XY
      CLINICAL_POSE_PRESETS.filter((p) => p.id !== 'draft_zero').forEach((p) => {
        const [px, py] = toPx(p.expectedTcpBaseMm[0], p.expectedTcpBaseMm[1]);
        const isSel = p.id === activePresetId;
        ctx.beginPath();
        ctx.arc(px, py, isSel ? 5 : 3, 0, Math.PI * 2);
        ctx.fillStyle = isSel ? '#38BDF8' : 'rgba(148, 163, 184, 0.5)';
        ctx.fill();
        ctx.fillStyle = isSel ? '#38BDF8' : '#64748B';
        ctx.font = '600 9px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(p.fdi, px + 6, py + 3);
      });

      // Robot chain projected onto X–Y
      const pts: Vec3[] = [[0, 0, 0], ...fk.jointOriginPathMm];
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, y0] = toPx(pts[i][0], pts[i][1]);
        const [x1, y1] = toPx(pts[i + 1][0], pts[i + 1][1]);
        const isSpindle = i >= pts.length - 2;
        ctx.strokeStyle = isSpindle ? '#38BDF8' : i === 2 || i === 3 ? '#A78BFA' : '#64748B';
        ctx.lineWidth = isSpindle ? 4.2 : 3.0;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }

      pts.forEach((p, idx) => {
        const [px, py] = toPx(p[0], p[1]);
        const isTcp = idx === pts.length - 1;
        ctx.beginPath();
        ctx.arc(px, py, isTcp ? 5.5 : 3.2, 0, Math.PI * 2);
        ctx.fillStyle = isTcp ? '#34D399' : idx === 0 ? '#38BDF8' : '#E2E8F0';
        ctx.fill();
      });

      // Burr axis arrow
      const tcp = fk.tcpBaseMm;
      const [tx0, ty0] = toPx(tcp[0], tcp[1]);
      const [tx1, ty1] = toPx(
        tcp[0] + fk.burrAxisUnit[0] * 22,
        tcp[1] + fk.burrAxisUnit[1] * 22,
      );
      ctx.strokeStyle = injectH04Offset ? '#FB7185' : '#34D399';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(tx0, ty0);
      ctx.lineTo(tx1, ty1);
      ctx.stroke();

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText('TOP AXIAL VIEW (base_link X–Y, mm)', 12, 18);
      ctx.fillStyle = '#64748B';
      ctx.font = '500 10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText('+X →', w - 42, h - 10);
      ctx.fillText('↑ +Y', 10, 36);
    };

    drawSideXZ();
    drawTopXY();
  }, [fk, tmj, jawOpeningMm, activePresetId, injectH04Offset]);

  const applyPreset = (presetId: string) => {
    const p = CLINICAL_POSE_PRESETS.find((item) => item.id === presetId);
    if (!p) return;
    setActivePresetId(p.id);
    setJointsSi([...p.jointsSi]);
  };

  const updateJointDisplay = (idx: number, displayVal: number) => {
    const spec = V31_JOINT_SPECS[idx];
    const siVal = spec.type === 'revolute' ? (displayVal * Math.PI) / 180 : displayVal / 1000;
    setJointsSi((prev) => {
      const next: Joints5 = [...prev] as Joints5;
      next[idx] = siVal;
      return next;
    });
  };

  // Check if CBCT point matches TMJ preview
  const sampleLowerIncisorOpen = useMemo(
    () => mat4TransformPoint(tmj.T_open_mm, [0, 0, -34]),
    [tmj],
  );

  return (
    <div className="dlab-stack">
      {/* Preset Bar + 3D Jump */}
      <div className="dlab-card">
        <div className="dlab-row-between" style={{ gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="dlab-kicker">Council A1 Clinical Presets:</span>
            {CLINICAL_POSE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`dlab-pill ${activePresetId === p.id ? 'dlab-pill-active' : ''}`}
                onClick={() => applyPreset(p.id)}
              >
                {p.fdi === 'HOME' ? 'draft_zero' : `FDI ${p.fdi}`}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="dlab-btn dlab-btn-ghost"
              onClick={() => applyPreset('draft_zero')}
            >
              <RotateCcw size={14} /> Reset Home
            </button>
            {onJumpTo3D && (
              <button
                type="button"
                className="dlab-btn dlab-btn-primary"
                onClick={() => onJumpTo3D(activePresetId)}
              >
                <Box size={14} /> View in 3D Stage
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Grid: Dual Orthographic Canvases + Sliders */}
      <div className="dlab-grid-main">
        <div className="dlab-stack">
          <div className="dlab-dual-canvas">
            <div className="dlab-canvas-shell">
              <canvas ref={sideCanvasRef} className="dlab-canvas" style={{ height: 310 }} />
            </div>
            <div className="dlab-canvas-shell">
              <canvas ref={topCanvasRef} className="dlab-canvas" style={{ height: 310 }} />
            </div>
          </div>

          {/* Live SE(3) 4x4 Transform Chain Inspector */}
          <div className="dlab-card">
            <div className="dlab-row-between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Compass size={16} color="#38BDF8" />
                <h3 className="dlab-h3">4×4 SE(3) Transform Chain Inspector</h3>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span className={`dlab-badge ${se3Check.valid ? 'dlab-badge-pass' : 'dlab-badge-fail'}`}>
                  {se3Check.valid ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
                  det(R) = {se3Check.detR.toFixed(9)}
                </span>
                <span className={`dlab-badge ${se3Check.orthogonalityError < 1e-9 ? 'dlab-badge-pass' : 'dlab-badge-fail'}`}>
                  ‖RᵀR − I‖_F = {formatSci(se3Check.orthogonalityError)} (&lt; 1e-9)
                </span>
                <button
                  type="button"
                  className={`dlab-badge ${injectH04Offset ? 'dlab-badge-fail' : 'dlab-badge-pass'}`}
                  style={{ cursor: 'pointer', border: '1px solid currentColor' }}
                  onClick={() => {
                    setSelectedStage('drill_tcp');
                    setInjectH04Offset((v) => !v);
                  }}
                  title="Click to test Audit H-04 double-burr offset guard"
                >
                  {injectH04Offset ? <ShieldAlert size={12} /> : <ShieldCheck size={12} />}
                  Audit H-04 Double-Burr: {injectH04Offset ? 'REFUSED (+7mm)' : 'GUARD ARMED'}
                </button>
              </div>
            </div>

            {/* Frame Breadcrumbs */}
            <div className="dlab-chain-bar">
              {CHAIN_STAGES.map((st, idx) => (
                <React.Fragment key={st.id}>
                  <button
                    type="button"
                    className={`dlab-chain-node ${selectedStage === st.id ? 'dlab-chain-node-active' : ''}`}
                    onClick={() => setSelectedStage(st.id)}
                  >
                    <span className="dlab-mono" style={{ fontSize: 12, fontWeight: 600 }}>
                      {st.title}
                    </span>
                    <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{st.units}</span>
                  </button>
                  {idx < CHAIN_STAGES.length - 1 && <span className="dlab-chain-arrow">→</span>}
                </React.Fragment>
              ))}
            </div>

            {/* Matrix + Readout Split */}
            <div className="dlab-matrix-split">
              <div className="dlab-matrix-box">
                <div className="dlab-mono" style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  {stageMatrixInfo.caption}
                </div>
                <div className="dlab-matrix-grid">
                  {stageMatrixInfo.matrix.map((row, rIdx) =>
                    row.map((val, cIdx) => {
                      const isRot = rIdx < 3 && cIdx < 3;
                      const isTrans = rIdx < 3 && cIdx === 3;
                      const color = isRot ? 'var(--cyan)' : isTrans ? 'var(--emerald)' : 'var(--text-muted)';
                      return (
                        <span
                          key={`${rIdx}-${cIdx}`}
                          className="dlab-mono"
                          style={{
                            color,
                            background: isTrans
                              ? 'rgba(52, 211, 153, 0.08)'
                              : isRot
                                ? 'rgba(56, 189, 248, 0.06)'
                                : 'transparent',
                            padding: '4px 6px',
                            borderRadius: 4,
                            textAlign: 'right',
                            fontSize: 12,
                          }}
                        >
                          {formatNum(val, isTrans ? 3 : 4)}
                        </span>
                      );
                    }),
                  )}
                </div>
              </div>

              <div className="dlab-stack" style={{ gap: 8 }}>
                <div className="dlab-metric-tile">
                  <span className="dlab-metric-label">Live TCP Position (base_link mm)</span>
                  <span className="dlab-mono dlab-metric-val" style={{ color: '#34D399' }}>
                    [{fk.tcpBaseMm[0].toFixed(2)}, {fk.tcpBaseMm[1].toFixed(2)}, {fk.tcpBaseMm[2].toFixed(2)}]
                  </span>
                </div>
                <div className="dlab-metric-tile">
                  <span className="dlab-metric-label">Burr Axis Unit Vector (+Z_tcp)</span>
                  <span className="dlab-mono dlab-metric-val" style={{ color: '#38BDF8' }}>
                    [{fk.burrAxisUnit[0].toFixed(4)}, {fk.burrAxisUnit[1].toFixed(4)}, {fk.burrAxisUnit[2].toFixed(4)}]
                  </span>
                </div>
                <div className="dlab-metric-tile">
                  <span className="dlab-metric-label">TMJ Mandibular Incisor Shift (mm)</span>
                  <span className="dlab-mono dlab-metric-val" style={{ color: '#F59E0B' }}>
                    θ={tmj.hingeAngleDeg.toFixed(1)}° · z={sampleLowerIncisorOpen[2].toFixed(1)} mm
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Control Column: J1..J5 + TMJ Sliders + Intuition */}
        <div className="dlab-stack">
          <div className="dlab-card">
            <h3 className="dlab-h3" style={{ marginBottom: 4 }}>
              5-DOF R-P-P-R-R Joint Controls
            </h3>
            <p className="dlab-muted" style={{ marginBottom: 14, fontSize: 12 }}>
              Active profile: <span className="dlab-mono" style={{ color: '#38BDF8' }}>v3.1 frozen</span> · {activePreset.label}
            </p>

            <div className="dlab-stack" style={{ gap: 12 }}>
              {V31_JOINT_SPECS.map((spec, idx) => {
                const si = jointsSi[idx];
                const disp = spec.type === 'revolute' ? (si * 180) / Math.PI : si * 1000;
                const nearSoft =
                  si <= spec.lowerSi + spec.softMarginSi || si >= spec.upperSi - spec.softMarginSi;
                return (
                  <div key={spec.id} className="dlab-slider-block">
                    <div className="dlab-row-between">
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>
                        {spec.id}{' '}
                        <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>
                          ({spec.type === 'revolute' ? 'R' : 'P'} · ID {spec.servoId})
                        </span>
                      </span>
                      <span
                        className="dlab-mono"
                        style={{
                          fontSize: 12,
                          color: nearSoft ? 'var(--amber)' : 'var(--cyan)',
                          fontWeight: 600,
                        }}
                      >
                        {disp.toFixed(1)} {spec.unitDisplay}
                      </span>
                    </div>
                    <input
                      type="range"
                      className="dlab-slider"
                      min={spec.lowerDisplay}
                      max={spec.upperDisplay}
                      step={spec.type === 'revolute' ? 0.5 : 0.25}
                      value={disp}
                      onChange={(e) => updateJointDisplay(idx, parseFloat(e.target.value))}
                    />
                    <div className="dlab-row-between" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                      <span>
                        {spec.lowerDisplay} {spec.unitDisplay}
                      </span>
                      <span>{spec.semanticName}</span>
                      <span>
                        {spec.upperDisplay} {spec.unitDisplay}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* TMJ Jaw Opening Control */}
          <div className="dlab-card">
            <div className="dlab-row-between" style={{ marginBottom: 6 }}>
              <h3 className="dlab-h3">TMJ Articulator Opening</h3>
              <span
                className={`dlab-badge ${
                  tmj.exceedsW744Unlock45
                    ? 'dlab-badge-fail'
                    : tmj.exceedsFrozenCap40
                      ? 'dlab-badge-warn'
                      : 'dlab-badge-pass'
                }`}
              >
                {jawOpeningMm.toFixed(1)} mm
              </span>
            </div>
            <input
              type="range"
              className="dlab-slider"
              min={0}
              max={50}
              step={0.5}
              value={jawOpeningMm}
              onChange={(e) => setJawOpeningMm(parseFloat(e.target.value))}
            />
            <div className="dlab-row-between" style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
              <span>0 closed</span>
              <span style={{ color: 'var(--emerald)' }}>40.0 mm Hard Cap</span>
              <span style={{ color: 'var(--amber)' }}>&gt;40 Non-Clinical</span>
              <span>50 mm</span>
            </div>
            <p className="dlab-muted" style={{ fontSize: 11.5, marginTop: 8, lineHeight: 1.5 }}>
              {tmj.exceedsW744Unlock45
                ? 'Exceeds 45.0 mm — strictly non-clinical hyper-extension sensitivity exploration.'
                : tmj.exceedsFrozenCap40
                  ? 'Above 40.0 mm hard clinical opening cap — non-clinical sensitivity exploration only (Step 3 enforces 40.0 mm max).'
                  : 'Within 40.0 mm hard clinical interincisal opening cap (Step 3 sole opening authority).'}
            </p>
          </div>

          {/* Why This Matters Callout */}
          <div className="dlab-callout">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <Info size={15} style={{ color: 'var(--cyan)' }} />
              <strong style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>Why This Matters</strong>
            </div>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55, margin: 0 }}>
              A 5-DOF forehead-mounted arm has <strong>zero wrist yaw redundancy</strong> — every
              drilling axis alignment is uniquely fixed by the 9-transform URDF chain. Keeping
              maxillary &amp; mandibular plans in <code className="dlab-code">OwningJawRASmm</code>{' '}
              lets the Rodrigues TMJ articulator open the mandible without breaking tooth geometry,
              while <strong>Audit H-04</strong> guarantees nobody silently doubles the 7.0 mm burr
              offset on <code className="dlab-code">dentobot_drill_tcp</code>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

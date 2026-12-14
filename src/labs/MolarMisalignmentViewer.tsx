import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, ShieldAlert } from 'lucide-react';
import type {
  MolarTreEllipsoid2D,
  OwningJaw,
  Vec3,
  WrongJawTmjDriftResult,
} from './mathUtils';

export interface MolarMisalignmentViewerProps {
  owningJaw: OwningJaw;
  wrongJawFault: boolean;
  tmjShiftDeg: number;
  freMm: number;
  leverage: number;
  fwTreMm: number;
  remountMm: number;
  contactBiasEnabled: boolean;
  contactBiasMm: number;
  kabschErrorMm: Vec3;
  tmjDrift: WrongJawTmjDriftResult | null;
  metrics: MolarTreEllipsoid2D;
  burrDiameterMm?: number;
  targetLabel: string;
  openingDriftGateEnabled?: boolean;
  impliedOpeningDriftMm?: number;
  onToggleOpeningDriftGate?: () => void;
  onToggleOpeningDriftFault?: () => void;
}

export function MolarMisalignmentViewer({
  owningJaw,
  wrongJawFault,
  tmjShiftDeg,
  freMm,
  leverage,
  fwTreMm,
  contactBiasEnabled,
  contactBiasMm,
  kabschErrorMm,
  tmjDrift,
  metrics,
  burrDiameterMm = 2.0,
  targetLabel,
  openingDriftGateEnabled = true,
  impliedOpeningDriftMm = 0.0,
  onToggleOpeningDriftGate,
  onToggleOpeningDriftFault,
}: MolarMisalignmentViewerProps): React.ReactElement {
  const [plane, setPlane] = useState<'mesiodistal' | 'buccolingual'>('mesiodistal');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const openingDriftRefused = openingDriftGateEnabled && impliedOpeningDriftMm > 1.0;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(340, Math.floor(rect.height));
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 10x Anatomical Millimeter Coordinate Frame:
    // X: [-7.2, +7.2] mm (mesiodistal or buccolingual width)
    // Y: [-14.2, +6.6] mm (occlusal entry top -> pulp chamber center 0 -> root apex -10.5 -> nerve/sinus -13.0)
    const X_MIN = -7.2;
    const X_MAX = 7.2;
    const Y_MIN = -14.2;
    const Y_MAX = 6.6;

    const padX = 18;
    const padTop = 32;
    const padBot = 26;
    const scale = Math.min(
      (w - 2 * padX) / (X_MAX - X_MIN),
      (h - padTop - padBot) / (Y_MAX - Y_MIN),
    );
    const ox = w * 0.5;
    const oy = padTop + Y_MAX * scale;

    const toPx = (xMm: number, yMm: number): [number, number] => [
      ox + xMm * scale,
      oy - yMm * scale,
    ];

    // 1. Deep Obsidian Clinical Background + 1.0 mm Calibrated Grid
    ctx.fillStyle = '#060B16';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let gx = -7; gx <= 7; gx++) {
      const [px] = toPx(gx, 0);
      ctx.beginPath();
      ctx.moveTo(px, padTop);
      ctx.lineTo(px, h - padBot);
      ctx.stroke();
    }
    for (let gy = -14; gy <= 6; gy++) {
      const [, py] = toPx(0, gy);
      ctx.beginPath();
      ctx.moveTo(padX, py);
      ctx.lineTo(w - padX, py);
      ctx.stroke();
    }

    // 2. Alveolar Bone Crest Bed (below CEJ y = -1.6 mm)
    const [, boneTopY] = toPx(0, -1.6);
    const boneGrad = ctx.createLinearGradient(0, boneTopY, 0, h - padBot);
    boneGrad.addColorStop(0, 'rgba(71, 85, 105, 0.22)');
    boneGrad.addColorStop(1, 'rgba(30, 41, 59, 0.36)');
    ctx.fillStyle = boneGrad;
    ctx.fillRect(padX, boneTopY, w - 2 * padX, h - padBot - boneTopY);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(padX, boneTopY);
    ctx.lineTo(w - padX, boneTopY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Helper to trace polygon/bezier from mm points
    const traceRootAndDentinPath = (expandMm: number) => {
      const e = expandMm;
      ctx.beginPath();
      if (plane === 'mesiodistal') {
        // Mesiodistal bifurcated molar silhouette (crown + mesial & distal roots + furcation arch)
        const [sx, sy] = toPx(-4.7 - e, 2.2);
        ctx.moveTo(sx, sy);
        // Crown cuspal table
        ctx.bezierCurveTo(...toPx(-4.6 - e, 4.4 + e), ...toPx(-2.4, 4.7 + e), ...toPx(0, 3.8 + e));
        ctx.bezierCurveTo(...toPx(2.4, 4.7 + e), ...toPx(4.6 + e, 4.4 + e), ...toPx(4.7 + e, 2.2));
        // Cervical constriction & distal outer root
        ctx.bezierCurveTo(...toPx(4.5 + e, 0.2), ...toPx(3.7 + e, -1.5), ...toPx(3.6 + e, -3.5));
        ctx.bezierCurveTo(...toPx(3.5 + e, -6.5), ...toPx(2.9 + e, -9.8), ...toPx(2.15 + e * 0.5, -10.6 - e));
        ctx.bezierCurveTo(...toPx(1.5 - e * 0.4, -10.5 - e), ...toPx(1.25 - e, -8.5), ...toPx(1.05 - e, -5.2));
        // Furcation roof arch
        ctx.bezierCurveTo(...toPx(0.85 - e, -3.0 + e * 0.4), ...toPx(0.45, -2.5 + e), ...toPx(0, -2.5 + e));
        ctx.bezierCurveTo(...toPx(-0.45, -2.5 + e), ...toPx(-0.85 + e, -3.0 + e * 0.4), ...toPx(-1.05 + e, -5.2));
        // Mesial inner -> apex -> outer root
        ctx.bezierCurveTo(...toPx(-1.25 + e, -8.5), ...toPx(-1.5 + e * 0.4, -10.5 - e), ...toPx(-2.15 - e * 0.5, -10.6 - e));
        ctx.bezierCurveTo(...toPx(-2.9 - e, -9.8), ...toPx(-3.5 - e, -6.5), ...toPx(-3.6 - e, -3.5));
        ctx.bezierCurveTo(...toPx(-3.7 - e, -1.5), ...toPx(-4.5 - e, 0.2), sx, sy);
      } else {
        // Buccolingual (Sagittal) broad single-trunk silhouette
        const [sx, sy] = toPx(-4.2 - e, 2.0);
        ctx.moveTo(sx, sy);
        ctx.bezierCurveTo(...toPx(-4.0 - e, 4.3 + e), ...toPx(-1.8, 4.6 + e), ...toPx(0, 3.7 + e));
        ctx.bezierCurveTo(...toPx(1.8, 4.6 + e), ...toPx(4.0 + e, 4.3 + e), ...toPx(4.2 + e, 2.0));
        ctx.bezierCurveTo(...toPx(3.8 + e, -0.5), ...toPx(3.0 + e, -3.5), ...toPx(2.4 + e, -7.2));
        ctx.bezierCurveTo(...toPx(1.9 + e, -9.8), ...toPx(0.9 + e * 0.5, -10.8 - e), ...toPx(0, -10.9 - e));
        ctx.bezierCurveTo(...toPx(-0.9 - e * 0.5, -10.8 - e), ...toPx(-1.9 - e, -9.8), ...toPx(-2.4 - e, -7.2));
        ctx.bezierCurveTo(...toPx(-3.0 - e, -3.5), ...toPx(-3.8 - e, -0.5), sx, sy);
      }
      ctx.closePath();
    };

    // 3. Periodontal Ligament (PDL) Envelope (0.30 mm outer vascular margin)
    traceRootAndDentinPath(0.32);
    ctx.fillStyle = 'rgba(244, 63, 94, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.34)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 4. Dentin Body & Root Walls
    traceRootAndDentinPath(0);
    const dentinGrad = ctx.createLinearGradient(...toPx(0, 4.4), ...toPx(0, -10.6));
    dentinGrad.addColorStop(0, '#D6C7A9');
    dentinGrad.addColorStop(0.45, '#B7A481');
    dentinGrad.addColorStop(1, '#8A795D');
    ctx.fillStyle = dentinGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.45)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // 5. Translucent Enamel Crown Cap
    ctx.beginPath();
    const crownHalfW = plane === 'mesiodistal' ? 4.75 : 4.25;
    ctx.moveTo(...toPx(-crownHalfW, 1.5));
    ctx.bezierCurveTo(...toPx(-crownHalfW, 4.4), ...toPx(-2.3, 4.8), ...toPx(0, 3.8));
    ctx.bezierCurveTo(...toPx(2.3, 4.8), ...toPx(crownHalfW, 4.4), ...toPx(crownHalfW, 1.5));
    ctx.bezierCurveTo(...toPx(crownHalfW * 0.72, 2.35), ...toPx(1.8, 2.55), ...toPx(0, 2.1));
    ctx.bezierCurveTo(...toPx(-1.8, 2.55), ...toPx(-crownHalfW * 0.72, 2.35), ...toPx(-crownHalfW, 1.5));
    ctx.closePath();
    const enamelGrad = ctx.createLinearGradient(...toPx(0, 4.8), ...toPx(0, 1.4));
    enamelGrad.addColorStop(0, 'rgba(241, 245, 249, 0.92)');
    enamelGrad.addColorStop(1, 'rgba(186, 230, 253, 0.65)');
    ctx.fillStyle = enamelGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.75)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 6. Pulp Chamber (2.4 mm target corridor) & Root Canals
    ctx.beginPath();
    if (plane === 'mesiodistal') {
      // Pulp chamber + mesial & distal canals tapering to apices
      ctx.moveTo(...toPx(-1.35, 1.15)); // mesial pulp horn
      ctx.bezierCurveTo(...toPx(-0.8, 1.45), ...toPx(0.8, 1.45), ...toPx(1.35, 1.15)); // distal horn
      ctx.bezierCurveTo(...toPx(1.55, 0.2), ...toPx(1.75, -0.8), ...toPx(2.15, -3.0));
      ctx.bezierCurveTo(...toPx(2.35, -5.8), ...toPx(2.25, -8.8), ...toPx(2.15, -10.35)); // distal apex
      ctx.lineTo(...toPx(1.9, -10.35));
      ctx.bezierCurveTo(...toPx(1.9, -8.5), ...toPx(1.85, -5.4), ...toPx(1.55, -2.6));
      ctx.bezierCurveTo(...toPx(1.15, -1.5), ...toPx(0.55, -1.25), ...toPx(0, -1.25)); // pulp floor
      ctx.bezierCurveTo(...toPx(-0.55, -1.25), ...toPx(-1.15, -1.5), ...toPx(-1.55, -2.6));
      ctx.bezierCurveTo(...toPx(-1.85, -5.4), ...toPx(-1.9, -8.5), ...toPx(-1.9, -10.35));
      ctx.lineTo(...toPx(-2.15, -10.35)); // mesial apex
      ctx.bezierCurveTo(...toPx(-2.25, -8.8), ...toPx(-2.35, -5.8), ...toPx(-2.15, -3.0));
      ctx.bezierCurveTo(...toPx(-1.75, -0.8), ...toPx(-1.55, 0.2), ...toPx(-1.35, 1.15));
    } else {
      ctx.moveTo(...toPx(-1.2, 1.2));
      ctx.bezierCurveTo(...toPx(-0.6, 1.5), ...toPx(0.6, 1.5), ...toPx(1.2, 1.2));
      ctx.bezierCurveTo(...toPx(1.25, -0.4), ...toPx(0.85, -2.5), ...toPx(0.55, -6.5));
      ctx.lineTo(...toPx(0.22, -10.5));
      ctx.lineTo(...toPx(-0.22, -10.5));
      ctx.lineTo(...toPx(-0.55, -6.5));
      ctx.bezierCurveTo(...toPx(-0.85, -2.5), ...toPx(-1.25, -0.4), ...toPx(-1.2, 1.2));
    }
    ctx.closePath();
    const pulpGrad = ctx.createLinearGradient(...toPx(0, 1.4), ...toPx(0, -10.5));
    pulpGrad.addColorStop(0, 'rgba(244, 63, 94, 0.72)');
    pulpGrad.addColorStop(0.3, 'rgba(225, 29, 72, 0.62)');
    pulpGrad.addColorStop(1, 'rgba(159, 18, 57, 0.55)');
    ctx.fillStyle = pulpGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(253, 164, 175, 0.65)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 7. Critical Apical Landmark: Inferior Alveolar Nerve (Mandible L#) or Maxillary Sinus Floor (Maxilla U#)
    if (owningJaw === 'lower') {
      const [, nerveTop] = toPx(0, -12.0);
      const [, nerveBot] = toPx(0, -13.6);
      const nerveGrad = ctx.createLinearGradient(0, nerveTop, 0, nerveBot);
      nerveGrad.addColorStop(0, 'rgba(245, 158, 11, 0.28)');
      nerveGrad.addColorStop(0.5, 'rgba(251, 191, 36, 0.55)');
      nerveGrad.addColorStop(1, 'rgba(245, 158, 11, 0.28)');
      ctx.fillStyle = nerveGrad;
      ctx.fillRect(padX, nerveTop, w - 2 * padX, nerveBot - nerveTop);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(padX, nerveTop);
      ctx.lineTo(w - padX, nerveTop);
      ctx.moveTo(padX, nerveBot);
      ctx.lineTo(w - padX, nerveBot);
      ctx.stroke();
      ctx.fillStyle = '#FCD34D';
      ctx.font = '700 9px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText('INFERIOR ALVEOLAR NERVE (IAN) CANAL', padX + 8, (nerveTop + nerveBot) * 0.5 + 3);
    } else {
      ctx.beginPath();
      ctx.moveTo(...toPx(X_MIN + 0.2, -11.4));
      ctx.bezierCurveTo(...toPx(-3.0, -12.4), ...toPx(3.0, -12.4), ...toPx(X_MAX - 0.2, -11.4));
      ctx.lineTo(...toPx(X_MAX - 0.2, Y_MIN));
      ctx.lineTo(...toPx(X_MIN + 0.2, Y_MIN));
      ctx.closePath();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      const [, sinY] = toPx(0, -13.0);
      ctx.fillStyle = '#7DD3FC';
      ctx.font = '700 9px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText('MAXILLARY SINUS FLOOR (SCHNEIDERIAN MEMBRANE)', padX + 8, sinY);
    }

    // 8. Safe Pulp Target Corridor Overlay (+/- 1.20 mm) & Outer Dentin Wall Limit (+/- 2.55 mm)
    const [corrL, corrTop] = toPx(-1.2, 4.4);
    const [corrR, corrBot] = toPx(1.2, -1.6);
    ctx.fillStyle = 'rgba(52, 211, 153, 0.1)';
    ctx.fillRect(corrL, corrTop, corrR - corrL, corrBot - corrTop);
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(corrL, corrTop, corrR - corrL, corrBot - corrTop);

    // Outer dentin-wall perforation boundary markers at +/- 2.55 mm
    const [wallL] = toPx(-2.55, 0);
    const [wallR] = toPx(2.55, 0);
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.36)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(wallL, toPx(0, 2.5)[1]);
    ctx.lineTo(wallL, toPx(0, -3.5)[1]);
    ctx.moveTo(wallR, toPx(0, 2.5)[1]);
    ctx.lineTo(wallR, toPx(0, -3.5)[1]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Planned Endodontic Access Centerline (x = 0)
    const [planX, planTopY] = toPx(0, 5.8);
    const [, planTargetY] = toPx(0, -2.2);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(planX, planTopY);
    ctx.lineTo(planX, planTargetY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Planned Target Crosshair at Pulp Center (0, 0)
    const [tpx, tpy] = toPx(0, 0);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(tpx, tpy, 5.5, 0, Math.PI * 2);
    ctx.moveTo(tpx - 9, tpy);
    ctx.lineTo(tpx + 9, tpy);
    ctx.moveTo(tpx, tpy - 9);
    ctx.lineTo(tpx, tpy + 9);
    ctx.stroke();

    // 9. Live Kabsch + Audit H-05 Bias + Wrong-Jaw TMJ Drift Burr Displacement
    const kabschLat = plane === 'mesiodistal' ? kabschErrorMm[0] : kabschErrorMm[1];
    const kabschDepth = kabschErrorMm[2];
    const biasActive = contactBiasEnabled ? contactBiasMm : 0;
    // Sphere surface contact bias shifts probe along approach normal (lateral + depth projection)
    const biasLat = biasActive * 0.65;
    const biasDepth = -biasActive * 0.76;
    const tmjLat = tmjDrift
      ? plane === 'mesiodistal'
        ? tmjDrift.lateralDriftMm
        : tmjDrift.driftVecMm[1]
      : 0;
    const tmjDepth = tmjDrift ? tmjDrift.apicalDriftMm : 0;

    const dxMm = Math.max(-5.8, Math.min(5.8, kabschLat + biasLat + tmjLat));
    const dyMm = Math.max(-6.2, Math.min(3.5, kabschDepth + biasDepth + tmjDepth));

    const rxMm = plane === 'mesiodistal' ? metrics.radiusXMm : metrics.radiusYMm;
    const rzMm = metrics.radiusZMm;

    const verdictColor =
      metrics.verdict === 'SAFE_PULP'
        ? '#34D399'
        : metrics.verdict === 'DENTIN_GRAZE'
          ? '#F59E0B'
          : '#FB7185';
    const verdictFill =
      metrics.verdict === 'SAFE_PULP'
        ? 'rgba(52, 211, 153, 0.22)'
        : metrics.verdict === 'DENTIN_GRAZE'
          ? 'rgba(245, 158, 11, 0.26)'
          : 'rgba(251, 113, 133, 0.30)';

    const [burrTipX, burrTipY] = toPx(dxMm, dyMm);

    // 9a. 95% Fitzpatrick-West TRE Uncertainty Ellipsoid
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(
      burrTipX,
      burrTipY,
      Math.max(4, rxMm * scale),
      Math.max(4, rzMm * scale),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = verdictFill;
    ctx.fill();
    ctx.strokeStyle = verdictColor;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 9b. Actual 2.0 mm Ø Endodontic Burr Shaft & Fluted Tip
    const burrHalfWpx = (burrDiameterMm * 0.5) * scale;
    const burrLenMm = 7.0;
    const [, burrTopY] = toPx(dxMm, dyMm + burrLenMm);
    const burrGrad = ctx.createLinearGradient(
      burrTipX - burrHalfWpx,
      0,
      burrTipX + burrHalfWpx,
      0,
    );
    burrGrad.addColorStop(0, '#475569');
    burrGrad.addColorStop(0.32, '#E2E8F0');
    burrGrad.addColorStop(0.65, '#94A3B8');
    burrGrad.addColorStop(1, '#334155');

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(burrTipX - burrHalfWpx, burrTopY);
    ctx.lineTo(burrTipX + burrHalfWpx, burrTopY);
    ctx.lineTo(burrTipX + burrHalfWpx, burrTipY - burrHalfWpx * 0.5);
    ctx.arc(burrTipX, burrTipY - burrHalfWpx * 0.5, burrHalfWpx, 0, Math.PI, false);
    ctx.closePath();
    ctx.fillStyle = burrGrad;
    ctx.fill();
    ctx.strokeStyle = verdictColor;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Helical cutting flutes along burr tip
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.lineWidth = 1.1;
    const fluteSteps = 6;
    for (let f = 0; f < fluteSteps; f++) {
      const fy0 = burrTipY - burrHalfWpx * 0.6 - f * (burrHalfWpx * 0.85);
      const fy1 = fy0 - burrHalfWpx * 0.65;
      if (fy1 < burrTopY + 4) break;
      ctx.beginPath();
      ctx.moveTo(burrTipX - burrHalfWpx * 0.85, fy0);
      ctx.lineTo(burrTipX + burrHalfWpx * 0.85, fy1);
      ctx.stroke();
    }

    // Actual burr centerline
    ctx.strokeStyle = verdictColor;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(burrTipX, burrTopY - 8);
    ctx.lineTo(burrTipX, burrTipY + 4);
    ctx.stroke();
    ctx.restore();

    // 9c. Wrong-Jaw TMJ Drift Vector Arrow (when U#->L# fault active)
    if (wrongJawFault && tmjDrift && tmjDrift.driftMagnitudeMm > 0.05) {
      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(tpx, tpy);
      ctx.lineTo(burrTipX, burrTipY);
      ctx.stroke();

      ctx.fillStyle = '#050810';
      const labelW = 148;
      const lx = Math.max(padX + 4, Math.min(w - padX - labelW - 4, burrTipX - labelW * 0.5));
      const ly = Math.max(padTop + 6, Math.min(h - padBot - 44, burrTipY + rzMm * scale + 8));
      ctx.fillRect(lx, ly, labelW, 20);
      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(lx, ly, labelW, 20);
      ctx.fillStyle = '#FDA4AF';
      ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(
        `TMJ DRIFT ${tmjDrift.driftMagnitudeMm.toFixed(2)} mm (${tmjShiftDeg >= 0 ? '+' : ''}${tmjShiftDeg.toFixed(1)}°)`,
        lx + 6,
        ly + 13,
      );
    }

    // 9d. Perforation Warning Callout Ring when dentin wall is breached
    if (metrics.verdict === 'ROOT_PERFORATION') {
      const breachSide = dxMm >= 0 ? 1 : -1;
      const [bx, by] = toPx(breachSide * 2.55, Math.min(0.4, dyMm));
      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(251, 113, 133, 0.28)';
      ctx.fill();
    }

    // 9e. Post-Registration Opening-Drift Auto-Refusal Overlay (> 1.00 mm)
    if (openingDriftRefused) {
      const badgeW = 212;
      const bx = w - badgeW - 12;
      const by = padTop + 4;
      ctx.fillStyle = 'rgba(136, 19, 55, 0.92)';
      ctx.fillRect(bx, by, badgeW, 22);
      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(bx, by, badgeW, 22);
      ctx.fillStyle = '#FFE4E6';
      ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(
        `AUTO-REFUSE: DRIFT ${impliedOpeningDriftMm.toFixed(2)} > 1.00 mm`,
        bx + 7,
        by + 14,
      );
    }

    // 10. Anatomical Labels + Calibrated 10x Scale Bar
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(
      `10× MOLAR CROSS-SECTION (${plane === 'mesiodistal' ? 'MESIODISTAL' : 'BUCCOLINGUAL'}) · ${targetLabel}`,
      12,
      18,
    );

    // Side anatomical callouts
    ctx.font = '600 9px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = '#E0F2FE';
    ctx.fillText('ENAMEL', ...toPx(-6.8, 3.3));
    ctx.fillStyle = '#D6C7A9';
    ctx.fillText('DENTIN', ...toPx(-6.8, 0.2));
    ctx.fillStyle = '#FDA4AF';
    ctx.fillText('PULP', ...toPx(4.8, 0.2));
    ctx.fillStyle = '#FB7185';
    ctx.fillText('PDL', ...toPx(4.8, -5.2));
    if (plane === 'mesiodistal') {
      ctx.fillStyle = '#94A3B8';
      ctx.fillText('FURCATION', ...toPx(-1.85, -3.55));
    }

    // Bottom Calibrated Scale Bar (2.0 mm bar = burr diameter)
    const barY = h - 11;
    const barX0 = 14;
    const barLenPx = 2.0 * scale;
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(barX0, barY);
    ctx.lineTo(barX0 + barLenPx, barY);
    ctx.moveTo(barX0, barY - 4);
    ctx.lineTo(barX0, barY + 4);
    ctx.moveTo(barX0 + barLenPx, barY - 4);
    ctx.lineTo(barX0 + barLenPx, barY + 4);
    ctx.stroke();

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(
      `2.0 mm (= Burr Ø) · 95% TRE ±${rxMm.toFixed(2)} mm · FRE ${freMm.toFixed(2)} mm`,
      barX0 + barLenPx + 8,
      barY + 3,
    );
  }, [
    plane,
    owningJaw,
    wrongJawFault,
    tmjShiftDeg,
    freMm,
    leverage,
    fwTreMm,
    contactBiasEnabled,
    contactBiasMm,
    kabschErrorMm,
    tmjDrift,
    metrics,
    burrDiameterMm,
    targetLabel,
    openingDriftRefused,
    impliedOpeningDriftMm,
  ]);

  const verdictStyle = openingDriftRefused
    ? {
        bg: 'rgba(251, 113, 133, 0.16)',
        border: 'rgba(251, 113, 133, 0.62)',
        color: '#FB7185',
        title: 'AUTO-REFUSE — OPENING DRIFT > 1.00 mm',
        detail: `Post-registration replanning blocked: implied opening drift ${impliedOpeningDriftMm.toFixed(2)} mm exceeds 1.00 mm safety gate (even with FRE ${freMm.toFixed(2)} mm).`,
      }
    : metrics.verdict === 'SAFE_PULP'
      ? {
          bg: 'rgba(52, 211, 153, 0.1)',
          border: 'rgba(52, 211, 153, 0.42)',
          color: '#34D399',
          title: 'SAFE PULP ACCESS',
          detail: `Burr centered in pulp corridor · residual dentin wall +${metrics.dentinWallMarginMm.toFixed(2)} mm intact`,
        }
      : metrics.verdict === 'DENTIN_GRAZE'
        ? {
            bg: 'rgba(245, 158, 11, 0.12)',
            border: 'rgba(245, 158, 11, 0.48)',
            color: '#F59E0B',
            title: 'DENTIN WALL GRAZE / TIGHT MARGIN',
            detail: `95% TRE envelope approaches dentin wall (${metrics.dentinWallMarginMm >= 0 ? '+' : ''}${metrics.dentinWallMarginMm.toFixed(2)} mm remaining)`,
          }
        : {
            bg: 'rgba(251, 113, 133, 0.14)',
            border: 'rgba(251, 113, 133, 0.55)',
            color: '#FB7185',
            title: wrongJawFault
              ? 'ROOT PERFORATION — WRONG-JAW TMJ DRIFT'
              : 'ROOT PERFORATION / FURCATION BREACH',
            detail:
              metrics.dentinWallMarginMm < 0
                ? `95% TRE breaches root dentin wall by ${Math.abs(metrics.dentinWallMarginMm).toFixed(2)} mm into PDL/furcation!`
                : `Effective TRE ${metrics.effectiveTreMm.toFixed(2)} mm exceeds 1.000 mm clinical safety limit!`,
          };

  return (
    <div className="dlab-stack" style={{ gap: 10 }}>
      {/* Viewer Controls Strip */}
      <div className="dlab-canvas-shell">
        <div
          className="dlab-row-between"
          style={{
            padding: '7px 12px',
            borderBottom: '1px solid rgba(56, 189, 248, 0.16)',
            background: 'rgba(11, 17, 32, 0.9)',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Eye size={13} color="#38BDF8" />
            <span className="dlab-mono" style={{ fontSize: 10.5, fontWeight: 700, color: '#E2E8F0' }}>
              {owningJaw === 'upper' ? 'MAXILLA (U#)' : 'MANDIBLE (L#)'} · 10× ANATOMY
            </span>
          </div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
            {onToggleOpeningDriftGate && (
              <button
                type="button"
                className={`dlab-pill ${openingDriftGateEnabled ? 'dlab-pill-active' : ''}`}
                style={{ padding: '2px 7px', fontSize: 10 }}
                onClick={onToggleOpeningDriftGate}
                title="Toggle post-registration > 1.00 mm implied-opening-drift auto-refusal gate"
              >
                Drift Gate (&gt;1.00 mm): {openingDriftGateEnabled ? 'ON' : 'OFF'}
              </button>
            )}
            {onToggleOpeningDriftFault && (
              <button
                type="button"
                className="dlab-pill"
                style={
                  impliedOpeningDriftMm > 1.0
                    ? {
                        padding: '2px 7px',
                        fontSize: 10,
                        borderColor: 'var(--crimson)',
                        background: 'var(--crimson-soft)',
                        color: 'var(--crimson)',
                      }
                    : { padding: '2px 7px', fontSize: 10 }
                }
                onClick={onToggleOpeningDriftFault}
                title="Toggle simulated 1.35 mm implied jaw-opening drift to verify fail-closed auto-refusal"
              >
                {impliedOpeningDriftMm > 1.0 ? 'Reset Drift (0.35 mm)' : 'Test 1.35 mm Drift'}
              </button>
            )}
            <button
              type="button"
              className={`dlab-pill ${plane === 'mesiodistal' ? 'dlab-pill-active' : ''}`}
              style={{ padding: '2px 7px', fontSize: 10 }}
              onClick={() => setPlane('mesiodistal')}
            >
              Mesiodistal
            </button>
            <button
              type="button"
              className={`dlab-pill ${plane === 'buccolingual' ? 'dlab-pill-active' : ''}`}
              style={{ padding: '2px 7px', fontSize: 10 }}
              onClick={() => setPlane('buccolingual')}
            >
              Buccolingual
            </button>
          </div>
        </div>
        <canvas ref={canvasRef} className="dlab-canvas" style={{ height: 382 }} />
      </div>

      {/* Live Clinical Safety Verdict Banner */}
      <div
        style={{
          padding: '10px 13px',
          borderRadius: 12,
          background: verdictStyle.bg,
          border: `1px solid ${verdictStyle.border}`,
        }}
      >
        <div className="dlab-row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            {metrics.verdict === 'SAFE_PULP' ? (
              <CheckCircle2 size={16} color={verdictStyle.color} />
            ) : metrics.verdict === 'DENTIN_GRAZE' ? (
              <AlertTriangle size={16} color={verdictStyle.color} />
            ) : (
              <ShieldAlert size={16} color={verdictStyle.color} />
            )}
            <strong className="dlab-mono" style={{ fontSize: 12, color: verdictStyle.color }}>
              {verdictStyle.title}
            </strong>
          </div>
          <span className="dlab-mono" style={{ fontSize: 11, color: 'var(--text-primary)', fontWeight: 700 }}>
            Eff. TRE = {metrics.effectiveTreMm.toFixed(3)} mm
          </span>
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4 }}>{verdictStyle.detail}</div>
        <div
          className="dlab-mono"
          style={{
            display: 'flex',
            gap: 10,
            flexWrap: 'wrap',
            fontSize: 10.5,
            color: 'var(--text-muted)',
            marginTop: 6,
          }}
        >
          <span>Burr: Ø {burrDiameterMm.toFixed(1)} mm</span>
          <span>95% TRE: ±{metrics.radiusXMm.toFixed(2)} mm</span>
          <span>
            H-05 Bias: {contactBiasEnabled ? `+${contactBiasMm.toFixed(2)} mm` : 'OFF (0.00 mm)'}
          </span>
          <span>
            TMJ Drift: {tmjDrift ? `${tmjDrift.driftMagnitudeMm.toFixed(2)} mm` : '0.00 mm'}
          </span>
          <span style={{ color: openingDriftRefused ? 'var(--crimson)' : undefined }}>
            Opening Drift: {impliedOpeningDriftMm.toFixed(2)} mm ({openingDriftRefused ? 'AUTO-REFUSE' : '≤ 1.00 mm'})
          </span>
        </div>
      </div>
    </div>
  );
}

export default MolarMisalignmentViewer;

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Gauge,
  Info,
  Pause,
  Play,
  Sliders,
} from 'lucide-react';
import {
  CLINICAL_POSE_PRESETS,
  computeW86ErrorBudget,
  evaluateSplineComparison50Hz,
  type W86ErrorBudgetInput,
  type Waypoint1D,
} from './mathUtils';
import { TornadoMonteCarloPanel } from './TornadoMonteCarloPanel';

const STUDY_TEETH = CLINICAL_POSE_PRESETS.filter((p) => p.id !== 'draft_zero');

const BASE_WAYPOINTS: Waypoint1D[] = [
  { t: 0.0, q: 0.0, phase: 'P1', label: 'Home' },
  { t: 1.6, q: 12.0, phase: 'P1', label: 'PreEntry (12mm)' },
  { t: 2.3, q: 14.0, phase: 'P2', label: 'Crown Entry' },
  { t: 4.5, q: 22.0, phase: 'P3', label: 'Pulp Apex (+8mm)' },
  { t: 5.0, q: 22.0, phase: 'P3', label: 'Dwell' },
  { t: 6.4, q: 12.0, phase: 'P4', label: 'Retract PreEntry' },
  { t: 7.8, q: 0.0, phase: 'P4', label: 'Safe Home' },
];

export function TrajectoryErrorLab(): React.ReactElement {
  // Trajectory state
  const [showNaiveOvershoot, setShowNaiveOvershoot] = useState<boolean>(true);
  const [injectCorridorBreach, setInjectCorridorBreach] = useState<boolean>(false);
  const [chartMode, setChartMode] = useState<'pos' | 'vel' | 'acc'>('pos');
  const [cursorFrac, setCursorFrac] = useState<number>(0.58); // right near P3 apex
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // W8.6 Error Budget state
  const [selectedToothId, setSelectedToothId] = useState<string>('fdi_11');
  const [burrOverhangMm, setBurrOverhangMm] = useState<number>(11.0);
  const [mesialTiltEnabled, setMesialTiltEnabled] = useState<boolean>(false);
  const [cuttingForceN, setCuttingForceN] = useState<number>(3.0);
  const [beamEiNMm2, setBeamEiNMm2] = useState<number>(1.5e7);
  const [servoBacklashDeg, setServoBacklashDeg] = useState<number>(0.15);
  const [sliderBacklashMm, setSliderBacklashMm] = useState<number>(0.05);
  const [headmountSlipMm, setHeadmountSlipMm] = useState<number>(0.1);
  const [registrationTreMm, setRegistrationTreMm] = useState<number>(0.72);

  const trajCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const waypoints = useMemo(() => {
    if (!injectCorridorBreach) return BASE_WAYPOINTS;
    // Inject a 0.65 mm non-monotonic reversal mid-P3 (> 0.25 mm corridor limit!)
    return [
      BASE_WAYPOINTS[0],
      BASE_WAYPOINTS[1],
      BASE_WAYPOINTS[2],
      { t: 3.3, q: 18.6, phase: 'P3' as const, label: 'Mid-P3' },
      { t: 3.7, q: 17.9, phase: 'P3' as const, label: 'Reversal (-0.7mm)' },
      BASE_WAYPOINTS[3],
      BASE_WAYPOINTS[4],
      BASE_WAYPOINTS[5],
      BASE_WAYPOINTS[6],
    ];
  }, [injectCorridorBreach]);

  const samples50Hz = useMemo(() => evaluateSplineComparison50Hz(waypoints, 50), [waypoints]);

  // Calculate overshoot & corridor check metrics
  const trajAudit = useMemo(() => {
    const maxWaypointQ = 22.0;
    let maxMonoQ = -Infinity;
    let maxNaiveQ = -Infinity;
    let maxReversalP3 = 0;
    let prevP3Q = -Infinity;

    for (const s of samples50Hz) {
      if (s.qMonotone > maxMonoQ) maxMonoQ = s.qMonotone;
      if (s.qNaive > maxNaiveQ) maxNaiveQ = s.qNaive;
      if (s.phase === 'P3') {
        if (prevP3Q > -Infinity && prevP3Q - s.qMonotone > maxReversalP3) {
          maxReversalP3 = prevP3Q - s.qMonotone;
        }
        if (s.qMonotone > prevP3Q) prevP3Q = s.qMonotone;
      }
    }

    const monoOvershootMm = Math.max(0, maxMonoQ - maxWaypointQ);
    const naiveOvershootMm = Math.max(0, maxNaiveQ - maxWaypointQ);
    const corridorPass = monoOvershootMm <= 0.25 && maxReversalP3 <= 0.25;
    return { monoOvershootMm, naiveOvershootMm, maxReversalP3, corridorPass };
  }, [samples50Hz]);

  // Playback animation
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      setCursorFrac((prev) => {
        const next = prev + dt / 7.8;
        return next > 1 ? 0 : next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const activeSample = useMemo(() => {
    const idx = Math.min(
      samples50Hz.length - 1,
      Math.max(0, Math.round(cursorFrac * (samples50Hz.length - 1))),
    );
    return samples50Hz[idx] ?? samples50Hz[0];
  }, [samples50Hz, cursorFrac]);

  // Selected tooth & W8.6 Error Budget calculation
  const selectedTooth = useMemo(
    () => STUDY_TEETH.find((t) => t.id === selectedToothId) ?? STUDY_TEETH[0],
    [selectedToothId],
  );

  const selectTooth = (toothId: string) => {
    const found = STUDY_TEETH.find((t) => t.id === toothId);
    if (!found) return;
    setSelectedToothId(found.id);
    setBurrOverhangMm(found.burrLengthMm);
    setMesialTiltEnabled(found.tiltFallbackDeg > 0);
  };

  const budgetInput = useMemo<W86ErrorBudgetInput>(
    () => ({
      preset: selectedTooth,
      burrOverhangMm,
      mesialTiltDeg: mesialTiltEnabled ? 10.0 : 0.0,
      cuttingForceN,
      beamEiNMm2,
      servoBacklashDeg,
      sliderBacklashMm,
      headmountSlipTransMm: headmountSlipMm,
      headmountSlipRotDeg: 0.08 * (headmountSlipMm / 0.1),
      registrationTreMm,
    }),
    [
      selectedTooth,
      burrOverhangMm,
      mesialTiltEnabled,
      cuttingForceN,
      beamEiNMm2,
      servoBacklashDeg,
      sliderBacklashMm,
      headmountSlipMm,
      registrationTreMm,
    ],
  );

  const budget = useMemo(() => computeW86ErrorBudget(budgetInput), [budgetInput]);

  // Render 50 Hz Trajectory Canvas
  useEffect(() => {
    const canvas = trajCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(250, Math.floor(rect.height));
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#060B16';
    ctx.fillRect(0, 0, w, h);

    const padL = 52;
    const padR = 20;
    const padT = 30;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const tMax = 7.8;

    const getVal = (s: (typeof samples50Hz)[number], naive: boolean) => {
      if (chartMode === 'pos') return naive ? s.qNaive : s.qMonotone;
      if (chartMode === 'vel') return naive ? s.vNaive : s.vMonotone;
      return naive ? s.aNaive : s.aMonotone;
    };

    let yMin = chartMode === 'pos' ? -1.5 : -25;
    let yMax = chartMode === 'pos' ? 25.0 : 25;
    if (chartMode === 'acc') {
      yMin = -55;
      yMax = 55;
    }

    const toX = (t: number) => padL + (t / tMax) * plotW;
    const toY = (v: number) => padT + ((yMax - v) / (yMax - yMin)) * plotH;

    // 1. Clinical Phase Background Bands (P1, P2, P3, P4)
    const phaseBands: { t0: number; t1: number; label: string; bg: string; color: string }[] = [
      { t0: 0.0, t1: 1.6, label: 'P1 Approach (12mm)', bg: 'rgba(56, 189, 248, 0.06)', color: '#38BDF8' },
      { t0: 1.6, t1: 2.3, label: 'P2 Entry', bg: 'rgba(245, 158, 11, 0.08)', color: '#F59E0B' },
      { t0: 2.3, t1: 5.0, label: 'P3 Milling / Drilling', bg: 'rgba(52, 211, 153, 0.08)', color: '#34D399' },
      { t0: 5.0, t1: 7.8, label: 'P4 Retract', bg: 'rgba(167, 139, 250, 0.06)', color: '#A78BFA' },
    ];

    phaseBands.forEach((b) => {
      const x0 = toX(b.t0);
      const x1 = toX(b.t1);
      ctx.fillStyle = b.bg;
      ctx.fillRect(x0, padT, x1 - x0, plotH);
      ctx.fillStyle = b.color;
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(b.label, x0 + 6, padT + 14);
    });

    // Horizontal grid & zero line
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    const yTicks = chartMode === 'pos' ? [0, 6, 12, 18, 22] : chartMode === 'vel' ? [-20, -10, 0, 10, 20] : [-40, -20, 0, 20, 40];
    yTicks.forEach((yv) => {
      const py = toY(yv);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(w - padR, py);
      ctx.stroke();
      ctx.fillStyle = '#64748B';
      ctx.font = '500 10px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(String(yv), 12, py + 3);
    });

    // 2. +/- 0.25 mm Apex Corridor Tolerance Band (in position mode)
    if (chartMode === 'pos') {
      const yApexHi = toY(22.25);
      const yApexLo = toY(21.75);
      ctx.fillStyle = 'rgba(251, 113, 133, 0.22)';
      ctx.fillRect(toX(2.3), yApexHi, toX(5.0) - toX(2.3), yApexLo - yApexHi);

      ctx.strokeStyle = '#FB7185';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(toX(2.3), yApexHi);
      ctx.lineTo(toX(5.0), yApexHi);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#FDA4AF';
      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText('Apex Hard Ceiling (+0.25 mm)', toX(2.4), yApexHi - 4);
    }

    // 3. Naive Cubic Overshoot Curve (dashed crimson)
    if (showNaiveOvershoot) {
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      samples50Hz.forEach((s, i) => {
        const px = toX(s.t);
        const py = toY(getVal(s, true));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 4. Fritsch–Carlson Monotone Hermite Curve (crisp emerald)
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    samples50Hz.forEach((s, i) => {
      const px = toX(s.t);
      const py = toY(getVal(s, false));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Waypoint knots in position mode
    if (chartMode === 'pos') {
      waypoints.forEach((wp) => {
        const px = toX(wp.t);
        const py = toY(wp.q);
        ctx.beginPath();
        ctx.arc(px, py, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#38BDF8';
        ctx.fill();
        ctx.strokeStyle = '#050810';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });
    }

    // 5. Live 50 Hz Playhead
    if (activeSample) {
      const cx = toX(activeSample.t);
      const cy = toY(getVal(activeSample, false));
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(cx, padT);
      ctx.lineTo(cx, h - padB);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#38BDF8';
      ctx.fill();
      ctx.strokeStyle = '#050810';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Axis title
    const unitLabel =
      chartMode === 'pos' ? 'Axial Depth q(t) [mm]' : chartMode === 'vel' ? 'Velocity q′(t) [mm/s]' : 'Accel q″(t) [mm/s²]';
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(`50 Hz HARDWARE INTERPOLANT — ${unitLabel}`, padL, 18);
    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 10px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText('Time (s): 0.0 → 7.8 s (391 ticks @ 20 ms)', padL, h - 10);
  }, [samples50Hz, waypoints, chartMode, showNaiveOvershoot, activeSample]);

  // Stacked bar segment widths (normalized to max 2.0 mm scale)
  const barScaleMax = 2.0;
  const barSegments = [
    {
      label: 'Beam Flexion F·L³/(3EI)',
      value: budget.flexionTipMm,
      color: '#38BDF8',
    },
    {
      label: '32-Corner Jacobian Backlash',
      value: budget.backlashWorstTipMm,
      color: '#A78BFA',
    },
    {
      label: 'Headmount Micro-Slip',
      value: budget.headmountTipMm,
      color: '#F59E0B',
    },
    {
      label: 'Burr Overhang + Tilt Erosion',
      value: budget.burrOverhangTiltErosionMm,
      color: '#EC4899',
    },
    {
      label: 'Step 8 Registration TRE',
      value: budget.registrationTreMm,
      color: '#34D399',
    },
  ];

  const gaugePct = Math.min(100, (budget.combinedRssTipErrorMm / 1.5) * 100);
  const gaugeColor =
    budget.combinedRssTipErrorMm <= 0.75
      ? '#34D399'
      : budget.combinedRssTipErrorMm <= 1.0
        ? '#F59E0B'
        : '#FB7185';

  return (
    <div className="dlab-stack">
      {/* SECTION 1: P1–P4 Trajectory & Fritsch–Carlson Hermite Spline */}
      <div className="dlab-card">
        <div className="dlab-row-between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Activity size={16} color="#34D399" />
            <h3 className="dlab-h3">P1–P4 Clinical Phases &amp; Fritsch–Carlson 50 Hz Spline</h3>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {(['pos', 'vel', 'acc'] as const).map((m) => (
              <button
                key={m}
                type="button"
                className={`dlab-pill ${chartMode === m ? 'dlab-pill-active' : ''}`}
                onClick={() => setChartMode(m)}
              >
                {m === 'pos' ? 'Position q(t)' : m === 'vel' ? 'Velocity q′(t)' : 'Accel q″(t)'}
              </button>
            ))}
            <button
              type="button"
              className={`dlab-btn ${injectCorridorBreach ? 'dlab-btn-danger' : 'dlab-btn-ghost'}`}
              onClick={() => setInjectCorridorBreach((v) => !v)}
            >
              {injectCorridorBreach ? 'Clear Reversal Fault' : 'Inject >0.25mm P3 Reversal'}
            </button>
            <button
              type="button"
              className="dlab-btn dlab-btn-primary"
              onClick={() => setIsPlaying((p) => !p)}
            >
              {isPlaying ? <Pause size={13} /> : <Play size={13} />}
              {isPlaying ? 'Pause' : 'Play 50 Hz'}
            </button>
          </div>
        </div>

        <div className="dlab-canvas-shell" style={{ marginBottom: 12 }}>
          <canvas ref={trajCanvasRef} className="dlab-canvas" style={{ height: 260 }} />
        </div>

        <div className="dlab-row-between" style={{ gap: 16, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div className="dlab-row-between" style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
              <span>Scrub 50 Hz Trajectory Cursor</span>
              <span className="dlab-mono" style={{ color: 'var(--cyan)' }}>
                t={activeSample?.t.toFixed(2)}s · {activeSample?.phase} · q={activeSample?.qMonotone.toFixed(2)}mm · v={activeSample?.vMonotone.toFixed(2)}mm/s
              </span>
            </div>
            <input
              type="range"
              className="dlab-slider"
              min={0}
              max={1}
              step={0.002}
              value={cursorFrac}
              onChange={(e) => {
                setIsPlaying(false);
                setCursorFrac(parseFloat(e.target.value));
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={showNaiveOvershoot}
                onChange={(e) => setShowNaiveOvershoot(e.target.checked)}
              />
              Compare Naive Cubic (Overshoot: +{trajAudit.naiveOvershootMm.toFixed(2)} mm)
            </label>
            <span className="dlab-badge dlab-badge-pass">
              Fritsch–Carlson Overshoot: {trajAudit.monoOvershootMm.toFixed(3)} mm
            </span>
            <span className={`dlab-badge ${trajAudit.corridorPass ? 'dlab-badge-pass' : 'dlab-badge-fail'}`}>
              {trajAudit.corridorPass ? <CheckCircle2 size={12} /> : <AlertTriangle size={12} />}
              Corridor (±0.25 mm): {trajAudit.corridorPass ? 'MONOTONIC PASS' : `REFUSED (rev ${trajAudit.maxReversalP3.toFixed(2)} mm)`}
            </span>
          </div>
        </div>
      </div>

      {/* SECTION 2: W8.6 Parametric Error Budget Sandbox */}
      <div className="dlab-grid-main">
        {/* Left: Interactive Budget Sliders */}
        <div className="dlab-card">
          <div className="dlab-row-between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sliders size={16} color="#38BDF8" />
              <h3 className="dlab-h3">W8.6 Parametric Error Budget Sandbox</h3>
            </div>
            <span className="dlab-badge dlab-badge-warn">ASSUMED_PLACEHOLDER_AWAITING_M03</span>
          </div>

          {/* Study tooth selector */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
            {STUDY_TEETH.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`dlab-pill ${selectedToothId === t.id ? 'dlab-pill-active' : ''}`}
                onClick={() => selectTooth(t.id)}
              >
                FDI {t.fdi} ({t.burrLengthMm}mm{t.tiltFallbackDeg > 0 ? '+10°' : ''})
              </button>
            ))}
          </div>

          <div className="dlab-stack" style={{ gap: 13 }}>
            {/* Burr Overhang + 10 deg Mesial Tilt */}
            <div className="dlab-slider-block">
              <div className="dlab-row-between">
                <span style={{ fontSize: 12, fontWeight: 600 }}>Burr Overhang &amp; Tilt</span>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  {[7, 9, 11].map((len) => (
                    <button
                      key={len}
                      type="button"
                      className={`dlab-pill ${Math.abs(burrOverhangMm - len) < 0.1 ? 'dlab-pill-active' : ''}`}
                      style={{ padding: '2px 7px', fontSize: 10.5 }}
                      onClick={() => setBurrOverhangMm(len)}
                    >
                      {len}mm
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`dlab-pill ${mesialTiltEnabled ? 'dlab-pill-active' : ''}`}
                    style={{ padding: '2px 7px', fontSize: 10.5 }}
                    onClick={() => setMesialTiltEnabled((v) => !v)}
                  >
                    +10° Mesial Tilt
                  </button>
                </div>
              </div>
              <input
                type="range"
                className="dlab-slider"
                min={6}
                max={13}
                step={0.5}
                value={burrOverhangMm}
                onChange={(e) => setBurrOverhangMm(parseFloat(e.target.value))}
              />
            </div>

            <div className="dlab-slider-block">
              <div className="dlab-row-between">
                <span style={{ fontSize: 12 }}>Lateral Cutting Force F (Cantilever Beam)</span>
                <span className="dlab-mono" style={{ fontSize: 12, color: '#38BDF8' }}>
                  {cuttingForceN.toFixed(1)} N (L_eff = {budget.effectiveReachMm.toFixed(1)} mm)
                </span>
              </div>
              <input
                type="range"
                className="dlab-slider"
                min={0}
                max={8}
                step={0.2}
                value={cuttingForceN}
                onChange={(e) => setCuttingForceN(parseFloat(e.target.value))}
              />
            </div>

            <div className="dlab-slider-block">
              <div className="dlab-row-between" style={{ gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12 }}>Flexural Rigidity EI (Boom / Burr Shank Stiffness)</span>
                <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                  {[
                    { label: '1.0e7', val: 1.0e7 },
                    { label: '1.5e7 v3.1', val: 1.5e7 },
                    { label: '2.8e7 v3.2', val: 2.8e7 },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      className={`dlab-pill ${Math.abs(beamEiNMm2 - opt.val) < 0.05e7 ? 'dlab-pill-active' : ''}`}
                      style={{ padding: '1px 6px', fontSize: 10 }}
                      onClick={() => setBeamEiNMm2(opt.val)}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <span className="dlab-mono" style={{ fontSize: 11.5, color: '#22D3EE' }}>
                    {(beamEiNMm2 / 1e7).toFixed(2)}×10⁷ N·mm²
                  </span>
                </div>
              </div>
              <input
                type="range"
                className="dlab-slider"
                min={0.5e7}
                max={4.0e7}
                step={0.1e7}
                value={beamEiNMm2}
                onChange={(e) => setBeamEiNMm2(parseFloat(e.target.value))}
              />
            </div>

            <div className="dlab-slider-block">
              <div className="dlab-row-between">
                <span style={{ fontSize: 12 }}>Servo Gearbox Backlash Half-Band (J1, J4, J5)</span>
                <span className="dlab-mono" style={{ fontSize: 12, color: '#A78BFA' }}>
                  ±{servoBacklashDeg.toFixed(2)}° → {budget.backlashWorstTipMm.toFixed(3)} mm
                </span>
              </div>
              <input
                type="range"
                className="dlab-slider"
                min={0}
                max={0.4}
                step={0.01}
                value={servoBacklashDeg}
                onChange={(e) => setServoBacklashDeg(parseFloat(e.target.value))}
              />
            </div>

            <div className="dlab-slider-block">
              <div className="dlab-row-between">
                <span style={{ fontSize: 12 }}>Leadscrew / Prismatic Backlash Δq₂,₃ (J2, J3)</span>
                <span className="dlab-mono" style={{ fontSize: 12, color: '#818CF8' }}>
                  ±{sliderBacklashMm.toFixed(3)} mm
                </span>
              </div>
              <input
                type="range"
                className="dlab-slider"
                min={0}
                max={0.15}
                step={0.005}
                value={sliderBacklashMm}
                onChange={(e) => setSliderBacklashMm(parseFloat(e.target.value))}
              />
            </div>

            <div className="dlab-slider-block">
              <div className="dlab-row-between">
                <span style={{ fontSize: 12 }}>Forehead Headmount Micro-Slip (Lever {selectedTooth.headmountLeverArmMm} mm)</span>
                <span className="dlab-mono" style={{ fontSize: 12, color: '#F59E0B' }}>
                  ±{headmountSlipMm.toFixed(2)} mm → {budget.headmountTipMm.toFixed(3)} mm
                </span>
              </div>
              <input
                type="range"
                className="dlab-slider"
                min={0}
                max={0.3}
                step={0.01}
                value={headmountSlipMm}
                onChange={(e) => setHeadmountSlipMm(parseFloat(e.target.value))}
              />
            </div>

            <div className="dlab-slider-block">
              <div className="dlab-row-between">
                <span style={{ fontSize: 12 }}>Step 8 Registration Bias-Inclusive TRE</span>
                <span className="dlab-mono" style={{ fontSize: 12, color: '#34D399' }}>
                  {registrationTreMm.toFixed(2)} mm
                </span>
              </div>
              <input
                type="range"
                className="dlab-slider"
                min={0.5}
                max={1.25}
                step={0.02}
                value={registrationTreMm}
                onChange={(e) => setRegistrationTreMm(parseFloat(e.target.value))}
              />
            </div>
          </div>
        </div>

        {/* Right: Stacked Bar Breakdown + Tip Error Gauge */}
        <div className="dlab-stack">
          <div className="dlab-card">
            <div className="dlab-row-between" style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Gauge size={16} color={gaugeColor} />
                <h3 className="dlab-h3">Total Tip-Error Gauge vs 1.000 mm Floor</h3>
              </div>
              <span className={`dlab-badge ${budget.passesSafetyFloor1Mm ? 'dlab-badge-pass' : 'dlab-badge-fail'}`}>
                {budget.passesSafetyFloor1Mm ? 'WITHIN CLINICAL BUDGET' : 'EXCEEDS TOLERANCE'}
              </span>
            </div>

            {/* Linear precision gauge with 1.000 mm threshold pin */}
            <div style={{ position: 'relative', marginBottom: 16 }}>
              <div
                style={{
                  height: 18,
                  borderRadius: 999,
                  background: '#0F172A',
                  border: '1px solid rgba(148, 163, 184, 0.2)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${gaugePct}%`,
                    height: '100%',
                    background: `linear-gradient(90deg, #34D399, ${gaugeColor})`,
                    transition: 'width 140ms ease',
                  }}
                />
              </div>
              {/* 1.000 mm clinical tolerance tick at 66.7% of 1.5mm scale */}
              <div
                style={{
                  position: 'absolute',
                  left: '66.67%',
                  top: -4,
                  bottom: -4,
                  width: 2,
                  background: '#FB7185',
                }}
              />
              <div className="dlab-row-between" style={{ fontSize: 10.5, color: 'var(--text-secondary)', marginTop: 6 }}>
                <span>0.00 mm</span>
                <span className="dlab-mono" style={{ color: gaugeColor, fontWeight: 700, fontSize: 13 }}>
                  RSS Tip Error = {budget.combinedRssTipErrorMm.toFixed(3)} mm
                </span>
                <span style={{ color: 'var(--crimson)' }}>1.00 mm Limit</span>
              </div>
            </div>

            {/* Stacked Horizontal Breakdown Bar */}
            <div style={{ marginBottom: 10 }}>
              <div className="dlab-row-between" style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 5 }}>
                <span>Worst-Case Linear Sum Breakdown</span>
                <span className="dlab-mono" style={{ color: 'var(--text-primary)' }}>
                  {budget.totalWorstCaseWithTreMm.toFixed(3)} mm total
                </span>
              </div>
              <div
                style={{
                  display: 'flex',
                  height: 16,
                  borderRadius: 6,
                  overflow: 'hidden',
                  background: '#0F172A',
                  border: '1px solid rgba(148, 163, 184, 0.16)',
                }}
              >
                {barSegments.map((seg) => (
                  <div
                    key={seg.label}
                    title={`${seg.label}: ${seg.value.toFixed(3)} mm`}
                    style={{
                      width: `${Math.min(100, (seg.value / barScaleMax) * 100)}%`,
                      background: seg.color,
                      transition: 'width 140ms ease',
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Component Table */}
            <div className="dlab-stack" style={{ gap: 6, marginTop: 12 }}>
              {barSegments.map((seg) => (
                <div key={seg.label} className="dlab-row-between" style={{ fontSize: 12 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'var(--text-secondary)' }}>
                    <span
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: 2,
                        background: seg.color,
                        display: 'inline-block',
                      }}
                    />
                    {seg.label}
                  </span>
                  <span className="dlab-mono" style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                    {seg.value.toFixed(3)} mm
                  </span>
                </div>
              ))}
              <div
                className="dlab-row-between"
                style={{
                  borderTop: '1px solid var(--border-subtle)',
                  paddingTop: 8,
                  marginTop: 4,
                  fontSize: 12,
                }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>
                  Remaining FDI {selectedTooth.fdi} World Clearance ({selectedTooth.nominalClearanceMm.toFixed(2)} mm nominal)
                </span>
                <span
                  className="dlab-mono"
                  style={{
                    fontWeight: 700,
                    color: budget.remainingNominalClearanceMm >= 1.0 ? 'var(--emerald)' : 'var(--crimson)',
                  }}
                >
                  {budget.remainingNominalClearanceMm.toFixed(3)} mm
                </span>
              </div>
            </div>
          </div>

          <div className="dlab-callout">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <Info size={15} style={{ color: 'var(--cyan)' }} />
              <strong style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>
                Why Fritsch–Carlson, OAT Sensitivity &amp; 2,000-Sample Monte Carlo Matter
              </strong>
            </div>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55, margin: 0 }}>
              A standard cubic spline overshoots sharp waypoint corners — driving the spinning burr
              past the pulp floor! Fritsch–Carlson harmonic slopes guarantee{' '}
              <strong>0.000 mm overshoot</strong>. Below, the OAT Tornado ranks which tolerance buys
              the largest micron gain per redesign rupee, while the seeded{' '}
              <code className="dlab-code">20261203</code> Monte Carlo quantifies exact{' '}
              <code className="dlab-code">P50 / P95 / P99</code> and{' '}
              <code className="dlab-code">P(tip_error &gt; 1.000 mm)</code> breach risk.
            </p>
          </div>
        </div>
      </div>

      {/* SECTION 3: v4 Publication-Grade OAT Tornado + 2,000-Sample Monte Carlo */}
      <TornadoMonteCarloPanel input={budgetInput} budget={budget} />
    </div>
  );
}

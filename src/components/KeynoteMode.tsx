import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  ShieldAlert,
  ShieldCheck,
  Cpu,
  Radio,
  Server,
  Sparkles,
  FlaskConical,
  CheckCircle2,
  XCircle,
  Lock,
  Layers,
  Zap,
  BookOpenText,
  X,
  Keyboard,
  Cuboid,
  FileText,
  GraduationCap
} from 'lucide-react';
import {
  ARCHITECTURE_NODES,
  CLINICAL_WORKFLOW_STEPS,
  COMMISSIONING_STAGES,
  ICEBERG_METRICS,
  KEYNOTE_ACTS,
  SCENARIO_PRESETS,
  STUDY_TEETH_DATA
} from '../data/dentobotData';
import { OpeningImpactComparator, type InspectPresetOptions } from './OpeningImpactComparator';
import type { SceneExternalOverride } from './RobotScene3D';

const RobotScene3D = lazy(() => import('./RobotScene3D'));

const Stage3DSkeleton: React.FC = () => (
  <div className="stage-shell" style={{ padding: 24, minHeight: 620, display: 'flex', flexDirection: 'column', gap: 16 }}>
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
      {[140, 155, 175, 160, 165].map((w, i) => (
        <div key={i} className="glass-skeleton" style={{ width: w, height: 34, borderRadius: 11 }} />
      ))}
    </div>
    <div
      className="glass-skeleton"
      style={{
        flex: 1,
        minHeight: 520,
        borderRadius: 18,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10
      }}
    >
      <Cuboid size={32} style={{ color: 'var(--cyan)' }} />
      <div className="mono" style={{ fontSize: 12, color: 'var(--cyan)', letterSpacing: '0.08em', fontWeight: 700 }}>
        INITIALIZING WEBGL STUDIO &amp; URDF V3.1/V3.2 KINEMATICS…
      </div>
      <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
        Loading isolated vendor-three chunk on demand
      </div>
    </div>
  </div>
);

interface KeynoteModeProps {
  activeAct: number;
  onSelectAct: (index: number) => void;
  scenePresetId: string;
  onScenePresetChange: (presetId: string) => void;
  externalJumpSignal?: number;
  externalSceneOverride?: SceneExternalOverride | null;
  onSceneOverrideChange?: (override: SceneExternalOverride | null) => void;
  externalCommCode?: string | null;
  presenterNotesOpen: boolean;
  onClosePresenterNotes: () => void;
  onEnterLabs: () => void;
  onOpenHandout: () => void;
  onOpenDefenseDeck: () => void;
}

const AnimatedCounter: React.FC<{
  target: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
}> = ({ target, decimals = 0, suffix = '', prefix = '' }) => {
  const [val, setVal] = useState(0);

  useEffect(() => {
    let raf = 0;
    const duration = 950;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(target * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  const formatted =
    decimals > 0
      ? val.toFixed(decimals)
      : Math.round(val).toLocaleString('en-US');

  return (
    <>
      {prefix}
      {formatted}
      {suffix}
    </>
  );
};

export const KeynoteMode: React.FC<KeynoteModeProps> = ({
  activeAct,
  onSelectAct,
  scenePresetId,
  onScenePresetChange,
  externalJumpSignal = 0,
  externalSceneOverride = null,
  onSceneOverrideChange,
  externalCommCode = null,
  presenterNotesOpen,
  onClosePresenterNotes,
  onEnterLabs,
  onOpenHandout,
  onOpenDefenseDeck
}) => {
  const [selectedStepIdx, setSelectedStepIdx] = useState<number>(6);
  const [selectedArchId, setSelectedArchId] = useState<string>('guard');
  const [parityMode, setParityMode] = useState<'locked40' | 'study45'>('locked40');
  const [selectedCommIdx, setSelectedCommIdx] = useState<number>(2);
  const [manualBeatSignal, setManualBeatSignal] = useState<number>(0);

  useEffect(() => {
    if (!externalCommCode) return;
    const idx = COMMISSIONING_STAGES.findIndex(
      (s) => s.code.toUpperCase() === externalCommCode.toUpperCase()
    );
    if (idx >= 0) {
      setSelectedCommIdx(idx);
    }
  }, [externalCommCode, externalJumpSignal]);

  const currentActMeta = KEYNOTE_ACTS[activeAct] ?? KEYNOTE_ACTS[0];
  const selectedStep = CLINICAL_WORKFLOW_STEPS[selectedStepIdx] ?? CLINICAL_WORKFLOW_STEPS[0];
  const selectedArch = ARCHITECTURE_NODES.find((n) => n.id === selectedArchId) ?? ARCHITECTURE_NODES[0];
  const selectedComm = COMMISSIONING_STAGES[selectedCommIdx] ?? COMMISSIONING_STAGES[0];

  const jumpToTooth3D = (presetId: string, options?: InspectPresetOptions) => {
    onSceneOverrideChange?.(options ?? null);
    setManualBeatSignal((n) => n + 1);
    onScenePresetChange(presetId);
    onSelectAct(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <main className="keynote-container">
      {/* ACT 1 — VERIFIED PHYSICAL ACCURACY & SAFETY BOUNDS */}
      {activeAct === 0 && (
        <section className="act-fade" aria-label="Act 1: Verified Physical Accuracy and Safety Bounds">
          <div className="hero-banner">
            <img
              src="/images/dentobot-hero.jpg"
              alt="DentoBot 5-DOF forehead-mounted surgical dental robot"
              className="hero-bg-img"
            />
            <div className="hero-scrim" />
            <div className="hero-content">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                <span className="status-badge cyan">
                  <span className="pulse-dot" style={{ background: 'var(--cyan)' }} />
                  ACTIVE POC · 3D SLICER 5.10 + ROS 2
                </span>
                <span className="status-badge amber">
                  <Lock size={11} />
                  SimBus Verified · Physical Arming Locked (STEP10B=False)
                </span>
              </div>

              <h1 className="keynote-h1">
                Verified Kinematics, Collision Geometry
                <br />
                &amp; Fail-Closed Safety Bounds.
              </h1>

              <p className="keynote-lead">
                Interactive verification companion for DentoBot&apos;s 5-DOF <span className="mono">R-P-P-R-R</span>{' '}
                arm: <span className="mono" style={{ color: '#38BDF8', fontWeight: 700 }}>&lt; 0.001 mm</span> FK parity
                across all 5 commercial tool profiles (<span className="mono">7 / 10 / 12 / 15 / 18 mm</span>),{' '}
                <span className="mono" style={{ color: '#34D399', fontWeight: 700 }}>1.000 mm</span> immutable C++ guard
                floor, and automatic refusal on <span className="mono">&gt; 1.00 mm</span> opening drift.
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 26 }}>
                <button type="button" className="btn-primary" onClick={onEnterLabs}>
                  <FlaskConical size={16} />
                  Open Lab Companion Mode
                  <ArrowRight size={15} />
                </button>
                <button type="button" className="btn-ghost" onClick={() => onSelectAct(2)}>
                  <Cuboid size={15} />
                  3D URDF v3.1 &amp; 5 Tool Profiles
                </button>
                <button type="button" className="btn-ghost" onClick={() => onSelectAct(1)}>
                  Walk Steps 0–10 Engineering Pipeline
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </div>

          {/* Physical Accuracy & Verification Bounds Strip */}
          <div className="metrics-grid">
            {ICEBERG_METRICS.map((m) => {
              const color =
                m.accent === 'cyan'
                  ? 'var(--cyan)'
                  : m.accent === 'emerald'
                    ? 'var(--emerald)'
                    : m.accent === 'amber'
                      ? 'var(--amber)'
                      : 'var(--crimson)';
              return (
                <div key={m.id} className="metric-card">
                  <div className="metric-value" style={{ color }}>
                    <AnimatedCounter
                      target={m.value}
                      decimals={m.decimals}
                      suffix={m.suffix}
                      prefix={m.prefix}
                    />
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
                    {m.label}
                  </div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                    {m.sublabel}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Verification Scope & Runtime Separation Split */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: 18,
              marginTop: 20
            }}
          >
            <div className="glass-panel" style={{ padding: 24 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--emerald)', letterSpacing: '0.08em', fontWeight: 700 }}>
                    SCOPED NUMERIC PARITY RECEIPTS
                  </div>
                  <div style={{ fontSize: 17, fontWeight: 700, marginTop: 4, color: 'var(--text-primary)' }}>
                    Verified Host &amp; SimBus Bounds
                  </div>
                </div>
                <span className="status-badge emerald">75/75 Live Stress (85 min)</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9, fontSize: 13, color: 'var(--text-secondary)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: 6 }}>
                  <span>MoveIt2 <span className="mono">/compute_fk</span> (5/5 tools: 7–18 mm)</span>
                  <strong className="mono" style={{ color: 'var(--cyan)' }}>&lt;= 7.7e-8 mm</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: 6 }}>
                  <span>C++ FCL Collision Guard Parity (1.000 mm floor)</span>
                  <strong className="mono" style={{ color: 'var(--emerald)' }}>~1e-14 mm</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: 6 }}>
                  <span>3-PID Save-Close-Reopen Determinism</span>
                  <strong className="mono" style={{ color: 'var(--emerald)' }}>1.4e-14 mm</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: 6 }}>
                  <span>3D Opened-Jaw Fiducial Pick (Template OFF)</span>
                  <strong className="mono" style={{ color: 'var(--cyan)' }}>&lt;= 0.027 mm</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>50 Hz Unified RealBus TCP Tube + Async FCL</span>
                  <strong className="mono" style={{ color: 'var(--emerald)' }}>&lt;= 0.50 mm</strong>
                </div>
              </div>
            </div>

            <div className="glass-panel" style={{ padding: 24 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--amber)', letterSpacing: '0.08em', fontWeight: 700 }}>
                    EXPLICIT ENGINEERING BOUNDARIES
                  </div>
                  <div style={{ fontSize: 17, fontWeight: 700, marginTop: 4, color: 'var(--text-primary)' }}>
                    What Is Verified vs Pending
                  </div>
                </div>
                <span className="status-badge amber">Zero Overclaims</span>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 9, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                <li>
                  <strong style={{ color: 'var(--text-primary)' }}>Synthetic Trajectories Only:</strong> All tooth geometry studies are engineering stress tests — zero clinical reachability claims until dentist-defined trajectories &amp; validation complete.
                </li>
                <li>
                  <strong style={{ color: 'var(--text-primary)' }}>Active PoC vs Prototype:</strong> Active PoC runs on <span className="mono">3D Slicer 5.10 + slicer_ros2</span>; standalone <span className="mono">DentoStudio</span> is an isolated parallel post-PoC evaluation branch.
                </li>
                <li>
                  <strong style={{ color: 'var(--text-primary)' }}>Hardware Quarantine:</strong> Software-verified on SimBus with read-only <span className="mono">OBSERVE</span>; physical bench commissioning pending (<span className="mono">STEP10B=False</span> locked in build).
                </li>
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* ACT 2 — END-TO-END CLINICAL PIPELINE (STEPS 0–10) */}
      {activeAct === 1 && (
        <section className="act-fade" aria-label="Act 2: End-to-End Clinical Pipeline">
          <div className="act-eyebrow">
            <Layers size={14} /> ACT 02 · END-TO-END CLINICAL WORKFLOW (STEPS 0 → 10)
          </div>
          <h2 className="keynote-h2">Eleven Hard-Gated Engineering Stages. Zero Silent Fallbacks.</h2>
          <p className="keynote-lead">
            Active PoC runs on <span className="mono">3D Slicer 5.10 + slicer_ros2</span> with Template DEFAULT OFF
            (<span className="mono">4A → 5C → 6</span>), hard <span className="mono">40.0 mm</span> opening cap, and
            automatic refusal on <span className="mono">&gt; 1.00 mm</span> opening drift. Click any stage below to inspect.
          </p>

          {/* Clickable 11-Stage Horizontal Rail */}
          <div className="pipeline-rail" role="tablist" aria-label="Clinical pipeline steps">
            {CLINICAL_WORKFLOW_STEPS.map((st, idx) => (
              <button
                key={st.step}
                type="button"
                role="tab"
                aria-selected={idx === selectedStepIdx}
                className={`pipeline-node ${idx === selectedStepIdx ? 'active' : ''}`}
                onClick={() => setSelectedStepIdx(idx)}
              >
                <span
                  className="mono"
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: idx === selectedStepIdx ? 'var(--cyan)' : 'var(--text-muted)'
                  }}
                >
                  STEP {st.step}
                </span>
                <span style={{ fontSize: 11.5, fontWeight: 600, lineHeight: 1.25 }}>{st.shortTitle}</span>
              </button>
            ))}
          </div>

          {/* Active Step Detail Card */}
          <div className="glass-panel" style={{ padding: '28px 30px' }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 14,
                paddingBottom: 18,
                borderBottom: '1px solid var(--border-subtle)'
              }}
            >
              <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  <span className="status-badge cyan">{selectedStep.highlightBadge}</span>
                  <span className="status-badge emerald">DentoStudio Rail: {selectedStep.clinicianStage}</span>
                </div>
                <h3 style={{ margin: 0, fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
                  {selectedStep.fullTitle}
                </h3>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={selectedStepIdx === 0}
                  onClick={() => setSelectedStepIdx((i) => Math.max(0, i - 1))}
                  style={{ opacity: selectedStepIdx === 0 ? 0.4 : 1 }}
                >
                  <ArrowLeft size={14} /> Prev Step
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={selectedStepIdx === CLINICAL_WORKFLOW_STEPS.length - 1}
                  onClick={() => setSelectedStepIdx((i) => Math.min(CLINICAL_WORKFLOW_STEPS.length - 1, i + 1))}
                  style={{ opacity: selectedStepIdx === CLINICAL_WORKFLOW_STEPS.length - 1 ? 0.4 : 1 }}
                >
                  Next Step <ArrowRight size={14} />
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))',
                gap: 18,
                marginTop: 22
              }}
            >
              {/* Clinical Inputs */}
              <div className="glass-panel-sm" style={{ padding: 18 }}>
                <div className="mono" style={{ fontSize: 10.5, color: 'var(--cyan)', letterSpacing: '0.08em', marginBottom: 8, fontWeight: 700 }}>
                  CLINICAL &amp; DATA INPUTS
                </div>
                <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: 'var(--text-primary)' }}>
                  {selectedStep.inputs}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 14 }}>
                  {selectedStep.modules.map((mod) => (
                    <span
                      key={mod}
                      className="mono"
                      style={{
                        fontSize: 10.5,
                        padding: '4px 8px',
                        borderRadius: 7,
                        background: 'var(--cyan-soft)',
                        border: '1px solid var(--border-glow)',
                        color: 'var(--cyan)',
                        fontWeight: 600
                      }}
                    >
                      {mod}
                    </span>
                  ))}
                </div>
              </div>

              {/* Mathematical & Algorithmic Gates */}
              <div className="glass-panel-sm" style={{ padding: 18 }}>
                <div className="mono" style={{ fontSize: 10.5, color: 'var(--emerald)', letterSpacing: '0.08em', marginBottom: 10, fontWeight: 700 }}>
                  MATHEMATICAL &amp; VERIFICATION GATES
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 10, color: 'var(--text-primary)', fontSize: 13.5, lineHeight: 1.55 }}>
                  {selectedStep.mathGates.map((gate) => (
                    <li key={gate}>{gate}</li>
                  ))}
                </ul>
              </div>

              {/* Fail-Closed Safety Guard */}
              <div
                className="glass-panel-sm"
                style={{
                  padding: 18,
                  background: 'var(--crimson-soft)',
                  borderColor: 'var(--crimson)'
                }}
              >
                <div
                  className="mono"
                  style={{
                    fontSize: 10.5,
                    color: 'var(--crimson)',
                    letterSpacing: '0.08em',
                    marginBottom: 8,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontWeight: 700
                  }}
                >
                  <ShieldAlert size={13} /> FAIL-CLOSED FAILURE GUARD
                </div>
                <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: 'var(--text-primary)' }}>
                  {selectedStep.failureGuard}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ACT 3 — LIVE 3D GLASS-BOX THEATRE */}
      {activeAct === 2 && (
        <section className="act-fade" aria-label="Act 3: Live 3D Glass-Box Theatre">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, marginBottom: 18 }}>
            <div>
              <div className="act-eyebrow">
                <Cuboid size={14} /> ACT 03 · 3D URDF v3.1 KINEMATICS &amp; 5 COMMERCIAL TOOL PROFILES
              </div>
              <h2 className="keynote-h2" style={{ marginBottom: 6 }}>
                Live 5-DOF URDF Kinematics &amp; Fail-Closed Guard Geometry.
              </h2>
              <p className="keynote-lead" style={{ fontSize: 15 }}>
                Driven directly by DentoBot’s URDF v3.1 serial chain (<span className="mono">R-P-P-R-R</span>). Switch
                across all 5 commercial tool profiles (<span className="mono">7 / 10 / 12 / 15 / 18 mm</span>,{' '}
                <span className="mono">&lt; 0.001 mm</span> MoveIt2 FK parity), jog J1–J5, or inspect synthetic
                geometry studies (not clinical reachability).
              </p>
            </div>
          </div>

          {/* Guided Story Beat Cards */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 10,
              marginBottom: 16
            }}
          >
            {SCENARIO_PRESETS.map((beat, idx) => {
              const isSelected = beat.id === scenePresetId;
              const accent =
                beat.verdict === 'REFUSE'
                  ? 'var(--crimson)'
                  : beat.verdict === 'PASS' || beat.verdict === 'UNLOCK'
                    ? 'var(--emerald)'
                    : 'var(--cyan)';
              const softBg =
                beat.verdict === 'REFUSE'
                  ? 'var(--crimson-soft)'
                  : beat.verdict === 'PASS' || beat.verdict === 'UNLOCK'
                    ? 'var(--emerald-soft)'
                    : 'var(--cyan-soft)';
              return (
                <button
                  key={beat.id}
                  type="button"
                  onClick={() => {
                    onSceneOverrideChange?.(null);
                    setManualBeatSignal((n) => n + 1);
                    onScenePresetChange(beat.id);
                  }}
                  style={{
                    textAlign: 'left',
                    padding: '12px 14px',
                    borderRadius: 14,
                    cursor: 'pointer',
                    background: isSelected ? softBg : 'var(--bg-card)',
                    border: `1px solid ${isSelected ? accent : 'var(--border-subtle)'}`,
                    transition: 'all 0.18s ease',
                    color: 'var(--text-primary)'
                  }}
                >
                  <div className="mono" style={{ fontSize: 10, color: accent, fontWeight: 700, marginBottom: 4 }}>
                    BEAT 0{idx + 1} · {beat.verdict}
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 3, color: 'var(--text-primary)' }}>
                    {beat.shortLabel}
                  </div>
                  <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                    {beat.calloutMetric}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Cinema-Scale 3D Surgical Stage (Lazy-Loaded WebGL Chunk) */}
          <Suspense fallback={<Stage3DSkeleton />}>
            <RobotScene3D
              activePresetId={scenePresetId}
              onPresetChange={onScenePresetChange}
              manualSelectSignal={manualBeatSignal + externalJumpSignal}
              externalOverride={externalSceneOverride}
              height={585}
            />
          </Suspense>

          {/* Side-by-Side 40.0 mm vs 45.0 mm (W7.44) vs v3.2 Frustum Hardware Co-Design Comparator */}
          <OpeningImpactComparator
            activePresetId={scenePresetId}
            onInspectPreset={(presetId, options) => {
              onSceneOverrideChange?.(options ?? null);
              setManualBeatSignal((n) => n + 1);
              onScenePresetChange(presetId);
              window.scrollTo({ top: 120, behavior: 'smooth' });
            }}
            compact
          />
        </section>
      )}

      {/* ACT 4 — THE SAFETY & ARCHITECTURE BLUEPRINT */}
      {activeAct === 3 && (
        <section className="act-fade" aria-label="Act 4: Safety and Architecture Blueprint">
          <div className="act-eyebrow">
            <Server size={14} /> ACT 04 · FAIL-CLOSED MULTI-PROCESS ARCHITECTURE
          </div>
          <h2 className="keynote-h2">Docker-Free. Zero-ROS UI. Independent C++ Guard.</h2>
          <p className="keynote-lead">
            DentoBot decoupled clinical UI, GPU AI inference, real-time C++ MoveIt guarding, and physical servos behind
            strict process and protocol firewalls. Click any subsystem node to inspect real latency and fail-closed contracts.
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1.35fr) minmax(300px, 1fr)',
              gap: 20,
              marginTop: 24,
              alignItems: 'start'
            }}
          >
            {/* Interactive Topology Diagram */}
            <div className="glass-panel" style={{ padding: 24 }}>
              <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)', marginBottom: 16, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <span>INTERACTIVE SYSTEM TOPOLOGY (CLICK ANY NODE)</span>
                <span style={{ color: 'var(--emerald)', fontWeight: 700 }}>● LOOPBACK-ONLY · ZERO SYNTHESIS</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {/* Row 1: Frontend + AI */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  {ARCHITECTURE_NODES.filter((n) => n.id === 'dentostudio' || n.id === 'ai').map((node) => {
                    const active = node.id === selectedArchId;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => setSelectedArchId(node.id)}
                        style={{
                          textAlign: 'left',
                          padding: 16,
                          borderRadius: 16,
                          cursor: 'pointer',
                          background: active ? 'var(--cyan-soft)' : 'var(--bg-surface-muted)',
                          border: `1px solid ${active ? 'var(--cyan)' : 'var(--border-subtle)'}`,
                          color: 'var(--text-primary)',
                          transition: 'all 0.18s ease'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <Cpu size={15} style={{ color: 'var(--cyan)' }} />
                          <span className="status-badge cyan" style={{ fontSize: 9.5, padding: '2px 7px' }}>
                            {node.badge}
                          </span>
                        </div>
                        <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>{node.title}</div>
                        <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>
                          {node.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Flow Connector */}
                <div className="mono" style={{ textAlign: 'center', fontSize: 11, color: 'var(--cyan)', padding: '2px 0', fontWeight: 600 }}>
                  ▼ Loopback TCP 127.0.0.1:47811 (0.5 s Heartbeat / 2.0 s Fail-Closed Drop) ▼
                </div>

                {/* Row 2: Relay & Native Supervisor */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  {ARCHITECTURE_NODES.filter((n) => n.id === 'relay' || n.id === 'supervisor').map((node) => {
                    const active = node.id === selectedArchId;
                    const color = node.accent === 'amber' ? 'var(--amber)' : 'var(--cyan)';
                    const soft = node.accent === 'amber' ? 'var(--amber-soft)' : 'var(--cyan-soft)';
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => setSelectedArchId(node.id)}
                        style={{
                          textAlign: 'left',
                          padding: 16,
                          borderRadius: 16,
                          cursor: 'pointer',
                          background: active ? soft : 'var(--bg-surface-muted)',
                          border: `1px solid ${active ? color : 'var(--border-subtle)'}`,
                          color: 'var(--text-primary)',
                          transition: 'all 0.18s ease'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <Radio size={15} style={{ color }} />
                          <span className={`status-badge ${node.accent}`} style={{ fontSize: 9.5, padding: '2px 7px' }}>
                            {node.badge}
                          </span>
                        </div>
                        <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>{node.title}</div>
                        <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>
                          {node.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Flow Connector */}
                <div className="mono" style={{ textAlign: 'center', fontSize: 11, color: 'var(--emerald)', padding: '2px 0', fontWeight: 600 }}>
                  ▼ 9 Typed ROS 2 Jazzy Topics · Independent MoveIt PlanningScene ▼
                </div>

                {/* Row 3: C++ Collision Guard (Full Width Spotlight) */}
                {(() => {
                  const guard = ARCHITECTURE_NODES.find((n) => n.id === 'guard')!;
                  const active = selectedArchId === 'guard';
                  return (
                    <button
                      type="button"
                      onClick={() => setSelectedArchId('guard')}
                      style={{
                        textAlign: 'left',
                        padding: 18,
                        borderRadius: 16,
                        cursor: 'pointer',
                        background: active ? 'var(--emerald-soft)' : 'var(--bg-surface-muted)',
                        border: `1px solid ${active ? 'var(--emerald)' : 'var(--border-subtle)'}`,
                        color: 'var(--text-primary)',
                        transition: 'all 0.18s ease'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <ShieldCheck size={17} style={{ color: 'var(--emerald)' }} />
                          <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--text-primary)' }}>{guard.title}</span>
                        </div>
                        <span className="status-badge emerald">{guard.badge}</span>
                      </div>
                      <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        Certified-Far AABB (≥ 10 mm) + Swept-Segment Bisection (1.0 mm tool / 2.0 mm housing) · Immutable 1.000 mm Floor
                      </div>
                    </button>
                  );
                })()}

                {/* Quarantine Firewall Divider */}
                <div
                  className="mono"
                  style={{
                    textAlign: 'center',
                    fontSize: 10.5,
                    color: 'var(--crimson)',
                    fontWeight: 700,
                    padding: '6px 10px',
                    borderRadius: 10,
                    border: '1px dashed var(--crimson)',
                    background: 'var(--crimson-soft)'
                  }}
                >
                  ═══ QUARANTINE FIREWALL · allow_trajectory_execution: False · ZERO LIVE TORQUE ═══
                </div>

                {/* Row 4: Quarantined Hardware Bus */}
                {(() => {
                  const hw = ARCHITECTURE_NODES.find((n) => n.id === 'hardware')!;
                  const active = selectedArchId === 'hardware';
                  return (
                    <button
                      type="button"
                      onClick={() => setSelectedArchId('hardware')}
                      style={{
                        textAlign: 'left',
                        padding: 16,
                        borderRadius: 16,
                        cursor: 'pointer',
                        background: active ? 'var(--crimson-soft)' : 'var(--bg-surface-muted)',
                        border: `1px solid ${active ? 'var(--crimson)' : 'var(--border-subtle)'}`,
                        color: 'var(--text-primary)',
                        transition: 'all 0.18s ease'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Zap size={15} style={{ color: 'var(--crimson)' }} />
                          <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>{hw.title}</span>
                        </div>
                        <span className="status-badge crimson">{hw.badge}</span>
                      </div>
                      <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                        {hw.subtitle}
                      </div>
                    </button>
                  );
                })()}
              </div>
            </div>

            {/* Right-Hand Node Deep-Dive Inspector */}
            <div className="glass-panel" style={{ padding: 24 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span className={`status-badge ${selectedArch.accent}`}>{selectedArch.badge}</span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                  {selectedArch.latency}
                </span>
              </div>

              <h3 style={{ margin: '0 0 4px', fontSize: 22, fontWeight: 700, color: 'var(--text-primary)' }}>
                {selectedArch.title}
              </h3>
              <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 18 }}>
                {selectedArch.subtitle}
              </div>

              <div
                style={{
                  padding: 14,
                  borderRadius: 14,
                  background: 'var(--crimson-soft)',
                  border: '1px solid var(--crimson)',
                  marginBottom: 14
                }}
              >
                <div className="mono" style={{ fontSize: 10.5, color: 'var(--crimson)', fontWeight: 700, marginBottom: 5 }}>
                  FAIL-CLOSED CONTRACT
                </div>
                <div style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--text-primary)' }}>
                  {selectedArch.failClosedContract}
                </div>
              </div>

              <div
                style={{
                  padding: 14,
                  borderRadius: 14,
                  background: 'var(--emerald-soft)',
                  border: '1px solid var(--emerald)',
                  marginBottom: 16
                }}
              >
                <div className="mono" style={{ fontSize: 10.5, color: 'var(--emerald)', fontWeight: 700, marginBottom: 5 }}>
                  VERIFIED EVIDENCE &amp; BENCHMARK
                </div>
                <div style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--text-primary)' }}>
                  {selectedArch.verifiedEvidence}
                </div>
              </div>

              <div className="mono" style={{ fontSize: 10.5, color: 'var(--cyan)', fontWeight: 700, marginBottom: 8 }}>
                ARCHITECTURAL SPECIFICATIONS
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 7, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {selectedArch.keySpecs.map((spec) => (
                  <li key={spec}>{spec}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* ACT 5 — PROOF ACROSS 6 STUDY TEETH & COMMISSIONING (C0–C11) */}
      {activeAct === 4 && (
        <section className="act-fade" aria-label="Act 5: 6-Tooth Parity and C0-C11 Commissioning">
          <div className="act-eyebrow">
            <CheckCircle2 size={14} /> ACT 05 · SCOPED VERIFICATION PARITY &amp; C0–C11 LADDER
          </div>
          <h2 className="keynote-h2">Scoped Numeric Parity &amp; SimBus-Verified Readiness Gates.</h2>
          <p className="keynote-lead">
            Scoped receipts: MoveIt2 <span className="mono">/compute_fk &lt;= 7.7e-8 mm</span> (5/5 tool profiles),
            C++ FCL <span className="mono">~1e-14 mm</span>, and 3-PID save-close-reopen{' '}
            <span className="mono">1.4e-14 mm</span>. All tooth rows below are{' '}
            <strong>synthetic engineering geometry studies</strong> (dentist trajectories &amp; clinical validation pending).
          </p>

          {/* Synthetic Aperture & Housing Sensitivity Comparator */}
          <OpeningImpactComparator
            activePresetId={scenePresetId}
            onInspectPreset={jumpToTooth3D}
          />

          {/* Synthetic Engineering Geometry Study Table */}
          <div className="glass-panel" style={{ padding: 22, marginTop: 22 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <div>
                <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>
                  Synthetic Engineering Geometry Benchmarks (Not Clinical Reachability)
                </div>
                <div className="mono" style={{ fontSize: 11, color: 'var(--amber)', marginTop: 2 }}>
                  Synthetic test trajectories only · Hard Clinical Opening Cap = 40.0 mm · Dentist trajectories pending
                </div>
              </div>

              <div className="mode-switcher">
                <button
                  type="button"
                  className={`mode-btn ${parityMode === 'locked40' ? 'active' : ''}`}
                  onClick={() => setParityMode('locked40')}
                >
                  Hard Cap 40.0 mm (Synthetic)
                </button>
                <button
                  type="button"
                  className={`mode-btn ${parityMode === 'study45' ? 'active' : ''}`}
                  onClick={() => setParityMode('study45')}
                >
                  Non-Clinical Sensitivity (&gt; 40 mm)
                </button>
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                    <th style={{ padding: '10px 12px' }}>Tooth (Synthetic)</th>
                    <th style={{ padding: '10px 12px' }}>Tool / Lever</th>
                    <th style={{ padding: '10px 12px' }}>Study Status</th>
                    <th style={{ padding: '10px 12px' }}>
                      {parityMode === 'locked40' ? '40.0 mm Hard Cap Mechanism' : 'Non-Clinical Sensitivity Note (> 40 mm)'}
                    </th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>3D Inspect</th>
                  </tr>
                </thead>
                <tbody>
                  {STUDY_TEETH_DATA.map((tooth) => {
                    const isPass = parityMode === 'study45' && tooth.w744Pass;
                    const targetPreset =
                      parityMode === 'locked40' ? tooth.presetId40 : tooth.presetId45;
                    const targetOptions: InspectPresetOptions =
                      parityMode === 'locked40'
                        ? {
                            hardwareProfile: 'v31_frozen',
                            jawOpeningMm: 40,
                            burrLengthMm: tooth.fdi === '14' ? 10 : 7
                          }
                        : {
                            hardwareProfile: 'v31_frozen',
                            jawOpeningMm: tooth.fdi === '11' ? 40 : 45,
                            burrLengthMm:
                              tooth.fdi === '11' ? 12 : tooth.fdi === '14' ? 10 : 7
                          };
                    return (
                      <tr
                        key={tooth.fdi}
                        style={{
                          borderBottom: '1px solid var(--border-subtle)',
                          transition: 'background 0.15s ease'
                        }}
                      >
                        <td style={{ padding: '12px' }}>
                          <div className="mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                            FDI {tooth.fdi}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tooth.label}</div>
                        </td>
                        <td className="mono" style={{ padding: '12px', fontSize: 12, color: 'var(--text-secondary)' }}>
                          {tooth.burrLengthMm.toFixed(1)} mm · {tooth.leverArmMm.toFixed(1)} mm
                        </td>
                        <td style={{ padding: '12px' }}>
                          {isPass ? (
                            <span className="status-badge emerald">
                              <CheckCircle2 size={12} /> PASS / UNLOCKED
                            </span>
                          ) : (
                            <span className="status-badge crimson">
                              <XCircle size={12} /> FAIL-CLOSED
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '12px', color: 'var(--text-primary)', lineHeight: 1.5, maxWidth: 480 }}>
                          {parityMode === 'locked40' ? tooth.mechanism40 : tooth.w744Study45}
                        </td>
                        <td style={{ padding: '12px', textAlign: 'right' }}>
                          <button
                            type="button"
                            className="btn-ghost"
                            style={{ padding: '6px 11px', fontSize: 11.5 }}
                            onClick={() => jumpToTooth3D(targetPreset, targetOptions)}
                          >
                            View 3D <ChevronRight size={13} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 12-Stage C0–C11 Commissioning Ladder */}
          <div className="glass-panel" style={{ padding: 22, marginTop: 18 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>
                  C0–C11 Hardware Commissioning Ladder
                </div>
                <div className="mono" style={{ fontSize: 11, color: 'var(--amber)', marginTop: 2 }}>
                  Software-verified on SimBus · Physical bench commissioning pending · STEP10B=False build lock
                </div>
              </div>
              <span className="status-badge amber">
                Power-Cycle Expiry: C6 / C9 / C10 / C11
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(92px, 1fr))',
                gap: 8,
                marginBottom: 16
              }}
            >
              {COMMISSIONING_STAGES.map((st, idx) => {
                const active = idx === selectedCommIdx;
                return (
                  <button
                    key={st.code}
                    type="button"
                    onClick={() => setSelectedCommIdx(idx)}
                    style={{
                      padding: '10px 8px',
                      borderRadius: 12,
                      cursor: 'pointer',
                      textAlign: 'center',
                      background: active ? 'var(--cyan-soft)' : 'var(--bg-surface-muted)',
                      border: `1px solid ${
                        active
                          ? 'var(--cyan)'
                          : st.powerCycleExpires
                            ? 'var(--amber)'
                            : 'var(--border-subtle)'
                      }`,
                      color: 'var(--text-primary)'
                    }}
                  >
                    <div className="mono" style={{ fontSize: 13, fontWeight: 700, color: active ? 'var(--cyan)' : 'var(--text-primary)' }}>
                      {st.code}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {st.name}
                    </div>
                  </button>
                );
              })}
            </div>

            <div
              className="glass-panel-sm"
              style={{
                padding: '16px 18px',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 14
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 5 }}>
                  <span className="mono" style={{ fontSize: 15, fontWeight: 700, color: 'var(--cyan)' }}>
                    {selectedComm.code} · {selectedComm.name}
                  </span>
                  {selectedComm.powerCycleExpires && (
                    <span className="status-badge amber" style={{ fontSize: 10, padding: '2px 8px' }}>
                      Expires on Power Cycle
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--text-primary)' }}>{selectedComm.gateSummary}</div>
              </div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                hardware_control/commissioning/
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ACT 6 — CLOSING TAKEAWAY, PRESENTER MODE & JUMP TO EXPLORABLE LAB */}
      {activeAct === 5 && (
        <section className="act-fade" aria-label="Act 6: Presenter Mode and Explorable Algorithm Lab">
          <div
            className="hero-banner"
            style={{ minHeight: 440, justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}
          >
            <img
              src="/images/dentobot-math-bg.jpg"
              alt="DentoBot mathematical geometry backdrop"
              className="hero-bg-img"
              style={{ opacity: 0.28 }}
            />
            <div className="hero-scrim" style={{ background: 'radial-gradient(circle at center, rgba(5,8,16,0.62) 0%, rgba(5,8,16,0.95) 100%)' }} />

            <div style={{ position: 'relative', zIndex: 2, maxWidth: 820 }}>
              <div className="act-eyebrow" style={{ justifyContent: 'center', color: '#38BDF8' }}>
                <Sparkles size={14} /> ACT 06 · CLOSING THESIS &amp; INTERACTIVE VERIFICATION
              </div>

              <h2 className="keynote-h1" style={{ fontSize: 'clamp(30px, 4.2vw, 52px)' }}>
                “Verify Every Kinematic, Registration &amp; Guard Bound Live.”
              </h2>

              <p className="keynote-lead" style={{ margin: '0 auto 28px', textAlign: 'center' }}>
                Switch into Lab Companion Mode to inspect 5-DOF URDF v3.1 kinematics across all 5 tool profiles
                (7–18 mm), test &gt; 1.00 mm opening-drift auto-refusal, step through C-02a swept bisection, and drag
                Monte Carlo stiffness &amp; backlash sliders live.
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 14 }}>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ padding: '14px 28px', fontSize: 15 }}
                  onClick={onEnterLabs}
                >
                  <FlaskConical size={18} />
                  Enter Explorable Algorithm Lab
                  <ArrowRight size={17} />
                </button>
                <button type="button" className="btn-ghost" onClick={() => onSelectAct(2)}>
                  <Cuboid size={16} />
                  Return to 3D Glass-Box Theatre
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ borderColor: 'var(--emerald)' }}
                  onClick={onOpenDefenseDeck}
                >
                  <GraduationCap size={16} style={{ color: 'var(--emerald)' }} />
                  Faculty Defense Q&amp;A (10 Cards)
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ borderColor: 'var(--border-glow)' }}
                  onClick={onOpenHandout}
                >
                  <FileText size={16} style={{ color: 'var(--cyan)' }} />
                  Export Executive Handout (PDF)
                </button>
              </div>
            </div>
          </div>

          {/* Presenter Controls & Keyboard Cheat Sheet */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: 16,
              marginTop: 20
            }}
          >
            <div className="glass-panel" style={{ padding: 22 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, color: 'var(--cyan)' }}>
                <Keyboard size={16} />
                <span className="mono" style={{ fontSize: 11.5, fontWeight: 700 }}>KEYNOTE CONTROLS</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, color: 'var(--text-secondary)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Previous / Next Act</span>
                  <span className="mono" style={{ color: 'var(--cyan)', fontWeight: 700 }}>← / →</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Jump Directly to Act 1–6</span>
                  <span className="mono" style={{ color: 'var(--cyan)', fontWeight: 700 }}>1 – 6</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Presenter Speaker Notes</span>
                  <span className="mono" style={{ color: 'var(--cyan)', fontWeight: 700 }}>P</span>
                </div>
              </div>
            </div>

            <div className="glass-panel" style={{ padding: 22 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, color: 'var(--emerald)' }}>
                <FlaskConical size={16} />
                <span className="mono" style={{ fontSize: 11.5, fontWeight: 700 }}>INSIDE THE EXPLORABLE LAB</span>
              </div>
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                Verify DentoBot’s real math interactively: URDF 5-DOF forward kinematics, Proper Rigid Kabsch SVD +
                10× Dual-Jaw Molar Root TRE, Certified-Far AABB + swept-segment bisection, and the W8.6 OAT Tornado +
                2,000-sample Monte Carlo error budget.
              </p>
            </div>

            <div className="glass-panel" style={{ padding: 22 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, color: 'var(--amber)' }}>
                <ShieldCheck size={16} />
                <span className="mono" style={{ fontSize: 11.5, fontWeight: 700 }}>AUDIT PROVENANCE</span>
              </div>
              <p className="mono" style={{ margin: 0, fontSize: 11.5, lineHeight: 1.65, color: 'var(--text-secondary)' }}>
                Checkout: lab-v0.3.3-testing3 (6ccfe070)
                <br />
                Golden Baseline: lab-v0.3.2 (7dcb1ee5)
                <br />
                Profiles: v3.1 Frozen · Housing −3 mm · v3.2 Frustum
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Bottom Act Stepper Footer */}
      <footer className="act-footer-nav">
        <button
          type="button"
          className="btn-ghost"
          disabled={activeAct === 0}
          onClick={() => onSelectAct(Math.max(0, activeAct - 1))}
          style={{ opacity: activeAct === 0 ? 0.35 : 1 }}
        >
          <ArrowLeft size={15} />
          {activeAct > 0 ? KEYNOTE_ACTS[activeAct - 1].shortLabel : 'Start'}
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {KEYNOTE_ACTS.map((a) => (
            <button
              key={a.id}
              type="button"
              aria-label={`Jump to ${a.title}`}
              onClick={() => onSelectAct(a.index)}
              style={{
                width: a.index === activeAct ? 28 : 8,
                height: 8,
                borderRadius: 999,
                border: 'none',
                cursor: 'pointer',
                background: a.index === activeAct ? 'var(--cyan)' : 'var(--border-subtle)',
                transition: 'all 0.22s ease'
              }}
            />
          ))}
        </div>

        {activeAct < KEYNOTE_ACTS.length - 1 ? (
          <button
            type="button"
            className="btn-primary"
            style={{ padding: '9px 18px' }}
            onClick={() => onSelectAct(Math.min(KEYNOTE_ACTS.length - 1, activeAct + 1))}
          >
            {KEYNOTE_ACTS[activeAct + 1].shortLabel}
            <ArrowRight size={15} />
          </button>
        ) : (
          <button type="button" className="btn-primary" style={{ padding: '9px 18px' }} onClick={onEnterLabs}>
            <FlaskConical size={15} />
            Open Algorithm Lab
          </button>
        )}
      </footer>

      {/* Presenter Speaker Notes Drawer (Toggle via P key or Navbar) */}
      {presenterNotesOpen && (
        <aside className="presenter-drawer" aria-label="Presenter Speaker Notes">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <BookOpenText size={16} style={{ color: 'var(--cyan)' }} />
              <span className="mono" style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--cyan)' }}>
                PRESENTER NOTES · PROF. NIRAV DECK
              </span>
            </div>
            <button
              type="button"
              className="btn-ghost"
              style={{ padding: 6 }}
              onClick={onClosePresenterNotes}
              aria-label="Close speaker notes"
            >
              <X size={14} />
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>{currentActMeta.title}</span>
            <span className="status-badge cyan">{currentActMeta.durationHint}</span>
          </div>

          <div
            style={{
              padding: 12,
              borderRadius: 12,
              background: 'var(--cyan-soft)',
              border: '1px solid var(--border-glow)',
              fontSize: 12.5,
              lineHeight: 1.55,
              color: 'var(--text-primary)',
              marginBottom: 14
            }}
          >
            <strong style={{ color: 'var(--cyan)' }}>Stage Cue: </strong>
            {currentActMeta.speakerHook}
          </div>

          <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', marginBottom: 6, fontWeight: 700 }}>
            KEY TALKING POINTS
          </div>
          <ul style={{ margin: '0 0 16px', paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5, lineHeight: 1.55, color: 'var(--text-primary)' }}>
            {currentActMeta.talkingPoints.map((pt) => (
              <li key={pt}>{pt}</li>
            ))}
          </ul>

          <div
            style={{
              padding: 13,
              borderRadius: 12,
              background: 'var(--emerald-soft)',
              border: '1px solid var(--emerald)'
            }}
          >
            <div className="mono" style={{ fontSize: 10.5, color: 'var(--emerald)', fontWeight: 700, marginBottom: 5 }}>
              LIKELY Q&amp;A (PROF. NIRAV / PEERS)
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
              Q: {currentActMeta.profNiravQA.q}
            </div>
            <div style={{ fontSize: 12.5, lineHeight: 1.55, color: 'var(--text-secondary)' }}>
              A: {currentActMeta.profNiravQA.a}
            </div>
          </div>
        </aside>
      )}
    </main>
  );
};

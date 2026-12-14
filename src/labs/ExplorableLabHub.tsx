import { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  Circle,
  Compass,
  Crosshair,
  GitBranch,
  ShieldAlert,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { KinematicsFramesLab } from './KinematicsFramesLab';
import { KabschRegistrationLab } from './KabschRegistrationLab';
import { CollisionGuardLab } from './CollisionGuardLab';
import { TrajectoryErrorLab } from './TrajectoryErrorLab';
import { SafetyInterlockLab } from './SafetyInterlockLab';

export type LabId = 'kinematics' | 'kabsch' | 'collision' | 'trajectory' | 'safety';

interface LabMeta {
  id: LabId;
  num: string;
  shortTitle: string;
  fullTitle: string;
  subtitle: string;
  masteryPrompt: string;
  icon: LucideIcon;
}

const LABS: readonly LabMeta[] = [
  {
    id: 'kinematics',
    num: '01',
    shortTitle: 'Frames & 5-DOF FK',
    fullTitle: 'Coordinate Spaces & 5-DOF R-P-P-R-R Forward Kinematics',
    subtitle: '9-transform URDF v3.1 chain · Rodrigues TMJ jaw opening · SE(3) & Audit H-04 gates',
    masteryPrompt: 'Mastered CBCT RAS → base_link → TCP chain, TMJ 40/45mm caps & Audit H-04',
    icon: Compass,
  },
  {
    id: 'kabsch',
    num: '02',
    shortTitle: 'Kabsch & 10× Molar',
    fullTitle: 'Step 8A Dual-Jaw (U#/L#) Kabsch SVD & 10× Molar-Root Misalignment',
    subtitle: 'Jacobi 3×3 SVD · Audit H-05 +0.50 mm contact bias · Wrong-Jaw TMJ drift · 95% TRE ellipsoid',
    masteryPrompt: 'Mastered Dual-Jaw Kabsch SVD, 95% TRE molar root overlay & +0.50mm H-05 bias',
    icon: Crosshair,
  },
  {
    id: 'collision',
    num: '03',
    shortTitle: 'C-02a Swept Guard',
    fullTitle: 'C-02a Swept-Segment Bisection & Continuous Clearance Certificate',
    subtitle: 'd(a) + d(b) − T > 2·1.000 mm · Recursive bisection tree · Real FDI 31 0.088 mm refusal',
    masteryPrompt: 'Mastered triangle-inequality certificate & recursive anti-tunneling bisection',
    icon: GitBranch,
  },
  {
    id: 'trajectory',
    num: '04',
    shortTitle: 'W8.6 Tornado & MC',
    fullTitle: 'Fritsch–Carlson 50 Hz Spline, W8.6 OAT Tornado & 2,000-Sample Monte Carlo',
    subtitle: 'Zero-overshoot Hermite · Euler–Bernoulli EI flexion · 32-corner backlash · Seed 20261203 MC & IEEE SVG export',
    masteryPrompt: 'Mastered Fritsch–Carlson monotonicity, W8.6 Tornado & 2,000-sample Monte Carlo',
    icon: Activity,
  },
  {
    id: 'safety',
    num: '05',
    shortTitle: 'Safety Interlocks',
    fullTitle: 'Fail-Closed Diagnostics, 5-Gate Spindle Interlock & Guard Latch',
    subtitle: '50 Hz RuntimeMonitor · 0.25 s Watchdog · :47811 Relay · DEGRADED_GUARD_DOWN',
    masteryPrompt: 'Mastered 5-gate spindle interlock, deadman pedal & permanent guard latch',
    icon: ShieldAlert,
  },
] as const;

const STORAGE_KEY = 'dentobot_glassbox_mastery_v1';

const LAB_STYLES = `
.dlab-root {
  color: var(--text-primary);
  font-family: var(--font-sans);
}
.dlab-header {
  position: relative;
  overflow: hidden;
  border-radius: 18px;
  border: 1px solid var(--border-glow);
  background: #070C18;
  padding: 22px 24px;
  margin-bottom: 16px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
}
.dlab-header-bg {
  position: absolute;
  inset: 0;
  background-image: url('/images/dentobot-math-bg.jpg');
  background-size: cover;
  background-position: center;
  opacity: 0.22;
  filter: saturate(1.15) contrast(1.08);
  pointer-events: none;
}
.dlab-header-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(105deg, rgba(5, 8, 16, 0.94) 18%, rgba(11, 17, 32, 0.78) 65%, rgba(5, 8, 16, 0.92) 100%);
  pointer-events: none;
}
.dlab-header-inner {
  position: relative;
  z-index: 1;
}
.dlab-tabs {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 16px;
}
@media (max-width: 1040px) {
  .dlab-tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.dlab-tab {
  display: flex;
  flex-direction: column;
  gap: 4px;
  text-align: left;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-card);
  backdrop-filter: blur(12px);
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 160ms ease;
}
.dlab-tab:hover {
  border-color: var(--border-glow);
  background: var(--bg-card-strong);
  transform: translateY(-1px);
}
.dlab-tab-active {
  border-color: var(--cyan);
  background: var(--cyan-soft);
  box-shadow: 0 0 0 1px var(--border-glow), 0 10px 28px rgba(0, 0, 0, 0.12);
  color: var(--text-primary);
}
.dlab-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.dlab-grid-main {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(320px, 1fr);
  gap: 14px;
  align-items: start;
}
@media (max-width: 1040px) {
  .dlab-grid-main {
    grid-template-columns: 1fr;
  }
}
.dlab-dual-canvas {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
@media (max-width: 760px) {
  .dlab-dual-canvas {
    grid-template-columns: 1fr;
  }
}
.dlab-card {
  background: var(--bg-card);
  backdrop-filter: blur(14px);
  border: 1px solid var(--border-subtle);
  border-radius: 14px;
  padding: 16px;
  color: var(--text-primary);
}
.dlab-canvas-shell {
  background: #060B16;
  border: 1px solid rgba(56, 189, 248, 0.22);
  border-radius: 14px;
  overflow: hidden;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.02);
}
.dlab-canvas {
  width: 100%;
  display: block;
}
.dlab-row-between {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.dlab-h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--text-primary);
}
.dlab-kicker {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-muted);
}
.dlab-muted {
  color: var(--text-secondary);
  margin: 0;
}
.dlab-mono {
  font-family: var(--font-mono);
}
.dlab-code {
  font-family: var(--font-mono);
  font-size: 11px;
  background: var(--cyan-soft);
  color: var(--cyan);
  padding: 1px 5px;
  border-radius: 4px;
}
.dlab-pill {
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-muted);
  color: var(--text-secondary);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all 140ms ease;
}
.dlab-pill:hover {
  border-color: var(--border-glow);
  color: var(--text-primary);
}
.dlab-pill-active {
  border-color: var(--cyan);
  background: var(--cyan-soft);
  color: var(--cyan);
}
.dlab-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid transparent;
  transition: all 140ms ease;
}
.dlab-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.dlab-btn-primary {
  background: var(--cyan);
  color: #FFFFFF;
}
.dlab-btn-primary:hover:not(:disabled) {
  filter: brightness(1.08);
}
.dlab-btn-ghost {
  background: var(--bg-surface-muted);
  border-color: var(--border-subtle);
  color: var(--text-primary);
}
.dlab-btn-ghost:hover:not(:disabled) {
  border-color: var(--cyan);
  color: var(--cyan);
}
.dlab-btn-danger {
  background: var(--crimson-soft);
  border-color: var(--crimson);
  color: var(--crimson);
}
.dlab-btn-danger:hover:not(:disabled) {
  filter: brightness(1.08);
}
.dlab-btn-warn {
  background: var(--amber-soft);
  border-color: var(--amber);
  color: var(--amber);
}
.dlab-btn-warn:hover:not(:disabled) {
  filter: brightness(1.08);
}
.dlab-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-muted);
  color: var(--text-primary);
  cursor: pointer;
}
.dlab-icon-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.dlab-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  font-family: var(--font-mono);
}
.dlab-badge-pass {
  background: var(--emerald-soft);
  color: var(--emerald);
  border: 1px solid var(--emerald);
}
.dlab-badge-warn {
  background: var(--amber-soft);
  color: var(--amber);
  border: 1px solid var(--amber);
}
.dlab-badge-fail {
  background: var(--crimson-soft);
  color: var(--crimson);
  border: 1px solid var(--crimson);
}
.dlab-badge-info {
  background: var(--cyan-soft);
  color: var(--cyan);
  border: 1px solid var(--border-glow);
}
.dlab-slider-block {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.dlab-slider {
  width: 100%;
  accent-color: var(--cyan);
  cursor: pointer;
}
.dlab-chain-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 6px;
  margin-bottom: 12px;
}
.dlab-chain-node {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 7px 11px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-muted);
  color: var(--text-secondary);
  cursor: pointer;
  flex-shrink: 0;
}
.dlab-chain-node-active {
  border-color: var(--cyan);
  background: var(--cyan-soft);
  color: var(--text-primary);
}
.dlab-chain-arrow {
  color: var(--text-muted);
  font-weight: 700;
}
.dlab-matrix-split {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}
@media (max-width: 760px) {
  .dlab-matrix-split {
    grid-template-columns: 1fr;
  }
}
.dlab-matrix-box {
  background: var(--bg-surface-muted);
  border: 1px solid var(--border-subtle);
  border-radius: 10px;
  padding: 10px 12px;
}
.dlab-matrix-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
}
.dlab-metric-tile {
  display: flex;
  flex-direction: column;
  gap: 3px;
  background: var(--bg-surface-muted);
  border: 1px solid var(--border-subtle);
  border-radius: 10px;
  padding: 8px 11px;
}
.dlab-metric-label {
  font-size: 10.5px;
  color: var(--text-secondary);
}
.dlab-metric-val {
  font-size: 12px;
  font-weight: 700;
}
.dlab-gate-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.dlab-gate-item {
  background: var(--bg-surface-muted);
  border: 1px solid var(--border-subtle);
  border-radius: 10px;
  padding: 8px 10px;
}
.dlab-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 11.5px;
}
.dlab-table th {
  text-align: left;
  padding: 7px 8px;
  color: var(--text-secondary);
  font-weight: 600;
  border-bottom: 1px solid var(--border-subtle);
}
.dlab-table td {
  padding: 7px 8px;
  color: var(--text-primary);
  border-bottom: 1px solid var(--border-subtle);
}
.dlab-eq-box {
  background: var(--bg-surface-muted);
  border: 1px solid var(--border-glow);
  border-radius: 10px;
  padding: 12px 14px;
}
.dlab-callout {
  background: var(--bg-surface-muted);
  border: 1px solid var(--border-glow);
  border-radius: 12px;
  padding: 13px 14px;
}
.dlab-input {
  width: 100%;
  box-sizing: border-box;
  background: var(--bg-elevated);
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  padding: 7px 10px;
  color: var(--text-primary);
  font-size: 12px;
  font-family: var(--font-mono);
}
.dlab-input:focus {
  outline: none;
  border-color: var(--cyan);
}
.dlab-log-box {
  background: var(--bg-surface-muted);
  border: 1px solid var(--border-subtle);
  border-radius: 10px;
  padding: 10px;
  max-height: 205px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dlab-log-row {
  line-height: 1.45;
  padding-bottom: 5px;
  border-bottom: 1px solid var(--border-subtle);
}
.dlab-mastery-drawer {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid rgba(148, 163, 184, 0.16);
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
}
@media (max-width: 1040px) {
  .dlab-mastery-drawer {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.dlab-mastery-chip {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 7px 9px;
  border-radius: 10px;
  border: 1px solid rgba(148, 163, 184, 0.18);
  background: rgba(6, 11, 22, 0.72);
  color: #CBD5E1;
  font-size: 11px;
  text-align: left;
  cursor: pointer;
  transition: all 140ms ease;
}
.dlab-mastery-chip-done {
  border-color: rgba(52, 211, 153, 0.45);
  background: rgba(52, 211, 153, 0.1);
  color: #E2E8F0;
}
`;

export function ExplorableLabHub({
  onJumpTo3D,
  activeLab: controlledActiveLab,
  onActiveLabChange,
  labScenario,
  labScenarioSignal,
}: {
  onJumpTo3D?: (presetId: string) => void;
  activeLab?: LabId;
  onActiveLabChange?: (labId: LabId) => void;
  labScenario?: string | null;
  labScenarioSignal?: number;
}): JSX.Element {
  const [internalActiveLab, setInternalActiveLab] = useState<LabId>('kinematics');
  const activeLab = controlledActiveLab ?? internalActiveLab;
  const setActiveLab = (next: LabId) => {
    setInternalActiveLab(next);
    onActiveLabChange?.(next);
  };
  const [showChecklist, setShowChecklist] = useState<boolean>(false);
  const [mastered, setMastered] = useState<Record<LabId, boolean>>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Record<LabId, boolean>>;
        return {
          kinematics: Boolean(parsed.kinematics),
          kabsch: Boolean(parsed.kabsch),
          collision: Boolean(parsed.collision),
          trajectory: Boolean(parsed.trajectory),
          safety: Boolean(parsed.safety),
        };
      }
    } catch {
      // Ignore storage unavailable errors
    }
    return {
      kinematics: false,
      kabsch: false,
      collision: false,
      trajectory: false,
      safety: false,
    };
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(mastered));
    } catch {
      // Ignore storage unavailable errors
    }
  }, [mastered]);

  const toggleMastery = (id: LabId) => {
    setMastered((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const masteredCount = Object.values(mastered).filter(Boolean).length;
  const activeMeta = LABS.find((l) => l.id === activeLab) ?? LABS[0];

  return (
    <div className="dlab-root">
      <style>{LAB_STYLES}</style>

      {/* Obsidian Glass Header Banner with Subtle Math Backdrop */}
      <div className="dlab-header">
        <div className="dlab-header-bg" aria-hidden="true" />
        <div className="dlab-header-scrim" aria-hidden="true" />
        <div className="dlab-header-inner">
          <div className="dlab-row-between" style={{ gap: 16, flexWrap: 'wrap' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <span className="dlab-badge dlab-badge-info">
                  <Sparkles size={11} /> 3BLUE1BROWN EXPLORABLE PLAYGROUND
                </span>
                <span className="dlab-badge dlab-badge-pass">
                  100% AUTHENTIC DENTOBOT CORE MATH
                </span>
              </div>
              <h1
                style={{
                  margin: 0,
                  fontSize: 24,
                  fontWeight: 800,
                  letterSpacing: '-0.025em',
                  color: '#F8FAFC',
                }}
              >
                {activeMeta.num} · {activeMeta.fullTitle}
              </h1>
              <p style={{ margin: '5px 0 0', fontSize: 13, color: '#94A3B8' }}>
                {activeMeta.subtitle}
              </p>
            </div>

            {/* Intuition Mastery Progress Widget */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`dlab-btn ${mastered[activeLab] ? 'dlab-btn-primary' : 'dlab-btn-ghost'}`}
                onClick={() => toggleMastery(activeLab)}
              >
                {mastered[activeLab] ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                {mastered[activeLab] ? 'Lab Mastered' : 'Mark Lab Mastered'}
              </button>
              <button
                type="button"
                className="dlab-btn dlab-btn-ghost"
                onClick={() => setShowChecklist((v) => !v)}
              >
                <Award size={14} color="#34D399" />
                <span>
                  Mastery: <strong className="dlab-mono">{masteredCount}/5</strong>
                </span>
              </button>
            </div>
          </div>

          {/* Slim Mastery Progress Bar */}
          <div
            style={{
              marginTop: 12,
              height: 4,
              borderRadius: 999,
              background: 'rgba(148, 163, 184, 0.16)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${(masteredCount / 5) * 100}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #38BDF8, #34D399)',
                transition: 'width 240ms ease',
              }}
            />
          </div>

          {/* Expandable Intuition Mastery Checklist */}
          {showChecklist && (
            <div className="dlab-mastery-drawer">
              {LABS.map((lab) => {
                const done = mastered[lab.id];
                return (
                  <button
                    key={lab.id}
                    type="button"
                    className={`dlab-mastery-chip ${done ? 'dlab-mastery-chip-done' : ''}`}
                    onClick={() => toggleMastery(lab.id)}
                  >
                    {done ? (
                      <CheckCircle2 size={14} color="#34D399" style={{ flexShrink: 0, marginTop: 1 }} />
                    ) : (
                      <Circle size={14} color="#64748B" style={{ flexShrink: 0, marginTop: 1 }} />
                    )}
                    <span>
                      <strong className="dlab-mono" style={{ color: done ? '#34D399' : '#38BDF8' }}>
                        Lab {lab.num}:
                      </strong>{' '}
                      {lab.masteryPrompt}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 5-Lab Tab Navigation Bar */}
      <div className="dlab-tabs" role="tablist" aria-label="DentoBot Algorithm Labs">
        {LABS.map((lab) => {
          const Icon = lab.icon;
          const isActive = activeLab === lab.id;
          const isDone = mastered[lab.id];
          return (
            <button
              key={lab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`dlab-tab ${isActive ? 'dlab-tab-active' : ''}`}
              onClick={() => setActiveLab(lab.id)}
            >
              <div className="dlab-row-between" style={{ width: '100%' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Icon size={15} style={{ color: isActive ? 'var(--cyan)' : 'var(--text-muted)' }} />
                  <span
                    className="dlab-mono"
                    style={{ fontSize: 11, color: isActive ? 'var(--cyan)' : 'var(--text-muted)', fontWeight: 700 }}
                  >
                    LAB {lab.num}
                  </span>
                </div>
                {isDone && <CheckCircle2 size={13} style={{ color: 'var(--emerald)' }} />}
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                {lab.shortTitle}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Interactive Lab */}
      <div>
        {activeLab === 'kinematics' && <KinematicsFramesLab onJumpTo3D={onJumpTo3D} />}
        {activeLab === 'kabsch' && (
          <KabschRegistrationLab seedScenario={labScenario} seedSignal={labScenarioSignal} />
        )}
        {activeLab === 'collision' && (
          <CollisionGuardLab seedScenario={labScenario} seedSignal={labScenarioSignal} />
        )}
        {activeLab === 'trajectory' && <TrajectoryErrorLab />}
        {activeLab === 'safety' && (
          <SafetyInterlockLab seedScenario={labScenario} seedSignal={labScenarioSignal} />
        )}
      </div>
    </div>
  );
}

export default ExplorableLabHub;

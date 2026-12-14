import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  ShieldCheck,
  GraduationCap,
  ArrowRight,
  Cuboid,
  FlaskConical,
  FileCode2,
  Presentation,
  Search
} from 'lucide-react';
import type { LabId } from '../labs/ExplorableLabHub';

export type ProveLiveAction =
  | { type: '3d'; presetId: string; camera?: 'overview' | 'oral' | 'lipslab' | 'topdown'; label: string }
  | { type: 'lab'; labId: LabId; labScenario?: string; label: string }
  | { type: 'act'; actIndex: number; commCode?: string; label: string };

export interface DefenseCardItem {
  id: string;
  number: string;
  category: 'Safety & Guard' | 'Kinematics & Math' | 'Hardware & Arch';
  question: string;
  defense: string;
  citationFile: string;
  citationMetric: string;
  proveAction: ProveLiveAction;
}

const DEFENSE_CARDS: readonly DefenseCardItem[] = [
  {
    id: 'qa-01',
    number: '01',
    category: 'Safety & Guard',
    question: 'Why enforce an immutable 1.000 mm collision floor instead of tuning margins per tooth?',
    defense:
      'Hard-coding minimum_clearance_m = 0.001 inside the independent C++ MoveIt guard prevents any UI, planner, or operator preset from quietly relaxing physical margins to force a demo pass. Paired with MoveIt’s 1.0 mm robot padding, it absorbs residual registration, backlash, and beam-flexion uncertainty while guaranteeing fail-closed refusal below 1.000 mm.',
    citationFile: 'dentobot_moveit_config/src/collision_guard.cpp',
    citationMetric: 'immutable_clearance_floor_mm = 1.000 · eps = 1e-9 m',
    proveAction: { type: 'lab', labId: 'collision', label: 'Lab 3 · C-02a Guard' }
  },
  {
    id: 'qa-02',
    number: '02',
    category: 'Safety & Guard',
    question: 'How do you mathematically prove zero tunneling between discrete waypoints?',
    defense:
      'Between consecutive joint states (≤ 1.0° revolute / 0.5 mm prismatic), C-02a swept-segment bisection checks the triangle-inequality certificate d(a) + d(b) − T > 2 × 1.000 mm and recursively bisects up to depth 12 (1.0 mm tool / 2.0 mm housing spacing) whenever the bound is tight. Certified-far AABB bounds (≥ 10 mm) prune distant pairs with proof, sustaining 40.4 ms median latency (58.6 ms p95) and 342/342 checks with zero false refusals.',
    citationFile: 'guard_distance_completeness.hpp · guard_far_certificate.hpp',
    citationMetric: 'GUARD-RESMOKE-03: 342/342 · p50 40.4 ms · 0 false refusals',
    proveAction: { type: 'lab', labId: 'collision', labScenario: 'grazing_deep', label: 'Lab 3 · Bisection Tree' }
  },
  {
    id: 'qa-03',
    number: '03',
    category: 'Safety & Guard',
    question: 'Why did FDI 31 refuse at 40.0 mm — and how did that refusal inform hardware redesign?',
    defense:
      'At locked 40.0 mm TMJ opening, the C++ guard measured 0.088 mm minimum clearance between pneumatic_spindle-Copy and lip_slab (a 0.912 mm deficit below the immutable 1.000 mm floor) across 0/55 candidates, locking Accept & Drill Preview fail-closed with 0.00 mm drilled. That exact 3D diagnostic directly informed the W7.44 45.0 mm opening study (52 clean survivors), modular 9–11 mm burr presets, and the v3.2 tapered frustum handpiece (aerotor_stem 6.2 → 4.5 mm).',
    citationFile: 'Receipt V31-STEP6-PASS-31-20261126T113115Z',
    citationMetric: '0.088 mm min clearance (0.912 mm deficit) · 0/55 survivors · W7.44 unlocks 52',
    proveAction: { type: '3d', presetId: 'fdi_31', camera: 'lipslab', label: '3D Stage · FDI 31 Refusal' }
  },
  {
    id: 'qa-04',
    number: '04',
    category: 'Kinematics & Math',
    question: 'What happens if a single fiducial probe slips during Step 8 tactile registration?',
    defense:
      'Step 8 requires ≥ 5 per-jaw 1.0 mm composite spheres (U#/L#), solves Proper Rigid Kabsch SVD (det = +1, no scale or reflection), and surfaces Leave-One-Out (LOO) outlier residuals alongside Fitzpatrick–West analytical TRE (FRE ≤ 0.75 mm, single residual ≤ 1.5 mm, bias-inclusive TRE ≤ 1.00 mm including +0.50 mm surface contact bias). Auto-dropping an outlier is explicitly forbidden (auto_drop_permitted: false), requiring a clean re-touch before the SHA-256 receipt is re-solved to 1e-6 mm on reload.',
    citationFile: 'dentobot_workflow/step8_registration_core.py',
    citationMetric: 'FRE ≤ 0.75 mm · TRE ≤ 1.00 mm · +0.50 mm contact bias',
    proveAction: { type: 'lab', labId: 'kabsch', labScenario: 'slipped_outlier', label: 'Lab 2 · Kabsch & LOO' }
  },
  {
    id: 'qa-05',
    number: '05',
    category: 'Hardware & Arch',
    question: 'Why drop Docker for a native ROS 2 supervisor and a zero-ROS SlicerCAT UI?',
    defense:
      'Docker plus WSLg GPU pass-through introduced opaque rendering stalls and container restart drift, so DentoBot isolates DentoStudio (whose CMakeLists refuses to configure if SlicerROS2 is bundled) from a native ROS 2 Jazzy supervisor over loopback 127.0.0.1:47811 (0.5 s heartbeat / 2.0 s drop, zero command synthesis). If collision_guard exits or fails health checks, the supervisor permanently latches DEGRADED_GUARD_DOWN until full restart, and planners refuse unless the status file is READY and ≤ 5.0 s fresh.',
    citationFile: 'tools/native_backend/dentobot_backend_supervisor.py',
    citationMetric: 'Q-W8-P3-ARCH-01 = AAA · 9 bridged ROS 2 topics · :47811',
    proveAction: { type: 'lab', labId: 'safety', labScenario: 'guard_down', label: 'Lab 5 · Guard Latch' }
  },
  {
    id: 'qa-06',
    number: '06',
    category: 'Hardware & Arch',
    question: 'How is physical hardware strictly quarantined during software verification?',
    defense:
      'In the testing checkout, allow_trajectory_execution is hard-locked False, HardwareBackend is an unconstructible refusal stub, and read_servo_bus.py allows only PING (0x01) and READ (0x02) opcodes on the 5× Feetech STS3215 bus (IDs 2–6, FW 3.9, 12.2–12.3 V). Simulation is fenced inside /dentobot_hw_sim (ROS domains 0 & 73 forbidden), Step 10 never trusts Step 9 sim receipts, and C0–C11 commissioning already caught a real ID 2 vs ID 4 EEPROM mismatch (D6) with torque OFF.',
    citationFile: 'hardware_control/commissioning/spec/STAGE-GATES.md',
    citationMetric: 'C0–C11 gates · ≤ 7d receipt age · C6/C9/C10/C11 power expiry',
    proveAction: { type: 'act', actIndex: 4, commCode: 'C2', label: 'Act 5 · C0–C11 (C2 Audit)' }
  },
  {
    id: 'qa-07',
    number: '07',
    category: 'Kinematics & Math',
    question: 'What is the worst-case tip error budget under cutting load and servo backlash?',
    defense:
      'The W8.6 error budget combines exact 32-corner Jacobian enumeration over all 5 joint backlash half-bands (±0.15° revolute, ±0.05 mm prismatic), Euler–Bernoulli beam flexion (F·L³ / 3EI at 3.0 N load, EI = 1.5e7 N·mm²), headmount slip (±0.10 mm, ±0.08°), and 2,000-sample Monte Carlo clearance erosion (tip_pos + L_burr·sin θ). Runtime execution uses a 50 Hz Fritsch–Carlson monotone cubic Hermite spline, proving zero overshoot past the planned canal apex.',
    citationFile: 'dentobot_planning/error_budget/simulator.py · safety.py',
    citationMetric: '32-corner Jacobian · 2,000 MC samples · 50 Hz monotone spline',
    proveAction: { type: 'lab', labId: 'trajectory', label: 'Lab 4 · W8.6 Budget' }
  },
  {
    id: 'qa-08',
    number: '08',
    category: 'Kinematics & Math',
    question: 'How do you guarantee 5-DOF URDF kinematics parity and valid SE(3) transforms?',
    defense:
      'DentoBot v3.1 chains 9 exact URDF transforms across the forehead-mounted R-P-P-R-R mechanism (30 links, 18 active actuator collision bodies) from base_link to dentobot_drill_tcp with 0.000678 mm max FK parity across all 7 clinical poses. Every solved transform passes SE(3) orthogonality (1e-9), determinant (+1 ± 1e-9), and Audit H-04 (refusing nominal offsets on burr tips) before entering MoveIt or Step 8.',
    citationFile: 'dentobot_v3_actuators.urdf · coreMath.json',
    citationMetric: '0.000678 mm FK parity · se3_det_tol = 1e-9 · Audit H-04',
    proveAction: { type: 'lab', labId: 'kinematics', label: 'Lab 1 · 5-DOF FK' }
  },
  {
    id: 'qa-09',
    number: '09',
    category: 'Safety & Guard',
    question: 'Why keep clinical jaw opening locked at 40.0 mm if 45.0 mm unlocks 52 survivors?',
    defense:
      'Locking default clinical opening at 40.0 mm (with a 46.0 mm hard production ceiling) protects patient TMJ comfort rather than papering over tight handpiece geometry with extreme jaw stretch. The W7.44 45.0 mm run stays strictly offline advisor evidence — proving FDI 42 (28 survivors, 1.791 mm), FDI 34 (12 survivors, 1.156 mm), and FDI 44 (12 survivors, 1.565 mm) clear cleanly once lip-slab headroom is restored.',
    citationFile: 'dentobot_workflow/cbct_opening_policy.py',
    citationMetric: 'Locked 40.0 mm · Ceiling 46.0 mm · W7.44 Study: 52 survivors',
    proveAction: { type: '3d', presetId: 'w744_unlock', camera: 'oral', label: '3D Stage · W7.44 45 mm' }
  },
  {
    id: 'qa-10',
    number: '10',
    category: 'Hardware & Arch',
    question: 'What stops a failed plan or diagnostic view from accidentally authorizing motion?',
    defense:
      'Step 6A screening never grants motion authority, and on fast_tier_empty lockouts (e.g., FDI 34 with 50 blocked / 5 unreachable) planner_executed stays false while Step 7B Failure Review stays strictly quarantined from Accept and Play. Even at execution time, pneumatic spindle enable requires a simultaneous 5-gate conjunction: ARMED E-stop, healthy 0.25 s watchdog, DRILL_WINDOW_AUTHORIZED, verified air pressure, and live deadman pedal.',
    citationFile: 'V31-STEP6-FAIL-34-20261126T121021Z · safety_interlocks.py',
    citationMetric: 'planner_executed: false · 33/33 nodes intact · 5-gate AND',
    proveAction: { type: '3d', presetId: 'fdi_34', label: '3D Stage · FDI 34 Lockout' }
  }
];

type CategoryFilter = 'All' | DefenseCardItem['category'];

export interface DefenseDeckModalProps {
  onClose: () => void;
  onProveLive: (action: ProveLiveAction) => void;
}

export const DefenseDeckModal: React.FC<DefenseDeckModalProps> = ({ onClose, onProveLive }) => {
  const [category, setCategory] = useState<CategoryFilter>('All');
  const [query, setQuery] = useState<string>('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const filteredCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DEFENSE_CARDS.filter((card) => {
      if (category !== 'All' && card.category !== category) return false;
      if (!q) return true;
      return (
        card.question.toLowerCase().includes(q) ||
        card.defense.toLowerCase().includes(q) ||
        card.citationFile.toLowerCase().includes(q) ||
        card.citationMetric.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  const categories: { id: CategoryFilter; count: number }[] = [
    { id: 'All', count: DEFENSE_CARDS.length },
    {
      id: 'Safety & Guard',
      count: DEFENSE_CARDS.filter((c) => c.category === 'Safety & Guard').length
    },
    {
      id: 'Kinematics & Math',
      count: DEFENSE_CARDS.filter((c) => c.category === 'Kinematics & Math').length
    },
    {
      id: 'Hardware & Arch',
      count: DEFENSE_CARDS.filter((c) => c.category === 'Hardware & Arch').length
    }
  ];

  return (
    <div
      className="defense-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Prof. Nirav Faculty Defense Q&A Deck"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="defense-modal-shell">
        {/* Sticky Header */}
        <header className="defense-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <div className="brand-orb" style={{ width: 40, height: 40, borderRadius: 12 }}>
              <GraduationCap size={20} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 17, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
                  Prof. Nirav Faculty Defense Q&amp;A Deck
                </span>
                <span className="status-badge cyan" style={{ padding: '2px 9px', fontSize: 10 }}>
                  10 VERIFIED DEFENSES
                </span>
              </div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                Every claim backed by coreMath.json &amp; repo receipts · 1-click &ldquo;Prove It Live →&rdquo; jumps straight to 3D or Lab 1–5
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn-ghost"
            style={{ padding: '8px 13px', fontSize: 12.5, flexShrink: 0 }}
            onClick={onClose}
            aria-label="Close Faculty Defense Q&A Deck"
          >
            <X size={15} />
            Close <span className="mono" style={{ fontSize: 10, opacity: 0.7 }}>ESC</span>
          </button>
        </header>

        {/* Filter & Search Bar */}
        <div className="defense-filter-bar">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {categories.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  className={`btn-ghost ${active ? 'active-toggle' : ''}`}
                  style={{ padding: '6px 11px', fontSize: 12 }}
                  onClick={() => setCategory(cat.id)}
                >
                  <span>{cat.id}</span>
                  <span className="mono" style={{ fontSize: 10.5, opacity: 0.75 }}>
                    {cat.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="defense-search-wrap">
            <Search size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter Q&As (e.g., 0.088, Kabsch, Docker, W8.6)..."
              className="defense-search-input"
              aria-label="Filter Defense Q&As"
            />
          </div>
        </div>

        {/* Scrollable Cards Grid */}
        <div className="defense-cards-scroll">
          {filteredCards.length === 0 ? (
            <div className="glass-panel-sm" style={{ padding: 32, textAlign: 'center', color: 'var(--text-secondary)' }}>
              No defense cards match &ldquo;{query}&rdquo;. Clear the filter to inspect all 10 technical defenses.
            </div>
          ) : (
            <div className="defense-cards-grid">
              {filteredCards.map((card) => {
                const badgeClass =
                  card.category === 'Safety & Guard'
                    ? 'crimson'
                    : card.category === 'Kinematics & Math'
                      ? 'cyan'
                      : 'emerald';
                const is3D = card.proveAction.type === '3d';

                return (
                  <article key={card.id} className="defense-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                      <span className="mono" style={{ fontSize: 11, fontWeight: 700, color: 'var(--cyan)' }}>
                        Q{card.number}
                      </span>
                      <span className={`status-badge ${badgeClass}`} style={{ padding: '2px 8px', fontSize: 10 }}>
                        {card.category}
                      </span>
                    </div>

                    <h3 className="defense-card-question">{card.question}</h3>

                    <p className="defense-card-answer">{card.defense}</p>

                    <div className="defense-citation-box">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-primary)', fontWeight: 600 }}>
                        <FileCode2 size={13} style={{ color: 'var(--cyan)', flexShrink: 0 }} />
                        <span className="mono" style={{ fontSize: 10.5, wordBreak: 'break-word' }}>
                          {card.citationFile}
                        </span>
                      </div>
                      <div className="mono" style={{ fontSize: 10.5, color: 'var(--emerald)', marginTop: 4 }}>
                        {card.citationMetric}
                      </div>
                    </div>

                    <div className="defense-card-footer">
                      <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        {is3D ? (
                          <Cuboid size={12} />
                        ) : card.proveAction.type === 'act' ? (
                          <Presentation size={12} />
                        ) : (
                          <FlaskConical size={12} />
                        )}
                        {card.proveAction.label}
                      </span>
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ padding: '7px 13px', fontSize: 12, borderRadius: 10 }}
                        onClick={() => onProveLive(card.proveAction)}
                      >
                        Prove It Live
                        <ArrowRight size={13} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Provenance Bar */}
        <footer className="defense-modal-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'var(--text-secondary)', fontSize: 11.5 }}>
            <ShieldCheck size={14} style={{ color: 'var(--emerald)' }} />
            <span className="mono">
              DentoBot Glass-Box v4 · Source: lab-v0.3.3-testing3 (6ccfe070) · 51+ Sim Parity Verified
            </span>
          </div>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Showing {filteredCards.length} / {DEFENSE_CARDS.length} cards
          </span>
        </footer>
      </div>
    </div>
  );
};

export default DefenseDeckModal;

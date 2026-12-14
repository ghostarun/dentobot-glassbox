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
    citationMetric: '342/342 checks · p50 40.4 ms · ~1e-14 mm FCL parity · 0 false refusals',
    proveAction: { type: 'lab', labId: 'collision', labScenario: 'grazing_deep', label: 'Lab 3 · Bisection Tree' }
  },
  {
    id: 'qa-03',
    number: '03',
    category: 'Safety & Guard',
    question: 'What actually happened on FDI 31 at 40.0 mm — and why is it NOT a clinical capability claim?',
    defense:
      'In receipt V31-STEP6-PASS-31-20261126T113115Z (a synthetic engineering geometry study), the v3.1 spindle grazed lip_slab by 0.088 mm at Home (16.2 mm standoff, 2 bisection steps into the lip tunnel; 0.912 mm clearance vs the immutable 1.000 mm floor), while PE/EN/TG stayed +7.93 to +9.89 mm clear. Because dentist-defined trajectories and clinical validation are pending, DentoBot makes zero clinical reachability claims on synthetic test paths.',
    citationFile: 'Receipt V31-STEP6-PASS-31-20261126T113115Z',
    citationMetric: '0.088 mm Home graze (PE/EN/TG +7.93..+9.89 mm) · Synthetic study only',
    proveAction: { type: '3d', presetId: 'fdi_31', camera: 'lipslab', label: '3D Stage · FDI 31 Home Graze' }
  },
  {
    id: 'qa-04',
    number: '04',
    category: 'Kinematics & Math',
    question: 'What stops a slipped fiducial or unmeasured jaw-opening drift from corrupting Step 8 registration?',
    defense:
      'Step 8A requires ≥ 5 per-jaw 1.0 mm composite spheres (U#/L#) with authoritative 3D opened-jaw picking (<= 0.027 mm) and Template DEFAULT OFF (4A → 5C → 6). It solves Proper Rigid Kabsch SVD (det = +1), flags Leave-One-Out outliers (auto-drop forbidden), enforces FRE ≤ 0.75 mm and bias-inclusive TRE ≤ 1.00 mm (+0.50 mm contact bias), and post-registration replanning automatically refuses > 1.00 mm implied-opening drift.',
    citationFile: 'dentobot_workflow/step8_registration_core.py',
    citationMetric: 'FRE ≤ 0.75 mm · TRE ≤ 1.00 mm · Auto-refuse > 1.00 mm opening drift',
    proveAction: { type: 'lab', labId: 'kabsch', labScenario: 'slipped_outlier', label: 'Lab 2 · Kabsch & Drift Gate' }
  },
  {
    id: 'qa-05',
    number: '05',
    category: 'Hardware & Arch',
    question: 'What is the active PoC runtime vs the standalone DentoStudio prototype?',
    defense:
      'The active PoC runs directly on 3D Slicer 5.10 + slicer_ros2 (verified in a 75/75 live-guarded 85-minute automated stress run with 0 restarts and flat 0.46 s median export). Standalone DentoStudio (SlicerCAT + :47811 zero-synthesis loopback relay) is a strictly isolated parallel prototype gated for post-PoC adoption only after head-to-head comparison studies. If collision_guard exits, the native supervisor permanently latches DEGRADED_GUARD_DOWN until full restart.',
    citationFile: 'tools/native_backend/dentobot_backend_supervisor.py',
    citationMetric: 'Active PoC: 3D Slicer 5.10 + ROS 2 · DentoStudio: Isolated Prototype',
    proveAction: { type: 'lab', labId: 'safety', labScenario: 'guard_down', label: 'Lab 5 · Guard Latch' }
  },
  {
    id: 'qa-06',
    number: '06',
    category: 'Hardware & Arch',
    question: 'How is physical hardware strictly quarantined while software & SimBus verification run?',
    defense:
      'C0–C11 commissioning is software-verified on SimBus while physical bench commissioning remains pending with STEP10B=False locked in build. The unified realbus driver supports read-only OBSERVE (PING 0x01 + READ 0x02 only), single-axis proof, quantization-aware encoder-jitter tolerance, 50 Hz <= 0.50 mm TCP tube tracking, and a 15–20 Hz async FCL guard. Read-only bus telemetry already caught a physical ID 2 vs ID 4 EEPROM mismatch with torque OFF.',
    citationFile: 'hardware_control/commissioning/spec/STAGE-GATES.md',
    citationMetric: 'SimBus verified · STEP10B=False build lock · Physical bench pending',
    proveAction: { type: 'act', actIndex: 4, commCode: 'C2', label: 'Act 5 · C0–C11 (C2 Audit)' }
  },
  {
    id: 'qa-07',
    number: '07',
    category: 'Kinematics & Math',
    question: 'What is the worst-case tip error budget under cutting load and servo backlash?',
    defense:
      'The hardware-error propagation model combines exact 32-corner Jacobian enumeration over all 5 joint backlash half-bands (±0.15° revolute, ±0.05 mm prismatic), Euler–Bernoulli beam flexion (F·L³ / 3EI at 3.0 N load, EI = 1.5e7 N·mm²), headmount slip (±0.10 mm, ±0.08°), and 2,000-sample Monte Carlo clearance erosion (tip_pos + L_burr·sin θ). Runtime execution uses a 50 Hz Fritsch–Carlson monotone cubic Hermite spline with zero overshoot.',
    citationFile: 'dentobot_planning/error_budget/simulator.py · safety.py',
    citationMetric: '32-corner Jacobian · 2,000 MC samples · 50 Hz monotone spline',
    proveAction: { type: 'lab', labId: 'trajectory', label: 'Lab 4 · Monte Carlo Budget' }
  },
  {
    id: 'qa-08',
    number: '08',
    category: 'Kinematics & Math',
    question: 'How do you guarantee 5-DOF URDF kinematics parity across all 5 commercial tool profiles?',
    defense:
      'DentoBot v3.1 chains 9 exact URDF transforms across the forehead-mounted R-P-P-R-R mechanism (30 links, 18 active actuator collision bodies) from base_link to dentobot_drill_tcp across all 5 commercial tool profiles (7 / 10 / 12 / 15 / 18 mm) with <= 7.7e-8 mm MoveIt2 /compute_fk parity (< 0.001 mm bound) and ~5.5 s automated multi-profile switching. Every transform passes SE(3) orthogonality (1e-9) and determinant (+1 ± 1e-9) checks.',
    citationFile: 'dentobot_v3_actuators.urdf · coreMath.json',
    citationMetric: '5/5 tools (7–18 mm) · MoveIt2 FK <= 7.7e-8 mm · se3_det_tol = 1e-9',
    proveAction: { type: 'lab', labId: 'kinematics', label: 'Lab 1 · 5-DOF FK' }
  },
  {
    id: 'qa-09',
    number: '09',
    category: 'Safety & Guard',
    question: 'Why is 40.0 mm enforced as the hard clinical opening cap?',
    defense:
      'Step 3 is the sole opening authority and enforces 40.0 mm as the hard clinical interincisal opening cap to protect patient TMJ comfort rather than stretching aperture around tight geometry. Any > 40.0 mm exploration is strictly a non-clinical sensitivity diagnostic, never a valid clinical setting.',
    citationFile: 'dentobot_workflow/cbct_opening_policy.py',
    citationMetric: 'Hard Clinical Cap = 40.0 mm · > 40 mm strictly non-clinical diagnostic',
    proveAction: { type: '3d', presetId: 'fdi_31', camera: 'oral', label: '3D Stage · 40.0 mm Cap' }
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
              placeholder="Filter Q&As (e.g., 0.088, Kabsch, drift, tools, Slicer)..."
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

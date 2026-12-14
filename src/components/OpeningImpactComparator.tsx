import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Cuboid,
  GitCompareArrows,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
  XCircle
} from 'lucide-react';
import type { BurrLengthPresetMm, HardwareProfileId } from '../data/dentobotData';

export interface InspectPresetOptions {
  hardwareProfile?: HardwareProfileId;
  burrLengthMm?: BurrLengthPresetMm;
  jawOpeningMm?: number;
}

export interface OpeningImpactComparatorProps {
  activePresetId?: string;
  onInspectPreset: (presetId: string, options?: InspectPresetOptions) => void;
  compact?: boolean;
}

interface ComparisonRow {
  fdi: string;
  toothName: string;
  preset40: string;
  preset45: string;
  clearance40Mm: number;
  clearance45Mm: number;
  clearanceV32At40Mm: number;
  v32BurrMm: BurrLengthPresetMm;
  survivors40: number;
  survivors45: number;
  corridor45: string;
  note40: string;
  note45: string;
  unlocked45: boolean;
}

const MANDIBULAR_COMPARISON: ComparisonRow[] = [
  {
    fdi: '31',
    toothName: 'Lower Left Central Incisor (Synthetic)',
    preset40: 'fdi_31',
    preset45: 'fdi_31_w744',
    clearance40Mm: 0.912,
    clearance45Mm: 1.812,
    clearanceV32At40Mm: 2.41,
    v32BurrMm: 10,
    survivors40: 0,
    survivors45: 0,
    corridor45: 'Non-Clinical Sensitivity Check (> 40 mm)',
    note40: '0.088 mm lip_slab graze at Home (16.2 mm standoff, 2 bisection steps); PE/EN/TG stayed +7.93..+9.89 mm clear',
    note45: 'Non-clinical > 40 mm aperture sensitivity only — dentist trajectories pending',
    unlocked45: false
  },
  {
    fdi: '42',
    toothName: 'Lower Right Lateral Incisor (Synthetic)',
    preset40: 'fdi_42_40mm',
    preset45: 'w744_unlock',
    clearance40Mm: 0.62,
    clearance45Mm: 1.791,
    clearanceV32At40Mm: 2.41,
    v32BurrMm: 10,
    survivors40: 0,
    survivors45: 28,
    corridor45: 'Diagnostic Aperture Sensitivity Only',
    note40: 'Refused fail-closed at locked 40.0 mm clinical opening cap (synthetic benchmark)',
    note45: 'Non-clinical > 40 mm aperture sensitivity diagnostic (not clinical validation)',
    unlocked45: true
  },
  {
    fdi: '34',
    toothName: 'Lower Left First Premolar · 10° Tilt (Synthetic)',
    preset40: 'fdi_34',
    preset45: 'fdi_34_w744',
    clearance40Mm: 0.359,
    clearance45Mm: 1.156,
    clearanceV32At40Mm: 2.15,
    v32BurrMm: 7,
    survivors40: 0,
    survivors45: 12,
    corridor45: 'Diagnostic Aperture Sensitivity Only',
    note40: 'Refused fail-closed at locked 40.0 mm cap (fast_tier_empty · 50 Home / 5 unreachable)',
    note45: 'Non-clinical > 40 mm aperture sensitivity diagnostic (not clinical validation)',
    unlocked45: true
  },
  {
    fdi: '44',
    toothName: 'Lower Right First Premolar · 10° Tilt (Synthetic)',
    preset40: 'fdi_44_40mm',
    preset45: 'fdi_44_w744',
    clearance40Mm: 0.58,
    clearance45Mm: 1.565,
    clearanceV32At40Mm: 2.15,
    v32BurrMm: 7,
    survivors40: 0,
    survivors45: 12,
    corridor45: 'Diagnostic Aperture Sensitivity Only',
    note40: 'Refused fail-closed at locked 40.0 mm clinical opening cap (synthetic benchmark)',
    note45: 'Non-clinical > 40 mm aperture sensitivity diagnostic (not clinical validation)',
    unlocked45: true
  }
];

export const OpeningImpactComparator: React.FC<OpeningImpactComparatorProps> = ({
  activePresetId,
  onInspectPreset,
  compact = false
}) => {
  const [metricView, setMetricView] = useState<'clearance' | 'survivors'>('clearance');

  return (
    <div
      className="glass-panel"
      style={{
        padding: compact ? '20px 22px' : '24px 26px',
        marginTop: 20,
        borderColor: 'var(--border-glow)'
      }}
    >
      {/* Header Row */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 14,
          marginBottom: 18
        }}
      >
        <div>
          <div
            className="mono"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              fontSize: 11,
              fontWeight: 700,
              color: 'var(--cyan)',
              letterSpacing: '0.08em',
              marginBottom: 5
            }}
          >
            <GitCompareArrows size={13} />
            SYNTHETIC ENGINEERING SENSITIVITY STUDY · NOT CLINICAL REACHABILITY (DENTIST TRAJECTORIES PENDING)
          </div>
          <div style={{ fontSize: compact ? 18 : 20, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
            Aperture &amp; Housing Geometry Sensitivity (Hard Clinical Cap = 40.0 mm)
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4, maxWidth: 780, lineHeight: 1.5 }}>
            Clinical opening is hard-capped at{' '}
            <span className="mono" style={{ color: 'var(--cyan)', fontWeight: 600 }}>40.0 mm</span> (Step 3 sole authority).
            On synthetic FDI 31, the v3.1 spindle grazed <span className="mono">lip_slab</span> by{' '}
            <span className="mono" style={{ color: 'var(--crimson)', fontWeight: 600 }}>0.088 mm</span> at Home
            (<span className="mono">0.912 mm</span> clearance; PE/EN/TG stayed +7.93..+9.89 mm clear). Any{' '}
            <span className="mono">&gt; 40.0 mm</span> bar below is strictly non-clinical diagnostic sensitivity.
          </div>
        </div>

        <div className="mode-switcher" role="tablist" aria-label="Comparator metric view">
          <button
            type="button"
            role="tab"
            aria-selected={metricView === 'clearance'}
            className={`mode-btn ${metricView === 'clearance' ? 'active' : ''}`}
            style={{ padding: '6px 12px', fontSize: 12 }}
            onClick={() => setMetricView('clearance')}
          >
            Clearance (mm)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={metricView === 'survivors'}
            className={`mode-btn ${metricView === 'survivors' ? 'active' : ''}`}
            style={{ padding: '6px 12px', fontSize: 12 }}
            onClick={() => setMetricView('survivors')}
          >
            Clean Survivors
          </button>
        </div>
      </div>

      {/* 3-Column Co-Design Hero Comparison Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: 12,
          marginBottom: 18
        }}
      >
        {/* 1: Frozen 40.0 mm v3.1 */}
        <div
          style={{
            padding: '15px 16px',
            borderRadius: 16,
            background: 'var(--crimson-soft)',
            border: '1px solid var(--crimson)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 12
          }}
        >
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <span className="status-badge crimson">
                <ShieldAlert size={12} /> 1 · v3.1 FROZEN · 40.0 mm
              </span>
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--crimson)', fontWeight: 700 }}>
                0.00 mm DRILLED
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 7, marginTop: 10 }}>
              <div style={{ padding: '8px 9px', borderRadius: 10, background: 'var(--bg-card-strong)', border: '1px solid var(--border-subtle)' }}>
                <div className="mono" style={{ fontSize: 17, fontWeight: 700, color: 'var(--crimson)' }}>0.912 mm</div>
                <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>FDI 31 Home clr</div>
              </div>
              <div style={{ padding: '8px 9px', borderRadius: 10, background: 'var(--bg-card-strong)', border: '1px solid var(--border-subtle)' }}>
                <div className="mono" style={{ fontSize: 17, fontWeight: 700, color: 'var(--crimson)' }}>0.088 mm</div>
                <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Home lip graze</div>
              </div>
              <div style={{ padding: '8px 9px', borderRadius: 10, background: 'var(--bg-card-strong)', border: '1px solid var(--border-subtle)' }}>
                <div className="mono" style={{ fontSize: 17, fontWeight: 700, color: 'var(--amber)' }}>1.000 mm</div>
                <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Immutable floor</div>
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span className="mono" style={{ fontSize: 10, color: 'var(--text-primary)' }}>
              pneumatic_spindle-Copy ↔ lip_slab
            </span>
            <button
              type="button"
              className={`btn-ghost ${activePresetId === 'fdi_31' ? 'active-toggle' : ''}`}
              style={{ padding: '5px 9px', fontSize: 11, borderColor: 'var(--crimson)' }}
              onClick={() => onInspectPreset('fdi_31', { hardwareProfile: 'v31_frozen', burrLengthMm: 7, jawOpeningMm: 40 })}
            >
              <Cuboid size={12} /> 40 mm v3.1
            </button>
          </div>
        </div>

        {/* 2: Non-Clinical > 40 mm Sensitivity Diagnostic */}
        <div
          style={{
            padding: '15px 16px',
            borderRadius: 16,
            background: 'var(--amber-soft)',
            border: '1px solid var(--amber)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 12
          }}
        >
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <span className="status-badge amber">
                <ShieldCheck size={12} /> 2 · NON-CLINICAL SENSITIVITY · 45 mm
              </span>
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--amber)', fontWeight: 700 }}>
                &gt; 40 mm CAP
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 7, marginTop: 10 }}>
              <div style={{ padding: '8px 9px', borderRadius: 10, background: 'var(--bg-card-strong)', border: '1px solid var(--border-subtle)' }}>
                <div className="mono" style={{ fontSize: 17, fontWeight: 700, color: 'var(--amber)' }}>40.0 mm</div>
                <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Hard clinical cap</div>
              </div>
              <div style={{ padding: '8px 9px', borderRadius: 10, background: 'var(--bg-card-strong)', border: '1px solid var(--border-subtle)' }}>
                <div className="mono" style={{ fontSize: 17, fontWeight: 700, color: 'var(--emerald)' }}>+5.0 mm</div>
                <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Diag. delta</div>
              </div>
              <div style={{ padding: '8px 9px', borderRadius: 10, background: 'var(--bg-card-strong)', border: '1px solid var(--border-subtle)' }}>
                <div className="mono" style={{ fontSize: 17, fontWeight: 700, color: 'var(--cyan)' }}>Sim-Only</div>
                <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Not clinical</div>
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span className="mono" style={{ fontSize: 10, color: 'var(--text-primary)' }}>
              Historical diagnostic only · never clinical
            </span>
            <button
              type="button"
              className={`btn-ghost ${activePresetId === 'w744_unlock' ? 'active-toggle' : ''}`}
              style={{ padding: '5px 9px', fontSize: 11, borderColor: 'var(--amber)' }}
              onClick={() => onInspectPreset('w744_unlock', { hardwareProfile: 'v31_frozen', burrLengthMm: 7, jawOpeningMm: 45 })}
            >
              <Sparkles size={12} /> 45 mm Diag.
            </button>
          </div>
        </div>

        {/* 3: v3.2 Parametric Tapered Frustum @ 40.0 mm */}
        <div
          style={{
            padding: '15px 16px',
            borderRadius: 16,
            background: 'var(--cyan-soft)',
            border: '1px solid var(--border-glow)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 12
          }}
        >
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <span className="status-badge cyan">
                <Wrench size={12} /> 3 · v3.2 FRUSTUM · 40.0 mm
              </span>
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--cyan)', fontWeight: 700 }}>
                6.2 → 4.5 mm
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 7, marginTop: 10 }}>
              <div style={{ padding: '8px 9px', borderRadius: 10, background: 'var(--bg-card-strong)', border: '1px solid var(--border-subtle)' }}>
                <div className="mono" style={{ fontSize: 17, fontWeight: 700, color: 'var(--emerald)' }}>2.410 mm</div>
                <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>FDI 31 @ 40 mm</div>
              </div>
              <div style={{ padding: '8px 9px', borderRadius: 10, background: 'var(--bg-card-strong)', border: '1px solid var(--border-subtle)' }}>
                <div className="mono" style={{ fontSize: 17, fontWeight: 700, color: 'var(--cyan)' }}>7/9/11 mm</div>
                <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Modular burrs</div>
              </div>
              <div style={{ padding: '8px 9px', borderRadius: 10, background: 'var(--bg-card-strong)', border: '1px solid var(--border-subtle)' }}>
                <div className="mono" style={{ fontSize: 17, fontWeight: 700, color: 'var(--cyan)' }}>5 / 5</div>
                <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Tools 7–18 mm</div>
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span className="mono" style={{ fontSize: 10, color: 'var(--text-primary)' }}>
              aerotor_stem + 12.5 mm contra-angle (synthetic)
            </span>
            <button
              type="button"
              className="btn-ghost"
              style={{ padding: '5px 9px', fontSize: 11, borderColor: 'var(--cyan)' }}
              onClick={() => onInspectPreset('fdi_31', { hardwareProfile: 'v32_frustum', burrLengthMm: 10, jawOpeningMm: 40 })}
            >
              <Wrench size={12} /> Morph v3.2
            </button>
          </div>
        </div>
      </div>

      {/* Per-Tooth Visual Bar Breakdown */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {MANDIBULAR_COMPARISON.map((row) => {
          const maxClearance = 2.6; // mm visual scale
          const floorPct = (1.0 / maxClearance) * 100;
          const pct40 = Math.min(100, (row.clearance40Mm / maxClearance) * 100);
          const pct45 = Math.min(100, (row.clearance45Mm / maxClearance) * 100);
          const pctV32 = Math.min(100, (row.clearanceV32At40Mm / maxClearance) * 100);
          const survPct45 = Math.min(100, (row.survivors45 / 30) * 100);

          return (
            <div
              key={row.fdi}
              className="glass-panel-sm"
              style={{
                padding: '12px 14px',
                display: 'grid',
                gridTemplateColumns: 'minmax(160px, 0.95fr) minmax(240px, 1.8fr) auto',
                alignItems: 'center',
                gap: 14
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                  <span className="mono" style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--text-primary)' }}>
                    FDI {row.fdi}
                  </span>
                  {row.unlocked45 ? (
                    <span className="status-badge emerald" style={{ padding: '2px 7px', fontSize: 9.5 }}>
                      <CheckCircle2 size={10} /> {row.survivors45} SURVIVORS
                    </span>
                  ) : (
                    <span className="status-badge amber" style={{ padding: '2px 7px', fontSize: 9.5 }}>
                      <XCircle size={10} /> 9 mm BURR ISOLATED
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>{row.toothName}</div>
              </div>

              {metricView === 'clearance' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {/* 40.0 mm v3.1 bar */}
                  <div style={{ display: 'grid', gridTemplateColumns: '74px 1fr 64px', alignItems: 'center', gap: 8 }}>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--crimson)' }}>40 mm v3.1</span>
                    <div
                      style={{
                        position: 'relative',
                        height: 7,
                        borderRadius: 999,
                        background: 'var(--border-subtle)'
                      }}
                    >
                      <div
                        title="1.000 mm immutable floor"
                        style={{
                          position: 'absolute',
                          left: `${floorPct}%`,
                          top: -3,
                          bottom: -3,
                          width: 1.5,
                          background: 'var(--amber)',
                          zIndex: 2
                        }}
                      />
                      <div
                        style={{
                          width: `${Math.max(4, pct40)}%`,
                          height: '100%',
                          borderRadius: 999,
                          background: 'var(--crimson)'
                        }}
                      />
                    </div>
                    <span className="mono" style={{ fontSize: 10.5, color: 'var(--crimson)', textAlign: 'right' }}>
                      {row.clearance40Mm.toFixed(3)} mm
                    </span>
                  </div>

                  {/* 45.0 mm Non-Clinical Diagnostic bar */}
                  <div style={{ display: 'grid', gridTemplateColumns: '74px 1fr 64px', alignItems: 'center', gap: 8 }}>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--amber)' }}>45 mm Diag</span>
                    <div
                      style={{
                        position: 'relative',
                        height: 7,
                        borderRadius: 999,
                        background: 'var(--border-subtle)'
                      }}
                    >
                      <div
                        title="1.000 mm immutable floor"
                        style={{
                          position: 'absolute',
                          left: `${floorPct}%`,
                          top: -3,
                          bottom: -3,
                          width: 1.5,
                          background: 'var(--amber)',
                          zIndex: 2
                        }}
                      />
                      <div
                        style={{
                          width: `${pct45}%`,
                          height: '100%',
                          borderRadius: 999,
                          background: row.unlocked45 ? 'var(--emerald)' : 'var(--amber)'
                        }}
                      />
                    </div>
                    <span
                      className="mono"
                      style={{
                        fontSize: 10.5,
                        color: row.unlocked45 ? 'var(--emerald)' : 'var(--amber)',
                        textAlign: 'right',
                        fontWeight: 700
                      }}
                    >
                      {row.clearance45Mm.toFixed(3)} mm
                    </span>
                  </div>

                  {/* 40.0 mm v3.2 Frustum bar */}
                  <div style={{ display: 'grid', gridTemplateColumns: '74px 1fr 64px', alignItems: 'center', gap: 8 }}>
                    <span className="mono" style={{ fontSize: 10, color: 'var(--cyan)' }}>40 mm v3.2</span>
                    <div
                      style={{
                        position: 'relative',
                        height: 7,
                        borderRadius: 999,
                        background: 'var(--border-subtle)'
                      }}
                    >
                      <div
                        title="1.000 mm immutable floor"
                        style={{
                          position: 'absolute',
                          left: `${floorPct}%`,
                          top: -3,
                          bottom: -3,
                          width: 1.5,
                          background: 'var(--amber)',
                          zIndex: 2
                        }}
                      />
                      <div
                        style={{
                          width: `${pctV32}%`,
                          height: '100%',
                          borderRadius: 999,
                          background: 'var(--cyan)'
                        }}
                      />
                    </div>
                    <span
                      className="mono"
                      style={{
                        fontSize: 10.5,
                        color: 'var(--cyan)',
                        textAlign: 'right',
                        fontWeight: 700
                      }}
                    >
                      {row.clearanceV32At40Mm.toFixed(3)} mm
                    </span>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-secondary)' }}>
                    <span className="mono" style={{ color: 'var(--crimson)' }}>
                      40 mm v3.1: {row.survivors40} / 55
                    </span>
                    <ArrowRight size={12} style={{ color: 'var(--text-muted)' }} />
                    <span className="mono" style={{ color: row.unlocked45 ? 'var(--emerald)' : 'var(--amber)', fontWeight: 700 }}>
                      45 mm: {row.survivors45 > 0 ? `${row.survivors45} PASS` : row.corridor45}
                    </span>
                  </div>
                  <div
                    style={{
                      height: 9,
                      borderRadius: 999,
                      background: 'var(--border-subtle)',
                      overflow: 'hidden'
                    }}
                  >
                    <div
                      style={{
                        width: `${row.survivors45 > 0 ? Math.max(8, survPct45) : 18}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: row.unlocked45 ? 'var(--emerald)' : 'var(--amber)'
                      }}
                    />
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{row.note45}</div>
                </div>
              )}

              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className={`btn-ghost ${activePresetId === row.preset40 ? 'active-toggle' : ''}`}
                  style={{
                    padding: '6px 9px',
                    fontSize: 11,
                    whiteSpace: 'nowrap',
                    borderColor: 'var(--crimson)'
                  }}
                  onClick={() =>
                    onInspectPreset(row.preset40, {
                      hardwareProfile: 'v31_frozen',
                      burrLengthMm: 7,
                      jawOpeningMm: 40
                    })
                  }
                  title={`Inspect FDI ${row.fdi} at 40.0 mm fail-closed refusal (${row.preset40})`}
                >
                  40 mm
                </button>
                <button
                  type="button"
                  className={`btn-ghost ${activePresetId === row.preset45 ? 'active-toggle' : ''}`}
                  style={{
                    padding: '6px 10px',
                    fontSize: 11,
                    whiteSpace: 'nowrap',
                    borderColor: row.unlocked45 ? 'var(--emerald)' : 'var(--amber)'
                  }}
                  onClick={() =>
                    onInspectPreset(row.preset45, {
                      hardwareProfile: 'v31_frozen',
                      burrLengthMm: 7,
                      jawOpeningMm: 45
                    })
                  }
                  title={`Inspect FDI ${row.fdi} non-clinical 45.0 mm sensitivity pose (${row.preset45})`}
                >
                  45 mm <ArrowRight size={11} />
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{
                    padding: '6px 9px',
                    fontSize: 11,
                    whiteSpace: 'nowrap',
                    borderColor: 'var(--cyan)'
                  }}
                  onClick={() =>
                    onInspectPreset(row.preset40, {
                      hardwareProfile: 'v32_frustum',
                      burrLengthMm: row.v32BurrMm,
                      jawOpeningMm: 40
                    })
                  }
                  title={`Morph FDI ${row.fdi} to v3.2 Tapered Frustum + ${row.v32BurrMm} mm tool at 40.0 mm hard clinical cap`}
                >
                  v3.2
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Legend Footer */}
      <div
        className="mono"
        style={{
          marginTop: 12,
          fontSize: 10.5,
          color: 'var(--text-muted)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: 10
        }}
      >
        <span>│ Amber vertical tick = 1.000 mm immutable C++ collision guard floor</span>
        <span>Synthetic Engineering Geometry Study Only · Hard Clinical Opening Cap = 40.0 mm</span>
      </div>
    </div>
  );
};

export default OpeningImpactComparator;

import React, { useEffect, useState } from 'react';
import { Printer, X, ShieldCheck, FileText, Download, Check } from 'lucide-react';
import {
  ARCHITECTURE_NODES,
  COMMISSIONING_STAGES,
  CORE_MATH,
  HARDWARE_PROFILES,
  ICEBERG_METRICS,
  STUDY_TEETH_DATA,
  findScenarioPreset
} from '../data/dentobotData';

export interface ExecutiveHandoutProps {
  onClose: () => void;
  activePresetId?: string;
  activeMode?: string;
  printOnly?: boolean;
}

// Pure FIPS 180-4 SHA-256 implementation so reproducible session proofs work offline & under file://
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

function rotr32(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function sha256HexSync(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr32(w[i - 15], 7) ^ rotr32(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr32(w[i - 2], 17) ^ rotr32(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

export const ExecutiveHandout: React.FC<ExecutiveHandoutProps> = ({
  onClose,
  activePresetId = 'fdi_31',
  activeMode = 'keynote',
  printOnly = false
}) => {
  const [proofSavedHash, setProofSavedHash] = useState<string | null>(null);

  useEffect(() => {
    if (printOnly) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, printOnly]);

  const handlePrint = () => {
    window.print();
  };

  const handleExportSessionProof = () => {
    const preset = findScenarioPreset(activePresetId);
    const payloadCore = {
      schema: 'dentobot.glassbox.reproducible_session_proof.v4',
      version: 'DentoBot Glass-Box v4',
      checkout: 'lab-v0.3.3-testing6 (e60d54d19)',
      goldenBaseline: 'lab-v0.3.2 (7dcb1ee5)',
      primaryUrdfProfile: CORE_MATH.primary_active_profile_id,
      commercialToolProfilesMm: [7, 10, 12, 15, 18],
      hardClinicalOpeningCapMm: 40.0,
      coDesignProfiles: HARDWARE_PROFILES.map((p) => ({
        id: p.id,
        urdfProfileId: p.urdfProfileId,
        spindleDiameterMm: +(p.spindleRadiusStudio * 200).toFixed(2)
      })),
      immutableSafetyFloorMm: 1.0,
      monteCarloSeed: CORE_MATH.motion_planning.error_budget_w86.monte_carlo_seed,
      monteCarloSamples: CORE_MATH.motion_planning.error_budget_w86.monte_carlo_samples,
      activeSession: {
        mode: activeMode,
        presetId: preset.id,
        fdi: preset.fdi,
        jawOpeningMm: preset.jawOpeningMm,
        minClearanceMm: preset.minClearanceMm,
        deficitMm: preset.deficitMm,
        verdict: preset.verdict,
        receiptId: preset.receiptId
      },
      sixToothParityMatrix: STUDY_TEETH_DATA.map((t) => ({
        fdi: t.fdi,
        burrLengthMm: t.burrLengthMm,
        leverArmMm: t.leverArmMm,
        verdict40: t.verdict40,
        w744Pass45: t.w744Pass,
        w744MinClearanceMm: t.w744MinClearanceMm
      }))
    };

    const canonicalJson = JSON.stringify(payloadCore, null, 2);
    const digestSha256 = sha256HexSync(canonicalJson);
    const signedBundle = {
      ...payloadCore,
      sha256Digest: digestSha256
    };

    const blob = new Blob([JSON.stringify(signedBundle, null, 2)], {
      type: 'application/json;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dentobot-v4-session-proof-${digestSha256.slice(0, 12)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setProofSavedHash(digestSha256.slice(0, 12));
  };

  return (
    <div
      className="handout-print-root"
      role={printOnly ? undefined : 'dialog'}
      aria-modal={printOnly ? undefined : 'true'}
      aria-label={printOnly ? undefined : 'Prof. Nirav Executive Handout Print Preview'}
    >
      {/* Screen-only Preview Header Toolbar */}
      {!printOnly && (
        <div className="handout-toolbar no-print">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 9,
                background: 'rgba(56, 189, 248, 0.16)',
                border: '1px solid rgba(56, 189, 248, 0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#38BDF8'
              }}
            >
              <FileText size={16} />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#F8FAFC' }}>
                Prof. Nirav Executive Handout · DentoBot Glass-Box v4 (2-Page PDF Brief)
              </div>
              <div className="mono" style={{ fontSize: 11, color: '#94A3B8' }}>
                Optimized for US Letter / A4 · Click Print → Destination: Save as PDF
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn-ghost"
              style={{
                padding: '8px 13px',
                fontSize: 12,
                background: 'rgba(15, 23, 42, 0.88)',
                color: '#E2E8F0',
                borderColor: 'rgba(52, 211, 153, 0.45)'
              }}
              onClick={handleExportSessionProof}
              title="Download deterministic zero-PII JSON session receipt signed with SHA-256"
            >
              {proofSavedHash ? <Check size={14} color="#34D399" /> : <Download size={14} color="#34D399" />}
              {proofSavedHash ? `SHA-256 ${proofSavedHash}…` : 'Session Proof (.json)'}
            </button>
            <button
              type="button"
              className="btn-primary"
              style={{ padding: '8px 16px', fontSize: 13 }}
              onClick={handlePrint}
            >
              <Printer size={15} />
              Print / Save as PDF
            </button>
            <button
              type="button"
              className="btn-ghost"
              style={{
                padding: '8px 12px',
                fontSize: 13,
                background: 'rgba(15, 23, 42, 0.88)',
                color: '#E2E8F0',
                borderColor: 'rgba(148, 163, 184, 0.32)'
              }}
              onClick={onClose}
            >
              <X size={15} />
              Close
            </button>
          </div>
        </div>
      )}

      {/* Printable 2-Page Sheet Stack */}
      <div className="handout-pages-container">
        {/* ======================== PAGE 1 ======================== */}
        <article className="handout-page handout-page-break">
          <header className="handout-header">
            <div>
              <div className="handout-kicker">DENTOBOT GLASS-BOX v4 · TECHNICAL MATH &amp; KINEMATICS BRIEF</div>
              <h1 className="handout-title">
                Verified Physical Accuracy Bounds &amp; Fail-Closed Surgical Robotics Architecture
              </h1>
              <div className="handout-subtitle">
                Active PoC: <span className="mono">3D Slicer 5.10 + slicer_ros2</span> · Release{' '}
                <span className="mono">lab-v0.3.3-testing6 (e60d54d19)</span> · Tools{' '}
                <span className="mono">7 / 10 / 12 / 15 / 18 mm</span>
              </div>
            </div>
            <div className="handout-status-pill">
              <ShieldCheck size={14} />
              <span>SIMBUS VERIFIED · STEP10B=False BUILD LOCK</span>
            </div>
          </header>

          {/* Section 1: Verified Physical Bounds */}
          <section className="handout-section">
            <h2 className="handout-h2">1. Verified Physical Accuracy &amp; Safety Bounds (SimBus / Host)</h2>
            <div className="handout-metrics-grid">
              {ICEBERG_METRICS.map((m) => (
                <div key={m.id} className="handout-metric-box">
                  <div className="handout-metric-val mono">
                    {m.prefix ?? ''}
                    {m.decimals ? m.value.toFixed(m.decimals) : m.value.toLocaleString('en-US')}
                    {m.suffix ?? ''}
                  </div>
                  <div className="handout-metric-label">{m.label}</div>
                  <div className="handout-metric-sub">{m.sublabel}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Section 2: Fail-Closed Refusal & Non-Clinical Boundary */}
          <section className="handout-section">
            <h2 className="handout-h2">
              2. Fail-Closed Home-Pose Graze Proof &amp; Commercial Tool Profile Parity
            </h2>
            <div className="handout-two-col">
              <div className="handout-callout handout-callout-crimson">
                <div className="handout-callout-title">Hard Clinical Opening Cap (40.0 mm) — FDI 31 Home Graze</div>
                <p>
                  In synthetic engineering benchmark <span className="mono">V31-STEP6-PASS-31-20261126T113115Z</span>,
                  the v3.1 spindle housing <strong>grazed <span className="mono">lip_slab</span> by 0.088 mm</strong> at
                  Home (16.2 mm standoff — 2 bisection steps into the lip tunnel; 0.912 mm clearance vs the immutable{' '}
                  <strong>1.000 mm</strong> floor), while <strong>PE/EN/TG stayed +7.93 to +9.89 mm clear</strong>.
                </p>
                <ul>
                  <li>
                    Motion refused fail-closed (<strong>0.00 mm</strong> executed) rather than relaxing the 1.000 mm floor.
                  </li>
                  <li>
                    <strong>Synthetic engineering study only</strong> — zero clinical reachability claims (dentist trajectories pending).
                  </li>
                </ul>
              </div>

              <div className="handout-callout handout-callout-emerald">
                <div className="handout-callout-title">
                  5/5 Commercial Tool Profiles &amp; Post-Registration Drift Gate
                </div>
                <p>
                  Immutable commercial tool catalogue covers <strong>7 / 10 / 12 / 15 / 18 mm</strong> profiles with{' '}
                  <strong>&lt; 0.001 mm</strong> MoveIt2 <span className="mono">/compute_fk</span> parity (
                  <span className="mono">&lt;= 7.7e-8 mm</span>) and ~5.5 s automated switching:
                </p>
                <ul>
                  <li>
                    <strong>Template DEFAULT OFF</strong> (<span className="mono">4A → 5C → 6</span>) + 3D opened-jaw fiducials (<strong>&lt;= 0.027 mm</strong>).
                  </li>
                  <li>
                    <strong>Post-reg replanning:</strong> auto-refuses <strong>&gt; 1.00 mm</strong> implied-opening drift; 75/75 live stress pass (85 min).
                  </li>
                </ul>
              </div>
            </div>
          </section>

          {/* Section 3: Synthetic Engineering Geometry Study */}
          <section className="handout-section">
            <h2 className="handout-h2">
              3. Synthetic Engineering Geometry Benchmarks (MoveIt2 FK &lt;= 7.7e-8 mm · Not Clinical Validation)
            </h2>
            <table className="handout-table">
              <thead>
                <tr>
                  <th style={{ width: '13%' }}>FDI Tooth</th>
                  <th style={{ width: '14%' }}>Tool / Lever</th>
                  <th style={{ width: '36%' }}>40.0 mm Hard Cap (Synthetic Benchmark)</th>
                  <th style={{ width: '37%' }}>Non-Clinical Diagnostic / Scope Note</th>
                </tr>
              </thead>
              <tbody>
                {STUDY_TEETH_DATA.map((t) => (
                  <tr key={t.fdi}>
                    <td>
                      <strong className="mono">FDI {t.fdi}</strong>
                      <div style={{ fontSize: 8.5, color: '#475569' }}>{t.label}</div>
                    </td>
                    <td className="mono">
                      {t.burrLengthMm.toFixed(1)} mm
                      <br />
                      {t.leverArmMm.toFixed(1)} mm arm
                    </td>
                    <td>{t.mechanism40}</td>
                    <td>
                      <strong style={{ color: t.w744Pass ? '#047857' : '#b45309' }}>
                        {t.w744Pass ? 'PASS / UNLOCK: ' : 'DIAGNOSED: '}
                      </strong>
                      {t.w744Study45}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <footer className="handout-footer">
            <span>DentoBot Glass-Box v4 · Page 1 of 2</span>
            <span className="mono">golden-v4-six-tooth-step5C.dentocase (88.5 MB · SHA-256 bac4a808…)</span>
          </footer>
        </article>

        {/* ======================== PAGE 2 ======================== */}
        <article className="handout-page">
          <header className="handout-header handout-header-compact">
            <div>
              <div className="handout-kicker">DENTOBOT GLASS-BOX v4 · ARCHITECTURE &amp; COMMISSIONING</div>
              <h1 className="handout-title" style={{ fontSize: 17 }}>
                Fail-Closed Multi-Process Architecture &amp; Frozen C0–C11 Hardware Readiness Ladder
              </h1>
            </div>
            <div className="handout-status-pill">
              <span>Active PoC: 3D Slicer 5.10 + ROS 2 · SimBus Verified</span>
            </div>
          </header>

          {/* Section 4: Architecture Summary */}
          <section className="handout-section">
            <h2 className="handout-h2">4. Active PoC Runtime vs Isolated Parallel Prototype Architecture</h2>
            <div className="handout-arch-grid">
              {ARCHITECTURE_NODES.map((node) => (
                <div key={node.id} className="handout-arch-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 }}>
                    <strong style={{ fontSize: 10.5, color: '#0f172a' }}>{node.title}</strong>
                    <span className="mono" style={{ fontSize: 8.5, color: '#0369a1', fontWeight: 700 }}>
                      {node.badge}
                    </span>
                  </div>
                  <div className="mono" style={{ fontSize: 8.5, color: '#64748b', marginBottom: 3 }}>
                    {node.subtitle} · {node.latency}
                  </div>
                  <div style={{ fontSize: 9.0, color: '#1e293b', lineHeight: 1.38, marginBottom: 2 }}>
                    <strong>Fail-Closed Contract:</strong> {node.failClosedContract}
                  </div>
                  <div style={{ fontSize: 8.6, color: '#334155', lineHeight: 1.36 }}>
                    <strong>Evidence:</strong> {node.verifiedEvidence}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Section 5: C0-C11 Commissioning Status */}
          <section className="handout-section">
            <h2 className="handout-h2">
              5. C0–C11 Commissioning Ladder (Software-Verified on SimBus · Physical Bench Commissioning Pending)
            </h2>
            <table className="handout-table handout-table-compact">
              <thead>
                <tr>
                  <th style={{ width: '8%' }}>Stage</th>
                  <th style={{ width: '18%' }}>Gate Name</th>
                  <th style={{ width: '58%' }}>Verification Requirement &amp; Bench Evidence</th>
                  <th style={{ width: '16%' }}>Expiry Policy</th>
                </tr>
              </thead>
              <tbody>
                {COMMISSIONING_STAGES.map((st) => (
                  <tr key={st.code}>
                    <td className="mono" style={{ fontWeight: 700 }}>{st.code}</td>
                    <td style={{ fontWeight: 600 }}>{st.name}</td>
                    <td>{st.gateSummary}</td>
                    <td className="mono" style={{ color: st.powerCycleExpires ? '#b45309' : '#0f766e', fontWeight: 600 }}>
                      {st.powerCycleExpires ? 'Power-Cycle Exp.' : '≤ 7d SHA-256'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Section 6: Closing Thesis */}
          <section className="handout-section" style={{ marginTop: 'auto' }}>
            <div className="handout-thesis-box">
              <div className="handout-kicker" style={{ color: '#0369a1', marginBottom: 3 }}>
                VERIFICATION BOUNDARY · DENTOBOT GLASS-BOX v4
              </div>
              <div style={{ fontSize: 12.2, fontWeight: 700, color: '#0f172a', marginBottom: 3 }}>
                “Every kinematic, registration, swept-guard, and error-budget bound is interactively verifiable offline.”
              </div>
              <div style={{ fontSize: 9.0, color: '#334155', lineHeight: 1.42 }}>
                Scoped parity receipts: MoveIt2 /compute_fk &lt;= 7.7e-8 mm across 5/5 tool profiles (7–18 mm), C++ FCL
                ~1e-14 mm, 3-PID reload 1.4e-14 mm. Software-verified on SimBus; physical bench commissioning &amp;
                dentist-defined clinical trajectories remain explicitly pending (STEP10B=False locked in build).
              </div>
            </div>
          </section>

          <footer className="handout-footer">
            <span>DentoBot Glass-Box v4 · Page 2 of 2</span>
            <span className="mono">Baseline: lab-v0.3.2 (7dcb1ee5) · Current: lab-v0.3.3-testing6 (e60d54d19)</span>
          </footer>
        </article>
      </div>
    </div>
  );
};

export default ExecutiveHandout;

import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  GitCompareArrows,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  W86_MONTE_CARLO_DEFAULT_SAMPLES,
  W86_MONTE_CARLO_DEFAULT_SEED,
  computeW86SensitivityTornado,
  runW86MonteCarlo,
  type W86ErrorBudgetInput,
  type W86ErrorBudgetResult,
  type W86HistogramBin,
  type W86MonteCarloResult,
  type W86SensitivityParamKey,
  type W86SensitivityTornadoResult,
} from './mathUtils';

export interface TornadoMonteCarloPanelProps {
  input: W86ErrorBudgetInput;
  budget: W86ErrorBudgetResult;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generates a print-ready, light-background IEEE/ASME journal-grade two-panel vector SVG
 * containing Panel (a) OAT Sensitivity Tornado and Panel (b) 2,000-Sample Monte Carlo Distribution.
 */
function buildIeeePublicationSvg(
  input: W86ErrorBudgetInput,
  tornado: W86SensitivityTornadoResult,
  mc: W86MonteCarloResult,
  mcV32: W86MonteCarloResult | null,
): string {
  const W = 1160;
  const H = 485;
  const fdi = input.preset.fdi;
  const label = input.preset.label;

  // Panel (a): Tornado geometry
  const p1X = 185;
  const p1Y = 98;
  const p1W = 305;
  const p1H = 290;
  const tMin = tornado.minAxisMm;
  const tMax = tornado.maxAxisMm;
  const tToX = (v: number) => p1X + ((v - tMin) / Math.max(1e-6, tMax - tMin)) * p1W;
  const baseX = tToX(tornado.baselineRssTipErrorMm);
  const limitTornadoX = tToX(1.0);

  const tornadoRowsSvg = tornado.bars
    .map((bar, idx) => {
      const rowH = p1H / tornado.bars.length;
      const cy = p1Y + idx * rowH + rowH * 0.5;
      const barH = Math.max(16, rowH * 0.54);
      const yTop = cy - barH * 0.5;
      const xImp = tToX(bar.improvedTipErrorMm);
      const xDeg = tToX(bar.degradedTipErrorMm);
      const leftW = Math.max(1, baseX - xImp);
      const rightW = Math.max(1, xDeg - baseX);
      return `
        <g>
          <text x="${p1X - 10}" y="${cy + 4}" text-anchor="end" font-size="11" font-weight="600" fill="#0F172A">${escapeXml(`#${idx + 1} ${bar.shortLabel}`)}</text>
          <rect x="${xImp.toFixed(1)}" y="${yTop.toFixed(1)}" width="${leftW.toFixed(1)}" height="${barH.toFixed(1)}" fill="#0F766E" rx="2"/>
          <rect x="${baseX.toFixed(1)}" y="${yTop.toFixed(1)}" width="${rightW.toFixed(1)}" height="${barH.toFixed(1)}" fill="#BE123C" rx="2"/>
          <text x="${(p1X + p1W + 8).toFixed(1)}" y="${cy + 4}" text-anchor="start" font-size="10.5" font-family="Consolas, monospace" fill="#1E293B">${escapeXml(`Δ${bar.swingMm.toFixed(3)} mm (${bar.varianceSharePct.toFixed(1)}%)`)}</text>
        </g>`;
    })
    .join('\n');

  const tTicks = [0, 0.25, 0.5, 0.75, 1.0].map((frac) => tMin + frac * (tMax - tMin));
  const tTicksSvg = tTicks
    .map((tv) => {
      const tx = tToX(tv);
      return `
        <line x1="${tx.toFixed(1)}" y1="${p1Y}" x2="${tx.toFixed(1)}" y2="${p1Y + p1H}" stroke="#E2E8F0" stroke-width="1"/>
        <text x="${tx.toFixed(1)}" y="${p1Y + p1H + 16}" text-anchor="middle" font-size="10" font-family="Consolas, monospace" fill="#334155">${tv.toFixed(2)}</text>`;
    })
    .join('\n');

  // Panel (b): Monte Carlo Histogram geometry
  const p2X = 680;
  const p2Y = 98;
  const p2W = 445;
  const p2H = 290;
  const [mMin, mMax] = mc.tipAxisRange;
  const mToX = (v: number) => p2X + ((v - mMin) / Math.max(1e-6, mMax - mMin)) * p2W;
  const maxBinFrac = Math.max(
    0.02,
    ...mc.tipHistogram.map((b) => b.fraction),
    ...(mcV32 ? mcV32.tipHistogram.map((b) => b.fraction) : [0]),
  );
  const yMaxFrac = maxBinFrac * 1.18;
  const mToY = (frac: number) => p2Y + p2H - (frac / yMaxFrac) * p2H;

  const mcBarsSvg = mc.tipHistogram
    .map((bin) => {
      const bx0 = mToX(bin.x0);
      const bx1 = mToX(bin.x1);
      const bw = Math.max(1.5, bx1 - bx0 - 1.2);
      const by = mToY(bin.fraction);
      const bh = p2Y + p2H - by;
      const fill = bin.isBreachBin ? '#BE123C' : '#0284C7';
      return `<rect x="${(bx0 + 0.6).toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, bh).toFixed(1)}" fill="${fill}" fill-opacity="0.82"/>`;
    })
    .join('\n');

  let v32PathSvg = '';
  if (mcV32) {
    const pts: string[] = [];
    mcV32.tipHistogram.forEach((b, idx) => {
      const x0 = mToX(b.x0);
      const x1 = mToX(b.x1);
      const y = mToY(b.fraction);
      if (idx === 0) pts.push(`M ${x0.toFixed(1)} ${(p2Y + p2H).toFixed(1)}`);
      pts.push(`L ${x0.toFixed(1)} ${y.toFixed(1)} L ${x1.toFixed(1)} ${y.toFixed(1)}`);
      if (idx === mcV32.tipHistogram.length - 1) {
        pts.push(`L ${x1.toFixed(1)} ${(p2Y + p2H).toFixed(1)}`);
      }
    });
    v32PathSvg = `<path d="${pts.join(' ')}" fill="none" stroke="#0F766E" stroke-width="2" stroke-dasharray="5 3"/>`;
  }

  const mTicks = [0, 0.25, 0.5, 0.75, 1.0].map((frac) => mMin + frac * (mMax - mMin));
  const mTicksSvg = mTicks
    .map((mv) => {
      const mx = mToX(mv);
      return `
        <line x1="${mx.toFixed(1)}" y1="${p2Y}" x2="${mx.toFixed(1)}" y2="${p2Y + p2H}" stroke="#E2E8F0" stroke-width="1"/>
        <text x="${mx.toFixed(1)}" y="${p2Y + p2H + 16}" text-anchor="middle" font-size="10" font-family="Consolas, monospace" fill="#334155">${mv.toFixed(2)}</text>`;
    })
    .join('\n');

  const limitMcX = mToX(1.0);
  const p50X = mToX(mc.p50TipErrorMm);
  const p95X = mToX(mc.p95TipErrorMm);
  const p99X = mToX(mc.p99TipErrorMm);

  const paramLine = `F=${input.cuttingForceN.toFixed(1)} N | EI=${(input.beamEiNMm2 / 1e7).toFixed(2)}×10⁷ N·mm² | Δq_rev=±${input.servoBacklashDeg.toFixed(2)}° | Δq_pris=±${input.sliderBacklashMm.toFixed(3)} mm | Slip=±${input.headmountSlipTransMm.toFixed(2)} mm | Overhang=${input.burrOverhangMm.toFixed(1)} mm | TRE=${input.registrationTreMm.toFixed(2)} mm`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#FFFFFF"/>
  <text x="24" y="30" font-family="Georgia, 'Times New Roman', serif" font-size="17" font-weight="700" fill="#0F172A">${escapeXml(`DentoBot v3.1 W8.6 Sensitivity & Monte Carlo Error Budget — FDI ${fdi} (${label})`)}</text>
  <text x="24" y="49" font-family="Consolas, monospace" font-size="10.5" fill="#475569">${escapeXml(paramLine)}</text>

  <!-- Panel (a): OAT Sensitivity Tornado -->
  <text x="24" y="80" font-family="Helvetica, Arial, sans-serif" font-size="13" font-weight="700" fill="#0F172A">(a) OAT Sensitivity Tornado (±50% Around Nominal Operating Point)</text>
  <rect x="${p1X}" y="${p1Y}" width="${p1W}" height="${p1H}" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>
  ${tTicksSvg}
  ${tornadoRowsSvg}
  <line x1="${baseX.toFixed(1)}" y1="${p1Y - 6}" x2="${baseX.toFixed(1)}" y2="${p1Y + p1H}" stroke="#0F172A" stroke-width="1.5" stroke-dasharray="4 3"/>
  <text x="${baseX.toFixed(1)}" y="${p1Y - 10}" text-anchor="middle" font-size="9.5" font-family="Consolas, monospace" font-weight="700" fill="#0F172A">RSS ${tornado.baselineRssTipErrorMm.toFixed(3)} mm</text>
  ${
    limitTornadoX >= p1X && limitTornadoX <= p1X + p1W
      ? `<line x1="${limitTornadoX.toFixed(1)}" y1="${p1Y}" x2="${limitTornadoX.toFixed(1)}" y2="${p1Y + p1H}" stroke="#BE123C" stroke-width="1.4" stroke-dasharray="3 3"/>
         <text x="${(limitTornadoX + 3).toFixed(1)}" y="${p1Y + 12}" font-size="9" font-family="Consolas, monospace" fill="#BE123C">1.000 mm</text>`
      : ''
  }
  <text x="${(p1X + p1W * 0.5).toFixed(1)}" y="${p1Y + p1H + 34}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="11" font-weight="600" fill="#1E293B">Combined RSS Tip Error [mm]</text>

  <!-- Tornado Legend -->
  <rect x="${p1X}" y="${H - 34}" width="11" height="11" fill="#0F766E" rx="2"/>
  <text x="${p1X + 16}" y="${H - 25}" font-family="Helvetica, Arial, sans-serif" font-size="10" fill="#334155">Tighter Hardware (0.5× tol / 1.5× EI)</text>
  <rect x="${p1X + 215}" y="${H - 34}" width="11" height="11" fill="#BE123C" rx="2"/>
  <text x="${p1X + 231}" y="${H - 25}" font-family="Helvetica, Arial, sans-serif" font-size="10" fill="#334155">Degraded (1.5× tol / 0.5× EI)</text>

  <!-- Panel (b): 2,000-Sample Monte Carlo Histogram -->
  <text x="640" y="80" font-family="Helvetica, Arial, sans-serif" font-size="13" font-weight="700" fill="#0F172A">${escapeXml(`(b) Deterministic Monte Carlo Tip-Error Distribution (N=${mc.sampleCount}, seed=${mc.seed})`)}</text>
  <rect x="${p2X}" y="${p2Y}" width="${p2W}" height="${p2H}" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1"/>
  ${mTicksSvg}
  ${
    limitMcX >= p2X && limitMcX <= p2X + p2W
      ? `<rect x="${limitMcX.toFixed(1)}" y="${p2Y}" width="${Math.max(0, p2X + p2W - limitMcX).toFixed(1)}" height="${p2H}" fill="#BE123C" fill-opacity="0.07"/>`
      : ''
  }
  ${mcBarsSvg}
  ${v32PathSvg}
  <line x1="${p50X.toFixed(1)}" y1="${p2Y}" x2="${p50X.toFixed(1)}" y2="${p2Y + p2H}" stroke="#0369A1" stroke-width="1.5" stroke-dasharray="4 2"/>
  <line x1="${p95X.toFixed(1)}" y1="${p2Y}" x2="${p95X.toFixed(1)}" y2="${p2Y + p2H}" stroke="#B45309" stroke-width="1.5" stroke-dasharray="4 2"/>
  <line x1="${p99X.toFixed(1)}" y1="${p2Y}" x2="${p99X.toFixed(1)}" y2="${p2Y + p2H}" stroke="#7C2D12" stroke-width="1.4" stroke-dasharray="2 2"/>
  ${
    limitMcX >= p2X && limitMcX <= p2X + p2W
      ? `<line x1="${limitMcX.toFixed(1)}" y1="${p2Y}" x2="${limitMcX.toFixed(1)}" y2="${p2Y + p2H}" stroke="#BE123C" stroke-width="2"/>`
      : ''
  }
  <text x="${(p2X + p2W * 0.5).toFixed(1)}" y="${p2Y + p2H + 34}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="11" font-weight="600" fill="#1E293B">Total Tip Error [mm] (Safety Limit = 1.000 mm)</text>
  <text x="${p2X - 38}" y="${(p2Y + p2H * 0.5).toFixed(1)}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="11" font-weight="600" fill="#1E293B" transform="rotate(-90 ${p2X - 38} ${(p2Y + p2H * 0.5).toFixed(1)})">Relative Frequency</text>

  <!-- Summary Statistics Box -->
  <rect x="${p2X + p2W - 178}" y="${p2Y + 10}" width="168" height="106" fill="#FFFFFF" fill-opacity="0.94" stroke="#94A3B8" stroke-width="1" rx="4"/>
  <text x="${p2X + p2W - 170}" y="${p2Y + 26}" font-family="Consolas, monospace" font-size="10" font-weight="700" fill="#0F172A">MC SUMMARY (N=${mc.sampleCount})</text>
  <text x="${p2X + p2W - 170}" y="${p2Y + 42}" font-family="Consolas, monospace" font-size="10" fill="#0369A1">P50: ${mc.p50TipErrorMm.toFixed(3)} mm</text>
  <text x="${p2X + p2W - 170}" y="${p2Y + 57}" font-family="Consolas, monospace" font-size="10" fill="#B45309">P95: ${mc.p95TipErrorMm.toFixed(3)} mm</text>
  <text x="${p2X + p2W - 170}" y="${p2Y + 72}" font-family="Consolas, monospace" font-size="10" fill="#7C2D12">P99: ${mc.p99TipErrorMm.toFixed(3)} mm</text>
  <text x="${p2X + p2W - 170}" y="${p2Y + 89}" font-family="Consolas, monospace" font-size="10" font-weight="700" fill="#BE123C">P(&gt;1mm): ${(mc.tipErrorBreachProb * 100).toFixed(2)}%</text>
  <text x="${p2X + p2W - 170}" y="${p2Y + 105}" font-family="Consolas, monospace" font-size="10" fill="#334155">P(clr&lt;1): ${(mc.clearanceBreachProb * 100).toFixed(2)}%</text>

  <text x="680" y="${H - 25}" font-family="Consolas, monospace" font-size="9.5" fill="#64748B">DentoBot Glass-Box v4 · Calibration: ASSUMED_PLACEHOLDER_AWAITING_M03 · Deterministic Mulberry32</text>
</svg>`;
}

function buildMonteCarloCsv(
  input: W86ErrorBudgetInput,
  tornado: W86SensitivityTornadoResult,
  mc: W86MonteCarloResult,
): string {
  const lines: string[] = [
    `# DentoBot Glass-Box v4 W8.6 Monte Carlo & OAT Sensitivity Export`,
    `# Tooth: FDI ${input.preset.fdi} (${input.preset.label})`,
    `# Seed: ${mc.seed}, Samples: ${mc.sampleCount}, CalibrationStatus: ASSUMED_PLACEHOLDER_AWAITING_M03`,
    `# OperatingPoint: F=${input.cuttingForceN}N, EI=${input.beamEiNMm2}N*mm^2, ServoBacklash=${input.servoBacklashDeg}deg, SliderBacklash=${input.sliderBacklashMm}mm, HeadmountSlip=${input.headmountSlipTransMm}mm, BurrOverhang=${input.burrOverhangMm}mm, MesialTilt=${input.mesialTiltDeg}deg, TRE=${input.registrationTreMm}mm`,
    `# Percentiles(mm): P50=${mc.p50TipErrorMm.toFixed(6)}, P95=${mc.p95TipErrorMm.toFixed(6)}, P99=${mc.p99TipErrorMm.toFixed(6)}, P(tip_error>1.000mm)=${(mc.tipErrorBreachProb * 100).toFixed(4)}%, P(clearance<1.000mm)=${(mc.clearanceBreachProb * 100).toFixed(4)}%`,
    `# OAT_Tornado_Top3: ${tornado.bars
      .slice(0, 3)
      .map((b, i) => `${i + 1}.${b.key}=delta_${b.swingMm.toFixed(4)}mm(${b.varianceSharePct.toFixed(1)}%)`)
      .join('; ')}`,
    'trial,cutting_force_N,beam_EI_Nmm2,flexion_tip_mm,backlash_tip_mm,headmount_tip_mm,overhang_erosion_mm,registration_tre_mm,total_tip_error_mm,remaining_clearance_mm,tip_breach_gt_1mm,clearance_breach_lt_1mm',
  ];

  for (const t of mc.trials) {
    lines.push(
      [
        t.trial,
        t.cuttingForceN.toFixed(5),
        t.beamEiNMm2.toFixed(1),
        t.flexionTipMm.toFixed(6),
        t.backlashTipMm.toFixed(6),
        t.headmountTipMm.toFixed(6),
        t.overhangErosionMm.toFixed(6),
        t.registrationTreMm.toFixed(6),
        t.totalTipErrorMm.toFixed(6),
        t.remainingClearanceMm.toFixed(6),
        t.tipBreach ? 1 : 0,
        t.clearanceBreach ? 1 : 0,
      ].join(','),
    );
  }
  return lines.join('\n');
}

function buildLatexSummary(
  input: W86ErrorBudgetInput,
  tornado: W86SensitivityTornadoResult,
  mc: W86MonteCarloResult,
): string {
  const rows = tornado.bars
    .map(
      (b, idx) =>
        `${idx + 1} & ${b.label} & ${b.improvedTipErrorMm.toFixed(3)} & ${b.degradedTipErrorMm.toFixed(3)} & ${b.swingMm.toFixed(3)} & ${b.varianceSharePct.toFixed(1)}\\% \\\\`,
    )
    .join('\n    ');

  return `% DentoBot W8.6 Error Budget (FDI ${input.preset.fdi}, seed=${mc.seed}, N=${mc.sampleCount})
\\begin{table}[t]
  \\centering
  \\caption{W8.6 OAT Sensitivity Ranking and Monte Carlo Tip-Error Statistics (FDI ${input.preset.fdi}, $N=${mc.sampleCount}$, seed=${mc.seed}). MC: $P_{50}=${mc.p50TipErrorMm.toFixed(3)}$\\,mm, $P_{95}=${mc.p95TipErrorMm.toFixed(3)}$\\,mm, $P_{99}=${mc.p99TipErrorMm.toFixed(3)}$\\,mm, $P(\\text{err}>1.000\\,\\text{mm})=${(mc.tipErrorBreachProb * 100).toFixed(2)}\\%$.}
  \\begin{tabular}{rlrrrr}
    \\toprule
    Rank & Parameter ($0.5\\times$--$1.5\\times$) & Min (mm) & Max (mm) & $\\Delta$ Swing & Var. Share \\\\
    \\midrule
    ${rows}
    \\bottomrule
  \\end{tabular}
\\end{table}`;
}

export function TornadoMonteCarloPanel({
  input,
  budget,
}: TornadoMonteCarloPanelProps): React.ReactElement {
  const [seed, setSeed] = useState<number>(W86_MONTE_CARLO_DEFAULT_SEED);
  const [histMode, setHistMode] = useState<'tipError' | 'clearance'>('tipError');
  const [showV32Overlay, setShowV32Overlay] = useState<boolean>(false);
  const [hoveredBarKey, setHoveredBarKey] = useState<W86SensitivityParamKey | null>(null);
  const [hoveredBinIdx, setHoveredBinIdx] = useState<number | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);

  const tornado = useMemo(() => computeW86SensitivityTornado(input), [input]);
  const mc = useMemo(
    () => runW86MonteCarlo(input, seed, W86_MONTE_CARLO_DEFAULT_SAMPLES, 32),
    [input, seed],
  );

  // Improved v3.2 stiffer beam / tighter backlash overlay for visual co-design comparison
  const v32OverlayInput = useMemo<W86ErrorBudgetInput>(
    () => ({
      ...input,
      beamEiNMm2: Math.max(2.8e7, input.beamEiNMm2 * 1.85),
      servoBacklashDeg: Math.min(0.08, input.servoBacklashDeg * 0.55),
      sliderBacklashMm: Math.min(0.025, input.sliderBacklashMm * 0.5),
      burrOverhangMm: Math.max(7.0, input.burrOverhangMm - 1.5),
    }),
    [input],
  );

  const mcV32 = useMemo(
    () =>
      showV32Overlay
        ? runW86MonteCarlo(
            v32OverlayInput,
            seed,
            W86_MONTE_CARLO_DEFAULT_SAMPLES,
            32,
            mc.tipAxisRange,
            mc.clearanceAxisRange,
          )
        : null,
    [showV32Overlay, v32OverlayInput, seed, mc.tipAxisRange, mc.clearanceAxisRange],
  );

  const flashExport = (msg: string) => {
    setExportNote(msg);
    window.setTimeout(() => setExportNote((curr) => (curr === msg ? null : curr)), 2400);
  };

  const handleExportSvg = () => {
    const svg = buildIeeePublicationSvg(input, tornado, mc, mcV32);
    triggerFileDownload(
      svg,
      `dentobot-w86-fdi${input.preset.fdi}-seed${seed}.svg`,
      'image/svg+xml;charset=utf-8',
    );
    flashExport('Exported IEEE-ready SVG');
  };

  const handleExportCsv = () => {
    const csv = buildMonteCarloCsv(input, tornado, mc);
    triggerFileDownload(
      csv,
      `dentobot-w86-mc2000-fdi${input.preset.fdi}-seed${seed}.csv`,
      'text/csv;charset=utf-8',
    );
    flashExport('Exported 2,000-trial CSV');
  };

  const handleCopyLatex = async () => {
    const tex = buildLatexSummary(input, tornado, mc);
    try {
      await navigator.clipboard.writeText(tex);
      flashExport('Copied LaTeX table');
    } catch {
      triggerFileDownload(
        tex,
        `dentobot-w86-fdi${input.preset.fdi}-seed${seed}.tex`,
        'text/plain;charset=utf-8',
      );
      flashExport('Downloaded LaTeX .tex');
    }
  };

  // --- Tornado SVG Layout ---
  const tSvgW = 600;
  const tSvgH = 300;
  const tPadL = 148;
  const tPadR = 116;
  const tPadT = 28;
  const tPadB = 34;
  const tPlotW = tSvgW - tPadL - tPadR;
  const tPlotH = tSvgH - tPadT - tPadB;
  const tSpan = Math.max(1e-6, tornado.maxAxisMm - tornado.minAxisMm);
  const tToX = (v: number) => tPadL + ((v - tornado.minAxisMm) / tSpan) * tPlotW;
  const tBaseX = tToX(tornado.baselineRssTipErrorMm);
  const tLimitX = tToX(1.0);
  const tTicks = [0, 0.25, 0.5, 0.75, 1.0].map(
    (f) => tornado.minAxisMm + f * (tornado.maxAxisMm - tornado.minAxisMm),
  );

  const activeTornadoBar =
    tornado.bars.find((b) => b.key === hoveredBarKey) ?? tornado.bars[0];

  // --- Histogram SVG Layout ---
  const hSvgW = 600;
  const hSvgH = 300;
  const hPadL = 46;
  const hPadR = 18;
  const hPadT = 36;
  const hPadB = 36;
  const hPlotW = hSvgW - hPadL - hPadR;
  const hPlotH = hSvgH - hPadT - hPadB;

  const activeBins: W86HistogramBin[] =
    histMode === 'tipError' ? mc.tipHistogram : mc.clearanceHistogram;
  const overlayBins: W86HistogramBin[] | null = mcV32
    ? histMode === 'tipError'
      ? mcV32.tipHistogram
      : mcV32.clearanceHistogram
    : null;
  const [hMin, hMax] = histMode === 'tipError' ? mc.tipAxisRange : mc.clearanceAxisRange;
  const hToX = (v: number) => hPadL + ((v - hMin) / Math.max(1e-6, hMax - hMin)) * hPlotW;
  const maxBinFrac = Math.max(
    0.02,
    ...activeBins.map((b) => b.fraction),
    ...(overlayBins ? overlayBins.map((b) => b.fraction) : [0]),
  );
  const hYMax = maxBinFrac * 1.18;
  const hToY = (frac: number) => hPadT + hPlotH - (frac / hYMax) * hPlotH;
  const hTicks = [0, 0.25, 0.5, 0.75, 1.0].map((f) => hMin + f * (hMax - hMin));
  const hLimitX = hToX(1.0);

  const v32OverlayPath = useMemo(() => {
    if (!overlayBins || overlayBins.length === 0) return '';
    const cmds: string[] = [];
    overlayBins.forEach((b, idx) => {
      const x0 = hToX(b.x0);
      const x1 = hToX(b.x1);
      const y = hToY(b.fraction);
      if (idx === 0) cmds.push(`M ${x0.toFixed(1)} ${(hPadT + hPlotH).toFixed(1)}`);
      cmds.push(`L ${x0.toFixed(1)} ${y.toFixed(1)} L ${x1.toFixed(1)} ${y.toFixed(1)}`);
      if (idx === overlayBins.length - 1) {
        cmds.push(`L ${x1.toFixed(1)} ${(hPadT + hPlotH).toFixed(1)} Z`);
      }
    });
    return cmds.join(' ');
  }, [overlayBins, hMin, hMax, hYMax]);

  const activeBin = hoveredBinIdx !== null ? activeBins[hoveredBinIdx] ?? null : null;

  const breachPctTip = mc.tipErrorBreachProb * 100;
  const breachPctClr = mc.clearanceBreachProb * 100;

  return (
    <div className="dlab-card" style={{ borderColor: 'rgba(56, 189, 248, 0.28)' }}>
      {/* Header + 1-Click Publication Exports */}
      <div className="dlab-row-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <BarChart3 size={16} color="#38BDF8" />
            <h3 className="dlab-h3">
              W8.6 Publication Analytics — OAT Sensitivity Tornado &amp; 2,000-Sample Monte Carlo
            </h3>
            <span className="dlab-badge dlab-badge-info">
              seed={seed} · N={mc.sampleCount.toLocaleString()} · {mc.computeTimeMs.toFixed(1)} ms
            </span>
          </div>
          <p className="dlab-muted" style={{ fontSize: 12, marginTop: 4 }}>
            Deterministic Mulberry32 + Box–Muller Gaussian propagation across the real 6×5 URDF
            Jacobian for <strong style={{ color: 'var(--text-primary)' }}>FDI {input.preset.fdi}</strong> (RSS{' '}
            <span className="dlab-mono" style={{ color: 'var(--cyan)' }}>
              {budget.combinedRssTipErrorMm.toFixed(3)} mm
            </span>
            ).
          </p>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="dlab-btn dlab-btn-primary"
            onClick={handleExportSvg}
            title="Download clean light-background IEEE/ASME journal-ready vector SVG"
          >
            <Download size={13} /> IEEE SVG
          </button>
          <button
            type="button"
            className="dlab-btn dlab-btn-ghost"
            onClick={handleExportCsv}
            title="Download all 2,000 deterministic Monte Carlo trial rows as CSV"
          >
            <FileSpreadsheet size={13} /> Trial CSV
          </button>
          <button
            type="button"
            className="dlab-btn dlab-btn-ghost"
            onClick={handleCopyLatex}
            title="Copy IEEE booktabs LaTeX summary table"
          >
            {exportNote === 'Copied LaTeX table' ? <Check size={13} color="#34D399" /> : <Copy size={13} />}
            LaTeX
          </button>
          {exportNote && <span className="dlab-badge dlab-badge-pass">{exportNote}</span>}
        </div>
      </div>

      {/* Key Probabilistic KPI Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
          gap: 8,
          marginBottom: 14,
        }}
      >
        <div className="dlab-metric-tile">
          <span className="dlab-metric-label">MC Median (P50 Tip Error)</span>
          <span className="dlab-metric-val dlab-mono" style={{ fontSize: 15, color: '#38BDF8' }}>
            {mc.p50TipErrorMm.toFixed(3)} mm
          </span>
        </div>
        <div className="dlab-metric-tile">
          <span className="dlab-metric-label">95th Percentile (P95)</span>
          <span
            className="dlab-metric-val dlab-mono"
            style={{ fontSize: 15, color: mc.p95TipErrorMm <= 1.0 ? '#34D399' : '#F59E0B' }}
          >
            {mc.p95TipErrorMm.toFixed(3)} mm
          </span>
        </div>
        <div className="dlab-metric-tile">
          <span className="dlab-metric-label">99th Percentile (P99)</span>
          <span
            className="dlab-metric-val dlab-mono"
            style={{ fontSize: 15, color: mc.p99TipErrorMm <= 1.0 ? '#34D399' : '#FB7185' }}
          >
            {mc.p99TipErrorMm.toFixed(3)} mm
          </span>
        </div>
        <div
          className="dlab-metric-tile"
          style={{
            borderColor:
              breachPctTip === 0
                ? 'rgba(52, 211, 153, 0.35)'
                : breachPctTip <= 5
                  ? 'rgba(245, 158, 11, 0.45)'
                  : 'rgba(251, 113, 133, 0.5)',
          }}
        >
          <span className="dlab-metric-label">P(tip_error &gt; 1.000 mm)</span>
          <span
            className="dlab-metric-val dlab-mono"
            style={{
              fontSize: 15,
              color: breachPctTip === 0 ? '#34D399' : breachPctTip <= 5 ? '#F59E0B' : '#FB7185',
            }}
          >
            {breachPctTip.toFixed(2)}% ({mc.tipErrorBreachCount}/{mc.sampleCount})
          </span>
        </div>
        <div
          className="dlab-metric-tile"
          style={{
            borderColor:
              breachPctClr === 0 ? 'rgba(52, 211, 153, 0.3)' : 'rgba(251, 113, 133, 0.45)',
          }}
        >
          <span className="dlab-metric-label">P(clearance &lt; 1.000 mm)</span>
          <span
            className="dlab-metric-val dlab-mono"
            style={{ fontSize: 15, color: breachPctClr === 0 ? '#34D399' : '#FB7185' }}
          >
            {breachPctClr.toFixed(2)}% ({mc.clearanceBreachCount}/{mc.sampleCount})
          </span>
        </div>
        <div className="dlab-metric-tile">
          <span className="dlab-metric-label">#1 Sensitivity Driver</span>
          <span className="dlab-metric-val dlab-mono" style={{ fontSize: 12.5, color: '#F59E0B' }}>
            {tornado.bars[0]?.shortLabel} ({tornado.bars[0]?.varianceSharePct.toFixed(0)}%)
          </span>
        </div>
      </div>

      {/* Two Publication-Grade Interactive SVG Charts Side-by-Side */}
      <div className="dlab-dual-canvas">
        {/* CHART 1: OAT Sensitivity Tornado */}
        <div
          style={{
            background: '#060B16',
            border: '1px solid rgba(56, 189, 248, 0.2)',
            borderRadius: 12,
            padding: 12,
          }}
        >
          <div className="dlab-row-between" style={{ marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
            <span className="dlab-mono" style={{ fontSize: 11, fontWeight: 700, color: '#E2E8F0' }}>
              (a) OAT SENSITIVITY TORNADO (0.5× ↔ 1.5×)
            </span>
            <div style={{ display: 'flex', gap: 10, fontSize: 10.5, color: '#94A3B8' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span style={{ width: 8, height: 8, borderRadius: 2, background: '#34D399' }} />
                Tighter
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span style={{ width: 8, height: 8, borderRadius: 2, background: '#FB7185' }} />
                Degraded
              </span>
            </div>
          </div>

          <svg
            viewBox={`0 0 ${tSvgW} ${tSvgH}`}
            style={{ width: '100%', height: 'auto', display: 'block' }}
            role="img"
            aria-label="One-at-a-time sensitivity tornado chart for W8.6 tip error"
          >
            {/* Gridlines & X ticks */}
            {tTicks.map((tv, i) => {
              const x = tToX(tv);
              return (
                <g key={i}>
                  <line
                    x1={x}
                    y1={tPadT}
                    x2={x}
                    y2={tPadT + tPlotH}
                    stroke="rgba(148, 163, 184, 0.14)"
                    strokeWidth={1}
                  />
                  <text
                    x={x}
                    y={tPadT + tPlotH + 15}
                    textAnchor="middle"
                    fill="#64748B"
                    fontSize={9.5}
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                  >
                    {tv.toFixed(2)}
                  </text>
                </g>
              );
            })}

            {/* 1.000 mm Clinical Limit Reference Line */}
            {tLimitX >= tPadL && tLimitX <= tPadL + tPlotW && (
              <g>
                <line
                  x1={tLimitX}
                  y1={tPadT - 4}
                  x2={tLimitX}
                  y2={tPadT + tPlotH}
                  stroke="#FB7185"
                  strokeWidth={1.3}
                  strokeDasharray="4 3"
                />
                <text
                  x={Math.min(tPadL + tPlotW - 4, tLimitX + 4)}
                  y={tPadT - 8}
                  fill="#FDA4AF"
                  fontSize={9}
                  fontWeight={700}
                  fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                  1.000 mm
                </text>
              </g>
            )}

            {/* Tornado Bars (Auto-Sorted Descending by Swing) */}
            {tornado.bars.map((bar, idx) => {
              const rowH = tPlotH / tornado.bars.length;
              const cy = tPadT + idx * rowH + rowH * 0.5;
              const barH = Math.max(14, rowH * 0.56);
              const yTop = cy - barH * 0.5;
              const xImp = tToX(bar.improvedTipErrorMm);
              const xDeg = tToX(bar.degradedTipErrorMm);
              const isHovered = hoveredBarKey === bar.key;

              return (
                <g
                  key={bar.key}
                  onMouseEnter={() => setHoveredBarKey(bar.key)}
                  onMouseLeave={() => setHoveredBarKey(null)}
                  style={{ cursor: 'pointer' }}
                >
                  {isHovered && (
                    <rect
                      x={4}
                      y={tPadT + idx * rowH + 1}
                      width={tSvgW - 8}
                      height={rowH - 2}
                      rx={5}
                      fill="rgba(56, 189, 248, 0.09)"
                    />
                  )}
                  <text
                    x={tPadL - 8}
                    y={cy + 3.5}
                    textAnchor="end"
                    fill={isHovered ? '#F8FAFC' : '#CBD5E1'}
                    fontSize={10.5}
                    fontWeight={isHovered || idx === 0 ? 700 : 500}
                    fontFamily="ui-sans-serif, system-ui, sans-serif"
                  >
                    #{idx + 1} {bar.shortLabel}
                    {bar.inverseDirection ? ' (1/EI)' : ''}
                  </text>

                  {/* Left (Improved / Lower Error) Bar */}
                  <rect
                    x={xImp}
                    y={yTop}
                    width={Math.max(1.5, tBaseX - xImp)}
                    height={barH}
                    rx={2.5}
                    fill="#34D399"
                    fillOpacity={isHovered ? 0.98 : 0.82}
                  />
                  {/* Right (Degraded / Higher Error) Bar */}
                  <rect
                    x={tBaseX}
                    y={yTop}
                    width={Math.max(1.5, xDeg - tBaseX)}
                    height={barH}
                    rx={2.5}
                    fill="#FB7185"
                    fillOpacity={isHovered ? 0.98 : 0.82}
                  />

                  {/* Swing & Variance Share Label */}
                  <text
                    x={tPadL + tPlotW + 8}
                    y={cy + 3.5}
                    textAnchor="start"
                    fill={idx === 0 ? '#F59E0B' : '#CBD5E1'}
                    fontSize={9.8}
                    fontWeight={idx === 0 ? 700 : 600}
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                  >
                    Δ{bar.swingMm.toFixed(3)} ({bar.varianceSharePct.toFixed(0)}%)
                  </text>
                </g>
              );
            })}

            {/* Current Baseline Vertical Spine */}
            <line
              x1={tBaseX}
              y1={tPadT - 4}
              x2={tBaseX}
              y2={tPadT + tPlotH}
              stroke="#38BDF8"
              strokeWidth={1.6}
              strokeDasharray="4 3"
            />
            <text
              x={tBaseX}
              y={tPadT - 8}
              textAnchor="middle"
              fill="#38BDF8"
              fontSize={9.5}
              fontWeight={700}
              fontFamily="ui-monospace, SFMono-Regular, monospace"
            >
              RSS {tornado.baselineRssTipErrorMm.toFixed(3)}
            </text>

            {/* X-Axis Title */}
            <text
              x={tPadL + tPlotW * 0.5}
              y={tSvgH - 5}
              textAnchor="middle"
              fill="#94A3B8"
              fontSize={10}
              fontFamily="ui-monospace, SFMono-Regular, monospace"
            >
              Combined RSS Tip Error [mm] (Ranked by Δ Swing)
            </text>
          </svg>

          {/* Interactive Readout Strip */}
          {activeTornadoBar && (
            <div
              className="dlab-mono"
              style={{
                marginTop: 6,
                padding: '6px 9px',
                borderRadius: 8,
                background: 'rgba(15, 23, 42, 0.85)',
                border: '1px solid rgba(148, 163, 184, 0.16)',
                fontSize: 10.5,
                color: '#CBD5E1',
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 6,
              }}
            >
              <span>
                <strong style={{ color: '#F8FAFC' }}>{activeTornadoBar.label}</strong>:{' '}
                <span style={{ color: '#34D399' }}>
                  {activeTornadoBar.improvedTipErrorMm.toFixed(3)}
                </span>{' '}
                ↔{' '}
                <span style={{ color: '#FB7185' }}>
                  {activeTornadoBar.degradedTipErrorMm.toFixed(3)} mm
                </span>
              </span>
              <span style={{ color: '#94A3B8' }}>
                {activeTornadoBar.lowParamDisplay} → {activeTornadoBar.highParamDisplay} · Var{' '}
                <strong style={{ color: '#F59E0B' }}>
                  {activeTornadoBar.varianceSharePct.toFixed(1)}%
                </strong>
              </span>
            </div>
          )}
        </div>

        {/* CHART 2: 2,000-Sample Monte Carlo Histogram */}
        <div
          style={{
            background: '#060B16',
            border: '1px solid rgba(56, 189, 248, 0.2)',
            borderRadius: 12,
            padding: 12,
          }}
        >
          <div className="dlab-row-between" style={{ marginBottom: 8, gap: 6, flexWrap: 'wrap' }}>
            <span className="dlab-mono" style={{ fontSize: 11, fontWeight: 700, color: '#E2E8F0' }}>
              (b) 2,000-SAMPLE MONTE CARLO ({histMode === 'tipError' ? 'TIP ERROR' : 'CLEARANCE'})
            </span>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className={`dlab-pill ${histMode === 'tipError' ? 'dlab-pill-active' : ''}`}
                style={{ padding: '2px 7px', fontSize: 10 }}
                onClick={() => setHistMode('tipError')}
              >
                Tip Error
              </button>
              <button
                type="button"
                className={`dlab-pill ${histMode === 'clearance' ? 'dlab-pill-active' : ''}`}
                style={{ padding: '2px 7px', fontSize: 10 }}
                onClick={() => setHistMode('clearance')}
              >
                Clearance
              </button>
              <button
                type="button"
                className={`dlab-pill ${showV32Overlay ? 'dlab-pill-active' : ''}`}
                style={{
                  padding: '2px 7px',
                  fontSize: 10,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
                onClick={() => setShowV32Overlay((v) => !v)}
                title="Compare current parameters against stiffer v3.2 beam & tighter backlash"
              >
                <GitCompareArrows size={10} /> v3.2 Overlay
              </button>
              <button
                type="button"
                className="dlab-pill"
                style={{ padding: '2px 6px', fontSize: 10, display: 'inline-flex', alignItems: 'center', gap: 3 }}
                onClick={() =>
                  setSeed((s) =>
                    s === W86_MONTE_CARLO_DEFAULT_SEED ? s + 1 : W86_MONTE_CARLO_DEFAULT_SEED,
                  )
                }
                title="Toggle alternate seed or restore canonical seed 20261203"
              >
                <RotateCcw size={9.5} /> {seed === W86_MONTE_CARLO_DEFAULT_SEED ? 'Reseed' : '20261203'}
              </button>
            </div>
          </div>

          <svg
            viewBox={`0 0 ${hSvgW} ${hSvgH}`}
            style={{ width: '100%', height: 'auto', display: 'block' }}
            role="img"
            aria-label="2000-sample Monte Carlo histogram of W8.6 tip error and remaining clearance"
          >
            {/* Horizontal gridlines */}
            {[0.25, 0.5, 0.75, 1.0].map((frac) => {
              const fVal = frac * hYMax;
              const y = hToY(fVal);
              return (
                <g key={frac}>
                  <line
                    x1={hPadL}
                    y1={y}
                    x2={hPadL + hPlotW}
                    y2={y}
                    stroke="rgba(148, 163, 184, 0.1)"
                    strokeWidth={1}
                  />
                  <text
                    x={hPadL - 6}
                    y={y + 3}
                    textAnchor="end"
                    fill="#64748B"
                    fontSize={9}
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                  >
                    {(fVal * 100).toFixed(0)}%
                  </text>
                </g>
              );
            })}

            {/* Vertical gridlines & X ticks */}
            {hTicks.map((hv, i) => {
              const x = hToX(hv);
              return (
                <g key={i}>
                  <line
                    x1={x}
                    y1={hPadT}
                    x2={x}
                    y2={hPadT + hPlotH}
                    stroke="rgba(148, 163, 184, 0.12)"
                    strokeWidth={1}
                  />
                  <text
                    x={x}
                    y={hPadT + hPlotH + 15}
                    textAnchor="middle"
                    fill="#64748B"
                    fontSize={9.5}
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                  >
                    {hv.toFixed(2)}
                  </text>
                </g>
              );
            })}

            {/* Crimson Breach Shading Zone */}
            {hLimitX >= hPadL && hLimitX <= hPadL + hPlotW && (
              <rect
                x={histMode === 'tipError' ? hLimitX : hPadL}
                y={hPadT}
                width={
                  histMode === 'tipError'
                    ? Math.max(0, hPadL + hPlotW - hLimitX)
                    : Math.max(0, hLimitX - hPadL)
                }
                height={hPlotH}
                fill="rgba(251, 113, 133, 0.11)"
              />
            )}

            {/* 32 Histogram Bars */}
            {activeBins.map((bin, idx) => {
              const bx0 = hToX(bin.x0);
              const bx1 = hToX(bin.x1);
              const bw = Math.max(2, bx1 - bx0 - 1.5);
              const by = hToY(bin.fraction);
              const bh = Math.max(0, hPadT + hPlotH - by);
              const isHov = hoveredBinIdx === idx;
              const fill = bin.isBreachBin ? '#FB7185' : '#34D399';

              return (
                <rect
                  key={idx}
                  x={bx0 + 0.75}
                  y={by}
                  width={bw}
                  height={bh}
                  rx={1.5}
                  fill={fill}
                  fillOpacity={isHov ? 1 : 0.78}
                  stroke={isHov ? '#F8FAFC' : 'none'}
                  strokeWidth={isHov ? 1 : 0}
                  style={{ cursor: 'crosshair' }}
                  onMouseEnter={() => setHoveredBinIdx(idx)}
                  onMouseLeave={() => setHoveredBinIdx(null)}
                />
              );
            })}

            {/* Optional v3.2 Improved Hardware Ghost Overlay */}
            {showV32Overlay && v32OverlayPath && (
              <path
                d={v32OverlayPath}
                fill="rgba(34, 211, 238, 0.16)"
                stroke="#22D3EE"
                strokeWidth={1.8}
                strokeDasharray="4 2"
                pointerEvents="none"
              />
            )}

            {/* 1.000 mm Safety Limit Wall */}
            {hLimitX >= hPadL && hLimitX <= hPadL + hPlotW && (
              <g>
                <line
                  x1={hLimitX}
                  y1={hPadT - 4}
                  x2={hLimitX}
                  y2={hPadT + hPlotH}
                  stroke="#FB7185"
                  strokeWidth={2.2}
                />
                <text
                  x={Math.min(hPadL + hPlotW - 4, hLimitX + 4)}
                  y={hPadT + 10}
                  fill="#FDA4AF"
                  fontSize={9.5}
                  fontWeight={700}
                  fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                  1.000 mm {histMode === 'tipError' ? 'LIMIT' : 'FLOOR'}
                </text>
              </g>
            )}

            {/* Percentile Pins (P50 / P95 / P99 or P50 / P05 / P01) */}
            {(histMode === 'tipError'
              ? [
                  { label: 'P50', val: mc.p50TipErrorMm, color: '#38BDF8', dy: -22 },
                  { label: 'P95', val: mc.p95TipErrorMm, color: '#F59E0B', dy: -11 },
                  { label: 'P99', val: mc.p99TipErrorMm, color: '#FB7185', dy: 0 },
                ]
              : [
                  { label: 'P01', val: mc.p01ClearanceMm, color: '#FB7185', dy: 0 },
                  { label: 'P05', val: mc.p05ClearanceMm, color: '#F59E0B', dy: -11 },
                  { label: 'P50', val: mc.p50ClearanceMm, color: '#38BDF8', dy: -22 },
                ]
            ).map((pin) => {
              const px = hToX(pin.val);
              if (px < hPadL || px > hPadL + hPlotW) return null;
              return (
                <g key={pin.label}>
                  <line
                    x1={px}
                    y1={hPadT}
                    x2={px}
                    y2={hPadT + hPlotH}
                    stroke={pin.color}
                    strokeWidth={1.4}
                    strokeDasharray="4 3"
                  />
                  <text
                    x={Math.max(hPadL + 26, Math.min(hPadL + hPlotW - 34, px))}
                    y={hPadT - 5 + pin.dy * 0.45}
                    textAnchor="middle"
                    fill={pin.color}
                    fontSize={9}
                    fontWeight={700}
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                  >
                    {pin.label} {pin.val.toFixed(2)}
                  </text>
                </g>
              );
            })}

            {/* X-Axis Title */}
            <text
              x={hPadL + hPlotW * 0.5}
              y={hSvgH - 5}
              textAnchor="middle"
              fill="#94A3B8"
              fontSize={10}
              fontFamily="ui-monospace, SFMono-Regular, monospace"
            >
              {histMode === 'tipError'
                ? 'Simulated Total Tip Error [mm] (2,000 Trials)'
                : `Remaining FDI ${input.preset.fdi} World Clearance [mm] (Nominal ${input.preset.nominalClearanceMm.toFixed(2)} mm)`}
            </text>
          </svg>

          {/* Bottom Histogram Status / v3.2 Comparison Strip */}
          <div
            className="dlab-mono"
            style={{
              marginTop: 6,
              padding: '6px 9px',
              borderRadius: 8,
              background: 'rgba(15, 23, 42, 0.85)',
              border: '1px solid rgba(148, 163, 184, 0.16)',
              fontSize: 10.5,
              color: '#CBD5E1',
              display: 'flex',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 6,
            }}
          >
            {activeBin ? (
              <span>
                Bin [{activeBin.x0.toFixed(3)}, {activeBin.x1.toFixed(3)}) mm:{' '}
                <strong style={{ color: activeBin.isBreachBin ? '#FB7185' : '#34D399' }}>
                  {activeBin.count} trials ({(activeBin.fraction * 100).toFixed(2)}%)
                </strong>
              </span>
            ) : mcV32 ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Sparkles size={11} color="#22D3EE" />
                <span style={{ color: '#22D3EE' }}>v3.2 Stiff Beam:</span> P95{' '}
                <strong>{mcV32.p95TipErrorMm.toFixed(3)} mm</strong> (Δ
                {(mcV32.p95TipErrorMm - mc.p95TipErrorMm).toFixed(3)} mm) · P(&gt;1mm){' '}
                <strong style={{ color: '#34D399' }}>
                  {(mcV32.tipErrorBreachProb * 100).toFixed(2)}%
                </strong>
              </span>
            ) : (
              <span>
                Mean {mc.meanTipErrorMm.toFixed(3)} ± {mc.stdTipErrorMm.toFixed(3)} mm · Range [
                {mc.minTipErrorMm.toFixed(3)}, {mc.maxTipErrorMm.toFixed(3)}] mm
              </span>
            )}
            <span style={{ color: '#94A3B8' }}>
              {histMode === 'tipError'
                ? `Breach > 1.000 mm: ${breachPctTip.toFixed(2)}%`
                : `Floor < 1.000 mm: ${breachPctClr.toFixed(2)}%`}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default TornadoMonteCarloPanel;

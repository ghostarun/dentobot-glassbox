import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Cpu,
  Flame,
  Footprints,
  Lock,
  Power,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ZapOff,
} from 'lucide-react';

type RuntimeVerdict = 'OK' | 'HOLD' | 'ESTOP';
type EStopState = 'SAFE_DISARMED' | 'ARMED' | 'ESTOP_LATCHED';
type SupervisorState = 'READY' | 'DEGRADED' | 'DEGRADED_GUARD_DOWN';

interface ServoTelemetry {
  id: number;
  joint: string;
  mode: string;
  tempC: number;
  voltageV: number;
  loadPct: number;
  stallCycles: number;
  staleCycles: number;
}

interface FaultLogEntry {
  id: number;
  tsMs: string;
  source: string;
  message: string;
  severity: 'info' | 'warn' | 'critical';
}

const INITIAL_SERVOS: ServoTelemetry[] = [
  { id: 2, joint: 'J2 Slide', mode: 'Wheel', tempC: 33.4, voltageV: 12.2, loadPct: 18, stallCycles: 0, staleCycles: 0 },
  { id: 3, joint: 'J1 Swing', mode: 'Pos', tempC: 32.1, voltageV: 12.3, loadPct: 14, stallCycles: 0, staleCycles: 0 },
  { id: 4, joint: 'J3 Reach', mode: 'Wheel', tempC: 34.0, voltageV: 12.2, loadPct: 22, stallCycles: 0, staleCycles: 0 },
  { id: 5, joint: 'J4 Roll', mode: 'Pos', tempC: 31.8, voltageV: 12.3, loadPct: 11, stallCycles: 0, staleCycles: 0 },
  { id: 6, joint: 'J5 Pitch', mode: 'Pos', tempC: 32.5, voltageV: 12.2, loadPct: 16, stallCycles: 0, staleCycles: 0 },
];

function nowStampMs(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
}

export function SafetyInterlockLab({
  seedScenario,
  seedSignal,
}: {
  seedScenario?: string | null;
  seedSignal?: number;
} = {}): React.ReactElement {
  const [servos, setServos] = useState<ServoTelemetry[]>(INITIAL_SERVOS);
  const [estopState, setEstopState] = useState<EStopState>('ARMED');
  const [serialWatchdogAgeSec, setSerialWatchdogAgeSec] = useState<number>(0.02);
  const [pedalScale, setPedalScale] = useState<number>(0.75);
  const [airPressureOk, setAirPressureOk] = useState<boolean>(true);
  const [operatorConfirmed, setOperatorConfirmed] = useState<boolean>(true);
  const [drillWindowAuthorized, setDrillWindowAuthorized] = useState<boolean>(true);
  const [relayHeartbeatAgeSec, setRelayHeartbeatAgeSec] = useState<number>(0.35);
  const [guardProcessAlive, setGuardProcessAlive] = useState<boolean>(true);
  const [guardDownLatched, setGuardDownLatched] = useState<boolean>(false);

  // Recovery protocol inputs
  const [operatorId, setOperatorId] = useState<string>('DR-TARUN-01');
  const [verificationNote, setVerificationNote] = useState<string>('Hardware bus inspected & cleared');
  const [hwCircuitClosed, setHwCircuitClosed] = useState<boolean>(true);

  const [logs, setLogs] = useState<FaultLogEntry[]>([
    {
      id: 1,
      tsMs: nowStampMs(),
      source: 'Supervisor',
      message: 'All 3 local processes READY (collision_guard, planner, relay 127.0.0.1:47811).',
      severity: 'info',
    },
    {
      id: 2,
      tsMs: nowStampMs(),
      source: 'SpindleInterlock',
      message: '5/5 gates verified — Pneumatic spindle ENABLED in DRILL_WINDOW_AUTHORIZED.',
      severity: 'info',
    },
  ]);

  const appendLog = (source: string, message: string, severity: FaultLogEntry['severity']) => {
    setLogs((prev) => [
      { id: (prev[0]?.id ?? 0) + 1, tsMs: nowStampMs(), source, message, severity },
      ...prev.slice(0, 14),
    ]);
  };

  useEffect(() => {
    if (seedScenario === 'guard_down') {
      setGuardProcessAlive(false);
      setGuardDownLatched(true);
      setDrillWindowAuthorized(false);
      appendLog(
        'NativeBackendSupervisor',
        'CRITICAL: collision_guard exited (restart: never) → DEGRADED_GUARD_DOWN PERMANENTLY LATCHED! Full supervisor restart required.',
        'critical',
      );
    }
  }, [seedScenario, seedSignal]);

  // Compute deterministic RuntimeMonitor 50 Hz verdict
  const runtimeStatus = useMemo(() => {
    let verdict: RuntimeVerdict = 'OK';
    const reasons: string[] = [];

    for (const s of servos) {
      if (s.staleCycles >= 3) {
        verdict = 'ESTOP';
        reasons.push(`ID ${s.id} stale (${s.staleCycles} ≥ 3 ticks)`);
      }
      if (s.tempC >= 65.0) {
        verdict = 'ESTOP';
        reasons.push(`ID ${s.id} over-temp (${s.tempC.toFixed(1)}°C ≥ 65.0°C)`);
      } else if (s.tempC >= 55.0) {
        reasons.push(`ID ${s.id} temp warn (${s.tempC.toFixed(1)}°C ≥ 55.0°C)`);
      }
      if (s.voltageV < 10.5 || s.voltageV > 13.5) {
        verdict = 'ESTOP';
        reasons.push(`ID ${s.id} voltage out of [10.5, 13.5]V (${s.voltageV.toFixed(1)}V)`);
      }
      if (s.loadPct >= 60 && s.stallCycles >= 3 && verdict !== 'ESTOP') {
        verdict = 'HOLD';
        reasons.push(`ID ${s.id} stall (${s.loadPct}% × ${s.stallCycles} ticks)`);
      }
    }

    return { verdict, reasons };
  }, [servos]);

  const watchdogHealthy = serialWatchdogAgeSec <= 0.25;
  const relayHealthy = relayHeartbeatAgeSec <= 2.0;
  const supervisorState: SupervisorState = guardDownLatched
    ? 'DEGRADED_GUARD_DOWN'
    : !relayHealthy
      ? 'DEGRADED'
      : 'READY';

  // Exact 5-Gate PneumaticSpindleInterlock + Pedal Deadman + Supervisor Ready
  const spindleGates = useMemo(() => {
    const g1 = estopState === 'ARMED' && runtimeStatus.verdict === 'OK';
    const g2 = watchdogHealthy;
    const g3 = drillWindowAuthorized && supervisorState === 'READY' && pedalScale > 0;
    const g4 = airPressureOk;
    const g5 = operatorConfirmed;
    const enabled = g1 && g2 && g3 && g4 && g5;
    return {
      list: [
        { id: 1, label: 'E-Stop == ARMED (Monitor OK)', pass: g1 },
        { id: 2, label: 'SerialWatchdog HEALTHY (≤ 0.25 s)', pass: g2 },
        { id: 3, label: 'DRILL_WINDOW + Guard READY + Deadman > 0', pass: g3 },
        { id: 4, label: 'Air Pressure OK', pass: g4 },
        { id: 5, label: 'Operator Confirmed', pass: g5 },
      ],
      enabled,
    };
  }, [
    estopState,
    runtimeStatus.verdict,
    watchdogHealthy,
    drillWindowAuthorized,
    supervisorState,
    pedalScale,
    airPressureOk,
    operatorConfirmed,
  ]);

  // Fault Injectors
  const faultOverheatID4 = () => {
    setServos((prev) => prev.map((s) => (s.id === 4 ? { ...s, tempC: 68.0 } : s)));
    setEstopState('ESTOP_LATCHED');
    appendLog(
      'RuntimeMonitor (50 Hz)',
      'FAULT: Servo ID 4 (J3 Reach) reached 68.0°C (≥ 65.0°C TEMP_STOP_C) → ESTOP_LATCHED & torque-off + spindle force_cut()!',
      'critical',
    );
  };

  const faultVoltageSag = () => {
    setServos((prev) => prev.map((s) => ({ ...s, voltageV: 9.8 })));
    setEstopState('ESTOP_LATCHED');
    appendLog(
      'RuntimeMonitor (50 Hz)',
      'FAULT: Supply bus sagged to 9.8 V (outside [10.5, 13.5] V) → ESTOP_LATCHED & spindle force_cut()!',
      'critical',
    );
  };

  const faultStallID2 = () => {
    setServos((prev) =>
      prev.map((s) => (s.id === 2 ? { ...s, loadPct: 68, stallCycles: 3 } : s)),
    );
    appendLog(
      'RuntimeMonitor (50 Hz)',
      'FAULT: Servo ID 2 (J2 Slide) load 68% ≥ 60% for 3 consecutive ticks → HOLD (wheels stopped + read-back verified).',
      'warn',
    );
  };

  const faultStaleEncoder = () => {
    setServos((prev) => prev.map((s) => (s.id === 5 ? { ...s, staleCycles: 3 } : s)));
    setEstopState('ESTOP_LATCHED');
    appendLog(
      'RuntimeMonitor (50 Hz)',
      'FAULT: Servo ID 5 (J4 Roll) missed 3 consecutive encoder packets (≥ max_stale_cycles=3) → ESTOP_LATCHED!',
      'critical',
    );
  };

  const faultKillGuard = () => {
    setGuardProcessAlive(false);
    setGuardDownLatched(true);
    setDrillWindowAuthorized(false);
    appendLog(
      'NativeBackendSupervisor',
      'CRITICAL: collision_guard exited (restart: never) → DEGRADED_GUARD_DOWN PERMANENTLY LATCHED! Full supervisor restart required.',
      'critical',
    );
  };

  const faultReleasePedal = () => {
    setPedalScale(0.0);
    appendLog(
      'PedalEStopController',
      'DEADMAN RELEASED: feed_scale = 0.00 → PneumaticSpindleInterlock.force_cut() executed in < 20 ms.',
      'warn',
    );
  };

  const faultDropRelayHeartbeat = () => {
    setRelayHeartbeatAgeSec(2.1);
    appendLog(
      'LocalhostJSONRelay (:47811)',
      'LINK DOWN: Heartbeat silence 2.10 s (> 2.0 s timeout, > 3 missed 0.5 s beats) → Fail-closed; zero synthesized commands!',
      'critical',
    );
  };

  const faultSerialWatchdog = () => {
    setSerialWatchdogAgeSec(0.3);
    setEstopState('ESTOP_LATCHED');
    appendLog(
      'SerialWatchdog',
      'TIMEOUT: 0.30 s > 0.25 s limit on /dev/ttyUSB0 → force_cut() + ESTOP_LATCHED!',
      'critical',
    );
  };

  // Explicit recovery actions matching DentoBot's real latch rules!
  const clearEStopToSafeDisarmed = () => {
    if (!operatorId.trim() || !verificationNote.trim() || !hwCircuitClosed) {
      appendLog(
        'EStopStateMachine',
        'CLEAR REFUSED: Requires non-empty operator_id, verification_note, AND hardware_circuit_closed == True.',
        'warn',
      );
      return;
    }
    setServos(INITIAL_SERVOS);
    setSerialWatchdogAgeSec(0.02);
    setRelayHeartbeatAgeSec(0.35);
    setEstopState('SAFE_DISARMED');
    appendLog(
      'EStopStateMachine',
      `Cleared by ${operatorId.trim()} → transitioned to SAFE_DISARMED (never directly to ARMED).`,
      'info',
    );
  };

  const armSystem = () => {
    if (estopState !== 'SAFE_DISARMED') return;
    if (guardDownLatched) {
      appendLog(
        'Supervisor',
        'ARM REFUSED: DEGRADED_GUARD_DOWN latch is active. Must restart entire backend supervisor first!',
        'critical',
      );
      return;
    }
    setEstopState('ARMED');
    setPedalScale(0.75);
    setDrillWindowAuthorized(true);
    appendLog('EStopStateMachine', 'Idle-zero pedal verified → System ARMED.', 'info');
  };

  const restartEntireSupervisor = () => {
    setServos(INITIAL_SERVOS);
    setGuardProcessAlive(true);
    setGuardDownLatched(false);
    setRelayHeartbeatAgeSec(0.35);
    setSerialWatchdogAgeSec(0.02);
    setEstopState('SAFE_DISARMED');
    setDrillWindowAuthorized(true);
    setPedalScale(0.0);
    appendLog(
      'NativeBackendSupervisor',
      'Full supervisor cold restart completed: collision_guard + planner + relay (:47811) READY. System starts fail-closed in SAFE_DISARMED.',
      'info',
    );
  };

  const stateColor = (ok: boolean, warn = false) =>
    ok ? '#34D399' : warn ? '#F59E0B' : '#FB7185';

  return (
    <div className="dlab-stack">
      {/* Fault Injection Console */}
      <div className="dlab-card">
        <div className="dlab-row-between" style={{ marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertOctagon size={16} color="#FB7185" />
            <h3 className="dlab-h3">Deterministic Fault Injection Console</h3>
          </div>
          <span className="dlab-badge dlab-badge-info">
            50 Hz RuntimeMonitor · 0.25 s Watchdog · :47811 Loopback Relay
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="dlab-btn dlab-btn-danger" onClick={faultOverheatID4}>
            <Flame size={14} /> Overheat Servo ID 4 → 68°C
          </button>
          <button type="button" className="dlab-btn dlab-btn-danger" onClick={faultVoltageSag}>
            <ZapOff size={14} /> Voltage Sag → 9.8 V
          </button>
          <button type="button" className="dlab-btn dlab-btn-danger" onClick={faultKillGuard}>
            <ShieldAlert size={14} /> Kill Collision Guard
          </button>
          <button type="button" className="dlab-btn dlab-btn-warn" onClick={faultReleasePedal}>
            <Footprints size={14} /> Release Deadman Pedal
          </button>
          <button type="button" className="dlab-btn dlab-btn-danger" onClick={faultDropRelayHeartbeat}>
            <Radio size={14} /> Drop Relay Heartbeat (2.1 s)
          </button>
          <button type="button" className="dlab-btn dlab-btn-warn" onClick={faultStallID2}>
            <Cpu size={14} /> Stall Servo ID 2 (68% × 3)
          </button>
          <button type="button" className="dlab-btn dlab-btn-danger" onClick={faultSerialWatchdog}>
            <Lock size={14} /> Serial Watchdog (0.30 s)
          </button>
          <button type="button" className="dlab-btn dlab-btn-danger" onClick={faultStaleEncoder}>
            <AlertOctagon size={14} /> Drop 3 Stale Frames
          </button>
        </div>
      </div>

      {/* Main Layout: Live SVG Architecture Graph + Recovery & 5-Gate Panel */}
      <div className="dlab-grid-main">
        <div className="dlab-stack">
          {/* Live SVG Safety Architecture & Interlock Graph */}
          <div className="dlab-card">
            <div className="dlab-row-between" style={{ marginBottom: 10 }}>
              <h3 className="dlab-h3">Live Fail-Closed Safety Architecture</h3>
              <span
                className={`dlab-badge ${
                  spindleGates.enabled ? 'dlab-badge-pass' : 'dlab-badge-fail'
                }`}
              >
                SPINDLE: {spindleGates.enabled ? 'AUTHORIZED (ENABLED)' : 'FORCE-CUT (SAFE)'}
              </span>
            </div>

            <svg
              viewBox="0 0 680 300"
              style={{
                width: '100%',
                height: 300,
                background: '#060B16',
                borderRadius: 12,
                border: '1px solid rgba(148, 163, 184, 0.16)',
              }}
            >
              {/* Connecting Signal Lines */}
              <line
                x1={185}
                y1={65}
                x2={255}
                y2={65}
                stroke={stateColor(runtimeStatus.verdict === 'OK', runtimeStatus.verdict === 'HOLD')}
                strokeWidth={2.2}
              />
              <line
                x1={185}
                y1={155}
                x2={255}
                y2={155}
                stroke={stateColor(watchdogHealthy)}
                strokeWidth={2.2}
              />
              <line
                x1={185}
                y1={240}
                x2={255}
                y2={240}
                stroke={stateColor(supervisorState === 'READY')}
                strokeWidth={2.2}
              />
              <line
                x1={430}
                y1={65}
                x2={485}
                y2={145}
                stroke={stateColor(estopState === 'ARMED')}
                strokeWidth={2.2}
              />
              <line
                x1={430}
                y1={155}
                x2={485}
                y2={155}
                stroke={stateColor(pedalScale > 0 && watchdogHealthy)}
                strokeWidth={2.2}
              />
              <line
                x1={430}
                y1={240}
                x2={485}
                y2={165}
                stroke={stateColor(supervisorState === 'READY')}
                strokeWidth={2.2}
              />

              {/* Node 1: 50 Hz RuntimeMonitor */}
              <rect
                x={16}
                y={24}
                width={170}
                height={82}
                rx={10}
                fill="#0B1120"
                stroke={stateColor(runtimeStatus.verdict === 'OK', runtimeStatus.verdict === 'HOLD')}
                strokeWidth={2}
              />
              <text x={28} y={46} fill="#E2E8F0" fontSize="11.5" fontWeight="700" fontFamily="ui-monospace, monospace">
                RuntimeMonitor (50Hz)
              </text>
              <text x={28} y={64} fill="#94A3B8" fontSize="10" fontFamily="ui-monospace, monospace">
                5× STS3215 (IDs 2–6)
              </text>
              <text
                x={28}
                y={88}
                fill={stateColor(runtimeStatus.verdict === 'OK', runtimeStatus.verdict === 'HOLD')}
                fontSize="12"
                fontWeight="700"
                fontFamily="ui-monospace, monospace"
              >
                VERDICT: {runtimeStatus.verdict}
              </text>

              {/* Node 2: SerialWatchdog */}
              <rect
                x={16}
                y={118}
                width={170}
                height={72}
                rx={10}
                fill="#0B1120"
                stroke={stateColor(watchdogHealthy)}
                strokeWidth={2}
              />
              <text x={28} y={140} fill="#E2E8F0" fontSize="11.5" fontWeight="700" fontFamily="ui-monospace, monospace">
                SerialWatchdog
              </text>
              <text x={28} y={157} fill="#94A3B8" fontSize="10" fontFamily="ui-monospace, monospace">
                CP2102 · Limit 0.25 s
              </text>
              <text
                x={28}
                y={177}
                fill={stateColor(watchdogHealthy)}
                fontSize="11.5"
                fontWeight="700"
                fontFamily="ui-monospace, monospace"
              >
                {watchdogHealthy ? `HEALTHY (${serialWatchdogAgeSec.toFixed(2)}s)` : `TRIPPED (${serialWatchdogAgeSec.toFixed(2)}s)`}
              </text>

              {/* Node 3: Backend Supervisor & Relay */}
              <rect
                x={16}
                y={202}
                width={170}
                height={78}
                rx={10}
                fill="#0B1120"
                stroke={stateColor(supervisorState === 'READY')}
                strokeWidth={2}
              />
              <text x={28} y={224} fill="#E2E8F0" fontSize="11.5" fontWeight="700" fontFamily="ui-monospace, monospace">
                Supervisor + :47811
              </text>
              <text x={28} y={241} fill="#94A3B8" fontSize="10" fontFamily="ui-monospace, monospace">
                Guard: {guardProcessAlive ? 'ALIVE' : 'DEAD'} · HB: {relayHeartbeatAgeSec.toFixed(2)}s
              </text>
              <text
                x={28}
                y={264}
                fill={stateColor(supervisorState === 'READY')}
                fontSize="10.5"
                fontWeight="700"
                fontFamily="ui-monospace, monospace"
              >
                {supervisorState}
              </text>

              {/* Node 4: EStopStateMachine */}
              <rect
                x={255}
                y={24}
                width={175}
                height={82}
                rx={10}
                fill="#0B1120"
                stroke={stateColor(estopState === 'ARMED', estopState === 'SAFE_DISARMED')}
                strokeWidth={2}
              />
              <text x={267} y={46} fill="#E2E8F0" fontSize="11.5" fontWeight="700" fontFamily="ui-monospace, monospace">
                EStopStateMachine
              </text>
              <text x={267} y={64} fill="#94A3B8" fontSize="9.5" fontFamily="ui-monospace, monospace">
                Fail-closed latch
              </text>
              <text
                x={267}
                y={88}
                fill={stateColor(estopState === 'ARMED', estopState === 'SAFE_DISARMED')}
                fontSize="12"
                fontWeight="700"
                fontFamily="ui-monospace, monospace"
              >
                {estopState}
              </text>

              {/* Node 5: PedalEStopController */}
              <rect
                x={255}
                y={118}
                width={175}
                height={72}
                rx={10}
                fill="#0B1120"
                stroke={stateColor(pedalScale > 0, true)}
                strokeWidth={2}
              />
              <text x={267} y={140} fill="#E2E8F0" fontSize="11.5" fontWeight="700" fontFamily="ui-monospace, monospace">
                PedalEStopController
              </text>
              <text x={267} y={157} fill="#94A3B8" fontSize="10" fontFamily="ui-monospace, monospace">
                Proportional Deadman
              </text>
              <text
                x={267}
                y={177}
                fill={pedalScale > 0 ? '#34D399' : '#F59E0B'}
                fontSize="11.5"
                fontWeight="700"
                fontFamily="ui-monospace, monospace"
              >
                feed_scale = {pedalScale.toFixed(2)}
              </text>

              {/* Node 6: Guard Permanent Latch */}
              <rect
                x={255}
                y={202}
                width={175}
                height={78}
                rx={10}
                fill="#0B1120"
                stroke={stateColor(!guardDownLatched)}
                strokeWidth={2}
              />
              <text x={267} y={224} fill="#E2E8F0" fontSize="11.5" fontWeight="700" fontFamily="ui-monospace, monospace">
                Collision Guard Latch
              </text>
              <text x={267} y={241} fill="#94A3B8" fontSize="9.5" fontFamily="ui-monospace, monospace">
                restart: never
              </text>
              <text
                x={267}
                y={264}
                fill={guardDownLatched ? '#FB7185' : '#34D399'}
                fontSize="11"
                fontWeight="700"
                fontFamily="ui-monospace, monospace"
              >
                {guardDownLatched ? 'LATCHED (RESTART REQ)' : 'UNLOCKED / HEALTHY'}
              </text>

              {/* Node 7: 5-Gate PneumaticSpindleInterlock */}
              <rect
                x={485}
                y={96}
                width={180}
                height={118}
                rx={12}
                fill={spindleGates.enabled ? 'rgba(52, 211, 153, 0.1)' : 'rgba(251, 113, 133, 0.1)'}
                stroke={stateColor(spindleGates.enabled)}
                strokeWidth={2.5}
              />
              <text x={498} y={120} fill="#E2E8F0" fontSize="11.5" fontWeight="700" fontFamily="ui-monospace, monospace">
                PneumaticSpindle
              </text>
              <text x={498} y={136} fill="#94A3B8" fontSize="10" fontFamily="ui-monospace, monospace">
                5-Gate AND Interlock
              </text>
              <text
                x={498}
                y={166}
                fill={stateColor(spindleGates.enabled)}
                fontSize="14"
                fontWeight="800"
                fontFamily="ui-monospace, monospace"
              >
                {spindleGates.enabled ? '● SPINDLE ON' : '■ FORCE CUT'}
              </text>
              <text x={498} y={190} fill="#94A3B8" fontSize="9.5" fontFamily="ui-monospace, monospace">
                {spindleGates.list.filter((g) => g.pass).length} / 5 gates satisfied
              </text>
            </svg>
          </div>

          {/* 5× Feetech STS3215 Bus Telemetry Table */}
          <div className="dlab-card">
            <h3 className="dlab-h3" style={{ marginBottom: 10 }}>
              5× Feetech STS3215 Bus Telemetry (1 Mbps Half-Duplex · IDs 2–6)
            </h3>
            <div style={{ overflowX: 'auto' }}>
              <table className="dlab-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Joint</th>
                    <th>Mode</th>
                    <th>Temp (&lt;65°C)</th>
                    <th>Bus V (10.5–13.5)</th>
                    <th>Load (&lt;60%×3)</th>
                    <th>Stale (&lt;3)</th>
                  </tr>
                </thead>
                <tbody>
                  {servos.map((s) => {
                    const badTemp = s.tempC >= 65;
                    const badVolt = s.voltageV < 10.5 || s.voltageV > 13.5;
                    const badStall = s.loadPct >= 60 && s.stallCycles >= 3;
                    const badStale = s.staleCycles >= 3;
                    return (
                      <tr key={s.id}>
                        <td className="dlab-mono" style={{ fontWeight: 700, color: 'var(--cyan)' }}>
                          #{s.id}
                        </td>
                        <td>{s.joint}</td>
                        <td className="dlab-mono" style={{ color: 'var(--text-secondary)' }}>
                          {s.mode}
                        </td>
                        <td className="dlab-mono" style={{ color: badTemp ? 'var(--crimson)' : 'var(--emerald)', fontWeight: badTemp ? 700 : 400 }}>
                          {s.tempC.toFixed(1)} °C
                        </td>
                        <td className="dlab-mono" style={{ color: badVolt ? 'var(--crimson)' : 'var(--emerald)', fontWeight: badVolt ? 700 : 400 }}>
                          {s.voltageV.toFixed(1)} V
                        </td>
                        <td className="dlab-mono" style={{ color: badStall ? 'var(--amber)' : 'var(--text-secondary)', fontWeight: badStall ? 700 : 400 }}>
                          {s.loadPct}% ({s.stallCycles}/3)
                        </td>
                        <td className="dlab-mono" style={{ color: badStale ? 'var(--crimson)' : 'var(--text-secondary)', fontWeight: badStale ? 700 : 400 }}>
                          {s.staleCycles}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column: 5-Gate Checklist + Recovery Protocol + Timestamped Log */}
        <div className="dlab-stack">
          {/* 5-Gate Interlock Checklist */}
          <div className="dlab-card">
            <h3 className="dlab-h3" style={{ marginBottom: 10 }}>
              5-Gate PneumaticSpindleInterlock
            </h3>
            <div className="dlab-stack" style={{ gap: 7 }}>
              {spindleGates.list.map((g) => (
                <div
                  key={g.id}
                  className="dlab-row-between"
                  style={{
                    padding: '7px 10px',
                    borderRadius: 8,
                    background: g.pass ? 'rgba(52, 211, 153, 0.08)' : 'rgba(251, 113, 133, 0.1)',
                    border: `1px solid ${g.pass ? 'rgba(52, 211, 153, 0.3)' : 'rgba(251, 113, 133, 0.45)'}`,
                  }}
                >
                  <span style={{ fontSize: 11.5, color: 'var(--text-primary)' }}>
                    Gate {g.id}: {g.label}
                  </span>
                  {g.pass ? (
                    <CheckCircle2 size={14} color="#34D399" />
                  ) : (
                    <AlertOctagon size={14} color="#FB7185" />
                  )}
                </div>
              ))}
            </div>

            {/* Interactive Deadman & Air Pressure Controls */}
            <div className="dlab-stack" style={{ gap: 10, marginTop: 12 }}>
              <div className="dlab-slider-block">
                <div className="dlab-row-between">
                  <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Foot Pedal Deadman Press</span>
                  <span className="dlab-mono" style={{ fontSize: 11.5, color: pedalScale > 0 ? 'var(--emerald)' : 'var(--amber)' }}>
                    {(pedalScale * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  type="range"
                  className="dlab-slider"
                  min={0}
                  max={1}
                  step={0.05}
                  value={pedalScale}
                  onChange={(e) => setPedalScale(parseFloat(e.target.value))}
                />
              </div>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 11.5 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={airPressureOk}
                    onChange={(e) => setAirPressureOk(e.target.checked)}
                  />
                  Air Pressure OK
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={operatorConfirmed}
                    onChange={(e) => setOperatorConfirmed(e.target.checked)}
                  />
                  Operator Confirmed
                </label>
              </div>
            </div>
          </div>

          {/* Exact Recovery Protocol Panel */}
          <div className="dlab-card">
            <div className="dlab-row-between" style={{ marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <ShieldCheck size={15} color="#38BDF8" />
                <h3 className="dlab-h3">Explicit Latch Recovery Protocol</h3>
              </div>
            </div>
            <div className="dlab-stack" style={{ gap: 8 }}>
              <input
                type="text"
                className="dlab-input"
                placeholder="operator_id (required)"
                value={operatorId}
                onChange={(e) => setOperatorId(e.target.value)}
              />
              <input
                type="text"
                className="dlab-input"
                placeholder="verification_note (required)"
                value={verificationNote}
                onChange={(e) => setVerificationNote(e.target.value)}
              />
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={hwCircuitClosed}
                  onChange={(e) => setHwCircuitClosed(e.target.checked)}
                />
                hardware_circuit_closed == True
              </label>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                <button
                  type="button"
                  className="dlab-btn dlab-btn-warn"
                  onClick={clearEStopToSafeDisarmed}
                >
                  <RefreshCw size={13} /> Clear E-Stop → SAFE_DISARMED
                </button>
                <button
                  type="button"
                  className="dlab-btn dlab-btn-primary"
                  onClick={armSystem}
                  disabled={estopState !== 'SAFE_DISARMED'}
                >
                  <Power size={13} /> Arm System
                </button>
                {guardDownLatched && (
                  <button
                    type="button"
                    className="dlab-btn dlab-btn-danger"
                    onClick={restartEntireSupervisor}
                  >
                    <RefreshCw size={13} /> Cold-Restart Entire Supervisor
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Deterministic Millisecond Event Log */}
          <div className="dlab-card">
            <h3 className="dlab-h3" style={{ marginBottom: 8 }}>
              Deterministic Fault &amp; Interlock Event Log
            </h3>
            <div className="dlab-log-box">
              {logs.map((entry) => (
                <div key={entry.id} className="dlab-log-row">
                  <span className="dlab-mono" style={{ color: 'var(--text-muted)', fontSize: 10.5 }}>
                    [{entry.tsMs}]
                  </span>{' '}
                  <span
                    className="dlab-mono"
                    style={{
                      color:
                        entry.severity === 'critical'
                          ? 'var(--crimson)'
                          : entry.severity === 'warn'
                            ? 'var(--amber)'
                            : 'var(--emerald)',
                      fontWeight: 700,
                      fontSize: 10.5,
                    }}
                  >
                    {entry.source}:
                  </span>{' '}
                  <span style={{ color: 'var(--text-primary)', fontSize: 11 }}>{entry.message}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

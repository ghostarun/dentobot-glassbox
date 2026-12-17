# DentoBot Glass-Box — Keynote Presenter Guide

Interactive 3D surgical robotics presentation and explorable verification suite built for **Prof. Nirav & peers**, backed directly by DentoBot's authentic v3.1 URDF kinematics, MoveIt C++ collision guard metrics, and W8.6 error budget (`coreMath.json`).

---

## 1-Command Launch (Windows PowerShell 5.1)

```powershell
powershell -ExecutionPolicy Bypass -File .\start-dentobot-glassbox.ps1
```

- Automatically runs `npm run build` if `dist/` is missing (pass `-Rebuild` to force a fresh build).
- Serves `dist/` at **`http://127.0.0.1:4173`** via `npx vite preview --port 4173 --host 127.0.0.1 --strictPort` and opens your browser automatically.

---

## Keynote Keyboard Shortcuts

*(Active in **Keynote Mode** whenever focus is not inside a text input)*

| Shortcut | Action |
|---|---|
| `→` / `←` | Advance to Next / Previous Act |
| `1` – `6` | Jump directly to Act 1 through Act 6 |
| `P` | Toggle **Speaker Notes & Prof. Nirav Q&A Drawer** |

---

## The 6-Act Keynote Narrative Arc (~16 min + Live Q&A)

| Act | Key | Title | Timing | Core Proof Point for Prof. Nirav |
|---:|:---:|---|---:|---|
| **01** | `1` | **The Invisible Iceberg** | 2 min | Contrast 5 bench servos against **797,436 executable LOC**, **3,882 commits**, **11,132 Python tests**, **156 C++ GoogleTests**, **976 manifest-locked GUI controls**, and **40.4 ms p50** collision guard latency. |
| **02** | `2` | **End-to-End Clinical Pipeline** | 3 min | Walk Steps 0 → 10: SHA-256 `.dentocase`, isolated TotalSegmentator CUDA venv (tasks `298→115→113`), 40.0 mm TMJ lock, `C_traj` gating, Kabsch SVD registration (`FRE ≤ 0.75 mm`, `TRE ≤ 1.00 mm`), and 7-gate fail-closed hardware handshake. |
| **03** | `3` | **Live 3D Glass-Box Theatre** | 4 min | **Live Demo Highlight:** Select **`FDI 31`** and hit **Play Trajectory** to watch the real 5-DOF URDF v3.1 arm refuse motion fail-closed at **0.088 mm** on `lip_slab` (honest CAD + 18 actuator links). Then click **`W7.44 45.0 mm Unlock`** to show software-to-hardware feedback unlocking **52 valid trajectories** across FDI 42 / 34 / 44. |
| **04** | `4` | **Safety & Architecture Blueprint** | 3 min | Click **Native Backend Supervisor** & **C++ Collision Guard**: Docker-free ROS 2 Jazzy supervisor latching `DEGRADED_GUARD_DOWN`, zero-ROS SlicerCAT shell over `127.0.0.1:47811` (0.5 s heartbeat, zero command synthesis), and certified-far AABB + swept-segment bisection. |
| **05** | `5` | **6-Tooth Parity & C0–C11 Commissioning** | 2.5 min | Toggle `40.0 mm Locked Clinical` vs `W7.44 45.0 mm Study` (**0.000000 mm** native-to-host parity). Highlight **C2 EEPROM Audit** catching the real physical ID 2 vs ID 4 mismatch (D6) with torque OFF, plus power-cycle homing expiry (`C6/C9/C10/C11`). |
| **06** | `6` | **Interactive Glass-Box Verification** | 1.5 min | Deliver closing thesis (*"software intelligence governing geometry down to 0.088 mm before a single actuator is energized"*) and click **Enter Explorable Algorithm Lab** for live interactive Q&A. |

---

## The 5 Explorable Algorithm Labs

Switch to **Explorable Labs** from the top navigation bar (or Act 6 CTA) to verify every equation live in the browser:

1. **`01 · Frames & 5-DOF FK`** — Interactive 9-transform URDF v3.1 serial chain (`R-P-P-R-R`), CBCT RAS → `base_link` → TCP coordinate propagation, Rodrigues TMJ jaw opening (40/45 mm caps), and Audit H-04 gates.
2. **`02 · Kabsch SVD & TRE`** — Live Jacobi 3×3 Proper Rigid Kabsch SVD solver (`det = +1`), Fitzpatrick–West analytical TRE heatmap, Audit H-05 `+0.50 mm` contact bias, and Leave-One-Out (LOO) outlier perturbation diagnostics.
3. **`03 · C-02a Swept Guard`** — Continuous clearance certificate `d(a) + d(b) − T > 2 × 1.000 mm`, interactive recursive anti-tunneling bisection tree (depth ≤ 12), and the authentic FDI 31 **0.088 mm** refusal replay.
4. **`04 · Spline & W8.6 Budget`** — P1–P4 clinical drill phases, Fritsch–Carlson 50 Hz monotone cubic Hermite spline (zero overshoot), Euler–Bernoulli tool flexion, and 32-corner Jacobian backlash / 2,000-sample Monte Carlo error budget.
5. **`05 · Safety Interlocks`** — 50 Hz `RuntimeMonitor`, 0.25 s serial watchdog, `127.0.0.1:47811` JSON relay fault injection, 5-gate pneumatic spindle interlock + deadman foot pedal, and permanent `DEGRADED_GUARD_DOWN` supervisor latch.

---

## Presenter Pro Tips

- **Pre-flight check (2 min before presenting):** Run `.\start-dentobot-glassbox.ps1`, press `3` to verify WebGL 3D rendering at full framerate, and toggle `P` once to confirm speaker notes readability on your presenter screen.
- **Handling tough technical Q&A:** Every Act's `P` drawer includes a pre-prepared **Prof. Nirav Q&A** card with exact verified numbers and file/test citations. For math questions, jump straight into the corresponding Explorable Lab and perturb a parameter live.

---

## Folder Structure

```text
dentobot-glassbox/
├── src/
│   ├── components/         # 3D Three.js RobotScene3D, KeynoteMode, DefenseDeckModal & ExecutiveHandout
│   ├── labs/               # 5 Explorable Math Labs, W8.6 2,000-sample Monte Carlo & Tornado SVG
│   ├── data/               # coreMath.json, v3.1 URDF kinematics & WCAG AAA themes
│   └── styles/             # Semantic theme variables (Surgical Ivory & Blueprint Vellum)
├── scripts/
│   ├── build-portable.mjs  # Builds standalone offline single-file HTML defense deck
│   └── verify-sim-accuracy.mjs # Numerical verification against coreMath.json invariants
├── docs/patches/           # Per-release patch logs
├── CHANGELOG.md
└── LICENSE
```

## Setup, Verification & Portable Build (Windows PowerShell 5.1)

Requires **Node.js 20+**.

```powershell
# Install dependencies & build
npm install
npm run build

# Run numerical simulation verification
node .\scripts\verify-sim-accuracy.mjs

# Build standalone single-file offline HTML defense deck (dist-portable/)
node .\scripts\build-portable.mjs
```

> **Zero-Install Offline Preview:** Download `DentoBot-GlassBox-v4-Portable.html` from [**GitHub Releases**](https://github.com/ghostarun/dentobot-glassbox/releases/latest) and open it directly in any modern browser.

## Changelog & License
- **Changelog:** [CHANGELOG.md](./CHANGELOG.md) · [docs/patches/README.md](./docs/patches/README.md)
- **License:** [MIT License](./LICENSE)

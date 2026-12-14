# DentoBot Glass-Box v2 — Visual, Architectural & Performance Upgrade Plan

**Target Workspace:** `C:\Users\tarun\.t3\projects\x1-local-repair\dentobot-glassbox\`  
**Baseline Audited:** v1.0.0 (`dist/assets/index-*.js` = **906.69 kB** single chunk / **246.97 kB** gzip; `index-*.css` = **11.72 kB**)  
**Verified Invariants Preserved:** `0.0007 mm` URDF v3.1 FK parity, 1:1 Lab→3D preset mapping across all 7 Lab 1 poses, `0` Three.js BufferGeometry warnings, full WebGL GPU disposal on unmount, keyboard modifier guards.

---

## 1. Deep Audit Findings (v1 Baseline)

| Area | v1 Bottleneck / Gap | Root Cause | v2 Resolution |
| :--- | :--- | :--- | :--- |
| **Bundle & First Paint** | Single `906.69 kB` JS bundle loaded on initial Act 1 visit | `src/data/dentobotData.ts` imported `* as THREE` solely for `computeV31ForwardKinematics`; `ExplorableLabHub` & `RobotScene3D` were statically imported; no Vite `manualChunks`. | Decouple `computeV31ForwardKinematics` into `src/data/v31Kinematics3D.ts`; configure Vite `manualChunks` (`vendor-react`, `vendor-three`, `vendor-icons`); `React.lazy` + `<Suspense>` on `RobotScene3D`, `ExplorableLabHub`, and `ExecutiveHandout`. |
| **3D Studio Realism** | Flat diffuse lighting without shadows or metallic studio reflections; abrupt camera jumps; no live milling cues | Standard directional lights without `PCFSoftShadowMap`, no PBR `scene.environment`, snap-only `cam.position.set()`, static burr tip during `P3 · MILLING`. | Add procedural `PMREMGenerator` studio room environment (0 external HDR downloads), `PCFSoftShadowMap` shadows + floor shadow receiver, volumetric `+Z` laser alignment cone, pre-allocated 64-particle micro-spark/cooling-mist emitter during `P3 · MILLING`, and smooth damped camera presets (`Overview`, `Oral Cavity Close-Up`, `Lip-Slab Gap Zoom`, `Top-Down Arch`). |
| **3D Interactive Exploration** | Users must leave Act 3 to jog `J1..J5` in Lab 1 | No inline joint sliders in `RobotScene3D`. | Add collapsible **Live Joint Override Drawer (`J1..J5`)** inside the 3D Stage with exact v3.1 URDF joint limits, real-time TCP (mm) readout, live clearance estimation, and one-click `Reset to Preset`. |
| **Hardware Feedback Story** | `40.0 mm` vs `45.0 mm (W7.44)` contrast requires toggling table modes in Act 5 | No dedicated visual side-by-side impact comparator showing survivor counts and clearance jumps at a glance. | Ship `src/components/OpeningImpactComparator.tsx` contrasting frozen `40.0 mm` (`0.088 mm` refusal, `0` survivors) vs `W7.44 45.0 mm` (`52` survivors: `FDI 42` 28, `FDI 34` 12, `FDI 44` 12) in Act 3 and Act 5 with one-click 3D jump triggers. |
| **Executive Takeaway** | No printable artifact for Prof. Nirav / committee review | Dark-mode SPA only, no `@media print` stylesheet. | Ship `src/components/ExecutiveHandout.tsx` — one-click `"Executive Handout"` button in Navbar & Act 6 opening a crisp 2-page print-to-PDF summary (Iceberg Metrics, 6-Tooth Parity Table, `0.088 mm` Safety Proof, Architecture Summary, `C0–C11` Ladder) with dedicated `@media print` styling. |

---

## 2. Implementation Architecture

### 2.1 Code-Splitting & Lazy Chunks
1. **`src/data/v31Kinematics3D.ts`** — Moves `computeV31ForwardKinematics`, `V31FKResult`, and `FKFrameResult` out of `dentobotData.ts` so `dentobotData.ts` stays 100% pure TypeScript/JSON with zero `three` import.
2. **`vite.config.ts`** — Explicit `build.rollupOptions.output.manualChunks`:
   - `vendor-three`: `node_modules/three/`
   - `vendor-react`: `node_modules/react/`, `node_modules/react-dom/`, `node_modules/scheduler/`
   - `vendor-icons`: `node_modules/lucide-react/`
3. **Lazy Boundaries & Skeletons:**
   - `App.tsx`: `React.lazy(() => import('./labs/ExplorableLabHub'))` + `React.lazy(() => import('./components/ExecutiveHandout'))`
   - `KeynoteMode.tsx`: `React.lazy(() => import('./RobotScene3D'))`
   - Sleek obsidian-glass shimmer skeleton loaders (`.glass-skeleton`) prevent layout shift while chunks load.

### 2.2 3D Cinema & Telemetry Upgrades (`src/components/RobotScene3D.tsx`)
- **Procedural PBR Studio Environment:** Lightweight offscreen light-box scene baked once via `THREE.PMREMGenerator.fromScene(envScene, 0.04)` into `scene.environment`; temporary scene & render target cleanly disposed on unmount.
- **Soft Shadow Maps:** `PCFSoftShadowMap` with `1024×1024` directional key light shadow camera + transparent `ShadowMaterial` floor catcher below the studio grid.
- **Volumetric Laser Alignment Cone:** Translucent `AdditiveBlending` cone extending along canonical `+Z` (`burrAxisStudio`) from `pTcp`, dynamically modulating color/intensity across `HOME`, `P1/P2`, `P3 · MILLING`, and `FAIL-CLOSED HALT`.
- **Pre-Allocated Micro-Spark / Cooling-Mist Emitter:** 64-vertex `THREE.Points` geometry with procedural radial glow `CanvasTexture`, zero per-frame allocations, spraying mist + sparks from the burr tip during `P3 · MILLING` on passing/unlocked scenarios.
- **Smooth Damped Camera Presets:** `Overview`, `Oral Cavity Close-Up`, `Lip-Slab Gap Zoom`, `Top-Down Arch` smoothly lerp `camera.position` & `controls.target` inside `animate()` and cancel immediately on user pointer drag (`controls` `'start'` event).
- **Inline `J1..J5` Live Joint Override Drawer:** Toggleable frosted drawer with 5 calibrated sliders matching `ACTIVE_JOINTS` limits (`deg`/`mm`), real-time `TCP (X, Y, Z)` mm readout, live geometric clearance calculation against `lip_slab`, and `Reset to Preset`.

### 2.3 Interactive `40.0 mm` vs `45.0 mm (W7.44)` Comparator (`src/components/OpeningImpactComparator.tsx`)
- Contrasts frozen clinical `40.0 mm` policy against the offline `W7.44 45.0 mm` advisor study across `FDI 31`, `FDI 34`, `FDI 42`, and `FDI 44`, showing exact clearances (`0.088 mm` → `1.156–1.812 mm`), survivor counts (`0` → `52`), and direct buttons to load either state live in the 3D Stage.

### 2.4 Executive Handout / Print-to-PDF Mode (`src/components/ExecutiveHandout.tsx`)
- Accessible from both the top Navbar and Act 6 (`Export Executive Handout`).
- Preview modal with `"Print / Save as PDF"` (`window.print()`) + `@media print` CSS rules that render a sharp, high-contrast 2-page archival brief on white paper with zero dark-theme ink bleed.

---

## 3. Verification Results (Verified)
- [x] `npx tsc --noEmit` exits `0` with zero type errors.
- [x] `npm run build` exits `0` and produces separated chunks:
  - **Before (v1):** Single `dist/assets/index-*.js` = **906.69 kB** (**246.97 kB** gzip) loaded on initial paint.
  - **After (v2):** Initial first-paint JS (`index` 91.31 kB + `vendor-react` 142.93 kB + `vendor-icons` 22.00 kB) = **256.24 kB** (**76.77 kB** gzip) — **71.7% raw / 68.9% gzip reduction** on first paint!
  - **Lazy On-Demand Chunks:** `vendor-three` (523.31 kB / 130.77 kB gzip) + `RobotScene3D` (35.65 kB / 12.00 kB gzip) loaded only on Act 3; `ExplorableLabHub` (118.70 kB / 34.27 kB gzip) loaded only in Explorable Lab; `ExecutiveHandout` (10.51 kB / 3.50 kB gzip) loaded only on Executive Handout export.
- [x] Preview server smoke test verified HTTP `200` on `/` and all 8 emitted CSS/JS chunks, and cleanly terminated afterward.
- [x] All v1 QA invariants preserved (`0` BufferGeometry warnings, full WebGL/PMREM/CanvasTexture disposal, `0.000678 mm` max URDF FK error across all 7 canonical poses, 1:1 Lab→3D preset jumps, keyboard modifier guards).

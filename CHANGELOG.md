# Changelog — DentoBot Glass-Box (Dental Robotics 3D Kinematics & Defense Deck)

All notable changes to **DentoBot Glass-Box** (`dentobot-glassbox/`) are documented in this file.

This project follows [Semantic Versioning](https://semver.org/) (`MAJOR.MINOR.PATCH`) and [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Detailed per-release engineering patch logs live under [`docs/patches/`](./docs/patches/README.md).

---

## [Unreleased]

- Presentation polish & removal of any leftover non-engineering copy to keep IEEE/thesis-grade clarity.
- Kinematic parameter, URDF geometry, and defense slide alignment with Tarun's active DentoBot thesis deliverables.
- Interactive 3D FPS & portable offline HTML verification pass.

---

## [4.0.0] — 2026-12-14

**Patch log:** [`docs/patches/v4.0.0-hardened-baseline.md`](./docs/patches/v4.0.0-hardened-baseline.md) · **Git tag:** `v4.0.0` · **Baseline commit:** `bf14f76`

### Added
- **W8.6 Deterministic Monte Carlo & OAT Tornado (`src/labs/TornadoMonteCarloPanel.tsx`, `mathUtils.ts`):** 2,000-sample `Mulberry32` (seed `20261203`) + `Box-Muller` Gaussian Monte Carlo and 7-parameter OAT sensitivity tornado with exact 6x5 URDF Jacobian, Euler-Bernoulli beam flexion, headmount slip, burr overhang tilt, and bias-inclusive TRE (Audit H-05).
- **Interactive Rigidity & Export Controls:** Flexural Rigidity `EI` & Leadscrew Backlash sliders with 1-click IEEE/ASME vector SVG and 2,000-trial CSV export.
- **Dual-Jaw Molar 3D Co-Design:** Three.js robot scene with `v3.1` vs `v3.2` stiff-beam morphing and unified `0.088 mm` min clearance / `0.912 mm` deficit invariant (`DB-02`).
- **WCAG AAA Light Themes & Portable Defense Deck:** Surgical Ivory & Blueprint Vellum (`>= 7:1` contrast via semantic CSS variables, `DB-01`) plus single-file portable HTML defense deck builder (`scripts/build-portable.mjs`).
- **Governance:** Established `CHANGELOG.md` and `docs/patches/` release workflow.

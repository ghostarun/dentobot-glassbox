# DentoBot Glass-Box Patch Update Logs & Release Process

This directory stores detailed per-version engineering patch logs for every **DentoBot Glass-Box** release.

## Patch Index

| Version | Date | Scope | Git Tag | Patch Log |
| :---: | :---: | :--- | :---: | :--- |
| **v4.0.0** | 2026-12-14 | WCAG AAA Light Themes, W8.6 2,000-Sample Monte Carlo + Tornado SVG, Dual-Jaw 3D Co-Design & Portable Deck Baseline | `v4.0.0` | [v4.0.0-hardened-baseline.md](./v4.0.0-hardened-baseline.md) |

---

## Mandatory Release & Version Control Workflow

1. **Bump SemVer (`MAJOR.MINOR.PATCH`)** in `dentobot-glassbox/package.json`.
2. **Update Changelogs:** Add an entry to `dentobot-glassbox/CHANGELOG.md`, create `dentobot-glassbox/docs/patches/vX.Y.Z-<slug>.md`, update this index table, and update the root `CHANGELOG.md` fleet matrix.
3. **Verify (only when no game is running):** `npm run build; node scripts/verify-sim-accuracy.mjs`.
4. **Commit & Tag:** `git commit -m "release(vX.Y.Z): <summary>"` + `git tag -a vX.Y.Z -m "DentoBot Glass-Box vX.Y.Z"`, then `git push origin main --tags`.

import React, { useEffect, useRef, useState } from 'react';
import {
  Presentation,
  FlaskConical,
  ShieldCheck,
  BookOpenText,
  FileText,
  Palette,
  Check,
  GraduationCap
} from 'lucide-react';
import { KEYNOTE_ACTS } from '../data/dentobotData';
import { DENTO_THEMES, type DentoThemeId } from '../data/themes';

export type AppMode = 'keynote' | 'labs';

interface NavbarProps {
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  activeAct: number;
  onSelectAct: (index: number) => void;
  presenterNotesOpen: boolean;
  onTogglePresenterNotes: () => void;
  onOpenHandout: () => void;
  onOpenDefenseDeck: () => void;
  themeId: DentoThemeId;
  onSelectTheme: (id: DentoThemeId) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  mode,
  onModeChange,
  activeAct,
  onSelectAct,
  presenterNotesOpen,
  onTogglePresenterNotes,
  onOpenHandout,
  onOpenDefenseDeck,
  themeId,
  onSelectTheme
}) => {
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const activeTheme = DENTO_THEMES.find((t) => t.id === themeId) ?? DENTO_THEMES[0];

  useEffect(() => {
    if (!themeMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [themeMenuOpen]);

  return (
    <header className="navbar-shell">
      {/* Brand Lockup */}
      <div className="brand-lockup">
        <div className="brand-orb" aria-hidden="true">
          <ShieldCheck size={18} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontWeight: 700, fontSize: 14.5, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
              DentoBot Glass-Box
            </span>
            <span className="status-badge cyan" style={{ padding: '2px 8px', fontSize: 10 }}>
              LAB COMPANION · SIMBUS
            </span>
          </div>
          <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 1 }}>
            5-DOF URDF v3.1 · 5 Tools (7–18 mm) · 1.000 mm Floor
          </div>
        </div>
      </div>

      {/* Act Pills (Visible in Keynote Mode on Desktop) */}
      {mode === 'keynote' && (
        <nav className="act-pill-strip" aria-label="Keynote acts">
          {KEYNOTE_ACTS.map((act) => (
            <button
              key={act.id}
              type="button"
              className={`act-pill ${activeAct === act.index ? 'active' : ''}`}
              onClick={() => onSelectAct(act.index)}
            >
              {act.shortLabel}
            </button>
          ))}
        </nav>
      )}

      {/* Right Controls: Mode Switcher + Presenter Notes */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div className="mode-switcher" role="tablist" aria-label="Application mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'labs'}
            className={`mode-btn ${mode === 'labs' ? 'active' : ''}`}
            onClick={() => onModeChange('labs')}
          >
            <FlaskConical size={14} />
            Lab Companion
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'keynote'}
            className={`mode-btn ${mode === 'keynote' ? 'active' : ''}`}
            onClick={() => onModeChange('keynote')}
          >
            <Presentation size={14} />
            Full Overview
          </button>
        </div>

        {/* Theme Profile Switcher */}
        <div className="theme-picker-wrap" ref={menuRef}>
          <button
            type="button"
            className={`btn-ghost ${themeMenuOpen ? 'active-toggle' : ''}`}
            style={{ padding: '7px 10px', fontSize: 12 }}
            onClick={() => setThemeMenuOpen((v) => !v)}
            title="Switch Color Theme Profile"
            aria-expanded={themeMenuOpen}
          >
            <span className="theme-swatch-dot" style={{ background: activeTheme.swatches[1] }} />
            <Palette size={13} />
            <span className="nav-theme-label">{activeTheme.name}</span>
          </button>

          {themeMenuOpen && (
            <div className="theme-popover" role="menu" aria-label="Color theme profiles">
              <div className="theme-popover-title mono">COLOR THEME PROFILES</div>
              {DENTO_THEMES.map((t) => {
                const isActive = t.id === themeId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isActive}
                    className={`theme-option ${isActive ? 'active' : ''}`}
                    onClick={() => {
                      onSelectTheme(t.id);
                      setThemeMenuOpen(false);
                    }}
                  >
                    <span className="theme-swatches" aria-hidden="true">
                      {t.swatches.map((hex, idx) => (
                        <span key={idx} className="theme-swatch-chip" style={{ background: hex }} />
                      ))}
                    </span>
                    <span style={{ flex: 1, textAlign: 'left', minWidth: 0 }}>
                      <span className="theme-opt-name">{t.name}</span>
                      <span className="theme-opt-vibe">{t.vibe}</span>
                    </span>
                    {isActive && <Check size={14} style={{ color: 'var(--cyan)', flexShrink: 0 }} />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          className="btn-ghost"
          style={{ padding: '7px 11px', fontSize: 12, borderColor: 'var(--border-glow)' }}
          onClick={onOpenDefenseDeck}
          title="Open Prof. Nirav Faculty Defense Q&A Deck (10 Verified Technical Defenses)"
        >
          <GraduationCap size={14} style={{ color: 'var(--emerald)' }} />
          <span className="nav-defense-label">Defense Q&amp;A</span>
        </button>

        <button
          type="button"
          className="btn-ghost"
          style={{ padding: '7px 11px', fontSize: 12, borderColor: 'var(--border-glow)' }}
          onClick={onOpenHandout}
          title="Export Prof. Nirav 2-Page Executive Handout (Print / Save as PDF)"
        >
          <FileText size={14} style={{ color: 'var(--cyan)' }} />
          <span className="nav-handout-label">Executive Handout</span>
        </button>

        {mode === 'keynote' && (
          <button
            type="button"
            className={`btn-ghost ${presenterNotesOpen ? 'active-toggle' : ''}`}
            style={{ padding: '7px 11px', fontSize: 12 }}
            onClick={onTogglePresenterNotes}
            title="Toggle Presenter Speaker Notes (Press P)"
          >
            <BookOpenText size={14} />
            <span className="mono" style={{ fontSize: 11 }}>P</span>
          </button>
        )}
      </div>
    </header>
  );
};

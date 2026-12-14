import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { FlaskConical, FileText, GraduationCap } from 'lucide-react';
import { Navbar, AppMode } from './components/Navbar';
import { KeynoteMode } from './components/KeynoteMode';
import { ALL_SCENARIO_PRESETS, KEYNOTE_ACTS } from './data/dentobotData';
import { applyDentoTheme, getSavedDentoTheme, type DentoThemeId } from './data/themes';
import type { LabId } from './labs/ExplorableLabHub';
import type { ProveLiveAction } from './components/DefenseDeckModal';
import type { SceneExternalOverride } from './components/RobotScene3D';

const ExplorableLabHub = lazy(() => import('./labs/ExplorableLabHub'));
const ExecutiveHandout = lazy(() => import('./components/ExecutiveHandout'));
const DefenseDeckModal = lazy(() => import('./components/DefenseDeckModal'));

const LabHubSkeleton: React.FC = () => (
  <div className="glass-panel" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 18 }}>
    <div className="glass-skeleton" style={{ height: 112, borderRadius: 16 }} />
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 10 }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="glass-skeleton" style={{ height: 64, borderRadius: 14 }} />
      ))}
    </div>
    <div
      className="glass-skeleton"
      style={{
        height: 440,
        borderRadius: 16,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10
      }}
    >
      <FlaskConical size={30} style={{ color: 'var(--cyan)' }} />
      <div className="mono" style={{ fontSize: 12, color: 'var(--cyan)', letterSpacing: '0.08em', fontWeight: 700 }}>
        LOADING EXPLORABLE ALGORITHM LAB SUITE…
      </div>
      <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
        Hydrating 5-DOF URDF FK · Kabsch SVD · C-02a Bisection · W8.6 Tornado &amp; MC
      </div>
    </div>
  </div>
);

const HandoutSkeleton: React.FC = () => (
  <div
    className="handout-print-root"
    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
  >
    <div
      className="glass-panel"
      style={{ padding: '26px 34px', display: 'flex', alignItems: 'center', gap: 12 }}
    >
      <FileText size={20} style={{ color: 'var(--cyan)' }} />
      <span className="mono" style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>
        Preparing 2-Page Executive Handout…
      </span>
    </div>
  </div>
);

const DefenseDeckSkeleton: React.FC = () => (
  <div
    className="defense-modal-backdrop"
    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
  >
    <div
      className="glass-panel"
      style={{ padding: '26px 34px', display: 'flex', alignItems: 'center', gap: 12 }}
    >
      <GraduationCap size={20} style={{ color: 'var(--cyan)' }} />
      <span className="mono" style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>
        Loading Prof. Nirav Faculty Defense Q&amp;A Deck…
      </span>
    </div>
  </div>
);

function resolvePresetId(rawId: string): string {
  const norm = rawId.trim().toLowerCase();
  const exact = ALL_SCENARIO_PRESETS.find((p) => p.id === norm);
  if (exact) return exact.id;
  if (norm.includes('14')) return 'fdi_14';
  if (norm.includes('11')) return 'fdi_11';
  if (norm.includes('31')) return 'fdi_31';
  if (norm.includes('34')) return 'fdi_34';
  if (norm.includes('44')) return 'fdi_44';
  if (norm.includes('42')) return 'fdi_42';
  if (norm.includes('45') || norm.includes('w744') || norm.includes('unlock')) {
    return 'w744_unlock';
  }
  if (norm.includes('zero') || norm.includes('home')) return 'draft_zero';
  return 'fdi_31';
}

export const App: React.FC = () => {
  const [mode, setMode] = useState<AppMode>('labs');
  const [activeAct, setActiveAct] = useState<number>(0);
  const [activeLab, setActiveLab] = useState<LabId>('stage3d');
  const [labScenario, setLabScenario] = useState<string | null>(null);
  const [labScenarioSignal, setLabScenarioSignal] = useState<number>(0);
  const [scenePresetId, setScenePresetId] = useState<string>('fdi_31');
  const [externalJumpSignal, setExternalJumpSignal] = useState<number>(0);
  const [externalSceneOverride, setExternalSceneOverride] = useState<SceneExternalOverride | null>(null);
  const [externalCommCode, setExternalCommCode] = useState<string | null>(null);
  const [presenterNotesOpen, setPresenterNotesOpen] = useState<boolean>(false);
  const [handoutOpen, setHandoutOpen] = useState<boolean>(false);
  const [defenseDeckOpen, setDefenseDeckOpen] = useState<boolean>(false);
  const [printPortalReady, setPrintPortalReady] = useState<boolean>(false);
  const [themeId, setThemeId] = useState<DentoThemeId>(() => getSavedDentoTheme());

  useEffect(() => {
    applyDentoTheme(themeId);
  }, [themeId]);

  // DB-07 fix: quietly hydrate the lazy ExecutiveHandout print portal after initial paint
  // so Ctrl+P from Keynote, Labs, or Defense Q&A always prints the crisp 2-page Handout (never a blank page!)
  useEffect(() => {
    const timer = window.setTimeout(() => setPrintPortalReady(true), 240);
    const onBeforePrint = () => setPrintPortalReady(true);
    window.addEventListener('beforeprint', onBeforePrint);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('beforeprint', onBeforePrint);
    };
  }, []);

  const handleSelectAct = useCallback((idx: number) => {
    const clamped = Math.max(0, Math.min(KEYNOTE_ACTS.length - 1, idx));
    setActiveAct(clamped);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleJumpTo3D = useCallback((presetId: string, override?: SceneExternalOverride) => {
    setExternalSceneOverride(override ?? null);
    setScenePresetId(resolvePresetId(presetId));
    setExternalJumpSignal((n) => n + 1);
    setMode('labs');
    setActiveLab('stage3d');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleEnterLabs = useCallback(() => {
    setPresenterNotesOpen(false);
    setMode('labs');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenHandout = useCallback(() => {
    setPresenterNotesOpen(false);
    setDefenseDeckOpen(false);
    setHandoutOpen(true);
  }, []);

  const handleOpenDefenseDeck = useCallback(() => {
    setPresenterNotesOpen(false);
    setHandoutOpen(false);
    setDefenseDeckOpen(true);
  }, []);

  const handleProveLive = useCallback(
    (action: ProveLiveAction) => {
      setDefenseDeckOpen(false);
      setPresenterNotesOpen(false);
      if (action.type === '3d') {
        handleJumpTo3D(action.presetId, action.camera ? { camera: action.camera } : undefined);
      } else if (action.type === 'act') {
        setExternalCommCode(action.commCode ?? null);
        setExternalJumpSignal((n) => n + 1);
        setMode('keynote');
        setActiveAct(action.actIndex);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setActiveLab(action.labId);
        setLabScenario(action.labScenario ?? null);
        setLabScenarioSignal((n) => n + 1);
        setMode('labs');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [handleJumpTo3D]
  );

  // Global Keynote Keyboard Navigation (Left/Right arrows, 1-6 act jump, P speaker notes)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (handoutOpen || defenseDeckOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (mode !== 'keynote') return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveAct((a) => Math.min(KEYNOTE_ACTS.length - 1, a + 1));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveAct((a) => Math.max(0, a - 1));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        setPresenterNotesOpen((v) => !v);
      } else if (e.key >= '1' && e.key <= '6') {
        e.preventDefault();
        const idx = parseInt(e.key, 10) - 1;
        setActiveAct(idx);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, handoutOpen, defenseDeckOpen]);

  return (
    <>
      <div className="app-screen-only" style={{ minHeight: '100vh', position: 'relative' }}>
        <div className="studio-backdrop" aria-hidden="true" />

        <Navbar
          mode={mode}
          onModeChange={(nextMode) => {
            setMode(nextMode);
            if (nextMode === 'labs') setPresenterNotesOpen(false);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          activeAct={activeAct}
          onSelectAct={handleSelectAct}
          presenterNotesOpen={presenterNotesOpen}
          onTogglePresenterNotes={() => setPresenterNotesOpen((v) => !v)}
          onOpenHandout={handleOpenHandout}
          onOpenDefenseDeck={handleOpenDefenseDeck}
          themeId={themeId}
          onSelectTheme={setThemeId}
        />

        {mode === 'keynote' ? (
          <KeynoteMode
            activeAct={activeAct}
            onSelectAct={handleSelectAct}
            scenePresetId={scenePresetId}
            onScenePresetChange={setScenePresetId}
            externalJumpSignal={externalJumpSignal}
            externalSceneOverride={externalSceneOverride}
            onSceneOverrideChange={setExternalSceneOverride}
            externalCommCode={externalCommCode}
            presenterNotesOpen={presenterNotesOpen}
            onClosePresenterNotes={() => setPresenterNotesOpen(false)}
            onEnterLabs={handleEnterLabs}
            onOpenHandout={handleOpenHandout}
            onOpenDefenseDeck={handleOpenDefenseDeck}
          />
        ) : (
          <div style={{ position: 'relative', zIndex: 1, paddingTop: 94, paddingBottom: 64 }}>
            <div style={{ width: 'min(1360px, calc(100vw - 32px))', margin: '0 auto' }}>
              <Suspense fallback={<LabHubSkeleton />}>
                <ExplorableLabHub
                  onJumpTo3D={(pid) => handleJumpTo3D(pid)}
                  activeLab={activeLab}
                  onActiveLabChange={setActiveLab}
                  labScenario={labScenario}
                  labScenarioSignal={labScenarioSignal}
                  scenePresetId={scenePresetId}
                  onScenePresetChange={setScenePresetId}
                  externalJumpSignal={externalJumpSignal}
                  externalSceneOverride={externalSceneOverride}
                />
              </Suspense>
            </div>
          </div>
        )}
      </div>

      {/* Interactive Executive Handout Overlay (when open) OR Hidden Print-Ready Portal (for Ctrl+P anywhere) */}
      {handoutOpen ? (
        <Suspense fallback={<HandoutSkeleton />}>
          <ExecutiveHandout
            activePresetId={scenePresetId}
            activeMode={mode}
            onClose={() => setHandoutOpen(false)}
          />
        </Suspense>
      ) : (
        printPortalReady && (
          <div className="print-only-portal" aria-hidden="true">
            <Suspense fallback={null}>
              <ExecutiveHandout
                activePresetId={scenePresetId}
                activeMode={mode}
                printOnly
                onClose={() => setHandoutOpen(false)}
              />
            </Suspense>
          </div>
        )
      )}

      {/* Lazy-Loaded Prof. Nirav Faculty Defense Q&A Deck Modal */}
      {defenseDeckOpen && (
        <Suspense fallback={<DefenseDeckSkeleton />}>
          <DefenseDeckModal
            onClose={() => setDefenseDeckOpen(false)}
            onProveLive={handleProveLive}
          />
        </Suspense>
      )}
    </>
  );
};

export default App;

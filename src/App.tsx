import { lazy, Suspense, useCallback, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AnalysisProgress } from './components/analysis/AnalysisProgress';
import { ImportView } from './components/import/ImportView';
import { Footer } from './components/layout/Footer';
import { Header, type ReviewHeaderMeta } from './components/layout/Header';
import { DEFAULT_ANALYSIS_DEPTH } from './core/analyzer';
import { parsePgnToGameSummary, PgnParseError } from './core/pgnParser';
import { useGameAnalysis } from './hooks/useGameAnalysis';
import { useUserPreferences } from './hooks/useUserPreferences';
import type { GameSummary, OpeningInfo } from './types/chess';
import { playChessSound } from './utils/chessSounds';

const ReviewView = lazy(() =>
  import('./components/review/ReviewView').then((module) => ({
    default: module.ReviewView,
  })),
);

function ReviewViewFallback() {
  return (
    <div className="mx-auto flex flex-1 items-center justify-center gap-2.5 px-4 py-24 text-sm text-[#b5b0a6]">
      <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
      <span>Carregando tela de revisão...</span>
    </div>
  );
}

interface ActiveOpeningOverride {
  analysisKey: string;
  opening?: OpeningInfo;
}

export function App() {
  const {
    status,
    analysis,
    analyzingGame,
    progress,
    error: analysisError,
    isRestoredFromCache,
    startAnalysis,
    cancelAnalysis,
    clearAnalysis,
    clearError,
    getEngineClient,
  } = useGameAnalysis();

  const {
    boardTheme,
    setBoardTheme,
    soundEnabled,
    setSoundEnabled,
    recentUsernames,
    addRecentUsername,
    removeRecentUsername,
  } = useUserPreferences();

  const handleToggleSound = useCallback(() => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    // Feedback imediato (e desbloqueio do AudioContext no gesto do usuário)
    if (next) {
      playChessSound('move');
    }
  }, [soundEnabled, setSoundEnabled]);

  const [parseError, setParseError] = useState<string | null>(null);
  const [openingOverride, setOpeningOverride] = useState<ActiveOpeningOverride | null>(null);

  const handleClearErrors = () => {
    setParseError(null);
    clearError();
  };

  const handleSelectGame = (game: GameSummary) => {
    handleClearErrors();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void startAnalysis(game, DEFAULT_ANALYSIS_DEPTH);
  };

  const handleSubmitPgn = (rawPgn: string) => {
    handleClearErrors();
    try {
      const { summary } = parsePgnToGameSummary(rawPgn);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      void startAnalysis(summary, DEFAULT_ANALYSIS_DEPTH);
    } catch (err) {
      const message =
        err instanceof PgnParseError
          ? err.message
          : 'Não foi possível validar o PGN informado.';
      setParseError(message);
    }
  };

  const handleBackToImport = () => {
    handleClearErrors();
    if (status === 'analyzing') {
      cancelAnalysis();
    } else {
      clearAnalysis();
    }
  };

  const isAnalyzing = status === 'analyzing' && analyzingGame !== null;
  const isCompleted = status === 'completed' && analysis !== null;
  const externalError = parseError || analysisError;

  const analysisKey = analysis ? `${analysis.game.id}-${analysis.analyzedAt}` : '';

  const handleOpeningChange = useCallback(
    (opening?: OpeningInfo) => {
      if (!analysisKey) return;
      setOpeningOverride((prev) => {
        if (
          prev &&
          prev.analysisKey === analysisKey &&
          prev.opening?.eco === opening?.eco &&
          prev.opening?.name === opening?.name
        ) {
          return prev;
        }
        return { analysisKey, opening };
      });
    },
    [analysisKey],
  );

  const headerOpening =
    openingOverride && openingOverride.analysisKey === analysisKey
      ? openingOverride.opening
      : analysis?.opening;

  const reviewHeaderMeta: ReviewHeaderMeta | undefined = isCompleted
    ? {
        opening: headerOpening,
        timeControl: analysis.game.timeControl,
        gameUrl: analysis.game.url,
      }
    : undefined;

  const headerMode = isCompleted ? 'review' : isAnalyzing ? 'analyzing' : 'import';

  return (
    <div
      className={`flex min-h-screen flex-col overflow-x-clip bg-[#161512] text-[#f3f1ed] ${
        isCompleted ? 'lg:h-dvh lg:overflow-hidden' : ''
      }`}
    >
      <Header
        mode={headerMode}
        onBack={handleBackToImport}
        reviewMeta={reviewHeaderMeta}
        boardTheme={boardTheme}
        onSelectBoardTheme={setBoardTheme}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
      />

      <main className={isCompleted ? 'flex-1 lg:flex lg:min-h-0 lg:flex-col' : 'flex-1'}>
        {/* Mantém ImportView montada para preservar a lista de partidas buscadas ao voltar/cancelar */}
        <div className={isAnalyzing || isCompleted ? 'hidden' : 'block'}>
          <ImportView
            externalError={externalError}
            onClearExternalError={handleClearErrors}
            onSelectGame={handleSelectGame}
            onSubmitPgn={handleSubmitPgn}
            recentUsernames={recentUsernames}
            onAddRecentUsername={addRecentUsername}
            onRemoveRecentUsername={removeRecentUsername}
          />
        </div>

        {isAnalyzing && (
          <AnalysisProgress
            game={analyzingGame}
            progress={progress}
            depth={DEFAULT_ANALYSIS_DEPTH}
            onCancel={cancelAnalysis}
          />
        )}

        {isCompleted && (
          <Suspense fallback={<ReviewViewFallback />}>
            <ReviewView
              key={analysisKey}
              analysis={analysis}
              isRestoredFromCache={isRestoredFromCache}
              boardTheme={boardTheme}
              soundEnabled={soundEnabled}
              getEngineClient={getEngineClient}
              onOpeningChange={handleOpeningChange}
            />
          </Suspense>
        )}
      </main>

      <div className={isCompleted ? 'lg:hidden' : undefined}>
        <Footer />
      </div>
    </div>
  );
}

export default App;

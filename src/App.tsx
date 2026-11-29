import { lazy, Suspense, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AnalysisProgress } from './components/analysis/AnalysisProgress';
import { ImportView } from './components/import/ImportView';
import { Footer } from './components/layout/Footer';
import { Header } from './components/layout/Header';
import { DEFAULT_ANALYSIS_DEPTH } from './core/analyzer';
import { parsePgnToGameSummary, PgnParseError } from './core/pgnParser';
import { useGameAnalysis } from './hooks/useGameAnalysis';
import type { GameSummary } from './types/chess';

const ReviewView = lazy(() =>
  import('./components/review/ReviewView').then((module) => ({
    default: module.ReviewView,
  })),
);

function ReviewViewFallback() {
  return (
    <div className="mx-auto flex max-w-[1280px] items-center justify-center gap-2.5 px-4 py-24 text-sm text-slate-400">
      <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
      <span>Carregando tela de revisão...</span>
    </div>
  );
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
  } = useGameAnalysis();

  const [parseError, setParseError] = useState<string | null>(null);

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

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[#090d16] text-slate-100">
      <Header showBackAction={isAnalyzing || isCompleted} onBack={handleBackToImport} />

      <main className="flex-1">
        {/* Mantém ImportView montada para preservar a lista de partidas buscadas ao voltar/cancelar */}
        <div className={isAnalyzing || isCompleted ? 'hidden' : 'block'}>
          <ImportView
            externalError={externalError}
            onClearExternalError={handleClearErrors}
            onSelectGame={handleSelectGame}
            onSubmitPgn={handleSubmitPgn}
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
              key={`${analysis.game.id}-${analysis.analyzedAt}`}
              analysis={analysis}
              isRestoredFromCache={isRestoredFromCache}
              onNewAnalysis={clearAnalysis}
            />
          </Suspense>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default App;

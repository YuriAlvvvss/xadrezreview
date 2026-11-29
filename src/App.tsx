import { useState } from 'react';
import { AnalysisProgress } from './components/analysis/AnalysisProgress';
import { ImportView } from './components/import/ImportView';
import { Header } from './components/layout/Header';
import { ReviewView } from './components/review/ReviewView';
import { DEFAULT_ANALYSIS_DEPTH } from './core/analyzer';
import { parsePgnToGameSummary, PgnParseError } from './core/pgnParser';
import { useGameAnalysis } from './hooks/useGameAnalysis';
import type { GameSummary } from './types/chess';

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
  } = useGameAnalysis();

  const [parseError, setParseError] = useState<string | null>(null);

  const handleSelectGame = (game: GameSummary) => {
    setParseError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void startAnalysis(game, DEFAULT_ANALYSIS_DEPTH);
  };

  const handleSubmitPgn = (rawPgn: string) => {
    setParseError(null);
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
    setParseError(null);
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
    <div className="min-h-screen bg-[#090d16] text-slate-100">
      <Header showBackAction={isAnalyzing || isCompleted} onBack={handleBackToImport} />

      <main>
        {/* Mantém ImportView montada para preservar a lista de partidas buscadas ao voltar/cancelar */}
        <div className={isAnalyzing || isCompleted ? 'hidden' : 'block'}>
          <ImportView
            externalError={externalError}
            onClearExternalError={() => setParseError(null)}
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
          <ReviewView
            key={`${analysis.game.id}-${analysis.analyzedAt}`}
            analysis={analysis}
            isRestoredFromCache={isRestoredFromCache}
            onNewAnalysis={clearAnalysis}
          />
        )}
      </main>
    </div>
  );
}

export default App;

import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, ExternalLink, Keyboard } from 'lucide-react';
import {
  buildPvSteps,
  projectPvStepEvaluation,
  type PvStep,
} from '../../core/pvLine';
import { useKeyboardNavigation } from '../../hooks/useKeyboardNavigation';
import type { GameAnalysis, GameSummary, OpeningInfo } from '../../types/chess';
import { BoardPanel } from './BoardPanel';
import { MoveList } from './MoveList';
import { NavigationControls } from './NavigationControls';
import { ReviewSummaryCard } from './ReviewSummaryCard';

const EvalChart = lazy(() =>
  import('./EvalChart').then((module) => ({
    default: module.EvalChart,
  })),
);

function EvalChartSkeleton() {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Gráfico de Vantagem
        </span>
      </div>
      <div className="h-[116px] w-full animate-pulse rounded-xl border border-slate-800/90 bg-[#0b1120]" />
    </section>
  );
}

interface ReviewViewProps {
  analysis: GameAnalysis;
  isRestoredFromCache: boolean;
  onNewAnalysis: () => void;
}

interface PvExplorationState {
  anchorPly: number;
  stepIndex: number;
}

function getInitialOrientation(game: GameSummary): 'white' | 'black' {
  const searched = game.importedForUsername?.trim().toLowerCase();
  if (!searched) return 'white';

  const isBlack = game.black.username.toLowerCase() === searched;
  const isWhite = game.white.username.toLowerCase() === searched;
  return isBlack && !isWhite ? 'black' : 'white';
}

export function ReviewView({
  analysis,
  isRestoredFromCache,
  onNewAnalysis,
}: ReviewViewProps) {
  const [currentPly, setCurrentPly] = useState(0);
  const [orientation, setOrientation] = useState<'white' | 'black'>(() =>
    getInitialOrientation(analysis.game),
  );
  const [pvState, setPvState] = useState<PvExplorationState | null>(null);

  // Garante reset limpo do modo de continuação sempre que a análise mudar
  useEffect(() => {
    setPvState(null);
  }, [analysis]);

  const totalPlies = analysis.moves.length;
  const currentMove = currentPly > 0 ? analysis.moves[currentPly - 1] ?? null : null;

  const anchorMove =
    pvState !== null ? analysis.moves[pvState.anchorPly - 1] ?? null : currentMove;

  const pvSteps = useMemo<PvStep[]>(() => {
    if (!anchorMove || anchorMove.pvUci.length === 0) {
      return [];
    }
    return buildPvSteps(anchorMove.fenBefore, anchorMove.pvUci);
  }, [anchorMove]);

  const canExplorePv = useMemo(() => {
    if (!currentMove || pvSteps.length === 0) return false;
    const playedEqualsTopPv =
      currentMove.uci.toLowerCase() === pvSteps[0].uci.toLowerCase();
    return !playedEqualsTopPv || pvSteps.length > 1;
  }, [currentMove, pvSteps]);

  const isExploringPv =
    pvState !== null && pvState.anchorPly === currentPly && pvSteps.length > 0;

  const clampedPvStepIndex = isExploringPv
    ? Math.max(0, Math.min(pvSteps.length - 1, pvState.stepIndex))
    : null;

  const activePvStep =
    clampedPvStepIndex !== null ? pvSteps[clampedPvStepIndex] ?? null : null;

  const handleExitPv = useCallback(() => {
    setPvState(null);
  }, []);

  const handleSelectPly = useCallback(
    (ply: number) => {
      const clamped = Math.max(0, Math.min(totalPlies, ply));
      setPvState(null);
      setCurrentPly(clamped);
    },
    [totalPlies],
  );

  const handleStartPv = useCallback(
    (initialStepIndex?: number) => {
      if (!currentMove || pvSteps.length === 0) return;

      let targetIndex: number;
      if (typeof initialStepIndex === 'number') {
        targetIndex = Math.max(0, Math.min(pvSteps.length - 1, initialStepIndex));
      } else {
        const playedEqualsTopPv =
          currentMove.uci.toLowerCase() === pvSteps[0].uci.toLowerCase();
        if (playedEqualsTopPv) {
          if (pvSteps.length <= 1) return;
          targetIndex = 1;
        } else {
          targetIndex = 0;
        }
      }

      setPvState({
        anchorPly: currentMove.ply,
        stepIndex: targetIndex,
      });
    },
    [currentMove, pvSteps],
  );

  const handleSelectPvStep = useCallback(
    (stepIndex: number) => {
      if (!currentMove || pvSteps.length === 0) return;
      const clamped = Math.max(0, Math.min(pvSteps.length - 1, stepIndex));
      setPvState({
        anchorPly: currentMove.ply,
        stepIndex: clamped,
      });
    },
    [currentMove, pvSteps],
  );

  const handleFirst = useCallback(() => {
    if (isExploringPv) {
      setPvState((prev) => (prev ? { ...prev, stepIndex: 0 } : null));
      return;
    }
    setCurrentPly(0);
  }, [isExploringPv]);

  const handlePrev = useCallback(() => {
    if (isExploringPv) {
      setPvState((prev) =>
        prev ? { ...prev, stepIndex: Math.max(0, prev.stepIndex - 1) } : null,
      );
      return;
    }
    setCurrentPly((prev) => Math.max(0, prev - 1));
  }, [isExploringPv]);

  const handleNext = useCallback(() => {
    if (isExploringPv) {
      const maxIndex = Math.max(0, pvSteps.length - 1);
      setPvState((prev) =>
        prev ? { ...prev, stepIndex: Math.min(maxIndex, prev.stepIndex + 1) } : null,
      );
      return;
    }
    setCurrentPly((prev) => Math.min(totalPlies, prev + 1));
  }, [isExploringPv, pvSteps.length, totalPlies]);

  const handleLast = useCallback(() => {
    if (isExploringPv) {
      const maxIndex = Math.max(0, pvSteps.length - 1);
      setPvState((prev) => (prev ? { ...prev, stepIndex: maxIndex } : null));
      return;
    }
    setCurrentPly(totalPlies);
  }, [isExploringPv, pvSteps.length, totalPlies]);

  const handleFlip = useCallback(
    () => setOrientation((prev) => (prev === 'white' ? 'black' : 'white')),
    [],
  );

  useKeyboardNavigation({
    enabled: true,
    onFirst: handleFirst,
    onPrev: handlePrev,
    onNext: handleNext,
    onLast: handleLast,
    onFlip: handleFlip,
    onEscape: isExploringPv ? handleExitPv : undefined,
  });

  const currentFen = currentMove ? currentMove.fenAfter : analysis.initialFen;
  const currentEval = currentMove ? currentMove.evalAfter : analysis.initialEval;
  const currentWhiteWinPercent = currentMove
    ? currentMove.whiteWinPercentAfter
    : analysis.initialWhiteWinPercent;

  const displayedFen = activePvStep ? activePvStep.fenAfter : currentFen;

  const { displayedEval, displayedWhiteWinPercent } = useMemo(() => {
    if (isExploringPv && anchorMove && clampedPvStepIndex !== null) {
      const projected = projectPvStepEvaluation(
        anchorMove.evalBefore,
        pvSteps,
        clampedPvStepIndex,
      );
      return {
        displayedEval: projected.evalScore,
        displayedWhiteWinPercent: projected.whiteWinPercent,
      };
    }

    return {
      displayedEval: currentEval,
      displayedWhiteWinPercent: currentWhiteWinPercent,
    };
  }, [
    isExploringPv,
    anchorMove,
    clampedPvStepIndex,
    pvSteps,
    currentEval,
    currentWhiteWinPercent,
  ]);

  const displayedOpening = useMemo<OpeningInfo | undefined>(() => {
    if (currentMove?.opening) {
      return currentMove.opening;
    }
    return analysis.opening;
  }, [currentMove, analysis.opening]);

  const { whiteHasMoves, blackHasMoves } = useMemo(
    () => ({
      whiteHasMoves: analysis.moves.some((m) => m.color === 'w'),
      blackHasMoves: analysis.moves.some((m) => m.color === 'b'),
    }),
    [analysis.moves],
  );

  const navCurrentIndex = isExploringPv ? (clampedPvStepIndex ?? 0) : currentPly;
  const navMaxIndex = isExploringPv ? Math.max(0, pvSteps.length - 1) : totalPlies;
  const navMode = isExploringPv ? 'pv' : 'game';

  const { game } = analysis;

  return (
    <div className="mx-auto max-w-[1280px] space-y-4 px-3 py-4 sm:px-6 sm:py-5">
      {/* Barra superior da revisão */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onNewAnalysis}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              Nova análise
            </button>

            {game.timeControl && (
              <span className="hidden rounded-md bg-slate-900 px-2 py-1 text-xs text-slate-300 ring-1 ring-slate-800 sm:inline-flex">
                {game.timeControl}
              </span>
            )}

            {displayedOpening && (
              <div
                className="hidden max-w-md items-center gap-1.5 rounded-lg border border-[#a67c52]/30 bg-[#a67c52]/10 px-2.5 py-1 text-xs text-[#e4c39c] sm:inline-flex"
                title={`${displayedOpening.eco ? `${displayedOpening.eco} • ` : ''}${displayedOpening.name}`}
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#d6b28a]" aria-hidden="true" />
                {displayedOpening.eco && (
                  <span className="shrink-0 font-mono font-bold text-[#e4c39c]">
                    {displayedOpening.eco}
                  </span>
                )}
                <span className="truncate text-slate-200">{displayedOpening.name}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-400 lg:flex">
              <Keyboard className="h-3.5 w-3.5 text-slate-500" />
              <span>
                <kbd className="rounded bg-slate-800 px-1 text-slate-200">←</kbd>{' '}
                <kbd className="rounded bg-slate-800 px-1 text-slate-200">→</kbd>{' '}
                <kbd className="rounded bg-slate-800 px-1 text-slate-200">↑</kbd>{' '}
                <kbd className="rounded bg-slate-800 px-1 text-slate-200">↓</kbd>{' '}
                {isExploringPv ? 'continuação' : 'lances'} •{' '}
                <kbd className="rounded bg-slate-800 px-1 text-slate-200">F</kbd> virar
                {isExploringPv && (
                  <>
                    {' '}
                    • <kbd className="rounded bg-emerald-950 px-1 text-emerald-200 ring-1 ring-emerald-500/40">Esc</kbd> voltar
                  </>
                )}
              </span>
            </div>

            {game.url && (
              <a
                href={game.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white"
              >
                Partida original
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>

        {/* Faixa compacta de abertura no mobile */}
        {displayedOpening && (
          <div
            className="flex items-center gap-1.5 rounded-xl border border-[#a67c52]/30 bg-[#a67c52]/10 px-3 py-1.5 text-xs text-[#e4c39c] sm:hidden"
            title={`${displayedOpening.eco ? `${displayedOpening.eco} • ` : ''}${displayedOpening.name}`}
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#d6b28a]" aria-hidden="true" />
            {displayedOpening.eco && (
              <span className="shrink-0 font-mono font-bold text-[#e4c39c]">
                {displayedOpening.eco}
              </span>
            )}
            <span className="truncate text-slate-200">{displayedOpening.name}</span>
          </div>
        )}
      </div>

      {/* Grade principal responsiva: Tabuleiro à esquerda + Painel de Revisão à direita */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px] lg:items-start xl:grid-cols-[minmax(0,1fr)_420px]">
        {/* Coluna do Tabuleiro */}
        <div className="mx-auto flex w-full max-w-[540px] flex-col gap-3 lg:max-w-[min(100%,calc(100vh-275px),580px)]">
          <BoardPanel
            fen={displayedFen}
            orientation={orientation}
            currentPly={currentPly}
            currentMove={currentMove}
            currentEval={displayedEval}
            currentWhiteWinPercent={displayedWhiteWinPercent}
            whitePlayer={game.white}
            blackPlayer={game.black}
            whiteAccuracy={analysis.white.accuracy}
            blackAccuracy={analysis.black.accuracy}
            whiteHasMoves={whiteHasMoves}
            blackHasMoves={blackHasMoves}
            pvSteps={pvSteps}
            isExploringPv={isExploringPv}
            pvStepIndex={clampedPvStepIndex}
            canExplorePv={canExplorePv}
            onStartPv={handleStartPv}
            onSelectPvStep={handleSelectPvStep}
            onExitPv={handleExitPv}
          />

          {/* Controles imediatamente abaixo do tabuleiro no mobile/tablet */}
          <div className="lg:hidden">
            <NavigationControls
              currentPly={navCurrentIndex}
              totalPlies={navMaxIndex}
              mode={navMode}
              onFirst={handleFirst}
              onPrev={handlePrev}
              onNext={handleNext}
              onLast={handleLast}
              onFlip={handleFlip}
            />
          </div>
        </div>

        {/* Coluna lateral de análise (Resumo + Gráfico + Lista + Controles no desktop) */}
        <aside className="flex min-w-0 flex-col gap-3">
          <ReviewSummaryCard
            analysis={analysis}
            isRestoredFromCache={isRestoredFromCache}
          />

          <Suspense fallback={<EvalChartSkeleton />}>
            <EvalChart
              initialEval={analysis.initialEval}
              initialWhiteWinPercent={analysis.initialWhiteWinPercent}
              moves={analysis.moves}
              currentPly={currentPly}
              onSelectPly={handleSelectPly}
            />
          </Suspense>

          <MoveList
            moves={analysis.moves}
            currentPly={currentPly}
            isExploringPv={isExploringPv}
            onSelectPly={handleSelectPly}
          />

          {/* Controles ancorados na base do painel no desktop */}
          <div className="hidden lg:block">
            <NavigationControls
              currentPly={navCurrentIndex}
              totalPlies={navMaxIndex}
              mode={navMode}
              onFirst={handleFirst}
              onPrev={handlePrev}
              onNext={handleNext}
              onLast={handleLast}
              onFlip={handleFlip}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}

import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, ExternalLink } from 'lucide-react';
import type { BoardThemeId } from '../../config/boardThemes';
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
    <section className="rounded-xl border border-white/[0.08] bg-[#21201d] p-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#b5b0a6]">
          Gráfico de Vantagem
        </span>
      </div>
      <div className="h-[116px] w-full animate-pulse rounded-lg border border-white/[0.06] bg-[#1a1916]" />
    </section>
  );
}

interface ReviewViewProps {
  analysis: GameAnalysis;
  isRestoredFromCache: boolean;
  boardTheme: BoardThemeId;
  onOpeningChange?: (opening?: OpeningInfo) => void;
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
  boardTheme,
  onOpeningChange,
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

  useEffect(() => {
    onOpeningChange?.(displayedOpening);
  }, [displayedOpening, onOpeningChange]);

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
    <div className="mx-auto max-w-[1280px] space-y-3 px-3 py-3.5 sm:px-6 sm:py-4">
      {/* Faixa compacta de abertura/link apenas no mobile (no desktop vive no Header único) */}
      {(displayedOpening || game.url) && (
        <div className="flex items-center justify-between gap-2 md:hidden">
          {displayedOpening ? (
            <div
              className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg bg-[#21201d] px-2.5 py-1.5 text-xs ring-1 ring-white/[0.08]"
              title={`${displayedOpening.eco ? `${displayedOpening.eco} • ` : ''}${displayedOpening.name}`}
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#d6b28a]" aria-hidden="true" />
              {displayedOpening.eco && (
                <span className="shrink-0 font-mono font-bold tabular-nums text-[#e4c39c]">
                  {displayedOpening.eco}
                </span>
              )}
              <span className="truncate text-[#f3f1ed]/90">{displayedOpening.name}</span>
            </div>
          ) : (
            <div className="flex-1" />
          )}

          {game.url && (
            <a
              href={game.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#21201d] text-[#b5b0a6] ring-1 ring-white/[0.08] transition hover:bg-[#2e2c28] hover:text-[#f3f1ed]"
              title="Abrir partida original"
              aria-label="Abrir partida original em nova aba"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      )}

      {/* Grade principal responsiva: Tabuleiro à esquerda + Painel de Revisão à direita */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px] lg:items-start xl:grid-cols-[minmax(0,1fr)_420px]">
        {/* Coluna do Tabuleiro */}
        <div className="mx-auto flex w-full max-w-[540px] flex-col gap-3 lg:max-w-[min(100%,calc(100vh-235px),580px)]">
          <BoardPanel
            fen={displayedFen}
            orientation={orientation}
            boardTheme={boardTheme}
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

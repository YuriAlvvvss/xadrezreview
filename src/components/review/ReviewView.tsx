import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, BookOpen, ExternalLink, List } from 'lucide-react';
import type { BoardThemeId } from '../../config/boardThemes';
import {
  buildPvSteps,
  projectPvStepEvaluation,
  type PvStep,
} from '../../core/pvLine';
import { useKeyboardNavigation } from '../../hooks/useKeyboardNavigation';
import type { GameAnalysis, GameSummary, OpeningInfo } from '../../types/chess';
import type { ReviewMode } from '../../types/reviewMode';
import { getMoveSoundKind, playChessSound, type ChessSoundKind } from '../../utils/chessSounds';
import { BoardPanel } from './BoardPanel';
import { MoveFeedbackCard } from './MoveFeedbackCard';
import { MoveList } from './MoveList';
import { NavigationControls } from './NavigationControls';
import { ReviewSummaryCard } from './ReviewSummaryCard';

const EvalChart = lazy(() =>
  import('./EvalChart').then((module) => ({
    default: module.EvalChart,
  })),
);

function EvalChartSkeleton({ height }: { height: number }) {
  return (
    <div className="shrink-0 border-b border-white/[0.08] px-3 py-1.5">
      <div
        className="w-full animate-pulse rounded-lg bg-[#1a1916] ring-1 ring-white/[0.06]"
        style={{ height }}
      />
    </div>
  );
}

interface ReviewViewProps {
  analysis: GameAnalysis;
  isRestoredFromCache: boolean;
  boardTheme: BoardThemeId;
  soundEnabled: boolean;
  onOpeningChange?: (opening?: OpeningInfo) => void;
}

const PV_AUTOPLAY_INTERVAL_MS = 850;

type ReviewPanelTab = 'summary' | 'moves';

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
  soundEnabled,
  onOpeningChange,
}: ReviewViewProps) {
  const [currentPly, setCurrentPly] = useState(0);
  const [orientation, setOrientation] = useState<'white' | 'black'>(() =>
    getInitialOrientation(analysis.game),
  );
  const [mode, setMode] = useState<ReviewMode>({ kind: 'main' });
  const [activeTab, setActiveTab] = useState<ReviewPanelTab>('summary');
  const hasAutoSwitchedTabRef = useRef(false);

  // Garante reset limpo do modo da revisão sempre que a análise mudar
  useEffect(() => {
    setMode({ kind: 'main' });
  }, [analysis]);

  const totalPlies = analysis.moves.length;
  const currentMove = currentPly > 0 ? analysis.moves[currentPly - 1] ?? null : null;

  const anchorMove =
    mode.kind === 'pv' || mode.kind === 'retry'
      ? analysis.moves[mode.anchorPly - 1] ?? null
      : currentMove;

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
    mode.kind === 'pv' && mode.anchorPly === currentPly && pvSteps.length > 0;

  const pvMaxStepIndex = Math.max(0, pvSteps.length - 1);

  const clampedPvStepIndex = isExploringPv
    ? Math.max(0, Math.min(pvMaxStepIndex, mode.stepIndex))
    : null;

  const isPvAutoPlaying = isExploringPv && mode.isAutoPlaying;
  const pvAutoPlayCompleted = isExploringPv && mode.autoPlayCompleted;
  const pvReplayToken = isExploringPv ? mode.replayToken : 0;

  const activePvStep =
    clampedPvStepIndex !== null ? pvSteps[clampedPvStepIndex] ?? null : null;

  // Auto-play passo a passo na PV com setTimeout encadeado (zero vazamento de timer)
  useEffect(() => {
    if (!isPvAutoPlaying || clampedPvStepIndex === null) return;

    if (clampedPvStepIndex >= pvMaxStepIndex) {
      setMode((prev) =>
        prev.kind === 'pv'
          ? { ...prev, isAutoPlaying: false, autoPlayCompleted: true }
          : prev,
      );
      return;
    }

    const timerId = window.setTimeout(() => {
      setMode((prev) => {
        if (prev.kind !== 'pv' || !prev.isAutoPlaying) return prev;
        const nextIndex = Math.min(pvMaxStepIndex, prev.stepIndex + 1);
        const reachedEnd = nextIndex >= pvMaxStepIndex;
        return {
          ...prev,
          stepIndex: nextIndex,
          isAutoPlaying: !reachedEnd,
          autoPlayCompleted: reachedEnd,
        };
      });
    }, PV_AUTOPLAY_INTERVAL_MS);

    return () => window.clearTimeout(timerId);
  }, [isPvAutoPlaying, clampedPvStepIndex, pvMaxStepIndex]);

  const handleManualTabChange = useCallback((nextTab: ReviewPanelTab) => {
    hasAutoSwitchedTabRef.current = true;
    setActiveTab(nextTab);
  }, []);

  const triggerFirstNavAutoSwitch = useCallback(() => {
    if (!hasAutoSwitchedTabRef.current) {
      hasAutoSwitchedTabRef.current = true;
      setActiveTab((prev) => (prev === 'summary' ? 'moves' : prev));
    }
  }, []);

  const handleExitPv = useCallback(() => {
    setMode({ kind: 'main' });
  }, []);

  const handleSelectPly = useCallback(
    (ply: number) => {
      const clamped = Math.max(0, Math.min(totalPlies, ply));
      setMode({ kind: 'main' });
      setCurrentPly(clamped);
    },
    [totalPlies],
  );

  const handleChartSelectPly = useCallback(
    (ply: number) => {
      triggerFirstNavAutoSwitch();
      handleSelectPly(ply);
    },
    [triggerFirstNavAutoSwitch, handleSelectPly],
  );

  const handleStartPv = useCallback(
    (initialStepIndex?: number) => {
      if (!currentMove || pvSteps.length === 0) return;

      const maxIdx = pvSteps.length - 1;

      if (typeof initialStepIndex === 'number') {
        const clamped = Math.max(0, Math.min(maxIdx, initialStepIndex));
        setMode({
          kind: 'pv',
          anchorPly: currentMove.ply,
          stepIndex: clamped,
          isAutoPlaying: false,
          autoPlayCompleted: clamped >= maxIdx,
          replayToken: 0,
        });
        return;
      }

      const playedEqualsTopPv =
        currentMove.uci.toLowerCase() === pvSteps[0].uci.toLowerCase();

      let targetIndex: number;
      if (playedEqualsTopPv) {
        if (pvSteps.length <= 1) return;
        targetIndex = 1;
      } else {
        targetIndex = 0;
      }

      const reachedEnd = pvSteps.length <= 1 || targetIndex >= maxIdx;

      setMode({
        kind: 'pv',
        anchorPly: currentMove.ply,
        stepIndex: targetIndex,
        isAutoPlaying: !reachedEnd,
        autoPlayCompleted: reachedEnd,
        replayToken: 0,
      });
    },
    [currentMove, pvSteps],
  );

  const handleSelectPvStep = useCallback(
    (stepIndex: number) => {
      if (!currentMove || pvSteps.length === 0) return;
      const maxIdx = pvSteps.length - 1;
      const clamped = Math.max(0, Math.min(maxIdx, stepIndex));
      setMode((prev) => ({
        kind: 'pv',
        anchorPly: currentMove.ply,
        stepIndex: clamped,
        isAutoPlaying: false,
        autoPlayCompleted: clamped >= maxIdx,
        replayToken: prev.kind === 'pv' ? prev.replayToken : 0,
      }));
    },
    [currentMove, pvSteps],
  );

  const handleTogglePvAutoPlay = useCallback(() => {
    if (!currentMove || pvSteps.length <= 1) return;

    const maxIdx = pvSteps.length - 1;
    const playedEqualsTopPv =
      currentMove.uci.toLowerCase() === pvSteps[0].uci.toLowerCase();

    setMode((prev) => {
      if (prev.kind !== 'pv') return prev;

      if (prev.isAutoPlaying) {
        return {
          ...prev,
          isAutoPlaying: false,
          autoPlayCompleted: false,
        };
      }

      // Se chegou ao fim da linha, reinicia a reprodução do começo
      if (prev.autoPlayCompleted || prev.stepIndex >= maxIdx) {
        const replayStartIndex = playedEqualsTopPv && pvSteps.length > 2 ? 1 : 0;
        return {
          ...prev,
          stepIndex: replayStartIndex,
          isAutoPlaying: true,
          autoPlayCompleted: false,
          replayToken: prev.replayToken + 1,
        };
      }

      // Ao clicar "Continuar" estando pausado no meio da linha, avança imediatamente 1 passo
      const nextIndex = Math.min(maxIdx, prev.stepIndex + 1);
      const reachedEnd = nextIndex >= maxIdx;
      return {
        ...prev,
        stepIndex: nextIndex,
        isAutoPlaying: !reachedEnd,
        autoPlayCompleted: reachedEnd,
      };
    });
  }, [currentMove, pvSteps]);

  const handleFirst = useCallback(() => {
    if (isExploringPv) {
      setMode((prev) =>
        prev.kind === 'pv'
          ? {
              ...prev,
              stepIndex: 0,
              isAutoPlaying: false,
              autoPlayCompleted: pvSteps.length <= 1,
            }
          : prev,
      );
      return;
    }
    setCurrentPly(0);
  }, [isExploringPv, pvSteps.length]);

  const handlePrev = useCallback(() => {
    if (isExploringPv) {
      setMode((prev) => {
        if (prev.kind !== 'pv') return prev;
        const nextIndex = Math.max(0, prev.stepIndex - 1);
        return {
          ...prev,
          stepIndex: nextIndex,
          isAutoPlaying: false,
          autoPlayCompleted: nextIndex >= pvMaxStepIndex,
        };
      });
      return;
    }
    setCurrentPly((prev) => Math.max(0, prev - 1));
  }, [isExploringPv, pvMaxStepIndex]);

  const handleNext = useCallback(() => {
    if (isExploringPv) {
      setMode((prev) => {
        if (prev.kind !== 'pv') return prev;
        const nextIndex = Math.min(pvMaxStepIndex, prev.stepIndex + 1);
        return {
          ...prev,
          stepIndex: nextIndex,
          isAutoPlaying: false,
          autoPlayCompleted: nextIndex >= pvMaxStepIndex,
        };
      });
      return;
    }
    if (totalPlies > 0) {
      triggerFirstNavAutoSwitch();
    }
    setCurrentPly((prev) => Math.min(totalPlies, prev + 1));
  }, [isExploringPv, pvMaxStepIndex, totalPlies, triggerFirstNavAutoSwitch]);

  const handleLast = useCallback(() => {
    if (isExploringPv) {
      setMode((prev) =>
        prev.kind === 'pv'
          ? {
              ...prev,
              stepIndex: pvMaxStepIndex,
              isAutoPlaying: false,
              autoPlayCompleted: true,
            }
          : prev,
      );
      return;
    }
    if (totalPlies > 0) {
      triggerFirstNavAutoSwitch();
    }
    setCurrentPly(totalPlies);
  }, [isExploringPv, pvMaxStepIndex, totalPlies, triggerFirstNavAutoSwitch]);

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

  // ── Sons táteis: disparados apenas em transições reais de posição ──────────────
  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const prevNavRef = useRef<{ ply: number; pvIndex: number | null; replayToken: number } | null>(
    null,
  );

  useEffect(() => {
    const prev = prevNavRef.current;
    const next = {
      ply: currentPly,
      pvIndex: clampedPvStepIndex,
      replayToken: pvReplayToken,
    };
    prevNavRef.current = next;

    // Mount inicial / nova partida (ReviewView remonta por `key`): silêncio
    if (!prev) return;
    // Virar tabuleiro, pausar/trocar abas ou re-render sem mudança de posição: silêncio
    if (
      prev.ply === next.ply &&
      prev.pvIndex === next.pvIndex &&
      prev.replayToken === next.replayToken
    ) {
      return;
    }
    if (!soundEnabledRef.current) return;

    let kind: ChessSoundKind = 'move';

    if (next.pvIndex !== null) {
      // Dentro da melhor linha (PV): avanço, entrada ou reinício via Repetir tocam o timbre do lance
      const isReplayRestart = prev.replayToken !== next.replayToken;
      const isForward =
        prev.ply !== next.ply ||
        prev.pvIndex === null ||
        next.pvIndex > prev.pvIndex ||
        isReplayRestart;
      const step = pvSteps[next.pvIndex];
      if (isForward && step) {
        kind = getMoveSoundKind(step.san);
      }
    } else if (prev.pvIndex === null || prev.ply !== next.ply) {
      // Partida principal: som completo apenas ao avançar/saltar para frente
      if (next.ply > prev.ply && currentMove) {
        kind = getMoveSoundKind(currentMove.san, currentMove.classification);
      }
    }
    // Saída da PV no mesmo lance (Esc / Voltar): timbre neutro `move`

    playChessSound(kind);
  }, [currentPly, clampedPvStepIndex, pvReplayToken, pvSteps, currentMove]);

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
  const chartHeight = activeTab === 'summary' ? 76 : 82;

  const { game } = analysis;

  return (
    <div className="review-workspace mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-3 px-3 py-3 sm:px-5 lg:min-h-0 lg:flex-row lg:items-center lg:justify-center lg:gap-5 lg:py-3">
      {/* Faixa compacta de abertura/link apenas no mobile (< 768px; no desktop vive no Header único) */}
      {(displayedOpening || game.url) && (
        <div className="mx-auto flex w-full max-w-[540px] items-center justify-between gap-2 md:hidden">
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

      {/* Coluna Esquerda: Tabuleiro protagonista (PlayerBar + EvalBar/Board + PlayerBar) */}
      <div className="mx-auto flex w-full max-w-[540px] flex-col gap-2.5 lg:mx-0 lg:w-auto lg:max-w-none lg:shrink-0">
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
        />

        {/* Controles imediatos abaixo do tabuleiro no mobile/tablet */}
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

      {/* Coluna Direita: Painel Lateral Unificado (3 faixas fixas, mesma altura da coluna do tabuleiro no desktop) */}
      <aside className="mx-auto flex w-full max-w-[540px] min-w-0 flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#21201d] shadow-xl shadow-black/35 lg:mx-0 lg:h-[calc(var(--board-size)+88px)] lg:w-[400px] lg:max-w-none lg:shrink-0 xl:w-[416px]">
        {/* Faixa 1 — Topo fixo: Card de Feedback do Lance + PV integrada */}
        <MoveFeedbackCard
          currentMove={currentMove}
          currentEval={displayedEval}
          pvSteps={pvSteps}
          isExploringPv={isExploringPv}
          pvStepIndex={clampedPvStepIndex}
          isPvAutoPlaying={isPvAutoPlaying}
          pvAutoPlayCompleted={pvAutoPlayCompleted}
          canExplorePv={canExplorePv}
          onStartPv={handleStartPv}
          onSelectPvStep={handleSelectPvStep}
          onTogglePvAutoPlay={handleTogglePvAutoPlay}
          onExitPv={handleExitPv}
        />

        {/* Faixa 2 — Centro flexível: Abas (Lances | Resumo no mobile; Resumo | Lances no desktop) */}
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            role="tablist"
            aria-label="Seções da revisão"
            className="flex h-9 shrink-0 flex-row-reverse border-b border-white/[0.08] bg-[#1a1916]/60 lg:flex-row"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'summary'}
              onClick={() => handleManualTabChange('summary')}
              className={`relative flex flex-1 cursor-pointer items-center justify-center gap-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400 ${
                activeTab === 'summary'
                  ? 'bg-[#21201d] text-[#f3f1ed]'
                  : 'text-[#b5b0a6] hover:bg-[#262421]/60 hover:text-[#f3f1ed]'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Resumo</span>
              {activeTab === 'summary' && (
                <span
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-emerald-400"
                  aria-hidden="true"
                />
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'moves'}
              onClick={() => handleManualTabChange('moves')}
              className={`relative flex flex-1 cursor-pointer items-center justify-center gap-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400 ${
                activeTab === 'moves'
                  ? 'bg-[#21201d] text-[#f3f1ed]'
                  : 'text-[#b5b0a6] hover:bg-[#262421]/60 hover:text-[#f3f1ed]'
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lances</span>
              <span className="rounded bg-[#1a1916] px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-[#b5b0a6] ring-1 ring-white/[0.06]">
                {currentPly}/{totalPlies}
              </span>
              {activeTab === 'moves' && (
                <span
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-emerald-400"
                  aria-hidden="true"
                />
              )}
            </button>
          </div>

          {/* Gráfico de vantagem compacto compartilhado no topo de ambas as abas */}
          <Suspense fallback={<EvalChartSkeleton height={chartHeight} />}>
            <EvalChart
              initialEval={analysis.initialEval}
              initialWhiteWinPercent={analysis.initialWhiteWinPercent}
              moves={analysis.moves}
              currentPly={currentPly}
              height={chartHeight}
              onSelectPly={handleChartSelectPly}
            />
          </Suspense>

          {/* Conteúdo interno da aba ativa */}
          {activeTab === 'summary' ? (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              <ReviewSummaryCard
                analysis={analysis}
                isRestoredFromCache={isRestoredFromCache}
                onExploreMoves={() => handleManualTabChange('moves')}
              />
            </div>
          ) : (
            <MoveList
              moves={analysis.moves}
              currentPly={currentPly}
              isExploringPv={isExploringPv}
              onSelectPly={handleSelectPly}
            />
          )}
        </div>

        {/* Faixa 3 — Rodapé fixo no desktop: NavigationControls sempre visível em ambas as abas */}
        <div className="hidden shrink-0 border-t border-white/[0.08] bg-[#1a1916]/75 px-3 py-2 lg:block">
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
  );
}

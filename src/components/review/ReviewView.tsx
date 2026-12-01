import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { BarChart3, BookOpen, ExternalLink, List } from 'lucide-react';
import type { BoardThemeId } from '../../config/boardThemes';
import { classifyMove } from '../../core/classifier';
import { generateCoachExplanation } from '../../core/coach';
import { computeWinPercentLoss, scoreToWhiteWinPercent } from '../../core/evaluation';
import { uciToSan } from '../../core/pgnParser';
import {
  buildPvSteps,
  normalizePvLine,
  projectPvStepEvaluation,
  type PvStep,
} from '../../core/pvLine';
import type { PositionEvaluation, StockfishClient } from '../../engine/stockfishClient';
import { useKeyboardNavigation } from '../../hooks/useKeyboardNavigation';
import { LIVE_EVAL_DEPTH, useLiveEvaluation } from '../../hooks/useLiveEvaluation';
import type {
  EngineScore,
  GameAnalysis,
  GameSummary,
  OpeningInfo,
  PieceColor,
  PromotionPiece,
} from '../../types/chess';
import type { ReviewMode, SandboxStep } from '../../types/reviewMode';
import { getMoveSoundKind, playChessSound, type ChessSoundKind } from '../../utils/chessSounds';
import { BoardPanel, type UserBoardMove } from './BoardPanel';
import { MoveFeedbackCard } from './MoveFeedbackCard';
import { MoveList } from './MoveList';
import { NavigationControls, type NavigationMode } from './NavigationControls';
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
  getEngineClient: () => StockfishClient;
  onOpeningChange?: (opening?: OpeningInfo) => void;
}

interface LiveIntermediateEval {
  fen: string;
  score: EngineScore;
  whiteWinPercent: number;
}

const PV_AUTOPLAY_INTERVAL_MS = 850;
const UCI_MOVE_REGEX = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

type ReviewPanelTab = 'summary' | 'moves';

function getInitialOrientation(game: GameSummary): 'white' | 'black' {
  const searched = game.importedForUsername?.trim().toLowerCase();
  if (!searched) return 'white';

  const isBlack = game.black.username.toLowerCase() === searched;
  const isWhite = game.white.username.toLowerCase() === searched;
  return isBlack && !isWhite ? 'black' : 'white';
}

function sanitizeUciMove(raw?: string): string {
  const cleaned = raw?.trim().toLowerCase() ?? '';
  return UCI_MOVE_REGEX.test(cleaned) ? cleaned : '';
}

function extractMoveNumberFromFen(fen: string): number {
  const parts = fen.trim().split(/\s+/);
  const parsed = Number.parseInt(parts[5] ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

function applyEvaluationToSandboxStep(
  step: SandboxStep,
  afterEval: PositionEvaluation,
  previousMoveHint?: { to?: string; wasCapture?: boolean },
): SandboxStep {
  const whiteWinPercentAfter = scoreToWhiteWinPercent(afterEval.score);
  const rawLoss = computeWinPercentLoss(
    step.whiteWinPercentBefore,
    whiteWinPercentAfter,
    step.color,
  );

  const bestBeforeUci = sanitizeUciMove(step.bestMoveBeforeUci);
  const { classification, effectiveWinPercentLoss } = classifyMove({
    playedUci: step.uci,
    bestMoveUci: bestBeforeUci,
    evalBefore: step.evalBefore,
    evalAfter: afterEval.score,
    moverColor: step.color,
    winPercentLoss: rawLoss,
    isBookCandidate: false,
  });

  const bestReplyUci = sanitizeUciMove(afterEval.bestMoveUci);
  const rawPvUci =
    afterEval.pvUci.length > 0 ? afterEval.pvUci : bestReplyUci ? [bestReplyUci] : [];
  const normalizedPv = normalizePvLine(step.fenAfter, rawPvUci);
  const bestReplySan =
    (bestReplyUci && normalizedPv.pvUci[0] === bestReplyUci
      ? normalizedPv.pvSan[0]
      : undefined) ?? (bestReplyUci ? uciToSan(step.fenAfter, bestReplyUci) : undefined);

  const roundedLoss = Math.round(effectiveWinPercentLoss * 100) / 100;

  const coachExplanation = generateCoachExplanation({
    fenBefore: step.fenBefore,
    fenAfter: step.fenAfter,
    san: step.san,
    uci: step.uci,
    from: step.from,
    to: step.to,
    promotion: step.promotion,
    color: step.color,
    evalBefore: step.evalBefore,
    evalAfter: afterEval.score,
    whiteWinPercentBefore: step.whiteWinPercentBefore,
    whiteWinPercentAfter,
    winPercentLoss: roundedLoss,
    classification,
    bestMoveUci: bestBeforeUci || undefined,
    bestMoveSan: step.bestMoveBeforeSan,
    pvUci: bestBeforeUci ? [bestBeforeUci] : undefined,
    previousMoveTo: previousMoveHint?.to,
    previousMoveWasCapture: previousMoveHint?.wasCapture,
    context: 'sandbox',
  });

  return {
    ...step,
    status: 'ready',
    evalAfter: afterEval.score,
    whiteWinPercentAfter,
    winPercentLoss: roundedLoss,
    classification,
    bestReplyUci: bestReplyUci || undefined,
    bestReplySan,
    bestReplyFrom: bestReplyUci.length >= 4 ? bestReplyUci.slice(0, 2) : undefined,
    bestReplyTo: bestReplyUci.length >= 4 ? bestReplyUci.slice(2, 4) : undefined,
    pvUci: normalizedPv.pvUci,
    pvSan: normalizedPv.pvSan,
    coachExplanation,
  };
}

export function ReviewView({
  analysis,
  isRestoredFromCache,
  boardTheme,
  soundEnabled,
  getEngineClient,
  onOpeningChange,
}: ReviewViewProps) {
  const [currentPly, setCurrentPly] = useState(0);
  const [orientation, setOrientation] = useState<'white' | 'black'>(() =>
    getInitialOrientation(analysis.game),
  );
  const [mode, setMode] = useState<ReviewMode>({ kind: 'main' });
  const [activeTab, setActiveTab] = useState<ReviewPanelTab>('summary');
  const [liveIntermediateEval, setLiveIntermediateEval] = useState<LiveIntermediateEval | null>(
    null,
  );
  const hasAutoSwitchedTabRef = useRef(false);
  const skipNextNavSoundRef = useRef(false);

  const {
    isEvaluating: isLiveEvaluating,
    getCachedEvaluation,
    evaluateMove,
    cancelLiveEvaluation,
  } = useLiveEvaluation(getEngineClient);

  // Garante reset limpo do modo e cancelamento de busca ao vivo sempre que a análise mudar
  useEffect(() => {
    cancelLiveEvaluation();
    setLiveIntermediateEval(null);
    setMode({ kind: 'main' });
  }, [analysis, cancelLiveEvaluation]);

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
  const isSandbox = mode.kind === 'sandbox';

  const pvMaxStepIndex = Math.max(0, pvSteps.length - 1);

  const clampedPvStepIndex = isExploringPv
    ? Math.max(0, Math.min(pvMaxStepIndex, mode.stepIndex))
    : null;

  const isPvAutoPlaying = isExploringPv && mode.isAutoPlaying;
  const pvAutoPlayCompleted = isExploringPv && mode.autoPlayCompleted;
  const pvReplayToken = isExploringPv ? mode.replayToken : 0;

  const activePvStep =
    clampedPvStepIndex !== null ? pvSteps[clampedPvStepIndex] ?? null : null;

  const sandboxSteps = isSandbox ? mode.steps : [];
  const sandboxCursor = isSandbox ? mode.cursor : -1;
  const activeSandboxStep =
    isSandbox && sandboxCursor >= 0 ? sandboxSteps[sandboxCursor] ?? null : null;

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

  const currentFen = currentMove ? currentMove.fenAfter : analysis.initialFen;
  const currentEval = currentMove ? currentMove.evalAfter : analysis.initialEval;
  const currentWhiteWinPercent = currentMove
    ? currentMove.whiteWinPercentAfter
    : analysis.initialWhiteWinPercent;

  const displayedFen = useMemo(() => {
    if (isSandbox) {
      return activeSandboxStep ? activeSandboxStep.fenAfter : mode.anchorFen;
    }
    if (activePvStep) {
      return activePvStep.fenAfter;
    }
    return currentFen;
  }, [isSandbox, activeSandboxStep, mode, activePvStep, currentFen]);

  const { displayedEval, displayedWhiteWinPercent } = useMemo(() => {
    if (isSandbox) {
      if (!activeSandboxStep) {
        return {
          displayedEval: mode.anchorEval,
          displayedWhiteWinPercent: mode.anchorWhiteWinPercent,
        };
      }

      if (
        activeSandboxStep.status === 'ready' &&
        activeSandboxStep.evalAfter &&
        typeof activeSandboxStep.whiteWinPercentAfter === 'number'
      ) {
        return {
          displayedEval: activeSandboxStep.evalAfter,
          displayedWhiteWinPercent: activeSandboxStep.whiteWinPercentAfter,
        };
      }

      if (liveIntermediateEval && liveIntermediateEval.fen === activeSandboxStep.fenAfter) {
        return {
          displayedEval: liveIntermediateEval.score,
          displayedWhiteWinPercent: liveIntermediateEval.whiteWinPercent,
        };
      }

      return {
        displayedEval: activeSandboxStep.evalBefore,
        displayedWhiteWinPercent: activeSandboxStep.whiteWinPercentBefore,
      };
    }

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
    isSandbox,
    activeSandboxStep,
    mode,
    liveIntermediateEval,
    isExploringPv,
    anchorMove,
    clampedPvStepIndex,
    pvSteps,
    currentEval,
    currentWhiteWinPercent,
  ]);

  const dispatchSandboxStepEvaluation = useCallback(
    (
      stepIndex: number,
      targetStep: SandboxStep,
      needsBeforeEval: boolean,
      previousMoveHint?: { to?: string; wasCapture?: boolean },
    ) => {
      setLiveIntermediateEval(null);

      evaluateMove({
        fenBefore: targetStep.fenBefore,
        needsBeforeEval,
        fenAfter: targetStep.fenAfter,
        depth: LIVE_EVAL_DEPTH,
        onIntermediateAfter: (intermediate) => {
          setLiveIntermediateEval({
            fen: targetStep.fenAfter,
            score: intermediate.score,
            whiteWinPercent: scoreToWhiteWinPercent(intermediate.score),
          });
        },
        onBeforeResolved: (beforeEval) => {
          const beforeWinPct = scoreToWhiteWinPercent(beforeEval.score);
          const bestBeforeUci = sanitizeUciMove(beforeEval.bestMoveUci);
          const bestBeforeSan = bestBeforeUci
            ? uciToSan(targetStep.fenBefore, bestBeforeUci)
            : undefined;

          setMode((prev) => {
            if (prev.kind !== 'sandbox') return prev;
            const target = prev.steps[stepIndex];
            if (!target || target.fenAfter !== targetStep.fenAfter) return prev;

            const nextSteps = [...prev.steps];

            // Preenche retroativamente o passo anterior caso tenha sido interrompido em rajada
            if (stepIndex > 0) {
              const prevStep = nextSteps[stepIndex - 1];
              if (
                prevStep &&
                prevStep.fenAfter === targetStep.fenBefore &&
                prevStep.status !== 'ready'
              ) {
                const prevPrev = stepIndex > 1 ? nextSteps[stepIndex - 2] : undefined;
                nextSteps[stepIndex - 1] = applyEvaluationToSandboxStep(
                  prevStep,
                  beforeEval,
                  prevPrev
                    ? { to: prevPrev.to, wasCapture: prevPrev.san.includes('x') }
                    : undefined,
                );
              }
            }

            nextSteps[stepIndex] = {
              ...target,
              evalBefore: beforeEval.score,
              whiteWinPercentBefore: beforeWinPct,
              bestMoveBeforeUci: bestBeforeUci || target.bestMoveBeforeUci,
              bestMoveBeforeSan: bestBeforeSan ?? target.bestMoveBeforeSan,
              bestMoveBeforeFrom:
                bestBeforeUci.length >= 4 ? bestBeforeUci.slice(0, 2) : target.bestMoveBeforeFrom,
              bestMoveBeforeTo:
                bestBeforeUci.length >= 4 ? bestBeforeUci.slice(2, 4) : target.bestMoveBeforeTo,
            };

            return { ...prev, steps: nextSteps };
          });
        },
        onAfterResolved: (afterEval) => {
          setLiveIntermediateEval((prev) =>
            prev?.fen === targetStep.fenAfter ? null : prev,
          );

          setMode((prev) => {
            if (prev.kind !== 'sandbox') return prev;
            const currentTarget = prev.steps[stepIndex];
            if (
              !currentTarget ||
              currentTarget.fenAfter !== targetStep.fenAfter ||
              currentTarget.uci !== targetStep.uci
            ) {
              return prev;
            }

            const nextSteps = [...prev.steps];
            nextSteps[stepIndex] = applyEvaluationToSandboxStep(
              currentTarget,
              afterEval,
              previousMoveHint,
            );
            return { ...prev, steps: nextSteps };
          });
        },
        onError: () => {
          setLiveIntermediateEval((prev) =>
            prev?.fen === targetStep.fenAfter ? null : prev,
          );
          setMode((prev) => {
            if (prev.kind !== 'sandbox') return prev;
            const currentTarget = prev.steps[stepIndex];
            if (!currentTarget || currentTarget.fenAfter !== targetStep.fenAfter) {
              return prev;
            }
            const nextSteps = [...prev.steps];
            nextSteps[stepIndex] = { ...currentTarget, status: 'error' };
            return { ...prev, steps: nextSteps };
          });
        },
      });
    },
    [evaluateMove],
  );

  // Se o usuário navegar para um passo do sandbox interrompido anteriormente, completa a avaliação sob demanda
  useEffect(() => {
    if (!isSandbox || !activeSandboxStep || activeSandboxStep.status !== 'evaluating') {
      return;
    }
    if (isLiveEvaluating) return;

    const prevStep = sandboxCursor > 0 ? sandboxSteps[sandboxCursor - 1] : null;
    const needsBefore = Boolean(prevStep && prevStep.status !== 'ready');
    const prevHint = prevStep
      ? { to: prevStep.to, wasCapture: prevStep.san.includes('x') }
      : currentMove
        ? { to: currentMove.to, wasCapture: currentMove.san.includes('x') }
        : undefined;

    dispatchSandboxStepEvaluation(sandboxCursor, activeSandboxStep, needsBefore, prevHint);
  }, [
    isSandbox,
    activeSandboxStep,
    isLiveEvaluating,
    sandboxCursor,
    sandboxSteps,
    currentMove,
    dispatchSandboxStepEvaluation,
  ]);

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

  const handleExitSandbox = useCallback(() => {
    cancelLiveEvaluation();
    setLiveIntermediateEval(null);
    setMode({ kind: 'main' });
  }, [cancelLiveEvaluation]);

  const handleSelectPly = useCallback(
    (ply: number) => {
      const clamped = Math.max(0, Math.min(totalPlies, ply));
      cancelLiveEvaluation();
      setLiveIntermediateEval(null);
      setMode({ kind: 'main' });
      setCurrentPly(clamped);
    },
    [totalPlies, cancelLiveEvaluation],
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

      cancelLiveEvaluation();
      setLiveIntermediateEval(null);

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
    [currentMove, pvSteps, cancelLiveEvaluation],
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

  const handleSelectSandboxStep = useCallback(
    (stepIndex: number) => {
      setMode((prev) => {
        if (prev.kind !== 'sandbox' || prev.steps.length === 0) return prev;
        const clamped = Math.max(0, Math.min(prev.steps.length - 1, stepIndex));
        return { ...prev, cursor: clamped };
      });
    },
    [],
  );

  const handleUndoSandbox = useCallback(() => {
    cancelLiveEvaluation();
    setLiveIntermediateEval(null);
    setMode((prev) => {
      if (prev.kind !== 'sandbox' || prev.cursor < 0) return prev;
      const nextSteps = prev.steps.slice(0, prev.cursor);
      return {
        ...prev,
        steps: nextSteps,
        cursor: prev.cursor - 1,
      };
    });
  }, [cancelLiveEvaluation]);

  const handleUserMove = useCallback(
    (userMove: UserBoardMove) => {
      if (mode.kind === 'retry') return;

      let chess: Chess;
      try {
        chess = new Chess(displayedFen);
      } catch {
        return;
      }

      let executed;
      try {
        executed = chess.move({
          from: userMove.from,
          to: userMove.to,
          promotion: userMove.promotion,
        });
      } catch {
        return;
      }

      if (!executed) return;

      const moveNumber = extractMoveNumberFromFen(displayedFen);
      const promotion = executed.promotion as PromotionPiece | undefined;
      const uci = `${executed.from}${executed.to}${promotion ?? ''}`;
      const fenAfter = chess.fen();

      // Som mecânico imediato ao soltar/clicar a peça (evita som duplo quando o Stockfish responder)
      if (soundEnabledRef.current) {
        playChessSound(getMoveSoundKind(executed.san));
      }
      skipNextNavSoundRef.current = true;

      let anchorPly = currentPly;
      let anchorFen = displayedFen;
      let anchorEval: EngineScore = displayedEval;
      let anchorWhiteWinPercent = displayedWhiteWinPercent;
      let anchorBestMoveUci: string | undefined;
      let anchorBestMoveSan: string | undefined;

      let baseSteps: SandboxStep[] = [];
      let evalBefore: EngineScore = displayedEval;
      let whiteWinPercentBefore = displayedWhiteWinPercent;
      let bestMoveBeforeUci: string | undefined;
      let bestMoveBeforeSan: string | undefined;
      let needsBeforeEval = false;
      let previousMoveHint: { to?: string; wasCapture?: boolean } | undefined;

      if (mode.kind === 'sandbox') {
        anchorPly = mode.anchorPly;
        anchorFen = mode.anchorFen;
        anchorEval = mode.anchorEval;
        anchorWhiteWinPercent = mode.anchorWhiteWinPercent;
        anchorBestMoveUci = mode.anchorBestMoveUci;
        anchorBestMoveSan = mode.anchorBestMoveSan;

        baseSteps = mode.steps.slice(0, mode.cursor + 1);
        const prevStep = mode.cursor >= 0 ? baseSteps[mode.cursor] : null;

        if (!prevStep) {
          evalBefore = mode.anchorEval;
          whiteWinPercentBefore = mode.anchorWhiteWinPercent;
          bestMoveBeforeUci = mode.anchorBestMoveUci;
          bestMoveBeforeSan = mode.anchorBestMoveSan;
          previousMoveHint = currentMove
            ? { to: currentMove.to, wasCapture: currentMove.san.includes('x') }
            : undefined;
        } else if (
          prevStep.status === 'ready' &&
          prevStep.evalAfter &&
          typeof prevStep.whiteWinPercentAfter === 'number'
        ) {
          evalBefore = prevStep.evalAfter;
          whiteWinPercentBefore = prevStep.whiteWinPercentAfter;
          bestMoveBeforeUci = prevStep.bestReplyUci;
          bestMoveBeforeSan = prevStep.bestReplySan;
          previousMoveHint = { to: prevStep.to, wasCapture: prevStep.san.includes('x') };
        } else {
          // Rajada rápida antes do passo anterior terminar: verifica cache LRU ou agenda depth 10 antes
          const cachedPrev = getCachedEvaluation(prevStep.fenAfter);
          if (cachedPrev) {
            evalBefore = cachedPrev.score;
            whiteWinPercentBefore = scoreToWhiteWinPercent(cachedPrev.score);
            bestMoveBeforeUci = sanitizeUciMove(cachedPrev.bestMoveUci) || undefined;
            bestMoveBeforeSan = bestMoveBeforeUci
              ? uciToSan(prevStep.fenAfter, bestMoveBeforeUci)
              : undefined;
          } else {
            evalBefore = prevStep.evalBefore;
            whiteWinPercentBefore = prevStep.whiteWinPercentBefore;
            needsBeforeEval = true;
          }
          previousMoveHint = { to: prevStep.to, wasCapture: prevStep.san.includes('x') };
        }
      } else if (mode.kind === 'pv' && activePvStep && clampedPvStepIndex !== null) {
        // Entrando em sandbox a partir de um passo da PV (auto-play é encerrado automaticamente)
        const nextPv = pvSteps[clampedPvStepIndex + 1];
        anchorBestMoveUci = nextPv?.uci;
        anchorBestMoveSan = nextPv?.san;
        bestMoveBeforeUci = anchorBestMoveUci;
        bestMoveBeforeSan = anchorBestMoveSan;
        previousMoveHint = {
          to: activePvStep.to,
          wasCapture: activePvStep.san.includes('x'),
        };
      } else {
        // Entrando em sandbox a partir da partida principal (`main`, incluindo ply 0):
        // reutiliza bestMoveUci/San de `analysis.moves[currentPly]` quando disponível (1 consulta única!)
        const nextGameMove = currentPly < totalPlies ? analysis.moves[currentPly] : undefined;
        if (nextGameMove && nextGameMove.fenBefore === currentFen) {
          anchorBestMoveUci = sanitizeUciMove(nextGameMove.bestMoveUci) || undefined;
          anchorBestMoveSan = nextGameMove.bestMoveSan;
          bestMoveBeforeUci = anchorBestMoveUci;
          bestMoveBeforeSan = anchorBestMoveSan;
        }
        previousMoveHint = currentMove
          ? { to: currentMove.to, wasCapture: currentMove.san.includes('x') }
          : undefined;
      }

      const cleanBestBefore = sanitizeUciMove(bestMoveBeforeUci);
      const newStepIndex = baseSteps.length;
      const newStep: SandboxStep = {
        index: newStepIndex,
        moveNumber,
        color: executed.color as PieceColor,
        san: executed.san,
        uci,
        from: executed.from,
        to: executed.to,
        promotion,
        fenBefore: displayedFen,
        fenAfter,
        evalBefore,
        whiteWinPercentBefore,
        bestMoveBeforeUci: cleanBestBefore || undefined,
        bestMoveBeforeSan,
        bestMoveBeforeFrom: cleanBestBefore.length >= 4 ? cleanBestBefore.slice(0, 2) : undefined,
        bestMoveBeforeTo: cleanBestBefore.length >= 4 ? cleanBestBefore.slice(2, 4) : undefined,
        status: 'evaluating',
      };

      setMode({
        kind: 'sandbox',
        anchorPly,
        anchorFen,
        anchorEval,
        anchorWhiteWinPercent,
        anchorBestMoveUci,
        anchorBestMoveSan,
        steps: [...baseSteps, newStep],
        cursor: newStepIndex,
      });

      dispatchSandboxStepEvaluation(newStepIndex, newStep, needsBeforeEval, previousMoveHint);
    },
    [
      mode,
      displayedFen,
      displayedEval,
      displayedWhiteWinPercent,
      currentPly,
      currentFen,
      currentMove,
      totalPlies,
      analysis.moves,
      activePvStep,
      clampedPvStepIndex,
      pvSteps,
      getCachedEvaluation,
      dispatchSandboxStepEvaluation,
    ],
  );

  const handleFirst = useCallback(() => {
    if (isSandbox) {
      setMode((prev) => (prev.kind === 'sandbox' ? { ...prev, cursor: -1 } : prev));
      return;
    }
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
  }, [isSandbox, isExploringPv, pvSteps.length]);

  const handlePrev = useCallback(() => {
    if (isSandbox) {
      setMode((prev) =>
        prev.kind === 'sandbox' ? { ...prev, cursor: Math.max(-1, prev.cursor - 1) } : prev,
      );
      return;
    }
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
  }, [isSandbox, isExploringPv, pvMaxStepIndex]);

  const handleNext = useCallback(() => {
    if (isSandbox) {
      setMode((prev) => {
        if (prev.kind !== 'sandbox') return prev;
        const maxCursor = prev.steps.length - 1;
        return { ...prev, cursor: Math.min(maxCursor, prev.cursor + 1) };
      });
      return;
    }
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
  }, [isSandbox, isExploringPv, pvMaxStepIndex, totalPlies, triggerFirstNavAutoSwitch]);

  const handleLast = useCallback(() => {
    if (isSandbox) {
      setMode((prev) =>
        prev.kind === 'sandbox' ? { ...prev, cursor: prev.steps.length - 1 } : prev,
      );
      return;
    }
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
  }, [isSandbox, isExploringPv, pvMaxStepIndex, totalPlies, triggerFirstNavAutoSwitch]);

  const handleFlip = useCallback(
    () => setOrientation((prev) => (prev === 'white' ? 'black' : 'white')),
    [],
  );

  const handleEscape = useMemo(() => {
    if (isSandbox) return handleExitSandbox;
    if (isExploringPv) return handleExitPv;
    return undefined;
  }, [isSandbox, isExploringPv, handleExitSandbox, handleExitPv]);

  useKeyboardNavigation({
    enabled: true,
    onFirst: handleFirst,
    onPrev: handlePrev,
    onNext: handleNext,
    onLast: handleLast,
    onFlip: handleFlip,
    onEscape: handleEscape,
  });

  const displayedOpening = useMemo<OpeningInfo | undefined>(() => {
    if (currentMove?.opening) {
      return currentMove.opening;
    }
    return analysis.opening;
  }, [currentMove, analysis.opening]);

  useEffect(() => {
    onOpeningChange?.(displayedOpening);
  }, [displayedOpening, onOpeningChange]);

  // ── Sons táteis: disparados apenas em transições reais de posição (sem som duplo no sandbox) ─
  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const prevNavRef = useRef<{
    ply: number;
    pvIndex: number | null;
    replayToken: number;
    sandboxActive: boolean;
    sandboxCursor: number;
  } | null>(null);

  useEffect(() => {
    const prev = prevNavRef.current;
    const next = {
      ply: currentPly,
      pvIndex: clampedPvStepIndex,
      replayToken: pvReplayToken,
      sandboxActive: isSandbox,
      sandboxCursor: isSandbox ? sandboxCursor : -1,
    };
    prevNavRef.current = next;

    // Quando o usuário acabou de soltar/clicar uma peça, o som mecânico já tocou no handleUserMove
    if (skipNextNavSoundRef.current) {
      skipNextNavSoundRef.current = false;
      return;
    }

    // Mount inicial / nova partida: silêncio
    if (!prev) return;
    // Sem mudança real de posição exibida: silêncio (inclusive quando Stockfish termina avaliação!)
    if (
      prev.ply === next.ply &&
      prev.pvIndex === next.pvIndex &&
      prev.replayToken === next.replayToken &&
      prev.sandboxActive === next.sandboxActive &&
      prev.sandboxCursor === next.sandboxCursor
    ) {
      return;
    }
    if (!soundEnabledRef.current) return;

    let kind: ChessSoundKind = 'move';

    if (next.sandboxActive) {
      // Navegação pelos passos existentes da linha livre (←/→/chips/Desfazer)
      const isForward = prev.sandboxActive && next.sandboxCursor > prev.sandboxCursor;
      const step = next.sandboxCursor >= 0 ? sandboxSteps[next.sandboxCursor] : undefined;
      if (isForward && step) {
        kind = getMoveSoundKind(
          step.san,
          step.status === 'ready' ? step.classification : undefined,
        );
      }
    } else if (next.pvIndex !== null) {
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
    } else if ((!prev.sandboxActive && prev.pvIndex === null) || prev.ply !== next.ply) {
      if (next.ply > prev.ply && currentMove) {
        kind = getMoveSoundKind(currentMove.san, currentMove.classification);
      }
    }

    playChessSound(kind);
  }, [
    currentPly,
    clampedPvStepIndex,
    pvReplayToken,
    isSandbox,
    sandboxCursor,
    sandboxSteps,
    pvSteps,
    currentMove,
  ]);

  const { whiteHasMoves, blackHasMoves } = useMemo(
    () => ({
      whiteHasMoves: analysis.moves.some((m) => m.color === 'w'),
      blackHasMoves: analysis.moves.some((m) => m.color === 'b'),
    }),
    [analysis.moves],
  );

  const navCurrentIndex = isSandbox
    ? sandboxCursor + 1
    : isExploringPv
      ? (clampedPvStepIndex ?? 0)
      : currentPly;
  const navMaxIndex = isSandbox
    ? sandboxSteps.length
    : isExploringPv
      ? Math.max(0, pvSteps.length - 1)
      : totalPlies;
  const navMode: NavigationMode = isSandbox ? 'sandbox' : isExploringPv ? 'pv' : 'game';
  const chartHeight = activeTab === 'summary' ? 68 : 82;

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
          modeKind={mode.kind}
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
          sandboxStep={activeSandboxStep}
          isLiveEvaluating={isSandbox && activeSandboxStep?.status === 'evaluating'}
          interactive={mode.kind !== 'retry'}
          onUserMove={handleUserMove}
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
        {/* Faixa 1 — Topo fixo (112px desktop): Feedback do Lance + Treinador + PV/Sandbox */}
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
          isSandbox={isSandbox}
          sandboxSteps={sandboxSteps}
          sandboxCursor={sandboxCursor}
          isLiveEvaluating={isSandbox && activeSandboxStep?.status === 'evaluating'}
          onSelectSandboxStep={handleSelectSandboxStep}
          onUndoSandbox={handleUndoSandbox}
          onExitSandbox={handleExitSandbox}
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
              isSandbox={isSandbox}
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

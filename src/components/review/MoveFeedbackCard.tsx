import { useEffect, useMemo, useRef } from 'react';
import {
  CheckCircle2,
  Compass,
  Eye,
  GitBranch,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Target,
  Undo2,
} from 'lucide-react';
import { CLASSIFICATION_META } from '../../core/classifier';
import { generateCoachExplanation, generatePvStepExplanation } from '../../core/coach';
import { formatEngineScore } from '../../core/evaluation';
import { formatPvLineTokens, type PvStep } from '../../core/pvLine';
import type { EngineScore, MoveAnalysis } from '../../types/chess';
import type { RetryAttempt, SandboxStep } from '../../types/reviewMode';
import { ClassificationBadgeIcon } from './ClassificationBadgeIcon';

interface MoveFeedbackCardProps {
  currentMove: MoveAnalysis | null;
  currentEval: EngineScore;
  pvSteps: PvStep[];
  isExploringPv: boolean;
  pvStepIndex: number | null;
  isPvAutoPlaying: boolean;
  pvAutoPlayCompleted: boolean;
  canExplorePv: boolean;
  onStartPv: (initialStepIndex?: number) => void;
  onSelectPvStep: (stepIndex: number) => void;
  onTogglePvAutoPlay: () => void;
  onExitPv: () => void;
  // Modo Livre ("E se?" / sandbox)
  isSandbox: boolean;
  sandboxSteps: SandboxStep[];
  sandboxCursor: number;
  isLiveEvaluating: boolean;
  onSelectSandboxStep: (stepIndex: number) => void;
  onUndoSandbox: () => void;
  onExitSandbox: () => void;
  // Modo "Tentar novamente" (retry)
  canRetry: boolean;
  isRetry: boolean;
  retryPhase: 'awaiting' | 'evaluating' | 'solved' | 'failed' | null;
  retryAttempt: RetryAttempt | null;
  onStartRetry: () => void;
  onRetryAgain: () => void;
  onRetryShowBestLine: () => void;
  onExitRetry: () => void;
}

function formatMoveSanLabel(moveNumber: number, color: 'w' | 'b', san: string): string {
  return color === 'w' ? `${moveNumber}. ${san}` : `${moveNumber}... ${san}`;
}

function formatSandboxChipPrefix(step: SandboxStep, index: number): string {
  if (step.color === 'w') return `${step.moveNumber}.`;
  return index === 0 ? `${step.moveNumber}...` : '';
}

export function MoveFeedbackCard({
  currentMove,
  currentEval,
  pvSteps,
  isExploringPv,
  pvStepIndex,
  isPvAutoPlaying,
  pvAutoPlayCompleted,
  canExplorePv,
  onStartPv,
  onSelectPvStep,
  onTogglePvAutoPlay,
  onExitPv,
  isSandbox,
  sandboxSteps,
  sandboxCursor,
  isLiveEvaluating,
  onSelectSandboxStep,
  onUndoSandbox,
  onExitSandbox,
  canRetry,
  isRetry,
  retryPhase,
  retryAttempt,
  onStartRetry,
  onRetryAgain,
  onRetryShowBestLine,
  onExitRetry,
}: MoveFeedbackCardProps) {
  const activeChipRef = useRef<HTMLButtonElement | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);

  const moveMeta = currentMove ? CLASSIFICATION_META[currentMove.classification] : null;
  const activePvStep =
    isExploringPv && pvStepIndex !== null ? pvSteps[pvStepIndex] ?? null : null;
  const isAtLastPvStep = pvStepIndex !== null && pvStepIndex >= pvSteps.length - 1;
  const showPvReplay = !isPvAutoPlaying && (pvAutoPlayCompleted || isAtLastPvStep);

  const activeSandboxStep =
    isSandbox && sandboxCursor >= 0 ? sandboxSteps[sandboxCursor] ?? null : null;
  const activeSandboxMeta =
    activeSandboxStep?.status === 'ready' && activeSandboxStep.classification
      ? CLASSIFICATION_META[activeSandboxStep.classification]
      : null;

  const retryAttemptMeta =
    isRetry && retryAttempt?.classification
      ? CLASSIFICATION_META[retryAttempt.classification]
      : null;

  const pvTokens = useMemo(() => {
    if (!currentMove || pvSteps.length === 0) return [];
    const sanList =
      currentMove.pvSan.length === pvSteps.length
        ? currentMove.pvSan
        : pvSteps.map((step) => step.san);
    return formatPvLineTokens(currentMove.fenBefore, sanList);
  }, [currentMove, pvSteps]);

  const playedMatchesTopPv = Boolean(
    currentMove &&
      pvSteps[0] &&
      currentMove.uci.toLowerCase() === pvSteps[0].uci.toLowerCase(),
  );

  const bestMoveLabel = currentMove?.bestMoveSan ?? currentMove?.bestMoveUci;
  const isCriticalMove = Boolean(moveMeta?.showBestMoveArrow);

  const coachText = useMemo(() => {
    if (isRetry && currentMove) {
      const sideLabel = currentMove.color === 'w' ? 'Brancas' : 'Pretas';
      if (retryPhase === 'awaiting') {
        return `Encontre um lance melhor para as ${sideLabel} no lugar de ${currentMove.san}.`;
      }
      if (retryPhase === 'evaluating') {
        return 'Avaliando sua tentativa no Stockfish local...';
      }
      if (retryAttempt?.coachExplanation) {
        return retryAttempt.coachExplanation;
      }
      return retryPhase === 'solved'
        ? 'Excelente! Você encontrou uma continuação muito mais forte.'
        : 'Essa alternativa ainda não resolve o problema da posição. Tente novamente!';
    }

    if (isSandbox) {
      if (!activeSandboxStep) {
        return 'Posição base da exploração livre. Jogue no tabuleiro ou avance pelos lances testados.';
      }
      if (activeSandboxStep.status === 'evaluating') {
        return 'Analisando lance no Stockfish local...';
      }
      if (activeSandboxStep.status === 'error') {
        return 'Não foi possível concluir a avaliação deste lance no momento.';
      }
      return (
        activeSandboxStep.coachExplanation ??
        'Lance avaliado no modo livre. Continue jogando ou volte à partida com Esc.'
      );
    }

    if (isExploringPv && activePvStep && currentMove && pvStepIndex !== null) {
      return generatePvStepExplanation(activePvStep, currentMove, pvStepIndex, pvSteps.length);
    }

    if (currentMove) {
      if (currentMove.coachExplanation) {
        return currentMove.coachExplanation;
      }
      return generateCoachExplanation({
        fenBefore: currentMove.fenBefore,
        fenAfter: currentMove.fenAfter,
        san: currentMove.san,
        uci: currentMove.uci,
        from: currentMove.from,
        to: currentMove.to,
        promotion: currentMove.promotion,
        color: currentMove.color,
        evalBefore: currentMove.evalBefore,
        evalAfter: currentMove.evalAfter,
        whiteWinPercentBefore: currentMove.whiteWinPercentBefore,
        whiteWinPercentAfter: currentMove.whiteWinPercentAfter,
        winPercentLoss: currentMove.winPercentLoss,
        classification: currentMove.classification,
        isBrilliant: currentMove.isBrilliant,
        secondBestEval: currentMove.secondBestEval,
        bestMoveUci: currentMove.bestMoveUci,
        bestMoveSan: currentMove.bestMoveSan,
        pvUci: currentMove.pvUci,
        pvSan: currentMove.pvSan,
        opening: currentMove.opening,
        context: 'game',
      });
    }

    return 'Posição inicial da partida. Avance lance a lance ou mova qualquer peça para explorar.';
  }, [
    isRetry,
    retryPhase,
    retryAttempt,
    isSandbox,
    activeSandboxStep,
    isExploringPv,
    activePvStep,
    currentMove,
    pvStepIndex,
    pvSteps.length,
  ]);

  // Mantém o chip ativo (PV ou Sandbox) visível dentro da faixa horizontal sem rolar a página
  useEffect(() => {
    const strip = stripRef.current;
    const chip = activeChipRef.current;
    if (!strip || !chip || (!isExploringPv && !isSandbox)) return;

    const stripRect = strip.getBoundingClientRect();
    const chipRect = chip.getBoundingClientRect();
    const padding = 8;

    if (chipRect.left < stripRect.left + padding) {
      strip.scrollBy({
        left: chipRect.left - (stripRect.left + padding),
        behavior: 'smooth',
      });
    } else if (chipRect.right > stripRect.right - padding) {
      strip.scrollBy({
        left: chipRect.right - (stripRect.right - padding),
        behavior: 'smooth',
      });
    }
  }, [isExploringPv, pvStepIndex, isSandbox, sandboxCursor, sandboxSteps.length]);

  // Volta o scroll horizontal da faixa para o início ao trocar de lance na partida
  useEffect(() => {
    if (stripRef.current && !isSandbox) {
      stripRef.current.scrollLeft = 0;
    }
  }, [currentMove?.ply, isSandbox]);

  const containerThemeClass = isRetry
    ? retryPhase === 'solved'
      ? 'border-emerald-400/45 bg-emerald-950/35'
      : 'border-amber-400/35 bg-amber-950/30'
    : isSandbox
      ? 'border-indigo-400/35 bg-indigo-950/30'
      : isExploringPv
        ? 'border-emerald-500/35 bg-emerald-950/35'
        : 'border-white/[0.08] bg-[#262421]/75';

  const sandboxBestAltLabel =
    activeSandboxMeta?.showBestMoveArrow &&
    activeSandboxStep?.bestMoveBeforeSan &&
    activeSandboxStep.bestMoveBeforeSan !== activeSandboxStep.san
      ? activeSandboxStep.bestMoveBeforeSan
      : undefined;

  const retryButtonClass =
    'inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-md bg-amber-500/18 px-1.5 sm:px-2 text-[11px] font-semibold text-amber-200 ring-1 ring-amber-400/45 transition hover:bg-amber-500/28 hover:text-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400';

  return (
    <div
      className={`flex shrink-0 flex-col justify-between gap-1.5 border-b px-3.5 py-2 transition-colors lg:h-[112px] ${containerThemeClass}`}
      role={isExploringPv || isSandbox || isRetry ? 'status' : undefined}
      aria-live={
        (isExploringPv && !isPvAutoPlaying) ||
        (isSandbox && !isLiveEvaluating) ||
        (isRetry && retryPhase !== 'evaluating')
          ? 'polite'
          : undefined
      }
    >
      {/* Linha 1 (h-6): Selo/Status + Lance + Avaliação */}
      {isRetry && currentMove ? (
        <div className="flex h-6 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {retryPhase === 'awaiting' ? (
              <>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-200 ring-1 ring-amber-400/40">
                  <Target className="h-3 w-3 text-amber-300" aria-hidden="true" />
                  <span>Tentar novamente</span>
                </span>
                <span className="truncate text-xs font-medium text-amber-100/85">
                  {currentMove.color === 'w' ? 'Brancas jogam' : 'Pretas jogam'}
                </span>
              </>
            ) : retryPhase === 'evaluating' && retryAttempt ? (
              <>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-200 ring-1 ring-amber-400/40">
                  <Loader2 className="h-3 w-3 animate-spin text-amber-300" aria-hidden="true" />
                  <span>Avaliando</span>
                </span>
                <span className="shrink-0 font-mono text-sm font-bold text-[#f3f1ed]">
                  {formatMoveSanLabel(
                    currentMove.moveNumber,
                    currentMove.color,
                    retryAttempt.san,
                  )}
                </span>
              </>
            ) : retryPhase === 'solved' && retryAttempt ? (
              <>
                {retryAttemptMeta && retryAttempt.classification ? (
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full py-0.5 pl-0.5 pr-2 text-[11px] font-semibold ${retryAttemptMeta.badgeClass}`}
                  >
                    <ClassificationBadgeIcon kind={retryAttempt.classification} size="xs" />
                    <span>{retryAttemptMeta.label}</span>
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-200 ring-1 ring-emerald-400/40">
                    <CheckCircle2 className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                    <span>Acertou!</span>
                  </span>
                )}
                <span className="shrink-0 font-mono text-sm font-bold text-[#f3f1ed]">
                  {formatMoveSanLabel(
                    currentMove.moveNumber,
                    currentMove.color,
                    retryAttempt.san,
                  )}
                </span>
                <span className="hidden truncate text-[11px] font-semibold text-emerald-300 sm:inline">
                  • Acertou!
                </span>
              </>
            ) : retryAttempt ? (
              <>
                {retryAttemptMeta && retryAttempt.classification && (
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full py-0.5 pl-0.5 pr-2 text-[11px] font-semibold ${retryAttemptMeta.badgeClass}`}
                  >
                    <ClassificationBadgeIcon kind={retryAttempt.classification} size="xs" />
                    <span>{retryAttemptMeta.label}</span>
                  </span>
                )}
                <span className="shrink-0 font-mono text-sm font-bold text-[#f3f1ed]">
                  {formatMoveSanLabel(
                    currentMove.moveNumber,
                    currentMove.color,
                    retryAttempt.san,
                  )}
                </span>
                {typeof retryAttempt.winPercentLoss === 'number' &&
                  retryAttempt.winPercentLoss > 0 && (
                    <span className="hidden font-mono text-[11px] tabular-nums text-amber-200/75 sm:inline">
                      −{retryAttempt.winPercentLoss.toFixed(1)}%
                    </span>
                  )}
              </>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className={`rounded bg-[#1a1916] px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums ring-1 ${
                retryPhase === 'solved'
                  ? 'text-emerald-200 ring-emerald-500/40'
                  : 'text-amber-100 ring-amber-400/40'
              } ${retryPhase === 'evaluating' ? 'animate-pulse' : ''}`}
              title={
                retryPhase === 'awaiting' || retryPhase === 'evaluating'
                  ? 'Avaliação antes do erro'
                  : 'Avaliação após sua tentativa'
              }
            >
              {formatEngineScore(currentEval)}
            </span>

            <button
              type="button"
              onClick={onExitRetry}
              title="Voltar à partida (Esc)"
              className={`inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-md bg-[#21201d] px-2 text-[11px] font-semibold ring-1 transition hover:bg-[#2e2c28] hover:text-white focus-visible:outline-none focus-visible:ring-2 ${
                retryPhase === 'solved'
                  ? 'text-emerald-100 ring-emerald-400/45 focus-visible:ring-emerald-400'
                  : 'text-amber-100 ring-amber-400/45 focus-visible:ring-amber-400'
              }`}
            >
              <Undo2 className="h-3 w-3" aria-hidden="true" />
              <span>Voltar</span>
              <kbd className="hidden rounded bg-[#161512] px-1 font-mono text-[9px] text-[#b5b0a6] sm:inline">
                Esc
              </kbd>
            </button>
          </div>
        </div>
      ) : isSandbox ? (
        <div className="flex h-6 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-indigo-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-200 ring-1 ring-indigo-400/35">
              <Compass className="h-3 w-3 text-indigo-300" aria-hidden="true" />
              <span>Livre</span>
            </span>

            {activeSandboxStep ? (
              <>
                {activeSandboxStep.status === 'evaluating' ? (
                  <Loader2
                    className="h-3.5 w-3.5 shrink-0 animate-spin text-indigo-300"
                    aria-hidden="true"
                  />
                ) : (
                  activeSandboxMeta &&
                  activeSandboxStep.classification && (
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full py-0.5 pl-0.5 pr-1.5 text-[10.5px] font-semibold ${activeSandboxMeta.badgeClass}`}
                    >
                      <ClassificationBadgeIcon
                        kind={activeSandboxStep.classification}
                        size="xs"
                      />
                      <span className="hidden sm:inline">{activeSandboxMeta.label}</span>
                    </span>
                  )
                )}

                <span className="shrink-0 font-mono text-sm font-bold text-[#f3f1ed]">
                  {formatMoveSanLabel(
                    activeSandboxStep.moveNumber,
                    activeSandboxStep.color,
                    activeSandboxStep.san,
                  )}
                </span>

                {sandboxBestAltLabel && (
                  <span className="hidden min-w-0 truncate text-[11px] text-indigo-200/75 sm:inline">
                    • Melhor:{' '}
                    <strong className="font-mono font-semibold text-emerald-300">
                      {sandboxBestAltLabel}
                    </strong>
                  </span>
                )}
              </>
            ) : (
              <span className="truncate text-xs font-semibold text-indigo-100">
                Posição base
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {activeSandboxStep?.status === 'ready' &&
              typeof activeSandboxStep.winPercentLoss === 'number' &&
              activeSandboxStep.winPercentLoss > 0 && (
                <span
                  className="hidden font-mono text-[11px] tabular-nums text-indigo-200/75 sm:inline"
                  title="Queda na probabilidade de vitória"
                >
                  −{activeSandboxStep.winPercentLoss.toFixed(1)}%
                </span>
              )}

            <span
              className={`rounded bg-[#1a1916] px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-indigo-100 ring-1 ring-indigo-400/40 ${
                isLiveEvaluating ? 'animate-pulse' : ''
              }`}
              title="Avaliação ao vivo no modo livre"
            >
              {formatEngineScore(currentEval)}
            </span>

            <button
              type="button"
              onClick={onExitSandbox}
              title="Voltar à partida (Esc)"
              className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-md bg-[#21201d] px-2 text-[11px] font-semibold text-indigo-100 ring-1 ring-indigo-400/45 transition hover:bg-[#2e2c28] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <Undo2 className="h-3 w-3" aria-hidden="true" />
              <span>Voltar</span>
              <kbd className="hidden rounded bg-[#161512] px-1 font-mono text-[9px] text-[#b5b0a6] sm:inline">
                Esc
              </kbd>
            </button>
          </div>
        </div>
      ) : currentMove && moveMeta ? (
        isExploringPv && activePvStep && pvStepIndex !== null ? (
          <div className="flex h-6 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-200 ring-1 ring-emerald-400/35">
                {isPvAutoPlaying ? (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-emerald-300 animate-pulse"
                    aria-hidden="true"
                  />
                ) : (
                  <GitBranch className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                )}
                <span className="tabular-nums">
                  PV {pvStepIndex + 1}/{pvSteps.length}
                </span>
              </span>

              <span className="shrink-0 font-mono text-sm font-bold text-[#f3f1ed]">
                {formatMoveSanLabel(
                  activePvStep.moveNumber,
                  activePvStep.color,
                  activePvStep.san,
                )}
              </span>

              <span className="hidden truncate text-[11px] text-emerald-200/70 sm:inline">
                {playedMatchesTopPv ? 'após' : 'em vez de'}{' '}
                <span className="font-mono text-emerald-100/90">{currentMove.san}</span>
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <span
                className="rounded bg-[#1a1916] px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-emerald-200 ring-1 ring-emerald-500/40"
                title="Avaliação esperada da melhor linha"
              >
                {formatEngineScore(currentEval)}
              </span>

              <button
                type="button"
                onClick={onExitPv}
                title="Voltar à partida (Esc)"
                className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-md bg-[#21201d] px-2 text-[11px] font-semibold text-emerald-100 ring-1 ring-emerald-400/45 transition hover:bg-[#2e2c28] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <Undo2 className="h-3 w-3" aria-hidden="true" />
                <span>Voltar</span>
                <kbd className="hidden rounded bg-[#161512] px-1 font-mono text-[9px] text-[#b5b0a6] sm:inline">
                  Esc
                </kbd>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex h-6 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded-full py-0.5 pl-0.5 pr-2 text-[11px] font-semibold ${moveMeta.badgeClass}`}
              >
                <ClassificationBadgeIcon kind={currentMove.classification} size="xs" />
                <span>{moveMeta.label}</span>
              </span>

              <span className="shrink-0 font-mono text-sm font-bold text-[#f3f1ed]">
                {formatMoveSanLabel(
                  currentMove.moveNumber,
                  currentMove.color,
                  currentMove.san,
                )}
              </span>

              {moveMeta.showBestMoveArrow && bestMoveLabel ? (
                <span className="min-w-0 truncate text-xs text-[#b5b0a6]">
                  • Melhor:{' '}
                  <strong className="font-mono font-semibold text-emerald-300">
                    {bestMoveLabel}
                  </strong>
                </span>
              ) : (
                currentMove.classification === 'book' &&
                currentMove.opening && (
                  <span
                    className="min-w-0 truncate text-[11px] text-[#d6b28a]/90"
                    title={`${currentMove.opening.eco ? `${currentMove.opening.eco} • ` : ''}${currentMove.opening.name}`}
                  >
                    • {currentMove.opening.eco ? `${currentMove.opening.eco} ` : ''}
                    {currentMove.opening.name}
                  </span>
                )
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5 font-mono text-xs tabular-nums">
              {currentMove.winPercentLoss > 0 && (
                <span
                  className="text-[11px] text-[#b5b0a6]"
                  title="Queda na probabilidade de vitória"
                >
                  −{currentMove.winPercentLoss.toFixed(1)}%
                </span>
              )}
              <span className="rounded bg-[#1a1916] px-1.5 py-0.5 font-semibold text-[#f3f1ed] ring-1 ring-white/[0.08]">
                {formatEngineScore(currentEval)}
              </span>
            </div>
          </div>
        )
      ) : (
        <div className="flex h-6 items-center justify-between gap-2">
          <span className="truncate text-xs font-semibold text-[#f3f1ed]">Posição inicial</span>
          <span className="shrink-0 rounded bg-[#1a1916] px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-[#f3f1ed] ring-1 ring-white/[0.08]">
            {formatEngineScore(currentEval)}
          </span>
        </div>
      )}

      {/* Linha 2 (h-8): Explicação curta do Treinador em PT-BR (até 2 linhas fixas no desktop) */}
      <div className="flex min-h-[32px] items-center lg:h-8">
        <p
          className={`line-clamp-2 text-[11.5px] leading-[16px] ${
            isRetry
              ? retryPhase === 'solved'
                ? 'text-emerald-100/95'
                : retryPhase === 'evaluating'
                  ? 'text-amber-200/80'
                  : 'text-amber-100/90'
              : isSandbox
                ? activeSandboxStep?.status === 'evaluating'
                  ? 'text-indigo-200/80'
                  : 'text-indigo-100/90'
                : isExploringPv
                  ? 'text-emerald-100/90'
                  : currentMove
                    ? 'text-[#d6d2c9]'
                    : 'text-[#b5b0a6]'
          }`}
          title={coachText}
        >
          {coachText}
        </p>
      </div>

      {/* Linha 3 (h-6): Ações contextuais + faixa horizontal única de chips */}
      <div className="flex h-6 items-center gap-1.5">
        {isRetry ? (
          retryPhase === 'solved' ? (
            <div className="flex items-center gap-1.5">
              {canExplorePv && (
                <button
                  type="button"
                  onClick={onRetryShowBestLine}
                  className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-md bg-emerald-600/90 px-2 text-[11px] font-semibold text-white transition hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                  <span>Ver melhor linha</span>
                </button>
              )}
              <button
                type="button"
                onClick={onExitRetry}
                className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-md bg-[#21201d] px-2 text-[11px] font-semibold text-emerald-100 ring-1 ring-emerald-400/45 transition hover:bg-[#2e2c28] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <Undo2 className="h-3 w-3" aria-hidden="true" />
                <span>Voltar à partida</span>
              </button>
            </div>
          ) : retryPhase === 'failed' ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onRetryAgain}
                className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-md bg-amber-500/25 px-2 text-[11px] font-semibold text-amber-100 ring-1 ring-amber-400/50 transition hover:bg-amber-500/35 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
                <span>Tentar de novo</span>
              </button>
              {canExplorePv && (
                <button
                  type="button"
                  onClick={onRetryShowBestLine}
                  className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-md bg-emerald-600/90 px-2 text-[11px] font-semibold text-white transition hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <Eye className="h-3 w-3" aria-hidden="true" />
                  <span>Mostrar resposta</span>
                </button>
              )}
            </div>
          ) : retryPhase === 'evaluating' ? (
            <p className="truncate text-[11px] text-amber-200/75">
              Aguarde o veredicto ou pressione Esc para cancelar.
            </p>
          ) : (
            <p className="truncate text-[11px] text-amber-200/75">
              Arraste ou clique em uma peça no tabuleiro para jogar sua alternativa.
            </p>
          )
        ) : isSandbox ? (
          <>
            <button
              type="button"
              onClick={onUndoSandbox}
              disabled={sandboxCursor < 0}
              title="Desfazer último lance testado"
              aria-label="Desfazer lance no modo livre"
              className="inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-md bg-indigo-500/20 px-2 text-[11px] font-semibold text-indigo-100 ring-1 ring-indigo-400/40 transition hover:bg-indigo-500/30 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-indigo-500/20"
            >
              <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
              <span>Desfazer</span>
            </button>

            {sandboxSteps.length > 0 ? (
              <div
                ref={stripRef}
                className="pv-strip-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto whitespace-nowrap"
                role="group"
                aria-label="Lances testados no modo livre"
              >
                {sandboxSteps.map((step, index) => {
                  const isActiveChip = sandboxCursor === index;
                  const isPastChip = sandboxCursor >= 0 && index < sandboxCursor;
                  const prefix = formatSandboxChipPrefix(step, index);
                  const stepMeta =
                    step.status === 'ready' && step.classification
                      ? CLASSIFICATION_META[step.classification]
                      : null;

                  return (
                    <button
                      key={`${step.index}-${step.uci}`}
                      ref={isActiveChip ? activeChipRef : undefined}
                      type="button"
                      onClick={() => onSelectSandboxStep(index)}
                      aria-pressed={isActiveChip}
                      className={`inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded px-1.5 font-mono text-[11px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                        isActiveChip
                          ? 'bg-indigo-500/35 font-bold text-white ring-1 ring-indigo-300/80'
                          : isPastChip
                            ? 'bg-[#2e2c28]/80 text-[#b5b0a6] hover:bg-[#383530] hover:text-[#f3f1ed]'
                            : 'bg-[#1a1916] text-indigo-200/90 ring-1 ring-white/[0.08] hover:bg-indigo-500/20 hover:text-indigo-100 hover:ring-indigo-400/35'
                      }`}
                    >
                      {prefix && <span className="text-[#7d7870]">{prefix}</span>}
                      <span>{step.san}</span>
                      {stepMeta && (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${stepMeta.dotClass}`}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="truncate text-[11px] text-indigo-200/70">
                Mova uma peça no tabuleiro para iniciar uma nova linha.
              </p>
            )}
          </>
        ) : currentMove && canExplorePv && pvTokens.length > 0 ? (
          <>
            {!isExploringPv ? (
              <>
                {canRetry && (
                  <button
                    type="button"
                    onClick={onStartRetry}
                    title="Voltar antes deste erro e tentar encontrar um lance melhor"
                    className={retryButtonClass}
                  >
                    <Target className="h-2.5 w-2.5" aria-hidden="true" />
                    <span>Tentar novamente</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onStartPv()}
                  className={`inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 sm:px-2 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    isCriticalMove
                      ? 'bg-emerald-600/90 text-white hover:bg-emerald-500'
                      : 'bg-[#2e2c28] text-[#f3f1ed] ring-1 ring-white/[0.1] hover:bg-[#383530] hover:text-emerald-300'
                  }`}
                >
                  <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                  <span>Ver melhor linha</span>
                </button>
              </>
            ) : pvSteps.length > 1 ? (
              <button
                type="button"
                onClick={onTogglePvAutoPlay}
                title={
                  isPvAutoPlaying
                    ? 'Pausar reprodução da melhor linha'
                    : showPvReplay
                      ? 'Repetir melhor linha do início'
                      : 'Continuar reprodução da melhor linha'
                }
                aria-label={
                  isPvAutoPlaying
                    ? 'Pausar reprodução da melhor linha'
                    : showPvReplay
                      ? 'Repetir melhor linha'
                      : 'Continuar reprodução da melhor linha'
                }
                className={`inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  isPvAutoPlaying
                    ? 'bg-emerald-500/25 text-emerald-100 ring-1 ring-emerald-400/50 hover:bg-emerald-500/35'
                    : 'bg-emerald-600/90 text-white hover:bg-emerald-500'
                }`}
              >
                {isPvAutoPlaying ? (
                  <>
                    <Pause className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                    <span>Pausar</span>
                  </>
                ) : showPvReplay ? (
                  <>
                    <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
                    <span>Repetir</span>
                  </>
                ) : (
                  <>
                    <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                    <span>Continuar</span>
                  </>
                )}
              </button>
            ) : (
              <span className="shrink-0 text-[11px] font-medium text-emerald-300/90">
                Melhor lance:
              </span>
            )}

            <div
              ref={stripRef}
              className="pv-strip-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto whitespace-nowrap"
              role="group"
              aria-label="Lances da melhor continuação"
            >
              {pvTokens.map((token) => {
                const isActiveChip = isExploringPv && pvStepIndex === token.index;
                const isPastChip =
                  isExploringPv && pvStepIndex !== null && token.index < pvStepIndex;

                return (
                  <button
                    key={`${token.index}-${token.san}`}
                    ref={isActiveChip ? activeChipRef : undefined}
                    type="button"
                    onClick={() =>
                      isExploringPv
                        ? onSelectPvStep(token.index)
                        : onStartPv(token.index)
                    }
                    aria-pressed={isActiveChip}
                    className={`inline-flex h-6 shrink-0 cursor-pointer items-center rounded px-1.5 font-mono text-[11px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                      isActiveChip
                        ? 'bg-emerald-500/30 font-bold text-white ring-1 ring-emerald-400/80'
                        : isPastChip
                          ? 'bg-[#2e2c28]/80 text-[#b5b0a6] hover:bg-[#383530] hover:text-[#f3f1ed]'
                          : 'bg-[#1a1916] text-emerald-300/90 ring-1 ring-white/[0.08] hover:bg-emerald-500/15 hover:text-emerald-200 hover:ring-emerald-500/35'
                    }`}
                  >
                    {token.prefix && (
                      <span className="mr-0.5 text-[#7d7870]">{token.prefix}</span>
                    )}
                    {token.san}
                  </button>
                );
              })}
            </div>
          </>
        ) : currentMove ? (
          canRetry ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onStartRetry}
                title="Voltar antes deste erro e tentar encontrar um lance melhor"
                className={retryButtonClass}
              >
                <Target className="h-2.5 w-2.5" aria-hidden="true" />
                <span>Tentar novamente</span>
              </button>
              <span className="truncate text-[11px] text-[#7d7870]">
                Encontre uma alternativa melhor no tabuleiro.
              </span>
            </div>
          ) : (
            <p className="truncate text-[11px] text-[#7d7870]">
              {currentMove.classification === 'book' && currentMove.opening
                ? `Teoria de abertura • ${currentMove.opening.eco ? `${currentMove.opening.eco} ` : ''}${currentMove.opening.name}`
                : 'Mova qualquer peça no tabuleiro para testar variações.'}
            </p>
          )
        ) : (
          <p className="truncate text-[11px] text-[#7d7870]">
            Atalhos:{' '}
            <kbd className="rounded bg-[#2e2c28] px-1 py-0.5 font-mono text-[10px] text-[#b5b0a6]">
              ←
            </kbd>{' '}
            <kbd className="rounded bg-[#2e2c28] px-1 py-0.5 font-mono text-[10px] text-[#b5b0a6]">
              →
            </kbd>{' '}
            navegar •{' '}
            <kbd className="rounded bg-[#2e2c28] px-1 py-0.5 font-mono text-[10px] text-[#b5b0a6]">
              F
            </kbd>{' '}
            virar tabuleiro
          </p>
        )}
      </div>
    </div>
  );
}

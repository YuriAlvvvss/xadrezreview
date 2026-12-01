import { useEffect, useMemo, useRef } from 'react';
import { GitBranch, Pause, Play, RotateCcw, Undo2 } from 'lucide-react';
import { CLASSIFICATION_META } from '../../core/classifier';
import { generateCoachExplanation, generatePvStepExplanation } from '../../core/coach';
import { formatEngineScore } from '../../core/evaluation';
import { formatPvLineTokens, type PvStep } from '../../core/pvLine';
import type { EngineScore, MoveAnalysis } from '../../types/chess';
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
}

function formatMoveSanLabel(moveNumber: number, color: 'w' | 'b', san: string): string {
  return color === 'w' ? `${moveNumber}. ${san}` : `${moveNumber}... ${san}`;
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
}: MoveFeedbackCardProps) {
  const activeChipRef = useRef<HTMLButtonElement | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);

  const moveMeta = currentMove ? CLASSIFICATION_META[currentMove.classification] : null;
  const activePvStep =
    isExploringPv && pvStepIndex !== null ? pvSteps[pvStepIndex] ?? null : null;
  const isAtLastPvStep = pvStepIndex !== null && pvStepIndex >= pvSteps.length - 1;
  const showPvReplay = !isPvAutoPlaying && (pvAutoPlayCompleted || isAtLastPvStep);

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

    return 'Posição inicial da partida. Avance lance a lance ou clique em qualquer ponto do gráfico abaixo.';
  }, [isExploringPv, activePvStep, currentMove, pvStepIndex, pvSteps.length]);

  // Mantém o chip PV ativo visível dentro da faixa horizontal sem rolar a página
  useEffect(() => {
    const strip = stripRef.current;
    const chip = activeChipRef.current;
    if (!strip || !chip || !isExploringPv) return;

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
  }, [isExploringPv, pvStepIndex]);

  // Volta o scroll horizontal da faixa PV para o início ao trocar de lance da partida
  useEffect(() => {
    if (stripRef.current) {
      stripRef.current.scrollLeft = 0;
    }
  }, [currentMove?.ply]);

  return (
    <div
      className={`flex shrink-0 flex-col justify-between gap-1.5 border-b px-3.5 py-2 transition-colors lg:h-[112px] ${
        isExploringPv
          ? 'border-emerald-500/35 bg-emerald-950/35'
          : 'border-white/[0.08] bg-[#262421]/75'
      }`}
      role={isExploringPv ? 'status' : undefined}
      aria-live={isExploringPv && !isPvAutoPlaying ? 'polite' : undefined}
    >
      {/* Linha 1 (h-6): Selo/Status + Lance + Avaliação */}
      {currentMove && moveMeta ? (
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
            isExploringPv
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

      {/* Linha 3 (h-6): Ações contextuais + faixa horizontal única de chips da PV */}
      <div className="flex h-6 items-center gap-1.5">
        {currentMove && canExplorePv && pvTokens.length > 0 ? (
          <>
            {!isExploringPv ? (
              <button
                type="button"
                onClick={() => onStartPv()}
                className={`inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  isCriticalMove
                    ? 'bg-emerald-600/90 text-white hover:bg-emerald-500'
                    : 'bg-[#2e2c28] text-[#f3f1ed] ring-1 ring-white/[0.1] hover:bg-[#383530] hover:text-emerald-300'
                }`}
              >
                <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                <span>Ver melhor linha</span>
              </button>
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
          <p className="truncate text-[11px] text-[#7d7870]">
            {currentMove.classification === 'book' && currentMove.opening
              ? `Teoria de abertura • ${currentMove.opening.eco ? `${currentMove.opening.eco} ` : ''}${currentMove.opening.name}`
              : 'Sem continuação adicional calculada para esta posição.'}
          </p>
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

import { useMemo, type CSSProperties } from 'react';
import { GitBranch, Play, Undo2 } from 'lucide-react';
import { Chessboard, type Arrow, type ChessboardOptions } from 'react-chessboard';
import {
  ALPHA_NOTATION_STYLE,
  BOARD_THEMES,
  NUMERIC_NOTATION_STYLE,
  type BoardThemeId,
} from '../../config/boardThemes';
import { CLASSIFICATION_META } from '../../core/classifier';
import { formatEngineScore } from '../../core/evaluation';
import { formatPvLineTokens, type PvStep } from '../../core/pvLine';
import type { EngineScore, MoveAnalysis, PlayerInfo } from '../../types/chess';
import { ClassificationBadgeIcon } from './ClassificationBadgeIcon';
import { EvalBar } from './EvalBar';
import { SquareBadgeOverlay } from './SquareBadgeOverlay';

interface BoardPanelProps {
  fen: string;
  orientation: 'white' | 'black';
  boardTheme: BoardThemeId;
  currentPly: number;
  currentMove: MoveAnalysis | null;
  currentEval: EngineScore;
  currentWhiteWinPercent: number;
  whitePlayer: PlayerInfo;
  blackPlayer: PlayerInfo;
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteHasMoves: boolean;
  blackHasMoves: boolean;
  pvSteps: PvStep[];
  isExploringPv: boolean;
  pvStepIndex: number | null;
  canExplorePv: boolean;
  onStartPv: (initialStepIndex?: number) => void;
  onSelectPvStep: (stepIndex: number) => void;
  onExitPv: () => void;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function formatMoveSanLabel(moveNumber: number, color: 'w' | 'b', san: string): string {
  return color === 'w' ? `${moveNumber}. ${san}` : `${moveNumber}... ${san}`;
}

interface PlayerBarProps {
  player: PlayerInfo;
  color: 'w' | 'b';
  accuracy: number;
  hasMoves: boolean;
  isActiveTurn: boolean;
}

function PlayerBar({ player, color, accuracy, hasMoves, isActiveTurn }: PlayerBarProps) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-slate-900/75 px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <span
          className={`h-3 w-3 shrink-0 rounded-xs border ${
            color === 'w'
              ? 'border-slate-300 bg-slate-100'
              : 'border-slate-500 bg-slate-800'
          }`}
          title={color === 'w' ? 'Brancas' : 'Pretas'}
        />
        <span className="truncate text-sm font-semibold text-white">{player.username}</span>
        {player.rating && (
          <span className="shrink-0 text-xs text-slate-400">({player.rating})</span>
        )}
        {isActiveTurn && (
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
            title="Último lance exibido"
          />
        )}
      </div>

      <span className="shrink-0 rounded-md bg-slate-950/80 px-2 py-0.5 font-mono text-xs font-semibold text-slate-200 ring-1 ring-slate-800">
        {hasMoves ? `${accuracy.toFixed(1)}%` : '—'}
      </span>
    </div>
  );
}

export function BoardPanel({
  fen,
  orientation,
  boardTheme,
  currentPly,
  currentMove,
  currentEval,
  currentWhiteWinPercent,
  whitePlayer,
  blackPlayer,
  whiteAccuracy,
  blackAccuracy,
  whiteHasMoves,
  blackHasMoves,
  pvSteps,
  isExploringPv,
  pvStepIndex,
  canExplorePv,
  onStartPv,
  onSelectPvStep,
  onExitPv,
}: BoardPanelProps) {
  const theme = BOARD_THEMES[boardTheme];
  const moveMeta = currentMove ? CLASSIFICATION_META[currentMove.classification] : null;
  const activePvStep =
    isExploringPv && pvStepIndex !== null ? pvSteps[pvStepIndex] ?? null : null;
  const nextPvStep =
    isExploringPv && pvStepIndex !== null ? pvSteps[pvStepIndex + 1] ?? null : null;

  const squareStyles = useMemo<Record<string, CSSProperties>>(() => {
    if (isExploringPv && activePvStep) {
      return {
        [activePvStep.from]: {
          backgroundColor: theme.pvHighlightFrom,
        },
        [activePvStep.to]: {
          backgroundColor: theme.pvHighlightTo,
        },
      };
    }

    if (currentPly === 0 || !currentMove || !moveMeta) {
      return {};
    }

    const themeOverride = theme.classificationHighlightOverrides?.[currentMove.classification];
    if (themeOverride) {
      return {
        [currentMove.from]: {
          backgroundColor: themeOverride.from,
        },
        [currentMove.to]: {
          backgroundColor: themeOverride.to,
        },
      };
    }

    const fromAlpha = moveMeta.showBestMoveArrow ? 0.34 : 0.26;
    const toAlpha = moveMeta.showBestMoveArrow ? 0.54 : 0.42;

    return {
      [currentMove.from]: {
        backgroundColor: hexToRgba(moveMeta.color, fromAlpha),
      },
      [currentMove.to]: {
        backgroundColor: hexToRgba(moveMeta.color, toAlpha),
      },
    };
  }, [isExploringPv, activePvStep, currentPly, currentMove, moveMeta, theme]);

  const arrows = useMemo<Arrow[]>(() => {
    if (isExploringPv) {
      if (!nextPvStep) return [];
      return [
        {
          startSquare: nextPvStep.from,
          endSquare: nextPvStep.to,
          color: theme.pvArrowColor,
        },
      ];
    }

    if (
      currentPly === 0 ||
      !currentMove ||
      !moveMeta?.showBestMoveArrow ||
      !currentMove.bestMoveFrom ||
      !currentMove.bestMoveTo
    ) {
      return [];
    }

    return [
      {
        startSquare: currentMove.bestMoveFrom,
        endSquare: currentMove.bestMoveTo,
        color: theme.bestMoveArrowColor,
      },
    ];
  }, [isExploringPv, nextPvStep, currentPly, currentMove, moveMeta, theme]);

  const boardOptions = useMemo<ChessboardOptions>(
    () => ({
      id: 'xadrezreview-board',
      position: fen,
      boardOrientation: orientation,
      allowDragging: false,
      allowDrawingArrows: false,
      showAnimations: true,
      animationDurationInMs: 180,
      showNotation: true,
      squareStyles,
      arrows,
      lightSquareStyle: { backgroundColor: theme.lightSquare },
      darkSquareStyle: { backgroundColor: theme.darkSquare },
      lightSquareNotationStyle: { color: theme.lightSquareNotation },
      darkSquareNotationStyle: { color: theme.darkSquareNotation },
      alphaNotationStyle: ALPHA_NOTATION_STYLE,
      numericNotationStyle: NUMERIC_NOTATION_STYLE,
      boardStyle: {
        borderRadius: '8px',
        overflow: 'hidden',
        boxShadow: '0 10px 28px rgba(0, 0, 0, 0.45)',
      },
    }),
    [fen, orientation, squareStyles, arrows, theme],
  );

  const topColor: 'w' | 'b' = orientation === 'white' ? 'b' : 'w';
  const bottomColor: 'w' | 'b' = orientation === 'white' ? 'w' : 'b';

  const topPlayer = topColor === 'w' ? whitePlayer : blackPlayer;
  const bottomPlayer = bottomColor === 'w' ? whitePlayer : blackPlayer;
  const topAccuracy = topColor === 'w' ? whiteAccuracy : blackAccuracy;
  const bottomAccuracy = bottomColor === 'w' ? whiteAccuracy : blackAccuracy;
  const topHasMoves = topColor === 'w' ? whiteHasMoves : blackHasMoves;
  const bottomHasMoves = bottomColor === 'w' ? whiteHasMoves : blackHasMoves;

  const activeTurnColor = activePvStep ? activePvStep.color : currentMove?.color;
  const bestMoveLabel = currentMove?.bestMoveSan ?? currentMove?.bestMoveUci;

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

  const isCriticalMove = Boolean(moveMeta?.showBestMoveArrow);

  return (
    <div className="flex flex-col gap-2.5">
      {/* Banner explícito do modo de exploração de continuação */}
      {isExploringPv && activePvStep && pvStepIndex !== null && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/45 bg-emerald-950/55 px-3 py-2 text-xs shadow-lg shadow-emerald-950/30"
          role="status"
          aria-live="polite"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <GitBranch className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
            <span className="font-semibold text-emerald-100">
              Explorando melhor continuação
            </span>
            <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-200 ring-1 ring-emerald-400/35">
              Passo {pvStepIndex + 1}/{pvSteps.length}
            </span>
          </div>

          <button
            type="button"
            onClick={onExitPv}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-slate-900/90 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-100 transition hover:border-emerald-300/70 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-950 sm:py-1"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            Voltar à partida
            <kbd className="hidden rounded bg-slate-800 px-1 py-0.5 font-mono text-[10px] text-slate-300 sm:inline">
              Esc
            </kbd>
          </button>
        </div>
      )}

      {/* Faixa do jogador superior (alinhada ao tabuleiro + barra) */}
      <PlayerBar
        player={topPlayer}
        color={topColor}
        accuracy={topAccuracy}
        hasMoves={topHasMoves}
        isActiveTurn={activeTurnColor === topColor}
      />

      {/* Barra de avaliação vertical + Tabuleiro quadrado */}
      <div className="flex items-stretch gap-2.5">
        <EvalBar
          evalScore={currentEval}
          whiteWinPercent={currentWhiteWinPercent}
          orientation={orientation}
          isPvPreview={isExploringPv}
        />

        <div className="relative aspect-square min-w-0 flex-1">
          <div
            className={`h-full w-full overflow-hidden rounded-[8px] transition-shadow ${
              isExploringPv
                ? 'ring-2 ring-emerald-500/70 shadow-[0_0_24px_rgba(16,185,129,0.16)]'
                : 'ring-1 ring-white/[0.12]'
            }`}
          >
            <Chessboard options={boardOptions} />
          </div>

          {isExploringPv && activePvStep ? (
            <SquareBadgeOverlay
              square={activePvStep.to}
              kind="engine"
              orientation={orientation}
              label="Continuação da engine"
            />
          ) : (
            currentPly > 0 &&
            currentMove &&
            moveMeta && (
              <SquareBadgeOverlay
                square={currentMove.to}
                kind={currentMove.classification}
                orientation={orientation}
                label={moveMeta.label}
              />
            )
          )}
        </div>
      </div>

      {/* Faixa do jogador inferior */}
      <PlayerBar
        player={bottomPlayer}
        color={bottomColor}
        accuracy={bottomAccuracy}
        hasMoves={bottomHasMoves}
        isActiveTurn={activeTurnColor === bottomColor}
      />

      {/* Faixa compacta de feedback do lance e exploração interativa da PV */}
      <div
        className={`flex min-h-[44px] flex-col justify-center gap-2 rounded-xl border px-3.5 py-2 text-xs transition-colors ${
          isExploringPv
            ? 'border-emerald-500/40 bg-emerald-950/25'
            : 'border-slate-800/90 bg-slate-900/75'
        }`}
      >
        {currentMove && moveMeta ? (
          <>
            {isExploringPv && activePvStep ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-teal-500/20 py-0.5 pl-1 pr-2.5 text-[11px] font-semibold text-teal-200 ring-1 ring-teal-400/45">
                    <ClassificationBadgeIcon kind="engine" size="xs" />
                    Melhor linha
                  </span>
                  <span className="shrink-0 font-mono text-sm font-bold text-white">
                    {formatMoveSanLabel(
                      activePvStep.moveNumber,
                      activePvStep.color,
                      activePvStep.san,
                    )}
                  </span>
                  <span className="text-slate-400">
                    • {playedMatchesTopPv ? 'após' : 'em vez de'}{' '}
                    <span className="font-mono text-slate-300">
                      {formatMoveSanLabel(
                        currentMove.moveNumber,
                        currentMove.color,
                        currentMove.san,
                      )}
                    </span>
                  </span>
                </div>

                <span
                  className="rounded-md bg-slate-950 px-2 py-0.5 font-mono font-semibold text-emerald-200 ring-1 ring-emerald-500/45"
                  title="Avaliação esperada da melhor linha"
                >
                  {formatEngineScore(currentEval)}
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full py-0.5 pl-1 pr-2.5 text-[11px] font-semibold ${moveMeta.badgeClass}`}
                  >
                    <ClassificationBadgeIcon kind={currentMove.classification} size="xs" />
                    {moveMeta.label}
                  </span>
                  <span className="shrink-0 font-mono text-sm font-bold text-white">
                    {formatMoveSanLabel(
                      currentMove.moveNumber,
                      currentMove.color,
                      currentMove.san,
                    )}
                  </span>
                  {currentMove.classification === 'book' && currentMove.opening && (
                    <span
                      className="min-w-0 max-w-full truncate text-[#d6b28a]/90 sm:max-w-[290px]"
                      title={`${currentMove.opening.eco ? `${currentMove.opening.eco} • ` : ''}${currentMove.opening.name}`}
                    >
                      • {currentMove.opening.eco ? `${currentMove.opening.eco} ` : ''}
                      {currentMove.opening.name}
                    </span>
                  )}
                  {moveMeta.showBestMoveArrow && bestMoveLabel && (
                    <span className="text-slate-300">
                      • Melhor era{' '}
                      <strong className="font-mono text-emerald-300">{bestMoveLabel}</strong>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 font-mono text-xs">
                  {currentMove.winPercentLoss > 0 && (
                    <span className="text-slate-400">
                      −{currentMove.winPercentLoss.toFixed(1)}%
                    </span>
                  )}
                  <span className="rounded-md bg-slate-950 px-2 py-0.5 font-semibold text-slate-200 ring-1 ring-slate-800">
                    {formatEngineScore(currentEval)}
                  </span>
                </div>
              </div>
            )}

            {/* Linha interativa de continuação (botão "Ver melhor linha" + chips clicáveis) */}
            {canExplorePv && pvTokens.length > 0 && (
              <div className="flex flex-col gap-1.5 border-t border-slate-800/80 pt-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {!isExploringPv ? (
                    <button
                      type="button"
                      onClick={() => onStartPv()}
                      className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-950 ${
                        isCriticalMove
                          ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/50 hover:bg-emerald-500/30 hover:text-white'
                          : 'bg-slate-800/90 text-slate-200 ring-1 ring-slate-700 hover:bg-emerald-500/15 hover:text-emerald-200 hover:ring-emerald-500/40'
                      }`}
                    >
                      <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                      Ver melhor linha
                    </button>
                  ) : (
                    <span className="shrink-0 text-[11px] font-medium text-emerald-300/85">
                      Continuação:
                    </span>
                  )}

                  <div
                    className="flex min-w-0 flex-wrap items-center gap-1"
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
                          type="button"
                          onClick={() =>
                            isExploringPv
                              ? onSelectPvStep(token.index)
                              : onStartPv(token.index)
                          }
                          aria-pressed={isActiveChip}
                          className={`cursor-pointer rounded-md px-1.5 py-0.5 font-mono text-[11px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                            isActiveChip
                              ? 'bg-emerald-500/30 font-bold text-white ring-1 ring-emerald-400/80'
                              : isPastChip
                                ? 'bg-slate-800/75 text-slate-300 hover:bg-slate-800 hover:text-white'
                                : 'bg-slate-950/75 text-emerald-300/90 ring-1 ring-slate-800/90 hover:bg-emerald-500/15 hover:text-emerald-200 hover:ring-emerald-500/40'
                          }`}
                        >
                          {token.prefix && (
                            <span className="mr-0.5 text-slate-400">{token.prefix}</span>
                          )}
                          {token.san}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-slate-400">
              Posição inicial • use{' '}
              <kbd className="rounded border border-slate-700 bg-slate-800 px-1 text-[10px] text-slate-300">
                ←
              </kbd>{' '}
              <kbd className="rounded border border-slate-700 bg-slate-800 px-1 text-[10px] text-slate-300">
                →
              </kbd>{' '}
              ou clique no gráfico para navegar
            </span>
            <span className="rounded-md bg-slate-950 px-2 py-0.5 font-mono font-semibold text-slate-200 ring-1 ring-slate-800">
              {formatEngineScore(currentEval)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

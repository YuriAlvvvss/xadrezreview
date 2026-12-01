import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Chess, type Square } from 'chess.js';
import {
  Chessboard,
  defaultPieces,
  type Arrow,
  type ChessboardOptions,
  type PieceDropHandlerArgs,
  type PieceHandlerArgs,
  type SquareHandlerArgs,
} from 'react-chessboard';
import {
  ALPHA_NOTATION_STYLE,
  BOARD_THEMES,
  NUMERIC_NOTATION_STYLE,
  type BoardThemeId,
} from '../../config/boardThemes';
import { CLASSIFICATION_META } from '../../core/classifier';
import type { PvStep } from '../../core/pvLine';
import type {
  EngineScore,
  MoveAnalysis,
  PieceColor,
  PlayerInfo,
  PromotionPiece,
} from '../../types/chess';
import type { RetryAttempt, ReviewMode, SandboxStep } from '../../types/reviewMode';
import { EvalBar } from './EvalBar';
import { SquareBadgeOverlay, squareToGridCoords } from './SquareBadgeOverlay';

export interface UserBoardMove {
  from: string;
  to: string;
  promotion?: PromotionPiece;
}

interface BoardPanelProps {
  fen: string;
  orientation: 'white' | 'black';
  boardTheme: BoardThemeId;
  modeKind: ReviewMode['kind'];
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
  sandboxStep?: SandboxStep | null;
  retryPhase?: 'awaiting' | 'evaluating' | 'solved' | 'failed' | null;
  retryAttempt?: RetryAttempt | null;
  isLiveEvaluating?: boolean;
  /** Interatividade reutilizável nos modos main, pv, sandbox e retry (Etapa 5) */
  interactive?: boolean;
  allowedColor?: PieceColor;
  onUserMove?: (move: UserBoardMove) => void;
}

interface PendingPromotion {
  from: Square;
  to: Square;
  color: PieceColor;
}

const PROMOTION_LABELS_PT: Record<PromotionPiece, string> = {
  q: 'Promover para Dama',
  r: 'Promover para Torre',
  b: 'Promover para Bispo',
  n: 'Promover para Cavalo',
};

const PROMOTION_ORDER_TOP: readonly PromotionPiece[] = ['q', 'r', 'b', 'n'];
const PROMOTION_ORDER_BOTTOM: readonly PromotionPiece[] = ['n', 'b', 'r', 'q'];

function isValidSquare(value: string): value is Square {
  return /^[a-h][1-8]$/.test(value);
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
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
    <div className="flex h-9 shrink-0 items-center justify-between gap-2 rounded-lg bg-[#21201d] px-3 ring-1 ring-white/[0.06]">
      <div className="flex min-w-0 items-center gap-2">
        <span
          className={`h-3 w-3 shrink-0 rounded-[2px] border ${
            color === 'w'
              ? 'border-white/35 bg-[#f3f1ed]'
              : 'border-white/25 bg-[#161512]'
          }`}
          title={color === 'w' ? 'Brancas' : 'Pretas'}
        />
        <span className="truncate text-sm font-semibold text-[#f3f1ed]">{player.username}</span>
        {player.rating && (
          <span className="shrink-0 font-mono text-xs tabular-nums text-[#7d7870]">
            ({player.rating})
          </span>
        )}
        {isActiveTurn && (
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400"
            title="Último lance exibido"
          />
        )}
      </div>

      <span
        className="shrink-0 rounded bg-[#1a1916] px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-[#f3f1ed] ring-1 ring-white/[0.08]"
        title="Precisão na partida"
      >
        {hasMoves ? `${accuracy.toFixed(1)}%` : '—'}
      </span>
    </div>
  );
}

export function BoardPanel({
  fen,
  orientation,
  boardTheme,
  modeKind,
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
  sandboxStep = null,
  retryPhase = null,
  retryAttempt = null,
  isLiveEvaluating = false,
  interactive = false,
  allowedColor,
  onUserMove,
}: BoardPanelProps) {
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);

  const theme = BOARD_THEMES[boardTheme];
  const moveMeta = currentMove ? CLASSIFICATION_META[currentMove.classification] : null;
  const activePvStep =
    isExploringPv && pvStepIndex !== null ? pvSteps[pvStepIndex] ?? null : null;
  const nextPvStep =
    isExploringPv && pvStepIndex !== null ? pvSteps[pvStepIndex + 1] ?? null : null;
  const isSandbox = modeKind === 'sandbox';
  const isRetry = modeKind === 'retry';

  const chessAtFen = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return null;
    }
  }, [fen]);

  const sideToMove = chessAtFen ? (chessAtFen.turn() as PieceColor) : null;
  const canInteractNow =
    interactive &&
    Boolean(onUserMove) &&
    Boolean(chessAtFen) &&
    !chessAtFen?.isGameOver() &&
    (!allowedColor || allowedColor === sideToMove);

  // Limpa seleção e popover de promoção sempre que a posição, orientação ou permissão mudar
  useEffect(() => {
    setSelectedSquare(null);
    setPendingPromotion(null);
  }, [fen, orientation, canInteractNow]);

  // Esc em fase de captura fecha APENAS o popover de promoção sem sair do modo sandbox/retry
  useEffect(() => {
    if (!pendingPromotion) return;

    const handleCaptureKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        setPendingPromotion(null);
      }
    };

    window.addEventListener('keydown', handleCaptureKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleCaptureKeyDown, { capture: true });
  }, [pendingPromotion]);

  const legalMovesForSelected = useMemo(() => {
    if (!selectedSquare || !chessAtFen || !canInteractNow) return [];
    return chessAtFen.moves({ square: selectedSquare, verbose: true });
  }, [selectedSquare, chessAtFen, canInteractNow]);

  const tryCommitMove = useCallback(
    (fromRaw: string, toRaw: string): boolean => {
      if (!canInteractNow || !chessAtFen || !onUserMove) return false;
      if (!isValidSquare(fromRaw) || !isValidSquare(toRaw) || fromRaw === toRaw) {
        return false;
      }

      const matching = chessAtFen
        .moves({ square: fromRaw, verbose: true })
        .filter((move) => move.to === toRaw);

      if (matching.length === 0) {
        return false;
      }

      if (matching.some((move) => move.isPromotion())) {
        setSelectedSquare(null);
        setPendingPromotion({
          from: fromRaw,
          to: toRaw,
          color: chessAtFen.turn() as PieceColor,
        });
        // Retorna false no onPieceDrop enquanto aguarda a escolha no popover
        return false;
      }

      setSelectedSquare(null);
      setPendingPromotion(null);
      onUserMove({ from: fromRaw, to: toRaw });
      return true;
    },
    [canInteractNow, chessAtFen, onUserMove],
  );

  const handleSelectPromotion = useCallback(
    (piece: PromotionPiece) => {
      if (!pendingPromotion || !onUserMove) return;
      const { from, to } = pendingPromotion;
      setPendingPromotion(null);
      setSelectedSquare(null);
      onUserMove({ from, to, promotion: piece });
    },
    [pendingPromotion, onUserMove],
  );

  const canDragPiece = useCallback(
    ({ piece, square }: PieceHandlerArgs): boolean => {
      if (!canInteractNow || pendingPromotion !== null || !square || !sideToMove) {
        return false;
      }
      const pieceColor: PieceColor = piece.pieceType.startsWith('w') ? 'w' : 'b';
      return pieceColor === sideToMove;
    },
    [canInteractNow, pendingPromotion, sideToMove],
  );

  const handlePieceDrag = useCallback(
    ({ square }: PieceHandlerArgs) => {
      if (!canInteractNow || pendingPromotion !== null || !square || !isValidSquare(square)) {
        return;
      }
      setSelectedSquare(square);
    },
    [canInteractNow, pendingPromotion],
  );

  const handlePieceDragCancel = useCallback(() => {
    setSelectedSquare(null);
  }, []);

  const handlePieceDrop = useCallback(
    ({ sourceSquare, targetSquare }: PieceDropHandlerArgs): boolean => {
      if (!targetSquare || sourceSquare === targetSquare) {
        setSelectedSquare(null);
        return false;
      }
      const committed = tryCommitMove(sourceSquare, targetSquare);
      if (!committed) {
        setSelectedSquare(null);
      }
      return committed;
    },
    [tryCommitMove],
  );

  const handleSquareClick = useCallback(
    ({ square }: SquareHandlerArgs) => {
      if (!canInteractNow || pendingPromotion !== null || !chessAtFen || !sideToMove) {
        return;
      }
      if (!isValidSquare(square)) return;

      if (selectedSquare) {
        if (square === selectedSquare) {
          setSelectedSquare(null);
          return;
        }
        if (tryCommitMove(selectedSquare, square)) {
          return;
        }
      }

      const pieceOnSquare = chessAtFen.get(square);
      if (pieceOnSquare && pieceOnSquare.color === sideToMove) {
        const hasLegalMoves = chessAtFen.moves({ square, verbose: true }).length > 0;
        setSelectedSquare(hasLegalMoves ? square : null);
      } else {
        setSelectedSquare(null);
      }
    },
    [canInteractNow, pendingPromotion, chessAtFen, sideToMove, selectedSquare, tryCommitMove],
  );

  const baseSquareStyles = useMemo<Record<string, CSSProperties>>(() => {
    if (isRetry) {
      if (!retryAttempt || retryPhase === 'awaiting') return {};

      if ((retryPhase === 'solved' || retryPhase === 'failed') && retryAttempt.classification) {
        const meta = CLASSIFICATION_META[retryAttempt.classification];
        const themeOverride =
          theme.classificationHighlightOverrides?.[retryAttempt.classification];
        if (themeOverride) {
          return {
            [retryAttempt.from]: { backgroundColor: themeOverride.from },
            [retryAttempt.to]: { backgroundColor: themeOverride.to },
          };
        }
        const fromAlpha = meta.showBestMoveArrow ? 0.34 : 0.26;
        const toAlpha = meta.showBestMoveArrow ? 0.54 : 0.42;
        return {
          [retryAttempt.from]: { backgroundColor: hexToRgba(meta.color, fromAlpha) },
          [retryAttempt.to]: { backgroundColor: hexToRgba(meta.color, toAlpha) },
        };
      }

      return {
        [retryAttempt.from]: { backgroundColor: 'rgba(251, 191, 36, 0.28)' },
        [retryAttempt.to]: { backgroundColor: 'rgba(251, 191, 36, 0.48)' },
      };
    }

    if (isSandbox) {
      if (!sandboxStep) return {};

      if (sandboxStep.status === 'ready' && sandboxStep.classification) {
        const meta = CLASSIFICATION_META[sandboxStep.classification];
        const themeOverride =
          theme.classificationHighlightOverrides?.[sandboxStep.classification];
        if (themeOverride) {
          return {
            [sandboxStep.from]: { backgroundColor: themeOverride.from },
            [sandboxStep.to]: { backgroundColor: themeOverride.to },
          };
        }
        const fromAlpha = meta.showBestMoveArrow ? 0.34 : 0.26;
        const toAlpha = meta.showBestMoveArrow ? 0.54 : 0.42;
        return {
          [sandboxStep.from]: { backgroundColor: hexToRgba(meta.color, fromAlpha) },
          [sandboxStep.to]: { backgroundColor: hexToRgba(meta.color, toAlpha) },
        };
      }

      return {
        [sandboxStep.from]: { backgroundColor: 'rgba(129, 140, 248, 0.28)' },
        [sandboxStep.to]: { backgroundColor: 'rgba(129, 140, 248, 0.48)' },
      };
    }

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
  }, [
    isRetry,
    retryAttempt,
    retryPhase,
    isSandbox,
    sandboxStep,
    isExploringPv,
    activePvStep,
    currentPly,
    currentMove,
    moveMeta,
    theme,
  ]);

  const squareStyles = useMemo<Record<string, CSSProperties>>(() => {
    if (!selectedSquare || legalMovesForSelected.length === 0) {
      return baseSquareStyles;
    }

    const merged: Record<string, CSSProperties> = { ...baseSquareStyles };

    merged[selectedSquare] = {
      ...merged[selectedSquare],
      backgroundColor: 'rgba(250, 204, 21, 0.36)',
    };

    const seenTargets = new Set<string>();
    for (const move of legalMovesForSelected) {
      if (seenTargets.has(move.to)) continue;
      seenTargets.add(move.to);

      const isCaptureTarget = move.isCapture();
      merged[move.to] = {
        ...merged[move.to],
        backgroundImage: isCaptureTarget
          ? 'radial-gradient(circle, transparent 68%, rgba(22, 21, 18, 0.34) 70%, rgba(22, 21, 18, 0.34) 86%, transparent 88%)'
          : 'radial-gradient(circle, rgba(22, 21, 18, 0.30) 21%, transparent 24%)',
      };
    }

    return merged;
  }, [baseSquareStyles, selectedSquare, legalMovesForSelected]);

  const arrows = useMemo<Arrow[]>(() => {
    if (isRetry) {
      // Oculta completamente a seta da resposta durante o desafio "Tentar novamente"
      return [];
    }

    if (isSandbox) {
      if (!sandboxStep || sandboxStep.status !== 'ready') return [];

      const stepMeta = sandboxStep.classification
        ? CLASSIFICATION_META[sandboxStep.classification]
        : null;

      // Em lance fraco testado no modo livre, mostra a seta da alternativa melhor
      if (
        stepMeta?.showBestMoveArrow &&
        sandboxStep.bestMoveBeforeFrom &&
        sandboxStep.bestMoveBeforeTo
      ) {
        return [
          {
            startSquare: sandboxStep.bestMoveBeforeFrom,
            endSquare: sandboxStep.bestMoveBeforeTo,
            color: theme.bestMoveArrowColor,
          },
        ];
      }

      // Caso contrário, mostra seta discreta da melhor resposta do adversário
      if (sandboxStep.bestReplyFrom && sandboxStep.bestReplyTo) {
        return [
          {
            startSquare: sandboxStep.bestReplyFrom,
            endSquare: sandboxStep.bestReplyTo,
            color: 'rgba(129, 140, 248, 0.72)',
          },
        ];
      }

      return [];
    }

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
  }, [isRetry, isSandbox, sandboxStep, isExploringPv, nextPvStep, currentPly, currentMove, moveMeta, theme]);

  const boardOptions = useMemo<ChessboardOptions>(
    () => ({
      id: 'xadrezreview-board',
      position: fen,
      boardOrientation: orientation,
      allowDragging: canInteractNow && pendingPromotion === null,
      dragActivationDistance: 6,
      allowDrawingArrows: false,
      showAnimations: true,
      animationDurationInMs: 180,
      showNotation: true,
      squareStyles,
      arrows,
      canDragPiece,
      onPieceDrag: handlePieceDrag,
      onPieceDragCancel: handlePieceDragCancel,
      onPieceDrop: handlePieceDrop,
      onSquareClick: handleSquareClick,
      lightSquareStyle: { backgroundColor: theme.lightSquare },
      darkSquareStyle: { backgroundColor: theme.darkSquare },
      lightSquareNotationStyle: { color: theme.lightSquareNotation },
      darkSquareNotationStyle: { color: theme.darkSquareNotation },
      alphaNotationStyle: ALPHA_NOTATION_STYLE,
      numericNotationStyle: NUMERIC_NOTATION_STYLE,
      boardStyle: {
        borderRadius: '6px',
        overflow: 'hidden',
        boxShadow: '0 10px 28px rgba(0, 0, 0, 0.45)',
      },
    }),
    [
      fen,
      orientation,
      canInteractNow,
      pendingPromotion,
      squareStyles,
      arrows,
      canDragPiece,
      handlePieceDrag,
      handlePieceDragCancel,
      handlePieceDrop,
      handleSquareClick,
      theme,
    ],
  );

  const topColor: 'w' | 'b' = orientation === 'white' ? 'b' : 'w';
  const bottomColor: 'w' | 'b' = orientation === 'white' ? 'w' : 'b';

  const topPlayer = topColor === 'w' ? whitePlayer : blackPlayer;
  const bottomPlayer = bottomColor === 'w' ? whitePlayer : blackPlayer;
  const topAccuracy = topColor === 'w' ? whiteAccuracy : blackAccuracy;
  const bottomAccuracy = bottomColor === 'w' ? whiteAccuracy : blackAccuracy;
  const topHasMoves = topColor === 'w' ? whiteHasMoves : blackHasMoves;
  const bottomHasMoves = bottomColor === 'w' ? whiteHasMoves : blackHasMoves;

  const activeTurnColor = isRetry
    ? (allowedColor ?? currentMove?.color)
    : isSandbox
      ? (sandboxStep?.color ?? currentMove?.color)
      : activePvStep
        ? activePvStep.color
        : currentMove?.color;

  const boardRingClass =
    modeKind === 'pv'
      ? 'ring-2 ring-emerald-500/75 shadow-[0_0_24px_rgba(16,185,129,0.18)]'
      : modeKind === 'sandbox'
        ? 'ring-2 ring-indigo-400/80 shadow-[0_0_24px_rgba(129,140,248,0.20)]'
        : modeKind === 'retry'
          ? 'ring-2 ring-amber-400/80 shadow-[0_0_24px_rgba(251,191,36,0.18)]'
          : 'ring-1 ring-white/[0.1]';

  const promotionCoords = pendingPromotion
    ? squareToGridCoords(pendingPromotion.to, orientation)
    : null;
  const promotionAtBottom = promotionCoords ? promotionCoords.row >= 4 : false;
  const promotionPieces = promotionAtBottom ? PROMOTION_ORDER_BOTTOM : PROMOTION_ORDER_TOP;

  return (
    <div className="flex w-full flex-col gap-2 lg:w-[calc(var(--board-size)+38px)] lg:shrink-0">
      {/* Faixa do jogador superior */}
      <PlayerBar
        player={topPlayer}
        color={topColor}
        accuracy={topAccuracy}
        hasMoves={topHasMoves}
        isActiveTurn={activeTurnColor === topColor}
      />

      {/* Barra de avaliação colada ao Tabuleiro quadrado */}
      <div className="flex items-stretch gap-1.5">
        <EvalBar
          evalScore={currentEval}
          whiteWinPercent={currentWhiteWinPercent}
          orientation={orientation}
          mode={modeKind}
          isPvPreview={isExploringPv}
          isEvaluating={isLiveEvaluating}
        />

        <div className="relative aspect-square min-w-0 flex-1 lg:h-[var(--board-size)] lg:w-[var(--board-size)] lg:flex-none lg:shrink-0">
          <div className={`h-full w-full overflow-hidden rounded-[6px] transition-shadow ${boardRingClass}`}>
            <Chessboard options={boardOptions} />
          </div>

          {/* Selo da casa de destino (oculto durante avaliação ao vivo, retry awaiting/evaluating ou posição base) */}
          {isRetry ? (
            retryAttempt &&
            (retryPhase === 'solved' || retryPhase === 'failed') &&
            retryAttempt.classification && (
              <SquareBadgeOverlay
                square={retryAttempt.to}
                kind={retryAttempt.classification}
                orientation={orientation}
                label={CLASSIFICATION_META[retryAttempt.classification].label}
              />
            )
          ) : isSandbox ? (
            sandboxStep &&
            sandboxStep.status === 'ready' &&
            sandboxStep.classification && (
              <SquareBadgeOverlay
                square={sandboxStep.to}
                kind={sandboxStep.classification}
                orientation={orientation}
                label={CLASSIFICATION_META[sandboxStep.classification].label}
              />
            )
          ) : isExploringPv && activePvStep ? (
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

          {/* Seletor inline de promoção (z-40, zero deslocamento de layout) */}
          {pendingPromotion && promotionCoords && (
            <div
              className="absolute inset-0 z-40 rounded-[6px] bg-black/35"
              onClick={() => setPendingPromotion(null)}
              role="presentation"
            >
              <div
                role="dialog"
                aria-label="Escolher peça de promoção"
                onClick={(event) => event.stopPropagation()}
                className="absolute flex flex-col overflow-hidden rounded-lg border border-white/20 bg-[#21201d] shadow-2xl shadow-black/75"
                style={{
                  left: `${promotionCoords.col * 12.5}%`,
                  width: '12.5%',
                  top: promotionAtBottom ? undefined : '0%',
                  bottom: promotionAtBottom ? '0%' : undefined,
                }}
              >
                {promotionPieces.map((piece) => {
                  const pieceKey = `${pendingPromotion.color}${piece.toUpperCase()}`;
                  const renderPiece = defaultPieces[pieceKey];
                  return (
                    <button
                      key={piece}
                      type="button"
                      onClick={() => handleSelectPromotion(piece)}
                      title={PROMOTION_LABELS_PT[piece]}
                      aria-label={PROMOTION_LABELS_PT[piece]}
                      className={`flex aspect-square w-full cursor-pointer items-center justify-center p-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset ${
                        isRetry
                          ? 'hover:bg-amber-500/25 focus-visible:bg-amber-500/30 focus-visible:ring-amber-400'
                          : 'hover:bg-indigo-500/25 focus-visible:bg-indigo-500/30 focus-visible:ring-indigo-400'
                      }`}
                    >
                      {renderPiece ? (
                        renderPiece({ svgStyle: { width: '100%', height: '100%' } })
                      ) : (
                        <span className="font-mono text-sm font-bold text-[#f3f1ed]">
                          {piece.toUpperCase()}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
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
    </div>
  );
}

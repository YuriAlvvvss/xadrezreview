import { useMemo, type CSSProperties } from 'react';
import { Chessboard, type Arrow, type ChessboardOptions } from 'react-chessboard';
import {
  ALPHA_NOTATION_STYLE,
  BOARD_THEMES,
  NUMERIC_NOTATION_STYLE,
  type BoardThemeId,
} from '../../config/boardThemes';
import { CLASSIFICATION_META } from '../../core/classifier';
import type { PvStep } from '../../core/pvLine';
import type { EngineScore, MoveAnalysis, PlayerInfo } from '../../types/chess';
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
        borderRadius: '6px',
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

  return (
    <div className="flex w-full flex-col gap-2 lg:w-[calc(var(--board-size)+34px)] lg:shrink-0">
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
          isPvPreview={isExploringPv}
        />

        <div className="relative aspect-square min-w-0 flex-1 lg:h-[var(--board-size)] lg:w-[var(--board-size)] lg:flex-none lg:shrink-0">
          <div
            className={`h-full w-full overflow-hidden rounded-[6px] transition-shadow ${
              isExploringPv
                ? 'ring-2 ring-emerald-500/75 shadow-[0_0_24px_rgba(16,185,129,0.18)]'
                : 'ring-1 ring-white/[0.1]'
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
    </div>
  );
}

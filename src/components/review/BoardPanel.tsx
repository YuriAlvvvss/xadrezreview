import { useMemo, type CSSProperties } from 'react';
import { Chessboard, type Arrow, type ChessboardOptions } from 'react-chessboard';
import { CLASSIFICATION_META } from '../../core/classifier';
import { formatEngineScore } from '../../core/evaluation';
import { formatPvLineText } from '../../core/pvLine';
import type { EngineScore, MoveAnalysis, PlayerInfo } from '../../types/chess';
import { ClassificationBadgeIcon } from './ClassificationBadgeIcon';
import { EvalBar } from './EvalBar';
import { SquareBadgeOverlay } from './SquareBadgeOverlay';

interface BoardPanelProps {
  fen: string;
  orientation: 'white' | 'black';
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
            title="Último lance jogado"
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
}: BoardPanelProps) {
  const moveMeta = currentMove ? CLASSIFICATION_META[currentMove.classification] : null;

  const squareStyles = useMemo<Record<string, CSSProperties>>(() => {
    if (currentPly === 0 || !currentMove || !moveMeta) {
      return {};
    }

    const fromAlpha = moveMeta.showBestMoveArrow ? 0.34 : 0.24;
    const toAlpha = moveMeta.showBestMoveArrow ? 0.52 : 0.38;

    return {
      [currentMove.from]: {
        backgroundColor: hexToRgba(moveMeta.color, fromAlpha),
      },
      [currentMove.to]: {
        backgroundColor: hexToRgba(moveMeta.color, toAlpha),
      },
    };
  }, [currentPly, currentMove, moveMeta]);

  const arrows = useMemo<Arrow[]>(() => {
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
        color: 'rgba(34, 197, 94, 0.88)',
      },
    ];
  }, [currentPly, currentMove, moveMeta]);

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
      lightSquareStyle: { backgroundColor: '#d9e2ec' },
      darkSquareStyle: { backgroundColor: '#5c768d' },
      boardStyle: {
        borderRadius: '10px',
        overflow: 'hidden',
        boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
      },
    }),
    [fen, orientation, squareStyles, arrows],
  );

  const topColor: 'w' | 'b' = orientation === 'white' ? 'b' : 'w';
  const bottomColor: 'w' | 'b' = orientation === 'white' ? 'w' : 'b';

  const topPlayer = topColor === 'w' ? whitePlayer : blackPlayer;
  const bottomPlayer = bottomColor === 'w' ? whitePlayer : blackPlayer;
  const topAccuracy = topColor === 'w' ? whiteAccuracy : blackAccuracy;
  const bottomAccuracy = bottomColor === 'w' ? whiteAccuracy : blackAccuracy;
  const topHasMoves = topColor === 'w' ? whiteHasMoves : blackHasMoves;
  const bottomHasMoves = bottomColor === 'w' ? whiteHasMoves : blackHasMoves;

  const bestMoveLabel = currentMove?.bestMoveSan ?? currentMove?.bestMoveUci;
  const pvPreviewText = useMemo(() => {
    if (!currentMove || currentMove.pvSan.length === 0) return '';
    return formatPvLineText(currentMove.fenBefore, currentMove.pvSan);
  }, [currentMove]);

  return (
    <div className="flex flex-col gap-2.5">
      {/* Faixa do jogador superior (alinhada ao tabuleiro + barra) */}
      <PlayerBar
        player={topPlayer}
        color={topColor}
        accuracy={topAccuracy}
        hasMoves={topHasMoves}
        isActiveTurn={currentMove?.color === topColor}
      />

      {/* Barra de avaliação vertical + Tabuleiro quadrado */}
      <div className="flex items-stretch gap-2.5">
        <EvalBar
          evalScore={currentEval}
          whiteWinPercent={currentWhiteWinPercent}
          orientation={orientation}
        />

        <div className="relative aspect-square min-w-0 flex-1">
          <div className="h-full w-full overflow-hidden rounded-[10px] ring-1 ring-slate-700/80">
            <Chessboard options={boardOptions} />
          </div>

          {currentPly > 0 && currentMove && moveMeta && (
            <SquareBadgeOverlay
              square={currentMove.to}
              kind={currentMove.classification}
              orientation={orientation}
              label={moveMeta.label}
            />
          )}
        </div>
      </div>

      {/* Faixa do jogador inferior */}
      <PlayerBar
        player={bottomPlayer}
        color={bottomColor}
        accuracy={bottomAccuracy}
        hasMoves={bottomHasMoves}
        isActiveTurn={currentMove?.color === bottomColor}
      />

      {/* Faixa compacta de feedback do lance atual */}
      <div className="flex min-h-[44px] flex-col justify-center gap-2 rounded-xl border border-slate-800/90 bg-slate-900/75 px-3.5 py-2 text-xs">
        {currentMove && moveMeta ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full py-0.5 pl-1 pr-2.5 text-[11px] font-semibold ${moveMeta.badgeClass}`}
                >
                  <ClassificationBadgeIcon kind={currentMove.classification} size="xs" />
                  {moveMeta.label}
                </span>
                <span className="shrink-0 font-mono text-sm font-bold text-white">
                  {currentMove.color === 'w'
                    ? `${currentMove.moveNumber}. ${currentMove.san}`
                    : `${currentMove.moveNumber}... ${currentMove.san}`}
                </span>
                {currentMove.classification === 'book' && currentMove.opening && (
                  <span
                    className="max-w-[230px] truncate text-[#d6b28a]/90 sm:max-w-[290px]"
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

            {pvPreviewText && (
              <div className="flex items-baseline gap-2 border-t border-slate-800/80 pt-1.5 text-[11px]">
                <span className="shrink-0 font-medium text-slate-400">Melhor linha:</span>
                <span className="min-w-0 break-words font-mono text-emerald-300/90">
                  {pvPreviewText}
                </span>
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-slate-400">
              Posição inicial • use <kbd className="rounded border border-slate-700 bg-slate-800 px-1 text-[10px] text-slate-300">←</kbd>{' '}
              <kbd className="rounded border border-slate-700 bg-slate-800 px-1 text-[10px] text-slate-300">→</kbd> ou clique no gráfico para navegar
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

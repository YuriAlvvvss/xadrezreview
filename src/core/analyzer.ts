import { Chess } from 'chess.js';
import {
  AnalysisCancelledError,
  StockfishClient,
  type PositionEvaluation,
} from '../engine/stockfishClient';
import type {
  AnalysisProgress,
  GameAnalysis,
  GameSummary,
  MoveAnalysis,
} from '../types/chess';
import { computeMoveAccuracy, computePlayerAccuracy } from './accuracy';
import { classifyMove, countClassifications } from './classifier';
import { computeWinPercentLoss, scoreToWhiteWinPercent } from './evaluation';
import { parsePgn, uciToSan } from './pgnParser';

export const DEFAULT_ANALYSIS_DEPTH = 13;

export interface PositionEvaluator {
  prepareNewGame: (signal?: AbortSignal) => Promise<void>;
  evaluatePosition: (
    fen: string,
    depth: number,
    signal?: AbortSignal,
  ) => Promise<PositionEvaluation>;
  getEngineName: () => string | null;
}

export interface AnalyzeGameOptions {
  depth?: number;
  evaluator?: PositionEvaluator;
  signal?: AbortSignal;
  onProgress?: (progress: AnalysisProgress) => void;
}

function evaluateTerminalPosition(
  fen: string,
  isFinalDrawByGameHistory: boolean,
): PositionEvaluation | null {
  const chess = new Chess(fen);

  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'b' : 'w';
    return {
      score: { type: 'checkmate', winner },
      bestMoveUci: '',
      pvUci: [],
      depth: 0,
    };
  }

  if (chess.isDraw() || isFinalDrawByGameHistory) {
    return {
      score: { type: 'draw' },
      bestMoveUci: '',
      pvUci: [],
      depth: 0,
    };
  }

  return null;
}

function sanitizeBestMoveUci(raw: string): string {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned || cleaned === '(none)' || cleaned === 'none' || cleaned === '0000') {
    return '';
  }
  return /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(cleaned) ? cleaned : '';
}

/**
 * Orquestra parse do PGN, avaliação posição a posição no Stockfish (pulando posições
 * terminais já encerradas), conversão para Win%, classificação dos 6 níveis e Precisão (%).
 */
export async function analyzeGame(
  game: GameSummary,
  options: AnalyzeGameOptions = {},
): Promise<GameAnalysis> {
  const depth = options.depth ?? DEFAULT_ANALYSIS_DEPTH;
  const signal = options.signal;
  const onProgress = options.onProgress;

  if (signal?.aborted) {
    throw new AnalysisCancelledError();
  }

  const parsed = parsePgn(game.pgn);
  const totalPlies = parsed.totalPlies;

  onProgress?.({
    phase: 'loading-engine',
    currentPly: 0,
    totalPlies,
  });

  const ownsEvaluator = !options.evaluator;
  const evaluator: PositionEvaluator = options.evaluator ?? new StockfishClient();

  try {
    await evaluator.prepareNewGame(signal);

    // N + 1 posições únicas: índice 0 = initialFen, índice k = após o ply k
    const fens: string[] = [parsed.initialFen, ...parsed.moves.map((m) => m.fenAfter)];
    const positionEvals: PositionEvaluation[] = [];

    onProgress?.({
      phase: 'analyzing',
      currentPly: 0,
      totalPlies,
    });

    for (let i = 0; i < fens.length; i++) {
      if (signal?.aborted) {
        throw new AnalysisCancelledError();
      }

      const isFinalPosition = i === fens.length - 1;
      const terminalEval = evaluateTerminalPosition(
        fens[i],
        isFinalPosition && parsed.isDraw,
      );

      if (terminalEval) {
        positionEvals.push(terminalEval);
      } else {
        const evalResult = await evaluator.evaluatePosition(fens[i], depth, signal);
        positionEvals.push(evalResult);
      }

      onProgress?.({
        phase: 'analyzing',
        currentPly: Math.min(i, totalPlies),
        totalPlies,
      });
    }

    onProgress?.({
      phase: 'finalizing',
      currentPly: totalPlies,
      totalPlies,
    });

    const initialEval = positionEvals[0].score;
    const initialWhiteWinPercent = scoreToWhiteWinPercent(initialEval);
    const allWhiteWinPercents: number[] = [initialWhiteWinPercent];

    const moves: MoveAnalysis[] = parsed.moves.map((move, index) => {
      const beforeEvalPos = positionEvals[index];
      const afterEvalPos = positionEvals[index + 1];

      const evalBefore = beforeEvalPos.score;
      const evalAfter = afterEvalPos.score;

      const whiteWinPercentBefore = scoreToWhiteWinPercent(evalBefore);
      const whiteWinPercentAfter = scoreToWhiteWinPercent(evalAfter);
      allWhiteWinPercents.push(whiteWinPercentAfter);

      const rawLoss = computeWinPercentLoss(
        whiteWinPercentBefore,
        whiteWinPercentAfter,
        move.color,
      );

      const bestMoveUci = sanitizeBestMoveUci(beforeEvalPos.bestMoveUci);
      const bestMoveFrom = bestMoveUci.length >= 4 ? bestMoveUci.slice(0, 2) : '';
      const bestMoveTo = bestMoveUci.length >= 4 ? bestMoveUci.slice(2, 4) : '';
      const bestMoveSan = bestMoveUci ? uciToSan(move.fenBefore, bestMoveUci) : undefined;

      const { classification, effectiveWinPercentLoss } = classifyMove({
        playedUci: move.uci,
        bestMoveUci,
        evalBefore,
        evalAfter,
        moverColor: move.color,
        winPercentLoss: rawLoss,
      });

      const moveAccuracy = computeMoveAccuracy(effectiveWinPercentLoss);

      return {
        ply: move.ply,
        moveNumber: move.moveNumber,
        color: move.color,
        san: move.san,
        uci: move.uci,
        from: move.from,
        to: move.to,
        promotion: move.promotion,
        fenBefore: move.fenBefore,
        fenAfter: move.fenAfter,
        evalBefore,
        evalAfter,
        whiteWinPercentBefore,
        whiteWinPercentAfter,
        winPercentLoss: Math.round(effectiveWinPercentLoss * 100) / 100,
        moveAccuracy: Math.round(moveAccuracy * 10) / 10,
        classification,
        bestMoveUci,
        bestMoveSan,
        bestMoveFrom,
        bestMoveTo,
        pvUci: beforeEvalPos.pvUci,
        depth: beforeEvalPos.depth || depth,
      };
    });

    const whiteAccuracy = computePlayerAccuracy(moves, 'w', allWhiteWinPercents);
    const blackAccuracy = computePlayerAccuracy(moves, 'b', allWhiteWinPercents);

    return {
      game,
      initialFen: parsed.initialFen,
      initialEval,
      initialWhiteWinPercent,
      moves,
      white: {
        accuracy: whiteAccuracy,
        counts: countClassifications(moves, 'w'),
      },
      black: {
        accuracy: blackAccuracy,
        counts: countClassifications(moves, 'b'),
      },
      depth,
      analyzedAt: new Date().toISOString(),
      engineName: evaluator.getEngineName() ?? 'Stockfish 19 Lite WASM',
    };
  } finally {
    if (ownsEvaluator && evaluator instanceof StockfishClient) {
      evaluator.dispose();
    }
  }
}

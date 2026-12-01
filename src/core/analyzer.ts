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
  OpeningInfo,
} from '../types/chess';
import { computeMoveAccuracy, computePlayerAccuracy } from './accuracy';
import {
  BRILLIANT_MULTIPV_DEPTH_CAP,
  evaluateBrilliantCandidateWithMultiPv,
  selectBrilliantCandidates,
} from './brilliant';
import { classifyMove, countClassifications } from './classifier';
import { generateCoachExplanation } from './coach';
import { computeWinPercentLoss, scoreToWhiteWinPercent } from './evaluation';
import { loadOpeningBook, toPositionKey, type OpeningBook } from './openingBook';
import { translateOpeningName } from './openingTranslator';
import { parsePgn, uciToSan } from './pgnParser';
import { normalizePvLine } from './pvLine';

export const DEFAULT_ANALYSIS_DEPTH = 13;

export interface PositionEvaluator {
  prepareNewGame: (signal?: AbortSignal) => Promise<void>;
  evaluatePosition: (
    fen: string,
    depth: number,
    signal?: AbortSignal,
  ) => Promise<PositionEvaluation>;
  evaluatePositionMultiPv?: (
    fen: string,
    depth: number,
    multiPv: number,
    signal?: AbortSignal,
  ) => Promise<PositionEvaluation[]>;
  getEngineName: () => string | null;
}

export interface AnalyzeGameOptions {
  depth?: number;
  evaluator?: PositionEvaluator;
  openingBook?: OpeningBook;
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
 * Orquestra parse do PGN, carregamento da base ECO, avaliação posição a posição no Stockfish
 * (pulando posições terminais já encerradas), conversão para Win%, classificação dos 7 níveis
 * (incluindo Livro), normalização da PV em SAN e cálculo da Precisão (%).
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
    // Carrega base ECO em paralelo com a inicialização da engine (sem atrasar a análise)
    const openingBookPromise = options.openingBook
      ? Promise.resolve(options.openingBook)
      : loadOpeningBook();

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

    const openingBook = await openingBookPromise;

    const initialEval = positionEvals[0].score;
    const initialWhiteWinPercent = scoreToWhiteWinPercent(initialEval);
    const allWhiteWinPercents: number[] = [initialWhiteWinPercent];

    // Prefixo contíguo de livro a partir do ply 1 (desabilitado para FEN inicial customizada)
    let inBook = !parsed.isCustomInitialFen && openingBook.size > 0;
    let lastOpening: OpeningInfo | undefined;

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
      const rawPvUci =
        beforeEvalPos.pvUci.length > 0
          ? beforeEvalPos.pvUci
          : bestMoveUci
            ? [bestMoveUci]
            : [];
      const normalizedPv = normalizePvLine(move.fenBefore, rawPvUci);
      const bestMoveFrom = bestMoveUci.length >= 4 ? bestMoveUci.slice(0, 2) : '';
      const bestMoveTo = bestMoveUci.length >= 4 ? bestMoveUci.slice(2, 4) : '';
      const bestMoveSan =
        (bestMoveUci && normalizedPv.pvUci[0] === bestMoveUci
          ? normalizedPv.pvSan[0]
          : undefined) ?? (bestMoveUci ? uciToSan(move.fenBefore, bestMoveUci) : undefined);

      const positionKey = inBook ? toPositionKey(move.fenAfter) : '';
      const matchedOpening = inBook ? openingBook.lookupOpening(positionKey) : undefined;
      const isBookCandidate = inBook && openingBook.isBookPosition(positionKey);

      if (!isBookCandidate) {
        inBook = false;
      }

      const { classification, effectiveWinPercentLoss } = classifyMove({
        playedUci: move.uci,
        bestMoveUci,
        evalBefore,
        evalAfter,
        moverColor: move.color,
        winPercentLoss: rawLoss,
        isBookCandidate,
      });

      const isBook = classification === 'book';
      if (!isBook) {
        inBook = false;
      } else if (matchedOpening) {
        lastOpening = matchedOpening;
      }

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
        pvUci: normalizedPv.pvUci,
        pvSan: normalizedPv.pvSan,
        depth: beforeEvalPos.depth || depth,
        isBook,
        opening: lastOpening,
      };
    });

    // Fase seletiva de Brilhantes (!!): aplica MultiPV = 2 apenas aos poucos candidatos filtrados
    if (evaluator.evaluatePositionMultiPv) {
      const brilliantCandidates = selectBrilliantCandidates(moves);

      if (brilliantCandidates.length > 0) {
        onProgress?.({
          phase: 'finalizing',
          currentPly: totalPlies,
          totalPlies,
          detail: 'Verificando lances brilhantes...',
        });

        const multiPvDepth = Math.min(depth, BRILLIANT_MULTIPV_DEPTH_CAP);

        for (const candidate of brilliantCandidates) {
          if (signal?.aborted) {
            throw new AnalysisCancelledError();
          }

          const targetMove = moves[candidate.moveIndex];
          const multiPvLines = await evaluator.evaluatePositionMultiPv(
            targetMove.fenBefore,
            multiPvDepth,
            2,
            signal,
          );

          const verification = evaluateBrilliantCandidateWithMultiPv(targetMove, multiPvLines);

          if (verification.secondBestEval) {
            targetMove.secondBestEval = verification.secondBestEval;
          }

          if (verification.isBrilliant) {
            targetMove.classification = 'brilliant';
            targetMove.isBrilliant = true;
            targetMove.winPercentLoss = 0;
            targetMove.moveAccuracy = 100;
          }
        }
      }
    }

    // Gera explicações determinísticas em PT-BR (estilo Treinador) após a classificação final
    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      const prevMove = i > 0 ? moves[i - 1] : undefined;
      move.coachExplanation = generateCoachExplanation({
        fenBefore: move.fenBefore,
        fenAfter: move.fenAfter,
        san: move.san,
        uci: move.uci,
        from: move.from,
        to: move.to,
        promotion: move.promotion,
        color: move.color,
        evalBefore: move.evalBefore,
        evalAfter: move.evalAfter,
        whiteWinPercentBefore: move.whiteWinPercentBefore,
        whiteWinPercentAfter: move.whiteWinPercentAfter,
        winPercentLoss: move.winPercentLoss,
        classification: move.classification,
        isBrilliant: move.isBrilliant,
        secondBestEval: move.secondBestEval,
        bestMoveUci: move.bestMoveUci,
        bestMoveSan: move.bestMoveSan,
        pvUci: move.pvUci,
        pvSan: move.pvSan,
        opening: move.opening,
        previousMoveTo: prevMove?.to,
        previousMoveWasCapture: prevMove?.san.includes('x'),
        context: 'game',
      });
    }

    const fallbackOpening: OpeningInfo | undefined = game.openingName
      ? {
          eco: game.eco ?? '',
          name: translateOpeningName(game.openingName),
        }
      : undefined;

    const gameOpening = lastOpening ?? fallbackOpening;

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
      opening: gameOpening,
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

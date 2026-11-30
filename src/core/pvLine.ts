import { Chess } from 'chess.js';
import type { EngineScore, PieceColor, PromotionPiece } from '../types/chess';
import { scoreToWhiteWinPercent } from './evaluation';

export const MAX_PV_PLIES = 8;

const UCI_MOVE_REGEX = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const VALID_PROMOTIONS = new Set<string>(['q', 'r', 'b', 'n']);

export interface PvStep {
  index: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: PromotionPiece;
  fenBefore: string;
  fenAfter: string;
  isCheckmate: boolean;
  isDraw: boolean;
  checkmateWinner?: PieceColor;
}

export interface PvDisplayToken {
  index: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  prefix: string;
}

export interface NormalizedPvLine {
  pvUci: string[];
  pvSan: string[];
}

export interface ProjectedPvEvaluation {
  evalScore: EngineScore;
  whiteWinPercent: number;
}

function toPromotionPiece(value?: string): PromotionPiece | undefined {
  if (!value) return undefined;
  const lower = value.toLowerCase();
  return VALID_PROMOTIONS.has(lower) ? (lower as PromotionPiece) : undefined;
}

function parseFenTurnAndMoveNumber(fen: string): {
  turn: PieceColor;
  moveNumber: number;
} {
  const parts = fen.trim().split(/\s+/);
  const turn: PieceColor = parts[1] === 'b' ? 'b' : 'w';
  const parsedMoveNumber = Number.parseInt(parts[5] ?? '', 10);
  const moveNumber =
    Number.isFinite(parsedMoveNumber) && parsedMoveNumber > 0 ? parsedMoveNumber : 1;

  return { turn, moveNumber };
}

/**
 * Reconstrói sob demanda a sequência legal de passos (`PvStep[]`) a partir de `fenBefore`
 * e `pvUci` usando `chess.js`. Interrompe de forma graciosa se qualquer lance falhar,
 * sem lançar exceção, preservando todos os lances válidos anteriores.
 */
export function buildPvSteps(
  fenBefore: string,
  pvUci: readonly string[],
  maxPlies = MAX_PV_PLIES,
): PvStep[] {
  if (!fenBefore || !Array.isArray(pvUci) || pvUci.length === 0 || maxPlies <= 0) {
    return [];
  }

  let chess: Chess;
  try {
    chess = new Chess(fenBefore);
  } catch {
    return [];
  }

  const steps: PvStep[] = [];
  const limit = Math.min(pvUci.length, maxPlies);

  for (let i = 0; i < limit; i++) {
    const raw = typeof pvUci[i] === 'string' ? pvUci[i].trim().toLowerCase() : '';
    if (!UCI_MOVE_REGEX.test(raw)) {
      break;
    }

    const from = raw.slice(0, 2);
    const to = raw.slice(2, 4);
    const promotion = raw.length >= 5 ? toPromotionPiece(raw[4]) : undefined;
    const stepFenBefore = chess.fen();
    const { moveNumber } = parseFenTurnAndMoveNumber(stepFenBefore);

    let executed;
    try {
      executed = chess.move({ from, to, promotion });
    } catch {
      break;
    }

    if (!executed) {
      break;
    }

    const executedPromotion = toPromotionPiece(executed.promotion);
    const isCheckmate = chess.isCheckmate();
    const isDraw = !isCheckmate && chess.isDraw();
    const checkmateWinner: PieceColor | undefined = isCheckmate
      ? chess.turn() === 'w'
        ? 'b'
        : 'w'
      : undefined;

    steps.push({
      index: steps.length,
      moveNumber,
      color: executed.color as PieceColor,
      san: executed.san,
      uci: `${executed.from}${executed.to}${executedPromotion ?? ''}`,
      from: executed.from,
      to: executed.to,
      promotion: executedPromotion,
      fenBefore: stepFenBefore,
      fenAfter: chess.fen(),
      isCheckmate,
      isDraw,
      checkmateWinner,
    });

    if (isCheckmate || isDraw) {
      break;
    }
  }

  return steps;
}

/**
 * Valida `pvUci` a partir de `fenBefore` e devolve `pvUci` e `pvSan` com paridade exata
 * (incluindo roque, capturas, xeques, mates e promoções).
 */
export function normalizePvLine(
  fenBefore: string,
  pvUci: readonly string[],
  maxPlies = MAX_PV_PLIES,
): NormalizedPvLine {
  const steps = buildPvSteps(fenBefore, pvUci, maxPlies);
  return {
    pvUci: steps.map((step) => step.uci),
    pvSan: steps.map((step) => step.san),
  };
}

/**
 * Formata uma lista `pvSan` em tokens com numeração algébrica correta a partir de `fenBefore`
 * (ex.: `15. Bxf7+`, `Kxf7`, `16. Nxe5+` ou `15... Nxd4`, `16. Bxd4`, `exd4`).
 */
export function formatPvLineTokens(
  fenBefore: string,
  pvSan: readonly string[],
): PvDisplayToken[] {
  if (!Array.isArray(pvSan) || pvSan.length === 0) {
    return [];
  }

  const start = parseFenTurnAndMoveNumber(fenBefore);
  let turn: PieceColor = start.turn;
  let moveNumber = start.moveNumber;

  return pvSan.map((san, index) => {
    const prefix =
      turn === 'w' ? `${moveNumber}.` : index === 0 ? `${moveNumber}...` : '';

    const token: PvDisplayToken = {
      index,
      moveNumber,
      color: turn,
      san,
      prefix,
    };

    if (turn === 'b') {
      moveNumber += 1;
    }
    turn = turn === 'w' ? 'b' : 'w';

    return token;
  });
}

/**
 * Formata `pvSan` em texto corrido legível (ex.: "15. Bxf7+ Kxf7 16. Nxe5+").
 */
export function formatPvLineText(fenBefore: string, pvSan: readonly string[]): string {
  const tokens = formatPvLineTokens(fenBefore, pvSan);
  return tokens
    .map((token) => (token.prefix ? `${token.prefix} ${token.san}` : token.san))
    .join(' ');
}

/**
 * Projeta o `EngineScore` (e `whiteWinPercent`) esperado no passo `stepIndex` de uma PV,
 * reconhecendo estados terminais (xeque-mate/empate) e ajustando a distância de mate
 * considerando a paridade de meios-lances (2 plies por lance completo, diferenciando se
 * o lado que dá mate joga primeiro ou responde).
 */
export function projectPvStepEvaluation(
  anchorEvalBefore: EngineScore,
  pvSteps: readonly PvStep[],
  stepIndex: number,
): ProjectedPvEvaluation {
  if (pvSteps.length === 0) {
    return {
      evalScore: anchorEvalBefore,
      whiteWinPercent: scoreToWhiteWinPercent(anchorEvalBefore),
    };
  }

  const safeIndex = Math.max(0, Math.min(pvSteps.length - 1, stepIndex));
  const step = pvSteps[safeIndex];

  if (step.isCheckmate && step.checkmateWinner) {
    const evalScore: EngineScore = {
      type: 'checkmate',
      winner: step.checkmateWinner,
    };
    return {
      evalScore,
      whiteWinPercent: scoreToWhiteWinPercent(evalScore),
    };
  }

  if (step.isDraw) {
    const evalScore: EngineScore = { type: 'draw' };
    return {
      evalScore,
      whiteWinPercent: scoreToWhiteWinPercent(evalScore),
    };
  }

  if (anchorEvalBefore.type === 'mate') {
    const matingSide: PieceColor = anchorEvalBefore.value > 0 ? 'w' : 'b';
    const startTurn = pvSteps[0].color;
    const pliesPlayed = safeIndex + 1;

    // Se o lado que aplica o mate move primeiro (plies 1, 3, 5...), já completou ceil(p/2) lances;
    // se o defensor move primeiro (plies 2, 4, 6...), o atacante completou floor(p/2) lances.
    const attackerMovesPlayed =
      startTurn === matingSide ? Math.ceil(pliesPlayed / 2) : Math.floor(pliesPlayed / 2);

    const remainingMoves = Math.max(1, Math.abs(anchorEvalBefore.value) - attackerMovesPlayed);
    const evalScore: EngineScore = {
      type: 'mate',
      value: matingSide === 'w' ? remainingMoves : -remainingMoves,
    };

    return {
      evalScore,
      whiteWinPercent: scoreToWhiteWinPercent(evalScore),
    };
  }

  return {
    evalScore: anchorEvalBefore,
    whiteWinPercent: scoreToWhiteWinPercent(anchorEvalBefore),
  };
}

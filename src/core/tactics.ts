import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';
import type { PieceColor, PromotionPiece } from '../types/chess';

/** Valores clássicos de material (em pontos de peão) para análises táticas determinísticas */
export const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const KING_SEE_VALUE = 99;
const UCI_MOVE_REGEX = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

export interface PieceNamePt {
  definite: string;
  indefinite: string;
  bare: string;
}

export const PIECE_NAMES_PT: Record<PieceSymbol, PieceNamePt> = {
  p: { definite: 'o peão', indefinite: 'um peão', bare: 'peão' },
  n: { definite: 'o cavalo', indefinite: 'um cavalo', bare: 'cavalo' },
  b: { definite: 'o bispo', indefinite: 'um bispo', bare: 'bispo' },
  r: { definite: 'a torre', indefinite: 'uma torre', bare: 'torre' },
  q: { definite: 'a dama', indefinite: 'uma dama', bare: 'dama' },
  k: { definite: 'o rei', indefinite: 'um rei', bare: 'rei' },
};

export interface SquareExchangeResult {
  square: Square;
  piece: PieceSymbol;
  pieceValue: number;
  isAttackedLegally: boolean;
  attackersCount: number;
  defendersCount: number;
  lowestAttackerValue: number;
  /**
   * Balanço estimado para o defensor se o adversário iniciar capturas nesta casa
   * (<= 0; negativo indica perda material líquida para o defensor).
   */
  defenderNetDelta: number;
  isUndefended: boolean;
}

export interface HangingPieceInfo {
  square: Square;
  piece: PieceSymbol;
  pieceValue: number;
  defenderNetDelta: number;
  isUndefended: boolean;
}

export interface SacrificeInfo {
  kind: 'direct' | 'passive';
  square: Square;
  piece: PieceSymbol;
  pieceValue: number;
  /** Déficit material líquido estimado após a captura adversária na casa (já descontando o que foi capturado) */
  materialAtRisk: number;
  capturedValue: number;
}

export interface ForkTarget {
  square: Square;
  piece: PieceSymbol;
  pieceValue: number;
  isUndefended: boolean;
}

export interface ForkInfo {
  attackerSquare: Square;
  attackerPiece: PieceSymbol;
  targets: ForkTarget[];
  includesKing: boolean;
}

export interface PvMaterialSwing {
  /** Ganho material líquido do ponto de vista de `moverColor` ao final da sequência tática */
  netMaterialGain: number;
  deliversMate: boolean;
  firstMoveCapturePiece?: PieceSymbol;
  firstMoveCaptureSquare?: Square;
  firstMoveCaptureWasUndefended: boolean;
}

export function getOpponentColor(color: PieceColor): PieceColor {
  return color === 'w' ? 'b' : 'w';
}

function seeValue(piece: PieceSymbol): number {
  return piece === 'k' ? KING_SEE_VALUE : PIECE_VALUES[piece];
}

function isValidSquare(value: string): value is Square {
  return /^[a-h][1-8]$/.test(value);
}

/**
 * Soma os pontos de material (exceto o rei) de um lado no tabuleiro.
 */
export function computeMaterialPoints(chess: Chess, side: PieceColor): number {
  let total = 0;
  for (const rank of chess.board()) {
    for (const cell of rank) {
      if (cell && cell.color === side) {
        total += PIECE_VALUES[cell.type];
      }
    }
  }
  return total;
}

/**
 * Balanço material na perspectiva de `side` (> 0 = vantagem material para `side`).
 */
export function computeMaterialBalance(chess: Chess, side: PieceColor): number {
  return computeMaterialPoints(chess, side) - computeMaterialPoints(chess, getOpponentColor(side));
}

function groupLegalCapturesByTarget(chess: Chess): Map<Square, Move[]> {
  const byTarget = new Map<Square, Move[]>();
  const legalMoves = chess.moves({ verbose: true });
  for (const move of legalMoves) {
    if (!move.isCapture()) continue;
    const list = byTarget.get(move.to);
    if (list) {
      list.push(move);
    } else {
      byTarget.set(move.to, [move]);
    }
  }
  return byTarget;
}

function getUniqueSortedPieceValues(chess: Chess, squares: readonly Square[]): number[] {
  const seen = new Set<Square>();
  const values: number[] = [];

  for (const sq of squares) {
    if (seen.has(sq)) continue;
    seen.add(sq);
    const piece = chess.get(sq);
    if (!piece) continue;
    values.push(seeValue(piece.type));
  }

  values.sort((a, b) => a - b);
  return values;
}

/**
 * Simulação SEE (Static Exchange Evaluation) simplificada em uma casa.
 * Quando for a vez do atacante, usa exclusivamente lances legais de captura para a casa
 * (eliminando falsos positivos com peças cravadas ou respostas bloqueadas por xeque).
 */
export function evaluateSquareExchange(
  chess: Chess,
  square: Square,
  defenderColor: PieceColor,
  legalCapturesToSquare?: readonly Move[],
): SquareExchangeResult {
  const target = chess.get(square);
  if (!target || target.color !== defenderColor || target.type === 'k') {
    return {
      square,
      piece: target?.type ?? 'p',
      pieceValue: target ? PIECE_VALUES[target.type] : 0,
      isAttackedLegally: false,
      attackersCount: 0,
      defendersCount: 0,
      lowestAttackerValue: 0,
      defenderNetDelta: 0,
      isUndefended: false,
    };
  }

  const attackerColor = getOpponentColor(defenderColor);
  const pieceValue = PIECE_VALUES[target.type];

  let attackerSquares: Square[];
  if (chess.turn() === attackerColor) {
    const captures =
      legalCapturesToSquare ??
      chess.moves({ verbose: true }).filter((m) => m.to === square && m.isCapture());
    attackerSquares = captures.map((m) => m.from);
  } else {
    attackerSquares = chess.attackers(square, attackerColor);
  }

  const attackerValues = getUniqueSortedPieceValues(chess, attackerSquares);
  const defenderSquares = chess.attackers(square, defenderColor);
  const defenderValues = getUniqueSortedPieceValues(chess, defenderSquares);

  if (attackerValues.length === 0) {
    return {
      square,
      piece: target.type,
      pieceValue,
      isAttackedLegally: false,
      attackersCount: 0,
      defendersCount: defenderValues.length,
      lowestAttackerValue: 0,
      defenderNetDelta: 0,
      isUndefended: defenderValues.length === 0,
    };
  }

  const atkQueue = [...attackerValues];
  const defQueue = [...defenderValues];
  const gains: number[] = [];

  // Primeira captura pelo atacante mais barato
  const firstAttacker = atkQueue.shift()!;
  // O rei só pode iniciar captura se a casa não estiver defendida
  if (firstAttacker === KING_SEE_VALUE && defQueue.length > 0) {
    return {
      square,
      piece: target.type,
      pieceValue,
      isAttackedLegally: false,
      attackersCount: 0,
      defendersCount: defenderValues.length,
      lowestAttackerValue: 0,
      defenderNetDelta: 0,
      isUndefended: false,
    };
  }

  gains.push(pieceValue);
  let onSquareValue = firstAttacker;
  let turnIsDefender = true;

  while (true) {
    const sideQueue = turnIsDefender ? defQueue : atkQueue;
    const otherQueue = turnIsDefender ? atkQueue : defQueue;

    if (sideQueue.length === 0) break;

    const nextCapturer = sideQueue[0];
    // Rei nunca pode recapturar se o adversário ainda possuir outro atacante na casa
    if (nextCapturer === KING_SEE_VALUE && otherQueue.length > 0) {
      break;
    }

    sideQueue.shift();
    const prevGain = gains[gains.length - 1];
    gains.push(onSquareValue - prevGain);
    onSquareValue = nextCapturer;
    turnIsDefender = !turnIsDefender;
  }

  // Retropropagação minimax: cada lado pode escolher parar de recapturar
  for (let i = gains.length - 1; i >= 1; i--) {
    gains[i - 1] = -Math.max(-gains[i - 1], gains[i]);
  }

  const attackerNetGain = Math.max(0, gains[0]);

  return {
    square,
    piece: target.type,
    pieceValue,
    isAttackedLegally: true,
    attackersCount: attackerValues.length,
    defendersCount: defenderValues.length,
    lowestAttackerValue: attackerValues[0],
    defenderNetDelta: attackerNetGain > 0 ? -attackerNetGain : 0,
    isUndefended: defenderValues.length === 0,
  };
}

/**
 * Lista as peças de `side` (exceto rei) em risco de captura vantajosa ou totalmente indefesas,
 * ordenadas da maior perda material para a menor.
 */
export function findHangingPieces(chess: Chess, side: PieceColor): HangingPieceInfo[] {
  const opponent = getOpponentColor(side);
  const legalByTarget = chess.turn() === opponent ? groupLegalCapturesByTarget(chess) : undefined;
  const hanging: HangingPieceInfo[] = [];

  for (const rank of chess.board()) {
    for (const cell of rank) {
      if (!cell || cell.color !== side || cell.type === 'k') continue;

      const captures = legalByTarget ? (legalByTarget.get(cell.square) ?? []) : undefined;
      const result = evaluateSquareExchange(chess, cell.square, side, captures);

      if (result.isAttackedLegally && (result.defenderNetDelta <= -1 || result.isUndefended)) {
        hanging.push({
          square: cell.square,
          piece: cell.type,
          pieceValue: result.pieceValue,
          defenderNetDelta: result.defenderNetDelta,
          isUndefended: result.isUndefended,
        });
      }
    }
  }

  hanging.sort((a, b) => {
    if (a.defenderNetDelta !== b.defenderNetDelta) {
      return a.defenderNetDelta - b.defenderNetDelta;
    }
    return b.pieceValue - a.pieceValue;
  });

  return hanging;
}

function getCapturedValueForMove(
  chessBefore: Chess,
  from: Square,
  to: Square,
): number {
  const target = chessBefore.get(to);
  if (target) {
    return PIECE_VALUES[target.type];
  }

  // En passant: peão muda de coluna para casa vazia
  const mover = chessBefore.get(from);
  if (mover && mover.type === 'p' && from[0] !== to[0]) {
    return PIECE_VALUES.p;
  }

  return 0;
}

/**
 * Detecta sacrifício material real de peça não-peão (valor >= 3) após um lance,
 * contemplando tanto sacrifício direto (peça movida oferecida em captura vantajosa)
 * quanto sacrifício passivo (peça própria valiosa deixada en prise sem compensação imediata).
 *
 * Todas as capturas adversárias são validadas pelos lances legais de `chessAfter`.
 */
export function detectSacrifice(
  fenBefore: string,
  fenAfter: string,
  move: { from: string; to: string; color: PieceColor; promotion?: PromotionPiece },
): SacrificeInfo | null {
  if (!isValidSquare(move.from) || !isValidSquare(move.to)) {
    return null;
  }

  let chessBefore: Chess;
  let chessAfter: Chess;
  try {
    chessBefore = new Chess(fenBefore);
    chessAfter = new Chess(fenAfter);
  } catch {
    return null;
  }

  // Posição terminal já encerrada não possui captura adversária em resposta
  if (chessAfter.isCheckmate() || chessAfter.isDraw()) {
    return null;
  }

  const opponent = getOpponentColor(move.color);
  if (chessAfter.turn() !== opponent) {
    return null;
  }

  const capturedValue = getCapturedValueForMove(chessBefore, move.from, move.to);
  const legalByTarget = groupLegalCapturesByTarget(chessAfter);
  if (legalByTarget.size === 0) {
    return null;
  }

  let bestSacrifice: SacrificeInfo | null = null;

  const considerCandidate = (candidate: SacrificeInfo) => {
    if (candidate.materialAtRisk < 2) return;
    if (
      !bestSacrifice ||
      candidate.materialAtRisk > bestSacrifice.materialAtRisk ||
      (candidate.materialAtRisk === bestSacrifice.materialAtRisk &&
        candidate.kind === 'direct' &&
        bestSacrifice.kind === 'passive')
    ) {
      bestSacrifice = candidate;
    }
  };

  // 1. Sacrifício direto: a peça recém-movida (não-peão) fica em captura legal lucrativa
  const movedPiece = chessAfter.get(move.to);
  if (movedPiece && movedPiece.color === move.color && PIECE_VALUES[movedPiece.type] >= 3) {
    const capturesOnTo = legalByTarget.get(move.to);
    if (capturesOnTo && capturesOnTo.length > 0) {
      const exchange = evaluateSquareExchange(chessAfter, move.to, move.color, capturesOnTo);
      if (exchange.isAttackedLegally && exchange.defenderNetDelta <= -2) {
        const netLoss = -exchange.defenderNetDelta - capturedValue;
        if (netLoss >= 2) {
          considerCandidate({
            kind: 'direct',
            square: move.to,
            piece: movedPiece.type,
            pieceValue: PIECE_VALUES[movedPiece.type],
            materialAtRisk: netLoss,
            capturedValue,
          });
        }
      }
    }
  }

  // 2. Sacrifício passivo: outra peça não-peão própria é deixada en prise em captura legal lucrativa
  for (const [targetSq, captures] of legalByTarget.entries()) {
    if (targetSq === move.to || captures.length === 0) continue;

    const piece = chessAfter.get(targetSq);
    if (!piece || piece.color !== move.color || PIECE_VALUES[piece.type] < 3) continue;

    const exchange = evaluateSquareExchange(chessAfter, targetSq, move.color, captures);
    if (!exchange.isAttackedLegally || exchange.defenderNetDelta > -2) continue;

    // Exige que o lance atual não tenha já capturado material equivalente que compense a peça deixada
    if (capturedValue >= PIECE_VALUES[piece.type] - 1) continue;

    const netLoss = -exchange.defenderNetDelta - capturedValue;
    if (netLoss >= 2) {
      considerCandidate({
        kind: 'passive',
        square: targetSq,
        piece: piece.type,
        pieceValue: PIECE_VALUES[piece.type],
        materialAtRisk: netLoss,
        capturedValue,
      });
    }
  }

  return bestSacrifice;
}

/**
 * Detecta ataque duplo / garfo aplicado pela peça recém-movida em `movedSquare`.
 * Verifica se a peça ataca simultaneamente 2+ alvos valiosos (rei + peça >= 3,
 * ou 2 peças de valor superior / indefesas).
 */
export function detectFork(
  chessAfter: Chess,
  movedSquare: Square,
  moverColor: PieceColor,
): ForkInfo | null {
  const movedPiece = chessAfter.get(movedSquare);
  if (!movedPiece || movedPiece.color !== moverColor || movedPiece.type === 'k') {
    return null;
  }

  const opponent = getOpponentColor(moverColor);
  const attackerValue = PIECE_VALUES[movedPiece.type];
  const targets: ForkTarget[] = [];
  let includesKing = false;

  for (const rank of chessAfter.board()) {
    for (const cell of rank) {
      if (!cell || cell.color !== opponent) continue;

      const attackers = chessAfter.attackers(cell.square, moverColor);
      if (!attackers.includes(movedSquare)) continue;

      if (cell.type === 'k') {
        includesKing = true;
        targets.push({
          square: cell.square,
          piece: 'k',
          pieceValue: KING_SEE_VALUE,
          isUndefended: false,
        });
        continue;
      }

      const targetValue = PIECE_VALUES[cell.type];
      if (targetValue < 3) continue;

      const isUndefended = chessAfter.attackers(cell.square, opponent).length === 0;
      if (targetValue > attackerValue || isUndefended || includesKing) {
        targets.push({
          square: cell.square,
          piece: cell.type,
          pieceValue: targetValue,
          isUndefended,
        });
      }
    }
  }

  // Re-filtra se rei foi descoberto após outras peças para manter somente alvos reais
  const qualifiedTargets = targets.filter(
    (t) =>
      t.piece === 'k' ||
      t.pieceValue > attackerValue ||
      t.isUndefended ||
      (includesKing && t.pieceValue >= 3),
  );

  if (qualifiedTargets.length < 2) {
    return null;
  }

  // Se não inclui o rei, exige ao menos 2 peças não-peão realmente vulneráveis (indefesas ou mais valiosas)
  if (!includesKing) {
    const strongTargets = qualifiedTargets.filter(
      (t) => t.pieceValue > attackerValue || t.isUndefended,
    );
    if (strongTargets.length < 2) {
      return null;
    }
  }

  return {
    attackerSquare: movedSquare,
    attackerPiece: movedPiece.type,
    targets: qualifiedTargets,
    includesKing,
  };
}

/**
 * Simula até `maxPlies` meios-lances da PV a partir de `fenBefore` e mede o balanço material
 * resultante (ou mate forçado) na perspectiva de `moverColor`.
 */
export function analyzePvMaterialSwing(
  fenBefore: string,
  pvUci: readonly string[],
  moverColor: PieceColor,
  maxPlies = 6,
): PvMaterialSwing | null {
  if (!fenBefore || pvUci.length === 0 || maxPlies <= 0) {
    return null;
  }

  let chess: Chess;
  try {
    chess = new Chess(fenBefore);
  } catch {
    return null;
  }

  const initialBalance = computeMaterialBalance(chess, moverColor);
  const limit = Math.min(pvUci.length, maxPlies);

  let firstMoveCapturePiece: PieceSymbol | undefined;
  let firstMoveCaptureSquare: Square | undefined;
  let firstMoveCaptureWasUndefended = false;
  let deliversMate = false;

  // Rastreia balanço em posições "quietas" (ou após o último lance tático) para reduzir horizonte
  let balanceAfterLastTactical = initialBalance;
  let hadTacticalMove = false;

  for (let i = 0; i < limit; i++) {
    const raw = pvUci[i]?.trim().toLowerCase() ?? '';
    if (!UCI_MOVE_REGEX.test(raw)) break;

    const from = raw.slice(0, 2) as Square;
    const to = raw.slice(2, 4) as Square;
    const promotion = raw.length >= 5 ? (raw[4] as PromotionPiece) : undefined;

    if (i === 0) {
      const targetBefore = chess.get(to);
      if (targetBefore && targetBefore.color !== moverColor) {
        firstMoveCapturePiece = targetBefore.type;
        firstMoveCaptureSquare = to;
        firstMoveCaptureWasUndefended = chess.attackers(to, targetBefore.color).length === 0;
      }
    }

    let executed: Move | null = null;
    try {
      executed = chess.move({ from, to, promotion });
    } catch {
      break;
    }
    if (!executed) break;

    if (chess.isCheckmate()) {
      const winner: PieceColor = chess.turn() === 'w' ? 'b' : 'w';
      if (winner === moverColor) {
        deliversMate = true;
      }
      balanceAfterLastTactical = computeMaterialBalance(chess, moverColor);
      hadTacticalMove = true;
      break;
    }

    if (executed.isCapture() || executed.isPromotion()) {
      balanceAfterLastTactical = computeMaterialBalance(chess, moverColor);
      hadTacticalMove = true;
    }
  }

  const finalBalance = computeMaterialBalance(chess, moverColor);
  const effectiveEndBalance = hadTacticalMove ? finalBalance : balanceAfterLastTactical;

  return {
    netMaterialGain: effectiveEndBalance - initialBalance,
    deliversMate,
    firstMoveCapturePiece,
    firstMoveCaptureSquare,
    firstMoveCaptureWasUndefended,
  };
}

import { Chess } from 'chess.js';
import type { PositionEvaluation } from '../engine/stockfishClient';
import type { EngineScore, MoveAnalysis, PieceColor } from '../types/chess';
import {
  isDelayedForcedMate,
  scoreToWhiteWinPercent,
  whiteWinPercentToSide,
} from './evaluation';
import { computeMaterialBalance, detectSacrifice, type SacrificeInfo } from './tactics';

export const MAX_BRILLIANT_CANDIDATES = 5;
export const BRILLIANT_MULTIPV_DEPTH_CAP = 12;
export const BRILLIANT_MIN_PLY = 6;
export const BRILLIANT_MIN_LEGAL_MOVES = 3;
export const BRILLIANT_MIN_WIN_AFTER = 42;
export const BRILLIANT_MIN_GAP_WIN_PERCENT = 10;
export const BRILLIANT_MAX_SECOND_BEST_WIN = 82;
export const BRILLIANT_EXCLUSIVE_MATE_MAX_SECOND_WIN = 90;

export interface BrilliantCandidate {
  moveIndex: number;
  move: MoveAnalysis;
  sacrifice: SacrificeInfo;
  isMateSacrifice: boolean;
  priorityScore: number;
}

export interface BrilliantVerificationResult {
  isBrilliant: boolean;
  secondBestEval?: EngineScore;
  gapWinPercent?: number;
}

function isForcedMateForSide(score: EngineScore, side: PieceColor): boolean {
  if (score.type !== 'mate') return false;
  return side === 'w' ? score.value > 0 : score.value < 0;
}

/**
 * Estágio A (pré-filtro determinístico, zero chamadas à engine):
 * Seleciona até `MAX_BRILLIANT_CANDIDATES` lances da partida que combinam qualidade máxima,
 * posição competitiva (ou sacrifício de mate forçado >= M2) e sacrifício material real
 * validado por capturas legais em `fenAfter`.
 */
export function selectBrilliantCandidates(
  moves: readonly MoveAnalysis[],
): BrilliantCandidate[] {
  const candidates: BrilliantCandidate[] = [];

  for (let moveIndex = 0; moveIndex < moves.length; moveIndex++) {
    const move = moves[moveIndex];

    // 1. Fora de livro, abertura imediata e posições terminais
    if (move.isBook || move.classification === 'book') continue;
    if (move.ply < BRILLIANT_MIN_PLY) continue;
    if (move.evalAfter.type === 'checkmate' || move.evalAfter.type === 'draw') continue;

    // 2. Qualidade de topo e sem atraso de mate forçado
    const playedUci = move.uci.toLowerCase();
    const bestUci = move.bestMoveUci.toLowerCase();
    const isExactBest = bestUci.length >= 4 && playedUci === bestUci;
    const isTopQuality = move.classification === 'best' || (isExactBest && move.winPercentLoss <= 1);
    if (!isTopQuality) continue;
    if (isDelayedForcedMate(move.evalBefore, move.evalAfter, move.color)) continue;

    // 3. Não pode permanecer perdido nem permitir mate adversário
    const opponent: PieceColor = move.color === 'w' ? 'b' : 'w';
    if (isForcedMateForSide(move.evalAfter, opponent)) continue;

    const sideWinBefore = whiteWinPercentToSide(move.whiteWinPercentBefore, move.color);
    const sideWinAfter = whiteWinPercentToSide(move.whiteWinPercentAfter, move.color);
    if (sideWinAfter < BRILLIANT_MIN_WIN_AFTER) continue;

    // Exceção de sacrifício com mate forçado (>= M2): libera para validação exclusiva no Estágio B
    const hadMateBefore = isForcedMateForSide(move.evalBefore, move.color);
    const hasMateAfter = isForcedMateForSide(move.evalAfter, move.color);
    const isMateSacrifice =
      hadMateBefore &&
      move.evalBefore.type === 'mate' &&
      Math.abs(move.evalBefore.value) >= 2 &&
      hasMateAfter;

    // 4. Excluir posições com pouquíssimas opções legais (lances forçados)
    let chessBefore: Chess;
    try {
      chessBefore = new Chess(move.fenBefore);
    } catch {
      continue;
    }

    if (chessBefore.moves().length < BRILLIANT_MIN_LEGAL_MOVES) continue;

    // 5. Exigir sacrifício material real de peça não-peão (direto ou passivo en prise)
    const sacrifice = detectSacrifice(move.fenBefore, move.fenAfter, {
      from: move.from,
      to: move.to,
      color: move.color,
      promotion: move.promotion,
    });
    if (!sacrifice) continue;

    // 6. Evitar candidatos triviais em partidas já vencidas com material gigante de sobra
    // (a validação definitiva de "já estava ganho sem o sacrifício" ocorre via PV2 no Estágio B)
    const materialDiffBefore = computeMaterialBalance(chessBefore, move.color);
    if (!isMateSacrifice && materialDiffBefore >= 5 && sideWinBefore >= 85) {
      continue;
    }

    const priorityScore =
      sacrifice.materialAtRisk * 10 +
      (isMateSacrifice ? 25 : 0) +
      (sacrifice.kind === 'direct' ? 2 : 1) -
      move.winPercentLoss * 2;

    candidates.push({
      moveIndex,
      move,
      sacrifice,
      isMateSacrifice,
      priorityScore,
    });
  }

  candidates.sort((a, b) => b.priorityScore - a.priorityScore);
  return candidates.slice(0, MAX_BRILLIANT_CANDIDATES);
}

/**
 * Estágio B (validação de exclusividade via MultiPV = 2):
 * Confirma que o lance sacrificado é realmente único/decisivo, medindo o salto de
 * probabilidade de vitória em relação à segunda melhor alternativa (`W(PV1) - W(PV2)`).
 */
export function evaluateBrilliantCandidateWithMultiPv(
  move: MoveAnalysis,
  multiPvLines: readonly PositionEvaluation[],
): BrilliantVerificationResult {
  if (multiPvLines.length < 2) {
    return { isBrilliant: false };
  }

  const line1 = multiPvLines[0];
  const line2 = multiPvLines[1];

  const playedUci = move.uci.toLowerCase();
  const pv1Uci = line1.bestMoveUci.toLowerCase();
  const pv2Uci = line2.bestMoveUci.toLowerCase();

  const win1 = whiteWinPercentToSide(scoreToWhiteWinPercent(line1.score), move.color);
  const win2 = whiteWinPercentToSide(scoreToWhiteWinPercent(line2.score), move.color);
  const sideWinAfter = whiteWinPercentToSide(move.whiteWinPercentAfter, move.color);

  // Se o lance jogado não é a PV1 nesta profundidade, rejeita se existir alternativa melhor ou equivalente
  if (pv1Uci !== playedUci) {
    if (pv2Uci === playedUci) {
      return { isBrilliant: false };
    }
    const diffToTop = Math.max(0, win1 - sideWinAfter);
    if (diffToTop > 1.5 || sideWinAfter - win2 < BRILLIANT_MIN_GAP_WIN_PERCENT) {
      return { isBrilliant: false };
    }
  }

  const gapWinPercent = Math.max(0, win1 - win2);
  const pv1IsWinningMate = isForcedMateForSide(line1.score, move.color);
  const pv2IsWinningMate = isForcedMateForSide(line2.score, move.color);
  const exclusiveForcedMate = pv1IsWinningMate && !pv2IsWinningMate;

  const qualifiesStandard =
    gapWinPercent >= BRILLIANT_MIN_GAP_WIN_PERCENT && win2 < BRILLIANT_MAX_SECOND_BEST_WIN;

  const qualifiesExclusiveMate =
    exclusiveForcedMate &&
    (gapWinPercent >= BRILLIANT_MIN_GAP_WIN_PERCENT ||
      win2 < BRILLIANT_EXCLUSIVE_MATE_MAX_SECOND_WIN);

  if (!qualifiesStandard && !qualifiesExclusiveMate) {
    return { isBrilliant: false, secondBestEval: line2.score, gapWinPercent };
  }

  return {
    isBrilliant: true,
    secondBestEval: line2.score,
    gapWinPercent,
  };
}

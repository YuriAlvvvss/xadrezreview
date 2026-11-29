import type { MoveAnalysis, PieceColor } from '../types/chess';
import { clamp } from './evaluation';

/** Constantes da curva exponencial de precisão por lance (Lichess) */
const ACCURACY_MULTIPLIER = 103.1668;
const ACCURACY_DECAY = 0.04354;
const ACCURACY_OFFSET = 3.1669;

const MIN_VOLATILITY_WEIGHT = 0.5;
const MAX_VOLATILITY_WEIGHT = 12;

/**
 * Calcula a precisão individual de um lance (0..100) a partir da perda ΔWin%.
 */
export function computeMoveAccuracy(winPercentLoss: number): number {
  if (!Number.isFinite(winPercentLoss) || winPercentLoss <= 0) {
    return 100;
  }
  const raw = ACCURACY_MULTIPLIER * Math.exp(-ACCURACY_DECAY * winPercentLoss) - ACCURACY_OFFSET;
  return clamp(raw, 0, 100);
}

function standardDeviation(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  const std = Math.sqrt(Math.max(0, variance));
  return Number.isFinite(std) ? std : 0;
}

/**
 * Calcula os pesos de volatilidade (desvio-padrão móvel de Win% das Brancas)
 * para cada meio-lance da partida, com proteção para partidas muito curtas (1–6 plies).
 *
 * @param allWhiteWinPercents Array de tamanho N + 1 (índice 0 = posição inicial, 1..N = após cada ply)
 * @returns Array de tamanho N com pesos finitos em [0.5, 12]
 */
export function computeVolatilityWeights(allWhiteWinPercents: number[]): number[] {
  const totalPlies = Math.max(0, allWhiteWinPercents.length - 1);
  if (totalPlies === 0) return [];

  const sanitized = allWhiteWinPercents.map((v) => clamp(v, 0, 100));
  const rawWindowSize = Math.ceil(totalPlies / 10);
  const windowSize = Math.min(sanitized.length, Math.max(2, Math.min(8, rawWindowSize)));

  const weights: number[] = [];

  for (let ply = 1; ply <= totalPlies; ply++) {
    const halfBefore = Math.floor(windowSize / 2);
    let start = ply - halfBefore;
    let end = start + windowSize;

    if (start < 0) {
      start = 0;
      end = Math.min(sanitized.length, windowSize);
    } else if (end > sanitized.length) {
      end = sanitized.length;
      start = Math.max(0, end - windowSize);
    }

    const slice = sanitized.slice(start, end);
    const std = standardDeviation(slice);
    weights.push(clamp(std, MIN_VOLATILITY_WEIGHT, MAX_VOLATILITY_WEIGHT));
  }

  return weights;
}

/**
 * Calcula a precisão global (%) de um jogador (Brancas ou Pretas) combinando
 * média ponderada pela volatilidade e média harmônica, com proteção total contra NaN.
 */
export function computePlayerAccuracy(
  moves: Pick<MoveAnalysis, 'ply' | 'color' | 'moveAccuracy'>[],
  color: PieceColor,
  allWhiteWinPercents: number[],
): number {
  const playerMoves = moves.filter((m) => m.color === color);
  if (playerMoves.length === 0) {
    return 0;
  }

  const volatilityWeights = computeVolatilityWeights(allWhiteWinPercents);

  let weightedSum = 0;
  let weightTotal = 0;
  let reciprocalSum = 0;

  for (const move of playerMoves) {
    const acc = clamp(move.moveAccuracy, 0, 100);
    const weight = volatilityWeights[move.ply - 1] ?? 1;

    weightedSum += weight * acc;
    weightTotal += weight;
    // Piso 1 evita divisão por zero na média harmônica quando há capivara grave (acc = 0)
    reciprocalSum += 1 / Math.max(acc, 1);
  }

  const weightedMean = weightTotal > 0 ? weightedSum / weightTotal : 0;
  const harmonicMean = reciprocalSum > 0 ? playerMoves.length / reciprocalSum : 0;

  const combined = clamp((weightedMean + harmonicMean) / 2, 0, 100);
  const rounded = Math.round(combined * 10) / 10;

  return Number.isFinite(rounded) ? rounded : 0;
}

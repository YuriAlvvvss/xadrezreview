import type { EngineScore, PieceColor } from '../types/chess';

/** Constante logística calibrada pelo Lichess para conversão cp → Win% */
export const WIN_PERCENT_MULTIPLIER = 0.00368208;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Converte uma avaliação normalizada (perspectiva das Brancas) para
 * probabilidade esperada de vitória das Brancas (0..100).
 */
export function scoreToWhiteWinPercent(score: EngineScore): number {
  switch (score.type) {
    case 'checkmate':
      return score.winner === 'w' ? 100 : 0;
    case 'draw':
      return 50;
    case 'mate':
      return score.value > 0 ? 100 : 0;
    case 'cp': {
      const clampedCp = clamp(score.value, -10000, 10000);
      const winPct = 100 / (1 + Math.exp(-WIN_PERCENT_MULTIPLIER * clampedCp));
      return clamp(winPct, 0, 100);
    }
  }
}

/**
 * Converte a probabilidade de vitória das Brancas para a perspectiva de um jogador.
 */
export function whiteWinPercentToSide(whiteWinPercent: number, side: PieceColor): number {
  const safe = clamp(whiteWinPercent, 0, 100);
  return side === 'w' ? safe : 100 - safe;
}

/**
 * Calcula a perda esperada de chance de vitória (ΔWin% >= 0) na perspectiva de quem fez o lance.
 */
export function computeWinPercentLoss(
  whiteWinPercentBefore: number,
  whiteWinPercentAfter: number,
  moverColor: PieceColor,
): number {
  const before = whiteWinPercentToSide(whiteWinPercentBefore, moverColor);
  const after = whiteWinPercentToSide(whiteWinPercentAfter, moverColor);
  return Math.max(0, before - after);
}

/**
 * Detecta quando o jogador tinha mate forçado a seu favor e, mesmo mantendo mate forçado,
 * atrasou a distância até o mate (ex.: tinha M2 e deixou M2/M4 em vez de M1, ou tinha M1 e não deu mate).
 */
export function isDelayedForcedMate(
  evalBefore: EngineScore,
  evalAfter: EngineScore,
  moverColor: PieceColor,
): boolean {
  if (evalBefore.type !== 'mate') return false;

  const moverHadForcedMate = moverColor === 'w' ? evalBefore.value > 0 : evalBefore.value < 0;
  if (!moverHadForcedMate) return false;

  // Tinha mate em 1 e não deu xeque-mate no tabuleiro
  if (Math.abs(evalBefore.value) === 1 && evalAfter.type !== 'checkmate') {
    return true;
  }

  if (evalAfter.type !== 'mate') return false;

  const moverStillHasForcedMate = moverColor === 'w' ? evalAfter.value > 0 : evalAfter.value < 0;
  if (!moverStillHasForcedMate) return false;

  // No lance ótimo de mate, a distância em lances sempre diminui (M3 -> M2, M2 -> M1)
  return Math.abs(evalAfter.value) >= Math.abs(evalBefore.value);
}

/**
 * Formata um EngineScore (perspectiva Brancas) em texto curto para UI (ex.: "+1.4", "-0.8", "+M3", "1-0").
 */
export function formatEngineScore(score: EngineScore): string {
  switch (score.type) {
    case 'checkmate':
      return score.winner === 'w' ? '1-0' : '0-1';
    case 'draw':
      return '0.0';
    case 'mate':
      return score.value > 0 ? `+M${score.value}` : `-M${Math.abs(score.value)}`;
    case 'cp': {
      const pawns = score.value / 100;
      const formatted = Math.abs(pawns) < 0.05 ? '0.0' : Math.abs(pawns).toFixed(1);
      if (formatted === '0.0') return '0.0';
      return pawns > 0 ? `+${formatted}` : `-${formatted}`;
    }
  }
}

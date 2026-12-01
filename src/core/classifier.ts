import type {
  ClassificationCounts,
  EngineScore,
  MoveAnalysis,
  MoveClassification,
  PieceColor,
} from '../types/chess';
import { isDelayedForcedMate } from './evaluation';

export interface ClassificationMeta {
  key: MoveClassification;
  label: string;
  shortLabel: string;
  color: string;
  textClass: string;
  badgeClass: string;
  dotClass: string;
  showBestMoveArrow: boolean;
}

export const CLASSIFICATION_ORDER: MoveClassification[] = [
  'brilliant',
  'book',
  'best',
  'excellent',
  'good',
  'inaccuracy',
  'mistake',
  'blunder',
];

/**
 * Teto máximo de perda ΔWin% permitido para classificar um lance como Livro.
 * Acima de 20% (nível Capivara) ou entregando mate forçado, o lance sai do livro
 * para evitar premiar armadilhas/gafes nomeadas (ex.: Mate do Louco) como teoria.
 */
export const BOOK_MAX_WIN_PERCENT_LOSS = 20;

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationMeta> = {
  brilliant: {
    key: 'brilliant',
    label: 'Brilhante',
    shortLabel: 'Brilhante',
    color: '#06b6d4',
    textClass: 'text-cyan-400',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-400/45',
    dotClass: 'bg-cyan-400',
    showBestMoveArrow: false,
  },
  book: {
    key: 'book',
    label: 'Livro',
    shortLabel: 'Livro',
    color: '#a67c52',
    textClass: 'text-[#d6b28a]',
    badgeClass: 'bg-[#a67c52]/20 text-[#e4c39c] ring-1 ring-[#b88b5e]/45',
    dotClass: 'bg-[#b88b5e]',
    showBestMoveArrow: false,
  },
  best: {
    key: 'best',
    label: 'Melhor',
    shortLabel: 'Melhor',
    color: '#22c55e',
    textClass: 'text-emerald-400',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40',
    dotClass: 'bg-emerald-400',
    showBestMoveArrow: false,
  },
  excellent: {
    key: 'excellent',
    label: 'Excelente',
    shortLabel: 'Excelente',
    color: '#84cc16',
    textClass: 'text-lime-300',
    badgeClass: 'bg-lime-500/15 text-lime-200 ring-1 ring-lime-500/35',
    dotClass: 'bg-lime-400',
    showBestMoveArrow: false,
  },
  good: {
    key: 'good',
    label: 'Bom',
    shortLabel: 'Bom',
    color: '#38bdf8',
    textClass: 'text-sky-400',
    badgeClass: 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/35',
    dotClass: 'bg-sky-400',
    showBestMoveArrow: false,
  },
  inaccuracy: {
    key: 'inaccuracy',
    label: 'Imprecisão',
    shortLabel: 'Imprecisão',
    color: '#facc15',
    textClass: 'text-yellow-400',
    badgeClass: 'bg-yellow-500/15 text-yellow-300 ring-1 ring-yellow-500/40',
    dotClass: 'bg-yellow-400',
    showBestMoveArrow: true,
  },
  mistake: {
    key: 'mistake',
    label: 'Erro',
    shortLabel: 'Erro',
    color: '#f97316',
    textClass: 'text-orange-400',
    badgeClass: 'bg-orange-500/15 text-orange-300 ring-1 ring-orange-500/40',
    dotClass: 'bg-orange-400',
    showBestMoveArrow: true,
  },
  blunder: {
    key: 'blunder',
    label: 'Capivara',
    shortLabel: 'Capivara',
    color: '#ef4444',
    textClass: 'text-red-400',
    badgeClass: 'bg-red-500/15 text-red-300 ring-1 ring-red-500/40',
    dotClass: 'bg-red-500',
    showBestMoveArrow: true,
  },
};

export interface ClassifyMoveInput {
  playedUci: string;
  bestMoveUci: string;
  evalBefore: EngineScore;
  evalAfter: EngineScore;
  moverColor: PieceColor;
  winPercentLoss: number;
  isBookCandidate?: boolean;
}

export interface ClassifyMoveOutput {
  classification: MoveClassification;
  effectiveWinPercentLoss: number;
}

/**
 * Classifica um lance nos 7 níveis em PT-BR (incluindo Livro) com base na base ECO,
 * em ΔWin%, igualdade ao melhor lance e proteção contra atraso de mate forçado e ruído de horizonte.
 */
export function classifyMove(input: ClassifyMoveInput): ClassifyMoveOutput {
  const { playedUci, bestMoveUci, evalBefore, evalAfter, moverColor } = input;
  const rawLoss = Number.isFinite(input.winPercentLoss) ? Math.max(0, input.winPercentLoss) : 0;

  // 1. Lance que aplica xeque-mate imediato é sempre Melhor
  if (evalAfter.type === 'checkmate' && evalAfter.winner === moverColor) {
    return { classification: 'best', effectiveWinPercentLoss: 0 };
  }

  // 2. Lance teórico no livro de aberturas (com guarda contra entregar mate forçado ou Capivara)
  const opponentHasForcedMate =
    evalAfter.type === 'mate' &&
    (moverColor === 'w' ? evalAfter.value < 0 : evalAfter.value > 0);

  if (
    input.isBookCandidate &&
    !opponentHasForcedMate &&
    rawLoss <= BOOK_MAX_WIN_PERCENT_LOSS
  ) {
    return { classification: 'book', effectiveWinPercentLoss: 0 };
  }

  const isExactBestMove =
    bestMoveUci.length >= 4 && playedUci.toLowerCase() === bestMoveUci.toLowerCase();

  const delayedMate = isDelayedForcedMate(evalBefore, evalAfter, moverColor);

  // 2. Se tinha mate em 1 e deixou de dar mate, nunca é Melhor mesmo que mantenha mate
  if (
    evalBefore.type === 'mate' &&
    Math.abs(evalBefore.value) === 1 &&
    delayedMate
  ) {
    if (evalAfter.type === 'mate') {
      return { classification: 'excellent', effectiveWinPercentLoss: rawLoss };
    }
    // Se perdeu o mate forçado completamente, cai nos limiares de ΔWin% abaixo
  }

  // 3. Regra anti-ruído de horizonte: jogar exatamente o bestmove da engine é sempre Melhor
  if (isExactBestMove && !delayedMate) {
    return { classification: 'best', effectiveWinPercentLoss: 0 };
  }

  // 4. Atrasar mate forçado mantendo mate forçado nunca é classificado como Melhor
  if (delayedMate && evalAfter.type === 'mate') {
    return { classification: 'excellent', effectiveWinPercentLoss: rawLoss };
  }

  // 5. Limiares calibrados de ΔWin%
  if (rawLoss === 0) {
    return { classification: 'best', effectiveWinPercentLoss: 0 };
  }
  if (rawLoss <= 2) {
    return { classification: 'excellent', effectiveWinPercentLoss: rawLoss };
  }
  if (rawLoss <= 5) {
    return { classification: 'good', effectiveWinPercentLoss: rawLoss };
  }
  if (rawLoss <= 10) {
    return { classification: 'inaccuracy', effectiveWinPercentLoss: rawLoss };
  }
  if (rawLoss <= 20) {
    return { classification: 'mistake', effectiveWinPercentLoss: rawLoss };
  }
  return { classification: 'blunder', effectiveWinPercentLoss: rawLoss };
}

export function createEmptyClassificationCounts(): ClassificationCounts {
  return {
    brilliant: 0,
    book: 0,
    best: 0,
    excellent: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  };
}

export function countClassifications(
  moves: Pick<MoveAnalysis, 'color' | 'classification'>[],
  color: PieceColor,
): ClassificationCounts {
  const counts = createEmptyClassificationCounts();
  for (const move of moves) {
    if (move.color === color) {
      counts[move.classification] += 1;
    }
  }
  return counts;
}

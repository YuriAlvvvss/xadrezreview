import type { EngineScore, PieceColor } from '../types/chess';

export interface ParsedUciInfo {
  depth: number;
  multipv: number;
  scoreType: 'cp' | 'mate';
  scoreValue: number;
  isBound: boolean;
  pvUci: string[];
}

export interface UciEvalSnapshot {
  depth: number;
  scoreType: 'cp' | 'mate';
  scoreValue: number;
  isExact: boolean;
  pvUci: string[];
}

export interface ParsedBestMove {
  bestMoveUci: string;
  ponderUci?: string;
}

const SCORE_REGEX = /\bscore\s+(cp|mate)\s+(-?\d+)/;
const DEPTH_REGEX = /\bdepth\s+(\d+)/;
const MULTIPV_REGEX = /\bmultipv\s+(\d+)/;
const BOUND_REGEX = /\b(upperbound|lowerbound)\b/;
const PV_REGEX = /\bpv\s+(.+)$/;
const BESTMOVE_REGEX = /^bestmove\s+(\S+)(?:\s+ponder\s+(\S+))?/;

/**
 * Extrai a cor de quem tem a vez de jogar a partir de uma FEN.
 */
export function getTurnFromFen(fen: string): PieceColor {
  const turn = fen.trim().split(/\s+/)[1];
  return turn === 'b' ? 'b' : 'w';
}

/**
 * Normaliza a pontuação retornada pelo Stockfish (sempre na perspectiva de quem tem a vez)
 * para a perspectiva absoluta das Brancas (+ Brancas, - Pretas).
 */
export function normalizeScoreToWhite(
  scoreType: 'cp' | 'mate',
  rawValue: number,
  turn: PieceColor,
): EngineScore {
  const sign = turn === 'b' ? -1 : 1;

  if (scoreType === 'mate') {
    if (rawValue === 0) {
      return {
        type: 'checkmate',
        winner: turn === 'w' ? 'b' : 'w',
      };
    }
    return {
      type: 'mate',
      value: rawValue * sign,
    };
  }

  const normalized = rawValue * sign;
  return {
    type: 'cp',
    value: normalized === 0 ? 0 : normalized,
  };
}

/**
 * Faz o parse de uma linha `info ...` do protocolo UCI.
 * Retorna null se a linha não contiver avaliação (`score cp` ou `score mate`).
 */
export function parseUciInfoLine(line: string): ParsedUciInfo | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('info ')) return null;

  const scoreMatch = SCORE_REGEX.exec(trimmed);
  if (!scoreMatch) return null;

  const scoreType = scoreMatch[1] as 'cp' | 'mate';
  const scoreValue = Number.parseInt(scoreMatch[2], 10);
  if (!Number.isFinite(scoreValue)) return null;

  const depthMatch = DEPTH_REGEX.exec(trimmed);
  const depth = depthMatch ? Number.parseInt(depthMatch[1], 10) : 0;

  const multipvMatch = MULTIPV_REGEX.exec(trimmed);
  const multipv = multipvMatch ? Number.parseInt(multipvMatch[1], 10) : 1;

  const isBound = BOUND_REGEX.test(trimmed);

  const pvMatch = PV_REGEX.exec(trimmed);
  const pvUci = pvMatch
    ? pvMatch[1]
        .trim()
        .split(/\s+/)
        .filter((token) => /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(token))
        .map((token) => token.toLowerCase())
    : [];

  return {
    depth,
    multipv,
    scoreType,
    scoreValue,
    isBound,
    pvUci,
  };
}

/**
 * Decide se a nova linha `info` deve atualizar o melhor snapshot acumulado.
 * Regra crítica: uma avaliação `upperbound`/`lowerbound` NUNCA sobrescreve uma
 * avaliação exata mais recente.
 */
export function mergeUciEvalSnapshot(
  current: UciEvalSnapshot | null,
  incoming: ParsedUciInfo,
): UciEvalSnapshot | null {
  // Na Fase 1 consideramos apenas a linha principal (MultiPV 1)
  if (incoming.multipv !== 1) return current;

  const incomingExact = !incoming.isBound;

  if (!current) {
    return {
      depth: incoming.depth,
      scoreType: incoming.scoreType,
      scoreValue: incoming.scoreValue,
      isExact: incomingExact,
      pvUci: incoming.pvUci,
    };
  }

  // Nunca rebaixar uma avaliação exata para um limite parcial (upperbound/lowerbound)
  if (current.isExact && !incomingExact) {
    return current;
  }

  // Uma avaliação exata sempre supera um limite parcial anterior
  if (!current.isExact && incomingExact) {
    return {
      depth: incoming.depth,
      scoreType: incoming.scoreType,
      scoreValue: incoming.scoreValue,
      isExact: true,
      pvUci: incoming.pvUci.length > 0 ? incoming.pvUci : current.pvUci,
    };
  }

  // Ambas são exatas (ou ambas são bounds): preferir maior ou igual profundidade
  if (incoming.depth >= current.depth) {
    return {
      depth: incoming.depth,
      scoreType: incoming.scoreType,
      scoreValue: incoming.scoreValue,
      isExact: incomingExact,
      pvUci: incoming.pvUci.length > 0 ? incoming.pvUci : current.pvUci,
    };
  }

  return current;
}

/**
 * Faz o parse de uma linha `bestmove ...`, tratando `(none)` de forma segura.
 */
export function parseBestMoveLine(line: string): ParsedBestMove | null {
  const match = BESTMOVE_REGEX.exec(line.trim());
  if (!match) return null;

  const rawBest = match[1].toLowerCase();
  const bestMoveUci =
    rawBest === '(none)' || rawBest === 'none' || rawBest === '0000' ? '' : rawBest;

  const rawPonder = match[2]?.toLowerCase();
  const ponderUci =
    rawPonder && rawPonder !== '(none)' && rawPonder !== 'none' ? rawPonder : undefined;

  return { bestMoveUci, ponderUci };
}

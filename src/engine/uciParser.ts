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

export interface MultiPvLineState {
  snapshot: UciEvalSnapshot | null;
  longestPvByFirstMove: Map<string, string[]>;
}

export interface ResolvedMultiPvLine {
  multipv: number;
  score: EngineScore;
  bestMoveUci: string;
  pvUci: string[];
  depth: number;
}

export const MAX_PV_LENGTH = 8;

const UCI_MOVE_REGEX = /^[a-h][1-8][a-h][1-8][qrbn]?$/i;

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
        .filter((token) => UCI_MOVE_REGEX.test(token))
        .slice(0, MAX_PV_LENGTH)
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
 * Atualiza o snapshot de avaliação de uma única linha (independentemente do índice `multipv`).
 * Regra crítica: uma avaliação `upperbound`/`lowerbound` NUNCA sobrescreve uma
 * avaliação exata mais recente.
 */
export function mergeUciEvalSnapshotForLine(
  current: UciEvalSnapshot | null,
  incoming: ParsedUciInfo,
): UciEvalSnapshot | null {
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
 * Decide se a nova linha `info` deve atualizar o melhor snapshot acumulado (MultiPV 1).
 */
export function mergeUciEvalSnapshot(
  current: UciEvalSnapshot | null,
  incoming: ParsedUciInfo,
): UciEvalSnapshot | null {
  if (incoming.multipv !== 1) return current;
  return mergeUciEvalSnapshotForLine(current, incoming);
}

function isPrefixOf(shorter: string[], longer: string[]): boolean {
  if (shorter.length > longer.length) return false;
  for (let i = 0; i < shorter.length; i++) {
    if (shorter[i] !== longer[i]) return false;
  }
  return true;
}

function updateLongestPvCache(
  cache: Map<string, string[]>,
  incoming: ParsedUciInfo,
): void {
  if (incoming.isBound || incoming.pvUci.length === 0) {
    return;
  }

  const candidate = incoming.pvUci.slice(0, MAX_PV_LENGTH);
  const firstMove = candidate[0];
  const existing = cache.get(firstMove);

  if (!existing) {
    cache.set(firstMove, candidate);
    return;
  }

  // Preferir a nova linha quando for igual/mais longa ou quando uma profundidade maior
  // encontrar uma continuação completa (5+ meios-lances) diferente de um mero prefixo curto.
  if (
    candidate.length >= existing.length ||
    (candidate.length >= 5 && !isPrefixOf(candidate, existing))
  ) {
    cache.set(firstMove, candidate);
  }
}

/**
 * Indexa a PV mais completa por primeiro lance UCI (`pv[0]`) na busca padrão (MultiPV 1),
 * ignorando linhas `upperbound`/`lowerbound` incompletas para proteger contra cortes de TT
 * sem nunca misturar a continuação de um lance candidato anterior com outro `bestmove`.
 */
export function updateLongestPvByFirstMove(
  cache: Map<string, string[]>,
  incoming: ParsedUciInfo,
): void {
  if (incoming.multipv !== 1) {
    return;
  }
  updateLongestPvCache(cache, incoming);
}

/**
 * Agrega linhas `info` em buscas `MultiPV >= 1`, mantendo snapshot e cache de PV por índice.
 */
export function updateMultiPvLineMap(
  lines: Map<number, MultiPvLineState>,
  incoming: ParsedUciInfo,
  maxMultiPv: number,
): void {
  if (incoming.multipv < 1 || incoming.multipv > maxMultiPv) {
    return;
  }

  let state = lines.get(incoming.multipv);
  if (!state) {
    state = {
      snapshot: null,
      longestPvByFirstMove: new Map<string, string[]>(),
    };
    lines.set(incoming.multipv, state);
  }

  state.snapshot = mergeUciEvalSnapshotForLine(state.snapshot, incoming);
  updateLongestPvCache(state.longestPvByFirstMove, incoming);
}

/**
 * Resolve as linhas finais de uma busca `MultiPV`, tratando com segurança posições com
 * menos lances legais que `maxMultiPv` (ex.: quando o motor devolve apenas 1 linha).
 */
export function resolveMultiPvLines(
  lines: ReadonlyMap<number, MultiPvLineState>,
  bestMove: ParsedBestMove,
  turn: PieceColor,
  fallbackDepth: number,
  maxMultiPv: number,
): ResolvedMultiPvLine[] {
  const resolved: ResolvedMultiPvLine[] = [];
  const seenFirstMoves = new Set<string>();

  for (let pvIndex = 1; pvIndex <= maxMultiPv; pvIndex++) {
    const state = lines.get(pvIndex);
    const snapshot = state?.snapshot ?? null;

    const rawFirstMove =
      pvIndex === 1
        ? bestMove.bestMoveUci || snapshot?.pvUci[0] || ''
        : snapshot?.pvUci[0] || '';
    const cleanFirstMove = rawFirstMove.trim().toLowerCase();

    if (!cleanFirstMove || !UCI_MOVE_REGEX.test(cleanFirstMove)) {
      if (pvIndex === 1 && snapshot) {
        resolved.push({
          multipv: 1,
          score: normalizeScoreToWhite(snapshot.scoreType, snapshot.scoreValue, turn),
          bestMoveUci: '',
          pvUci: [],
          depth: snapshot.depth || fallbackDepth,
        });
      }
      continue;
    }

    if (seenFirstMoves.has(cleanFirstMove)) {
      continue;
    }
    seenFirstMoves.add(cleanFirstMove);

    const score: EngineScore = snapshot
      ? normalizeScoreToWhite(snapshot.scoreType, snapshot.scoreValue, turn)
      : { type: 'cp', value: 0 };

    const pvUci = resolveFinalPvUci(
      cleanFirstMove,
      pvIndex === 1 ? bestMove.ponderUci : undefined,
      snapshot,
      state?.longestPvByFirstMove ?? new Map<string, string[]>(),
    );

    resolved.push({
      multipv: pvIndex,
      score,
      bestMoveUci: cleanFirstMove,
      pvUci,
      depth: snapshot?.depth || fallbackDepth,
    });
  }

  return resolved;
}

/**
 * Resolve a PV final alinhada exclusivamente ao `bestMoveUci` oficial da engine:
 * - Nunca combina continuações de outro lance candidato;
 * - Recupera a linha mais longa indexada por `bestMoveUci` se o último depth sofreu corte de TT;
 * - Usa `[bestMoveUci, ponderUci]` como fallback quando só há 1 lance registrado;
 * - Limita o resultado a `MAX_PV_LENGTH` (8 meios-lances).
 */
export function resolveFinalPvUci(
  bestMoveUci: string,
  ponderUci: string | undefined,
  bestSnapshot: UciEvalSnapshot | null,
  longestPvByFirstMove: ReadonlyMap<string, string[]>,
): string[] {
  const cleanBest = bestMoveUci.trim().toLowerCase();
  if (!cleanBest || !UCI_MOVE_REGEX.test(cleanBest)) {
    return [];
  }

  const snapshotPv =
    bestSnapshot && bestSnapshot.isExact && bestSnapshot.pvUci[0] === cleanBest
      ? bestSnapshot.pvUci.slice(0, MAX_PV_LENGTH)
      : [];

  const cachedPv = (longestPvByFirstMove.get(cleanBest) ?? []).slice(0, MAX_PV_LENGTH);

  let chosen: string[];
  if (snapshotPv.length >= 5 || snapshotPv.length >= cachedPv.length) {
    chosen = snapshotPv;
  } else {
    chosen = cachedPv;
  }

  if (chosen.length === 0) {
    chosen = [cleanBest];
  }

  const cleanPonder = ponderUci?.trim().toLowerCase();
  if (chosen.length === 1 && cleanPonder && UCI_MOVE_REGEX.test(cleanPonder)) {
    chosen = [cleanBest, cleanPonder];
  }

  return chosen.slice(0, MAX_PV_LENGTH);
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
    rawPonder && rawPonder !== '(none)' && rawPonder !== 'none' && UCI_MOVE_REGEX.test(rawPonder)
      ? rawPonder
      : undefined;

  return { bestMoveUci, ponderUci };
}

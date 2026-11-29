import { Chess, DEFAULT_POSITION } from 'chess.js';
import type {
  GameResult,
  GameSummary,
  ParsedGame,
  ParsedMove,
  PieceColor,
  PromotionPiece,
  TimeClass,
} from '../types/chess';

export class PgnParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PgnParseError';
  }
}

const VALID_PROMOTIONS = new Set<string>(['q', 'r', 'b', 'n']);

function toPromotionPiece(value?: string): PromotionPiece | undefined {
  if (!value) return undefined;
  const lower = value.toLowerCase();
  return VALID_PROMOTIONS.has(lower) ? (lower as PromotionPiece) : undefined;
}

/**
 * Normaliza espaços extras, quebras de linha e BOM, além de garantir [SetUp "1"]
 * quando um PGN traz [FEN "..."] sem o header SetUp explícito.
 */
export function normalizePgnInput(rawPgn: string): string {
  const cleaned = rawPgn
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .trim();

  if (!cleaned) return '';

  const hasFenHeader = /^\[FEN\s+"[^"]+"\]$/m.test(cleaned);
  const hasSetUpHeader = /^\[SetUp\s+"[^"]+"\]$/m.test(cleaned);

  if (hasFenHeader && !hasSetUpHeader) {
    return `[SetUp "1"]\n${cleaned}`;
  }

  return cleaned;
}

function extractMoveNumberFromFen(fen: string, fallbackPlyIndex: number): number {
  const parts = fen.trim().split(/\s+/);
  const parsed = Number.parseInt(parts[5] ?? '', 10);
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }
  return Math.floor(fallbackPlyIndex / 2) + 1;
}

/**
 * Faz o parse e validação completa de um PGN usando chess.js,
 * rejeitando partidas sem lances (abortadas) e extraindo o initialFen real.
 */
export function parsePgn(rawPgn: string): ParsedGame {
  const normalized = normalizePgnInput(rawPgn);

  if (!normalized) {
    throw new PgnParseError('Cole um PGN válido antes de continuar.');
  }

  const chess = new Chess();

  try {
    chess.loadPgn(normalized, { strict: false });
  } catch {
    throw new PgnParseError(
      'Não foi possível ler este PGN. Verifique se os lances estão completos e em notação padrão.',
    );
  }

  const verboseMoves = chess.history({ verbose: true });

  if (verboseMoves.length === 0) {
    throw new PgnParseError(
      'Esta partida não possui lances registrados (pode ter sido abortada antes do primeiro lance).',
    );
  }

  const initialFen = verboseMoves[0].before;
  const headers = chess.getHeaders();

  const moves: ParsedMove[] = verboseMoves.map((move, index) => {
    const promotion = toPromotionPiece(move.promotion);
    return {
      ply: index + 1,
      moveNumber: extractMoveNumberFromFen(move.before, index),
      color: move.color as PieceColor,
      san: move.san,
      uci: `${move.from}${move.to}${promotion ?? ''}`,
      from: move.from,
      to: move.to,
      promotion,
      fenBefore: move.before,
      fenAfter: move.after,
    };
  });

  const isCheckmate = chess.isCheckmate();
  const isDraw = !isCheckmate && chess.isDraw();
  const checkmateWinner: PieceColor | undefined = isCheckmate
    ? chess.turn() === 'w'
      ? 'b'
      : 'w'
    : undefined;

  return {
    initialFen,
    isCustomInitialFen: initialFen !== DEFAULT_POSITION,
    finalFen: chess.fen(),
    headers,
    moves,
    totalPlies: moves.length,
    fullMoves: Math.ceil(moves.length / 2),
    isCheckmate,
    isDraw,
    checkmateWinner,
  };
}

/**
 * Verifica rapidamente se um PGN é válido e contém pelo menos 1 lance.
 */
export function isValidPlayablePgn(rawPgn: string): boolean {
  try {
    parsePgn(rawPgn);
    return true;
  } catch {
    return false;
  }
}

/**
 * Converte um lance UCI (incluindo promoção de 5 caracteres, ex.: "e7e8q")
 * para notação SAN a partir de um FEN.
 */
export function uciToSan(fen: string, uci: string): string | undefined {
  const cleaned = uci.trim().toLowerCase();
  if (cleaned.length < 4) return undefined;

  const from = cleaned.slice(0, 2);
  const to = cleaned.slice(2, 4);
  const promotion = cleaned.length >= 5 ? toPromotionPiece(cleaned[4]) : undefined;

  try {
    const chess = new Chess(fen);
    const move = chess.move({ from, to, promotion });
    return move?.san;
  } catch {
    return undefined;
  }
}

export function formatTimeControl(raw?: string): string {
  if (!raw || raw === '-' || raw === '?') return 'Não informado';
  const trimmed = raw.trim();

  // Correspondência / Diária: "1/86400" ou "1/259200"
  const dailyMatch = /^1\/(\d+)$/.exec(trimmed);
  if (dailyMatch) {
    const seconds = Number.parseInt(dailyMatch[1], 10);
    const days = Math.max(1, Math.round(seconds / 86400));
    return days === 1 ? '1 dia' : `${days} dias`;
  }

  // Padrão segundos+incremento: "600", "180+2", "300+0"
  const standardMatch = /^(\d+)(?:\+(\d+))?$/.exec(trimmed);
  if (standardMatch) {
    const baseSeconds = Number.parseInt(standardMatch[1], 10);
    const increment = standardMatch[2] ? Number.parseInt(standardMatch[2], 10) : 0;

    if (baseSeconds < 60) {
      return increment > 0 ? `${baseSeconds}s+${increment}` : `${baseSeconds}s`;
    }

    const minutes = baseSeconds / 60;
    const formattedMinutes = Number.isInteger(minutes)
      ? String(minutes)
      : minutes.toFixed(1).replace(/\.0$/, '');
    return `${formattedMinutes}+${increment}`;
  }

  return trimmed;
}

export function inferTimeClass(rawTimeControl?: string): TimeClass {
  if (!rawTimeControl || rawTimeControl === '-' || rawTimeControl === '?') {
    return 'unknown';
  }
  const trimmed = rawTimeControl.trim();

  if (/^1\/\d+$/.test(trimmed)) return 'daily';

  const match = /^(\d+)(?:\+(\d+))?$/.exec(trimmed);
  if (!match) return 'unknown';

  const baseSeconds = Number.parseInt(match[1], 10);
  const increment = match[2] ? Number.parseInt(match[2], 10) : 0;
  // Estimativa padrão (base + 40 * incremento) usada pelo Lichess/Chess.com
  const estimatedTotal = baseSeconds + 40 * increment;

  if (estimatedTotal < 180) return 'bullet';
  if (estimatedTotal < 480) return 'blitz';
  if (estimatedTotal < 1500) return 'rapid';
  return 'classical';
}

function parseResultHeader(rawResult?: string, parsed?: ParsedGame): GameResult {
  if (rawResult === '1-0' || rawResult === '0-1' || rawResult === '1/2-1/2') {
    return rawResult;
  }
  if (parsed?.isCheckmate) {
    return parsed.checkmateWinner === 'w' ? '1-0' : '0-1';
  }
  if (parsed?.isDraw) {
    return '1/2-1/2';
  }
  return '*';
}

function parseRatingHeader(raw?: string): number | undefined {
  if (!raw) return undefined;
  const num = Number.parseInt(raw, 10);
  return Number.isFinite(num) && num > 0 ? num : undefined;
}

function parsePgnDate(headers: Record<string, string>): string | undefined {
  const dateStr = headers.UTCDate || headers.Date;
  if (!dateStr || dateStr.includes('?')) return undefined;
  const normalizedDate = dateStr.replace(/\./g, '-');
  const timeStr = headers.UTCTime && !headers.UTCTime.includes('?') ? headers.UTCTime : '12:00:00';
  const isoCandidate = `${normalizedDate}T${timeStr}Z`;
  const parsed = Date.parse(isoCandidate);
  return Number.isNaN(parsed) ? undefined : new Date(parsed).toISOString();
}

function cleanPlayerName(raw: string | undefined, fallback: string): string {
  if (!raw || raw.trim() === '' || raw.trim() === '?') return fallback;
  return raw.trim();
}

/**
 * Converte um PGN colado manualmente em GameSummary + ParsedGame prontos para revisão.
 */
export function parsePgnToGameSummary(
  rawPgn: string,
  overrides?: Partial<GameSummary>,
): { summary: GameSummary; parsed: ParsedGame } {
  const parsed = parsePgn(rawPgn);
  const h = parsed.headers;

  const rawTc = h.TimeControl;
  const summary: GameSummary = {
    id: overrides?.id ?? `pgn-${Date.now()}`,
    source: overrides?.source ?? 'pgn',
    url: overrides?.url ?? (h.Link?.startsWith('http') ? h.Link : undefined),
    pgn: normalizePgnInput(rawPgn),
    white: {
      username: cleanPlayerName(h.White, 'Brancas'),
      rating: parseRatingHeader(h.WhiteElo),
    },
    black: {
      username: cleanPlayerName(h.Black, 'Pretas'),
      rating: parseRatingHeader(h.BlackElo),
    },
    result: parseResultHeader(h.Result, parsed),
    termination: h.Termination && h.Termination !== '?' ? h.Termination : undefined,
    timeControl: formatTimeControl(rawTc),
    timeClass: inferTimeClass(rawTc),
    playedAt: parsePgnDate(h),
    eco: h.ECO && h.ECO !== '?' ? h.ECO : undefined,
    openingName: h.Opening && h.Opening !== '?' ? h.Opening : undefined,
    ...overrides,
  };

  return { summary, parsed };
}

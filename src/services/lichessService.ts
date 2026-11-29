import { formatTimeControl, isValidPlayablePgn } from '../core/pgnParser';
import type { GameResult, GameSummary, TimeClass } from '../types/chess';
import { ImportServiceError } from './chessComService';

interface LichessPlayerSide {
  user?: {
    id?: string;
    name?: string;
    title?: string;
  };
  rating?: number;
  aiLevel?: number;
}

interface LichessRawGame {
  id: string;
  variant?: string;
  speed?: string;
  status?: string;
  winner?: 'white' | 'black';
  createdAt?: number;
  lastMoveAt?: number;
  pgn?: string;
  daysPerTurn?: number;
  clock?: {
    initial: number;
    increment: number;
  };
  opening?: {
    eco?: string;
    name?: string;
  };
  players?: {
    white?: LichessPlayerSide;
    black?: LichessPlayerSide;
  };
}

const DRAW_STATUSES = new Set([
  'draw',
  'stalemate',
  'insufficientMaterialClaim',
]);

function mapLichessPlayerName(side: LichessPlayerSide | undefined, fallback: string): string {
  if (side?.user?.name) return side.user.name;
  if (side?.aiLevel) return `Stockfish Nível ${side.aiLevel}`;
  return fallback;
}

function mapLichessResult(game: LichessRawGame): GameResult {
  if (game.winner === 'white') return '1-0';
  if (game.winner === 'black') return '0-1';
  if (game.status && DRAW_STATUSES.has(game.status)) return '1/2-1/2';
  if (game.status === 'outoftime') return '1/2-1/2';
  return '*';
}

function mapLichessTermination(status?: string): string | undefined {
  if (!status) return undefined;
  const labels: Record<string, string> = {
    mate: 'Xeque-mate',
    resign: 'Desistência',
    outoftime: 'Tempo esgotado',
    stalemate: 'Afogamento',
    draw: 'Empate',
    timeout: 'Desconexão',
    cheat: 'Encerrada',
    noStart: 'Não iniciada',
    aborted: 'Abortada',
  };
  return labels[status];
}

function mapLichessTimeClass(speed?: string): TimeClass {
  switch (speed) {
    case 'ultraBullet':
    case 'bullet':
      return 'bullet';
    case 'blitz':
      return 'blitz';
    case 'rapid':
      return 'rapid';
    case 'classical':
      return 'classical';
    case 'correspondence':
      return 'daily';
    default:
      return 'unknown';
  }
}

function mapLichessTimeControl(game: LichessRawGame): string {
  if (game.clock) {
    return formatTimeControl(`${game.clock.initial}+${game.clock.increment}`);
  }
  if (game.daysPerTurn) {
    return game.daysPerTurn === 1 ? '1 dia' : `${game.daysPerTurn} dias`;
  }
  if (game.speed === 'correspondence') {
    return 'Correspondência';
  }
  return 'Não informado';
}

function toGameSummary(game: LichessRawGame, searchedUsername: string): GameSummary {
  const timestamp = game.lastMoveAt ?? game.createdAt;

  return {
    id: `lichess-${game.id}`,
    source: 'lichess',
    url: `https://lichess.org/${game.id}`,
    pgn: game.pgn!.trim(),
    white: {
      username: mapLichessPlayerName(game.players?.white, 'Brancas'),
      rating: game.players?.white?.rating,
    },
    black: {
      username: mapLichessPlayerName(game.players?.black, 'Pretas'),
      rating: game.players?.black?.rating,
    },
    result: mapLichessResult(game),
    termination: mapLichessTermination(game.status),
    timeControl: mapLichessTimeControl(game),
    timeClass: mapLichessTimeClass(game.speed),
    playedAt: timestamp ? new Date(timestamp).toISOString() : undefined,
    eco: game.opening?.eco,
    openingName: game.opening?.name,
    importedForUsername: searchedUsername,
  };
}

/**
 * Busca até 20 partidas recentes no Lichess via NDJSON (pgnInJson=true),
 * filtrando apenas variante standard e descartando partidas sem lances/abortadas.
 */
export async function fetchLichessGames(
  username: string,
  signal?: AbortSignal,
): Promise<GameSummary[]> {
  const cleanedUser = username.trim();

  if (!cleanedUser) {
    throw new ImportServiceError('Digite um apelido do Lichess para buscar partidas.');
  }

  const url = `https://lichess.org/api/games/user/${encodeURIComponent(cleanedUser)}?pgnInJson=true&opening=true&max=20`;

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: 'application/x-ndjson',
      },
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ImportServiceError(
      'Não foi possível conectar ao Lichess. Verifique sua conexão com a internet.',
    );
  }

  if (response.status === 404) {
    throw new ImportServiceError(`Usuário "${cleanedUser}" não encontrado no Lichess.`);
  }

  if (response.status === 429) {
    throw new ImportServiceError(
      'Limite de requisições do Lichess atingido. Aguarde alguns segundos e tente novamente.',
    );
  }

  if (!response.ok) {
    throw new ImportServiceError(
      `Erro ao consultar o Lichess (HTTP ${response.status}). Tente novamente.`,
    );
  }

  const rawText = await response.text();
  if (!rawText.trim()) {
    return [];
  }

  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const games: GameSummary[] = [];

  for (const line of lines) {
    let parsedLine: LichessRawGame;
    try {
      parsedLine = JSON.parse(line) as LichessRawGame;
    } catch {
      continue;
    }

    if (parsedLine.variant !== 'standard') continue;
    if (parsedLine.status === 'aborted' || parsedLine.status === 'noStart') continue;
    if (typeof parsedLine.pgn !== 'string' || !parsedLine.pgn.trim()) continue;
    if (!isValidPlayablePgn(parsedLine.pgn)) continue;

    games.push(toGameSummary(parsedLine, cleanedUser));
  }

  return games;
}

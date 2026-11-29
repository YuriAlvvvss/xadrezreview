import { formatTimeControl, inferTimeClass, isValidPlayablePgn } from '../core/pgnParser';
import type { GameResult, GameSummary, TimeClass } from '../types/chess';

export class ImportServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportServiceError';
  }
}

interface ChessComPlayer {
  username: string;
  rating?: number;
  result?: string;
}

interface ChessComRawGame {
  url?: string;
  uuid?: string;
  pgn?: string;
  time_control?: string;
  end_time?: number;
  time_class?: string;
  rules?: string;
  eco?: string;
  white?: ChessComPlayer;
  black?: ChessComPlayer;
}

interface ChessComArchivesResponse {
  archives?: string[];
}

interface ChessComMonthlyGamesResponse {
  games?: ChessComRawGame[];
}

const MAX_GAMES = 20;

const DRAW_RESULTS = new Set([
  'agreed',
  'repetition',
  'stalemate',
  'insufficient',
  '50move',
  'timevsinsufficient',
]);

function mapChessComResult(game: ChessComRawGame): GameResult {
  const whiteResult = game.white?.result;
  const blackResult = game.black?.result;

  if (whiteResult === 'win') return '1-0';
  if (blackResult === 'win') return '0-1';
  if ((whiteResult && DRAW_RESULTS.has(whiteResult)) || (blackResult && DRAW_RESULTS.has(blackResult))) {
    return '1/2-1/2';
  }

  const headerMatch = game.pgn?.match(/^\[Result\s+"([^"]+)"\]$/m);
  const raw = headerMatch?.[1];
  if (raw === '1-0' || raw === '0-1' || raw === '1/2-1/2') {
    return raw;
  }

  return '*';
}

function mapChessComTermination(game: ChessComRawGame): string | undefined {
  const codes = [game.white?.result, game.black?.result].filter(Boolean) as string[];
  const nonWin = codes.find((code) => code !== 'win');
  if (!nonWin) return undefined;

  const labels: Record<string, string> = {
    checkmated: 'Xeque-mate',
    resigned: 'Desistência',
    timeout: 'Tempo esgotado',
    abandoned: 'Abandono',
    stalemate: 'Afogamento',
    agreed: 'Empate por acordo',
    repetition: 'Empate por repetição',
    insufficient: 'Material insuficiente',
    timevsinsufficient: 'Tempo vs. material insuficiente',
    '50move': 'Regra dos 50 lances',
    bughousepartnerlose: 'Parceiro derrotado',
  };

  return labels[nonWin];
}

function mapChessComTimeClass(rawClass?: string, rawControl?: string): TimeClass {
  switch (rawClass) {
    case 'bullet':
      return 'bullet';
    case 'blitz':
      return 'blitz';
    case 'rapid':
      return 'rapid';
    case 'daily':
      return 'daily';
    default:
      return inferTimeClass(rawControl);
  }
}

function extractOpeningFromChessCom(game: ChessComRawGame): { eco?: string; openingName?: string } {
  const ecoHeader = game.pgn?.match(/^\[ECO\s+"([^"]+)"\]$/m)?.[1];
  let openingName: string | undefined;

  if (game.eco && game.eco.includes('/openings/')) {
    const slug = game.eco.split('/openings/')[1]?.split('?')[0];
    if (slug) {
      openingName = decodeURIComponent(slug)
        .replace(/-\d+\..*$/, '')
        .replace(/-/g, ' ')
        .trim();
    }
  }

  return {
    eco: ecoHeader && ecoHeader !== '?' ? ecoHeader : undefined,
    openingName: openingName || undefined,
  };
}

function toGameSummary(
  game: ChessComRawGame,
  index: number,
  searchedUsername: string,
): GameSummary {
  const { eco, openingName } = extractOpeningFromChessCom(game);
  const pgn = game.pgn!.trim();

  return {
    id: `chesscom-${game.uuid ?? game.end_time ?? index}-${index}`,
    source: 'chesscom',
    url: game.url,
    pgn,
    white: {
      username: game.white?.username ?? 'Brancas',
      rating: game.white?.rating,
    },
    black: {
      username: game.black?.username ?? 'Pretas',
      rating: game.black?.rating,
    },
    result: mapChessComResult(game),
    termination: mapChessComTermination(game),
    timeControl: formatTimeControl(game.time_control),
    timeClass: mapChessComTimeClass(game.time_class, game.time_control),
    playedAt: game.end_time ? new Date(game.end_time * 1000).toISOString() : undefined,
    eco,
    openingName,
    importedForUsername: searchedUsername,
  };
}

async function fetchJson<T>(url: string, errorContext: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ImportServiceError(
      'Não foi possível conectar ao Chess.com. Verifique sua conexão com a internet.',
    );
  }

  if (response.status === 404) {
    throw new ImportServiceError(errorContext);
  }

  if (response.status === 429) {
    throw new ImportServiceError(
      'Limite de requisições do Chess.com atingido. Aguarde alguns segundos e tente novamente.',
    );
  }

  if (!response.ok) {
    throw new ImportServiceError(
      `Erro ao consultar o Chess.com (HTTP ${response.status}). Tente novamente.`,
    );
  }

  return (await response.json()) as T;
}

/**
 * Busca até 20 partidas recentes válidas (xadrez padrão com PGN jogável)
 * usando os últimos arquivos mensais disponíveis em /games/archives.
 */
export async function fetchChessComGames(
  username: string,
  signal?: AbortSignal,
): Promise<GameSummary[]> {
  const displayName = username.trim();
  const normalizedUser = displayName.toLowerCase();

  if (!normalizedUser) {
    throw new ImportServiceError('Digite um apelido do Chess.com para buscar partidas.');
  }

  const archivesUrl = `https://api.chess.com/pub/player/${encodeURIComponent(normalizedUser)}/games/archives`;
  const archivesData = await fetchJson<ChessComArchivesResponse>(
    archivesUrl,
    `Usuário "${displayName}" não encontrado no Chess.com.`,
    signal,
  );

  const archives = Array.isArray(archivesData.archives) ? archivesData.archives : [];
  if (archives.length === 0) {
    return [];
  }

  // Pega o último mês disponível e, se tiver menos de 20 partidas válidas, também o penúltimo
  const candidateArchives = archives.slice(-2).reverse();
  const collected: Array<{ summary: GameSummary; endTime: number }> = [];

  for (const archiveUrl of candidateArchives) {
    if (collected.length >= MAX_GAMES) break;

    const monthlyData = await fetchJson<ChessComMonthlyGamesResponse>(
      archiveUrl,
      `Não foi possível carregar o histórico recente de "${displayName}" no Chess.com.`,
      signal,
    );

    const games = Array.isArray(monthlyData.games) ? [...monthlyData.games].reverse() : [];

    for (let i = 0; i < games.length && collected.length < MAX_GAMES; i++) {
      const game = games[i];
      if (game.rules !== 'chess') continue;
      if (typeof game.pgn !== 'string' || !game.pgn.trim()) continue;
      if (!isValidPlayablePgn(game.pgn)) continue;

      collected.push({
        summary: toGameSummary(game, collected.length, displayName),
        endTime: game.end_time ?? 0,
      });
    }
  }

  collected.sort((a, b) => b.endTime - a.endTime);
  return collected.slice(0, MAX_GAMES).map((item) => item.summary);
}

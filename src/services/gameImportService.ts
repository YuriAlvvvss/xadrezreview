import type { GameSummary } from '../types/chess';
import { fetchChessComGames, ImportServiceError } from './chessComService';
import { fetchLichessGames } from './lichessService';

export type ImportPlatform = 'chesscom' | 'lichess';

export { ImportServiceError };

export async function fetchRecentGames(
  platform: ImportPlatform,
  username: string,
  signal?: AbortSignal,
): Promise<GameSummary[]> {
  if (platform === 'chesscom') {
    return fetchChessComGames(username, signal);
  }
  return fetchLichessGames(username, signal);
}

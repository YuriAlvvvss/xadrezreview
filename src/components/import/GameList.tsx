import { Calendar, ChevronRight, Clock, Flame, Hourglass, Timer, Zap } from 'lucide-react';
import type { GameSummary, TimeClass } from '../../types/chess';

interface GameListProps {
  games: GameSummary[];
  searchedUsername: string;
  platformLabel: string;
  onSelectGame: (game: GameSummary) => void;
}

type UserOutcome = 'win' | 'draw' | 'loss' | 'unknown';

function getUserOutcome(game: GameSummary, searchedUsername: string): {
  outcome: UserOutcome;
  userSide: 'w' | 'b' | null;
} {
  const target = searchedUsername.trim().toLowerCase();
  if (!target) return { outcome: 'unknown', userSide: null };

  const isWhite = game.white.username.toLowerCase() === target;
  const isBlack = game.black.username.toLowerCase() === target;
  const userSide: 'w' | 'b' | null = isWhite ? 'w' : isBlack ? 'b' : null;

  if (!userSide) return { outcome: 'unknown', userSide: null };
  if (game.result === '1/2-1/2') return { outcome: 'draw', userSide };
  if (game.result === '1-0') return { outcome: userSide === 'w' ? 'win' : 'loss', userSide };
  if (game.result === '0-1') return { outcome: userSide === 'b' ? 'win' : 'loss', userSide };

  return { outcome: 'unknown', userSide };
}

function formatPlayedDate(isoDate?: string): string {
  if (!isoDate) return 'Data indisponível';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Data indisponível';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function getTimeClassMeta(timeClass: TimeClass): {
  label: string;
  icon: typeof Zap;
  colorClass: string;
} {
  switch (timeClass) {
    case 'bullet':
      return { label: 'Bullet', icon: Flame, colorClass: 'text-amber-400' };
    case 'blitz':
      return { label: 'Blitz', icon: Zap, colorClass: 'text-yellow-400' };
    case 'rapid':
      return { label: 'Rápida', icon: Timer, colorClass: 'text-emerald-400' };
    case 'classical':
      return { label: 'Clássica', icon: Hourglass, colorClass: 'text-sky-400' };
    case 'daily':
      return { label: 'Diária', icon: Calendar, colorClass: 'text-violet-400' };
    default:
      return { label: 'Partida', icon: Clock, colorClass: 'text-slate-400' };
  }
}

const OUTCOME_STYLES: Record<
  UserOutcome,
  {
    label: string;
    badgeClass: string;
    borderClass: string;
  }
> = {
  win: {
    label: 'Vitória',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40',
    borderClass: 'border-l-emerald-500',
  },
  draw: {
    label: 'Empate',
    badgeClass: 'bg-slate-500/20 text-slate-200 ring-1 ring-slate-500/40',
    borderClass: 'border-l-slate-400',
  },
  loss: {
    label: 'Derrota',
    badgeClass: 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/40',
    borderClass: 'border-l-rose-500',
  },
  unknown: {
    label: 'Finalizada',
    badgeClass: 'bg-slate-800 text-slate-300 ring-1 ring-slate-700',
    borderClass: 'border-l-slate-700',
  },
};

export function GameList({
  games,
  searchedUsername,
  platformLabel,
  onSelectGame,
}: GameListProps) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <h3 className="text-sm font-semibold text-slate-200">
          {games.length === 1
            ? '1 partida recente encontrada'
            : `${games.length} partidas recentes encontradas`}
          <span className="font-normal text-slate-400">
            {' '}
            para <strong className="text-white">{searchedUsername}</strong> ({platformLabel})
          </span>
        </h3>
        <span className="text-xs text-slate-500">Clique em uma partida para revisar</span>
      </div>

      <div className="grid gap-2.5">
        {games.map((game) => {
          const { outcome, userSide } = getUserOutcome(game, searchedUsername);
          const outcomeStyle = OUTCOME_STYLES[outcome];
          const tcMeta = getTimeClassMeta(game.timeClass);
          const TimeIcon = tcMeta.icon;

          return (
            <button
              key={game.id}
              type="button"
              onClick={() => onSelectGame(game)}
              className={`group flex w-full cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-800/90 border-l-4 ${outcomeStyle.borderClass} bg-slate-900/75 p-4 text-left transition hover:border-slate-700 hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/50`}
            >
              <div className="min-w-0 flex-1 space-y-2">
                {/* Jogadores */}
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm border border-slate-400 bg-slate-100"
                      title="Brancas"
                    />
                    <span
                      className={`truncate text-sm ${
                        userSide === 'w' ? 'font-bold text-white' : 'font-medium text-slate-200'
                      }`}
                    >
                      {game.white.username}
                    </span>
                    {game.white.rating && (
                      <span className="shrink-0 text-xs text-slate-400">
                        ({game.white.rating})
                      </span>
                    )}
                  </div>

                  <span className="hidden text-xs font-medium text-slate-500 sm:inline">vs</span>

                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-sm border border-slate-500 bg-slate-800"
                      title="Pretas"
                    />
                    <span
                      className={`truncate text-sm ${
                        userSide === 'b' ? 'font-bold text-white' : 'font-medium text-slate-200'
                      }`}
                    >
                      {game.black.username}
                    </span>
                    {game.black.rating && (
                      <span className="shrink-0 text-xs text-slate-400">
                        ({game.black.rating})
                      </span>
                    )}
                  </div>
                </div>

                {/* Metadados */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <TimeIcon className={`h-3.5 w-3.5 ${tcMeta.colorClass}`} />
                    <span>{tcMeta.label}</span>
                    <span className="text-slate-500">•</span>
                    <span className="text-slate-300">{game.timeControl}</span>
                  </span>

                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-slate-500" />
                    <span>{formatPlayedDate(game.playedAt)}</span>
                  </span>

                  {game.termination && (
                    <span className="hidden text-slate-500 sm:inline">• {game.termination}</span>
                  )}

                  {game.openingName && (
                    <span className="hidden max-w-xs truncate text-slate-500 sm:inline">
                      • {game.eco ? `${game.eco} ` : ''}
                      {game.openingName}
                    </span>
                  )}
                </div>
              </div>

              {/* Resultado + seta */}
              <div className="flex shrink-0 items-center gap-3">
                <div className="flex flex-col items-end gap-1">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${outcomeStyle.badgeClass}`}
                  >
                    {outcome !== 'unknown' ? outcomeStyle.label : game.result}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {game.result === '1/2-1/2' ? '½–½' : game.result}
                  </span>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-emerald-400" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

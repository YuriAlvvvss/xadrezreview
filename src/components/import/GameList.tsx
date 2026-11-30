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

  if (!userSide) return { outcome: 'unknown', userSide };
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
      return { label: 'Partida', icon: Clock, colorClass: 'text-[#b5b0a6]' };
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
    badgeClass: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/35',
    borderClass: 'border-l-emerald-500',
  },
  draw: {
    label: 'Empate',
    badgeClass: 'bg-white/[0.08] text-[#f3f1ed] ring-1 ring-white/[0.14]',
    borderClass: 'border-l-[#7d7870]',
  },
  loss: {
    label: 'Derrota',
    badgeClass: 'bg-red-500/15 text-red-300 ring-1 ring-red-500/35',
    borderClass: 'border-l-red-500',
  },
  unknown: {
    label: 'Finalizada',
    badgeClass: 'bg-[#2e2c28] text-[#b5b0a6] ring-1 ring-white/[0.08]',
    borderClass: 'border-l-white/[0.16]',
  },
};

export function GameList({
  games,
  searchedUsername,
  platformLabel,
  onSelectGame,
}: GameListProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <h3 className="text-xs font-semibold text-[#f3f1ed] sm:text-sm">
          <span className="tabular-nums">
            {games.length === 1
              ? '1 partida recente'
              : `${games.length} partidas recentes`}
          </span>
          <span className="font-normal text-[#b5b0a6]">
            {' '}
            de <strong className="text-[#f3f1ed]">{searchedUsername}</strong> ({platformLabel})
          </span>
        </h3>
        <span className="text-xs text-[#7d7870]">Clique para revisar</span>
      </div>

      <div className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#1a1916] divide-y divide-white/[0.06]">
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
              className={`group flex w-full cursor-pointer items-center justify-between gap-3 border-l-[3px] ${outcomeStyle.borderClass} bg-[#21201d] px-3.5 py-3 text-left transition hover:bg-[#262421] focus:outline-none focus-visible:bg-[#2e2c28]`}
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                {/* Jogadores */}
                <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-[2px] border border-white/30 bg-[#f3f1ed]"
                      title="Brancas"
                    />
                    <span
                      className={`truncate text-sm ${
                        userSide === 'w'
                          ? 'font-bold text-[#f3f1ed]'
                          : 'font-medium text-[#b5b0a6]'
                      }`}
                    >
                      {game.white.username}
                    </span>
                    {game.white.rating && (
                      <span className="shrink-0 font-mono text-xs tabular-nums text-[#7d7870]">
                        ({game.white.rating})
                      </span>
                    )}
                  </div>

                  <span className="hidden text-xs text-[#7d7870] sm:inline">vs</span>

                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-[2px] border border-white/25 bg-[#161512]"
                      title="Pretas"
                    />
                    <span
                      className={`truncate text-sm ${
                        userSide === 'b'
                          ? 'font-bold text-[#f3f1ed]'
                          : 'font-medium text-[#b5b0a6]'
                      }`}
                    >
                      {game.black.username}
                    </span>
                    {game.black.rating && (
                      <span className="shrink-0 font-mono text-xs tabular-nums text-[#7d7870]">
                        ({game.black.rating})
                      </span>
                    )}
                  </div>
                </div>

                {/* Metadados */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#7d7870]">
                  <span className="inline-flex items-center gap-1">
                    <TimeIcon className={`h-3.5 w-3.5 ${tcMeta.colorClass}`} />
                    <span className="text-[#b5b0a6]">{tcMeta.label}</span>
                    <span>•</span>
                    <span className="font-mono tabular-nums text-[#b5b0a6]">
                      {game.timeControl}
                    </span>
                  </span>

                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Calendar className="h-3 w-3" />
                    <span>{formatPlayedDate(game.playedAt)}</span>
                  </span>

                  {game.termination && (
                    <span className="hidden sm:inline">• {game.termination}</span>
                  )}

                  {game.openingName && (
                    <span className="hidden max-w-xs truncate sm:inline">
                      • {game.eco ? `${game.eco} ` : ''}
                      {game.openingName}
                    </span>
                  )}
                </div>
              </div>

              {/* Resultado + seta */}
              <div className="flex shrink-0 items-center gap-2.5">
                <div className="flex flex-col items-end gap-0.5">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${outcomeStyle.badgeClass}`}
                  >
                    {outcome !== 'unknown' ? outcomeStyle.label : game.result}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[#7d7870]">
                    {game.result === '1/2-1/2' ? '½–½' : game.result}
                  </span>
                </div>
                <ChevronRight className="h-4 w-4 text-[#7d7870] transition group-hover:translate-x-0.5 group-hover:text-emerald-400" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

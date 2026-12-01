import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FlipVertical2,
} from 'lucide-react';

export type NavigationMode = 'game' | 'pv' | 'sandbox' | 'retry';

interface NavigationControlsProps {
  currentPly: number;
  totalPlies: number;
  mode?: NavigationMode;
  onFirst: () => void;
  onPrev: () => void;
  onNext: () => void;
  onLast: () => void;
  onFlip: () => void;
}

export function NavigationControls({
  currentPly,
  totalPlies,
  mode = 'game',
  onFirst,
  onPrev,
  onNext,
  onLast,
  onFlip,
}: NavigationControlsProps) {
  const isAtStart = currentPly <= 0;
  const isAtEnd = currentPly >= totalPlies;
  const isPv = mode === 'pv';
  const isSandbox = mode === 'sandbox';
  const isRetry = mode === 'retry';

  const btnBase = isPv
    ? 'flex h-10 lg:h-9 flex-1 cursor-pointer items-center justify-center rounded-lg bg-emerald-950/55 text-emerald-100 ring-1 ring-emerald-500/35 transition hover:bg-emerald-900/60 hover:text-white hover:ring-emerald-400/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-emerald-950/55 disabled:hover:ring-emerald-500/35'
    : isSandbox
      ? 'flex h-10 lg:h-9 flex-1 cursor-pointer items-center justify-center rounded-lg bg-indigo-950/55 text-indigo-100 ring-1 ring-indigo-400/35 transition hover:bg-indigo-900/60 hover:text-white hover:ring-indigo-400/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-indigo-950/55 disabled:hover:ring-indigo-400/35'
      : isRetry
        ? 'flex h-10 lg:h-9 flex-1 cursor-pointer items-center justify-center rounded-lg bg-amber-950/45 text-amber-100 ring-1 ring-amber-400/35 transition hover:bg-amber-900/50 hover:text-white hover:ring-amber-400/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-amber-950/45 disabled:hover:ring-amber-400/35'
        : 'flex h-10 lg:h-9 flex-1 cursor-pointer items-center justify-center rounded-lg bg-[#2e2c28] text-[#f3f1ed] ring-1 ring-white/[0.08] transition hover:bg-[#383530] hover:text-white hover:ring-white/[0.15] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-[#2e2c28] disabled:hover:ring-white/[0.08]';

  const flipClass = isPv
    ? 'bg-emerald-950/55 text-emerald-200 ring-emerald-500/35 hover:bg-emerald-900/60 hover:text-white hover:ring-emerald-400/55 focus-visible:ring-emerald-400'
    : isSandbox
      ? 'bg-indigo-950/55 text-indigo-200 ring-indigo-400/35 hover:bg-indigo-900/60 hover:text-white hover:ring-indigo-400/55 focus-visible:ring-indigo-400'
      : isRetry
        ? 'bg-amber-950/45 text-amber-200 ring-amber-400/35 hover:bg-amber-900/50 hover:text-white hover:ring-amber-400/55 focus-visible:ring-amber-400'
        : 'bg-[#2e2c28] text-[#b5b0a6] ring-white/[0.08] hover:bg-[#383530] hover:text-emerald-300 hover:ring-emerald-500/35 focus-visible:ring-emerald-400';

  const labels = isPv
    ? {
        toolbar: 'Controles de navegação da continuação',
        first: 'Primeiro lance da continuação (↑)',
        firstAria: 'Ir para primeiro lance da continuação',
        prev: 'Lance anterior da continuação (←)',
        prevAria: 'Lance anterior da continuação',
        next: 'Próximo lance da continuação (→)',
        nextAria: 'Próximo lance da continuação',
        last: 'Último lance da continuação (↓)',
        lastAria: 'Ir para último lance da continuação',
      }
    : isSandbox
      ? {
          toolbar: 'Controles de navegação do modo livre',
          first: 'Posição base da exploração (↑)',
          firstAria: 'Ir para posição base da exploração livre',
          prev: 'Lance anterior da exploração (←)',
          prevAria: 'Lance anterior da exploração livre',
          next: 'Próximo lance da exploração (→)',
          nextAria: 'Próximo lance da exploração livre',
          last: 'Último lance da exploração (↓)',
          lastAria: 'Ir para último lance da exploração livre',
        }
      : {
          toolbar: 'Controles de navegação',
          first: 'Posição inicial (↑)',
          firstAria: 'Ir para posição inicial',
          prev: 'Lance anterior (←)',
          prevAria: 'Lance anterior',
          next: 'Próximo lance (→)',
          nextAria: 'Próximo lance',
          last: 'Último lance (↓)',
          lastAria: 'Ir para último lance',
        };

  return (
    <div className="flex items-center gap-1.5" role="toolbar" aria-label={labels.toolbar}>
      <button
        type="button"
        onClick={onFirst}
        disabled={isAtStart}
        title={labels.first}
        aria-label={labels.firstAria}
        className={btnBase}
      >
        <ChevronsLeft className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={onPrev}
        disabled={isAtStart}
        title={labels.prev}
        aria-label={labels.prevAria}
        className={btnBase}
      >
        <ChevronLeft className="h-5 w-5" />
      </button>

      <button
        type="button"
        onClick={onNext}
        disabled={isAtEnd}
        title={labels.next}
        aria-label={labels.nextAria}
        className={btnBase}
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      <button
        type="button"
        onClick={onLast}
        disabled={isAtEnd}
        title={labels.last}
        aria-label={labels.lastAria}
        className={btnBase}
      >
        <ChevronsRight className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={onFlip}
        title="Virar tabuleiro (F)"
        aria-label="Virar tabuleiro"
        className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg ring-1 transition focus-visible:outline-none focus-visible:ring-2 lg:h-9 lg:w-9 ${flipClass}`}
      >
        <FlipVertical2 className="h-4 w-4" />
      </button>
    </div>
  );
}

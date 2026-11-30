import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FlipVertical2,
} from 'lucide-react';

interface NavigationControlsProps {
  currentPly: number;
  totalPlies: number;
  mode?: 'game' | 'pv';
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

  const btnBase = isPv
    ? 'flex h-10 flex-1 cursor-pointer items-center justify-center rounded-xl border border-emerald-500/35 bg-emerald-950/35 text-emerald-100 transition hover:border-emerald-400/60 hover:bg-emerald-900/45 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-emerald-500/35 disabled:hover:bg-emerald-950/35'
    : 'flex h-10 flex-1 cursor-pointer items-center justify-center rounded-xl border border-slate-800 bg-slate-900/90 text-slate-200 transition hover:border-slate-700 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-slate-900/90';

  return (
    <div
      className="flex items-center gap-1.5"
      role="toolbar"
      aria-label={isPv ? 'Controles de navegação da continuação' : 'Controles de navegação'}
    >
      <button
        type="button"
        onClick={onFirst}
        disabled={isAtStart}
        title={isPv ? 'Primeiro lance da continuação (↑)' : 'Posição inicial (↑)'}
        aria-label={isPv ? 'Ir para primeiro lance da continuação' : 'Ir para posição inicial'}
        className={btnBase}
      >
        <ChevronsLeft className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={onPrev}
        disabled={isAtStart}
        title={isPv ? 'Lance anterior da continuação (←)' : 'Lance anterior (←)'}
        aria-label={isPv ? 'Lance anterior da continuação' : 'Lance anterior'}
        className={btnBase}
      >
        <ChevronLeft className="h-5 w-5" />
      </button>

      <button
        type="button"
        onClick={onNext}
        disabled={isAtEnd}
        title={isPv ? 'Próximo lance da continuação (→)' : 'Próximo lance (→)'}
        aria-label={isPv ? 'Próximo lance da continuação' : 'Próximo lance'}
        className={btnBase}
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      <button
        type="button"
        onClick={onLast}
        disabled={isAtEnd}
        title={isPv ? 'Último lance da continuação (↓)' : 'Último lance (↓)'}
        aria-label={isPv ? 'Ir para último lance da continuação' : 'Ir para último lance'}
        className={btnBase}
      >
        <ChevronsRight className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={onFlip}
        title="Virar tabuleiro (F)"
        aria-label="Virar tabuleiro"
        className={`flex h-10 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
          isPv
            ? 'border-emerald-500/35 bg-emerald-950/35 text-emerald-200 hover:border-emerald-400/60 hover:bg-emerald-900/45 hover:text-white'
            : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-emerald-500/40 hover:bg-slate-800 hover:text-emerald-300'
        }`}
      >
        <FlipVertical2 className="h-4 w-4" />
      </button>
    </div>
  );
}

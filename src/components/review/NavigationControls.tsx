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
  onFirst: () => void;
  onPrev: () => void;
  onNext: () => void;
  onLast: () => void;
  onFlip: () => void;
}

export function NavigationControls({
  currentPly,
  totalPlies,
  onFirst,
  onPrev,
  onNext,
  onLast,
  onFlip,
}: NavigationControlsProps) {
  const isAtStart = currentPly <= 0;
  const isAtEnd = currentPly >= totalPlies;

  const btnBase =
    'flex h-10 flex-1 cursor-pointer items-center justify-center rounded-xl border border-slate-800 bg-slate-900/90 text-slate-200 transition hover:border-slate-700 hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-slate-900/90';

  return (
    <div className="flex items-center gap-1.5" role="toolbar" aria-label="Controles de navegação">
      <button
        type="button"
        onClick={onFirst}
        disabled={isAtStart}
        title="Posição inicial (↑)"
        aria-label="Ir para posição inicial"
        className={btnBase}
      >
        <ChevronsLeft className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={onPrev}
        disabled={isAtStart}
        title="Lance anterior (←)"
        aria-label="Lance anterior"
        className={btnBase}
      >
        <ChevronLeft className="h-5 w-5" />
      </button>

      <button
        type="button"
        onClick={onNext}
        disabled={isAtEnd}
        title="Próximo lance (→)"
        aria-label="Próximo lance"
        className={btnBase}
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      <button
        type="button"
        onClick={onLast}
        disabled={isAtEnd}
        title="Último lance (↓)"
        aria-label="Ir para último lance"
        className={btnBase}
      >
        <ChevronsRight className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={onFlip}
        title="Virar tabuleiro (F)"
        aria-label="Virar tabuleiro"
        className="flex h-10 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-800 bg-slate-900/90 text-slate-300 transition hover:border-emerald-500/40 hover:bg-slate-800 hover:text-emerald-300"
      >
        <FlipVertical2 className="h-4 w-4" />
      </button>
    </div>
  );
}

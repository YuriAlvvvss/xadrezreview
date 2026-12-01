import { useEffect, useMemo, useRef } from 'react';
import { CLASSIFICATION_META } from '../../core/classifier';
import type { MoveAnalysis } from '../../types/chess';
import { ClassificationBadgeIcon } from './ClassificationBadgeIcon';

interface MoveListProps {
  moves: MoveAnalysis[];
  currentPly: number;
  isExploringPv?: boolean;
  isSandbox?: boolean;
  isRetry?: boolean;
  onSelectPly: (ply: number) => void;
}

interface MoveRow {
  moveNumber: number;
  white?: MoveAnalysis;
  black?: MoveAnalysis;
}

export function MoveList({
  moves,
  currentPly,
  isExploringPv = false,
  isSandbox = false,
  isRetry = false,
  onSelectPly,
}: MoveListProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);
  const hasMountedRef = useRef(false);

  const rows = useMemo<MoveRow[]>(() => {
    const grouped: MoveRow[] = [];

    for (const move of moves) {
      const last = grouped[grouped.length - 1];
      if (move.color === 'w' || !last || last.moveNumber !== move.moveNumber) {
        grouped.push({
          moveNumber: move.moveNumber,
          white: move.color === 'w' ? move : undefined,
          black: move.color === 'b' ? move : undefined,
        });
      } else {
        last.black = move;
      }
    }

    return grouped;
  }, [moves]);

  // Auto-scroll contido exclusivamente no container da lista (sem rolar a página externa)
  useEffect(() => {
    const container = containerRef.current;
    const scrollBehavior: ScrollBehavior = hasMountedRef.current ? 'smooth' : 'auto';
    hasMountedRef.current = true;

    if (!container) return;

    if (currentPly === 0) {
      container.scrollTo({ top: 0, behavior: scrollBehavior });
      return;
    }

    const activeEl = activeMoveRef.current;
    if (!activeEl) return;

    const containerRect = container.getBoundingClientRect();
    const elRect = activeEl.getBoundingClientRect();
    const padding = 10;

    if (elRect.top < containerRect.top + padding) {
      const delta = elRect.top - (containerRect.top + padding);
      container.scrollTo({
        top: Math.max(0, container.scrollTop + delta),
        behavior: scrollBehavior,
      });
    } else if (elRect.bottom > containerRect.bottom - padding) {
      const delta = elRect.bottom - (containerRect.bottom - padding);
      container.scrollTo({
        top: container.scrollTop + delta,
        behavior: scrollBehavior,
      });
    }
  }, [currentPly]);

  const renderMoveCell = (move: MoveAnalysis | undefined) => {
    if (!move) {
      return <span className="px-2.5 py-1 font-mono text-xs text-[#57534e]">—</span>;
    }

    const isActive = move.ply === currentPly;
    const meta = CLASSIFICATION_META[move.classification];
    const isBook = move.classification === 'book';
    const openingHint =
      isBook && move.opening
        ? ` — ${move.opening.eco ? `${move.opening.eco} • ` : ''}${move.opening.name}`
        : '';

    return (
      <button
        ref={isActive ? activeMoveRef : undefined}
        type="button"
        onClick={() => onSelectPly(move.ply)}
        title={
          (isExploringPv || isSandbox || isRetry) && isActive
            ? `${meta.label} (${move.san}) — Clique para voltar à partida neste lance`
            : `${meta.label} (${move.san})${openingHint}`
        }
        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1 text-left font-mono text-xs transition ${
          isActive
            ? isRetry
              ? 'bg-amber-500/15 font-semibold text-amber-100 ring-1 ring-amber-400/45'
              : isSandbox
                ? 'bg-indigo-500/15 font-semibold text-indigo-100 ring-1 ring-indigo-400/45'
                : isExploringPv
                  ? 'bg-emerald-500/12 font-semibold text-emerald-100 ring-1 ring-emerald-400/45'
                  : 'bg-emerald-500/20 font-bold text-[#f3f1ed] ring-1 ring-emerald-500/55'
            : 'text-[#f3f1ed]/90 hover:bg-[#2e2c28] hover:text-white'
        }`}
      >
        <span className="truncate">{move.san}</span>
        <ClassificationBadgeIcon
          kind={move.classification}
          size="xs"
          label={meta.label}
          decorative={false}
        />
      </button>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Cabeçalho compacto das 2 colunas + atalho Início */}
      <div className="flex shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#1a1916]/65 px-2.5 py-1 text-[11px] font-medium text-[#7d7870]">
        <div className="grid flex-1 grid-cols-[2.25rem_1fr_1fr] items-center">
          <span className="pl-1">#</span>
          <span className="px-2.5">Brancas</span>
          <span className="px-2.5">Pretas</span>
        </div>

        <button
          type="button"
          onClick={() => onSelectPly(0)}
          className={`shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
            currentPly === 0
              ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/35'
              : 'text-[#b5b0a6] hover:bg-[#2e2c28] hover:text-[#f3f1ed]'
          }`}
        >
          Início
        </button>
      </div>

      {/* Área rolável ocupando 100% da altura restante no desktop (e max-h-[300px] no mobile) */}
      <div
        ref={containerRef}
        className="max-h-[300px] flex-1 overflow-y-auto p-1.5 lg:max-h-none"
      >
        <div className="space-y-0.5">
          {rows.map((row) => (
            <div
              key={`${row.moveNumber}-${row.white?.ply ?? 'x'}-${row.black?.ply ?? 'x'}`}
              className="grid grid-cols-[2.25rem_1fr_1fr] items-center gap-1 rounded-md px-1 py-0.5 odd:bg-[#1a1916]/45"
            >
              <span className="pl-1.5 font-mono text-[11px] tabular-nums text-[#7d7870]">
                {row.moveNumber}.
              </span>
              {renderMoveCell(row.white)}
              {renderMoveCell(row.black)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

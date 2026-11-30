import { useEffect, useMemo, useRef } from 'react';
import { CLASSIFICATION_META } from '../../core/classifier';
import type { MoveAnalysis } from '../../types/chess';
import { ClassificationBadgeIcon } from './ClassificationBadgeIcon';

interface MoveListProps {
  moves: MoveAnalysis[];
  currentPly: number;
  isExploringPv?: boolean;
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
  onSelectPly,
}: MoveListProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);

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
    if (!container) return;

    if (currentPly === 0) {
      container.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const activeEl = activeMoveRef.current;
    if (!activeEl) return;

    const containerRect = container.getBoundingClientRect();
    const elRect = activeEl.getBoundingClientRect();
    const padding = 12;

    if (elRect.top < containerRect.top + padding) {
      const delta = elRect.top - (containerRect.top + padding);
      container.scrollTo({
        top: Math.max(0, container.scrollTop + delta),
        behavior: 'smooth',
      });
    } else if (elRect.bottom > containerRect.bottom - padding) {
      const delta = elRect.bottom - (containerRect.bottom - padding);
      container.scrollTo({
        top: container.scrollTop + delta,
        behavior: 'smooth',
      });
    }
  }, [currentPly]);

  const renderMoveCell = (move: MoveAnalysis | undefined) => {
    if (!move) {
      return <span className="px-2.5 py-1.5 font-mono text-xs text-slate-600">—</span>;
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
          isExploringPv && isActive
            ? `${meta.label} (${move.san}) — Clique para voltar à partida neste lance`
            : `${meta.label} (${move.san})${openingHint}`
        }
        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left font-mono text-xs transition ${
          isActive
            ? isExploringPv
              ? 'bg-emerald-500/12 font-semibold text-emerald-100 ring-1 ring-emerald-400/45'
              : 'bg-emerald-500/20 font-bold text-white ring-1 ring-emerald-500/60'
            : 'text-slate-200 hover:bg-slate-800/80 hover:text-white'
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
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
      <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Lances
          </h3>
          <span className="rounded bg-slate-950 px-1.5 py-0.5 font-mono text-[11px] text-slate-400">
            {currentPly}/{moves.length}
          </span>
          {isExploringPv && (
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 ring-1 ring-emerald-500/35">
              Em continuação
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSelectPly(0)}
          className={`cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
            currentPly === 0
              ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40'
              : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
          }`}
        >
          Início
        </button>
      </div>

      {/* Cabeçalho das 2 colunas */}
      <div className="grid grid-cols-[2.25rem_1fr_1fr] border-b border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5 text-[11px] font-medium text-slate-500">
        <span>#</span>
        <span className="px-2.5">Brancas</span>
        <span className="px-2.5">Pretas</span>
      </div>

      {/* Área rolável com auto-scroll contido */}
      <div
        ref={containerRef}
        className="max-h-[260px] flex-1 overflow-y-auto p-1.5 lg:max-h-[300px]"
      >
        <div className="space-y-0.5">
          {rows.map((row) => (
            <div
              key={`${row.moveNumber}-${row.white?.ply ?? 'x'}-${row.black?.ply ?? 'x'}`}
              className="grid grid-cols-[2.25rem_1fr_1fr] items-center gap-1 rounded-lg px-1 py-0.5 odd:bg-slate-950/35"
            >
              <span className="pl-1.5 font-mono text-[11px] text-slate-500">
                {row.moveNumber}.
              </span>
              {renderMoveCell(row.white)}
              {renderMoveCell(row.black)}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

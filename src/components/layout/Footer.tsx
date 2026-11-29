import { Cpu, ShieldCheck } from 'lucide-react';

export function Footer() {
  return (
    <footer className="mt-auto border-t border-slate-800/70 bg-slate-950/50">
      <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:px-6">
        <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-400">
            <Cpu className="h-3.5 w-3.5 text-emerald-500/80" />
            Análise 100% local com Stockfish 19 WASM
          </span>
          <span className="hidden text-slate-700 sm:inline">•</span>
          <span className="inline-flex items-center gap-1 text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-500" />
            Sem login e sem envio de partidas para servidores
          </span>
        </div>

        <span className="font-mono text-[11px] text-slate-500">xadrezreview.tech</span>
      </div>
    </footer>
  );
}

import { Cpu, ShieldCheck } from 'lucide-react';

export function Footer() {
  return (
    <footer className="mt-auto border-t border-white/[0.06] bg-[#161512]">
      <div className="mx-auto flex max-w-[1120px] flex-col items-center justify-between gap-1.5 px-4 py-3 text-xs text-[#7d7870] sm:flex-row sm:px-6">
        <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#b5b0a6]">
            <Cpu className="h-3.5 w-3.5 text-emerald-500/80" />
            Análise 100% local com Stockfish 19 WASM
          </span>
          <span className="hidden text-white/[0.14] sm:inline">•</span>
          <span className="inline-flex items-center gap-1 text-[#7d7870]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#7d7870]" />
            Sem login e sem envio de partidas para servidores
          </span>
        </div>

        <span className="font-mono text-[11px] text-[#7d7870]">xadrezreview.tech</span>
      </div>
    </footer>
  );
}

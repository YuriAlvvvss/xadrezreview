import { ArrowLeft, Cpu, Crown } from 'lucide-react';

interface HeaderProps {
  showBackAction?: boolean;
  onBack?: () => void;
}

export function Header({ showBackAction = false, onBack }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-[#090d16]/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            disabled={!showBackAction}
            className={`flex items-center gap-3 text-left ${
              showBackAction ? 'cursor-pointer transition hover:opacity-90' : 'cursor-default'
            }`}
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500/25 to-emerald-600/10 ring-1 ring-emerald-500/40">
              <Crown className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-white sm:text-lg">
                  XadrezReview
                </span>
                <span className="hidden rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-500/30 sm:inline-block">
                  Beta
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Revisão gratuita • 100% no navegador
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="hidden items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1 text-xs text-slate-400 sm:flex">
            <Cpu className="h-3.5 w-3.5 text-emerald-400" />
            <span>Stockfish 19 Local</span>
          </div>

          {showBackAction && onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Nova partida
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

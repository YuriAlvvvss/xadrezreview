import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ClipboardPaste,
  Loader2,
  Search,
  Sparkles,
  Swords,
  Trash2,
} from 'lucide-react';
import { SAMPLE_GAMES } from '../../data/sampleGames';
import {
  fetchRecentGames,
  ImportServiceError,
  type ImportPlatform,
} from '../../services/gameImportService';
import type { GameSummary } from '../../types/chess';
import { GameList } from './GameList';

export type ImportTab = 'chesscom' | 'lichess' | 'pgn';

interface ImportViewProps {
  externalError?: string | null;
  onClearExternalError?: () => void;
  onSelectGame: (game: GameSummary) => void;
  onSubmitPgn: (rawPgn: string) => void;
}

const TAB_CONFIG: Array<{ id: ImportTab; label: string; badge?: string }> = [
  { id: 'chesscom', label: 'Chess.com' },
  { id: 'lichess', label: 'Lichess' },
  { id: 'pgn', label: 'Colar PGN' },
];

export function ImportView({
  externalError,
  onClearExternalError,
  onSelectGame,
  onSubmitPgn,
}: ImportViewProps) {
  const [activeTab, setActiveTab] = useState<ImportTab>('chesscom');
  const [usernames, setUsernames] = useState<Record<ImportPlatform, string>>({
    chesscom: '',
    lichess: '',
  });
  const [pgnText, setPgnText] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState<Record<ImportPlatform, boolean>>({
    chesscom: false,
    lichess: false,
  });
  const [searchedUsers, setSearchedUsers] = useState<Record<ImportPlatform, string>>({
    chesscom: '',
    lichess: '',
  });
  const [gamesByPlatform, setGamesByPlatform] = useState<Record<ImportPlatform, GameSummary[]>>({
    chesscom: [],
    lichess: [],
  });

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleTabChange = (tab: ImportTab) => {
    abortControllerRef.current?.abort();
    setIsLoading(false);
    setErrorMessage(null);
    onClearExternalError?.();
    setActiveTab(tab);
  };

  const handleSearchSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (activeTab === 'pgn') return;

    const platform: ImportPlatform = activeTab;
    const rawUsername = usernames[platform].trim();
    onClearExternalError?.();

    if (!rawUsername) {
      setErrorMessage(
        platform === 'chesscom'
          ? 'Digite um apelido do Chess.com para buscar suas partidas.'
          : 'Digite um apelido do Lichess para buscar suas partidas.',
      );
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const games = await fetchRecentGames(platform, rawUsername, controller.signal);
      if (controller.signal.aborted) return;

      setGamesByPlatform((prev) => ({ ...prev, [platform]: games }));
      setSearchedUsers((prev) => ({ ...prev, [platform]: rawUsername }));
      setHasSearched((prev) => ({ ...prev, [platform]: true }));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      const message =
        err instanceof ImportServiceError
          ? err.message
          : 'Ocorreu um erro inesperado ao buscar as partidas. Tente novamente.';
      setErrorMessage(message);
      setGamesByPlatform((prev) => ({ ...prev, [platform]: [] }));
      setHasSearched((prev) => ({ ...prev, [platform]: false }));
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  };

  const handlePgnSubmit = (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    onClearExternalError?.();

    if (!pgnText.trim()) {
      setErrorMessage('Cole um PGN válido no campo acima antes de continuar.');
      return;
    }

    onSubmitPgn(pgnText);
  };

  const displayedError = errorMessage || externalError || null;
  const currentPlatform: ImportPlatform | null = activeTab === 'pgn' ? null : activeTab;
  const currentGames = currentPlatform ? gamesByPlatform[currentPlatform] : [];
  const currentHasSearched = currentPlatform ? hasSearched[currentPlatform] : false;
  const currentSearchedUser = currentPlatform ? searchedUsers[currentPlatform] : '';

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      {/* Hero */}
      <section className="space-y-3 text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-medium text-emerald-300">
          <Sparkles className="h-3.5 w-3.5" />
          Gratuito, ilimitado e 100% no seu navegador
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          Revise suas partidas de xadrez{' '}
          <span className="bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent">
            sem limite diário
          </span>
        </h1>
        <p className="mx-auto max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">
          Importe suas partidas recentes do Chess.com ou Lichess, ou cole qualquer PGN. O
          Stockfish roda localmente no seu navegador para mostrar onde o jogo virou.
        </p>
      </section>

      {/* Card principal de importação */}
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60 shadow-2xl shadow-black/30">
        {/* Abas */}
        <div
          className="grid grid-cols-3 border-b border-slate-800 bg-slate-950/60 p-1.5"
          role="tablist"
          aria-label="Origem da partida"
        >
          {TAB_CONFIG.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleTabChange(tab.id)}
                className={`cursor-pointer rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
                  isActive
                    ? 'bg-slate-800 text-white shadow-sm ring-1 ring-slate-700'
                    : 'text-slate-400 hover:bg-slate-900/70 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          {activeTab !== 'pgn' ? (
            <form onSubmit={(e) => void handleSearchSubmit(e)} className="space-y-3">
              <label
                htmlFor="username-input"
                className="block text-sm font-medium text-slate-200"
              >
                Apelido no {activeTab === 'chesscom' ? 'Chess.com' : 'Lichess'}
              </label>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    id="username-input"
                    type="text"
                    autoComplete="off"
                    spellCheck={false}
                    value={usernames[activeTab]}
                    onChange={(e) => {
                      const val = e.target.value;
                      setUsernames((prev) => ({ ...prev, [activeTab]: val }));
                      if (errorMessage) setErrorMessage(null);
                      onClearExternalError?.();
                    }}
                    placeholder={
                      activeTab === 'chesscom'
                        ? 'Ex.: hikaru, MagnusCarlsen, gothamchess'
                        : 'Ex.: DrNykterstein, EricRosen, Thibault'
                    }
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/90 py-3 pr-4 pl-10 text-sm text-white placeholder-slate-500 transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Buscando...
                    </>
                  ) : (
                    <>
                      <Search className="h-4 w-4" />
                      Buscar partidas
                    </>
                  )}
                </button>
              </div>
              <p className="text-xs text-slate-500">
                Pressione <kbd className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-300">Enter</kbd> para buscar até 20 partidas recentes de xadrez padrão.
              </p>
            </form>
          ) : (
            <form onSubmit={handlePgnSubmit} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="pgn-textarea" className="text-sm font-medium text-slate-200">
                  Cole o texto PGN da partida
                </label>
                {pgnText.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPgnText('');
                      setErrorMessage(null);
                      onClearExternalError?.();
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs text-slate-400 transition hover:text-slate-200"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Limpar
                  </button>
                )}
              </div>
              <textarea
                id="pgn-textarea"
                rows={7}
                value={pgnText}
                onChange={(e) => {
                  setPgnText(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                  onClearExternalError?.();
                }}
                placeholder={`[Event "Partida Rápida"]\n[White "Jogador 1"]\n[Black "Jogador 2"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ...`}
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950/90 p-3.5 font-mono text-xs leading-relaxed text-slate-100 placeholder-slate-600 transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  Aceita cabeçalhos opcionais, comentários, relógios e posições iniciais com{' '}
                  <code className="text-slate-400">[FEN]</code>.
                </p>
                <button
                  type="submit"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
                >
                  <ClipboardPaste className="h-4 w-4" />
                  Carregar PGN
                </button>
              </div>
            </form>
          )}

          {/* Mensagem de erro */}
          {displayedError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{displayedError}</span>
            </div>
          )}

          {/* Skeleton durante busca */}
          {isLoading && (
            <div className="space-y-2.5 pt-1" aria-busy="true">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="h-20 animate-pulse rounded-xl border border-slate-800 bg-slate-900/90"
                />
              ))}
            </div>
          )}

          {/* Lista de partidas ou estado vazio */}
          {!isLoading && currentPlatform && currentHasSearched && (
            <div className="pt-1">
              {currentGames.length > 0 ? (
                <GameList
                  games={currentGames}
                  searchedUsername={currentSearchedUser}
                  platformLabel={currentPlatform === 'chesscom' ? 'Chess.com' : 'Lichess'}
                  onSelectGame={onSelectGame}
                />
              ) : (
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-6 text-center">
                  <p className="text-sm font-medium text-slate-200">
                    Nenhuma partida recente de xadrez padrão encontrada para{' '}
                    <strong className="text-white">{currentSearchedUser}</strong>.
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Partidas abortadas (0 lances) e variantes fora do xadrez padrão são ocultadas
                    automaticamente.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Partidas de Exemplo (1 clique) */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Swords className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-slate-200">
            Quer testar agora em 1 clique? Escolha uma partida clássica
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {SAMPLE_GAMES.map((sample) => (
            <button
              key={sample.game.id}
              type="button"
              onClick={() => onSelectGame(sample.game)}
              className="group flex cursor-pointer flex-col justify-between gap-3 rounded-xl border border-slate-800/90 bg-slate-900/50 p-4 text-left transition hover:border-emerald-500/40 hover:bg-slate-900/90 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white group-hover:text-emerald-300">
                    {sample.title}
                  </span>
                  <span className="shrink-0 rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                    {sample.badge}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-400">{sample.subtitle}</p>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>
                  {sample.game.eco} • {sample.game.openingName}
                </span>
                <span className="font-medium text-emerald-400 group-hover:underline">
                  Testar partida →
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

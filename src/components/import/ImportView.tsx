import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ClipboardPaste,
  History,
  Loader2,
  Search,
  Swords,
  Trash2,
  X,
} from 'lucide-react';
import { SAMPLE_GAMES } from '../../data/sampleGames';
import type { RecentUsernamesMap } from '../../hooks/useUserPreferences';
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
  recentUsernames: RecentUsernamesMap;
  onAddRecentUsername: (platform: ImportPlatform, username: string) => void;
  onRemoveRecentUsername: (platform: ImportPlatform, username: string) => void;
}

const TAB_CONFIG: Array<{ id: ImportTab; label: string }> = [
  { id: 'chesscom', label: 'Chess.com' },
  { id: 'lichess', label: 'Lichess' },
  { id: 'pgn', label: 'Colar PGN' },
];

export function ImportView({
  externalError,
  onClearExternalError,
  onSelectGame,
  onSubmitPgn,
  recentUsernames,
  onAddRecentUsername,
  onRemoveRecentUsername,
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

  const executeSearch = useCallback(
    async (platform: ImportPlatform, inputUsername: string) => {
      const rawUsername = inputUsername.trim();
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
        onAddRecentUsername(platform, rawUsername);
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
    },
    [onAddRecentUsername, onClearExternalError],
  );

  const handleSearchSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (activeTab === 'pgn') return;
    await executeSearch(activeTab, usernames[activeTab]);
  };

  const handleRecentChipClick = (platform: ImportPlatform, username: string) => {
    setUsernames((prev) => ({ ...prev, [platform]: username }));
    void executeSearch(platform, username);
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
  const currentRecentUsers = currentPlatform ? recentUsernames[currentPlatform] : [];

  return (
    <div className="mx-auto max-w-[820px] space-y-5 px-4 py-5 sm:px-6 sm:py-6">
      {/* Hero enxuto */}
      <section className="space-y-1.5 text-center">
        <h1 className="text-2xl font-extrabold tracking-tight text-[#f3f1ed] sm:text-[30px] sm:leading-tight">
          Revise suas partidas de xadrez{' '}
          <span className="text-emerald-400">sem limite diário</span>
        </h1>
        <p className="mx-auto max-w-xl text-xs leading-relaxed text-[#b5b0a6] sm:text-sm">
          Importe partidas do Chess.com ou Lichess, ou cole um PGN. Análise gratuita e 100% local
          com Stockfish no seu navegador.
        </p>
      </section>

      {/* Card principal de importação */}
      <section className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#21201d] shadow-xl shadow-black/30">
        {/* Abas */}
        <div
          className="grid grid-cols-3 border-b border-white/[0.08] bg-[#1a1916] p-1"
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
                className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                  isActive
                    ? 'bg-[#2e2c28] text-[#f3f1ed] shadow-xs ring-1 ring-white/[0.08]'
                    : 'text-[#b5b0a6] hover:bg-[#262421] hover:text-[#f3f1ed]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-3.5 p-4 sm:p-5">
          {activeTab !== 'pgn' ? (
            <form onSubmit={(e) => void handleSearchSubmit(e)} className="space-y-2.5">
              <label
                htmlFor="username-input"
                className="block text-xs font-medium text-[#b5b0a6] sm:text-sm"
              >
                Apelido no {activeTab === 'chesscom' ? 'Chess.com' : 'Lichess'}
              </label>

              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7d7870]" />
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
                    className="w-full rounded-lg border border-white/[0.1] bg-[#1a1916] py-2.5 pr-3.5 pl-9 text-sm text-[#f3f1ed] placeholder-[#7d7870] transition focus:border-emerald-500/80 focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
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

              {/* Chips dos últimos 3 apelidos pesquisados ou dica de uso */}
              {currentRecentUsers.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#7d7870]">
                    <History className="h-3 w-3" aria-hidden="true" />
                    Recentes:
                  </span>
                  {currentRecentUsers.map((recent) => (
                    <span
                      key={recent}
                      className="inline-flex items-center overflow-hidden rounded-md bg-[#2e2c28] ring-1 ring-white/[0.08] transition hover:ring-white/[0.16]"
                    >
                      <button
                        type="button"
                        onClick={() => handleRecentChipClick(activeTab, recent)}
                        disabled={isLoading}
                        className="cursor-pointer px-2 py-0.5 text-xs font-medium text-[#f3f1ed] transition hover:bg-[#383530] hover:text-emerald-300 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {recent}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveRecentUsername(activeTab, recent)}
                        aria-label={`Remover ${recent} dos recentes`}
                        title={`Remover ${recent}`}
                        className="cursor-pointer border-l border-white/[0.08] px-1 py-0.5 text-[#7d7870] transition hover:bg-[#383530] hover:text-[#f3f1ed]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#7d7870]">
                  Pressione{' '}
                  <kbd className="rounded border border-white/[0.1] bg-[#2e2c28] px-1.5 py-0.5 text-[11px] text-[#b5b0a6]">
                    Enter
                  </kbd>{' '}
                  para buscar até 20 partidas recentes de xadrez padrão.
                </p>
              )}
            </form>
          ) : (
            <form onSubmit={handlePgnSubmit} className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="pgn-textarea" className="text-xs font-medium text-[#b5b0a6] sm:text-sm">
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
                    className="inline-flex cursor-pointer items-center gap-1 text-xs text-[#b5b0a6] transition hover:text-[#f3f1ed]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Limpar
                  </button>
                )}
              </div>
              <textarea
                id="pgn-textarea"
                rows={5}
                value={pgnText}
                onChange={(e) => {
                  setPgnText(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                  onClearExternalError?.();
                }}
                placeholder={`[Event "Partida Rápida"]\n[White "Jogador 1"]\n[Black "Jogador 2"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ...`}
                className="w-full rounded-lg border border-white/[0.1] bg-[#1a1916] p-3 font-mono text-xs leading-relaxed text-[#f3f1ed] placeholder-[#7d7870] transition focus:border-emerald-500/80 focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#7d7870]">
                  Aceita cabeçalhos opcionais, comentários, relógios e posições com{' '}
                  <code className="text-[#b5b0a6]">[FEN]</code>.
                </p>
                <button
                  type="submit"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500"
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
              className="flex items-start gap-2.5 rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{displayedError}</span>
            </div>
          )}

          {/* Skeleton durante busca */}
          {isLoading && (
            <div className="space-y-2 pt-0.5" aria-busy="true">
              {[1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="h-16 animate-pulse rounded-lg border border-white/[0.06] bg-[#262421]"
                />
              ))}
            </div>
          )}

          {/* Lista de partidas ou estado vazio */}
          {!isLoading && currentPlatform && currentHasSearched && (
            <div className="pt-0.5">
              {currentGames.length > 0 ? (
                <GameList
                  games={currentGames}
                  searchedUsername={currentSearchedUser}
                  platformLabel={currentPlatform === 'chesscom' ? 'Chess.com' : 'Lichess'}
                  onSelectGame={onSelectGame}
                />
              ) : (
                <div className="rounded-lg border border-white/[0.08] bg-[#1a1916] p-5 text-center">
                  <p className="text-sm font-medium text-[#f3f1ed]">
                    Nenhuma partida recente de xadrez padrão encontrada para{' '}
                    <strong className="text-white">{currentSearchedUser}</strong>.
                  </p>
                  <p className="mt-1 text-xs text-[#7d7870]">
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
      <section className="space-y-2.5">
        <div className="flex items-center gap-2">
          <Swords className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#b5b0a6]">
            Testar em 1 clique — Partidas clássicas
          </h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {SAMPLE_GAMES.map((sample) => (
            <button
              key={sample.game.id}
              type="button"
              onClick={() => onSelectGame(sample.game)}
              className="group flex cursor-pointer flex-col justify-between gap-2.5 rounded-xl border border-white/[0.08] bg-[#21201d] p-3.5 text-left transition hover:border-emerald-500/40 hover:bg-[#262421] focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#f3f1ed] group-hover:text-emerald-300">
                    {sample.title}
                  </span>
                  <span className="shrink-0 rounded bg-[#1a1916] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#b5b0a6] ring-1 ring-white/[0.06]">
                    {sample.badge}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#b5b0a6]">{sample.subtitle}</p>
              </div>
              <div className="flex items-center justify-between text-xs text-[#7d7870]">
                <span className="truncate pr-2">
                  {sample.game.eco} • {sample.game.openingName}
                </span>
                <span className="shrink-0 font-medium text-emerald-400 group-hover:underline">
                  Revisar →
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

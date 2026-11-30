import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Cpu,
  Crown,
  ExternalLink,
  Palette,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  BOARD_THEME_ORDER,
  BOARD_THEMES,
  type BoardThemeId,
} from '../../config/boardThemes';
import type { OpeningInfo } from '../../types/chess';

export interface ReviewHeaderMeta {
  opening?: OpeningInfo;
  timeControl?: string;
  gameUrl?: string;
}

interface HeaderProps {
  mode: 'import' | 'analyzing' | 'review';
  onBack?: () => void;
  reviewMeta?: ReviewHeaderMeta;
  boardTheme: BoardThemeId;
  onSelectBoardTheme: (theme: BoardThemeId) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
}

function BoardThemeSwatch({
  light,
  dark,
  size = 'sm',
}: {
  light: string;
  dark: string;
  size?: 'xs' | 'sm';
}) {
  const dim = size === 'xs' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  return (
    <span
      className={`grid shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-[3px] ring-1 ring-white/20 ${dim}`}
      aria-hidden="true"
    >
      <span style={{ backgroundColor: light }} />
      <span style={{ backgroundColor: dark }} />
      <span style={{ backgroundColor: dark }} />
      <span style={{ backgroundColor: light }} />
    </span>
  );
}

export function Header({
  mode,
  onBack,
  reviewMeta,
  boardTheme,
  onSelectBoardTheme,
  soundEnabled,
  onToggleSound,
}: HeaderProps) {
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);

  const isReview = mode === 'review';
  const showBackAction = mode === 'analyzing' || isReview;
  const activeTheme = BOARD_THEMES[boardTheme];

  useEffect(() => {
    if (!isThemeMenuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        themeMenuRef.current &&
        event.target instanceof Node &&
        !themeMenuRef.current.contains(event.target)
      ) {
        setIsThemeMenuOpen(false);
      }
    };

    // Fase de captura: fecha o popover sem vazar o Esc para o modo PV
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setIsThemeMenuOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isThemeMenuOpen]);

  // Fecha o menu automaticamente se sair do modo revisão
  useEffect(() => {
    if (!isReview) {
      setIsThemeMenuOpen(false);
    }
  }, [isReview]);

  const opening = reviewMeta?.opening;
  const openingTooltip = opening
    ? `${opening.eco ? `${opening.eco} • ` : ''}${opening.name}`
    : undefined;

  return (
    <header className="sticky top-0 z-40 h-12 shrink-0 border-b border-white/[0.08] bg-[#161512]/92 backdrop-blur-md">
      <div
        className={`mx-auto flex h-full items-center justify-between gap-3 px-3 sm:px-5 ${
          isReview ? 'max-w-[1440px]' : 'max-w-[1120px]'
        }`}
      >
        {/* Esquerda: Logo compacto */}
        <button
          type="button"
          onClick={showBackAction ? onBack : undefined}
          disabled={!showBackAction}
          className={`flex shrink-0 items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:rounded-lg ${
            showBackAction ? 'cursor-pointer transition hover:opacity-90' : 'cursor-default'
          }`}
          title={showBackAction ? 'Voltar para tela inicial' : undefined}
        >
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 ring-1 ring-emerald-500/35">
            <Crown className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold tracking-tight text-[#f3f1ed] sm:text-[15px]">
              XadrezReview
            </span>
            {!isReview && (
              <span className="hidden rounded bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-500/25 sm:inline-block">
                Beta
              </span>
            )}
          </div>
        </button>

        {/* Centro (apenas no modo revisão em telas médias/grandes): Abertura + Controle de Tempo */}
        {isReview && (opening || reviewMeta?.timeControl) && (
          <div className="hidden min-w-0 flex-1 items-center justify-center gap-2 px-2 md:flex">
            {opening && (
              <div
                className="flex min-w-0 max-w-md items-center gap-1.5 rounded-md bg-[#21201d] px-2.5 py-1 text-xs ring-1 ring-white/[0.08]"
                title={openingTooltip}
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#d6b28a]" aria-hidden="true" />
                {opening.eco && (
                  <span className="shrink-0 font-mono font-bold tabular-nums text-[#e4c39c]">
                    {opening.eco}
                  </span>
                )}
                <span className="truncate text-[#f3f1ed]/90">{opening.name}</span>
              </div>
            )}

            {reviewMeta?.timeControl && (
              <span
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#21201d] px-2 py-1 font-mono text-[11px] tabular-nums text-[#b5b0a6] ring-1 ring-white/[0.08]"
                title="Controle de tempo"
              >
                <Clock className="h-3 w-3 text-[#7d7870]" aria-hidden="true" />
                {reviewMeta.timeControl}
              </span>
            )}

            {reviewMeta?.gameUrl && (
              <a
                href={reviewMeta.gameUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#b5b0a6] transition hover:bg-[#2e2c28] hover:text-[#f3f1ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                title="Abrir partida original"
                aria-label="Abrir partida original em nova aba"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}

        {/* Direita: Controles rápidos */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {!isReview && (
            <div className="hidden items-center gap-1.5 rounded-md bg-[#21201d] px-2.5 py-1 text-[11px] text-[#b5b0a6] ring-1 ring-white/[0.08] sm:flex">
              <Cpu className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>Stockfish 19 Local</span>
            </div>
          )}

          {/* Seletor de tema do tabuleiro (modo revisão) */}
          {isReview && (
            <div className="relative" ref={themeMenuRef}>
              <button
                type="button"
                onClick={() => setIsThemeMenuOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={isThemeMenuOpen}
                aria-label={`Tema do tabuleiro: ${activeTheme.label}`}
                title={`Tema do tabuleiro: ${activeTheme.label}`}
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                  isThemeMenuOpen
                    ? 'bg-[#2e2c28] text-[#f3f1ed] ring-1 ring-white/[0.16]'
                    : 'bg-[#21201d] text-[#b5b0a6] ring-1 ring-white/[0.08] hover:bg-[#2e2c28] hover:text-[#f3f1ed]'
                }`}
              >
                <BoardThemeSwatch
                  light={activeTheme.lightSquare}
                  dark={activeTheme.darkSquare}
                  size="xs"
                />
                <span className="hidden sm:inline">{activeTheme.label}</span>
              </button>

              {isThemeMenuOpen && (
                <div
                  role="menu"
                  aria-label="Escolher tema do tabuleiro"
                  className="absolute right-0 top-full z-50 mt-1.5 w-48 overflow-hidden rounded-xl border border-white/[0.12] bg-[#21201d] p-1.5 shadow-2xl shadow-black/65"
                >
                  <div className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#7d7870]">
                    <Palette className="h-3 w-3" aria-hidden="true" />
                    Tema do tabuleiro
                  </div>
                  <div className="mt-0.5 space-y-0.5">
                    {BOARD_THEME_ORDER.map((themeId) => {
                      const item = BOARD_THEMES[themeId];
                      const isSelected = themeId === boardTheme;
                      return (
                        <button
                          key={themeId}
                          type="button"
                          role="menuitemradio"
                          aria-checked={isSelected}
                          onClick={() => {
                            onSelectBoardTheme(themeId);
                            setIsThemeMenuOpen(false);
                          }}
                          className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                            isSelected
                              ? 'bg-[#2e2c28] font-semibold text-[#f3f1ed]'
                              : 'text-[#b5b0a6] hover:bg-[#262421] hover:text-[#f3f1ed]'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <BoardThemeSwatch light={item.lightSquare} dark={item.darkSquare} />
                            <span>{item.label}</span>
                          </span>
                          {isSelected && (
                            <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Toggle de som (modo revisão) */}
          {isReview && (
            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? 'Silenciar sons dos lances' : 'Ativar sons dos lances'}
              title={
                soundEnabled
                  ? 'Som ativado — clique para silenciar'
                  : 'Som desativado — clique para ativar'
              }
              className={`inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                soundEnabled
                  ? 'bg-[#21201d] text-emerald-300 ring-white/[0.08] hover:bg-[#2e2c28] hover:text-emerald-200'
                  : 'bg-[#21201d] text-[#7d7870] ring-white/[0.08] hover:bg-[#2e2c28] hover:text-[#f3f1ed]'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}

          {showBackAction && onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Nova partida"
              title="Nova partida"
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#2e2c28] px-2.5 text-xs font-medium text-[#f3f1ed] ring-1 ring-white/[0.1] transition hover:bg-[#383530] hover:ring-white/[0.16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden min-[420px]:inline">Nova partida</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

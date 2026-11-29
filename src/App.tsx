import { useState } from 'react';
import { ImportView } from './components/import/ImportView';
import { ParsedGamePreview } from './components/import/ParsedGamePreview';
import { Header } from './components/layout/Header';
import { parsePgn, parsePgnToGameSummary, PgnParseError } from './core/pgnParser';
import type { GameSummary, ParsedGame } from './types/chess';

interface SelectedGameState {
  summary: GameSummary;
  parsed: ParsedGame;
}

export function App() {
  const [selectedGame, setSelectedGame] = useState<SelectedGameState | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  const handleSelectGame = (game: GameSummary) => {
    setParseError(null);
    try {
      const parsed = parsePgn(game.pgn);
      setSelectedGame({ summary: game, parsed });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const message =
        err instanceof PgnParseError
          ? err.message
          : 'Não foi possível carregar o PGN desta partida.';
      setParseError(message);
    }
  };

  const handleSubmitPgn = (rawPgn: string) => {
    setParseError(null);
    try {
      const { summary, parsed } = parsePgnToGameSummary(rawPgn);
      setSelectedGame({ summary, parsed });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const message =
        err instanceof PgnParseError
          ? err.message
          : 'Não foi possível validar o PGN informado.';
      setParseError(message);
    }
  };

  const handleBackToImport = () => {
    setSelectedGame(null);
    setParseError(null);
  };

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100">
      <Header showBackAction={selectedGame !== null} onBack={handleBackToImport} />

      <main>
        {/* Mantém ImportView montada para preservar a lista de partidas ao clicar em "Voltar" */}
        <div className={selectedGame ? 'hidden' : 'block'}>
          <ImportView
            externalError={parseError}
            onClearExternalError={() => setParseError(null)}
            onSelectGame={handleSelectGame}
            onSubmitPgn={handleSubmitPgn}
          />
        </div>

        {selectedGame && (
          <ParsedGamePreview
            game={selectedGame.summary}
            parsed={selectedGame.parsed}
            onBack={handleBackToImport}
          />
        )}
      </main>
    </div>
  );
}

export default App;

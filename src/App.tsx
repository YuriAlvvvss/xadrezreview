import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Play,
  RefreshCw,
  ShieldCheck,
  Square,
  Terminal,
  XCircle,
} from 'lucide-react';
import {
  STOCKFISH_PACKAGE_VERSION,
  STOCKFISH_SCRIPT_FILE,
  STOCKFISH_VARIANT,
  STOCKFISH_WASM_FILE,
} from './engine/engineAssets';
import {
  createStockfishSmokeTest,
  type SmokeTestController,
  type SmokeTestLogEntry,
} from './engine/stockfishSmokeTest';

type SmokeStatus = 'idle' | 'loading' | 'ready' | 'searching' | 'error';

export function App() {
  const [status, setStatus] = useState<SmokeStatus>('idle');
  const [engineName, setEngineName] = useState<string | null>(null);
  const [uciOk, setUciOk] = useState(false);
  const [readyOk, setReadyOk] = useState(false);
  const [initMs, setInitMs] = useState<number | null>(null);
  const [bestMove, setBestMove] = useState<string | null>(null);
  const [searchMs, setSearchMs] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [logs, setLogs] = useState<SmokeTestLogEntry[]>([]);

  const controllerRef = useRef<SmokeTestController | null>(null);
  const isCrossOriginIsolated =
    typeof window !== 'undefined' ? Boolean(window.crossOriginIsolated) : false;

  const handleRunHandshake = useCallback(async () => {
    controllerRef.current?.terminate();
    setLogs([]);
    setUciOk(false);
    setReadyOk(false);
    setEngineName(null);
    setInitMs(null);
    setBestMove(null);
    setSearchMs(null);
    setErrorMessage(null);
    setStatus('loading');

    const controller = createStockfishSmokeTest((entry) => {
      setLogs((prev) => [...prev.slice(-149), entry]);
    });
    controllerRef.current = controller;

    try {
      const result = await controller.runHandshake();
      if (controllerRef.current !== controller) return;
      setEngineName(result.engineName);
      setUciOk(result.uciOk);
      setReadyOk(result.readyOk);
      setInitMs(result.initDurationMs);
      setStatus('ready');
    } catch (err) {
      if (controllerRef.current !== controller) return;
      setErrorMessage(err instanceof Error ? err.message : 'Erro desconhecido ao iniciar Stockfish.');
      setStatus('error');
    }
  }, []);

  const handleQuickSearch = useCallback(async () => {
    const controller = controllerRef.current;
    if (!controller) return;

    setErrorMessage(null);
    setBestMove(null);
    setSearchMs(null);
    setStatus('searching');

    const started = performance.now();
    try {
      const move = await controller.runQuickSearch(12);
      if (controllerRef.current !== controller) return;
      setBestMove(move);
      setSearchMs(Math.round(performance.now() - started));
      setStatus('ready');
    } catch (err) {
      if (controllerRef.current !== controller) return;
      setErrorMessage(err instanceof Error ? err.message : 'Falha ao executar busca.');
      setStatus('error');
    }
  }, []);

  const handleTerminate = useCallback(() => {
    controllerRef.current?.terminate();
    controllerRef.current = null;
    setStatus('idle');
    setUciOk(false);
    setReadyOk(false);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void handleRunHandshake();
    }, 0);

    return () => {
      window.clearTimeout(timer);
      controllerRef.current?.terminate();
      controllerRef.current = null;
    };
  }, [handleRunHandshake]);

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100">
      <header className="border-b border-slate-800/80 bg-slate-950/70 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 ring-1 ring-emerald-500/40">
              <Cpu className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">XadrezReview</h1>
              <p className="text-xs text-slate-400">
                Etapa 1 — Infraestrutura &amp; Smoke Test do Stockfish WASM
              </p>
            </div>
          </div>
          <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-medium text-slate-300">
            xadrezreview.tech
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
              <Cpu className="h-4 w-4 text-emerald-400" />
              Engine WASM
            </div>
            <p className="mt-2 text-sm font-semibold text-white">
              {engineName ?? `Stockfish ${STOCKFISH_PACKAGE_VERSION}`}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Variant: <code className="text-emerald-300">{STOCKFISH_VARIANT}</code>
            </p>
            <p className="mt-0.5 truncate text-[11px] text-slate-500" title={`${STOCKFISH_SCRIPT_FILE} / ${STOCKFISH_WASM_FILE}`}>
              {STOCKFISH_SCRIPT_FILE}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
              <ShieldCheck className="h-4 w-4 text-sky-400" />
              Compatibilidade GH Pages
            </div>
            <p className="mt-2 text-sm font-semibold text-white">
              crossOriginIsolated:{' '}
              <span className="text-sky-300">{String(isCrossOriginIsolated)}</span>
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Sem COOP/COEP e sem SharedArrayBuffer (single-thread puro).
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
              <Terminal className="h-4 w-4 text-amber-400" />
              Handshake UCI
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm font-semibold">
              <span className="inline-flex items-center gap-1.5">
                {uciOk ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <XCircle className="h-4 w-4 text-slate-600" />
                )}
                <span className={uciOk ? 'text-emerald-300' : 'text-slate-500'}>uciok</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                {readyOk ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <XCircle className="h-4 w-4 text-slate-600" />
                )}
                <span className={readyOk ? 'text-emerald-300' : 'text-slate-500'}>readyok</span>
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {initMs !== null ? `Pronto em ${initMs} ms` : status === 'loading' ? 'Carregando WASM...' : 'Aguardando execução'}
            </p>
          </div>
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">Controles de Validação do Worker</h2>
              <p className="text-xs text-slate-400">
                Valide a inicialização UCI e opcionalmente rode uma busca em{' '}
                <code className="text-slate-300">position startpos</code> (depth 12).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleRunHandshake()}
                disabled={status === 'loading' || status === 'searching'}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${status === 'loading' ? 'animate-spin' : ''}`} />
                Reiniciar Handshake
              </button>
              <button
                type="button"
                onClick={() => void handleQuickSearch()}
                disabled={status !== 'ready'}
                className="inline-flex items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-sm font-medium text-sky-200 transition hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                Testar go depth 12
              </button>
              <button
                type="button"
                onClick={handleTerminate}
                disabled={status === 'idle'}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Square className="h-3.5 w-3.5" />
                Encerrar Worker
              </button>
            </div>
          </div>

          {bestMove && (
            <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
              Busca concluída: <strong>bestmove {bestMove}</strong>
              {searchMs !== null ? ` (${searchMs} ms em depth 12)` : ''}
            </div>
          )}

          {errorMessage && (
            <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
              {errorMessage}
            </div>
          )}

          <div className="mt-4 overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
            <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2 text-xs text-slate-400">
              <span>Log do Protocolo UCI</span>
              <span>{logs.length} linhas</span>
            </div>
            <div className="max-h-72 overflow-y-auto p-3 font-mono text-xs leading-relaxed">
              {logs.length === 0 ? (
                <p className="text-slate-500">Nenhuma mensagem registrada ainda.</p>
              ) : (
                logs.map((entry) => (
                  <div key={entry.id} className="flex gap-2">
                    <span className="w-14 shrink-0 text-right text-slate-600">
                      {entry.timestampMs}ms
                    </span>
                    <span
                      className={
                        entry.direction === 'out'
                          ? 'text-sky-400'
                          : entry.direction === 'sys'
                            ? 'text-amber-400'
                            : entry.text === 'uciok' || entry.text === 'readyok' || entry.text.startsWith('bestmove ')
                              ? 'font-semibold text-emerald-400'
                              : 'text-slate-300'
                      }
                    >
                      {entry.direction === 'out' ? '>' : entry.direction === 'sys' ? '*' : '<'}{' '}
                      {entry.text}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;
